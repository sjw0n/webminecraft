package kr.jdms;

import org.bukkit.Bukkit;
import org.bukkit.Material;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.EventPriority;
import org.bukkit.event.Listener;
import org.bukkit.event.player.AsyncPlayerChatEvent;
import org.bukkit.event.player.AsyncPlayerPreLoginEvent;
import org.bukkit.event.player.PlayerLoginEvent;
import org.bukkit.inventory.ItemStack;
import org.bukkit.plugin.java.JavaPlugin;

import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** 크롬북 게임의 영어 퀴즈 보상을 서버에서 지급: 채팅 "!shin <번호> <토큰>" 을 가로채 (채팅에는 안 보임) 아이템을 줌. */
public class QuizReward extends JavaPlugin implements Listener {
    // 게임(scripts/rewards.json)과 같은 순서: {아이템, 개수}
    private static final Object[][] REWARDS = {
        {"cooked_beef", 5},
        {"bread", 6},
        {"torch", 16},
        {"oak_planks", 16},
        {"coal", 8},
        {"cobblestone", 24},
        {"stick", 12},
        {"apple", 4},
        {"arrow", 16},
        {"oak_log", 8},
        {"cooked_porkchop", 5},
        {"carrot", 6},
        {"iron_ingot", 3},
        {"stone_pickaxe", 1},
        {"stone_axe", 1},
        {"stone_sword", 1},
        {"stone_shovel", 1},
        {"furnace", 1},
        {"crafting_table", 1},
        {"bucket", 1},
        {"leather_chestplate", 1},
        {"bow", 1},
        {"white_bed", 1},
        {"gold_ingot", 2}
    };
    private static final Pattern P = Pattern.compile("^!shin (\\d+) (\\d{6})$");
    private final Map<UUID, java.util.ArrayDeque<Long>> recent = new HashMap<>();

    // ── 학교 시간표 잠금 (한국 시간, 평일): 쉬는 시간/점심시간에는 접속 불가, 플레이 중이어도 월드를 저장하고 내보냄 ──
    private static final int[][] BREAKS = {
        {9 * 60 + 45, 9 * 60 + 55}, {10 * 60 + 40, 10 * 60 + 50}, {11 * 60 + 35, 11 * 60 + 45},
        {12 * 60 + 30, 13 * 60 + 30}, {14 * 60 + 15, 14 * 60 + 25}
    };
    private static final String LOCK_MSG = "지금은 플레이할 수 없습니다.";
    private boolean closing = false;
    private final Map<UUID, Long> quizProtect = new HashMap<>();

    static boolean blocked() {
        if (true) return false; // 시간표 잠금 끔
        java.time.ZonedDateTime now = java.time.ZonedDateTime.now(java.time.ZoneId.of("Asia/Seoul"));
        java.time.DayOfWeek d = now.getDayOfWeek();
        if (d == java.time.DayOfWeek.SATURDAY || d == java.time.DayOfWeek.SUNDAY) return false;
        int m = now.getHour() * 60 + now.getMinute();
        for (int[] b : BREAKS) if (m >= b[0] && m < b[1]) return true;
        return false;
    }

    @EventHandler(priority = EventPriority.LOWEST)
    public void onPreLogin(AsyncPlayerPreLoginEvent e) {
        if (blocked()) e.disallow(AsyncPlayerPreLoginEvent.Result.KICK_OTHER, LOCK_MSG);
    }

    @EventHandler(priority = EventPriority.LOWEST)
    public void onLogin(PlayerLoginEvent e) {
        if (blocked()) e.disallow(PlayerLoginEvent.Result.KICK_OTHER, LOCK_MSG);
    }

    @EventHandler
    public void onJoin(org.bukkit.event.player.PlayerJoinEvent e) { if (!quizProtect.containsKey(e.getPlayer().getUniqueId())) e.getPlayer().setInvulnerable(false); }

    @EventHandler
    public void onQuit(org.bukkit.event.player.PlayerQuitEvent e) { quizProtect.remove(e.getPlayer().getUniqueId()); e.getPlayer().setInvulnerable(false); }

    @Override
    public void onDisable() { for (Player p : Bukkit.getOnlinePlayers()) if (quizProtect.containsKey(p.getUniqueId())) p.setInvulnerable(false); }

    @Override
    public void onEnable() {
        Bukkit.getScheduler().runTaskTimer(this, () -> {
            if (!blocked()) { closing = false; return; }
            if (!closing) { // 쉬는 시간이 시작되면 한 번: 월드와 접속자 정보를 저장
                closing = true;
                for (org.bukkit.World w : Bukkit.getWorlds()) w.save();
                Bukkit.savePlayers();
                getLogger().info("break time: world saved, kicking players");
            }
            for (Player p : Bukkit.getOnlinePlayers()) p.kick(net.kyori.adventure.text.Component.text(LOCK_MSG));
        }, 100L, 100L);
        // 접속자 정보(인벤토리 등)를 30초마다 저장: 강제 종료/튕김이 있어도 아이템이 사라지지 않게
        Bukkit.getScheduler().runTaskTimer(this, () -> Bukkit.savePlayers(), 600L, 600L);

        // 퀴즈 보호: 풀기 전까지(최대 2분) 무적 + 쫓아오던 몬스터의 목표 해제
        Bukkit.getScheduler().runTaskTimer(this, () -> {
            long now = System.currentTimeMillis();
            for (Player p : Bukkit.getOnlinePlayers()) {
                Long until = quizProtect.get(p.getUniqueId());
                if (until == null) continue;
                if (now > until) { quizProtect.remove(p.getUniqueId()); p.setInvulnerable(false); continue; }
                p.setInvulnerable(true);
                for (org.bukkit.entity.Entity en : p.getNearbyEntities(24, 24, 24))
                    if (en instanceof org.bukkit.entity.Mob m && m.getTarget() != null && m.getTarget().equals(p)) m.setTarget(null);
            }
        }, 20L, 10L);

        // 청크 대기: 주변 청크가 아직 클라이언트에 전달되지 않았으면 중력을 끄고 느리게 만들어 공허로 떨어지지 않게 함
        final java.util.Set<UUID> held = new java.util.HashSet<>();
        Bukkit.getScheduler().runTaskTimer(this, () -> {
            for (Player p : Bukkit.getOnlinePlayers()) {
                org.bukkit.Location l = p.getLocation();
                int cx = l.getBlockX() >> 4, cz = l.getBlockZ() >> 4;
                boolean ready = true;
                for (int dx = -1; dx <= 1 && ready; dx++) for (int dz = -1; dz <= 1; dz++) if (!p.isChunkSent(org.bukkit.Chunk.getChunkKey(cx + dx, cz + dz))) { ready = false; break; }
                UUID id = p.getUniqueId();
                if (!ready) {
                    if (held.add(id)) p.setGravity(false);
                    p.setVelocity(new org.bukkit.util.Vector(0, 0, 0));
                    p.addPotionEffect(new org.bukkit.potion.PotionEffect(org.bukkit.potion.PotionEffectType.SLOWNESS, 15, 3, false, false, false));
                } else if (held.remove(id)) {
                    p.setGravity(true);
                    p.removePotionEffect(org.bukkit.potion.PotionEffectType.SLOWNESS);
                }
            }
            held.removeIf(u -> Bukkit.getPlayer(u) == null);
        }, 20L, 4L);

        // 공허 구조: 월드 바닥 아래로 떨어지면 지면 위로 되돌림
        Bukkit.getScheduler().runTaskTimer(this, () -> {
            for (Player p : Bukkit.getOnlinePlayers()) {
                org.bukkit.Location l = p.getLocation();
                org.bukkit.World w = l.getWorld();
                if (w == null || l.getY() >= w.getMinHeight() - 16) continue;
                int x = l.getBlockX(), z = l.getBlockZ();
                double y = w.getHighestBlockYAt(x, z) + 2;
                if (y < w.getMinHeight() + 2) { org.bukkit.Location sp = w.getSpawnLocation(); x = sp.getBlockX(); z = sp.getBlockZ(); y = w.getHighestBlockYAt(x, z) + 2; }
                org.bukkit.Location to = new org.bukkit.Location(w, x + 0.5, y, z + 0.5, l.getYaw(), l.getPitch());
                p.setFallDistance(0f);
                p.setVelocity(new org.bukkit.util.Vector(0, 0, 0));
                p.teleportAsync(to).thenRun(() -> p.setFallDistance(0f));
                p.sendActionBar(net.kyori.adventure.text.Component.text("공허에서 구조되었어요"));
            }
        }, 20L, 10L);

        Bukkit.getPluginManager().registerEvents(this, this);
        getLogger().info("QuizReward enabled (" + REWARDS.length + " rewards)");
    }

    private static String token(String name, int id) {
        String s = name + ":" + id + ":shinjaewon-quiz";
        long h = 7;
        for (byte b : s.getBytes(java.nio.charset.StandardCharsets.UTF_8)) h = (h * 31 + (b & 0xff)) % 1000003;
        return String.format("%06d", h);
    }

    @EventHandler(priority = EventPriority.LOWEST)
    public void onChat(AsyncPlayerChatEvent e) {
        Matcher m = P.matcher(e.getMessage().trim());
        if (!m.matches()) return;
        e.setCancelled(true); // 채팅창에 보이지 않게
        final Player p = e.getPlayer();
        final int id = Integer.parseInt(m.group(1));
        final String tok = m.group(2);
        Bukkit.getScheduler().runTask(this, () -> {
            if (id == 9002 || id == 9003) { // 퀴즈가 열려 있는 동안 체력을 지켜 줌
                if (!tok.equals(token(p.getName(), id))) return;
                if (id == 9002) quizProtect.put(p.getUniqueId(), System.currentTimeMillis() + 120000L);
                else { quizProtect.remove(p.getUniqueId()); p.setInvulnerable(false); }
                return;
            }
            if (id == 9004) { // 퀴즈 6연속 오답: 쓰러뜨림
                if (!tok.equals(token(p.getName(), id))) return;
                quizProtect.remove(p.getUniqueId());
                p.setInvulnerable(false);
                p.setHealth(0.0);
                return;
            }
            if (id == 9001) { // 퀴즈 오답: 체력 2.5칸(5) 깎기
                if (!tok.equals(token(p.getName(), id))) return;
                long t0 = System.currentTimeMillis();
                java.util.ArrayDeque<Long> hq = recent.computeIfAbsent(p.getUniqueId(), k -> new java.util.ArrayDeque<>());
                while (!hq.isEmpty() && t0 - hq.peekFirst() > 10000) hq.pollFirst();
                if (hq.size() >= 2) return;
                hq.addLast(t0);
                quizProtect.remove(p.getUniqueId());
                p.setInvulnerable(false);
                double dmg = Math.min(5.0, p.getHealth() - 1.0); // 죽지 않게 최소 반 칸(1)은 남김
                if (dmg > 0) { p.setHealth(p.getHealth() - dmg); p.sendHurtAnimation(0f); }
                return;
            }
            if (id < 1 || id > REWARDS.length) return;
            if (!tok.equals(token(p.getName(), id))) return;
            long now = System.currentTimeMillis();
            java.util.ArrayDeque<Long> q = recent.computeIfAbsent(p.getUniqueId(), k -> new java.util.ArrayDeque<>());
            while (!q.isEmpty() && now - q.peekFirst() > 10000) q.pollFirst();
            if (q.size() >= 2) return; // 10초에 2번까지만 (3연속 정답 보너스는 보상 2개를 연달아 요청함)
            q.addLast(now);
            Material mat = Material.matchMaterial("minecraft:" + REWARDS[id - 1][0]);
            if (mat == null) return;
            int n = (Integer) REWARDS[id - 1][1];
            Map<Integer, ItemStack> left = p.getInventory().addItem(new ItemStack(mat, n));
            for (ItemStack it : left.values()) p.getWorld().dropItem(p.getLocation(), it);
            p.sendMessage("!shinack " + id); // 게임이 이 줄을 받으면 지급 완료로 알고 화면에는 숨김
        });
    }
}


-- name: Shin English Quiz
-- id: shin_quiz
-- version: 1.1.0
-- author: Shin Jaewon
-- description: 1분마다 영어 퀴즈(정답 보상), 제작/인벤토리 제작 결과를 꺼낼 때 퀴즈, 크리에이티브 차단, 멀티플레이/LAN 호스트 서버 모드.
-- permissions: commands

--@@DATA@@
--@@BANK2@@
--@@BANK3@@

local PERIOD = 60 * 20 -- 60초 (틱)
local TITLE = "영어 퀴즈 — 풀어야 계속할 수 있어요"
local LOCK = true --@@LOCK@@ (테스트 빌드에서만 false)
local S = "\194\167" -- § (마인크래프트 색 코드)

---------------------------------------------------------------- 유틸
local function shuffle(a)
  for i = #a, 2, -1 do
    local j = math.random(i)
    a[i], a[j] = a[j], a[i]
  end
  return a
end

local function pick(arr, n, skip)
  local pool = {}
  for _, x in ipairs(arr) do
    if x ~= skip then pool[#pool + 1] = x end
  end
  shuffle(pool)
  local out = {}
  for i = 1, math.min(n, #pool) do out[i] = pool[i] end
  return out
end

local function opts(correct, wrongs)
  local o = { { text = correct, ok = true } }
  for _, w in ipairs(wrongs) do o[#o + 1] = { text = w, ok = false } end
  return shuffle(o)
end

local function safe(fn, ...)
  local ok, r = pcall(fn, ...)
  if ok then return r end
  return nil
end

local function dump(v, depth)
  depth = depth or 0
  if type(v) ~= "table" then return tostring(v) end
  if depth > 2 then return "{}" end
  local parts = {}
  for k, x in pairs(v) do parts[#parts + 1] = tostring(k) .. "=" .. dump(x, depth + 1) end
  return "{" .. table.concat(parts, ",") .. "}"
end

-- 글자 폭 단위(영문 1, 한글 등 2)로 줄바꿈
local function wrap(text, maxUnits)
  local lines = {}
  for para in (text .. "\n"):gmatch("(.-)\n") do
    local line, units = "", 0
    for word in para:gmatch("%S+") do
      local w = 0
      for _, c in utf8.codes(word) do w = w + (c < 128 and 1 or 2) end
      if units > 0 and units + 1 + w > maxUnits then
        lines[#lines + 1] = line
        line, units = word, w
      else
        if units > 0 then line = line .. " "; units = units + 1 end
        line = line .. word; units = units + w
      end
    end
    lines[#lines + 1] = line
  end
  return lines
end

local function norm(s)
  s = tostring(s):lower()
  s = s:gsub("\226\128\152", "'"):gsub("\226\128\153", "'"):gsub("\194\180", "'"):gsub("`", "'")
  for _, w in ipairs({ "is", "are", "was", "were", "have", "has", "had", "do", "does", "did", "would", "could", "should", "must" }) do
    s = s:gsub("%f[%a]" .. w .. "n't%f[%A]", w .. " not")
  end
  s = s:gsub("%f[%a]can't%f[%A]", "can not"):gsub("%f[%a]cannot%f[%A]", "can not"):gsub("%f[%a]won't%f[%A]", "will not")
  s = s:gsub("[^a-z0-9' %-]", " "):gsub("'", "")
  s = s:gsub("%s+", " ")
  return (s:match("^%s*(.-)%s*$"))
end

---------------------------------------------------------------- 문제 만들기 (반복 방지 포함)
local recent = {}
local function fresh(key)
  for _, k in ipairs(recent) do if k == key then return false end end
  return true
end
local function remember(key)
  recent[#recent + 1] = key
  if #recent > 25 then table.remove(recent, 1) end
end
local function try(gen)
  local q
  for _ = 1, 12 do
    q = gen()
    if fresh(q.text) then break end
  end
  remember(q.text)
  return q
end

-- ── 객관식 ──
local function mcVocab()
  local v = VOCAB[math.random(#VOCAB)]
  local withKo = {}
  for _, x in ipairs(VOCAB) do if x[2] then withKo[#withKo + 1] = x end end
  local kind = v[2] and math.random(0, 2) or 2
  local w = {}
  if kind == 0 then
    for _, x in ipairs(pick(withKo, 3, v)) do w[#w + 1] = x[2] end
    return { kind = "mc", tag = "단어 뜻", text = "'" .. v[1] .. "' 의 뜻은?", options = opts(v[2], w) }
  elseif kind == 1 then
    for _, x in ipairs(pick(VOCAB, 3, v)) do w[#w + 1] = x[1] end
    return { kind = "mc", tag = "영어로", text = "'" .. v[2] .. "' 을(를) 영어로?", options = opts(v[1], w) }
  end
  for _, x in ipairs(pick(VOCAB, 3, v)) do w[#w + 1] = x[1] end
  return { kind = "mc", tag = "뜻풀이", text = "Which word means:\n\"" .. v[3] .. "\"", options = opts(v[1], w) }
end

local function mcCloze()
  local c = CLOZE[math.random(#CLOZE)]
  local q = c[1]
  if q:find("_____", 1, true) then q = "빈칸에 알맞은 말은?\n" .. q end
  return { kind = "mc", tag = "문법", text = q, options = opts(c[2], c[3]) }
end

local function mcAdv()
  local c = ADV[math.random(#ADV)]
  local q = c[1]
  if q:find("_____", 1, true) then q = "빈칸에 알맞은 말은?\n" .. q end
  return { kind = "mc", tag = "고급 문법", text = q, options = opts(c[2], c[3]) }
end

local function mcSyn()
  local s = SYN[math.random(#SYN)]
  if s[4] == "ant" then
    return { kind = "mc", tag = "반대말", text = "'" .. s[1] .. "' 의 반대말은?", options = opts(s[2], s[3]) }
  end
  return { kind = "mc", tag = "유의어", text = "'" .. s[1] .. "' 와(과) 비슷한 뜻의 단어는?", options = opts(s[2], s[3]) }
end

-- ── 직접 쓰기 ──
local function blanks(word)
  local out = {}
  for i = 1, #word do
    local ch = word:sub(i, i)
    out[#out + 1] = (ch == " ") and "  " or (i == 1 and ch or "_")
  end
  return table.concat(out, " ")
end

local function typedDef()
  local v = VOCAB[math.random(#VOCAB)]
  return { kind = "sub", tag = "철자 쓰기", text = "다음 뜻에 해당하는 영어 단어를 쓰세요:\n\"" .. v[3] .. "\"",
    hint = blanks(v[1]) .. "   (" .. #v[1] .. "글자)", answers = { v[1] } }
end

local function typedCloze()
  local c = CLOZE[math.random(#CLOZE)]
  return { kind = "sub", tag = "빈칸 쓰기", text = "빈칸에 들어갈 말을 직접 쓰세요:\n" .. c[1],
    hint = "첫 글자: " .. c[2]:sub(1, 1) .. "...", answers = { c[2] } }
end

local function unscramble()
  local sentence, answers
  if math.random() < 0.5 then
    local s = SUB[math.random(#SUB)]
    sentence, answers = s[3][1], s[3]
  else
    local s = SUB2[math.random(#SUB2)]
    sentence, answers = s[3][1], s[3]
  end
  local words = {}
  for w in sentence:gmatch("%S+") do words[#words + 1] = w end
  if #words < 4 then return unscramble() end
  local orig = table.concat(words, " ")
  local mixed
  for _ = 1, 10 do
    mixed = shuffle({ table.unpack(words) })
    if table.concat(mixed, " ") ~= orig then break end
  end
  return { kind = "sub", tag = "문장 배열", text = "단어를 올바른 순서로 배열해 문장을 쓰세요:\n" .. table.concat(mixed, "  /  "),
    hint = "첫 단어는 " .. words[1] .. " 입니다", answers = answers }
end

local function translate()
  local pool = {}
  for _, s in ipairs(SUB) do pool[#pool + 1] = s end
  for _, s in ipairs(SUB2) do pool[#pool + 1] = s end
  local s = pool[math.random(#pool)]
  return { kind = "sub", tag = "영작", text = "영어로 써 보세요:\n" .. s[1], hint = "힌트: " .. s[2], answers = s[3] }
end

local function checkSub(q, str)
  local n = norm(str)
  for _, a in ipairs(q.answers) do
    if norm(a) == n then return true end
  end
  return false
end

-- 40초 퀴즈(보상): 어려운 유형 위주 (생성 중 오류가 나도 반드시 문제를 만들어 냄)
local function newHardQuestion()
  local ok, q = pcall(function()
  return try(function()
    local r = math.random()
    if r < 0.18 then return typedDef()
    elseif r < 0.36 then return unscramble()
    elseif r < 0.50 then return typedCloze()
    elseif r < 0.68 then return translate()
    elseif r < 0.86 then return mcAdv()
    else return mcSyn() end
  end)
  end)
  if ok and q then return q end
  print("문제 생성 오류: " .. tostring(q))
  return mcCloze()
end

-- 제작대 퀴즈: 객관식만
local function newCraftQuestion()
  -- 빈칸 넣기와 문법 문제만 냄
  return try(function()
    if math.random() < 0.5 then return mcAdv() else return mcCloze() end
  end)
end

local function correctOf(q)
  for _, o in ipairs(q.options) do if o.ok then return o.text end end
  return ""
end

---------------------------------------------------------------- 보상 / 알림 / 기록
local correctTotal, streak = 0, 0

-- 멀티플레이/LAN 손님용 요청 토큰 (호스트 모드가 검증)
local function token(name, id)
  local s = tostring(name) .. ":" .. tostring(id) .. ":shinjaewon-quiz"
  local h = 7
  for i = 1, #s do h = (h * 31 + s:byte(i)) % 1000003 end
  return string.format("%06d", h)
end

local pendingAck = {} -- { id, cmd, due }
local tickCount = 0

local function pickReward()
  local common = math.random() < 0.72
  local n = #REWARDS // 2
  local id = (common and 0 or n) + math.random(n)
  return id, REWARDS[id]
end

local function giveReward()
  local id, r = pickReward()
  local cmd = "give @s minecraft:" .. r[1] .. " " .. r[2]
  if safe(game.isSingleplayer) then
    pcall(commands.run, cmd) -- 내 월드(또는 LAN 호스트): 치트 없이 지급
  else
    -- 다른 사람 서버/LAN 손님: 호스트의 서버 모드에게 요청 → 응답이 없으면 직접 /give 시도(OP일 때만 됨)
    local name = safe(player.name) or "?"
    pcall(chat.send, "!shin " .. id .. " " .. token(name, id))
    pendingAck[#pendingAck + 1] = { id = id, cmd = cmd, due = tickCount + 80 }
  end
  return r[3]
end

-- 오답: 체력 2.5칸(5) 깎기. 싱글/LAN 호스트는 직접, 서버/손님은 서버 플러그인에 요청(!shin 9001)
local function hurtPlayer()
  if safe(game.isSingleplayer) then
    pcall(commands.run, "effect clear @s minecraft:resistance")
    pcall(commands.run, "effect clear @s minecraft:invisibility")
    -- 체력 2.5칸(5)을 깎되, 죽지 않게 최소 반 칸(1)은 남김
    pcall(commands.run, "scoreboard objectives add shinhp dummy")
    pcall(commands.run, "execute store result score @s shinhp run data get entity @s Health 1")
    pcall(commands.run, "execute if score @s shinhp matches 6.. run damage @s 5 minecraft:magic")
    for k = 1, 4 do
      pcall(commands.run, "execute if score @s shinhp matches " .. (k + 1) .. " run damage @s " .. k .. " minecraft:magic")
    end
  else
    local name = safe(player.name) or "?"
    pcall(chat.send, "!shin 9001 " .. token(name, 9001))
  end
end

-- 서버/손님: 퀴즈가 열려 있는 동안 서버가 체력을 지켜 주도록 알림 (9002 시작, 9003 끝)
local function srvQuiz(id)
  if safe(game.isSingleplayer) then return end
  local name = safe(player.name) or "?"
  pcall(chat.send, "!shin " .. id .. " " .. token(name, id))
end

-- 6연속 오답: 보호를 풀고 쓰러뜨림
local function killPlayer()
  if safe(game.isSingleplayer) then
    pcall(commands.run, "effect clear @s minecraft:resistance")
    pcall(commands.run, "effect clear @s minecraft:invisibility")
    pcall(commands.run, "kill @s")
  else
    local name = safe(player.name) or "?"
    pcall(chat.send, "!shin 9004 " .. token(name, 9004))
  end
end

local function jstr(v)
  return '"' .. tostring(v):gsub('[%c"\\]', function(c)
    if c == '"' then return '\\"' elseif c == "\\" then return "\\\\" elseif c == "\n" then return "\\n" end
    return " "
  end) .. '"'
end

local function emitQuiz(q)
  local o = {}
  for i, op in ipairs(q.options or {}) do o[i] = jstr(op.text) end
  print("SHIN_QUIZ|{\"tag\":" .. jstr(q.tag or "") .. ",\"text\":" .. jstr(q.text or "") .. ",\"opts\":[" .. table.concat(o, ",") .. "]}")
end

local function notify(msg)
  if not pcall(ui.notify, msg) then pcall(chat.print, msg) end
end

---------------------------------------------------------------- 1분 퀴즈 (진짜 마인크래프트 화면/버튼)
local ticks = 0
local active = nil -- (구버전 강제 퀴즈, 사용 안 함)
local sideQ -- 오른쪽 퀴즈 상태
local nextQuizAt = nil -- 오답 뒤 다음 문제가 나올 틱
local wrongRun = 0 -- 연속 오답 횟수 (6번 연속 틀리면 죽음, 중간에 맞추면 0으로)

local function finishTimed()
  correctTotal = correctTotal + 1
  streak = streak + 1
  local what = giveReward()
  if streak >= 3 then what = what .. " + " .. giveReward() end -- 3연속 정답 보너스
  local st = active
  active = nil
  ticks = 0
  if st and st.screen then pcall(function() st.screen:close() end) end
  notify("정답! 보상: " .. what .. "  (연속 " .. streak .. ")")
end

local function wrongTimed(correctText)
  streak = 0
  active.msg = S .. "c오답!" .. S .. "r 정답: " .. correctText
  active.q = newHardQuestion()
  active.text = ""
  active.screen:rebuild()
end

local function submitTimed()
  local st = active
  if not st or st.q.kind ~= "sub" then return end
  if (st.text or ""):match("^%s*$") then return end
  if checkSub(st.q, st.text) then finishTimed() else wrongTimed(st.q.answers[1]) end
end

local function openTimed()
  local st = { q = newHardQuestion(), text = "", msg = nil, opened = tickCount }
  active = st
  st.menu = ui.screen({
    title = TITLE,
    closeOnEscape = false,
    init = function(screen)
      st.screen = screen
      screen:label({ text = S .. "e[" .. st.q.tag .. "]", centered = true })
      for _, line in ipairs(wrap(st.q.text, 50)) do screen:label({ text = line, centered = true }) end
      if st.q.kind == "mc" then
        for i, o in ipairs(st.q.options) do
          screen:button({ text = i .. ". " .. o.text, onClick = function()
            if o.ok then finishTimed() else wrongTimed(correctOf(st.q)) end
          end })
        end
      else
        screen:label({ text = S .. "7" .. st.q.hint, centered = true })
        screen:textField({
          placeholder = "영어로 입력하고 Enter",
          maxLength = 160,
          onChange = function(t) st.text = t end,
          onSubmit = function(t) st.text = t; submitTimed() end,
        })
        screen:button({ text = "확인", onClick = function() submitTimed() end })
      end
      if st.msg then
        for _, line in ipairs(wrap(st.msg, 50)) do screen:label({ text = line, centered = true }) end
      end
      screen:label({ text = S .. "8맞힌 문제 " .. correctTotal .. "개  ·  연속 " .. streak .. "  (3연속 정답은 보상 2배)", centered = true })
    end,
  })
  ui.open(st.menu)
end

---------------------------------------------------------------- 제작대 결과칸 막기 (제작대 화면 위에 그림)
local gate = nil -- nil | "table" | "inv"  (지금 열려 있는 화면이 어떤 제작 화면인가)
local pass = false
local overlay = nil -- { q, msg, buttons, panel }
local lastBlockUse = -100

local function resultBox()
  local left = (game.width() - 176) / 2
  local top = (game.height() - 166) / 2
  if gate == "inv" then return left + 154 - 2, top + 28 - 2, 20, 20 end
  return left + 124 - 2, top + 35 - 2, 20, 20
end

local function inBox(x, y, bx, by, bw, bh)
  return x >= bx and x <= bx + bw and y >= by and y <= by + bh
end

local function craftAnswer(i)
  if not overlay then return end
  local o = overlay.q.options[i]
  if not o then return end
  if o.ok then
    correctTotal = correctTotal + 1
    streak = streak + 1
    overlay = nil
    pass = true
    notify("정답! 이제 결과 아이템을 꺼낼 수 있어요  (연속 " .. streak .. ")")
  else
    streak = 0
    overlay.msg = "오답! 정답: " .. correctOf(overlay.q)
    overlay.q = newCraftQuestion()
  end
end

on("block_use", function() lastBlockUse = tickCount end)

-- 월드 만들기 / LAN 열기 화면에서 게임 모드 · 치트 허용 버튼을 못 누르게 막음 (크리에이티브 방지)
local curTitle = ""
local function lockedMenu()
  if game.screen() == nil then return false end
  return curTitle == "새 월드 만들기" or curTitle == "LAN 서버 열기"
    or curTitle == "Create New World" or curTitle == "Open to LAN"
end
local function isLockedText(s)
  s = tostring(s or "")
  return s:find("게임 모드", 1, true) or s:find("치트", 1, true) or s:find("Game Mode", 1, true)
    or s:find("Allow Cheats", 1, true) or s:find("Allow Commands", 1, true)
    or s:find("게임 규칙", 1, true) or s:find("Game Rules", 1, true)
    or s:find("구조물 생성", 1, true) or s:find("Generate Structures", 1, true)
    or s:find("세계 유형", 1, true) or s:find("World Type", 1, true)
    or s:find("사용자 지정", 1, true) or s:find("Customize", 1, true)
end
local function lockedWidgets()
  local list = {}
  local c = safe(screens.current)
  if not c then return list end
  local ok, ws = pcall(function() return c:widgets() end)
  if not ok or type(ws) ~= "table" then return list end
  local labels = {}
  for _, w in ipairs(ws) do
    local ok2, txt = pcall(function() return w.text end)
    if ok2 and isLockedText(txt) then list[#list + 1] = w; labels[#labels + 1] = w end
  end
  -- "구조물 생성   [켜기]" 처럼 글자 옆에 따로 있는 켜기/끄기 버튼도 같은 줄이면 함께 잠금
  for _, l in ipairs(labels) do
    local okl, lx, ly, lh = pcall(function() return l.x, l.y, l.height end)
    if okl and lx then
      for _, w in ipairs(ws) do
        local okw, wx, wy, wh = pcall(function() return w.x, w.y, w.height end)
        if okw and wx and w ~= l and wx > lx and math.abs((wy + wh / 2) - (ly + lh / 2)) < math.max(lh, wh) * 0.75 then
          local dup = false
          for _, e in ipairs(list) do if e == w then dup = true end end
          if not dup then list[#list + 1] = w end
        end
      end
    end
  end
  return list
end
local function lockMenuButtons()
  if not lockedMenu() then return end
  for _, w in ipairs(lockedWidgets()) do
    local ok = pcall(function() w.active = false end)
    if not ok or w.active then pcall(function() w:remove() end) end
  end
end
local function inLockedButton(x, y)
  for _, w in ipairs(lockedWidgets()) do
    local ok, wx, wy, ww, wh = pcall(function() return w.x, w.y, w.width, w.height end)
    if ok and wx and x >= wx - 1 and x <= wx + ww + 1 and y >= wy - 1 and y <= wy + wh + 1 then return true end
  end
  return false
end

on("screen_open", function(e)
  curTitle = tostring(e.title or "")
  -- 웹 페이지(첫 접속 화면)가 어떤 화면이 열렸는지 알 수 있게 알림
  print("SHIN_SCREEN|" .. tostring(e.screen) .. "|" .. tostring(e.title or "") .. "|" .. tostring(game.width()) .. "|" .. tostring(game.height()))
  gate = nil
  pass = false
  overlay = nil
  if e.screen == "container" or e.screen == "inventory" then
    if tickCount - lastBlockUse < 12 then
      -- 블록을 눌러서 열림: 제작대일 때만
      local la = safe(player.lookingAt)
      if la ~= nil and dump(la):find("crafting_table", 1, true) ~= nil then gate = "table" end
    else
      gate = "inv" -- 인벤토리 키로 열림: 내 인벤토리(2x2 제작)
    end
  end
end)

on("screen_close", function()
  if game.screen() == nil then curTitle = "" end
  gate = nil
  pass = false
  overlay = nil
end)

on("mouse_click", function(e)
  -- 이 모드는 지우거나 끄거나 고칠 수 없게: Mods 화면의 오른쪽 버튼 영역(비활성/설정/삭제 등) 클릭을 막음
  if LOCK and e.screen == "mod:Mods" then
    local W, H = game.width(), game.height()
    if e.x >= W * 0.5 and e.y >= H - 100 and e.y <= H - 26 then e:cancel() return end
  end
  if lockedMenu() and inLockedButton(e.x, e.y) then e:cancel() return end
  if (e.screen ~= "container" and e.screen ~= "inventory") or not gate then return end
  if overlay and overlay.panel and inBox(e.x, e.y, table.unpack(overlay.panel)) then
    e:cancel()
    if e.action == "press" then
      for i, b in ipairs(overlay.buttons or {}) do
        if inBox(e.x, e.y, table.unpack(b)) then craftAnswer(i) break end
      end
    end
    return
  end
  local bx, by, bw, bh = resultBox()
  if inBox(e.x, e.y, bx, by, bw, bh) then
    if pass then
      if e.action == "release" then pass = false end -- 누르기/떼기 한 번만 허용
      return
    end
    e:cancel()
    if e.action == "press" and not overlay then overlay = { q = newCraftQuestion(), msg = nil } end
  end
end)

on("key", function(e)
  if (e.screen ~= "container" and e.screen ~= "inventory") or not gate or e.action ~= "press" then return end
  if overlay then
    local n = tonumber(e.key)
    if n and n >= 1 and n <= 4 then
      e:cancel()
      craftAnswer(n)
    end
  end
end)

local function drawCraftQuiz(ctx)
  if not overlay or not gate then return end
  local sc = game.screen()
  if sc ~= "container" and sc ~= "inventory" then return end
  local W = game.width()
  local x0 = (W + 176) / 2 + 8
  local pw = W - x0 - 4
  if pw < 80 then x0 = 4; pw = (W - 176) / 2 - 12 end
  local y = 10
  local lines = {}
  local function add(text, color, size)
    for _, l in ipairs(wrap(text, size or 20)) do lines[#lines + 1] = { l, color } end
  end
  add("결과 아이템을 꺼내려면 문제를 풀어요", "#FFD24A", 20)
  add("[" .. overlay.q.tag .. "]  1~4 번 키 또는 클릭", "#9FE0FF", 20)
  add(overlay.q.text, "#FFFFFF", 20)
  local msgLines = overlay.msg and wrap(overlay.msg, 20) or {}
  local optL, totalOpt = {}, 0
  for i, o in ipairs(overlay.q.options) do
    optL[i] = wrap(i .. ". " .. o.text, 20)
    totalOpt = totalOpt + (#optL[i] * 10 + 8) + 3
  end
  local totalH = 6 + #lines * 10 + 6 + totalOpt + (#msgLines > 0 and (#msgLines * 10 + 4) or 0) + 4
  -- 배경 + 테두리 (밝은 색: 제작대 화면 위에 그려짐)
  ctx:rect(x0 - 5, y - 5, pw + 10, totalH + 10, 0xFF000000)
  ctx:rect(x0 - 4, y - 4, pw + 8, totalH + 8, 0xFF3C3C3C)
  ctx:rect(x0 - 3, y - 3, pw + 6, totalH + 6, 0xFF151515)
  local cy = y + 3
  for _, l in ipairs(lines) do
    ctx:text(l[1], x0 + 1, cy, l[2])
    cy = cy + 10
  end
  cy = cy + 6
  local buttons = {}
  for i, o in ipairs(overlay.q.options) do
    local btnH = #optL[i] * 10 + 8
    ctx:rect(x0, cy, pw, btnH, 0xFF000000)
    ctx:rect(x0 + 1, cy + 1, pw - 2, btnH - 2, 0xFF6F6F6F)
    ctx:rect(x0 + 1, cy + 1, pw - 2, 1, 0xFFB5B5B5)
    ctx:rect(x0 + 1, cy + btnH - 3, pw - 2, 2, 0xFF3F3F3F)
    for k, ln in ipairs(optL[i]) do ctx:text(ln, x0 + 4, cy + 4 + (k - 1) * 10, "#FFFFFF") end
    buttons[i] = { x0, cy, pw, btnH }
    cy = cy + btnH + 3
  end
  if #msgLines > 0 then
    cy = cy + 1
    for _, l in ipairs(msgLines) do
      ctx:text(l, x0 + 1, cy, "#FF6B6B")
      cy = cy + 10
    end
  end
  overlay.buttons = buttons
  overlay.panel = { x0 - 5, y - 5, pw + 10, totalH + 10 }
end
-- 제작대 화면보다 위(알림 층 뒤)에 그려서 어둡게 가려지지 않게 함
if not pcall(hud.add, "shin_craft_quiz", drawCraftQuiz, { after = "toasts" }) then
  hud.add("shin_craft_quiz", drawCraftQuiz)
end

---------------------------------------------------------------- 타이틀 "Mods" 자리 → "리소스 팩" 바로가기
-- 모드 목록 화면으로 가지 못하게 클릭을 취소하고, 설정 → 리소스 팩 화면으로 자동 이동한다.
-- (게임에는 리소스 팩 화면을 직접 여는 함수가 없어서, 어디를 누를지 로그로 알려 주면 shinjaewon-options26.js 가 대신 클릭한다)
local rpStep = 0 -- 0: 대기, 1: 설정 화면이 열리길 기다리는 중
local rpWait = 0

local function sendClick(x, y)
  print(string.format("SHIN_CLICK %.2f %.2f %.2f %.2f", x, y, game.width(), game.height()))
end

local function titleButtons()
  local W, H = game.width(), game.height()
  local cy = H / 4 + 48 + 72 + 10 -- 설정/Mods 줄의 가운데 높이 (GUI 단위)
  return W / 2 - 51, W / 2 + 51, cy
end

on("mouse_click", function(e)
  if e.screen ~= "title" then return end
  local ox, mx, cy = titleButtons()
  if e.x >= mx - 49 and e.x <= mx + 49 and e.y >= cy - 10 and e.y <= cy + 10 then
    e:cancel()
    if e.action == "press" and rpStep == 0 then
      rpStep = 1
      rpWait = 0
      sendClick(ox, cy) -- 설정... 버튼 클릭
    end
  end
end)

on("tick", function()
  if rpStep == 1 then
    rpWait = rpWait + 1
    local s = game.screen()
    if s ~= nil and s ~= "title" and rpWait >= 8 then
      -- 설정 화면: 왼쪽 열 가운데, 리소스 팩 줄 (위에서부터 고정 위치)
      local W = game.width()
      rpStep = 0
      sendClick(W / 2 - 80, 169)
    elseif rpWait > 60 then
      rpStep = 0
    end
  end
end)

---------------------------------------------------------------- 서버 모드 (내 월드/LAN·릴레이 호스트일 때)
local function stripCodes(s) return (tostring(s):gsub("\194\167.", "")) end

on("chat_receive", function(e)
  local raw = stripCodes(e.message or "")
  local reqId, reqTok = raw:match("!shin (%d+) (%d+)")
  local ackId = raw:match("!shinack (%d+)")
  if not reqId and not ackId then return end
  -- 이 메시지는 시스템용이므로 화면에 보이지 않게 숨김
  if not pcall(e.cancel, e) then e.message = "" end
  if ackId then
    for i = #pendingAck, 1, -1 do
      if tostring(pendingAck[i].id) == ackId then table.remove(pendingAck, i) end
    end
    return
  end
  if safe(game.isSingleplayer) then -- 호스트(통합 서버)만 지급
    local name = raw:match("<([^>]+)>") or raw:match("^([%w_]+)[:%s]") or raw:match("%[([%w_]+)%]")
    local r = REWARDS[tonumber(reqId)]
    if name and r and reqTok == token(name, reqId) then
      pcall(commands.run, "give " .. name .. " minecraft:" .. r[1] .. " " .. r[2])
      pcall(commands.run, "msg " .. name .. " !shinack " .. reqId)
    end
  end
end)

---------------------------------------------------------------- 좌표 표시 (FPS 아래)
hud.add("shin_xyz", function(ctx)
  if game.screen() ~= nil then return end
  local x, y, z = player.pos()
  if not x then return end
  local line = string.format("X: %d  Y: %d  Z: %d", math.floor(x), math.floor(y), math.floor(z))
  local w = ctx:textWidth(line)
  ctx:rect(2, 14, w + 6, 11, 0x78000000)
  ctx:text(line, 5, 16, "#FFFFFF")
end)

---------------------------------------------------------------- 자동 저장: 갑자기 닫아도 아이템이 사라지지 않게 1분마다 저장
do
  local n = 0
  on("tick", function()
    n = n + 1
    if n % 1200 ~= 0 then return end
    if safe(game.inWorld) and safe(game.isSingleplayer) then pcall(commands.run, "save-all") end
  end)
end

---------------------------------------------------------------- 공허 구조 (청크가 늦게 로딩돼 Y -8000 까지 떨어지는 문제)
do
  local n, lastRescue = 0, -1000
  on("tick", function()
    n = n + 1
    if n % 5 ~= 0 then return end
    if not safe(game.inWorld) then return end
    local ok, x, y, z = pcall(player.pos)
    if not ok or type(y) ~= "number" or y > -80 then return end
    if n - lastRescue < 40 then return end
    lastRescue = n
    pcall(commands.run, "tp @s ~ 330 ~")
    pcall(commands.run, "effect give @s minecraft:slow_falling 40 0 true")
    pcall(commands.run, "effect give @s minecraft:resistance 10 4 true")
    notify("공허에서 구조되었어요")
  end)
end

---------------------------------------------------------------- 크리에이티브 차단 + 타이머
local function guardGamemode()
  local gm = safe(player.gamemode)
  if gm == "creative" then
    pcall(commands.run, "gamemode survival @s")
    notify("크리에이티브 모드는 사용할 수 없어요")
  end
  -- 서버 모드: 호스트는 같은 월드의 모든 플레이어를 서바이벌로 유지
  if safe(game.isSingleplayer) and tickCount % 400 == 0 then pcall(commands.run, "execute as @a[gamemode=creative] run gamemode survival @s") end
end

on("world_leave", function()
  active = nil
  sideQ = nil
  nextQuizAt = nil
  wrongRun = 0
  print("SHIN_STATE|quiz|0")
  ticks = 0
  overlay = nil
  gate = nil
  pendingAck = {}
end)

---------------------------------------------------------------- 오른쪽 퀴즈 (안 풀어도 됨)
local function sideAnswer(i)
  if not sideQ then return end
  local o = sideQ.q.options[i]
  if not o then return end
  if o.ok then
    correctTotal = correctTotal + 1
    streak = streak + 1
    local what = giveReward()
    if streak >= 3 then what = what .. " + " .. giveReward() end
    sideQ = nil
    ticks = 0
    print("SHIN_STATE|quiz|0")
    pcall(commands.run, "effect clear @s minecraft:invisibility")
    wrongRun = 0
    srvQuiz(9003)
    print("SHIN_QUIZR|ok|" .. tostring(what))
    notify("정답! 보상: " .. what .. "  (연속 " .. streak .. ")")
  else
    streak = 0
    local right = correctOf(sideQ.q)
    sideQ = nil
    ticks = 0
    wrongRun = wrongRun + 1
    if wrongRun >= 6 then -- 6연속 오답: 쓰러짐
      wrongRun = 0
      killPlayer()
      print("SHIN_QUIZR|dead|" .. tostring(right):gsub("[%c|]", " "))
      return
    end
    srvQuiz(9003)
    hurtPlayer()
    nextQuizAt = tickCount + 60 -- 3초 뒤 다음 문제
    print("SHIN_QUIZR|bad|" .. tostring(right):gsub("[%c|]", " ") .. "|" .. wrongRun)
  end
end

local SIDE_KEYS = { z = 1, x = 2, c = 3, v = 4 }
on("key", function(e)
  if not sideQ or e.action ~= "press" then return end
  local k = tostring(e.key or ""):lower()
  local n = SIDE_KEYS[k] or SIDE_KEYS[k:match("[%.%s_]([zxcv])$") or ""]
  if n then e:cancel(); sideAnswer(n) end
end)

on("mouse_click", function(e)
  if not sideQ or not sideQ.panel or e.screen == nil or e.screen == "title" then return end
  if gate and (e.screen == "container" or e.screen == "inventory") then return end
  if not inBox(e.x, e.y, table.unpack(sideQ.panel)) then return end
  e:cancel()
  if e.action == "press" then
    for i, b in ipairs(sideQ.buttons or {}) do
      if inBox(e.x, e.y, table.unpack(b)) then sideAnswer(i) break end
    end
  end
end)

local function drawSideQuiz(ctx)
  if not sideQ or not safe(game.inWorld) then return end
  local sc = game.screen()
  if sc == "title" or ((sc == "container" or sc == "inventory") and gate) then return end
  local W = game.width()
  local pw = math.floor(math.min(190, W / 2.4))
  local x0 = W - pw - 8
  local y = 24
  local UNITS = math.max(16, math.floor((pw - 8) / 6.4))
  local lines = {}
  local function add(text, color)
    for _, l in ipairs(wrap(text, UNITS)) do lines[#lines + 1] = { l, color } end
  end
  add("영어 퀴즈 (안 풀어도 돼요)", "#FFD24A")
  add("[" .. sideQ.q.tag .. "]  Z X C V 키 / 클릭", "#9FE0FF")
  add(sideQ.q.text, "#FFFFFF")
  local msgLines = sideQ.msg and wrap(sideQ.msg, UNITS) or {}
  local optL, totalOpt = {}, 0
  for i, o in ipairs(sideQ.q.options) do
    optL[i] = wrap(({ "Z", "X", "C", "V" })[i] .. ". " .. o.text, UNITS)
    totalOpt = totalOpt + (#optL[i] * 10 + 8) + 3
  end
  local totalH = 6 + #lines * 10 + 6 + totalOpt + (#msgLines > 0 and (#msgLines * 10 + 4) or 0) + 4
  ctx:rect(x0 - 5, y - 5, pw + 10, totalH + 10, 0xFF000000)
  ctx:rect(x0 - 4, y - 4, pw + 8, totalH + 8, 0xFF3C3C3C)
  ctx:rect(x0 - 3, y - 3, pw + 6, totalH + 6, 0xFF151515)
  local cy = y + 3
  for _, l in ipairs(lines) do ctx:text(l[1], x0 + 1, cy, l[2]); cy = cy + 10 end
  cy = cy + 6
  local buttons = {}
  for i, o in ipairs(sideQ.q.options) do
    local btnH = #optL[i] * 10 + 8
    ctx:rect(x0, cy, pw, btnH, 0xFF000000)
    ctx:rect(x0 + 1, cy + 1, pw - 2, btnH - 2, 0xFF6F6F6F)
    ctx:rect(x0 + 1, cy + 1, pw - 2, 1, 0xFFB5B5B5)
    ctx:rect(x0 + 1, cy + btnH - 3, pw - 2, 2, 0xFF3F3F3F)
    for k, ln in ipairs(optL[i]) do ctx:text(ln, x0 + 4, cy + 4 + (k - 1) * 10, "#FFFFFF") end
    buttons[i] = { x0, cy, pw, btnH }
    cy = cy + btnH + 3
  end
  for _, l in ipairs(msgLines) do cy = cy + 1; ctx:text(l, x0 + 1, cy, "#FF6B6B"); cy = cy + 10 end
  sideQ.buttons = buttons
  sideQ.panel = { x0 - 5, y - 5, pw + 10, totalH + 10 }
end
-- (문제는 이제 웹 페이지가 화면 가운데에 띄움: shinjaewon-quizui26.js)
local lagTune = nil
-- 이름이 버전마다 달라 두 가지 표기를 모두 시도 (없는 규칙은 조용히 무시됨)
local LAG_RULES = {
  "gamerule randomTickSpeed 1", "gamerule random_tick_speed 1",
  "gamerule doPatrolSpawning false", "gamerule spawn_patrols false",
  "gamerule doTraderSpawning false", "gamerule spawn_wandering_traders false",
  "gamerule doInsomnia false", "gamerule spawn_phantoms false",
  "gamerule spawn_wardens false", "gamerule doWardenSpawning false",
  "gamerule maxEntityCramming 8", "gamerule max_entity_cramming 8",
}
on("world_join", function() lagTune = tickCount + 100 end)

local function runTick()
  tickCount = tickCount + 1
  if not safe(game.inWorld) or not safe(player.exists) then ticks = 0; active = nil; return end
  if tickCount % 10 == 0 then guardGamemode() end
  -- 호스트 렉 줄이기: 월드에 들어오고 5초 뒤 한 번 가벼운 규칙 적용
  if lagTune and tickCount >= lagTune then
    lagTune = nil
    if safe(game.isSingleplayer) then
      for _, c in ipairs(LAG_RULES) do pcall(commands.run, c) end
    end
  end

  -- 응답이 없는 멀티플레이 보상: 직접 /give (OP 서버용)
  for i = #pendingAck, 1, -1 do
    if tickCount >= pendingAck[i].due then
      pcall(chat.command, pendingAck[i].cmd)
      table.remove(pendingAck, i)
    end
  end

  -- 문제가 떠 있는 동안에는 몬스터에게 맞아도 피해를 거의 안 받게 함 (풀기 전에는 움직일 수 없으므로)
  if nextQuizAt and not sideQ then
    if tickCount % 30 == 0 and safe(game.isSingleplayer) then
      pcall(commands.run, "effect give @s minecraft:resistance 3 4 true")
      pcall(commands.run, "effect give @s minecraft:invisibility 3 0 true")
    end
    if tickCount >= nextQuizAt then
      nextQuizAt = nil
      sideQ = { q = newCraftQuestion(), msg = nil }
      print("SHIN_STATE|quiz|1")
      srvQuiz(9002)
      emitQuiz(sideQ.q)
    end
    return
  end
  if sideQ then
    if tickCount % 30 == 0 and safe(game.isSingleplayer) then
      pcall(commands.run, "effect give @s minecraft:resistance 3 4 true")
      pcall(commands.run, "effect give @s minecraft:invisibility 3 0 true")
      pcall(commands.run, "effect give @s minecraft:fire_resistance 3 0 true")
      -- 이미 쫓아오던 몬스터는 잠깐 느리게 해서 멀어지게 함
      pcall(commands.run, "effect give @e[type=!player,distance=..12] minecraft:slowness 3 3 true")
    end
    return
  end
  local s = game.screen()
  if s ~= "title" then ticks = ticks + 1 end
  if ticks >= PERIOD then
    ticks = 0
    if game.screen() ~= nil then ticks = PERIOD return end -- 화면(상자/채팅 등)이 열려 있으면 닫힐 때까지 기다림
    sideQ = { q = newCraftQuestion(), msg = nil }
    print("SHIN_STATE|quiz|1")
    srvQuiz(9002)
    emitQuiz(sideQ.q)
  end
end

on("tick", function()
  local ok, err = pcall(runTick)
  if not ok then print("tick 오류: " .. tostring(err)) end
end)

-- 월드 만들기 / LAN 열기 화면: 게임 모드·치트 버튼을 실제로 비활성화 (월드 밖에서도 동작)
on("tick", function()
  if lockedMenu() then pcall(lockMenuButtons) end
end)

-- 첫 실행 때 게임이 띄우는 프로필 화면(Edit Profile)의 "완료" 버튼을 실제 위치에서 눌러 줌 (화면 크기와 상관없음)
local profileAuto, profileDone, profileWait, profileTries = false, false, 0, 0
on("screen_open", function(e)
  local ttl = tostring(e.title or "")
  if not profileDone and not profileAuto and (ttl:lower():find("profile", 1, true) or ttl:find("프로필", 1, true)) then
    profileAuto = true; profileWait = 0; profileTries = 0
  elseif profileAuto and not (ttl:lower():find("profile", 1, true) or ttl:find("프로필", 1, true)) then
    profileAuto = false; profileDone = true
  end
end)
on("tick", function()
  if not profileAuto then return end
  profileWait = profileWait + 1
  if profileWait < 4 or profileWait % 5 ~= 0 then return end
  profileTries = profileTries + 1
  if profileTries > 30 then profileAuto = false; profileDone = true; return end
  local c = safe(screens.current)
  if not c then return end
  local ok, ws = pcall(function() return c:widgets() end)
  if not ok or type(ws) ~= "table" then return end
  for _, w in ipairs(ws) do
    local ok2, txt = pcall(function() return tostring(w.text or "") end)
    if ok2 and (txt == "완료" or txt == "Done" or txt:find("완료", 1, true)) then
      local ok3, x, y, ww, hh = pcall(function() return w.x, w.y, w.width, w.height end)
      if ok3 and x then
        print(string.format("SHIN_CLICK %.2f %.2f %d %d", x + ww / 2, y + hh / 2, game.width(), game.height()))
        return
      end
    end
  end
end)

-- 멀티플레이 화면(목록/직접 연결/서버 추가)이 열리면 버튼·입력칸 위치를 웹 페이지에 알려 줌 (웹 페이지가 하나의 입력창으로 대신 조작)
do
  local want, wait, tries = nil, 0, 0
  on("screen_open", function(e)
    local sc = tostring(e.screen or "")
    if sc == "multiplayer" or sc == "other" then want = { sc, tostring(e.title or "") }; wait = 0; tries = 0 end
  end)
  on("tick", function()
    if not want then return end
    wait = wait + 1
    if wait < 6 or wait % 4 ~= 0 then return end
    tries = tries + 1
    if tries > 12 then want = nil return end
    local c = safe(screens.current)
    if not c then return end
    local ok, ws = pcall(function() return c:widgets() end)
    if not ok or type(ws) ~= "table" or #ws == 0 then return end
    local parts = {}
    for _, w in ipairs(ws) do
      local ok2, x, y, ww, hh, tx, ac = pcall(function() return w.x, w.y, w.width, w.height, w.text, w.active end)
      if ok2 and x then
        parts[#parts + 1] = "{\"x\":" .. math.floor(x) .. ",\"y\":" .. math.floor(y) .. ",\"w\":" .. math.floor(ww) .. ",\"h\":" .. math.floor(hh) .. ",\"t\":" .. jstr(tx or "") .. ",\"a\":" .. ((ac and "true") or "false") .. "}"
      end
    end
    print("SHIN_MP|" .. want[1] .. "|" .. tostring(want[2]):gsub("[%c|]", " ") .. "|" .. game.width() .. "|" .. game.height() .. "|[" .. table.concat(parts, ",") .. "]")
    want = nil
  end)
end

-- 웹 페이지의 모바일 조작 화면이 월드/화면 상태를 알 수 있게 알림 (바뀔 때만)
do
  local lastWorld, lastScreen, lastHeld, lastOff, n = nil, nil, nil, nil, 0
  on("tick", function()
    n = n + 1
    if n % 4 ~= 0 then return end
    local w = safe(game.inWorld) and true or false
    local s = (safe(game.screen) ~= nil) and true or false
    if w ~= lastWorld then lastWorld = w; print("SHIN_STATE|world|" .. (w and "1" or "0")) end
    if s ~= lastScreen then lastScreen = s; print("SHIN_STATE|screen|" .. (s and "1" or "0")) end
    -- 들고 있는 아이템이 바뀌거나 개수가 줄면 알림 (모바일: 블록을 놓았는지 확인용)
    local key = "none"
    if w then
      local ok, h = pcall(player.heldItem)
      if ok and type(h) == "table" and h.id then key = tostring(h.id) .. "|" .. tostring(h.count or 1) end
    end
    if key ~= lastHeld then lastHeld = key; print("SHIN_STATE|held|" .. key) end
    -- 보조손 아이템 (방패 자동 올리기용)
    local okey = "none"
    if w then
      local ok, h = pcall(player.offhandItem)
      if ok and type(h) == "table" and h.id then okey = tostring(h.id) end
    end
    if okey ~= lastOff then lastOff = okey; print("SHIN_STATE|off|" .. okey) end
  end)
end

---------------------------------------------------------------- 쉬는 시간: 웹 페이지가 요청하면 월드 저장
keys.bind({ id = "shin_save_close", label = "월드 저장 (쉬는 시간 자동)", default = "f10", onPress = function()
  pcall(commands.run, "save-all flush")
  print("SHIN_SAVED")
end })

---------------------------------------------------------------- 적응형 시야 거리 (렉이 심하면 자동으로 줄이고, 여유가 생기면 되돌림)
do
  local FPS_LOW, FPS_HIGH = 24, 58          --@@FPSLOW@@
  local n, lowCount, highCount, cooldown = 0, 0, 0, 0
  local maxRD, lastSet, lastRaiseAt, noRaiseUntil = nil, nil, -1000, 0
  local function rd() local ok, v = pcall(game.option, "renderDistance"); if ok and type(v) == "number" then return v end end
  on("tick", function()
    n = n + 1
    if n % 20 ~= 0 then return end                       -- 1초마다
    if not safe(game.inWorld) or safe(game.screen) ~= nil then lowCount, highCount = 0, 0; return end
    local cur = rd(); if not cur then return end
    -- 사용자가 직접 바꾼 값이면 그 값을 새 기준으로 삼음
    if lastSet ~= nil and cur ~= lastSet then maxRD = cur; lastSet = nil end
    if maxRD == nil then maxRD = cur end
    local fps = safe(game.fps); if type(fps) ~= "number" then return end
    if cooldown > 0 then cooldown = cooldown - 1; return end
    if fps < FPS_LOW then
      lowCount = lowCount + 1; highCount = 0
      if lowCount >= 4 and cur > 3 then
        if n - lastRaiseAt < 20 * 40 then noRaiseUntil = n + 20 * 300; maxRD = cur - 1 end  -- 올리자마자 떨어졌으면 한동안 올리지 않음
        pcall(game.setOption, "renderDistance", cur - 1); lastSet = cur - 1; lowCount = 0; cooldown = 8
        print("적응형 시야 거리: " .. cur .. " -> " .. (cur - 1) .. " (FPS " .. fps .. ")")
      end
    elseif fps >= FPS_HIGH then
      highCount = highCount + 1; lowCount = 0
      if highCount >= 20 and cur < (maxRD or cur) and n > noRaiseUntil then
        pcall(game.setOption, "renderDistance", cur + 1); lastSet = cur + 1; highCount = 0; cooldown = 8; lastRaiseAt = n
        print("적응형 시야 거리: " .. cur .. " -> " .. (cur + 1) .. " (FPS " .. fps .. ")")
      end
    else
      lowCount, highCount = 0, 0
    end
  end)
end

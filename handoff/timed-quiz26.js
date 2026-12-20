/* shinjaewon 40초 퀴즈 — 월드에 있는 동안 40초마다 화면 오른쪽 가운데에 영어 문제를 내고,
   맞히면 빠른 진행을 돕는 (너무 좋지 않은) 아이템을 /give 로 지급합니다.
   - 답하기: 게임 화면에서 Enter → 객관식은 1~4, 주관식은 영어로 입력한 뒤 Enter
   - 싱글플레이에서만 동작합니다 (치트가 켜진 월드). 멀티플레이에서는 나오지 않아요. */
(function () {
	"use strict";
	var PERIOD = 40000;   // 문제 주기
	var LIFETIME = 30000; // 문제가 떠 있는 시간
	var bank = function () { return window.__shQuizBank; };

	/* ── 보상: 흔한 것 위주, 다이아/황금사과/네더라이트 같은 건 없음 ── */
	var COMMON = [
		["cooked_beef", 5, "스테이크 5개"], ["bread", 6, "빵 6개"], ["torch", 16, "횃불 16개"], ["planks", 16, "나무 판자 16개"],
		["coal", 8, "석탄 8개"], ["cobblestone", 24, "조약돌 24개"], ["stick", 12, "막대기 12개"], ["apple", 4, "사과 4개"],
		["arrow", 16, "화살 16개"], ["log", 8, "원목 8개"], ["cooked_porkchop", 5, "구운 돼지고기 5개"], ["carrot", 6, "당근 6개"]
	];
	var UNCOMMON = [
		["iron_ingot", 3, "철 주괴 3개"], ["stone_pickaxe", 1, "돌 곡괭이"], ["stone_axe", 1, "돌 도끼"], ["stone_sword", 1, "돌 검"],
		["stone_shovel", 1, "돌 삽"], ["furnace", 1, "화로"], ["crafting_table", 1, "제작대"], ["bucket", 1, "양동이"],
		["leather_chestplate", 1, "가죽 갑옷"], ["bow", 1, "활"], ["bed", 1, "침대"], ["gold_ingot", 2, "금 주괴 2개"]
	];
	function rollReward(count) {
		var out = [], used = {};
		for (var i = 0; i < count; i++) {
			var list = Math.random() < 0.72 ? COMMON : UNCOMMON, r;
			var guard = 0;
			do { r = list[Math.floor(Math.random() * list.length)]; guard++; } while (used[r[0]] && guard < 10);
			used[r[0]] = 1; out.push(r);
		}
		return out;
	}

	/* ── 게임과의 연결 (26.2) ── */
	var lastGood = 0;
	var cmdQueue = [], sending = false;
	function fire(type, key, code, extra) {
		var kc = key === "Enter" ? 13 : (key.length === 1 ? ({ "/": 191, " ": 32, ":": 186, "_": 189, "@": 50 }[key] || key.toUpperCase().charCodeAt(0)) : 0);
		var ev = new KeyboardEvent(type, Object.assign({ key: key, code: code, keyCode: kc, which: kc, bubbles: true, cancelable: true }, extra || {}));
		(document.activeElement && document.activeElement !== document.body ? document.activeElement : (document.querySelector("canvas") || window)).dispatchEvent(ev);
		if (!ev.defaultPrevented) window.dispatchEvent(ev);
	}
	function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
	var CODES = { "/": "Slash", " ": "Space", ":": "Semicolon", "_": "Minus", "@": "Digit2" };
	function codeOf(ch) { if (CODES[ch]) return CODES[ch]; if (/[a-z]/i.test(ch)) return "Key" + ch.toUpperCase(); if (/[0-9]/.test(ch)) return "Digit" + ch; return ""; }
	async function sendChat(text) {
		sending = true;
		try {
			fire("keydown", "t", "KeyT"); fire("keyup", "t", "KeyT");
			await sleep(350);
			for (var i = 0; i < text.length; i++) {
				var ch = text[i], c = codeOf(ch);
				fire("keydown", ch, c); fire("keypress", ch, c); fire("keyup", ch, c);
				await sleep(12);
			}
			fire("keydown", "Enter", "Enter"); fire("keyup", "Enter", "Enter");
			await sleep(250);
		} catch (e) {}
		sending = false;
	}
	setInterval(function () { if (!sending && cmdQueue.length && !st) { sendChat(cmdQueue.shift()); } }, 600);
	window.__shHud = function () {};

	/* ── 화면 ── */
	var panel = null, st = null; // st: 현재 문제 상태
	var elapsed = 0, nextAt = PERIOD, lastTick = 0, score = 0, tried = 0;

	function el(tag, css, text) {
		var e = document.createElement(tag);
		if (css) e.style.cssText = css;
		if (text != null) e.textContent = text;
		return e;
	}
	function locked() { return !!document.pointerLockElement; }

	function buildPanel() {
		var p = el("div", "position:fixed;right:10px;top:50%;transform:translateY(-50%);z-index:2147483000;width:min(300px,42vw);" +
			"box-sizing:border-box;padding:12px 12px 10px;background:rgba(18,18,18,.86);color:#fff;border:3px solid #000;" +
			"box-shadow:inset -3px -3px 0 rgba(0,0,0,.5),inset 3px 3px 0 rgba(255,255,255,.18);border-radius:4px;" +
			"font-family:'Malgun Gothic','Apple SD Gothic Neo',sans-serif;pointer-events:none;");
		p._head = el("div", "display:flex;justify-content:space-between;font-size:12px;color:#ffd24a;font-weight:bold;margin-bottom:6px;");
		p._title = el("span", "", "⚡ 영어 퀴즈");
		p._time = el("span", "", "");
		p._head.appendChild(p._title); p._head.appendChild(p._time);
		p._bar = el("div", "height:4px;background:#333;margin-bottom:8px;");
		p._fill = el("div", "height:100%;width:100%;background:#5cb85c;");
		p._bar.appendChild(p._fill);
		p._q = el("div", "font-size:14px;line-height:1.45;font-weight:bold;white-space:pre-wrap;margin-bottom:8px;");
		p._list = el("div", "display:flex;flex-direction:column;gap:5px;");
		p._input = el("div", "display:none;margin-top:4px;padding:6px 8px;background:#000;border:2px solid #888;font:14px/1.4 Consolas,monospace;min-height:20px;word-break:break-all;");
		p._hint = el("div", "margin-top:6px;font-size:11px;color:#bbb;line-height:1.4;white-space:pre-wrap;");
		[p._head, p._bar, p._q, p._list, p._input, p._hint].forEach(function (c) { p.appendChild(c); });
		return p;
	}

	function newQuestion() {
		var b = bank();
		if (!b) return;
		var q = Math.random() < 0.5 ? b.mc() : b.sub();
		if (!panel) panel = buildPanel();
		document.documentElement.appendChild(panel);
		st = { q: q, born: performance.now(), typing: false, text: "", done: false, buttons: [] };
		panel._q.textContent = q.text;
		panel._list.innerHTML = "";
		panel._input.style.display = "none";
		panel._fill.style.background = "#5cb85c";
		if (q.kind === "mc") {
			q.options.forEach(function (o, i) {
				var bt = el("button", "text-align:left;padding:6px 8px;font:bold 13px 'Malgun Gothic',sans-serif;color:#fff;background:#555;border:2px solid #000;cursor:pointer;", (i + 1) + ". " + o.text);
				bt.addEventListener("click", function () { answerMC(i); });
				panel._list.appendChild(bt); st.buttons.push(bt);
			});
		} else {
			panel._list.appendChild(el("div", "font-size:12px;color:#9fd;", q.hint));
		}
		refreshHint();
	}

	function refreshHint() {
		if (!st || st.done) return;
		var mc = st.q.kind === "mc";
		if (st.typing) {
			panel._hint.textContent = mc ? "1~4 번을 누르세요 (Esc: 취소)" : "영어로 입력하고 Enter로 제출 (Esc: 취소)";
			panel._input.style.display = mc ? "none" : "block";
			panel._input.textContent = st.text + "▌";
		} else {
			panel._hint.textContent = locked() ? "Enter 를 눌러 답하기" + (mc ? " → 1~4" : " → 영어로 입력 → Enter")
				: (mc ? "버튼을 눌러 답하거나, 게임 화면에서 Enter" : "게임 화면에서 Enter 를 눌러 답하세요");
			panel._input.style.display = "none";
		}
		panel.style.pointerEvents = locked() ? "none" : "auto";
	}

	function finish(ok, msg) {
		if (!st || st.done) return;
		st.done = true; st.typing = false;
		tried++; if (ok) score++;
		panel._hint.textContent = msg;
		panel._input.style.display = "none";
		panel._fill.style.background = ok ? "#5cb85c" : "#c9302c";
		panel.style.pointerEvents = "none";
		var gone = st;
		setTimeout(function () { if (st === gone) { if (panel.parentNode) panel.parentNode.removeChild(panel); st = null; } }, ok ? 3500 : 3000);
	}

	function giveRewards(count) {
		var rs = rollReward(count), names = [];
		rs.forEach(function (r) { cmdQueue.push("/give @p minecraft:" + r[0] + " " + r[1]); names.push(r[2]); });
		return names.join(", ");
	}

	function answerMC(i) {
		if (!st || st.done || st.q.kind !== "mc") return;
		var ok = st.q.options[i] && st.q.options[i].ok;
		st.buttons.forEach(function (b, k) { if (st.q.options[k].ok) b.style.background = "#3a8c2f"; else if (k === i) b.style.background = "#a33"; });
		if (ok) finish(true, "정답! 보상: " + giveRewards(1));
		else finish(false, "오답! 초록색이 정답이었어요.");
	}
	function answerSub() {
		if (!st || st.done || st.q.kind !== "sub") return;
		if (!st.text.trim()) return;
		if (st.q.check(st.text)) finish(true, "정답! 보상: " + giveRewards(2));
		else finish(false, "오답! 정답: " + st.q.answers[0] + ".");
	}

	/* ── 키보드: Enter 로 답하기 시작 → 눌린 키를 게임에 넘기지 않고 가로챔 ── */
	function onKeyDown(e) {
		if (!st || st.done) return;
		if (!st.typing) {
			if (e.key === "Enter" && locked() && !e.repeat) {
				st.typing = true; st.text = "";
				refreshHint();
				e.stopImmediatePropagation(); e.preventDefault();
			}
			return;
		}
		e.stopImmediatePropagation(); e.preventDefault();
		if (e.key === "Escape") { st.typing = false; refreshHint(); return; }
		if (st.q.kind === "mc") {
			var n = parseInt(e.key, 10);
			if (n >= 1 && n <= 4) { st.typing = false; answerMC(n - 1); }
			return;
		}
		if (e.key === "Enter") { st.typing = false; answerSub(); if (st && !st.done) refreshHint(); return; }
		if (e.key === "Backspace") { st.text = st.text.slice(0, -1); }
		else if (e.key && e.key.length === 1 && st.text.length < 140) { st.text += e.key; }
		refreshHint();
	}
	function swallowPress(e) {
		if (st && st.typing) { e.stopImmediatePropagation(); e.preventDefault(); }
	}
	window.addEventListener("keydown", onKeyDown, true);
	window.addEventListener("keypress", swallowPress, true);
	window.addEventListener("beforeinput", swallowPress, true);

	/* ── 타이머: 월드 안(싱글플레이)에서만, 로딩 화면이 아닐 때만 흐름 ── */
	function active() {
		var now = performance.now();
		return !!document.pointerLockElement && !document.hidden;
	}
	setInterval(function () {
		var now = performance.now(), dt = lastTick ? now - lastTick : 0;
		lastTick = now;
		if (dt > 1000) dt = 250;
		if (!active()) {
			if (!document.pointerLockElement && (st || panel) && !(st && st.typing)) { // 월드를 나가면 정리
				if (panel && panel.parentNode) panel.parentNode.removeChild(panel);
				st = null; elapsed = 0; nextAt = PERIOD;
			}
			return;
		}
		if (st && st.typing && !locked()) { st.typing = false; refreshHint(); } // 마우스 잠금이 풀리면(Esc/창 열기) 입력 모드 해제
		elapsed += dt;
		if (!st && elapsed >= nextAt) {
			nextAt = elapsed + PERIOD;
			newQuestion();
		}
		if (st && !st.done) {
			var left = LIFETIME - (now - st.born);
			panel._time.textContent = Math.max(0, Math.ceil(left / 1000)) + "초";
			panel._fill.style.width = Math.max(0, Math.min(100, left / LIFETIME * 100)) + "%";
			if (left <= 0) finish(false, "시간 초과! 다음 문제를 기다리세요.");
			else refreshHint();
		}
	}, 250);

	window.__shQuizTest = { ask: newQuestion, state: function () { return st; }, queue: cmdQueue, send: sendChat };
})();

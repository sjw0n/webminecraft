/* shinjaewon 영어 퀴즈 (26.2) — 싱글플레이 / 멀티플레이 모두 동작
   1) 플레이 중 40초마다: 문제를 풀 때까지 화면이 막힙니다 (닫기/건너뛰기/시간초과 없음).
      맞히면 아이템 지급: 싱글플레이는 서버에 직접(채팅 입력 없이), 멀티플레이는 채팅 명령(서버가 허용할 때만).
   2) 제작대: 재료를 놓고 "결과 아이템"을 꺼내려고 누르면 꺼내지지 않고 문제가 뜹니다. 맞히면 그다음 한 번만 꺼낼 수 있습니다.
   - 싱글플레이 보상은 "치트 허용" 월드여야 지급됩니다. */
(function () {
	"use strict";
	var PERIOD = 40000;
	var bank = function () { return window.__shQuizBank; };
	var now = function () { return performance.now(); };

	/* ═══ 네트워크 관찰: 싱글플레이(서버 워커) + 멀티플레이(WebSocket) ═══ */
	var srv = null, lastSv = 0;
	var CRAFT_STR = "container.crafting";
	function scan(buf) {
		try {
			var a = new Uint8Array(buf), n = CRAFT_STR.length;
			if (a.length < 30 || a.length > 4000) return false;
			outer: for (var i = 0; i + n <= a.length; i++) {
				for (var j = 0; j < n; j++) if (a[i + j] !== CRAFT_STR.charCodeAt(j)) continue outer;
				return true;
			}
		} catch (e) {}
		return false;
	}
	var RW = window.Worker;
	window.Worker = function (u, o) {
		var w = new RW(u, o), op = w.postMessage; w.__shRaw = op;
		w.postMessage = function (m) {
						try {
				if (m && m.ch === "~!SVDATA") {
					srv = w; lastSv = now();
					if (m.dat && m.dat.byteLength > 4) scanTicks(m.dat);
					if (m.dat && m.dat.byteLength > 6) {
						var nb = filterFrames(m.dat);
						if (nb === null) return;
						if (nb !== m.dat) return op.call(w, { ch: m.ch, dat: nb });
					}
				}
			} catch (e) {}
			return op.apply(w, arguments);
		};
		w.addEventListener("message", function (e) {
			var d = e.data;
			if (d && d.ch === "~!SVDATA" && d.dat && scan(d.dat)) onCraftingOpen();
		});
		return w;
	};
	window.Worker.prototype = RW.prototype;

	var RWS = window.WebSocket;
	if (RWS) {
		window.WebSocket = function (u, p) {
			var ws = p === undefined ? new RWS(u) : new RWS(u, p);
			ws.addEventListener("message", function (e) {
				var d = e.data;
				if (d instanceof ArrayBuffer) { if (scan(d)) onCraftingOpen(); }
				else if (typeof Blob !== "undefined" && d instanceof Blob && d.size < 4000) d.arrayBuffer().then(function (b) { if (scan(b)) onCraftingOpen(); });
			});
			return ws;
		};
		window.WebSocket.prototype = RWS.prototype;
		["CONNECTING", "OPEN", "CLOSING", "CLOSED"].forEach(function (k) { window.WebSocket[k] = RWS[k]; });
	}
	// 플레이 상태 판별: 게임이 매 틱 보내는 "틱 끝" 패킷([길이 1][id 13])을 연속으로 본 뒤에만 서버로 명령을 보냄
	// (접속/설정 단계에서 명령 패킷을 보내면 서버가 연결을 끊음)
	var tickSeen = 0, playSince = 0, lastTickAt = 0;
	function noteTicks(n) {
		var t = now();
		if (t - lastTickAt > 1500) { tickSeen = 0; playSince = 0; }
		lastTickAt = t; tickSeen += n;
		if (!playSince && tickSeen >= 40) playSince = t;
	}
	function isSingleplayer() { return !!srv && now() - lastSv < 2500; }
	function inGame() { return isSingleplayer() && playSince > 0 && now() - lastTickAt < 1500 && now() - playSince > 3000; }
	function canSendReward() { return !!srv && playSince > 0 && now() - lastTickAt < 60000; } // 일시정지 중에도 보낼 수 있게 느슨하게

	/* ═══ 크리에이티브 차단 ═══ */
	var toastEl = null, toastTimer = 0;
	function toast(msg) {
		if (!toastEl) { toastEl = document.createElement("div"); toastEl.style.cssText = "position:fixed;left:50%;top:14%;transform:translateX(-50%);z-index:2147483500;padding:10px 18px;background:rgba(160,30,30,.95);color:#fff;border:3px solid #000;border-radius:4px;font:bold 15px 'Malgun Gothic',sans-serif;pointer-events:none;"; }
		toastEl.textContent = msg; document.documentElement.appendChild(toastEl);
		clearTimeout(toastTimer); toastTimer = setTimeout(function () { if (toastEl.parentNode) toastEl.parentNode.removeChild(toastEl); }, 2600);
	}
	function scanTicks(buf) {
		try {
			var a = new Uint8Array(buf), o = 0, n = 0;
			while (o + 4 <= a.length) {
				var len = a[o] | (a[o + 1] << 8) | (a[o + 2] << 16) | (a[o + 3] << 24);
				if (len < 0 || o + 4 + len > a.length) break;
				if (len === 1 && a[o + 4] === 13) n++;
				o += 4 + len;
			}
			if (n) noteTicks(n);
		} catch (e) {}
	}
	function isCreativeCmd(s) { s = String(s).toLowerCase(); return /game\s*mode/.test(s) && /creative|(^|\s)(c|1)(\s|$)/.test(s); }
	function filterFrames(buf) {
		try { if (localStorage.getItem("shin_nofilter")) return buf; } catch (e) {} // c2s 패킷 묶음에서 크리에이티브 명령(id 7)만 제거
		try {
			var a = new Uint8Array(buf), o = 0, keep = [], dropped = false;
			while (o + 4 <= a.length) {
				var len = a[o] | (a[o + 1] << 8) | (a[o + 2] << 16) | (a[o + 3] << 24);
				if (len < 0 || o + 4 + len > a.length) return buf;
				var bad = false;
				if (len > 2 && a[o + 4] === 7) { var sl = a[o + 5]; if (sl < 128 && sl + 2 <= len) bad = isCreativeCmd(new TextDecoder().decode(a.subarray(o + 6, o + 6 + sl))); }
				if (bad) dropped = true; else keep.push(a.subarray(o, o + 4 + len));
				o += 4 + len;
			}
			if (!dropped) return buf;
			toast("크리에이티브 모드는 사용할 수 없어요");
			var total = 0; keep.forEach(function (k) { total += k.length; });
			if (!total) return null;
			var out = new Uint8Array(total), p = 0; keep.forEach(function (k) { out.set(k, p); p += k.length; });
			return out.buffer;
		} catch (e) { return buf; }
	}
	setInterval(function () { // 어떤 방법으로든 크리에이티브가 되면 1초 안에 서바이벌로 되돌림
		if (!inGame()) return;
		quietFeedback();
		sendPacketCommand("execute as @s[gamemode=creative] run gamemode survival @s");
	}, 1000);

	/* ═══ 명령 보내기 ═══ */
	function sendPacketCommand(cmd) { // 싱글플레이: 채팅창을 거치지 않고 서버 워커에 바로 전달
		if (!srv) return false;
		var b = new TextEncoder().encode(cmd);
		if (b.length > 120) return false;
		var p = [7, b.length].concat(Array.prototype.slice.call(b));
		var f = new Uint8Array(4 + p.length);
		new DataView(f.buffer).setUint32(0, p.length, true);
		f.set(p, 4);
		(srv.__shRaw || srv.postMessage).call(srv, { ch: "~!SVDATA", dat: f.buffer });
		return true;
	}
	var chatQueue = [], chatBusy = false;
	function fire(type, key, code) {
		var kc = key === "Enter" ? 13 : key === "Escape" ? 27 : (key.length === 1 ? ({ "/": 191, " ": 32, ":": 186, "_": 189, "@": 50 }[key] || key.toUpperCase().charCodeAt(0)) : 0);
		var ev = new KeyboardEvent(type, { key: key, code: code, keyCode: kc, which: kc, bubbles: true, cancelable: true });
		var t = document.querySelector("canvas") || window;
		t.dispatchEvent(ev);
		if (!ev.defaultPrevented) window.dispatchEvent(ev);
	}
	function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
	function codeOf(ch) { var C = { "/": "Slash", " ": "Space", ":": "Semicolon", "_": "Minus", "@": "Digit2" }; if (C[ch]) return C[ch]; if (/[a-z]/i.test(ch)) return "Key" + ch.toUpperCase(); if (/[0-9]/.test(ch)) return "Digit" + ch; return ""; }
	async function typeChat(text) { // 멀티플레이 대체: 키 입력으로 채팅 명령 전송
		chatBusy = true;
		try {
			fire("keydown", "t", "KeyT"); fire("keyup", "t", "KeyT"); await sleep(350);
			for (var i = 0; i < text.length; i++) { var ch = text[i], c = codeOf(ch); fire("keydown", ch, c); fire("keypress", ch, c); fire("keyup", ch, c); await sleep(12); }
			fire("keydown", "Enter", "Enter"); fire("keyup", "Enter", "Enter"); await sleep(250);
		} catch (e) {}
		chatBusy = false;
	}
	setInterval(function () { if (!chatBusy && chatQueue.length && !st && document.pointerLockElement) typeChat(chatQueue.shift()); }, 600);

	/* 보상: 싱글플레이는 서버에 give 명령 패킷을 직접 보냅니다 (채팅창 입력 없음, 채팅에도 안 뜸).
	   월드의 "치트 허용"은 shinjaewon-world26.js 가 항상 켜 두므로 사용자가 설정할 필요가 없습니다. */
	var REW = window.__shRewards || [];
	function quietFeedback() {
		if (!srv || srv.__shQuiet) return;
		srv.__shQuiet = true;
		sendPacketCommand("gamerule send_command_feedback false");
		sendPacketCommand("gamerule log_admin_commands false");
	}
	function giveReward(id, sp) {
		var r = REW[id - 1]; if (!r) return false;
		if (sp === undefined) sp = isSingleplayer();
		if (sp) { if (!canSendReward()) { setTimeout(function () { giveReward(id, true); }, 1500); return true; } quietFeedback(); return sendPacketCommand("give @s minecraft:" + r[0] + " " + r[1]); }
		chatQueue.push("/give @s minecraft:" + r[0] + " " + r[1]); // 멀티플레이: 서버가 허용(OP)해야 지급됨
		return true;
	}
	function rollReward() {
		var common = Math.random() < 0.72, n = (REW.length / 2) | 0;
		return (common ? 0 : n) + 1 + Math.floor(Math.random() * n);
	}

	/* ═══ 전체 화면 모달 (풀기 전에는 닫을 수 없음) ═══ */
	var modal = null, st = null, elapsed = 0, lastTick = 0, nextAt = PERIOD;
	function el(tag, css, text) { var e = document.createElement(tag); if (css) e.style.cssText = css; if (text != null) e.textContent = text; return e; }
	var FONT = "'Malgun Gothic','Apple SD Gothic Neo',sans-serif";

	function build() {
		var bd = el("div", "position:fixed;inset:0;z-index:2147483600;background:rgba(0,0,0,.78);display:flex;align-items:center;justify-content:center;font-family:" + FONT + ";");
		var p = el("div", "box-sizing:border-box;width:min(560px,92vw);padding:22px 24px 18px;background:#1b1b1b;color:#fff;border:4px solid #000;box-shadow:inset -4px -4px 0 rgba(0,0,0,.5),inset 4px 4px 0 rgba(255,255,255,.18);border-radius:4px;");
		p._title = el("div", "font-size:15px;color:#ffd24a;font-weight:bold;margin-bottom:4px;");
		p._sub = el("div", "font-size:12px;color:#bbb;margin-bottom:14px;");
		p._q = el("div", "font-size:20px;line-height:1.5;font-weight:bold;white-space:pre-wrap;margin-bottom:14px;");
		p._list = el("div", "display:flex;flex-direction:column;gap:8px;");
		p._input = el("input", "display:none;width:100%;box-sizing:border-box;margin-top:6px;padding:10px 12px;font:18px Consolas,monospace;color:#fff;background:#000;border:2px solid #888;outline:none;");
		p._input.type = "text"; p._input.autocomplete = "off"; p._input.spellcheck = false; p._input.setAttribute("autocapitalize", "off");
		p._ok = el("button", "display:none;margin-top:10px;padding:9px 16px;font:bold 15px " + FONT + ";color:#fff;background:#3a8c2f;border:2px solid #000;cursor:pointer;", "확인 (Enter)");
		p._msg = el("div", "margin-top:12px;min-height:20px;font-size:14px;font-weight:bold;");
		[p._title, p._sub, p._q, p._list, p._input, p._ok, p._msg].forEach(function (c) { p.appendChild(c); });
		bd.appendChild(p); bd._p = p;
		["keydown", "keyup", "keypress", "beforeinput", "mousedown", "mouseup", "mousemove", "click", "dblclick", "wheel", "contextmenu", "pointerdown", "pointerup", "pointermove", "touchstart", "touchend", "touchmove"].forEach(function (tt) {
			bd.addEventListener(tt, function (e) { e.stopPropagation(); });
		});
		p._input.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); submitText(); } });
		p._ok.addEventListener("click", submitText);
		bd.addEventListener("mousedown", function () { if (st && st.q && st.q.kind === "sub" && !st.busy) setTimeout(function () { p._input.focus(); }, 0); });
		return bd;
	}
	function nextQuestion() {
		var b = bank(); if (!b || !st) return;
		var q = Math.random() < 0.5 ? b.mc() : b.sub();
		st.q = q; st.busy = false;
		var p = modal._p;
		p._q.textContent = q.text; p._list.innerHTML = ""; p._msg.textContent = "";
		if (q.kind === "mc") {
			p._input.style.display = "none"; p._ok.style.display = "none";
			p._sub.textContent = "정답 번호를 누르거나 클릭하세요 (1~4)";
			q.options.forEach(function (o, i) {
				var bt = el("button", "text-align:left;padding:12px 14px;font:bold 16px " + FONT + ";color:#fff;background:#555;border:2px solid #000;cursor:pointer;", (i + 1) + ". " + o.text);
				bt.addEventListener("click", function () { answerMC(i); });
				p._list.appendChild(bt);
			});
		} else {
			p._sub.textContent = "영어로 입력하고 Enter 를 누르세요";
			p._list.appendChild(el("div", "font-size:14px;color:#9fd;", q.hint || ""));
			p._input.style.display = "block"; p._ok.style.display = "inline-block";
			p._input.value = ""; setTimeout(function () { p._input.focus(); }, 30);
		}
	}
	function show(kind) { // "timed" | "craft"
		if (st || !bank()) return;
		if (!modal) modal = build();
		st = { kind: kind, q: null, busy: false }; window.__shQuizActive = true;
		modal._p._title.textContent = kind === "craft" ? "🛠 결과 아이템을 꺼내려면 문제를 풀어야 해요" : "⚡ 영어 퀴즈 — 풀어야 계속할 수 있어요";
		document.documentElement.appendChild(modal);
		st.sp = isSingleplayer(); st.exitedLock = !!document.pointerLockElement;
		try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) {}
		nextQuestion();
	}
	function wrong(correctText) {
		if (!st) return;
		st.busy = true;
		modal._p._msg.style.color = "#ff6b6b";
		modal._p._msg.textContent = "오답! 정답: " + correctText + "  — 새 문제로 다시 도전하세요";
		setTimeout(function () { if (st) nextQuestion(); }, 2000);
	}
	function resumeGame() { // 퀴즈 때문에 열린 일시정지 메뉴를 닫고 마우스를 다시 잠금
		try {
			var c = document.querySelector("#game_frame canvas") || document.querySelector("canvas");
			if (document.pointerLockElement) return;
			fire("keydown", "Escape", "Escape"); fire("keyup", "Escape", "Escape");
			setTimeout(function () { try { if (!document.pointerLockElement && c) c.requestPointerLock(); } catch (e) {} }, 120);
		} catch (e) {}
	}
	function right() {
		st.busy = true;
		var p = modal._p, msg, kind = st.kind;
		if (kind === "timed") {
			var id = rollReward(); giveReward(id, st.sp);
			msg = "정답! 보상: " + (REW[id - 1] ? REW[id - 1][2] : "");
		} else { msg = "정답! 이제 결과 아이템을 한 번 꺼낼 수 있어요"; passUntil = now() + 15000; }
		p._msg.style.color = "#6bff8a"; p._msg.textContent = msg;
		setTimeout(function () {
			var wasLocked = st && st.exitedLock;
			if (modal && modal.parentNode) modal.parentNode.removeChild(modal);
			st = null; window.__shQuizActive = false; elapsed = 0; nextAt = PERIOD;
			if (wasLocked && kind === "timed") resumeGame();
		}, 1400);
	}
	function answerMC(i) {
		if (!st || st.busy || !st.q || st.q.kind !== "mc") return;
		var btns = modal._p._list.children;
		for (var k = 0; k < btns.length; k++) { if (st.q.options[k].ok) btns[k].style.background = "#3a8c2f"; else if (k === i) btns[k].style.background = "#a33"; }
		if (st.q.options[i] && st.q.options[i].ok) right();
		else { var c = st.q.options.filter(function (o) { return o.ok; })[0]; wrong(c ? c.text : ""); }
	}
	function submitText() {
		if (!st || st.busy || !st.q || st.q.kind !== "sub") return;
		var t = modal._p._input.value;
		if (!t.trim()) return;
		if (st.q.check(t)) right(); else wrong(st.q.answers[0]);
	}

	/* ═══ 제작대 결과칸 막기 ═══ */
	var craftOpen = false, passUntil = 0, passEventUntil = 0, mx = -1, my = -1, craftOpenAt = 0;
	function onCraftingOpen() { craftOpen = true; craftOpenAt = now(); }
	function resultRect() { // 제작대(3x3) 결과칸의 화면(CSS px) 위치 계산
		var c = document.querySelector("#game_frame canvas") || document.querySelector("canvas");
		if (!c || !c.width) return null;
		var r = c.getBoundingClientRect(), fw = c.width, fh = c.height;
		var s = Math.max(1, Math.floor(Math.min(fw / 320, fh / 240)));
		var gw = Math.floor(fw / s), gh = Math.floor(fh / s);
		var left = Math.floor((gw - 176) / 2), top = Math.floor((gh - 166) / 2);
		var kx = r.width / fw, ky = r.height / fh;
		return { x0: r.left + (left + 116) * s * kx, x1: r.left + (left + 152) * s * kx, y0: r.top + (top + 28) * s * ky, y1: r.top + (top + 64) * s * ky };
	}
	function inResult(x, y) { var q = resultRect(); return !!q && x >= q.x0 && x <= q.x1 && y >= q.y0 && y <= q.y1; }
	function gateActive() { return craftOpen && !st && !document.pointerLockElement; }

	window.addEventListener("mousemove", function (e) { mx = e.clientX; my = e.clientY; }, true);
	["mousedown", "mouseup", "click", "dblclick", "pointerdown", "pointerup", "touchstart", "touchend"].forEach(function (t) {
		window.addEventListener(t, function (e) {
			if (!gateActive()) return;
			var x = e.clientX, y = e.clientY;
			if (e.touches && e.touches[0]) { x = e.touches[0].clientX; y = e.touches[0].clientY; } else if (e.changedTouches && e.changedTouches[0]) { x = e.changedTouches[0].clientX; y = e.changedTouches[0].clientY; }
			if (x === undefined) { x = mx; y = my; }
			if (!inResult(x, y)) return;
			if (now() < passUntil) { // 문제를 푼 뒤 한 번만 통과 (눌렀다 떼는 동안 허용)
				if (t === "mousedown" || t === "pointerdown" || t === "touchstart") { passEventUntil = now() + 700; passUntil = 0; }
				return;
			}
			if (now() < passEventUntil) return;
			e.stopImmediatePropagation(); e.preventDefault();
			if (t === "mousedown" || t === "pointerdown" || t === "touchstart") show("craft");
		}, true);
	});
	window.addEventListener("keydown", function (e) { // 결과칸 위에서 숫자/Q/F 단축키로 꺼내는 것도 막음
		if (!gateActive() || now() < passUntil || now() < passEventUntil) return;
		if (!inResult(mx, my)) return;
		if (/^[1-9qQfF]$/.test(e.key) || e.key === "Enter") { e.stopImmediatePropagation(); e.preventDefault(); show("craft"); }
	}, true);
	// 제작대가 닫히면 해제: 마우스 잠금이 다시 걸리거나 E/Esc
	document.addEventListener("pointerlockchange", function () { if (document.pointerLockElement) { craftOpen = false; passUntil = 0; } });
	window.addEventListener("keydown", function (e) { if (craftOpen && !st && (e.key === "Escape" || e.key === "e" || e.key === "E") && now() - craftOpenAt > 400) setTimeout(function () { craftOpen = false; passUntil = 0; }, 120); }, false);

	/* ═══ 모달이 떠 있는 동안 게임으로 가는 입력 전부 차단 ═══ */
	["keydown", "keyup", "keypress", "beforeinput", "mousedown", "mouseup", "mousemove", "click", "dblclick", "wheel", "contextmenu", "pointerdown", "pointerup", "pointermove", "touchstart", "touchend", "touchmove"].forEach(function (t) {
		window.addEventListener(t, function (e) {
			if (!st) return;
			var inside = modal && modal.contains(e.target);
			if (inside) { if (t === "wheel" || t === "touchmove") e.preventDefault(); } // 모달 안의 입력은 모달 쪽에서 처리 (아래 bd 리스너가 게임으로 가는 것을 막음)
			else { e.stopImmediatePropagation(); e.preventDefault(); }
			if (t === "keydown" && st.q && st.q.kind === "mc" && !st.busy) { var n = parseInt(e.key, 10); if (n >= 1 && n <= 4) answerMC(n - 1); }
		}, true);
	});
	document.addEventListener("pointerlockchange", function () { if (st && document.pointerLockElement) { try { document.exitPointerLock(); } catch (e) {} } });

	/* ═══ 40초 타이머 (플레이 중에만 흐름) ═══ */
	setInterval(function () {
		var t = now(), dt = lastTick ? t - lastTick : 0;
		lastTick = t; if (dt > 1000) dt = 250;
		if (st || !document.pointerLockElement || document.hidden) return;
		elapsed += dt;
		if (elapsed >= nextAt) { nextAt = elapsed + PERIOD; show("timed"); }
	}, 250);

	window.__shQuizTest = {
		show: show, state: function () { return st; }, give: giveReward, cmd: sendPacketCommand, srv: function () { return srv; },
		sp: isSingleplayer, craft: function () { return { open: craftOpen, rect: resultRect() }; }, openCraft: onCraftingOpen
	};
})();



/* shinjaewon: 멀티플레이 '직접 연결' / '서버 추가' 화면을 입력창 하나로 대신함
   - 서버 코드(영문+숫자 8자리)를 넣으면 LAN 으로, wss:// 로 시작하는(또는 도메인) 주소를 넣으면 서버로 연결
   - 아래 게임 화면의 버튼/입력칸 위치는 모드(SHIN_MP 로그)가 알려 주고, 이 파일이 대신 눌러 주고 타자를 쳐 줌 */
(function () {
	"use strict";
	var docEl = document.documentElement;
	var scr = null, listScr = null, waiter = null, root = null, busy = false;

	function canvas() { return document.querySelector("#game_frame canvas") || document.querySelector("canvas"); }
	function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

	/* ── 게임 화면에 마우스/키 신호 보내기 ── */
	function mouseAt(type, gx, gy, buttons) {
		var c = canvas(); if (!c || !scr) return;
		var r = c.getBoundingClientRect(), x = r.left + gx / scr.W * r.width, y = r.top + gy / scr.H * r.height;
		c.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, screenX: x, screenY: y, button: 0, buttons: buttons || 0, view: window }));
	}
	function clickW(w) {
		if (!w) return Promise.resolve();
		var gx = w.x + w.w / 2, gy = w.y + w.h / 2;
		mouseAt("mousemove", gx, gy, 0);
		return sleep(60).then(function () { mouseAt("mousedown", gx, gy, 1); return sleep(60); }).then(function () { mouseAt("mouseup", gx, gy, 0); return sleep(250); });
	}
	function keyEv(type, code, key, kc, extra) {
		var c = canvas(); if (!c) return;
		c.dispatchEvent(new KeyboardEvent(type, Object.assign({ key: key, code: code, keyCode: kc, which: kc, bubbles: true, cancelable: true, view: window }, extra || {})));
	}
	function clearField() { // 칸을 누른 직후: 전체 선택 + 지우기, 그리고 남은 글자도 모두 지움
		keyEv("keydown", "ControlLeft", "Control", 17, { ctrlKey: true });
		keyEv("keydown", "KeyA", "a", 65, { ctrlKey: true }); keyEv("keyup", "KeyA", "a", 65, { ctrlKey: true });
		keyEv("keyup", "ControlLeft", "Control", 17);
		keyEv("keydown", "Backspace", "Backspace", 8); keyEv("keyup", "Backspace", "Backspace", 8);
		for (var i = 0; i < 70; i++) { keyEv("keydown", "Backspace", "Backspace", 8); keyEv("keyup", "Backspace", "Backspace", 8); }
		keyEv("keydown", "Delete", "Delete", 46); keyEv("keyup", "Delete", "Delete", 46);
		return sleep(150);
	}
	var SPECIAL = { ".": ["Period", 190], "-": ["Minus", 189], "/": ["Slash", 191], ":": ["Semicolon", 186], "_": ["Minus", 189] };
	function typeText(txt) {
		var c = canvas(); if (!c) return Promise.resolve();
		var chars = String(txt).split(""), i = 0;
		return new Promise(function (done) {
			(function next() {
				if (i >= chars.length) return done();
				var ch = chars[i++], up = ch.toUpperCase(), sp = SPECIAL[ch];
				var code = sp ? sp[0] : (/[a-z]/i.test(ch) ? "Key" + up : /[0-9]/.test(ch) ? "Digit" + ch : "");
				var kc = sp ? sp[1] : (/[a-z]/i.test(ch) ? up.charCodeAt(0) : ch.charCodeAt(0));
				var o = { key: ch, code: code, keyCode: kc, which: kc, bubbles: true, cancelable: true, view: window, shiftKey: ch === ":" || ch === "_" };
				c.dispatchEvent(new KeyboardEvent("keydown", o));
				c.dispatchEvent(new KeyboardEvent("keypress", Object.assign({}, o, { charCode: ch.charCodeAt(0) })));
				c.dispatchEvent(new KeyboardEvent("keyup", o));
				setTimeout(next, 25);
			})();
		});
	}

	/* ── 화면 종류와 위젯 찾기 ── */
	function modeRow(ws) { // Relay / Wisp / EaglerX 세 버튼 (폭 65, 같은 줄)
		var m = ws.filter(function (w) { return w.w === 65; });
		return m.length === 3 && m[0].y === m[1].y && m[1].y === m[2].y;
	}
	function classify(m) {
		var ws = m.ws, t = m.title || "";
		if (m.sc === "multiplayer") return "list";
		if (m.sc !== "other" || ws.length < 6 || ws.length > 10 || !modeRow(ws)) return null; // 다른 화면(월드 선택/만들기 등)은 건드리지 않음
		if (/Direct Connection|직접 연결/i.test(t)) return "direct";
		if (/Add Server|서버 추가|서버 정보 편집|Edit Server/i.test(t)) return "add";
		return null;
	}
	function parts(m) {
		var ws = m.ws, wide = ws.filter(function (w) { return w.w >= 190; }).sort(function (a, b) { return a.y - b.y; });
		var modes = ws.filter(function (w) { return w.w === 65; }).sort(function (a, b) { return a.x - b.x; });
		var o = { modes: modes, relay: modes[0], eagler: modes[2] };
		if (m.kind === "direct") {
			var first = ws[0], narrow = first && first.w < 60 ? first : null;
			o.toggle = narrow;
			o.addr = narrow ? ws.filter(function (w) { return Math.abs(w.y - narrow.y) < 4 && w.x > narrow.x; })[0] : ws.filter(function (w) { return w.y < 60 && w.w > 100; })[0];
			o.code = wide[0]; o.join = wide[wide.length - 2]; o.cancel = wide[wide.length - 1];
		} else if (m.kind === "add") {
			o.name = wide[0]; o.addr = wide[1]; o.done = wide[wide.length - 2]; o.cancel = wide[wide.length - 1];
		}
		return o;
	}
	function findText(m, re) { return m.ws.filter(function (w) { return re.test(w.t || ""); })[0]; }
	function selected(w) { return !!w && /^\s*>/.test(w.t || ""); }

	/* ── 입력 해석 ── */
	function parse(v) {
		v = String(v || "").trim();
		if (!v) return { type: "empty" };
		if (/^[a-z0-9]{8}$/i.test(v)) return { type: "code", code: v.toLowerCase() };
		var plain = false, a = v;
		if (/^wss:\/\//i.test(a)) a = a.replace(/^wss:\/\//i, "");
		else if (/^ws:\/\//i.test(a)) { a = a.replace(/^ws:\/\//i, ""); plain = true; }
		else if (/^[a-z]+:\/\//i.test(a)) return { type: "bad" };
		a = a.replace(/\/+$/, "");
		if (/^[a-z0-9.\-]+(:\d{1,5})?(\/.*)?$/i.test(a) && a.indexOf(".") > 0) return { type: "addr", addr: a, plain: plain };
		return { type: "bad" };
	}

	/* ── 화면 전환 기다리기 ── */
	function waitKind(kind, ms) {
		if (scr && scr.kind === kind) return Promise.resolve(scr);
		return new Promise(function (res, rej) { waiter = { kind: kind, res: res }; setTimeout(function () { if (waiter && waiter.res === res) { waiter = null; rej("timeout " + kind); } }, ms || 6000); });
	}
	function gotoScreen(kind) { // 목록 화면에서 해당 화면의 버튼을 누름
		var re = kind === "direct" ? /Direct Connection|직접 연결/i : /Add Server|서버 추가/i;
		return waitKind("list", 6000).then(function (l) { var b = findText(l, re); if (!b) throw "nobtn"; return clickW(b); }).then(function () { return waitKind(kind, 6000); });
	}
	function backToList() { var p = parts(scr); return clickW(p.cancel).then(function () { return sleep(400); }); }

	/* ── 동작 ── */
	function doConnect(pi) {
		var p = parts(scr);
		if (pi.type === "code") {
			var go = function () { return clickW(p.code).then(clearField).then(function () { return typeText(pi.code); }).then(function () { return sleep(300); }).then(function () { return clickW(p.join); }); };
			return (selected(p.relay) ? Promise.resolve() : clickW(p.relay)).then(function () { return sleep(300); }).then(go);
		}
		return (selected(p.eagler) ? Promise.resolve() : clickW(p.eagler)).then(function () { return sleep(200); })
			.then(function () { return pi.plain && p.toggle && /^wss:/i.test(p.toggle.t) ? clickW(p.toggle) : null; })
			.then(function () { return clickW(p.addr); }).then(clearField).then(function () { return typeText(pi.addr); }).then(function () { return sleep(300); }).then(function () { return clickW(p.join); });
	}
	function doAdd(pi) {
		var p = parts(scr);
		return (selected(p.eagler) ? Promise.resolve() : clickW(p.eagler)).then(function () { return sleep(200); })
			.then(function () { return clickW(p.name); }).then(clearField).then(function () { return typeText(pi.addr.split(/[:\/]/)[0].slice(0, 30)); })
			.then(function () { return clickW(p.addr); }).then(clearField).then(function () { return typeText((pi.plain ? "ws://" : "") + pi.addr); }).then(function () { return sleep(300); })
			.then(function () { return clickW(p.done); });
	}
	function run(action, pi) {
		try { run2(action, pi); } catch (e) { busy = false; setStatus("오류: " + (e && e.message || e)); }
	}
	function run2(action, pi) {
		if (busy) return; busy = true; setStatus("");
		var want = action === "add" ? "add" : "direct", chain = Promise.resolve();
		if (scr.kind !== want) chain = backToList().then(function () { return gotoScreen(want); });
		chain.then(function () { return action === "add" ? doAdd(pi) : doConnect(pi); }).then(function () {
			setStatus(action === "add" ? "서버를 추가했어요" : "연결하는 중...");
			setTimeout(function () { busy = false; if (scr && scr.kind === "list") hideDlg(); }, 1500);
		}).catch(function (er) { busy = false; setStatus("화면을 조작하지 못했어요 (" + (er && er.message || er) + "). 취소하고 다시 시도해 주세요."); });
	}

	/* ── 화면(HTML) ── */
	var css = document.createElement("style");
	css.textContent = [
		"#shin-mp{position:fixed;inset:0;z-index:2147483520;display:none;align-items:center;justify-content:center;background:rgba(10,12,18,.94);padding:3vmin;box-sizing:border-box;font-family:'Noto Sans KR','Malgun Gothic','Apple SD Gothic Neo','Segoe UI',system-ui,sans-serif}",
		"#shin-mp .card{width:min(560px,94vw);background:#fff;color:#16181d;border-radius:18px;padding:clamp(16px,3vmin,28px);box-shadow:0 20px 60px rgba(0,0,0,.5)}",
		"#shin-mp h2{margin:0 0 4px;font-size:clamp(18px,3.2vmin,26px)}",
		"#shin-mp .sub{margin:0 0 14px;color:#586070;font-size:clamp(12px,2.2vmin,15px);line-height:1.5}",
		"#shin-mp input{width:100%;box-sizing:border-box;font:inherit;font-size:clamp(16px,3vmin,22px);padding:12px 14px;border:2px solid #cfd5e3;border-radius:12px;outline:none}",
		"#shin-mp input:focus{border-color:#3a4bd6}",
		"#shin-mp .kind{height:1.5em;margin:8px 2px 12px;font-weight:700;font-size:clamp(13px,2.4vmin,17px)}",
		"#shin-mp .kind.ok{color:#126b34}#shin-mp .kind.bad{color:#b3261e}#shin-mp .kind.dim{color:#8a93a6;font-weight:500}",
		"#shin-mp .row{display:flex;gap:10px}",
		"#shin-mp button{flex:1;font:inherit;font-weight:800;font-size:clamp(14px,2.6vmin,19px);padding:12px 8px;border-radius:12px;border:0;cursor:pointer;background:#3a4bd6;color:#fff}",
		"#shin-mp button.sec{background:#e9ecf5;color:#16181d}",
		"#shin-mp button:disabled{opacity:.5;cursor:default}",
		"#shin-mp .st{min-height:1.4em;margin-top:10px;font-size:clamp(12px,2.2vmin,15px);color:#3a4bd6;font-weight:700;text-align:center}"
	].join("\n");
	var inp, kindEl, stEl, bConn, bAdd;
	function setStatus(t) { if (stEl) stEl.textContent = t; }
	function build() {
		if (root) return;
		root = document.createElement("div"); root.id = "shin-mp";
		root.innerHTML = '<div class="card"><h2>서버 연결</h2><p class="sub">서버 코드를 입력하면 같은 와이파이 LAN 으로, wss:// 주소를 입력하면 서버로 연결해요.</p>'
			+ '<input type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="서버 코드(8자리) 또는 wss:// 주소"><div class="kind dim"></div>'
			+ '<div class="row"><button type="button" class="c">연결</button><button type="button" class="a sec">추가</button><button type="button" class="x sec">취소</button></div><div class="st"></div></div>';
		docEl.appendChild(css); docEl.appendChild(root);
		inp = root.querySelector("input"); kindEl = root.querySelector(".kind"); stEl = root.querySelector(".st");
		bConn = root.querySelector(".c"); bAdd = root.querySelector(".a");
		function upd() {
			var pi = parse(inp.value);
			if (pi.type === "empty") { kindEl.className = "kind dim"; kindEl.textContent = "코드 또는 주소를 입력해 주세요"; }
			else if (pi.type === "code") { kindEl.className = "kind ok"; kindEl.textContent = "LAN 서버 코드로 연결해요"; }
			else if (pi.type === "addr") { kindEl.className = "kind ok"; kindEl.textContent = "서버 주소로 연결해요 (" + pi.addr + ")"; }
			else { kindEl.className = "kind bad"; kindEl.textContent = "코드(영문+숫자 8자리) 또는 wss:// 주소만 쓸 수 있어요"; }
		}
		inp.addEventListener("input", function () { upd(); setStatus(""); });
		upd();
		bConn.addEventListener("click", function () { go("connect"); });
		bAdd.addEventListener("click", function () { go("add"); });
		root.querySelector(".x").addEventListener("click", cancel);
		// 게임이 이 입력창의 키 입력을 가로채지 못하게 함
		["keydown", "keyup", "keypress"].forEach(function (t) {
			window.addEventListener(t, function (e) {
				if (!root || root.style.display === "none" || e.target !== inp) return;
				if (t === "keydown" && e.key === "Enter") { e.preventDefault(); go("connect"); }
				else if (t === "keydown" && e.key === "Escape") { e.preventDefault(); cancel(); }
				e.stopImmediatePropagation(); // 게임이 이 입력창의 키 입력을 가로채지 못하게 함 (글자 입력은 그대로 됨)
			}, true);
		});
		["mousedown", "mouseup", "click", "wheel", "contextmenu", "pointerdown", "pointerup", "touchstart", "touchend"].forEach(function (t) { root.addEventListener(t, function (e) { e.stopPropagation(); }); });
	}
	function go(action) {
		var pi = parse(inp.value);
		if (pi.type === "empty") { setStatus("코드 또는 주소를 입력해 주세요"); return; }
		if (pi.type === "bad") { setStatus("코드(영문+숫자 8자리) 또는 wss:// 주소만 쓸 수 있어요"); return; }
		if (action === "add" && pi.type === "code") { setStatus("LAN 코드는 저장하지 않아요. '연결'을 눌러 주세요"); return; }
		if (!scr) return;
		run(action, pi);
	}
	function cancel() {
		if (busy || !scr) { hideDlg(); return; }
		var p = parts(scr); busy = true;
		clickW(p.cancel).then(function () { busy = false; hideDlg(); });
	}
	function showDlg() { build(); try { if (window.__shLan && window.__shLan.ensureMic) window.__shLan.ensureMic(); } catch (e) {} root.style.display = "flex"; if (!busy) setStatus(""); setTimeout(function () { try { inp.focus(); } catch (e) {} }, 50); }
	function hideDlg() { if (root) root.style.display = "none"; }

	/* ── 모드가 알려 주는 화면 정보 ── */
	var orig = console.log;
	console.log = function () {
		try {
			var s = Array.prototype.join.call(arguments, " ");
			var sm = /SHIN_SCREEN\|([^|]*)\|([^|]*)\|/.exec(s);
			if (sm) {
				var flow = busy && (sm[1] === "multiplayer" || /Direct Connection|직접 연결|Add Server|서버 추가|Edit Server|서버 정보 편집/i.test(sm[2]));
				if (!flow) hideDlg();
				scr = null;
			}
			if (/SHIN_STATE\|world\|1/.test(s)) { hideDlg(); scr = null; }
			var i = s.indexOf("SHIN_MP|");
			if (i >= 0) {
				var f = s.slice(i + 8).split("|"), W = parseInt(f[2], 10), H = parseInt(f[3], 10), json = f.slice(4).join("|"), ws = JSON.parse(json);
				var m = { sc: f[0], title: f[1], W: W, H: H, ws: ws.map(function (w) { return { x: w.x, y: w.y, w: w.w, h: w.h, t: w.t, a: w.a }; }) };
				m.kind = classify(m);
				if (m.kind) {
					scr = m; if (m.kind === "list") listScr = m;
					if (waiter && waiter.kind === m.kind) { var w = waiter; waiter = null; w.res(m); }
					if (m.kind === "direct" || m.kind === "add") showDlg(); else if (!busy) hideDlg();
				}
			}
		} catch (e) {}
		return orig.apply(console, arguments);
	};
	window.__shMP = { get: function () { return { kind: scr && scr.kind, open: !!root && root.style.display !== "none" }; } };
})();

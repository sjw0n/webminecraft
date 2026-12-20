/* shinjaewon: 터치 ↔ PC 전환
   - 게임 자체의 터치 모드는 한 번 켜지면 PC 로 돌아오지 않으므로, 게임에는 터치 이벤트를 넘기지 않고(항상 PC 모드)
     화면을 만지면 이 파일의 모바일 조작 화면(이동/점프/공격/사용 버튼, 화면 끌어서 시점 이동)을 보여 줍니다.
   - 키보드를 누르거나 마우스를 쓰면 바로 모바일 조작 화면이 사라지고 PC 모드, 다시 만지면 모바일 조작 화면.
   - 메뉴에서는 터치가 브라우저의 기본 "탭 = 클릭"으로 동작합니다.
   - 월드/화면 상태는 모드가 SHIN_SCREEN / SHIN_STATE 로 알려 줍니다. */
(function () {
	"use strict";
	var docEl = document.documentElement;
	var touchMode = false, inWorld = false, screenOpen = true;
	var heldKey = "none", heldTime = 0;
	var KEYS = {
		w: ["KeyW", "w", 87], a: ["KeyA", "a", 65], s: ["KeyS", "s", 83], d: ["KeyD", "d", 68],
		jump: ["Space", " ", 32], sneak: ["ShiftLeft", "Shift", 16], run: ["ControlLeft", "Control", 17],
		esc: ["Escape", "Escape", 27], inv: ["KeyE", "e", 69]
	};
	for (var n = 1; n <= 9; n++) KEYS["h" + n] = ["Digit" + n, String(n), 48 + n];

	function canvas() { return document.querySelector("#game_frame canvas") || document.querySelector("canvas"); }
	// 게임이 시점 이동을 받으려면 마우스 잠금이 필요함: 만지는 순간(사용자 동작) 잠금을 요청
	function lockPointer() {
		try { var c = canvas(); if (c && document.pointerLockElement !== c && c.requestPointerLock) { var r = c.requestPointerLock(); if (r && r.catch) r.catch(function () {}); } } catch (e) {}
	}
	function key(type, name) {
		var c = canvas(); if (!c) return; var k = KEYS[name];
		var ev = new KeyboardEvent(type, { code: k[0], key: k[1], keyCode: k[2], which: k[2], bubbles: true, cancelable: true, view: window });
		c.dispatchEvent(ev);
	}
	window.__shDbg = [];
	function dbg(s) { try { window.__shDbg.push(Math.round(performance.now()) + " " + s); if (window.__shDbg.length > 80) window.__shDbg.shift(); } catch (e) {} }
	function mouse(type, button, extra) {
		dbg("mouse " + type + " " + button);
		var c = canvas(); if (!c) return; var r = c.getBoundingClientRect();
		var x = r.left + r.width / 2, y = r.top + r.height / 2;
		var o = Object.assign({ bubbles: true, cancelable: true, clientX: x, clientY: y, screenX: x, screenY: y, button: button | 0, buttons: type === "mouseup" ? 0 : (button === 2 ? 2 : 1), view: window }, extra || {});
		c.dispatchEvent(new MouseEvent(type, o));
	}

	/* ═══ 화면 ═══ */
	var root = null, look = null, parts = {};
	var css = document.createElement("style");
	css.textContent = [
		"#shin-touch{position:fixed;inset:0;z-index:2147483200;display:none;pointer-events:none;font-family:monospace;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;touch-action:none}",
		"#shin-touch .look{position:absolute;inset:0;pointer-events:auto;touch-action:none}",
		"#shin-touch .b{position:absolute;pointer-events:auto;touch-action:none;box-sizing:border-box;display:flex;align-items:center;justify-content:center;color:#fff;font-weight:bold;font-size:calc(var(--u)*.3);text-shadow:2px 2px 0 #3f3f3f;background:rgba(40,40,40,.55);border:3px solid rgba(255,255,255,.6);width:var(--u);height:var(--u)}",
		"#shin-touch .b.on{background:rgba(255,255,255,.45)}",
		"#shin-touch .hot{background:rgba(0,0,0,.08);border-color:rgba(255,255,255,.35)}",
		"#shin-touch .s{width:calc(var(--u)*.62);height:calc(var(--u)*.62);font-size:calc(var(--u)*.24)}",
		"#shin-touch{--u:clamp(52px,11vmin,84px)}"
	].join("\n");

	function mkBtn(label, cls, pos, onDown, onUp, toggle) {
		var b = document.createElement("div"); b.className = "b " + (cls || ""); b.textContent = label;
		Object.keys(pos).forEach(function (k) { b.style[k] = pos[k]; });
		var active = false;
		function down(e) { e.preventDefault(); e.stopPropagation(); if (toggle) { active = !active; b.classList.toggle("on", active); if (active) onDown(); else onUp(); return; } if (active) return; active = true; b.classList.add("on"); onDown(); }
		function up(e) { e.preventDefault(); e.stopPropagation(); lockPointer(); if (toggle || !active) return; active = false; b.classList.remove("on"); onUp(); }
		b.addEventListener("touchstart", down, { passive: false });
		b.addEventListener("touchend", up, { passive: false });
		b.addEventListener("touchcancel", up, { passive: false });
		root.appendChild(b); return b;
	}
	function hold(name) { return [function () { key("keydown", name); }, function () { key("keyup", name); }]; }

	function build() {
		if (root) return;
		root = document.createElement("div"); root.id = "shin-touch";
		look = document.createElement("div"); look.className = "look"; root.appendChild(look);
		var u = "var(--u)";
		var L = function (m) { return "calc(" + u + "*" + m + " + 14px)"; };
		var bl = function (m) { return "calc(" + u + "*" + m + " + 14px)"; };
		// 이동 버튼 (왼쪽 아래)
		parts.pad = [
			mkBtn("W", "", { left: L(1.05), bottom: bl(2.1) }, hold("w")[0], hold("w")[1]),
			mkBtn("A", "", { left: L(0), bottom: bl(1.05) }, hold("a")[0], hold("a")[1]),
			mkBtn("D", "", { left: L(2.1), bottom: bl(1.05) }, hold("d")[0], hold("d")[1]),
			mkBtn("S", "", { left: L(1.05), bottom: bl(0) }, hold("s")[0], hold("s")[1]),
			mkBtn("RUN", "s", { left: L(0), bottom: bl(2.3) }, hold("run")[0], hold("run")[1], true)
		];
		// 행동 버튼 (오른쪽 아래)
		var R = function (m) { return "calc(" + u + "*" + m + " + 14px)"; };
		parts.act = [
			mkBtn("ATK", "", { right: R(0), bottom: bl(2.1) }, function () { mouse("mousedown", 0); }, function () { mouse("mouseup", 0); }),
			mkBtn("USE", "", { right: R(1.1), bottom: bl(1.05) }, function () { mouse("mousedown", 2); }, function () { mouse("mouseup", 2); }),
			mkBtn("JMP", "", { right: R(0), bottom: bl(0.98) }, hold("jump")[0], hold("jump")[1]),
			mkBtn("SNK", "", { right: R(1.1), bottom: bl(0) }, hold("sneak")[0], hold("sneak")[1], true)
		];
		// 위쪽: 메뉴(ESC) / 가방(INV)
		parts.esc = mkBtn("ESC", "", { left: "14px", top: "92px" }, hold("esc")[0], hold("esc")[1]);
		parts.top = [mkBtn("INV", "", { left: "50%", top: "14px", marginLeft: "calc(" + u + "*-.5)" }, hold("inv")[0], hold("inv")[1])];
		// 아이템 칸 1~9 (아래 가운데)
		parts.hot = [];
		for (var i = 1; i <= 9; i++) {
			(function (i) {
				var h = hold("h" + i);
				parts.hot.push(mkBtn(String(i), "s hot", { left: "50%", bottom: "6px", marginLeft: "calc(" + u + "*.62*" + (i - 5.5) + ")" }, h[0], h[1]));
			})(i);
		}
		// 화면 터치: 끌기 = 시점 이동 / 짧게 탭 = 블록 설치(안 되면 때리기) / 꾹 누르기 = 계속 부수기(공격)
		var tid = null, lx = 0, ly = 0, sx = 0, sy = 0, t0 = 0, moved = false, pressing = false, timer = null, SENS = 1.7, HOLD_MS = 300;
		function attackClick() { mouse("mousedown", 0); setTimeout(function () { mouse("mouseup", 0); }, 90); }
		function tapAction() {
			// instant: USE + short hit together. mobs/air get hit; blocks only get a short click (no break). mining = long press only
			mouse("mousedown", 2); setTimeout(function () { mouse("mouseup", 2); }, 50);
			if (!screenOpen) { mouse("mousedown", 0); setTimeout(function () { mouse("mouseup", 0); }, 50); }
		}
			look.addEventListener("touchstart", function (e) {
			e.preventDefault(); dbg("look touchstart tid=" + tid); if (tid !== null) return;
			var t = e.changedTouches[0]; tid = t.identifier; lx = sx = t.clientX; ly = sy = t.clientY; t0 = performance.now(); moved = false; pressing = false;
			clearTimeout(timer);
			timer = setTimeout(function () { if (tid !== null && !moved) { pressing = true; mouse("mousedown", 0); } }, HOLD_MS);
		}, { passive: false });
		look.addEventListener("touchmove", function (e) {
			e.preventDefault();
			for (var i = 0; i < e.changedTouches.length; i++) {
				var t = e.changedTouches[i]; if (t.identifier !== tid) continue;
				if (!moved && Math.abs(t.clientX - sx) + Math.abs(t.clientY - sy) > 14) { moved = true; clearTimeout(timer); }
				var dx = (t.clientX - lx) * SENS, dy = (t.clientY - ly) * SENS; lx = t.clientX; ly = t.clientY;
				if (moved || pressing) mouse("mousemove", 0, { movementX: dx, movementY: dy, buttons: pressing ? 1 : 0 });
			}
		}, { passive: false });
		function end(e) {
			dbg("look end tid=" + tid + " moved=" + moved + " pressing=" + pressing + " dt=" + Math.round(performance.now() - t0));
			lockPointer();
			for (var i = 0; i < e.changedTouches.length; i++) {
				if (e.changedTouches[i].identifier !== tid) continue;
				tid = null; clearTimeout(timer);
				if (pressing) { pressing = false; mouse("mouseup", 0); }
				else if (!moved && performance.now() - t0 < HOLD_MS + 60) tapAction();
			}
		}
		look.addEventListener("touchend", end); look.addEventListener("touchcancel", end);
		(document.body || docEl).appendChild(root);
		render();
	}
	function setShow(list, v) { (Array.isArray(list) ? list : [list]).forEach(function (b) { b.style.display = v ? "flex" : "none"; }); }
	function render() {
		if (!root) return;
		var show = touchMode && inWorld;
		root.style.display = show ? "block" : "none";
		var play = show && !screenOpen;
		look.style.display = play ? "block" : "none";
		setShow(parts.pad, play); setShow(parts.act, play); setShow(parts.hot, play);
		setShow(parts.esc, show); setShow(parts.top, play);
		// 켜진 채로 모드가 바뀌면 눌린 키를 모두 뗌
		if (!show) releaseAll();
	}
	function releaseAll() {
		["w", "a", "s", "d", "jump", "sneak", "run"].forEach(function (k) { key("keyup", k); });
		mouse("mouseup", 0); mouse("mouseup", 2);
		if (root) Array.prototype.forEach.call(root.querySelectorAll(".b.on"), function (b) { b.classList.remove("on"); });
	}
	function setTouch(v) { if (v) return; /* 항상 PC 모드: 모바일 조작 화면을 쓰지 않음 */ if (touchMode === v) return; touchMode = v; if (v) build(); render(); }

	/* ═══ 입력 종류 감지 ═══ */
	["touchstart", "touchmove", "touchend", "touchcancel"].forEach(function (t) {
		window.addEventListener(t, function (e) {
			if (t === "touchstart" && e.isTrusted) setTouch(true);
			// 게임에는 터치를 넘기지 않음 (게임이 터치 모드에 갇히지 않게). 우리 조작 화면 안의 터치는 그대로 처리.
			if (e.target && e.target.closest && e.target.closest("#shin-touch,[data-shin-ui]")) return;
			e.stopImmediatePropagation();
		}, true);
	});
	window.addEventListener("keydown", function (e) { if (e.isTrusted) setTouch(false); }, true);
	window.addEventListener("pointerdown", function (e) { if (e.isTrusted && e.pointerType === "mouse") setTouch(false); }, true);
	window.addEventListener("pointermove", function (e) { if (e.isTrusted && e.pointerType === "mouse" && touchMode) setTouch(false); }, true);

	/* ═══ 모드가 알려 주는 상태 ═══ */
	var orig = console.log;
	console.log = function () {
		try {
			var s = Array.prototype.join.call(arguments, " ");
			var m = /SHIN_SCREEN\|([^|]*)\|/.exec(s);
			if (m) { screenOpen = true; if (m[1] === "title") inWorld = false; render(); }
			var hm = /SHIN_STATE\|held\|(\S+)/.exec(s);
			if (hm) { heldKey = hm[1]; heldTime = performance.now(); }
			var om = /SHIN_STATE\|off\|(\S+)/.exec(s); if (om) offKey = om[1];
			var st = /SHIN_STATE\|(world|screen)\|(\d)/.exec(s);
			if (st) { if (st[1] === "world") { inWorld = st[2] === "1"; if (!inWorld) screenOpen = true; } else screenOpen = st[2] === "1"; render(); }
		} catch (e) {}
		return orig.apply(console, arguments);
	};

	/* ═══ 웅크리기(Shift)를 누르는 동안 방패를 들고 있으면 자동으로 방패 올리기 ═══ */
	var sneakDown = false, shieldUp = false, offKey = "none";
	function shieldUpdate() {
		var want = sneakDown && (/shield/i.test(heldKey || "") || /shield/i.test(offKey)) && inWorld && !screenOpen;
		if (want && !shieldUp) { shieldUp = true; mouse("mousedown", 2); }
		else if (!want && shieldUp) { shieldUp = false; mouse("mouseup", 2); }
	}
	window.addEventListener("keydown", function (e) { if (e.isTrusted && (e.code === "ShiftLeft" || e.code === "ShiftRight")) { sneakDown = true; shieldUpdate(); } }, true);
	window.addEventListener("keyup", function (e) { if (e.isTrusted && (e.code === "ShiftLeft" || e.code === "ShiftRight")) { sneakDown = false; shieldUpdate(); } }, true);
	window.addEventListener("blur", function () { sneakDown = false; shieldUpdate(); });
	setInterval(shieldUpdate, 250);

	function init() { try { docEl.appendChild(css); } catch (e) {} }
	init();
	window.__shTouch = { get: function () { return { touchMode: touchMode, inWorld: inWorld, screenOpen: screenOpen }; } };
})();

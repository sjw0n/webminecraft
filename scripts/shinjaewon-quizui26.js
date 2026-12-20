/* shinjaewon: 1분 퀴즈를 화면 가운데에 크게 띄우는 창 (마인크래프트 글꼴이 아닌 읽기 쉬운 글꼴)
   - 모드가 console 로 SHIN_QUIZ|{...} 를 보내면 창을 띄우고, 풀기 전까지는 게임 조작을 막음
   - 고른 답은 Z/X/C/V 키 신호로 모드에 전달 → 모드가 채점 (틀리면 체력 2.5칸 감소)
   - 결과는 SHIN_QUIZR|ok|보상  /  SHIN_QUIZR|bad|정답  으로 돌아옴 */
(function () {
	"use strict";
	var docEl = document.documentElement;
	var root = null, card = null, open = false, busy = false, closeTimer = 0, gameScreen = false, inGame = false;
	var KEYS = [["KeyZ", "z", 90], ["KeyX", "x", 88], ["KeyC", "c", 67], ["KeyV", "v", 86]];
	var RELEASE = [["Space", " ", 32], ["KeyW", "w", 87], ["KeyA", "a", 65], ["KeyS", "s", 83], ["KeyD", "d", 68], ["ShiftLeft", "Shift", 16], ["ControlLeft", "Control", 17]];

	function canvas() { return document.querySelector("#game_frame canvas") || document.querySelector("canvas"); }
	function sendKey(k) {
		var c = canvas(); if (!c) return;
		["keydown", "keyup"].forEach(function (t) { c.dispatchEvent(new KeyboardEvent(t, { code: k[0], key: k[1], keyCode: k[2], which: k[2], bubbles: true, cancelable: true, view: window })); });
	}
	function releaseAll() {
		var c = canvas(); if (!c) return;
		RELEASE.forEach(function (k) { try { c.dispatchEvent(new KeyboardEvent("keyup", { code: k[0], key: k[1], keyCode: k[2], which: k[2], bubbles: true, cancelable: true, view: window })); } catch (e) {} });
		try { c.dispatchEvent(new MouseEvent("mouseup", { button: 0, bubbles: true, view: window })); c.dispatchEvent(new MouseEvent("mouseup", { button: 2, bubbles: true, view: window })); } catch (e) {}
	}

	var css = document.createElement("style");
	css.textContent = [
		"#shin-qz{position:fixed;inset:0;z-index:2147483550;display:none;align-items:center;justify-content:center;background:rgba(8,10,16,.78);padding:3vmin;box-sizing:border-box;font-family:'Noto Sans KR','Malgun Gothic','Apple SD Gothic Neo','Segoe UI',system-ui,sans-serif;-webkit-user-select:none;user-select:none}",
		"#shin-qz .card{width:min(780px,94vw);max-height:94vh;overflow:auto;background:#fff;color:#16181d;border-radius:18px;box-shadow:0 20px 60px rgba(0,0,0,.5);padding:clamp(16px,3.2vmin,30px)}",
		"#shin-qz .top{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:10px}",
		"#shin-qz .ttl{font-weight:800;font-size:clamp(17px,3vmin,24px)}",
		"#shin-qz .tag{background:#eef1ff;color:#3a4bd6;border-radius:999px;padding:4px 12px;font-weight:700;font-size:clamp(12px,2.2vmin,15px);white-space:nowrap}",
		"#shin-qz .warn{background:#fff3f0;border:1px solid #ffc9bd;color:#b3261e;border-radius:12px;padding:9px 13px;font-weight:700;font-size:clamp(12px,2.3vmin,16px);margin-bottom:14px;line-height:1.45}",
		"#shin-qz .q{font-size:clamp(18px,3.6vmin,28px);font-weight:700;line-height:1.5;white-space:pre-wrap;word-break:keep-all;overflow-wrap:anywhere;margin:6px 0 16px}",
		"#shin-qz .opt{display:flex;gap:12px;align-items:flex-start;width:100%;text-align:left;border:2px solid #d9dde6;background:#f7f8fb;border-radius:14px;padding:12px 14px;margin:0 0 10px;cursor:pointer;font:inherit;font-size:clamp(15px,3vmin,22px);line-height:1.45;color:#16181d;word-break:keep-all;overflow-wrap:anywhere;transition:background .12s,border-color .12s}",
		"#shin-qz .opt:hover{background:#eef1ff;border-color:#8a96ff}",
		"#shin-qz .opt .n{flex:none;width:1.7em;height:1.7em;border-radius:50%;background:#3a4bd6;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:.85em;margin-top:.05em}",
		"#shin-qz.done .opt{pointer-events:none;opacity:.55}",
		"#shin-qz .res{margin-top:6px;border-radius:12px;padding:11px 14px;font-weight:800;font-size:clamp(15px,2.8vmin,20px);line-height:1.5;display:none}",
		"#shin-qz .res.ok{display:block;background:#e7f7ec;color:#126b34}",
		"#shin-qz .res.bad{display:block;background:#fdeceb;color:#b3261e}",
		"#shin-qz .hint{margin-top:10px;color:#6b7280;font-size:clamp(11px,2vmin,14px)}"
	].join("\n");
	function build() {
		if (root) return;
		root = document.createElement("div"); root.id = "shin-qz";
		root.innerHTML = '<div class="card"><div class="top"><div class="ttl">영어 퀴즈</div><div class="tag"></div></div>'
			+ '<div class="warn">⚠ 주의: 틀리면 체력이 2.5칸 깎여요! 6번 연속 틀리면 쓰러져요. (중간에 맞추면 괜찮아요)</div>'
			+ '<div class="q"></div><div class="opts"></div><div class="res"></div><div class="hint">1 ~ 4 번 키 또는 클릭으로 고르세요</div></div>';
		docEl.appendChild(root);
		card = root.querySelector(".card");
		docEl.appendChild(css);
	}

	/* 창이 열려 있는 동안 게임으로 가는 입력을 막음 (창 안의 클릭/숫자 키만 허용) */
	var BLOCK = ["keydown", "keyup", "keypress", "mousedown", "mouseup", "mousemove", "click", "dblclick", "wheel", "contextmenu", "pointerdown", "pointerup", "pointermove", "touchstart", "touchend", "touchmove"];
	BLOCK.forEach(function (t) {
		window.addEventListener(t, function (e) {
			if (!open) return;
			if (!e.isTrusted) return; // 이 창/다른 스크립트가 보낸 신호는 통과 (사용자 입력만 막음)
			if (t === "keydown" || t === "keyup" || t === "keypress") {
				if (e.ctrlKey || e.metaKey || e.altKey || /^F\d+$/.test(e.key || "")) return; // 새로고침/전체화면 등은 허용
				if (t === "keydown" && /^[1-4]$/.test(e.key) && !busy) { e.preventDefault(); e.stopImmediatePropagation(); answer(parseInt(e.key, 10) - 1); return; }
			} else if (e.target && e.target.closest && e.target.closest("#shin-qz")) {
				return; // 창 안의 클릭은 그대로 (버튼이 처리)
			}
			e.stopImmediatePropagation();
			if (t !== "wheel") e.preventDefault();
		}, true);
	});

	function show(q) {
		build();
		clearTimeout(closeTimer);
		busy = false; open = true;
		root.classList.remove("done");
		root.querySelector(".tag").textContent = q.tag || "";
		root.querySelector(".q").textContent = q.text || "";
		var res = root.querySelector(".res"); res.className = "res"; res.textContent = "";
		var box = root.querySelector(".opts"); box.innerHTML = "";
		(q.opts || []).forEach(function (t, i) {
			var b = document.createElement("button"); b.type = "button"; b.className = "opt";
			var n = document.createElement("span"); n.className = "n"; n.textContent = String(i + 1);
			var s = document.createElement("span"); s.textContent = t;
			b.appendChild(n); b.appendChild(s);
			b.addEventListener("click", function (e) { e.stopPropagation(); if (!busy) answer(i); });
			box.appendChild(b);
		});
		root.style.display = "flex";
		try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) {}
		releaseAll();
		card.scrollTop = 0;
	}
	function answer(i) {
		if (!open || busy || i < 0 || i > 3) return;
		busy = true; root.classList.add("done");
		sendKey(KEYS[i]);
		// 모드가 결과를 보내지 않으면(예: 화면이 열려 있어 신호를 못 받음) 잠시 뒤 다시 고를 수 있게 함
		closeTimer = setTimeout(function () { busy = false; root.classList.remove("done"); }, 2500);
	}
	function result(kind, text) {
		clearTimeout(closeTimer);
		var res = root.querySelector(".res");
		if (kind === "ok") { res.className = "res ok"; res.textContent = "정답이에요! 보상: " + text; }
		else { res.className = "res bad"; res.textContent = "틀렸어요 (체력 2.5칸 감소). 정답: " + text; }
		busy = true; root.classList.add("done");
		if (kind === "ok") { close(); return; } // 맞추면 바로 닫힘
		if (kind === "dead") { res.textContent = "6번 연속으로 틀려서 쓰러졌어요... 정답: " + text; closeTimer = setTimeout(close, 3500); return; }
		// 틀리면 정답을 보여 주고, 3초 뒤 모드가 다음 문제를 보냄 (안 오면 8초 뒤 닫음)
		var cnt = (text.split("|")[1] || ""); text = text.split("|")[0];
		res.textContent = "틀렸어요 (체력 2.5칸 감소). 정답: " + text + (cnt ? "  [연속 오답 " + cnt + "/6 — 6번이면 쓰러져요]" : "") + "  — 3초 뒤 다음 문제";
		closeTimer = setTimeout(close, 8000);
	}
	function sendEsc() {
		var c = canvas(); if (!c) return;
		["keydown", "keyup"].forEach(function (ty) { c.dispatchEvent(new KeyboardEvent(ty, { code: "Escape", key: "Escape", keyCode: 27, which: 27, bubbles: true, cancelable: true, view: window })); });
	}
	function close() {
		clearTimeout(closeTimer);
		open = false; busy = false;
		if (root) root.style.display = "none";
		// 마우스를 풀면 게임이 일시정지 화면을 열어 둠 → 닫고 다시 게임으로
		setTimeout(function () { if (gameScreen && inGame) sendEsc(); }, 250);
		setTimeout(function () { try { var c = canvas(); if (c && c.requestPointerLock) { var r = c.requestPointerLock(); if (r && r.catch) r.catch(function () {}); } } catch (e) {} }, 700);
	}

	var orig = console.log;
	console.log = function () {
		try {
			var s = Array.prototype.join.call(arguments, " ");
			var m = /SHIN_QUIZ\|(\{.*\})/.exec(s);
			if (m) { try { show(JSON.parse(m[1])); } catch (e) {} }
			var r = /SHIN_QUIZR\|(ok|bad|dead)\|(.*)/.exec(s);
			if (r && open) result(r[1], r[2]);
			var ss = /SHIN_STATE\|screen\|(\d)/.exec(s); if (ss) gameScreen = ss[1] === "1";
			var sw = /SHIN_STATE\|world\|(\d)/.exec(s); if (sw) inGame = sw[1] === "1";
			if (/SHIN_STATE\|world\|0/.test(s) && open) close();
		} catch (e) {}
		return orig.apply(console, arguments);
	};
	window.__shQuizUI = { isOpen: function () { return open; } };
})();

/* shinjaewon 기본 최적화 + 화질 설정 (26.2)
   1) 처음 실행 때 저사양 기본 옵션(빠른 그래픽, 수직동기화 끔, FPS 무제한, 입자 최소, 음악 끔, 한국어 ...)을 저장합니다.
   2) "⚙ 화질" 버튼: 화면 해상도 / 청크 불러오기 (마우스 커서가 풀려 있을 때만 보임). 값은 localStorage(shin_res, shin_chunk)에 저장.
   3) 터치 때문에 모바일 모드로 바뀌어 PC로 안 돌아오는 문제를 막습니다 (마우스/트랙패드가 있는 기기에서는 터치 이벤트를 게임에 넘기지 않음).
   - 해상도: window.devicePixelRatio 를 우리가 정한 값으로 돌려주고 resize 를 발생시켜 게임이 다시 그리게 함.
   - 청크: 메시 워커가 보내는 청크 결과를 한 프레임에 처리할 개수/시간으로 나눠서 전달. */
(function () {
	"use strict";
	var DB = "_net_lax1dude_eaglercraft_v1_8_internal_PlatformFilesystem_1_8_8_worlds";
	/* ═══ 0. 항상 PC 화면: 터치 기기(태블릿 등)여도 게임이 "터치 기기"로 보지 않게 함 ═══
	   게임은 터치 지원/모바일 기기 여부를 보고 모바일 조작 화면을 처음부터 띄움 → 그 정보를 PC 처럼 바꿔 줌.
	   (메뉴에서 화면을 누르는 동작은 브라우저 기본 동작이라 그대로 됩니다) */
	try { Object.defineProperty(navigator, "maxTouchPoints", { get: function () { return 0; }, configurable: true }); } catch (e) {}
	try { delete window.ontouchstart; delete window.ontouchend; delete window.ontouchmove; delete window.ontouchcancel; } catch (e) {}
	try {
		var origMM = window.matchMedia.bind(window);
		window.matchMedia = function (q) {
			var r = origMM(q);
			if (/pointer\s*:\s*coarse|hover\s*:\s*none/i.test(String(q))) {
				return { matches: false, media: r.media, onchange: null, addListener: function () {}, removeListener: function () {}, addEventListener: function () {}, removeEventListener: function () {}, dispatchEvent: function () { return false; } };
			}
			return r;
		};
	} catch (e) {}
	try {
		var ua0 = navigator.userAgent || "";
		if (/Android|iPad|iPhone|iPod|Mobile/i.test(ua0) && !/CrOS/.test(ua0)) {
			var ua1 = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";
			Object.defineProperty(navigator, "userAgent", { get: function () { return ua1; }, configurable: true });
			Object.defineProperty(navigator, "platform", { get: function () { return "Linux x86_64"; }, configurable: true });
		}
	} catch (e) {}	var SEED_KEY = "shinjaewon.optsSeeded.v7";
	var LS_KEY = "_eaglercraftX.g";

	/* ═══ 1. 기본 옵션 심기 ═══ */
	var COMMON = {
		enableVsync: "false", maxFps: "260", pauseOnLostFocus: "false", "soundCategory_music": "0.0",
		menuBackgroundBlurriness: "0", chunkSectionFadeInTime: "0.0", biomeBlendRadius: "0", entityShadows: "false",
		ao: "false", cutoutLeaves: "false", vignette: "false", improvedTransparency: "false", mipmapLevels: "0",
		weatherRadius: "3", graphicsPreset: "\"fast\"", renderClouds: "\"fast\"", particles: "2", entityDistanceScaling: "0.5",
		showSubtitles: "false", bobView: "false", eaglerOptimizedShader: "false", hideLightningFlashes: "true",
		eaglerTouchControls: "false", autoJump: "false", eaglerPerformanceCounters: "true", lang: "ko_kr",
		renderDistance: "4", simulationDistance: "4"
	};
	var ULTRA = { renderDistance: "2", simulationDistance: "4", particles: "2", entityDistanceScaling: "0.5", weatherRadius: "3", renderClouds: "\"fast\"", mipmapLevels: "0", biomeBlendRadius: "0", maxFps: "60" };
	function openDB(cb) {
		var q;
		try { q = indexedDB.open(DB, 1); } catch (e) { cb(null); return; }
		q.onupgradeneeded = function () { var db = q.result; if (!db.objectStoreNames.contains("filesystem")) db.createObjectStore("filesystem", { keyPath: ["path"] }); };
		q.onsuccess = function () { cb(q.result); };
		q.onerror = function () { cb(null); };
	}
	function readOptions(db, cb) {
		try { var g = db.transaction("filesystem").objectStore("filesystem").get(["options.txt"]); g.onsuccess = function () { var v = g.result; cb(v && v.data ? new TextDecoder().decode(v.data) : null); }; g.onerror = function () { cb(null); }; } catch (e) { cb(null); }
	}
	function writeOptions(db, text, cb) {
		try {
			var b = new TextEncoder().encode(text), t = db.transaction("filesystem", "readwrite");
			t.objectStore("filesystem").put({ path: "options.txt", data: b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) });
			t.oncomplete = function () { cb(true); }; t.onerror = t.onabort = function () { cb(false); };
		} catch (e) { cb(false); }
	}
	function merge(text, map) {
		var lines = text ? text.split("\n") : ["version:4903"], seen = {};
		for (var i = 0; i < lines.length; i++) {
			var c = lines[i].indexOf(":");
			if (c > 0) { var k = lines[i].slice(0, c); if (Object.prototype.hasOwnProperty.call(map, k)) { lines[i] = k + ":" + map[k]; seen[k] = 1; } }
		}
		var extra = []; Object.keys(map).forEach(function (k) { if (!seen[k]) extra.push(k + ":" + map[k]); });
		if (lines.length && lines[lines.length - 1] === "") lines.pop();
		return lines.concat(extra).join("\n") + "\n";
	}
	// 게임은 설정을 localStorage("_eaglercraftX.g" = gzip+base64 한 options.txt)에서 먼저 읽고, 없으면 IndexedDB options.txt 를 읽음 → 둘 다 갱신
	function b64ToBytes(b64) { var bin = atob(b64), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
	function bytesToB64(u) { var s = ""; for (var i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); }
	function gz(text) { return new Response(new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer().then(function (b) { return new Uint8Array(b); }); }
	function gunz(u) { return new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream("gzip"))).text(); }
	function readLocal() { try { var v = localStorage.getItem(LS_KEY); if (!v) return Promise.resolve(null); return gunz(b64ToBytes(v)).catch(function () { return null; }); } catch (e) { return Promise.resolve(null); } }
	function applyOptions(map, cb) {
		readLocal().then(function (localText) {
			openDB(function (db) {
				var finish = function (base) {
					var text = merge(base, map);
					gz(text).then(function (u) {
						var ok = true; try { localStorage.setItem(LS_KEY, bytesToB64(u)); } catch (e) { ok = false; }
						if (!db) { cb(ok); return; }
						writeOptions(db, text, function (ok2) { db.close(); cb(ok || ok2); });
					}, function () { cb(false); });
				};
				if (localText) { finish(localText); return; }
				if (!db) { finish(null); return; }
				readOptions(db, finish);
			});
		});
	}
	try {
		if (!localStorage.getItem(SEED_KEY)) {
			var seed = Object.assign({}, COMMON);
			try { if (/CrOS/.test(navigator.userAgent || "") && (navigator.deviceMemory || 4) <= 4) { seed.simulationDistance = "5"; seed.maxFps = "60"; } } catch (e) {}
			applyOptions(seed, function (ok) { if (ok) { try { localStorage.setItem(SEED_KEY, "1"); } catch (e) {} } });
		}
	} catch (e) {}

	// 이미 쓰던 기기도: 게임 자체의 모바일 화면(터치 조작)을 끔 (항상 PC 화면). 다른 설정은 건드리지 않음
	try {
		if (!localStorage.getItem("shinjaewon.touchOff.v1")) {
			applyOptions({ eaglerTouchControls: "false" }, function (ok) { if (ok) { try { localStorage.setItem("shinjaewon.touchOff.v1", "1"); } catch (e) {} } });
		}
	} catch (e) {}

	// 이미 쓰던 기기도 한 번: 시야 거리 16칸 + 청크 불러오기 빠르게
	try {
		if (!localStorage.getItem("shinjaewon.rd16.v1")) {
			localStorage.setItem("shin_chunk", "fast");
			applyOptions({ renderDistance: "16", simulationDistance: "6" }, function (ok) { if (ok) { try { localStorage.setItem("shinjaewon.rd16.v1", "1"); } catch (e) {} } });
		}
	} catch (e) {}
	// 자동 점프 끄기 (벽/계단 옆에서 혼자 계속 뛰는 현상) — 이미 쓰던 기기도 한 번 적용
	try {
		if (!localStorage.getItem("shinjaewon.autoJumpOff.v1")) {
			applyOptions({ autoJump: "false" }, function (ok) { if (ok) { try { localStorage.setItem("shinjaewon.autoJumpOff.v1", "1"); } catch (e) {} } });
		}
	} catch (e) {}
	// 창을 벗어나거나 탭을 바꾸면 눌려 있던 키를 모두 뗌 (키 떼는 신호를 놓쳐서 계속 점프/이동하는 현상 방지)
	(function () {
		var CODES = [["Space", " ", 32], ["KeyW", "w", 87], ["KeyA", "a", 65], ["KeyS", "s", 83], ["KeyD", "d", 68], ["ShiftLeft", "Shift", 16], ["ControlLeft", "Control", 17]];
		function releaseAll() {
			try {
				var c = document.querySelector("#game_frame canvas") || document.querySelector("canvas"); if (!c) return;
				CODES.forEach(function (k) { c.dispatchEvent(new KeyboardEvent("keyup", { code: k[0], key: k[1], keyCode: k[2], which: k[2], bubbles: true, cancelable: true, view: window })); });
			} catch (e) {}
		}
		window.addEventListener("blur", releaseAll);
		document.addEventListener("visibilitychange", function () { if (document.hidden) releaseAll(); });
		document.addEventListener("pointerlockchange", function () { if (!document.pointerLockElement) releaseAll(); });
	})();

	/* ═══ 2. 터치: 화면을 만지면 게임의 모바일 UI 가 나옴 (게임 기본 동작을 막지 않음) ═══ */

	/* ═══ 3. 화면 해상도 ═══ */
	var realDpr = window.devicePixelRatio || 1;
	var RES = ["device", "100", "85", "70", "55", "40", "30", "25", "auto"];
	var RES_LABEL = { device: "기기 해상도", "100": "100%", "85": "85%", "70": "70%", "55": "55%", "40": "40%", "30": "30%", "25": "25%", auto: "자동" };
	var STEPS = [100, 85, 70, 55, 40, 30, 25];
	var resMode = "100", chunkMode = "fast", autoLevel = 0; // autoLevel: STEPS 인덱스
	var lowEnd = false;
	try { lowEnd = /CrOS/.test(navigator.userAgent || "") && (navigator.deviceMemory || 4) <= 4; } catch (e) {}
	if (lowEnd) { resMode = "auto"; chunkMode = "fast"; } // 저장된 값이 있으면 아래에서 덮어씀
	try { var r0 = localStorage.getItem("shin_res"); if (r0 && RES.indexOf(r0) >= 0) resMode = r0; var c0 = localStorage.getItem("shin_chunk"); if (c0 === "fast" || c0 === "balanced" || c0 === "smooth") chunkMode = c0; } catch (e) {}
	// 한글 글자가 뭉개지지 않도록, 화면 그림 크기가 가로 640 x 세로 480 보다 작아지지 않게 함
	function minScale() {
		var w = window.innerWidth || 1280, h = window.innerHeight || 720;
		return Math.min(1, Math.max(640 / w, 480 / h));
	}
	function curScale() {
		if (resMode === "device") return realDpr;
		var s = resMode === "auto" ? STEPS[autoLevel] / 100 : parseInt(resMode, 10) / 100;
		return Math.max(s, minScale());
	}
	try { Object.defineProperty(window, "devicePixelRatio", { get: curScale, configurable: true }); } catch (e) {}
	// 확대 배율이 딱 떨어지지 않으면(예: 70%) 계단 모양으로 늘어나 글자가 깨지므로 부드럽게 늘림
	function setSmooth() {
		var st = document.getElementById("shin-smooth"); if (!st) return;
		var s = curScale(), inv = 1 / s, nearInt = Math.abs(inv - Math.round(inv)) < 0.06;
		st.textContent = (s >= 0.999 || nearInt) ? "canvas{image-rendering:pixelated;image-rendering:crisp-edges;}" : "canvas{image-rendering:auto;}";
	}
	function applyRes() { try { setSmooth(); window.dispatchEvent(new Event("resize")); } catch (e) {} }
	(function css() {
		var st = document.createElement("style");
		st.id = "shin-smooth";
		st.textContent = "canvas{image-rendering:pixelated;image-rendering:crisp-edges;}";
		(document.head || document.documentElement).appendChild(st);
	})();

	/* ═══ 4. 청크 불러오기: 메시 워커 결과를 나눠서 전달 ═══ */
	var CHUNK = { fast: [6, 12], balanced: [3, 6], smooth: [2, 3.5], loading: [14, 28] };
	var queue = [], pumping = false, loadingUntil = 0, lastSvAt = 0;
	function budget() { return performance.now() < loadingUntil ? CHUNK.loading : CHUNK[chunkMode]; }
	function pump() {
		var b = budget(), t0 = performance.now(), n = 0, maxN = b[0], maxT = b[1], backlog = queue.length;
		// 밀린 청크가 많으면(이동하면서 앞이 비어 보이는 상태) 한 프레임에 더 많이 처리해서 빨리 채움
		if (backlog > 6) { maxN = Math.max(maxN, Math.ceil(backlog / 3)); maxT = Math.max(maxT, 8); }
		if (backlog > 30) maxT = Math.max(maxT, 13);
		while (queue.length && n < maxN && (performance.now() - t0) < maxT) {
			var it = queue.shift();
			try { it.fn.call(it.w, it.ev); } catch (e) { setTimeout(function (er) { throw er; }.bind(null, e)); }
			n++;
		}
		if (queue.length) requestAnimationFrame(pump); else pumping = false;
	}
	function enqueue(fn, ev, w) { queue.push({ fn: fn, ev: ev, w: w }); if (!pumping) { pumping = true; requestAnimationFrame(pump); } }
	var RW = window.Worker;
	window.Worker = function (u, o) {
		var w = new RW(u, o), isMesh = false;
		var op = w.postMessage;
		w.postMessage = function (m) {
			try {
				if (m && typeof m.meta === "string" && m.meta.indexOf("role:mesh") === 0) isMesh = true;
				if (m && m.ch === "~!SVDATA") { var t = performance.now(); if (t - lastSvAt > 5000) loadingUntil = t + 20000; lastSvAt = t; }
			} catch (e) {}
			return op.apply(w, arguments);
		};
		function wrap(fn) {
			return function (ev) {
				var d = ev && ev.data;
				if (isMesh && (queue.length || (d && typeof d === "object" && d.jobId !== undefined && d.buf))) enqueue(fn, ev, w); else fn.call(this, ev);
			};
		}
		var oal = w.addEventListener.bind(w);
		w.addEventListener = function (type, fn, opt) { if (type === "message" && typeof fn === "function") return oal(type, wrap(fn), opt); return oal(type, fn, opt); };
		var omsg = null;
		try { Object.defineProperty(w, "onmessage", { get: function () { return omsg; }, set: function (fn) { omsg = fn; oal("message", typeof fn === "function" ? wrap(fn) : fn); }, configurable: true }); } catch (e) {}
		return w;
	};
	window.Worker.prototype = RW.prototype;

	/* ═══ 5. 자동 해상도 (자동을 골랐을 때만) ═══ */
	var frames = 0, lowCount = 0, highCount = 0, noUpUntil = 0, lastUpAt = 0;
	function rafCount() { frames++; requestAnimationFrame(rafCount); }
	requestAnimationFrame(rafCount);
	setInterval(function () {
		var fps = frames / 3; frames = 0;
		if (resMode !== "auto" || document.hidden) { lowCount = highCount = 0; return; }
		if (fps < 30) { lowCount++; highCount = 0; } else if (fps >= 55) { highCount++; lowCount = 0; } else { lowCount = highCount = 0; }
		if (lowCount >= 2 && autoLevel < STEPS.length - 1) {
			if (performance.now() - lastUpAt < 15000) noUpUntil = performance.now() + 5 * 60 * 1000; // 올렸다가 바로 떨어짐 → 5분간 올리지 않음
			autoLevel++; lowCount = 0; applyRes(); refreshUI();
		} else if (highCount >= 10 && autoLevel > 0 && performance.now() > noUpUntil) {
			autoLevel--; highCount = 0; lastUpAt = performance.now(); applyRes(); refreshUI();
		}
	}, 3000);

	/* ═══ 6. 화질 설정 UI ═══ */
	var btn, panel, resBtns = {}, chunkBtns = {}, resNote;
	function mk(tag, css, text) { var e = document.createElement(tag); if (css) e.style.cssText = css; if (text != null) e.textContent = text; e.setAttribute("data-shin-ui", "1"); return e; }
	function choiceStyle(on) { return "padding:6px 9px;margin:2px;font:bold 12px 'Malgun Gothic',sans-serif;color:#fff;border:2px solid #000;cursor:pointer;background:" + (on ? "#3a8c2f" : "#555") + ";"; }
	function refreshUI() {
		if (!panel) return;
		RES.forEach(function (k) { resBtns[k].style.cssText = choiceStyle(resMode === k); });
		["fast", "balanced", "smooth"].forEach(function (k) { chunkBtns[k].style.cssText = choiceStyle(chunkMode === k); });
		resNote.textContent = resMode === "auto" ? "자동: 지금 " + STEPS[autoLevel] + "% (FPS를 보고 알아서 조절해요)" : "낮추면 FPS가 오르지만 글자도 흐려져요";
	}
	function build() {
		btn = mk("button", "position:fixed;right:10px;bottom:10px;z-index:2147483000;padding:6px 10px;font:bold 12px 'Malgun Gothic',sans-serif;color:#fff;background:rgba(30,30,30,.88);border:2px solid #000;border-radius:4px;cursor:pointer;display:none;", "⚙ 화질");
		panel = mk("div", "position:fixed;right:10px;bottom:46px;z-index:2147483000;width:270px;padding:10px 12px;display:none;background:rgba(20,20,20,.95);color:#fff;border:3px solid #000;border-radius:4px;font:12px 'Malgun Gothic',sans-serif;line-height:1.4;");
		panel.appendChild(mk("div", "font-weight:bold;color:#ffd24a;margin-bottom:6px;font-size:13px;", "화질 설정"));
		panel.appendChild(mk("div", "margin-top:4px;font-weight:bold;", "화면 해상도"));
		var rw = mk("div", "display:flex;flex-wrap:wrap;margin-top:2px;");
		RES.forEach(function (k) {
			var b = mk("button", "", RES_LABEL[k]);
			b.addEventListener("click", function () { resMode = k; try { localStorage.setItem("shin_res", k); } catch (e) {} if (k === "auto") autoLevel = 0; applyRes(); refreshUI(); });
			resBtns[k] = b; rw.appendChild(b);
		});
		panel.appendChild(rw);
		resNote = mk("div", "color:#bbb;margin-top:3px;", ""); panel.appendChild(resNote);
		panel.appendChild(mk("div", "margin-top:8px;font-weight:bold;", "청크 불러오기"));
		var cw = mk("div", "display:flex;flex-wrap:wrap;margin-top:2px;");
		[["fast", "빠르게"], ["balanced", "균형"], ["smooth", "부드럽게"]].forEach(function (p) {
			var b = mk("button", "", p[1]);
			b.addEventListener("click", function () { chunkMode = p[0]; try { localStorage.setItem("shin_chunk", p[0]); } catch (e) {} refreshUI(); });
			chunkBtns[p[0]] = b; cw.appendChild(b);
		});
		panel.appendChild(cw);
		panel.appendChild(mk("div", "color:#bbb;margin-top:3px;", "새 지역을 만들 때 한 프레임에 처리하는 양"));
		var ultra = mk("button", "display:block;width:100%;margin-top:8px;padding:8px;font:bold 12px 'Malgun Gothic',sans-serif;color:#fff;background:#8a5a00;border:2px solid #000;cursor:pointer;", "초저사양 한 번에 설정 (크롬북 2 360급)");
		ultra.addEventListener("click", function () {
			resMode = "40"; chunkMode = "smooth";
			try { localStorage.setItem("shin_res", "40"); localStorage.setItem("shin_chunk", "smooth"); } catch (e) {}
			applyRes(); refreshUI();
			applyOptions(ULTRA, function (ok) { resNote.textContent = ok ? "초저사양 적용됨 — 시야 거리 2 등은 새로고침(F5) 후 적용돼요" : "저장하지 못했어요"; });
		});
		panel.appendChild(ultra);
		panel.appendChild(mk("div", "margin-top:8px;color:#9fd;", "시야 거리, 그래픽, 구름, 입자 같은 고급 옵션은 게임의 설정 → 비디오 설정에서 바꾸세요."));
		var close = mk("button", "margin-top:8px;padding:6px 12px;font:bold 12px 'Malgun Gothic',sans-serif;color:#fff;background:#a33;border:2px solid #000;cursor:pointer;", "닫기");
		close.addEventListener("click", function () { panel.style.display = "none"; });
		panel.appendChild(close);
		btn.addEventListener("click", function () { panel.style.display = panel.style.display === "none" ? "block" : "none"; });
		refreshUI();
	}
	function attach() {
		if (!btn) build();
		var root = document.documentElement; // 게임이 body 자식을 지우므로 documentElement 에 붙이고, 사라지면 다시 붙임
		if (btn.parentNode !== root) root.appendChild(btn);
		if (panel.parentNode !== root) root.appendChild(panel);
	}
	function loadingVisible() {
		var l = document.getElementById("loading_screen");
		if (!l) return false;
		var cs = getComputedStyle(l);
		return !(cs.display === "none" || cs.visibility === "hidden" || parseFloat(cs.opacity) === 0);
	}
	function tick() {
		attach();
		var show = !document.pointerLockElement && !loadingVisible() && !window.__shQuizActive;
		btn.style.display = show ? "block" : "none";
		if (!show) panel.style.display = "none";
	}
	function startUI() { setInterval(tick, 400); tick(); setTimeout(applyRes, 1500); }
	if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", startUI); else startUI();

	/* 월드는 이 브라우저(내 컴퓨터)의 저장소에 저장됨: 브라우저가 공간이 부족해도 마음대로 지우지 못하게 영구 저장 요청 */
	try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}

	/* ═══ 7. 모드가 보낸 "여기를 눌러줘"(SHIN_CLICK) 를 실제 마우스 클릭으로 바꿔 줌 ═══ */
	(function () {
		var codeBox = null;
		function showCode(code) {
			if (!codeBox) {
				codeBox = document.createElement("div");
				codeBox.style.cssText = "position:fixed;left:6px;top:84px;z-index:2147483000;pointer-events:none;padding:3px 8px;font:bold 15px 'Malgun Gothic',monospace;color:#fff;background:rgba(0,0,0,.5);text-shadow:1px 1px 0 #000;display:none;";
				document.body.appendChild(codeBox);
			}
			if (code) { codeBox.textContent = "서버 코드: " + code; codeBox.style.display = "block"; }
			else codeBox.style.display = "none";
		}
		function watchLan(s) {
			var c = /LAN room opened on \S+ with code (\S+)/.exec(s);
			if (c) showCode(c[1]);
			else if (/Relay LAN closed|final disconnect|world release|LAN room closed/.test(s)) showCode(null);
		}
		["log", "info", "warn", "error"].forEach(function (k) {
			var o = console[k];
			if (k === "log") return;
			console[k] = function () { try { watchLan(Array.prototype.join.call(arguments, " ")); } catch (e) {} return o.apply(console, arguments); };
		});
		var orig = console.log;
		console.log = function () {
			try {
				var s = Array.prototype.join.call(arguments, " ");
				watchLan(s);
				var m = /SHIN_CLICK ([\d.\-]+) ([\d.\-]+) ([\d.\-]+) ([\d.\-]+)/.exec(s);
				if (m) setTimeout(function () { shinClick(+m[1], +m[2], +m[3], +m[4]); }, 0);
			} catch (e) {}
			return orig.apply(console, arguments);
		};
		function shinClick(gx, gy, gw, gh) {
			var c = document.querySelector("#game_frame canvas") || document.querySelector("canvas");
			if (!c) return;
			var r = c.getBoundingClientRect();
			var x = r.left + gx * (r.width / gw), y = r.top + gy * (r.height / gh);
			var o = { bubbles: true, cancelable: true, clientX: x, clientY: y, screenX: x, screenY: y, button: 0, view: window };
			c.dispatchEvent(new MouseEvent("mousemove", Object.assign({}, o, { buttons: 0 })));
			c.dispatchEvent(new MouseEvent("mousedown", Object.assign({}, o, { buttons: 1 })));
			c.dispatchEvent(new MouseEvent("mouseup", Object.assign({}, o, { buttons: 0 })));
			c.dispatchEvent(new MouseEvent("click", Object.assign({}, o, { buttons: 0 })));
		}
	})();

	window.__shOptions = { apply: applyOptions, get: function () { return { res: resMode, chunk: chunkMode, scale: curScale(), queue: queue.length, loading: performance.now() < loadingUntil }; } };
	/* ═══ 플레이 중 페이지가 실수로 닫히거나 뒤로 가지 않게 ═══
	   - 달리기(Ctrl)+W 가 브라우저의 "탭 닫기"(Ctrl+W)와 같아서 탭이 닫히던 문제: 닫기 전에 확인 창을 띄우고, 가능하면 키보드 잠금으로 Ctrl+W 자체를 게임이 받게 함
	   - 터치패드/화면 가장자리 밀기(뒤로 가기)로 페이지가 나가지 않게 막음 */
	try {
		window.addEventListener("beforeunload", function (e) { if (window.__shAllowUnload) return; e.preventDefault(); e.returnValue = ""; return ""; });
		var st = document.createElement("style");
		st.textContent = "html,body{overscroll-behavior:none}";
		(document.head || document.documentElement).appendChild(st);
		try { history.pushState({ shin: 1 }, "", location.href); } catch (e) {}
		window.addEventListener("popstate", function () { try { history.pushState({ shin: 1 }, "", location.href); } catch (e) {} });
		var lockKeys = function () {
			try { if (navigator.keyboard && navigator.keyboard.lock) navigator.keyboard.lock(["KeyW", "KeyS", "KeyA", "KeyD", "ControlLeft", "Escape"]).catch(function () {}); } catch (e) {}
		};
		document.addEventListener("fullscreenchange", function () { if (document.fullscreenElement) lockKeys(); });
		window.addEventListener("keydown", function (e) { if ((e.ctrlKey || e.metaKey) && (e.code === "KeyW" || e.code === "KeyS")) { e.preventDefault(); } }, true);
	} catch (e) {}
})();



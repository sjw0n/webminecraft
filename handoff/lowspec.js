/* shinjaewon 저사양(크롬북) 최적화 + 월드 입장 로딩 화면
   1) 가벼운 게임 설정을 한 번 넣어 줍니다 (이후 게임에서 바꾼 값은 유지).
   2) WebGL 설정을 가볍게 하고, 렌더링 해상도를 FPS에 맞춰 자동으로 올리고 내립니다.
   3) 월드/서버에 들어갈 때 화면을 가리고 "최적화하는 중..."을 보여 준 뒤, 다 불러와지면 넘어갑니다. */
(function () {
	"use strict";
	var ns = "eaglercb";

	/* ── 1) 기본 설정 (한 번만 적용; 이후 게임에서 바꾼 값은 유지) ──
	   게임은 설정을 gzip + base64 로 저장하므로, 같은 형식으로 읽고 씁니다. */
	function b64ToBytes(b) {
		var bin = window.atob(b), n = bin.length, u = new Uint8Array(n);
		for (var i = 0; i < n; i++) u[i] = bin.charCodeAt(i);
		return u;
	}
	function bytesToB64(u) {
		var s = "", CH = 0x8000;
		for (var i = 0; i < u.length; i += CH) s += String.fromCharCode.apply(null, u.subarray(i, i + CH));
		return window.btoa(s);
	}
	function pipe(bytes, Ctor, fmt) {
		var st = new Ctor(fmt), w = st.writable.getWriter();
		w.write(bytes); w.close();
		return new Response(st.readable).arrayBuffer().then(function (ab) { return new Uint8Array(ab); });
	}
	function utf8(u) { return new TextDecoder("utf-8").decode(u); }

	function seed(flagName, map) {
		var flag = ns + "." + flagName;
		try { if (window.localStorage.getItem(flag)) return Promise.resolve(); } catch (e) { return Promise.resolve(); }
		if (typeof DecompressionStream === "undefined" || typeof CompressionStream === "undefined") return Promise.resolve();
		var cur = null;
		try { cur = window.localStorage.getItem(ns + ".g"); } catch (e) { return Promise.resolve(); }
		var readText = cur
			? pipe(b64ToBytes(cur), DecompressionStream, "gzip").then(utf8, function () {
				// 예전 버전이 평문으로 써 둔 경우
				var txt = utf8(b64ToBytes(cur));
				if (txt.indexOf(":") < 0) throw new Error("unreadable");
				return txt;
			})
			: Promise.resolve("");
		return readText.then(function (text) {
			var lines = text ? text.split(/\r?\n/) : [], seen = {};
			for (var i = 0; i < lines.length; i++) {
				var p = lines[i].indexOf(":");
				if (p > 0) {
					var k = lines[i].substring(0, p);
					if (Object.prototype.hasOwnProperty.call(map, k)) { lines[i] = k + ":" + map[k]; seen[k] = true; }
				}
			}
			for (var key in map) if (!seen[key]) lines.push(key + ":" + map[key]);
			var out = lines.filter(function (l) { return l.length > 0; }).join("\n") + "\n";
			return pipe(new TextEncoder().encode(out), CompressionStream, "gzip");
		}).then(function (gz) {
			window.localStorage.setItem(ns + ".g", bytesToB64(gz));
			window.localStorage.setItem(flag, "1");
		}).catch(function () {});
	}
	// 한 번만 적용. 게임이 시작되기 전(키/클릭을 누르기 전)에 끝납니다.
	window.__shinSeedDone = seed("shinjaewon_opt_v5", {
		// 가벼운 그래픽 (시야 거리 4, 입자 최소, 밉맵/그림자/흔들림 끔) — 모두 게임 설정에서 다시 바꿀 수 있어요
		renderDistance: "4", fancyGraphics: "false", ao: "0", renderClouds: "false",
		particles: "2", mipmapLevels: "0", entityShadows: "false", maxFps: "60", bobView: "false",
		enableDynamicLights: "false",
		// HUD는 FPS/좌표만
		hudFps: "true", hudCoords: "true", hudWorld: "false", hudPlayer: "false", hudStats: "false", hud24h: "false",
		chunkFix: "true",
		// 음악만 끄고 비/동물/블록/몬스터/주변 소리는 켬
		soundCategory_music: "0.0", soundCategory_weather: "1.0", soundCategory_ambient: "1.0",
		soundCategory_neutral: "1.0", soundCategory_block: "1.0", soundCategory_hostile: "1.0", soundCategory_player: "1.0",
		// "비디오 설정 문제 감지" 경고가 접속을 막지 않게
		hideVideoSettingsWarning: "true", hideDefaultUsernameWarning: "true"
	});

	/* ── HUD 글자 뒤 반투명 둥근 배경 ───────────────────────── */
	// classes.js 의 FPS/좌표 글자 그리기 직전에 호출되어, 겹치지 않는 5개 사각형으로 둥근 박스를 만듭니다.
	window.__shinBoxInit = function (w, x, y) {
		var c = 1711276032; // 0x66000000: 40% 불투명한 검정
		var x1 = Math.floor(x) - 3, x2 = Math.floor(x) + w + 3, y1 = Math.floor(y) - 1, y2 = Math.floor(y) + 8;
		window.__sh = {
			n: 0,
			r: [
				[x1 + 2, y1, x2 - 2, y1 + 1, c],
				[x1 + 1, y1 + 1, x2 - 1, y1 + 2, c],
				[x1, y1 + 2, x2, y2 - 2, c],
				[x1 + 1, y2 - 2, x2 - 1, y2 - 1, c],
				[x1 + 2, y2 - 1, x2 - 2, y2, c]
			]
		};
	};

	/* ── 2-a) WebGL 컨텍스트를 가볍게 (안티앨리어싱 끄기, 고성능 GPU 요청) ── */
	try {
		var origGetContext = HTMLCanvasElement.prototype.getContext;
		HTMLCanvasElement.prototype.getContext = function (type, attrs) {
			if (type === "webgl" || type === "webgl2" || type === "experimental-webgl") {
				var a = {};
				if (attrs) for (var k in attrs) a[k] = attrs[k];
				a.antialias = false;
				a.powerPreference = "high-performance";
				a.preserveDrawingBuffer = false;
				a.failIfMajorPerformanceCaveat = false;
				return origGetContext.call(this, type, a);
			}
			return origGetContext.apply(this, arguments);
		};
	} catch (e) {}

	/* ── 2-b) 화질 수동 설정 (기본: 100% 선명) + 선택 시 FPS 자동 조절 ──
	   글자 품질을 지키기 위해 해상도는 자동으로 낮추지 않아요. "자동"을 직접 고른 경우에만 FPS에 맞춰 조절합니다. */
	var TIERS = [1, 0.85, 0.7, 0.55, 0.4];
	var resKey = ns + ".shin_res";     // "native" | "100" | "85" | "70" | "55" | "40" | "auto"
	var chunkKey = ns + ".shin_chunk"; // "fast" | "balanced" | "smooth"
	var resMode = "100", chunkMode = "balanced", tier = 0;
	try {
		var r0 = window.localStorage.getItem(resKey); if (r0) resMode = r0;
		var c0 = window.localStorage.getItem(chunkKey); if (c0) chunkMode = c0;
	} catch (e) {}

	var realDPR = function () { return 1; };
	function curScale() {
		var real = realDPR();
		if (resMode === "native") return real;
		if (resMode === "auto") return Math.min(real, 1) * TIERS[tier];
		var pct = parseInt(resMode, 10);
		if (!(pct > 0 && pct <= 100)) pct = 100;
		return Math.min(real, 1) * pct / 100;
	}
	try {
		var desc = Object.getOwnPropertyDescriptor(window, "devicePixelRatio");
		if (desc && desc.get) realDPR = function () { return desc.get.call(window); };
		else { var v0 = window.devicePixelRatio || 1; realDPR = function () { return v0; }; }
		Object.defineProperty(window, "devicePixelRatio", { configurable: true, get: curScale });
	} catch (e) { return; }

	function fireResize() { try { window.dispatchEvent(new Event("resize")); } catch (e) {} }
	function setRes(v) {
		resMode = v; tier = 0;
		try { window.localStorage.setItem(resKey, v); } catch (e) {}
		fireResize();
	}
	function setChunk(v) {
		chunkMode = v;
		try { window.localStorage.setItem(chunkKey, v); } catch (e) {}
	}
	function applyTier(t) { tier = t; fireResize(); }

	var st = document.createElement("style");
	st.textContent = "canvas._eaglercraftX_canvas_element{image-rendering:pixelated;image-rendering:crisp-edges;}";
	(document.head || document.documentElement).appendChild(st);

	var Load = { active: false, lastSeen: 0 };
	window.__shLoadingActive = function () { return Load.active; };

	/* ── 청크 불러오기 제한 ─────────────────────────────────────
	   classes.js 의 청크 갱신 루프가 한 프레임에 너무 오래/많이 돌지 않도록 끊어 줍니다.
	   (가장 가까운 청크부터 매 프레임 조금씩 → 끊김 대신 부드럽게 채워짐)
	   로딩 화면이 떠 있는 동안에는 화면이 가려져 있으니 한 번에 많이 만들어 빨리 끝냅니다. */
	var CHUNK = { fast: [6, 12], balanced: [2, 5], smooth: [1, 2.5], loading: [14, 28] };
	var cN = 0, cT = 0;
	var STAT = window.__shStats = { frames: 0, builds: 0, cut: 0 };
	window.__shBegin = function () { cN = 0; cT = performance.now(); STAT.frames++; };
	window.__shStop = function () {
		var p = Load.active ? CHUNK.loading : (CHUNK[chunkMode] || CHUNK.balanced);
		STAT.builds++;
		if (++cN >= p[0] || performance.now() - cT > p[1]) { STAT.cut++; return true; }
		return false;
	};

	var mon = { started: 0, winStart: 0, frames: 0, low: 0, good: 0, upBan: 0, lastUp: 0 };
	function monitor(now) {
		window.requestAnimationFrame(monitor);
		if (resMode !== "auto") { mon.frames = 0; mon.winStart = now + 3000; return; }
		if (document.hidden || Load.active) { mon.frames = 0; mon.winStart = now + 3000; return; }
		if (!mon.started) {
			if (document.querySelector("._eaglercraftX_canvas_element")) { mon.started = now; mon.winStart = now + 8000; }
			return;
		}
		if (now < mon.winStart) return;
		mon.frames++;
		if (now - mon.winStart >= 3000) {
			var fps = mon.frames * 1000 / (now - mon.winStart);
			mon.frames = 0; mon.winStart = now;
			if (fps < 30) {
				mon.good = 0;
				if (++mon.low >= 2 && tier < TIERS.length - 1) {
					mon.low = 0; applyTier(tier + 1); mon.winStart = now + 3000;
					if (now - mon.lastUp < 60000) mon.upBan = now + 300000;
				}
			} else {
				mon.low = 0;
				if (fps >= 55) {
					if (++mon.good >= 10 && tier > 0 && now > mon.upBan) {
						mon.good = 0; mon.lastUp = now; applyTier(tier - 1); mon.winStart = now + 3000;
					}
				} else mon.good = 0;
			}
		}
	}
	window.requestAnimationFrame(monitor);

	/* ── 화질 설정 창 (메뉴/일시정지 때만 오른쪽 위에 "화질" 버튼이 보임) ── */
	var qBtn = null, qPanel = null;
	function stopKeys(el) {
		["keydown", "keyup", "keypress", "mousedown", "mouseup", "click", "wheel", "contextmenu", "touchstart", "pointerdown"].forEach(function (n) {
			el.addEventListener(n, function (ev) { ev.stopPropagation(); }, false);
		});
	}
	function field(label, id, opts, cur, onChange, hint) {
		var wrap = document.createElement("div");
		wrap.style.cssText = "margin:0 0 14px;";
		var lb = document.createElement("div");
		lb.style.cssText = "font-size:13px;margin-bottom:5px;color:#fff;font-weight:bold;";
		lb.textContent = label;
		var sel = document.createElement("select");
		sel.style.cssText = "width:100%;padding:7px 8px;font-size:14px;background:#2b2b2b;color:#fff;border:2px solid #777;border-radius:3px;";
		opts.forEach(function (o) {
			var op = document.createElement("option"); op.value = o[0]; op.textContent = o[1];
			if (o[0] === cur) op.selected = true; sel.appendChild(op);
		});
		sel.addEventListener("change", function () { onChange(sel.value); });
		wrap.appendChild(lb); wrap.appendChild(sel);
		if (hint) {
			var h = document.createElement("div");
			h.style.cssText = "font-size:12px;color:#aaa;margin-top:4px;line-height:1.4;";
			h.textContent = hint; wrap.appendChild(h);
		}
		return wrap;
	}
	function openPanel() {
		if (qPanel) { closePanel(); return; }
		qPanel = document.createElement("div");
		qPanel.style.cssText = "position:fixed;bottom:44px;right:10px;max-height:80vh;overflow:auto;z-index:2147483100;width:min(86vw,320px);box-sizing:border-box;padding:16px;" +
			"background:rgba(20,20,20,.96);color:#fff;border:2px solid #666;border-radius:8px;font:13px/1.4 'Malgun Gothic','Apple SD Gothic Neo',sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.6);";
		var h = document.createElement("div");
		h.style.cssText = "font-size:17px;font-weight:bold;margin-bottom:12px;";
		h.textContent = "화질 설정 (직접 고르기)";
		qPanel.appendChild(h);
		qPanel.appendChild(field("화면 해상도", "res", [
			["native", "기기 해상도 (가장 선명, 가장 무거움)"], ["100", "100% (기본, 선명)"], ["85", "85%"], ["70", "70%"],
			["55", "55%"], ["40", "40% (가장 가벼움)"], ["auto", "자동 (FPS 맞춰 조절)"]
		], resMode, setRes, "낮추면 FPS가 올라가지만 글자도 흐려져요. 렉이 심할 때만 낮추세요."));
		qPanel.appendChild(field("청크 불러오기", "chunk", [
			["fast", "빠르게 (빨리 채워짐, 끊김 가능)"], ["balanced", "균형 (기본)"], ["smooth", "부드럽게 (천천히 채워짐, 끊김 최소)"]
		], chunkMode, setChunk, "새 지역을 만들 때 한 프레임에 처리하는 양이에요."));
		var tip = document.createElement("div");
		tip.style.cssText = "font-size:12px;color:#bbb;margin-bottom:12px;line-height:1.5;border-top:1px solid #444;padding-top:10px;";
		tip.textContent = "시야 거리, 그래픽 품질, 구름, 입자 등 고급 비디오 옵션은 게임의 설정 → 비디오 설정에서 직접 바꿀 수 있어요.";
		qPanel.appendChild(tip);
		var cl = document.createElement("button");
		cl.textContent = "닫기";
		cl.style.cssText = "width:100%;padding:8px;font-size:14px;background:#4a4a4a;color:#fff;border:2px solid #888;border-radius:4px;cursor:pointer;";
		cl.addEventListener("click", closePanel);
		qPanel.appendChild(cl);
		stopKeys(qPanel);
		document.documentElement.appendChild(qPanel);
	}
	function closePanel() {
		if (qPanel && qPanel.parentNode) qPanel.parentNode.removeChild(qPanel);
		qPanel = null;
	}
	function ensureButton() {
		if (qBtn && qBtn.isConnected) return;
		if (!qBtn) qBtn = document.createElement("button");
		qBtn.textContent = "⚙ 화질";
		qBtn.style.cssText = "position:fixed;bottom:8px;right:10px;z-index:2147483100;padding:5px 12px;font:bold 13px 'Malgun Gothic','Apple SD Gothic Neo',sans-serif;" +
			"background:rgba(30,30,30,.82);color:#fff;border:2px solid #777;border-radius:14px;cursor:pointer;display:none;";
		if (!qBtn._init) { qBtn._init = 1; qBtn.addEventListener("click", openPanel); stopKeys(qBtn); }
		document.documentElement.appendChild(qBtn);
	}
	setInterval(function () {
		ensureButton();
		var canvasUp = !!document.querySelector("._eaglercraftX_canvas_element");
		var inGame = !!document.pointerLockElement;           // 플레이 중(마우스 잠김)에는 숨김
		var show = canvasUp && !inGame && !Load.active && !document.querySelector("._eaglercraftX_loading_overlay");
		qBtn.style.display = show ? "block" : "none";
		if (!show && qPanel && inGame) closePanel();
	}, 400);

	/* ── 3) 월드/서버 입장 로딩 화면 ───────────────────────── */
	// classes.js 의 "지형 내려받는 중" 화면이 그려질 때마다 window.__shinLoading() 이 호출됩니다.
	var ov = null, dotsTimer = 0, L = { shownAt: 0, settleFrom: 0, good: 0, lastT: 0, fading: false };

	function buildOverlay() {
		var e = document.createElement("div");
		e.style.cssText = "position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;align-items:center;justify-content:center;" +
			"background:#161616;color:#fff;font-family:'Malgun Gothic','Apple SD Gothic Neo',sans-serif;opacity:0;transition:opacity .15s;";
		var title = document.createElement("div");
		title.style.cssText = "font-size:26px;font-weight:bold;letter-spacing:1px;text-shadow:2px 2px 0 #3a3a3a;";
		title.textContent = "최적화하는 중";
		var sub = document.createElement("div");
		sub.style.cssText = "margin-top:10px;font-size:14px;color:#aaa;";
		sub.textContent = "월드를 불러오고 있어요. 잠시만 기다려 주세요";
		var bar = document.createElement("div");
		bar.style.cssText = "margin-top:22px;width:min(70vw,320px);height:10px;border:2px solid #555;background:#0c0c0c;overflow:hidden;position:relative;";
		var fill = document.createElement("div");
		fill.style.cssText = "position:absolute;top:0;left:-40%;width:40%;height:100%;background:#5cb85c;";
		bar.appendChild(fill);
		e.appendChild(title); e.appendChild(sub); e.appendChild(bar);
		e._title = title; e._fill = fill;
		return e;
	}

	function showLoading(now) {
		if (ov && L.fading) { try { ov.parentNode.removeChild(ov); } catch (x) {} ov = null; }
		if (ov) return;
		ov = buildOverlay();
		(document.body || document.documentElement).appendChild(ov);
		window.requestAnimationFrame(function () { if (ov) ov.style.opacity = "1"; });
		Load.active = true; L.fading = false; L.shownAt = now; L.settleFrom = 0; L.good = 0; L.lastT = now;
		var n = 0, pos = -40;
		clearInterval(dotsTimer);
		dotsTimer = setInterval(function () {
			if (!ov) return;
			n = (n + 1) % 4;
			ov._title.textContent = "최적화하는 중" + new Array(n + 1).join(".");
			pos += 12; if (pos > 100) pos = -40;
			ov._fill.style.left = pos + "%";
		}, 220);
		window.requestAnimationFrame(loadLoop);
	}

	function hideLoading() {
		if (!ov || L.fading) return;
		L.fading = true;
		var el = ov;
		el.style.transition = "opacity .45s";
		el.style.opacity = "0";
		setTimeout(function () {
			if (ov === el) { clearInterval(dotsTimer); ov = null; Load.active = false; }
			try { el.parentNode.removeChild(el); } catch (x) {}
		}, 500);
	}

	function loadLoop(now) {
		if (!ov || L.fading) return;
		var dt = now - L.lastT; L.lastT = now;
		if (now - Load.lastSeen > 600) {
			// 지형 화면이 닫힌 뒤: 프레임이 안정되고 최소 시간이 지나면 해제
			if (!L.settleFrom) { L.settleFrom = now; L.good = 0; }
			if (dt < 40) L.good++; else L.good = 0;
			var settled = now - L.settleFrom;
			if ((settled >= 2500 && L.good >= 30) || settled >= 20000 || now - L.shownAt >= 90000) { hideLoading(); return; }
		} else {
			L.settleFrom = 0;
		}
		window.requestAnimationFrame(loadLoop);
	}

	window.__shinLoading = function () {
		var now = performance.now();
		Load.lastSeen = now;
		if (!ov || L.fading) showLoading(now);
	};
})();

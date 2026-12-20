/* shinjaewon: 첫 접속 "플레이어 설정" 화면 (이름 + 스킨) + 게임의 프로필 화면 자동 통과
   - 게임이 시작되기 전(Java 시작 직전)에 이 화면에서 이름/스킨을 받아 게임의 저장소에 직접 써 넣습니다.
   - 그 뒤 게임의 "Edit Profile" 화면은 사용자에게 보이지 않게 덮어 두고 자동으로 통과시킵니다.
   - 처리되는 동안은 키보드/마우스/터치 입력을 막습니다.
   - 버튼은 jaewondeveloper/minecraftbutton 의 <mc-button> 을 사용합니다. */
(function () {
	"use strict";
	var SKINS = /*SKINS_JSON*/[];
	var PANO = /*PANO_JSON*/[];

	/* ═══ <mc-button> (jaewondeveloper/minecraftbutton) ═══ */
	/*MCBTN_SRC*/

	var LS_USER = "_eaglercraftX.username", LS_P = "_eaglercraftX.p", LS_FLAG = "shin.intro.v1";
	var docEl = document.documentElement;

	/* ═══ 저장소에 프로필 쓰기 (게임의 NBT 형식) ═══ */
	function u16(n) { return [(n >> 8) & 255, n & 255]; }
	function i32(n) { return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]; }
	function utf8(s) { return Array.prototype.slice.call(new TextEncoder().encode(s)); }
	function tag(type, name, payload) { var n = utf8(name); return [type].concat(u16(n.length), n, payload); }
	function makeProfile(name, skin, custom) {
		var nm = utf8(name), flag = "hideDefaultUsernameWarning26";
		var b = [10, 0, 0];
		b = b.concat(tag(9, "capes", [0].concat(i32(0))));
		b = b.concat(tag(3, "presetCape", i32(0)));
		b = b.concat(tag(3, "customCape", i32(-1)));
		if (custom) {
			var cn = utf8(custom.name || "skin.png"), dat = custom.data, arr = new Array(dat.length);
			for (var di = 0; di < dat.length; di++) arr[di] = dat[di];
			var el = [].concat(tag(1, "model", [custom.model | 0]), tag(7, "data", i32(dat.length).concat(arr)), tag(8, "name", u16(cn.length).concat(cn)), [0]);
			b = b.concat(tag(9, "skins", [10].concat(i32(1), el)));
		} else {
			b = b.concat(tag(9, "skins", [0].concat(i32(0))));
		}
		b = b.concat(tag(8, "username", u16(nm.length).concat(nm)));
		b = b.concat(tag(1, flag, [1]));
		b = b.concat(tag(3, "presetSkin", i32(custom ? -1 : skin)));
		b = b.concat(tag(3, "customSkin", i32(custom ? 0 : -1)));
		b.push(0);
		var s = ""; for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
		return btoa(s);
	}
	function savedName() { try { return atob(localStorage.getItem(LS_USER) || ""); } catch (e) { return ""; } }
	var returning = false;
	try {
		var pv = localStorage.getItem(LS_P) || "";
		returning = localStorage.getItem(LS_FLAG) === "1" && pv.length > 40 && !/^Guest_/.test(savedName()) && savedName().length > 0;
	} catch (e) {}

	/* ═══ 게임 시작 대기 문(gate): 이름/스킨을 받고 모드 설치가 끝날 때까지 Java 시작을 미룸 ═══ */
	var gateOpen = false, gateResolve;
	window.__shGate = new Promise(function (r) { gateResolve = r; });
	function openGate() {
		if (gateOpen) return;
		var t0 = Date.now();
		(function wait() {
			if (window.__shModInstalled || Date.now() - t0 > 8000) { gateOpen = true; gateResolve(); try { window.__shGateOpenedAt = Date.now(); } catch (e) {} return; }
			setTimeout(wait, 80);
		})();
	}

	/* ═══ 입력 잠금 ═══ */
	var hold = false, holdStart = 0;
	["keydown", "keyup", "keypress", "mousedown", "mouseup", "click", "dblclick", "wheel", "contextmenu", "pointerdown", "pointerup", "touchstart", "touchend", "touchmove", "mousemove", "pointermove"].forEach(function (t) {
		window.addEventListener(t, function (e) {
			if (!hold || !e.isTrusted) return;
			e.stopImmediatePropagation();
			if (e.cancelable) e.preventDefault();
		}, true);
	});

	/* ═══ 마인크래프트 글꼴 (게임과 같은 비트맵: ascii.png + unifont 일부 글자) ═══ */
	var ASCII_URI = /*ASCII_URI*/"";
	var UNI = /*UNI_JSON*/{};
	var asciiImg = new Image(), asciiW = null, fontReady = false, textQueue = [];
	asciiImg.onload = function () {
		var c = document.createElement("canvas"); c.width = 128; c.height = 128;
		var g = c.getContext("2d"); g.drawImage(asciiImg, 0, 0);
		var d = g.getImageData(0, 0, 128, 128).data; asciiW = {};
		for (var code = 32; code < 128; code++) {
			var cx = (code % 16) * 8, cy = ((code / 16) | 0) * 8, w = 0;
			for (var x = 0; x < 8; x++) for (var y = 0; y < 8; y++) if (d[((cy + y) * 128 + cx + x) * 4 + 3] > 0) w = Math.max(w, x + 1);
			asciiW[code] = w;
		}
		fontReady = true;
		textQueue.forEach(function (f) { f(); }); textQueue = [];
	};
	asciiImg.src = ASCII_URI;

	function glyphW(code) { // 16칸 높이 기준 너비
		if (code === 32) return 8;
		if (code < 128 && asciiW && asciiW[code]) return (asciiW[code] + 1) * 2;
		var h = UNI[code]; if (h) return (h.length > 32 ? 16 : 8) + 2;
		return 8;
	}
	function drawGlyph(g, code, x) {
		if (code < 128 && asciiW && asciiW[code]) {
			g.drawImage(asciiImg, (code % 16) * 8, ((code / 16) | 0) * 8, 8, 8, x, 0, 16, 16);
		} else if (UNI[code]) {
			var h = UNI[code], w = h.length > 32 ? 16 : 8, per = w / 4;
			for (var row = 0; row < 16; row++) {
				var bits = parseInt(h.substr(row * per, per), 16);
				for (var b = 0; b < w; b++) if (bits & (1 << (w - 1 - b))) g.fillRect(x + b, row, 1, 1);
			}
		}
	}
	// 글자를 캔버스로 그려 돌려줌: u=확대 배율, color=글자색, shadow=그림자색(없으면 생략)
	function pixText(str, u, color, shadow) {
		var cv = document.createElement("canvas");
		cv.className = "pt";
		function render() {
			var s = String(str), w = 0, i, ch;
			for (i = 0; i < s.length; i++) w += glyphW(s.charCodeAt(i));
			w = Math.max(w, 1);
			var pad = shadow ? 2 : 0;
			var base = document.createElement("canvas"); base.width = w + pad; base.height = 16 + pad;
			var g = base.getContext("2d"); g.imageSmoothingEnabled = false; g.fillStyle = "#fff";
			var x = 0;
			for (i = 0; i < s.length; i++) { ch = s.charCodeAt(i); drawGlyph(g, ch, x); x += glyphW(ch); }
			g.globalCompositeOperation = "source-in"; g.fillStyle = color; g.fillRect(0, 0, base.width, base.height);
			var out = document.createElement("canvas"); out.width = base.width; out.height = base.height;
			var o = out.getContext("2d"); o.imageSmoothingEnabled = false;
			if (shadow) {
				var sh = document.createElement("canvas"); sh.width = base.width; sh.height = base.height;
				var sg = sh.getContext("2d"); sg.drawImage(base, 0, 0); sg.globalCompositeOperation = "source-in"; sg.fillStyle = shadow; sg.fillRect(0, 0, sh.width, sh.height);
				o.drawImage(sh, pad, pad, base.width - pad, base.height - pad, pad, pad, base.width - pad, base.height - pad);
			}
			o.drawImage(base, 0, 0, base.width - pad, base.height - pad, 0, 0, base.width - pad, base.height - pad);
			cv.width = out.width * u; cv.height = out.height * u;
			var f = cv.getContext("2d"); f.imageSmoothingEnabled = false; f.clearRect(0, 0, cv.width, cv.height);
			f.drawImage(out, 0, 0, cv.width, cv.height);
			cv.style.width = cv.width + "px"; cv.style.height = cv.height + "px";
		}
		cv.setText = function (t) { str = t; if (fontReady) render(); };
		if (fontReady) render(); else textQueue.push(render);
		return cv;
	}

	var css = document.createElement("style");
	css.textContent = [
		"html.shin-hold #loading_screen{display:block!important;visibility:visible!important;z-index:2147483000!important}",
		"#shin-intro{position:fixed;inset:0;z-index:2147483500;display:flex;align-items:center;justify-content:center;transition:opacity .35s steps(4)}",
		"#shin-intro.out{opacity:0;pointer-events:none}",
		"#shin-intro canvas.pt{image-rendering:pixelated;display:block;max-width:100%}",
		"#shin-intro .bg{position:absolute;inset:-40px;width:calc(100% + 80px);height:calc(100% + 80px);object-fit:cover;filter:blur(10px) brightness(1.5) saturate(1.2);image-rendering:pixelated}",
		"#shin-intro .shade{position:absolute;inset:0;background:rgba(0,0,0,.45)}",
		/* 인벤토리 같은 회색 패널 */
		"#shin-intro .card{position:relative;width:min(780px,95vw);max-height:96vh;overflow:auto;box-sizing:border-box;padding:22px 24px 18px;background:#c6c6c6;border:4px solid #000;box-shadow:inset 4px 4px 0 #fff,inset -4px -4px 0 #555;scrollbar-width:none}",
		"#shin-intro .card::-webkit-scrollbar{display:none}",
		"#shin-intro .row{margin:0 0 6px}",
		"#shin-intro .gap{height:12px}",
		/* 글자칸: 검은 바탕 + 회색 테두리 */
		"#shin-intro .field{position:relative;box-sizing:border-box;height:52px;background:#000;border:3px solid #8b8b8b;display:flex;align-items:center;padding:0 10px;cursor:text}",
		"#shin-intro .field.focus{border-color:#fff}",
		"#shin-intro .field.shake{animation:shinshake .3s steps(6)}",
		"#shin-intro .field input{position:absolute;inset:0;width:100%;height:100%;opacity:0;border:0;padding:0;margin:0;cursor:text;font-size:16px}",
		"#shin-intro .cur{display:inline-block;width:2px;height:28px;background:#fff;margin-left:2px;animation:shinblink 1s steps(1) infinite}",
		"#shin-intro .field:not(.focus) .cur{display:none}",
		"#shin-intro .typed{display:flex;align-items:center;pointer-events:none}",
		/* 아이템 칸처럼 생긴 스킨 칸 */
		"#shin-intro .skins{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:6px;max-height:34vh;overflow:auto;padding:6px;background:#8b8b8b;border:3px solid;border-color:#373737 #fff #fff #373737;scrollbar-width:thin;scrollbar-color:#555 #000}",
		"#shin-intro .sk{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;padding:8px 2px 6px;background:#8b8b8b;border:3px solid;border-color:#373737 #fff #fff #373737;cursor:pointer}",
		"#shin-intro .sk:hover{background:#a9a9a9}",
		"#shin-intro .sk.sel{background:#b9b9b9;outline:3px solid #ffff55;outline-offset:-1px;z-index:1}",
		"#shin-intro .sk .fig{width:48px;height:96px;image-rendering:pixelated}",
		"#shin-intro .sk .nm{margin-top:4px;display:flex;flex-direction:column;align-items:center;gap:0}",
		"#shin-intro .addrow{display:flex;align-items:center;gap:10px;flex-wrap:wrap}",
		"#shin-intro .models{display:flex;gap:6px;margin-left:auto}",
		"#shin-intro .foot{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;margin-top:14px;flex-wrap:wrap}",
		"#shin-intro .prog{flex:1;min-width:190px}",
		"#shin-intro .pbar{margin-top:4px;height:18px;box-sizing:border-box;border:3px solid #000;background:#555;padding:2px}",
		"#shin-intro .pbar i{display:block;height:100%;width:0;background:#55ff55;box-shadow:inset 0 -3px 0 #00aa00}",
		"#shin-intro .credit{margin-top:10px;display:flex;justify-content:center}",
		"@keyframes shinblink{50%{opacity:0}}",
		"@keyframes shinshake{20%{transform:translateX(-8px)}40%{transform:translateX(8px)}60%{transform:translateX(-6px)}80%{transform:translateX(6px)}}"
	].join("\n");

	var root = null, nameEl, fieldEl, typedBox, hintEl, selIdx = 0, progT, progB, nameCv = null, customSkin = null, customModel = 0;
	// 64x32 옛 스킨을 64x64 로 바꾸기 (왼팔/왼다리를 오른쪽 것을 뒤집어 채움)
	function legacyFix(g) {
		function mc(sx, sy, dx, dy, w, h) {
			var im = g.getImageData(sx, sy, w, h), o = g.createImageData(w, h);
			for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) { var a = (y * w + x) * 4, b = (y * w + (w - 1 - x)) * 4; o.data[b] = im.data[a]; o.data[b + 1] = im.data[a + 1]; o.data[b + 2] = im.data[a + 2]; o.data[b + 3] = im.data[a + 3]; }
			g.putImageData(o, dx, dy);
		}
		var legs = [[4, 16, 20, 48, 4, 4], [8, 16, 24, 48, 4, 4], [0, 20, 24, 52, 4, 12], [4, 20, 20, 52, 4, 12], [8, 20, 16, 52, 4, 12], [12, 20, 28, 52, 4, 12]];
		var arms = [[44, 16, 36, 48, 4, 4], [48, 16, 40, 48, 4, 4], [40, 20, 40, 52, 4, 12], [44, 20, 36, 52, 4, 12], [48, 20, 32, 52, 4, 12], [52, 20, 44, 52, 4, 12]];
		legs.concat(arms).forEach(function (q) { mc.apply(null, q); });
	}
	var DARK = "#404040", WHITE = "#ffffff", SH = "#3f3f3f";

	function drawFigure(cv, img) {
		var c = cv.getContext("2d"); c.imageSmoothingEnabled = false; c.clearRect(0, 0, 16, 32);
		var h = img.naturalHeight || 64, newFmt = h >= 64;
		function part(sx, sy, w, hh, dx, dy, flip) {
			if (!flip) { c.drawImage(img, sx, sy, w, hh, dx, dy, w, hh); return; }
			c.save(); c.translate(dx + w, dy); c.scale(-1, 1); c.drawImage(img, sx, sy, w, hh, 0, 0, w, hh); c.restore();
		}
		part(8, 8, 8, 8, 4, 0, false);
		part(20, 20, 8, 12, 4, 8, false);
		part(44, 20, 4, 12, 0, 8, false);
		if (newFmt) part(36, 52, 4, 12, 12, 8, false); else part(44, 20, 4, 12, 12, 8, true);
		part(4, 20, 4, 12, 4, 20, false);
		if (newFmt) part(20, 52, 4, 12, 8, 20, false); else part(4, 20, 4, 12, 8, 20, true);
		part(40, 8, 8, 8, 4, 0, false);
	}

	function buildBackground(cv) {
		var n = PANO.length; if (!n) return;
		cv.width = 256 * n; cv.height = 256;
		var c = cv.getContext("2d");
		PANO.forEach(function (src, i) {
			var im = new Image();
			im.onload = function () { c.drawImage(im, i * 256, 0, 256, 256); };
			im.src = src;
		});
	}

	function div(cls, parent) { var d = document.createElement("div"); if (cls) d.className = cls; if (parent) parent.appendChild(d); return d; }

	function renderTyped() {
		if (!typedBox) return;
		var v = nameEl.value || "";
		while (typedBox.firstChild) typedBox.removeChild(typedBox.firstChild);
		if (v) { typedBox.appendChild(pixText(v, 2, WHITE, SH)); var cur = document.createElement("span"); cur.className = "cur"; typedBox.appendChild(cur); }
		else { typedBox.appendChild(pixText("영어, 숫자, _ 로 3~16글자", 1, "#8b8b8b")); var c2 = document.createElement("span"); c2.className = "cur"; c2.style.marginLeft = "-" + 0 + "px"; typedBox.insertBefore(c2, typedBox.firstChild); }
	}

	function buildUI() {
		if (root || !docEl) return;
		root = div(""); root.id = "shin-intro";
		var bg = document.createElement("canvas"); bg.className = "bg"; buildBackground(bg); root.appendChild(bg);
		div("shade", root);
		var card = div("card", root);

		var r = div("row", card); r.appendChild(pixText("WEB EDITION", 1, "#707070"));
		r = div("row", card); r.appendChild(pixText("플레이어 설정", 2, DARK));
		r = div("row", card); r.appendChild(pixText("이름과 스킨을 고르고 플레이를 눌러 주세요. 처음 한 번만 해요.", 1, "#555555"));
		div("gap", card);
		r = div("row", card); r.appendChild(pixText("이름", 1, DARK));
		fieldEl = div("field", card);
		typedBox = div("typed", fieldEl);
		nameEl = document.createElement("input"); nameEl.type = "text"; nameEl.maxLength = 16; nameEl.autocomplete = "off"; nameEl.spellcheck = false;
		fieldEl.appendChild(nameEl);
		hintEl = div("row", card); hintEl.style.minHeight = "18px"; hintEl.style.marginTop = "4px";
		hintEl.appendChild(pixText(" ", 1, "#aa0000")); nameCv = hintEl.firstChild;
		r = div("row addrow", card); r.appendChild(pixText("스킨", 1, DARK));
		var addBtn = document.createElement("mc-button"); addBtn.setAttribute("width", "150px"); addBtn.setAttribute("height", "34px"); addBtn.setAttribute("bg-top", "#8b8b8b"); addBtn.setAttribute("bg-bottom", "#5a5a5a");
		addBtn.appendChild(pixText("스킨 추가", 1, WHITE, SH)); r.appendChild(addBtn);
		var modelBox = div("models", r); var mA = document.createElement("mc-button"), mB = document.createElement("mc-button");
		[[mA, "스티브 팔"], [mB, "알렉스 팔"]].forEach(function (q) { q[0].setAttribute("width", "104px"); q[0].setAttribute("height", "34px"); q[0].appendChild(pixText(q[1], 1, WHITE, SH)); modelBox.appendChild(q[0]); });
		function showModel() { mA.style.opacity = customModel === 0 ? "1" : ".55"; mB.style.opacity = customModel === 1 ? "1" : ".55"; }
		mA.addEventListener("click", function () { customModel = 0; showModel(); }); mB.addEventListener("click", function () { customModel = 1; showModel(); });
		modelBox.style.display = "none"; showModel();
		var fileIn = document.createElement("input"); fileIn.type = "file"; fileIn.accept = "image/png"; fileIn.style.display = "none"; r.appendChild(fileIn);
		addBtn.addEventListener("click", function () { fileIn.value = ""; fileIn.click(); });
		var grid = div("skins", card);
		SKINS.forEach(function (s, k) {
			var d = div("sk" + (k === 0 ? " sel" : ""), grid); d.dataset.i = String(k);
			var cv = document.createElement("canvas"); cv.width = 16; cv.height = 32; cv.className = "fig"; d.appendChild(cv);
			var nm = div("nm", d); s.n.split(" ").forEach(function (w) { nm.appendChild(pixText(w, 1, WHITE, SH)); });
			var im = new Image(); im.onload = function () { drawFigure(cv, im); }; im.src = s.d;
			d.addEventListener("click", function () { selIdx = k; pickSlot(d); });
		});
		fileIn.addEventListener("change", function () {
			var f = fileIn.files && fileIn.files[0]; if (!f) return;
			var url = URL.createObjectURL(f), im = new Image();
			im.onload = function () {
				URL.revokeObjectURL(url);
				var w = im.naturalWidth, h = im.naturalHeight;
				if (w !== 64 || (h !== 64 && h !== 32)) { setHint("스킨 파일은 64x64 (또는 64x32) PNG여야 해요."); return; }
				var cv = document.createElement("canvas"); cv.width = 64; cv.height = 64;
				var g = cv.getContext("2d"); g.imageSmoothingEnabled = false; g.drawImage(im, 0, 0);
				if (h === 32) legacyFix(g);
				var px = g.getImageData(0, 0, 64, 64).data, out = new Uint8Array(64 * 64 * 4);
				for (var i = 0; i < 4096; i++) { out[i * 4] = px[i * 4 + 3]; out[i * 4 + 1] = px[i * 4 + 2]; out[i * 4 + 2] = px[i * 4 + 1]; out[i * 4 + 3] = px[i * 4]; } // A,B,G,R 순서(게임 저장 형식)
				var nm2 = (f.name || "skin.png").replace(/[^A-Za-z0-9_.\-]/g, "_").slice(0, 40);
				customSkin = { name: nm2, data: out, model: customModel };
				var slot = grid.querySelector(".sk.custom");
				if (!slot) {
					slot = div("sk custom", grid); grid.insertBefore(slot, grid.firstChild);
					var cvf = document.createElement("canvas"); cvf.width = 16; cvf.height = 32; cvf.className = "fig"; slot.appendChild(cvf);
					var nmb = div("nm", slot); nmb.appendChild(pixText("내 스킨", 1, WHITE, SH));
					slot.addEventListener("click", function () { selIdx = -1; pickSlot(slot); });
				}
				var cvf2 = slot.querySelector("canvas.fig"); drawFigure(cvf2, cv);
				modelBox.style.display = "flex"; selIdx = -1; pickSlot(slot); setHint("");
			};
			im.onerror = function () { URL.revokeObjectURL(url); setHint("그림 파일을 읽지 못했어요."); };
			im.src = url;
		});
		function pickSlot(el) { Array.prototype.forEach.call(grid.children, function (e) { e.classList.remove("sel"); }); el.classList.add("sel"); }
		var foot = div("foot", card);
		var prog = div("prog", foot);
		progT = pixText("게임을 준비하는 중...", 1, "#555555"); prog.appendChild(progT);
		var pb = div("pbar", prog); progB = document.createElement("i"); pb.appendChild(progB);
		var play = document.createElement("mc-button"); play.setAttribute("width", "220px"); play.setAttribute("height", "56px");
		play.appendChild(pixText("플레이", 2, WHITE, SH)); foot.appendChild(play);
		var cr = div("credit", card); cr.appendChild(pixText("Made by Shin Jaewon", 1, "#707070"));
		docEl.appendChild(css); docEl.appendChild(root);

		renderTyped();
		fieldEl.addEventListener("mousedown", function () { setTimeout(function () { nameEl.focus(); }, 0); });
		nameEl.addEventListener("focus", function () { fieldEl.classList.add("focus"); });
		nameEl.addEventListener("blur", function () { fieldEl.classList.remove("focus"); });
		nameEl.addEventListener("input", function () { nameEl.value = nameEl.value.replace(/[^A-Za-z0-9_]/g, ""); renderTyped(); setHint(""); });
		play.addEventListener("click", submit);
		nameEl.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); submit(); } });
		setTimeout(function () { try { nameEl.focus(); } catch (e) {} }, 150);
		// 게임이 키 입력을 가로채지 못하게 이 화면 안에서만 처리
		["keydown", "keyup", "keypress"].forEach(function (t) { card.addEventListener(t, function (e) { e.stopPropagation(); }, false); });
	}

	function setHint(msg) { if (nameCv && nameCv.setText) nameCv.setText(msg || " "); }
	var submitted = false;
	function submit() {
		if (submitted) return;
		var v = (nameEl.value || "").trim();
		if (!/^[A-Za-z0-9_]{3,16}$/.test(v)) {
			setHint("이름은 영어, 숫자, _ 로 3~16글자여야 해요.");
			fieldEl.classList.remove("shake"); void fieldEl.offsetWidth; fieldEl.classList.add("shake"); nameEl.focus();
			return;
		}
		if (/^guest_/i.test(v)) { setHint("Guest_ 로 시작하는 이름은 쓸 수 없어요."); return; }
		submitted = true;
		try {
			localStorage.setItem(LS_USER, btoa(v));
			if (selIdx === -1 && customSkin) { customSkin.model = customModel; localStorage.setItem(LS_P, makeProfile(v, 0, customSkin)); }
			else localStorage.setItem(LS_P, makeProfile(v, SKINS[selIdx] ? SKINS[selIdx].i : 0));
			localStorage.setItem(LS_FLAG, "1");
		} catch (e) {}
		startHold();
		if (root) root.classList.add("out");
		setTimeout(function () { if (root && root.parentNode) root.parentNode.removeChild(root); root = null; }, 500);
		openGate();
	}

	/* ═══ 보류(입력 잠금 + 부팅 화면 유지) 시작/종료 ═══ */
	var finished = false, profileTries = 0, profileTimer = null, seenScreen = false, loadedAt = 0;
	function startHold() {
		if (hold) return;
		hold = true; holdStart = Date.now();
		var ls0 = document.getElementById("loading_screen"); if (ls0) { ls0.style.opacity = "1"; ls0.style.transition = ""; }
		docEl.classList.add("shin-hold");
		var st = document.getElementById("boot_status"); if (st) st.setAttribute("data-shin", "1");
		var bf = document.getElementById("boot_bar_fill"); if (bf) bf.style.width = "85%";
	}
	function finish() {
		if (finished) return; finished = true;
		if (profileTimer) clearInterval(profileTimer);
		var ls = document.getElementById("loading_screen"), bf = document.getElementById("boot_bar_fill"), st = document.getElementById("boot_status");
		// 다 불러오면 흰색 바를 100% 로 채운 뒤 부드럽게 사라지게 함
		if (bf) { bf.style.transition = "width .25s"; bf.style.width = "100%"; }
		if (st) st.textContent = "최적화하는 중... 100%";
		setTimeout(function () {
			hold = false;
			if (ls) { ls.style.transition = "opacity .6s ease"; ls.style.opacity = "0"; }
		}, 450);
		setTimeout(function () {
			if (ls) { ls.style.display = "none"; ls.style.opacity = ""; ls.style.transition = ""; }
			docEl.classList.remove("shin-hold");
		}, 1150);
	}

	/* ═══ 게임 쪽 신호 읽기: 모드가 화면이 열릴 때마다 SHIN_SCREEN|화면|제목|너비|높이 를 출력 ═══ */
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
	function confirmProfile(W, H) {
		if (profileTimer) clearInterval(profileTimer);
		profileTries = 0;
		profileTimer = setInterval(function () {
			if (finished || ++profileTries > 12) { clearInterval(profileTimer); return; }
			// "완료" 버튼: 아래쪽 기준 / 가운데 기준 두 위치를 번갈아 누름 (화면 크기가 달라도 한쪽은 맞음)
			if (profileTries % 2 === 1) shinClick(W / 2, H - 34.3, W, H); else shinClick(W / 2, H / 2 + 85.7, W, H);
		}, 300);
	}
	function onScreen(scr, title, W, H) {
		seenScreen = true;
		if (!hold || finished) return;
		if (scr === "title") { setTimeout(finish, 350); return; }
		// 프로필 화면의 "완료" 는 모드가 실제 버튼 위치를 읽어서 눌러 줌
	}
	var origLog = console.log;
	console.log = function () {
		try {
			var s = Array.prototype.join.call(arguments, " ");
			var m = /SHIN_SCREEN\|([^|]*)\|([^|]*)\|([\d.]+)\|([\d.]+)/.exec(s);
			if (m) { var a = m.slice(1); setTimeout(function () { onScreen(a[0], a[1], +a[2], +a[3]); }, 0); }
		} catch (e) {}
		return origLog.apply(console, arguments);
	};

	/* ═══ 부팅 진행률을 카드와 연결 ═══ */
	var bootFn;
	try {
		Object.defineProperty(window, "__eaglerBoot", {
			configurable: true,
			get: function () { return wrapped; },
			set: function (f) { bootFn = f; }
		});
	} catch (e) {}
	function wrapped(pct, text) {
		try {
			if (progB && typeof pct === "number") progB.style.width = Math.max(2, Math.min(100, pct)) + "%";
			if (progT && progT.setText && typeof pct === "number") progT.setText(pct >= 100 ? "준비 끝!" : "게임을 준비하는 중... " + Math.min(99, pct) + "%");
			if (typeof pct === "number" && pct >= 80 && !loadedAt) loadedAt = Date.now();
		} catch (e) {}
		if (hold && typeof pct === "number") {
			var bf = document.getElementById("boot_bar_fill");
			if (bf) bf.style.width = Math.max(85, Math.min(100, pct)) + "%";
		}
		return bootFn ? bootFn.apply(this, arguments) : undefined;
	}

	/* ═══ 시작 ═══ */
	function start() {
		if (returning) {
			startHold(); openGate();
		} else {
			buildUI();
		}
		// 안전장치: 오래 걸리면 잠금을 풀어서 게임을 쓸 수 있게 함
		setInterval(function () {
			if (!hold || finished) return;
			var waited = Date.now() - holdStart;
			if (waited > 180000 || (loadedAt && Date.now() - loadedAt > 60000)) finish();
		}, 2000);
	}
	if (docEl) {
		try { docEl.appendChild(css); } catch (e) {}
		if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);
	}
	window.__shIntro = { returning: returning, finish: finish };
})();


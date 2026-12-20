/* shinjaewon: QR 연결 (인터넷 연결 서비스가 막혔을 때) — QR 만들기/보여 주기 + 카메라로 스캔
   - 손님: 코드를 입력했는데 연결 서비스에 접속하지 못하면 자동으로 QR 이 뜸 → 호스트가 스캔 → 호스트의 답장 QR 을 손님이 스캔
   - 호스트: 'QR 연결' 버튼 → 카메라 허용 → 손님 QR 스캔 → 답장 QR 표시
   - 만들기: qrcode-generator (MIT), 읽기: BarcodeDetector 가 있으면 그것, 없으면 jsQR (Apache-2.0) */
(function () {
	"use strict";
	var docEl = document.documentElement;
	var screenKind = "", screenTitle = "", screenOpen = false, dock = null, dockQR = null;
	var inWorld = false, hostActive = false, root = null, btn = null, stream = null, scanTimer = 0, lastQR = null;

	var css = document.createElement("style");
	css.textContent = [
		"#shin-qr{position:fixed;inset:0;z-index:2147483560;display:none;align-items:center;justify-content:center;background:rgba(8,10,16,.82);padding:3vmin;box-sizing:border-box;font-family:'Noto Sans KR','Malgun Gothic','Apple SD Gothic Neo','Segoe UI',system-ui,sans-serif}",
		"#shin-qr .card{width:min(640px,94vw);max-height:96vh;overflow:auto;background:#fff;color:#16181d;border-radius:18px;padding:clamp(14px,2.6vmin,26px);text-align:center;box-shadow:0 20px 60px rgba(0,0,0,.5)}",
		"#shin-qr h2{margin:0 0 6px;font-size:clamp(17px,3vmin,24px)}",
		"#shin-qr p{margin:6px 0 12px;font-size:clamp(13px,2.3vmin,17px);line-height:1.5;color:#3b4150}",
		"#shin-qr canvas.qr{width:min(78vmin,560px);height:min(78vmin,560px);image-rendering:pixelated;background:#fff;display:block;margin:0 auto 10px;border:10px solid #fff;box-sizing:border-box;outline:1px solid #e3e6ee}",
		"#shin-qr video{width:min(78vmin,560px);max-height:60vh;background:#000;border-radius:12px;display:block;margin:0 auto 10px}",
		"#shin-qr .row{display:flex;gap:10px;justify-content:center;flex-wrap:wrap}",
		"#shin-qr button{font:inherit;font-weight:700;font-size:clamp(14px,2.5vmin,18px);padding:10px 20px;border-radius:12px;border:0;cursor:pointer;background:#3a4bd6;color:#fff}",
		"#shin-qr button.sec{background:#e9ecf5;color:#16181d}",
		"#shin-qr .err{color:#b3261e;font-weight:700}",
		"#shin-qr-dock{position:fixed;left:8px;bottom:58px;z-index:2147483530;display:none;pointer-events:none;background:rgba(0,0,0,.62);color:#fff;padding:6px 8px;font:700 14px 'Noto Sans KR','Malgun Gothic',sans-serif;max-width:min(52vmin,420px)}",
		"#shin-qr-dock canvas{display:block;width:min(46vmin,380px);height:min(46vmin,380px);image-rendering:pixelated;background:#fff;margin-top:5px}",
		"#shin-qr-btn{position:fixed;right:10px;top:10px;z-index:2147483540;display:none;font:700 14px 'Noto Sans KR','Malgun Gothic',sans-serif;padding:8px 14px;border-radius:10px;border:2px solid #fff;background:rgba(40,50,120,.9);color:#fff;cursor:pointer}"
	].join("\n");

	function build() {
		if (root) return;
		root = document.createElement("div"); root.id = "shin-qr";
		root.innerHTML = '<div class="card"></div>';
		docEl.appendChild(css); docEl.appendChild(root);
		btn = document.createElement("button"); btn.id = "shin-qr-btn"; btn.type = "button"; btn.textContent = "QR 연결";
		btn.addEventListener("click", function () { openScanner("QR 연결", "상대방 화면의 QR 코드를 카메라에 비춰 주세요."); });
		docEl.appendChild(btn);
		refreshBtn();
	}
	function card() { build(); return root.querySelector(".card"); }
	function show() { build(); root.style.display = "flex"; try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) {} }
	function hide() { stopScan(); if (root) root.style.display = "none"; }
	function refreshBtn() { if (btn) btn.style.display = (!inWorld || hostActive || (window.__shLan && window.__shLan.pendingGuest)) ? "block" : "none"; }

	function drawQR(text, host) {
		var cv = document.createElement("canvas"); cv.className = "qr";
		try {
			var qr = window.qrcode(0, "L"); qr.addData(text, "Byte"); qr.make();
			var n = qr.getModuleCount(), q = 4, px = 6, size = (n + q * 2) * px;
			cv.width = cv.height = size; var g = cv.getContext("2d");
			g.fillStyle = "#fff"; g.fillRect(0, 0, size, size); g.fillStyle = "#000";
			for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (qr.isDark(r, c)) g.fillRect((c + q) * px, (r + q) * px, px, px);
		} catch (e) { return null; }
		return cv;
	}
	function panel(title, text, qrText, buttons) {
		var c = card(); c.innerHTML = "";
		var h = document.createElement("h2"); h.textContent = title; c.appendChild(h);
		var p = document.createElement("p"); p.textContent = text; c.appendChild(p);
		if (qrText) {
			var cv = drawQR(qrText);
			if (cv) c.appendChild(cv); else { var er = document.createElement("p"); er.className = "err"; er.textContent = "QR 을 만들지 못했어요."; c.appendChild(er); }
		}
		var row = document.createElement("div"); row.className = "row";
		buttons.forEach(function (b) { var e = document.createElement("button"); e.type = "button"; e.textContent = b[0]; if (b[2]) e.className = "sec"; e.addEventListener("click", b[1]); row.appendChild(e); });
		c.appendChild(row);
		show();
	}

	/* ── 보여 주기 ── */
	function showGuest(offer) {
		lastQR = { kind: "guest", text: offer };
		panel("호스트에게 이 QR 을 보여 주세요", "호스트가 'QR 연결'을 눌러 이 화면을 스캔한 뒤, 호스트 화면에 나오는 답장 QR 을 아래 버튼으로 스캔하세요.", offer, [
			["답장 QR 스캔", function () { openScanner("호스트의 답장 QR 스캔", "호스트 화면의 답장 QR 을 카메라에 비춰 주세요."); }],
			["닫기", hide, true]
		]);
	}
	function isChat() { return inWorld && screenOpen && (/chat/i.test(screenKind) || /chat|채팅/i.test(screenTitle)); }
	function setDock(label, text) {
		if (!dock) { dock = document.createElement("div"); dock.id = "shin-qr-dock"; docEl.appendChild(dock); }
		dockQR = { label: label, text: text, drawn: false };
	}
	setInterval(function () {
		if (!dock) return;
		var on = !!dockQR && isChat();
		dock.style.display = on ? "block" : "none";
		if (on && !dockQR.drawn) {
			dock.innerHTML = ""; var t = document.createElement("div"); t.textContent = dockQR.label; dock.appendChild(t);
			var cv = drawQR(dockQR.text); if (cv) dock.appendChild(cv); dockQR.drawn = true;
		}
	}, 250);
	function showReply(reply) {
		lastQR = { kind: "reply", text: reply };
		if (inWorld) { // 월드 안: 채팅창을 열면 채팅 메시지처럼 QR 이 보임
			setDock("[연결 QR] 손님이 이 QR 을 스캔하면 연결돼요", reply);
			if (window.__shLan && window.__shLan.toast) window.__shLan.toast("채팅창을 열면 연결 QR 이 보여요", 8000);
			return;
		}
		panel("답장 QR", "손님이 이 QR 을 스캔하면 연결돼요. 연결되면 닫아도 돼요.", reply, [["닫기", hide, true]]);
	}

	/* ── 스캔 ── */
	function stopScan() {
		clearTimeout(scanTimer); scanTimer = 0;
		if (stream) { try { stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {} stream = null; }
	}
	function openScanner(title, text) {
		var c = card(); c.innerHTML = "";
		var h = document.createElement("h2"); h.textContent = title; c.appendChild(h);
		var p = document.createElement("p"); p.textContent = text; c.appendChild(p);
		var v = document.createElement("video"); v.setAttribute("playsinline", ""); v.muted = true; c.appendChild(v);
		var msg = document.createElement("p"); msg.textContent = "카메라를 켜는 중... (카메라 사용을 허용해 주세요)"; c.appendChild(msg);
		var row = document.createElement("div"); row.className = "row";
		var back = document.createElement("button"); back.type = "button"; back.className = "sec"; back.textContent = "취소"; back.addEventListener("click", hide); row.appendChild(back);
		if (lastQR) { var again = document.createElement("button"); again.type = "button"; again.className = "sec"; again.textContent = "내 QR 다시 보기"; again.addEventListener("click", function () { stopScan(); if (lastQR.kind === "guest") showGuest(lastQR.text); else showReply(lastQR.text); }); row.appendChild(again); }
		c.appendChild(row);
		show();
		if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { msg.className = "err"; msg.textContent = "이 브라우저에서는 카메라를 쓸 수 없어요."; return; }
		navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }).then(function (s) {
			stream = s; v.srcObject = s; v.play().catch(function () {});
			msg.textContent = "QR 을 화면 가운데에 맞춰 주세요";
			var cv = document.createElement("canvas"), g = cv.getContext("2d", { willReadFrequently: true });
			var det = null; try { if (window.BarcodeDetector) det = new window.BarcodeDetector({ formats: ["qr_code"] }); } catch (e) {}
			var busy = false;
			function tick() {
				if (!stream) return;
				scanTimer = setTimeout(tick, 120);
				if (busy || v.readyState < 2 || !v.videoWidth) return;
				busy = true;
				var found = null, finish = function (t) {
					busy = false;
					if (!t) return;
					var done = stopScanAndHandle(t, msg); if (done) clearTimeout(scanTimer);
				};
				try {
					if (det) { det.detect(v).then(function (r) { finish(r && r[0] && r[0].rawValue); }).catch(function () { busy = false; }); return; }
					var w = Math.min(960, v.videoWidth), hgt = Math.round(w * v.videoHeight / v.videoWidth);
					cv.width = w; cv.height = hgt; g.drawImage(v, 0, 0, w, hgt);
					var img = g.getImageData(0, 0, w, hgt), res = window.jsQR ? window.jsQR(img.data, w, hgt, { inversionAttempts: "dontInvert" }) : null;
					finish(res && res.data);
				} catch (e) { busy = false; }
			}
			tick();
		}).catch(function (e) {
			msg.className = "err";
			msg.textContent = (e && e.name === "NotAllowedError") ? "카메라 사용이 허용되지 않았어요. 주소창의 카메라 아이콘에서 허용해 주세요." : "카메라를 열지 못했어요.";
		});
	}
	function stopScanAndHandle(text, msg) {
		if (!window.__shLan || !window.__shLan.handleScan) return false;
		stopScan();
		msg.className = ""; msg.textContent = "읽었어요! 연결하는 중...";
		window.__shLan.handleScan(text).then(function (kind) {
			if (kind === "host") { /* 답장 QR 은 호스트가 곧 보여 줌 */ setTimeout(function () { if (root && root.style.display !== "none" && lastQR && lastQR.kind !== "reply") hide(); }, 4000); }
			else hide();
		}).catch(function () { msg.className = "err"; msg.textContent = "이 QR 은 이 게임의 연결 QR 이 아니에요. 다시 시도해 주세요."; setTimeout(function () { openScanner("QR 연결", "상대방 화면의 QR 코드를 카메라에 비춰 주세요."); }, 1500); });
		return true;
	}

	/* ── 게임 상태 (월드 안/밖, LAN 호스트 여부) ── */
	var orig = console.log;
	console.log = function () {
		try {
			var s = Array.prototype.join.call(arguments, " ");
			var sc = /SHIN_SCREEN\|([^|]*)\|([^|]*)\|/.exec(s);
			if (sc) { screenKind = sc[1]; screenTitle = sc[2]; screenOpen = true; }
			var ss = /SHIN_STATE\|screen\|(\d)/.exec(s);
			if (ss) screenOpen = ss[1] === "1";
			var st = /SHIN_STATE\|world\|(\d)/.exec(s);
			if (st) { inWorld = st[1] === "1"; refreshBtn(); }
			if (/SHIN_SCREEN\|title/.test(s)) { inWorld = false; refreshBtn(); }
		} catch (e) {}
		return orig.apply(console, arguments);
	};
	setInterval(function () { hostActive = !!(window.__shLan && window.__shLan.hosts && window.__shLan.hosts.length); if (!btn) build(); refreshBtn(); }, 1000);
	window.__shLanQR = { showGuest: showGuest, showReply: showReply, hide: hide, dock: function () { return dockQR; } };
})();

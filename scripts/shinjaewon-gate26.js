/* shinjaewon: 학교 시간표 잠금
   - 쉬는 시간/점심시간(평일)에는 게임을 시작할 수 없고, 플레이 중이어도 쉬는 시간이 되면 월드를 저장하고 닫음.
   - 수업 시간이 되면 자동으로 다시 열림.
   - 시간은 이 기기의 시계가 아니라 서버(GitHub 페이지의 응답 시간 / 대체: jdmc 서버)에서 가져옴 → 기기 시계를 바꿔도 소용없음.
   - 이 파일은 게임(Java)이 시작되기 전에 실행되고, 시작 코드는 window.__shSchedGate 가 풀릴 때까지 기다림. */
(function () {
	"use strict";
	// 쉬는 시간 [시작, 끝) (분 단위, 한국 시간). 수업: 9:00 시작, 45분 수업 + 10분 쉬는 시간, 12:30~13:30 점심, 6교시(15:10)까지 감시
	var BREAKS = [[9 * 60 + 45, 9 * 60 + 55], [10 * 60 + 40, 10 * 60 + 50], [11 * 60 + 35, 11 * 60 + 45], [12 * 60 + 30, 13 * 60 + 30], [14 * 60 + 15, 14 * 60 + 25]];
	var TIME_FALLBACK = "https://jdmc.corerepublix.co.kr/__time";
	var LOGO = /*LOGO_URI*/"";
	var FONT = /*FONT_URI*/"";

	/* 접속 지역 차단: 웹페이지는 와이파이 이름(SSID)을 읽을 수 없으므로, 그 와이파이의 공인 IP 로 막음.
	   BLOCKED_IPS 에 IP 전체("1.2.3.4") 또는 앞부분("1.2.3.")을 넣으면 그 네트워크에서는 항상 아래 문구만 보임.
	   주소창에 ?myip 를 붙여 열면 지금 네트워크의 공인 IP 가 화면에 표시됨 (차단할 와이파이에서 확인) */
	var BLOCKED_IPS = [];
	var BLOCK_TEXT = "해당 지역에서는 사용할 수 없습니다.";
	function myIP() {
		return fetch("https://api.ipify.org?format=json", { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (j) { return String(j.ip || ""); }).catch(function () { return ""; });
	}
	function netBlocked() {
		if (!BLOCKED_IPS.length) return Promise.resolve(false);
		return myIP().then(function (ip) {
			if (!ip) return false;
			for (var i = 0; i < BLOCKED_IPS.length; i++) { var b = BLOCKED_IPS[i]; if (ip === b || (b.charAt(b.length - 1) === "." && ip.indexOf(b) === 0)) return true; }
			return false;
		});
	}
	if (/[?&]myip\b/.test(location.search)) {
		myIP().then(function (ip) {
			var d = document.createElement("div");
			d.style.cssText = "position:fixed;left:10px;bottom:10px;z-index:2147483647;background:#111;color:#fff;font:bold 18px sans-serif;padding:10px 16px;border:2px solid #fff;border-radius:10px";
			d.textContent = "이 네트워크의 공인 IP: " + (ip || "(확인 실패)");
			(document.body || document.documentElement).appendChild(d);
		});
	}
	var ENABLED = false; // 시간표 잠금 끄기 (true 로 바꾸면 다시 켜짐)
	function kstParts(ms) { var d = new Date(ms + 9 * 3600 * 1000); return { dow: d.getUTCDay(), min: d.getUTCHours() * 60 + d.getUTCMinutes() }; }
	function isBlocked(ms) {
		if (!ENABLED) return false;
		var p = kstParts(ms);
		if (p.dow === 0 || p.dow === 6) return false; // 주말은 학교 시간이 아님
		for (var i = 0; i < BREAKS.length; i++) if (p.min >= BREAKS[i][0] && p.min < BREAKS[i][1]) return true;
		return false;
	}

	/* 서버 시간 가져오기 (기기 시계는 쓰지 않음) */
	function fromOrigin() {
		var u = String(location.href).split("#")[0].split("?")[0];
		if (!/^https?:/i.test(u)) return Promise.reject(0);
		return fetch(u + "?_t=" + Date.now() + Math.random().toString(36).slice(2), { method: "HEAD", cache: "no-store" }).then(function (r) {
			var d = r.headers.get("date"); if (!d) throw 0;
			var t = Date.parse(d); if (!t) throw 0;
			var age = parseInt(r.headers.get("age") || "0", 10) || 0;
			return t + age * 1000;
		});
	}
	function fromServer() {
		return fetch(TIME_FALLBACK + "?_t=" + Date.now(), { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (j) { if (!j || !j.ms) throw 0; return j.ms; });
	}
	/* 두 곳의 서버 시간을 모두 확인: 한 곳이라도 쉬는 시간이면 막음 (한쪽이 오래된 캐시여도 뚫리지 않게). 둘 다 실패하면 null */
	function serverNow() {
		return Promise.all([fromOrigin(), fromServer()].map(function (p) { return Promise.race([p, new Promise(function (_, rj) { setTimeout(rj, 6000); })]).catch(function () { return null; }); })).then(function (r) {
			var ok = r.filter(function (x) { return x !== null; });
			if (!ok.length) return null;
			for (var i = 0; i < ok.length; i++) if (isBlocked(ok[i])) return ok[i];
			return ok[0];
		});
	}

	/* 잠금 화면: 로고 + "지금은 플레이할 수 없습니다." */
	var lockEl = null;
	function showLock(text) {
		if (!document.documentElement) return;
		if (!lockEl) {
			var st = document.createElement("style");
			st.textContent = '@font-face{font-family:"Google Sans Flex";font-weight:600;src:url(' + FONT + ') format("woff2")}'
				+ "#shin_lock{position:fixed;inset:0;z-index:2147483646;background:#fff;display:flex;align-items:center;justify-content:center;cursor:default;-webkit-user-select:none;user-select:none}"
				+ "#shin_lock .row{display:flex;align-items:center;justify-content:center;padding:0 5vw;gap:clamp(12px,2.4vmin,26px)}"
				+ "#shin_lock img{width:clamp(44px,8vmin,76px);height:clamp(44px,8vmin,76px);flex:none}"
				+ '#shin_lock span{font:600 clamp(18px,3.6vmin,32px)/1.3 "Google Sans Flex","Malgun Gothic","Noto Sans CJK KR","Noto Sans KR",sans-serif;color:#111}';
			document.documentElement.appendChild(st);
			lockEl = document.createElement("div"); lockEl.id = "shin_lock";
			lockEl.innerHTML = '<div class="row"><img alt="" src="' + LOGO + '"><span></span></div>';
			document.documentElement.appendChild(lockEl);
			// 개발자 도구로 지워도 다시 만들어짐
			new MutationObserver(function () { if (lockLocked && lockEl && !lockEl.isConnected) document.documentElement.appendChild(lockEl); }).observe(document.documentElement, { childList: true });
			["contextmenu", "keydown", "keyup", "mousedown", "touchstart", "wheel"].forEach(function (t) { lockEl.addEventListener(t, function (e) { e.preventDefault(); e.stopPropagation(); }, true); });
		}
		lockEl.querySelector("span").textContent = text || "지금은 플레이할 수 없습니다.";
		lockEl.style.display = "flex"; lockLocked = true;
	}
	var lockLocked = false;
	function hideLock() { lockLocked = false; if (lockEl) lockEl.style.display = "none"; }

	/* 게임 시작 전: 쉬는 시간이면 영원히 기다림 (수업 시간이 되면 자동으로 풀림) */
	var started = false;
	window.__shSchedGate = new Promise(function (resolve) {
		function check() {
			netBlocked().then(function (nb) {
				if (nb) { showLock(BLOCK_TEXT); setTimeout(check, 30000); return; }
				next();
			});
		}
		function next() {
			if (!ENABLED) { hideLock(); started = true; resolve(); return; }
			serverNow().then(function (t) {
				if (t === null) { showLock("시간을 확인할 수 없어요. 인터넷 연결을 확인해 주세요."); setTimeout(check, 8000); return; }
				if (isBlocked(t)) { showLock(); setTimeout(check, 10000); return; }
				hideLock(); started = true; resolve();
			});
		}
		check();
	});

	/* 플레이 중: 20초마다 확인 → 쉬는 시간이 되면 월드 저장 후 닫음 */
	var saved = false, enforcing = false, origLog = console.log;
	console.log = function () {
		try { if (/SHIN_SAVED/.test(Array.prototype.join.call(arguments, " "))) saved = true; } catch (e) {}
		return origLog.apply(console, arguments);
	};
	function pressSave() {
		try {
			var c = document.querySelector("#game_frame canvas") || document.querySelector("canvas"); if (!c) return;
			["keydown", "keyup"].forEach(function (t) { c.dispatchEvent(new KeyboardEvent(t, { code: "F10", key: "F10", keyCode: 121, which: 121, bubbles: true, cancelable: true, view: window })); });
		} catch (e) {}
	}
	function enforce() {
		if (enforcing) return; enforcing = true;
		showLock("쉬는 시간이라 월드를 저장하고 닫는 중...");
		var tries = 0;
		(function again() {
			pressSave(); tries++;
			if (saved || tries >= 6) {
				setTimeout(function () {
					showLock();
					window.__shAllowUnload = true;
					setTimeout(function () { try { location.reload(); } catch (e) {} }, 1200);
				}, saved ? 1500 : 500);
			} else setTimeout(again, 1200);
		})();
	}
	setInterval(function () {
		if (!ENABLED || !started || enforcing) return;
		serverNow().then(function (t) { if (t !== null && isBlocked(t)) enforce(); });
	}, 10000);
	function recheck() { if (!ENABLED || !started || enforcing) return; serverNow().then(function (t) { if (t !== null && isBlocked(t)) enforce(); }); }
	document.addEventListener("visibilitychange", function () { if (!document.hidden) recheck(); });
	window.addEventListener("focus", recheck);
	window.addEventListener("pageshow", function (e) { if (e.persisted) { try { location.reload(); } catch (x) {} } });
	setInterval(function () {
		if (!started || enforcing || !BLOCKED_IPS.length) return;
		netBlocked().then(function (nb) { if (nb && !enforcing) { enforcing = true; showLock(BLOCK_TEXT); window.__shAllowUnload = true; setTimeout(function () { try { location.reload(); } catch (e) {} }, 800); } });
	}, 60000);
	window.__shSched = { isBlocked: isBlocked };
})();




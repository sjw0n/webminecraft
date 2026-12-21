/* shinjaewon: 서버 코드 8자리로 같은 와이파이 LAN 멀티플레이 (게임 전용 중계 서버 없이)
   - 게임은 접속 정보(WebRTC)를 중계 서버로만 주고받는다. 여기서는 그쪽으로 가는 WebSocket 을 "가짜"로 바꿔 치기하고,
     접속 정보(수백 글자)는 코드가 아니라 공개 쪽지함(ntfy.sh, 무료 공개 게시판)을 통해 자동으로 전달한다.
     사람은 8자리 서버 코드만 입력하면 된다. 게임 데이터(월드/채팅)는 서버를 거치지 않고 기기끼리 직접 간다.
   - 통신 규칙은 relay_dl/__main__.py 와 같다. */
(function () {
	"use strict";
	var RealWS = window.WebSocket;
	var RELAY_RE = /^wss?:\/\/[^\/]*relay/i;
	var REAL_RELAY = ""; //@@RELAY@@  (비어 있으면 공개 쪽지함 방식, 주소가 있으면 그 중계 서버를 사용)
	var BROKER = "wss://0.peerjs.com/peerjs?key=peerjs"; // 연결 정보를 서로 건네주는 공개 무료 서비스 (PeerJS). 내가 운영하는 서버가 아님
	var PREFIX = "shinjw8-";
	var TURN_URL = ""; // TURN(유료 중계)은 사용하지 않음: 데이터는 절대 중계를 거치지 않고 기기끼리 직접 연결만 시도
	var turnCache = null;
	function getTurn() {
		if (!TURN_URL) return Promise.resolve([]);
		if (turnCache && Date.now() < turnCache.exp) return Promise.resolve(turnCache.list);
		var ctl = typeof AbortController !== "undefined" ? new AbortController() : null, t = setTimeout(function () { if (ctl) ctl.abort(); }, 3500);
		return fetch(TURN_URL, { cache: "no-store", signal: ctl ? ctl.signal : undefined }).then(function (r) { if (!r.ok) throw new Error("turn " + r.status); return r.json(); }).then(function (j) {
			clearTimeout(t); var list = [];
			(j.iceServers || []).forEach(function (sv) {
				[].concat(sv.urls || sv.url || []).forEach(function (u) {
					u = String(u); var typ = /^turns?:/i.test(u) ? "T" : "S";
					if (typ === "T" && (!sv.username || !sv.credential)) return;
					list.push({ typ: typ, url: u, user: sv.username || "", pw: sv.credential || "" });
				});
			});
			turnCache = { list: list, exp: Date.now() + 50 * 60 * 1000 };
			dbg("TURN 인증 받음 (" + list.length + "개)"); return list;
		}).catch(function (e) { clearTimeout(t); turnCache = { list: [], exp: Date.now() + 60 * 1000 }; dbg("TURN 인증 못 받음 → 직접 연결만 시도"); return []; });
	}
	var STUN = ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"]; // 공인 주소 후보 (같은 와이파이에서 내부 주소 이름을 못 푸는 경우의 보조)
	var enc = new TextEncoder(), dec = new TextDecoder();
	var LAN = window.__shLan = { hosts: [], pendingGuest: null };
	var DBG = /[?&]landebug\b/.test(location.search), dbgEl = null, dbgLines = [];
	function dbg(t) {
		try {
			dbgLines.push(new Date().toTimeString().slice(0, 8) + " " + t); if (dbgLines.length > 14) dbgLines.shift();
			(window.__shLanLog = window.__shLanLog || []).push(t);
			if (!DBG) return;
			if (!dbgEl) { dbgEl = document.createElement("pre"); dbgEl.style.cssText = "position:fixed;left:6px;bottom:6px;z-index:2147483647;margin:0;padding:6px 8px;background:rgba(0,0,0,.78);color:#9f9;font:12px/1.35 monospace;max-width:94vw;pointer-events:none;white-space:pre-wrap"; (document.body || document.documentElement).appendChild(dbgEl); }
			dbgEl.textContent = dbgLines.join("\n");
		} catch (e) {}
	}
	LAN.dbg = dbg;
	// 브라우저는 마이크/카메라 권한이 없으면 같은 와이파이 안의 내 주소를 "이름.local" 로 가려서 보냄 → 상대가 그 이름을 못 풀면 연결이 안 됨.
	// 권한을 한 번 허용하면 실제 주소(192.168.x.x)가 전달돼 같은 와이파이 연결이 훨씬 잘 됨 (소리/영상은 녹음·저장하지 않고 바로 끔)
	// 마이크 허용이 안 돼 있으면 멀티플레이를 시작할 때마다 안내 창(닫기 버튼 있음)을 다시 띄움
	var micModal = null, micOpen = false;
	function micState() {
		try { if (navigator.permissions && navigator.permissions.query) return navigator.permissions.query({ name: "microphone" }).then(function (r) { return r.state; }).catch(function () { return "unknown"; }); } catch (e) {}
		return Promise.resolve("unknown");
	}
	function grabMic(onOk, onFail) {
		try {
			if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { onFail("unsupported"); return; }
			navigator.mediaDevices.getUserMedia({ audio: true }).then(function (st) { st.getTracks().forEach(function (t) { t.stop(); }); onOk(); }).catch(function (e) { onFail((e && e.name) || "error"); });
		} catch (e) { onFail("error"); }
	}
	function closeMicModal() { micOpen = false; if (micModal) micModal.style.display = "none"; }
	function showMicModal(state) {
		if (micOpen) return; micOpen = true;
		if (!micModal) {
			micModal = document.createElement("div"); micModal.id = "shin-mic";
			micModal.style.cssText = "position:fixed;inset:0;z-index:2147483580;display:flex;align-items:center;justify-content:center;background:rgba(8,10,16,.78);padding:3vmin;box-sizing:border-box;font-family:'Noto Sans KR','Malgun Gothic','Apple SD Gothic Neo','Segoe UI',system-ui,sans-serif";
			micModal.innerHTML = '<div style="width:min(520px,94vw);background:#fff;color:#16181d;border-radius:18px;padding:clamp(16px,3vmin,26px);box-shadow:0 20px 60px rgba(0,0,0,.5)">'
				+ '<div style="font-weight:800;font-size:clamp(18px,3.2vmin,24px);margin-bottom:8px">마이크 허용이 필요해요</div>'
				+ '<div class="why" style="font-size:clamp(14px,2.5vmin,17px);line-height:1.6;color:#3b4150">멀티플레이(LAN)를 하려면 마이크 사용을 <b>허용</b>해야 해요.<br>소리는 녹음하거나 저장하지 않고, 내 기기 주소를 상대에게 정확히 알려 주는 데만 써요.</div>'
				+ '<div class="msg" style="margin-top:10px;font-weight:700;color:#b3261e;font-size:clamp(13px,2.3vmin,16px);min-height:1.4em"></div>'
				+ '<div style="display:flex;gap:10px;margin-top:12px"><button type="button" class="ok" style="flex:1;font:inherit;font-weight:800;font-size:clamp(14px,2.6vmin,18px);padding:12px;border:0;border-radius:12px;background:#3a4bd6;color:#fff;cursor:pointer">마이크 허용하기</button>'
				+ '<button type="button" class="x" style="flex:1;font:inherit;font-weight:800;font-size:clamp(14px,2.6vmin,18px);padding:12px;border:0;border-radius:12px;background:#e9ecf5;color:#16181d;cursor:pointer">닫기</button></div></div>';
			document.documentElement.appendChild(micModal);
			["mousedown", "mouseup", "click", "pointerdown", "pointerup", "touchstart", "touchend", "wheel", "contextmenu"].forEach(function (t) { micModal.addEventListener(t, function (e) { e.stopPropagation(); }); });
			micModal.querySelector(".x").addEventListener("click", closeMicModal);
			micModal.querySelector(".ok").addEventListener("click", function () {
				var msg = micModal.querySelector(".msg"); msg.textContent = "";
				grabMic(function () { dbg("마이크 허용됨 → 내 실제 주소가 전달됨"); closeMicModal(); },
					function (why) {
						msg.textContent = why === "NotAllowedError" ? "허용되지 않았어요. 주소창 왼쪽의 자물쇠(사이트 설정)에서 마이크를 '허용'으로 바꾼 뒤 새로고침해 주세요." : why === "NotFoundError" ? "마이크를 찾지 못했어요. 마이크가 연결된 기기에서 시도해 주세요." : "마이크를 사용할 수 없어요 (" + why + ")";
						dbg("마이크 허용 안 됨(" + why + ")");
					});
			});
		}
		micModal.querySelector(".msg").textContent = state === "denied" ? "마이크가 '차단'되어 있어요. 주소창 왼쪽의 자물쇠(사이트 설정)에서 마이크를 '허용'으로 바꾼 뒤 새로고침해 주세요." : "";
		micModal.style.display = "flex";
	}
	LAN.ensureMic = function () {
		if (micOpen) return;
		micState().then(function (st) {
			if (st === "granted") { grabMic(function () { dbg("마이크 허용됨 → 내 실제 주소가 전달됨"); }, function () {}); return; }
			showMicModal(st);
		});
	};
	function describeCands(b64s) { // 상대가 보낸 후보 묶음을 "종류 주소" 목록으로
		try {
			var j = JSON.parse(dec.decode(unb64(b64s))), arr = Array.isArray(j) ? j : [j], out = [];
			arr.forEach(function (x) { var c = typeof x === "string" ? x : (x && x.candidate) || ""; var m = /candidate:\S+ \d+ (\w+) \d+ (\S+) (\d+) typ (\w+)/.exec(c); if (m) out.push(m[4] + " " + m[2] + ":" + m[3] + "/" + m[1]); });
			return out.join(", ") || "(후보 없음)";
		} catch (e) { return "(해석 실패)"; }
	}

	/* ── 바이트 유틸 ── */
	function cat(parts) { var n = 0, i; for (i = 0; i < parts.length; i++) n += parts[i].length; var o = new Uint8Array(n), p = 0; for (i = 0; i < parts.length; i++) { o.set(parts[i], p); p += parts[i].length; } return o; }
	function a8(s) { s = s || ""; var b = enc.encode(s); return cat([Uint8Array.of(b.length), b]); }
	function b16(b) { return cat([Uint8Array.of(b.length >> 8, b.length & 255), b]); }
	function rd(buf) {
		var p = 0;
		return {
			u8: function () { return buf[p++]; },
			a8: function () { var n = buf[p++]; var s = dec.decode(buf.subarray(p, p + n)); p += n; return s; },
			b16: function () { var n = (buf[p] << 8) | buf[p + 1]; p += 2; var b = buf.slice(p, p + n); p += n; return b; }
		};
	}
	function b64(u8) { var s = ""; for (var i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192)); return btoa(s); }
	function unb64(s) { var t = atob(s), o = new Uint8Array(t.length); for (var i = 0; i < t.length; i++) o[i] = t.charCodeAt(i); return o; }
	function toUrl(s) { return s.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
	function fromUrl(s) { s = s.replace(/-/g, "+").replace(/_/g, "/"); while (s.length % 4) s += "="; return s; }
	function rnd(n, chars) { var s = ""; for (var i = 0; i < n; i++) s += chars.charAt(Math.floor(Math.random() * chars.length)); return s; }
	function stream(u8, ctor, fmt) {
		var cs = new window[ctor](fmt), w = cs.writable.getWriter(); w.write(u8); w.close();
		return new Response(cs.readable).arrayBuffer().then(function (b) { return new Uint8Array(b); });
	}
	function pack(obj) {
		var raw = enc.encode(JSON.stringify(obj));
		if (!window.CompressionStream) return Promise.resolve("0" + toUrl(b64(raw)));
		return stream(raw, "CompressionStream", "deflate-raw").then(function (z) { return "1" + toUrl(b64(z)); });
	}
	function unpack(code) {
		code = String(code || "").replace(/\s+/g, "");
		var kind = code.charAt(0), body = unb64(fromUrl(code.slice(1)));
		var p = kind === "1" ? stream(body, "DecompressionStream", "deflate-raw") : Promise.resolve(body);
		return p.then(function (u8) { return JSON.parse(dec.decode(u8)); });
	}

	/* ── 공개 중개 서비스(PeerJS)로 쪽지 주고받기: 코드 = 내 주소, 상대 주소로 보냄 ── */
	function connect(id, onMsg, onOpen, onFail) {
		var ws = new RealWS(BROKER + "&id=" + encodeURIComponent(id) + "&token=" + rnd(10, "abcdefghijklmnopqrstuvwxyz0123456789")), opened = false, hb = 0;
		var conn = {
			ws: ws, queue: [],
			send: function (dst, text) {
				var m = JSON.stringify({ type: "CANDIDATE", dst: dst, payload: { candidate: { candidate: text, sdpMid: "0", sdpMLineIndex: 0 }, type: "data", connectionId: "dc_shin" } }); // 공개 서비스가 이 모양의 쪽지만 전달함
				if (opened) ws.send(m); else conn.queue.push(m);
			},
			close: function () { clearInterval(hb); try { ws.close(); } catch (e) {} }
		};
		ws.onopen = function () { dbg("중개 서비스 접속: " + id.slice(-12)); hb = setInterval(function () { try { ws.send('{"type":"HEARTBEAT"}'); } catch (e) {} }, 5000); };
		ws.onmessage = function (e) {
			var m; try { m = JSON.parse(e.data); } catch (x) { return; }
			if (m.type === "OPEN") { dbg("중개 서비스 열림 (" + id.slice(-12) + ")"); opened = true; if (onOpen) onOpen(); conn.queue.forEach(function (q) { ws.send(q); }); conn.queue = []; }
			else if (m.type === "CANDIDATE" && m.payload && m.payload.candidate && typeof m.payload.candidate.candidate === "string") onMsg(m.payload.candidate.candidate, m.src);
			else if (m.type === "EXPIRE" && conn.onExpire) conn.onExpire(m.src);
			else if (m.type === "ID-TAKEN" || m.type === "INVALID-KEY" || m.type === "ERROR") { dbg("중개 서비스 오류: " + m.type); if (onFail) onFail(m.type); }
			else if (m.type === "EXPIRE") dbg("상대 없음(EXPIRE): " + m.src);
		};
		ws.onerror = function () { dbg("중개 서비스 연결 실패"); if (!opened && onFail) onFail("error"); };
		ws.onclose = function () { clearInterval(hb); if (!opened && onFail) onFail("close"); };
		return conn;
	}

	/* ── 연결 과정 기록(?landebug): WebRTC 상태와 후보 종류(host=같은 망, srflx=공인 주소, relay=중계) ── */
	(function () {
		var RPC = window.RTCPeerConnection; if (!RPC) return;
		function RTC(cfg, c) {
			var pc = c === undefined ? new RPC(cfg) : new RPC(cfg, c);
			try {
				var n = (cfg && cfg.iceServers && cfg.iceServers.length) || 0, cnt = {};
				var urls = []; try { (cfg.iceServers || []).forEach(function (x) { [].concat(x.urls || x.url || []).forEach(function (u) { urls.push(String(u).replace(/^(\w+):/, "$1:").slice(0, 28)); }); }); } catch (e) {}
				dbg("WebRTC 시작 (ICE 서버 " + n + "개: " + urls.join(" ") + (cfg && cfg.iceTransportPolicy && cfg.iceTransportPolicy !== "all" ? " 정책=" + cfg.iceTransportPolicy : "") + ")");
				pc.addEventListener("icegatheringstatechange", function () { dbg("후보 수집 상태: " + pc.iceGatheringState); });
				pc.addEventListener("signalingstatechange", function () { dbg("신호 상태: " + pc.signalingState); });
				pc.addEventListener("icecandidateerror", function (e) { dbg("후보 수집 오류: " + (e.errorText || e.errorCode || "?") + " " + String(e.url || "").slice(0, 30)); });
				pc.addEventListener("iceconnectionstatechange", function () { dbg("연결 상태: " + pc.iceConnectionState); });
				pc.addEventListener("icecandidate", function (e) {
					if (e.candidate) { var t = (/ typ (\w+)/.exec(e.candidate.candidate) || [])[1] || "?"; cnt[t] = (cnt[t] || 0) + 1; dbg("후보 " + t + " " + String(e.candidate.candidate).split(" ")[4]); }
					else dbg("후보 수집 끝: " + JSON.stringify(cnt));
				});
			} catch (e) {}
			return pc;
		}
		RTC.prototype = RPC.prototype;
		try { RTC.generateCertificate = RPC.generateCertificate; } catch (e) {}
		window.RTCPeerConnection = RTC;
	})();

	/* ── 작은 안내 문구 ── */
	var toastEl = null, toastT = 0;
	function toast(msg, ms) {
		if (!document.body) { document.addEventListener("DOMContentLoaded", function () { toast(msg, ms); }); return; }
		if (!toastEl) {
			toastEl = document.createElement("div");
			toastEl.style.cssText = "position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:2147483300;padding:8px 16px;font:bold 14px 'Malgun Gothic',sans-serif;color:#fff;background:rgba(20,20,20,.88);border:2px solid #fff;pointer-events:none;display:none;max-width:90vw;text-align:center";
			document.body.appendChild(toastEl);
		}
		toastEl.textContent = msg; toastEl.style.display = "block";
		clearTimeout(toastT); if (ms) toastT = setTimeout(function () { toastEl.style.display = "none"; }, ms);
	}
	function untoast() { if (toastEl) toastEl.style.display = "none"; }

	/* ── 가짜 접속 중계 소켓 ── */
	function ICEPKT(extra) {
		var all = STUN.map(function (u) { return { typ: "S", url: u, user: "", pw: "" }; }).concat(extra || []);
		var p = [Uint8Array.of(0x01, all.length >> 8, all.length & 255)];
		all.forEach(function (e) { var b = enc.encode(e.url); p.push(Uint8Array.of(e.typ === "T" ? 0x54 : 0x53, b.length >> 8, b.length & 255), b, a8(e.user), a8(e.pw)); });
		return cat(p);
	}
	var NOICE = null;
	class FakeRelay extends EventTarget {
		constructor(url) {
			super();
			this.url = url; this.readyState = 0; this.binaryType = "arraybuffer"; this.protocol = ""; this.extensions = ""; this.bufferedAmount = 0;
			this.onopen = this.onmessage = this.onclose = this.onerror = null;
			this.role = ""; this.code = ""; this.cid = ""; this.es = null; this.pend = null; this.clients = {};
			var self = this;
			setTimeout(function () { self.readyState = 1; self._emit("open", new Event("open")); }, 0);
		}
	}
	["CONNECTING", "OPEN", "CLOSING", "CLOSED"].forEach(function (k, i) { FakeRelay[k] = i; FakeRelay.prototype[k] = i; });
	FakeRelay.prototype._emit = function (type, ev) {
		var h = this["on" + type]; if (h) { try { h.call(this, ev); } catch (e) { console.error(e); } }
		this.dispatchEvent(ev);
	};
	FakeRelay.prototype._send = function (u8) {
		var self = this;
		if (self.readyState !== 1) return;
		var ab = u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);
		if (window.__shLanDebug) console.log("LANPK " + this.role + " id=" + u8[0] + " t=" + Math.round(performance.now()));
		setTimeout(function () { if (self.readyState === 1) self._emit("message", new MessageEvent("message", { data: ab })); }, 5);
	};
	FakeRelay.prototype.close = function (code, reason) {
		if (this.readyState >= 2) return;
		this.readyState = 3; var self = this;
		if (this.es) { try { this.es.close(); } catch (e) {} this.es = null; }
		if (this.role === "guest") untoast(); // 연결을 취소/종료하면 위쪽 "연결하는 중..." 문구도 없앰
		var hi = LAN.hosts.indexOf(this); if (hi >= 0) LAN.hosts.splice(hi, 1);
		if (LAN.pendingGuest === this) { LAN.pendingGuest = null; if (window.__shLanQR) window.__shLanQR.hide(); }
		setTimeout(function () { self._emit("close", new CloseEvent("close", { code: code || 1000, reason: reason || "", wasClean: true })); }, 0);
	};
	FakeRelay.prototype.send = function (data) {
		var u8;
		if (data instanceof ArrayBuffer) u8 = new Uint8Array(data);
		else if (ArrayBuffer.isView(data)) u8 = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
		else return;
		try { this._handle(u8); } catch (e) { console.error("LAN error", e); }
	};
	FakeRelay.prototype._fail = function (msg) {
		toast(msg, 6000);
		this._send(cat([Uint8Array.of(0xFE), a8(this.cid), Uint8Array.of(4), Uint8Array.of(0, 0)]));
		var self = this; setTimeout(function () { self.close(); }, 50);
	};
	FakeRelay.prototype._handle = function (u8) {
		var r = rd(u8), id = r.u8(), self = this;
		if (!this.role) {
			if (id !== 0x00) { this._send(Uint8Array.of(0xFF, 3, 0, 0)); this.close(); return; }
			var type = r.u8(), ver = r.u8(), code = r.a8();
			if (type === 3) { this._send(cat([Uint8Array.of(0x69, 1), a8("LAN Code"), a8("LAN Code")])); setTimeout(function () { self.close(); }, 10); return; }
			if (type === 4) { this._send(Uint8Array.of(0x07, 0)); setTimeout(function () { self.close(); }, 10); return; }
			if (type === 1) { // 호스트: 8자리 코드를 만들고 쪽지함에서 손님을 기다림
				this.role = "host"; this.code = rnd(8, "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"); LAN.hosts.push(this); LAN.ensureMic(); dbg("호스트 코드 " + this.code);
				this._send(cat([Uint8Array.of(0x00, 1, ver), a8(this.code)])); getTurn().then(function (l) { self._send(ICEPKT(l)); });
				this.es = connect(PREFIX + this.code.toLowerCase(), function (m, src) { self._onBroker(m, src); }, null, function (why) { toast(why === "ID-TAKEN" ? "코드가 겹쳤어요. 다시 열어 주세요." : "연결 서비스에 접속하지 못했어요. 인터넷 연결을 확인해 주세요.", 6000); });
				return;
			}
			if (type === 2) { // 손님: 코드를 입력함
				this.role = "guest"; LAN.ensureMic(); this.code = code.toLowerCase(); this.cid = rnd(16, "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"); dbg("손님: 코드 " + this.code + " 로 접속 시도");
				this._send(cat([Uint8Array.of(0x00, 2, ver), a8(this.cid)])); getTurn().then(function (l) { self._send(ICEPKT(l)); });
				this.pend = { d: null, i: [], t: 0, done: false };
				this.ready = false; this.queue = null; this.pkLog = [];
				toast("연결하는 중...", 40000);
				this.es = connect(PREFIX + this.code + "-" + this.cid.toLowerCase(), function (m) { self._onBrokerGuest(m); },
					function () { self.ready = true; dbg("손님: 호스트에게 접속 신호 보냄"); self._toHost({ k: "join" }); },
					function () { self._manualGuest(); });
				this.timeout = setTimeout(function () { if (self.readyState === 1 && !self.gotReply) dbg("손님: 25초 동안 호스트 응답 없음"), self._fail("호스트를 찾지 못했어요. 코드를 다시 확인해 주세요."); }, 25000);
				return;
			}
			return;
		}
		if (this.role === "guest") {
							if (id === 0x04 || id === 0x03) {
					r.a8(); var body = r.b16();
					this.pkLog.push({ i: id, b: body });
					if (id === 0x03 && !this.manual) { this.sentIce = true; if (this.iceQ && this.iceQ.length) { dbg("손님: 보관하던 호스트 후보 전달"); this._flushIce(); } }
					if (this.manual) { if (id === 0x04) this.pend.d = body; else this.pend.i.push(body); this._collect(this.pend); }
					else this._toHost({ k: "pk", i: id, b: b64(body) });
				}
				else if (id === 0x05 || id === 0x06) {
					if (!this.manual) this._toHost({ k: id === 0x05 ? "ok" : "fail" });
				this._send(cat([Uint8Array.of(0xFE), a8(this.cid), Uint8Array.of(id === 0x05 ? 0 : 1), Uint8Array.of(0, 0)]));
				if (id === 0x05) untoast();
				clearTimeout(this.timeout);
				setTimeout(function () { self.close(); }, 50);
			}
		} else if (this.role === "host") {
			if (id === 0x04) { var p = r.a8(), c = this.clients[p]; if (c) { var bd = r.b16(); if (c.manual) { c.d = bd; this._collect(c); } else this._hostPk(c, 0x04, bd); } }
			else if (id === 0x03) { var p2 = r.a8(), c2 = this.clients[p2]; if (c2) { var bi = r.b16(); if (c2.manual) { c2.i.push(bi); this._collect(c2); } else this._hostPk(c2, 0x03, bi); } }
		}
	};
	// 엔진이 만든 설명 + 후보를 모아 한 번에 전달
	FakeRelay.prototype._collect = function (c) {
		var self = this; clearTimeout(c.t);
		c.t = setTimeout(function () { self._finish(c); }, c.d && c.i.length ? 900 : 5000);
	};
	FakeRelay.prototype._finish = function (c) {
		var self = this; if (!c || !c.d || c.done) return; c.done = true;
		var obj = { d: b64(c.d), i: c.i.map(b64) };
		if (this.role === "guest") {
			obj.g = this.cid.toLowerCase();
			pack(obj).then(function (code) {
					self.offerCode = code;
					if (self.manual) self._showQR(); else if (self.ready) self._post(code); else self.queue = code;
				});
		} else {
			pack(obj).then(function (code) {
				if (c.manual) { if (window.__shLanQR) window.__shLanQR.showReply(code); } else { try { self.es.send(PREFIX + self.code.toLowerCase() + "-" + c.gid, code); } catch (e) { toast("답장을 보내지 못했어요.", 5000); } }
				// 중계 서버는 손님이 연결에 성공하면 호스트에게 '성공'을 알려 줌 → 잠시 뒤 같은 신호를 보냄
				setTimeout(function () { if (self.readyState === 1) self._send(cat([Uint8Array.of(0x05), a8(c.cid)])); }, 8000);
			});
		}
	};
	FakeRelay.prototype._post = function (code) {
		var self = this;
		try { this.es.send(PREFIX + this.code, code); } catch (e) { self._fail("연결 서비스에 접속하지 못했어요. 인터넷 연결을 확인해 주세요."); }
	};
		// ── 연결 정보를 조각(패킷)마다 바로바로 주고받기 (중계 서버가 하던 일 그대로) ──
	FakeRelay.prototype._toHost = function (o) {
		o.g = this.cid.toLowerCase();
		try { this.es.send(PREFIX + this.code, JSON.stringify(o)); } catch (e) {}
	};
	FakeRelay.prototype._toGuest = function (c, o) {
		try { this.es.send(PREFIX + this.code.toLowerCase() + "-" + c.gid, JSON.stringify(o)); } catch (e) {}
	};
	// 호스트 게임은 '답장(설명)'을 먼저 보내고 연결 후보는 나중에 하나씩 보냄. 손님 게임은 후보를 따로 받으면 오류를 내므로,
	// 후보를 모아서 답장(설명) 안에 넣은 뒤 한 번에 전달함
	FakeRelay.prototype._hostPk = function (c, id, body) {
		dbg("호스트 게임 패킷 " + id + " (" + body.length + "바이트) → 손님에게 전달");
		this._toGuest(c, { k: "pk", i: id, b: b64(body) });
	};
	FakeRelay.prototype._sendAnswer = function (c) {
		if (c.hDone || !c.hAns) return; c.hDone = true;
		var out = c.hAns;
		try {
			var d = JSON.parse(dec.decode(c.hAns)), sdp = d.sdp || "";
			if (!/a=candidate:/.test(sdp) && c.hIce.length) {
				var cl = c.hIce.map(function (x) { x = x.replace(/^a=/, ""); return "a=" + x; });
				sdp = sdp.replace(/\r?\n$/, "") + "\r\n" + cl.join("\r\n") + "\r\na=end-of-candidates\r\n";
				d.sdp = sdp; out = enc.encode(JSON.stringify(d));
			}
			dbg("호스트: 답장 전달 (후보 " + c.hIce.length + "개 포함)");
		} catch (e) { dbg("호스트: 답장 전달 (후보 합치기 실패)"); }
		this._toGuest(c, { k: "pk", i: 0x04, b: b64(out) });
	};
	FakeRelay.prototype._onBrokerGuest = function (m) {
		var o; try { o = JSON.parse(m); } catch (e) { return; }
		if (!o || o.k !== "pk") return;
		dbg("손님: 호스트 패킷 " + o.i + " 받음" + (o.i === 3 ? " — 호스트 후보: " + describeCands(o.b) : ""));
		this.gotReply = true; clearTimeout(this.timeout);
		var self = this, pk = cat([Uint8Array.of(o.i), a8(""), b16(unb64(o.b))]);
		// 손님 게임은 자기 연결 후보(03)를 먼저 보낸 뒤에만 호스트의 후보(03)를 받을 수 있음 → 그때까지 보관
		if (o.i === 0x03 && !this.sentIce) {
			(this.iceQ = this.iceQ || []).push(pk);
			if (!this.iceTimer) this.iceTimer = setTimeout(function () { self.sentIce = true; self._flushIce(); }, 20000);
			return;
		}
		this._send(pk);
	};
	FakeRelay.prototype._flushIce = function () {
		clearTimeout(this.iceTimer); this.iceTimer = 0;
		var self = this, q = (this.iceQ || []).slice(); this.iceQ = [];
		q.forEach(function (pk, k) { setTimeout(function () { self._send(pk); }, 20 * k); });
	};
	FakeRelay.prototype._onBroker = function (m, src) {
		var o; try { o = JSON.parse(m); } catch (e) { return; }
		if (!o || !o.g) return;
		this.byG = this.byG || {};
		var cid = this.byG[o.g];
		if (!cid && (o.k === "join" || o.k === "pk")) { // 접속 신호(join)보다 패킷이 먼저 와도 놓치지 않음
			cid = rnd(16, "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789");
			dbg("호스트: 손님 접속 신호 받음" + (o.k === "pk" ? " (패킷이 먼저 도착)" : ""));
			this.byG[o.g] = cid; this.clients[cid] = { cid: cid, gid: o.g, d: null, i: [], t: 0, done: false, manual: false };
			this._send(cat([Uint8Array.of(0x02), a8(cid)]));
		}
		if (!cid) return;
		if (o.k === "pk") { dbg("호스트: 손님 패킷 " + o.i + " 게임에 전달" + (o.i === 3 ? " — 손님 후보: " + describeCands(o.b) : "")); this._send(cat([Uint8Array.of(o.i), a8(cid), b16(unb64(o.b))])); }
		else if (o.k === "ok") { dbg("호스트: 손님 연결 성공"); this._send(cat([Uint8Array.of(0x05), a8(cid)])); }
		else if (o.k === "fail") this._send(cat([Uint8Array.of(0x06), a8(cid)]));
	};
	// 인터넷 연결 서비스를 쓸 수 없을 때: 손님이 QR 로 연결 정보를 보여 줌 (호스트가 스캔 → 호스트의 답장 QR 을 손님이 스캔)
	FakeRelay.prototype._manualGuest = function () {
		if (this.manual || this.gotReply) return;
				this.manual = true; LAN.pendingGuest = this;
		clearTimeout(this.timeout);
		var self = this;
		(this.pkLog || []).forEach(function (x) { if (x.i === 0x04) self.pend.d = x.b; else self.pend.i.push(x.b); });
		if (this.pend.d) this._collect(this.pend);
		this.timeout = setTimeout(function () { if (self.readyState === 1 && !self.gotReply) self._fail("QR 연결 시간이 지났어요. 다시 시도해 주세요."); }, 300000);
		toast("인터넷 연결 서비스를 쓸 수 없어요. QR 로 연결해요", 6000);
		if (this.offerCode) this._showQR();
	};
	FakeRelay.prototype._showQR = function () { if (window.__shLanQR) window.__shLanQR.showGuest(this.offerCode); };
	// 호스트: 손님이 보낸 쪽지를 받아 엔진에 전달 (중계 서버가 하던 일)
	FakeRelay.prototype._onGuest = function (m, src) {
		var self = this;
		unpack(m).then(function (obj) {
			if (!obj || !obj.g || !obj.d) return;
			var cid = rnd(16, "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789");
			self.clients[cid] = { cid: cid, gid: obj.g, d: null, i: [], t: 0, done: false, manual: src === "qr" };
			self._send(cat([Uint8Array.of(0x02), a8(cid)]));
			setTimeout(function () { self._deliver(obj, cid); }, 40);
		}).catch(function () {});
	};
	// 손님: 호스트의 답장을 받아 엔진에 전달
	FakeRelay.prototype._onReply = function (m) {
		var self = this; if (this.gotReply) return;
		unpack(m).then(function (obj) {
			if (!obj || !obj.d) return;
			self.gotReply = true; clearTimeout(self.timeout);
			self._deliver(obj, "");
		}).catch(function () {});
	};
	FakeRelay.prototype._deliver = function (obj, peer) {
		var self = this, seq = [];
		seq.push(cat([Uint8Array.of(0x04), a8(peer), b16(unb64(obj.d))]));
		(peer === "" ? [] : (obj.i || [])).forEach(function (x) { seq.push(cat([Uint8Array.of(0x03), a8(peer), b16(unb64(x))])); });
		seq.forEach(function (p, k) { setTimeout(function () { self._send(p); }, 30 * (k + 1)); });
	};

	/* ── WebSocket 바꿔 치기: 중계 서버 주소만 가짜로, 나머지(일반 서버 접속)는 그대로 ── */
	function WS(url, protocols) {
		if (RELAY_RE.test(String(url))) {
			var real = window.__SHIN_RELAY || REAL_RELAY;
			return real ? new RealWS(real) : new FakeRelay(String(url));
		}
		return protocols === undefined ? new RealWS(url) : new RealWS(url, protocols);
	}
	WS.prototype = RealWS.prototype;
	WS.CONNECTING = 0; WS.OPEN = 1; WS.CLOSING = 2; WS.CLOSED = 3;
	window.WebSocket = WS;
	LAN.fake = FakeRelay; LAN.pack = pack; LAN.unpack = unpack; LAN.toast = toast;
	// QR 로 받은 글자 처리: 손님의 연결 정보면 호스트가 받고, 호스트의 답장이면 손님이 받음
	LAN.handleScan = function (text) {
		return unpack(text).then(function (obj) {
			if (!obj || !obj.d) throw new Error("bad");
			if (obj.g) { // 손님의 연결 정보
				var h = LAN.hosts[LAN.hosts.length - 1];
				if (!h) { toast("먼저 월드에서 'LAN으로 열기'를 해 주세요", 5000); return "nohost"; }
				h._onGuest(text, "qr"); toast("손님을 확인했어요. 답장 QR 을 만드는 중...", 3000); return "host";
			}
			var g = LAN.pendingGuest;
			if (!g) { toast("연결 중인 접속이 없어요", 4000); return "noguest"; }
			g._onReply(text); return "guest";
		});
	};
})();

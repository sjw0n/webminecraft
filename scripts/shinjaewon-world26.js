/* shinjaewon 월드 설정 보정 (26.2)
   - 모든 월드의 level.dat 에서 "치트 허용(allowCommands)"을 켭니다. (월드가 열리기 전에 파일을 고쳐서, 퀴즈 보상 /give 가 치트 설정과 상관없이 지급되게 함)
   - 새로 만드는 월드도 서버가 파일을 읽기 전에 고치도록 계속 감시합니다.
   - 크리에이티브 차단은 shinjaewon-quiz26.js 에서 처리합니다. */
(function () {
	"use strict";
	try { if (localStorage.getItem("shin_noworld")) return; } catch (e) {}
	var DB = "_net_lax1dude_eaglercraft_v1_8_internal_PlatformFilesystem_1_8_8_worlds";
	var db = null, busy = false, patched = {}, lastScan = 0;
	function open(cb) {
		if (db) { cb(db); return; }
		var q; try { q = indexedDB.open(DB, 1); } catch (e) { return; }
		q.onupgradeneeded = function () { var d = q.result; if (!d.objectStoreNames.contains("filesystem")) d.createObjectStore("filesystem", { keyPath: ["path"] }); };
		q.onsuccess = function () { db = q.result; db.onclose = function () { db = null; }; db.onversionchange = function () { try { db.close(); } catch (e) {} db = null; }; cb(db); };
	}
	function get(path) { return new Promise(function (res) { try { var g = db.transaction("filesystem").objectStore("filesystem").get([path]); g.onsuccess = function () { res(g.result || null); }; g.onerror = function () { res(null); }; } catch (e) { res(null); } }); }
	function put(path, buf) { return new Promise(function (res) { try { var t = db.transaction("filesystem", "readwrite"); t.objectStore("filesystem").put({ path: path, data: buf }); t.oncomplete = function () { res(true); }; t.onerror = t.onabort = function () { res(false); }; } catch (e) { res(false); } }); }
	function gunz(u) { return new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer().then(function (b) { return new Uint8Array(b); }); }
	function gz(u) { return new Response(new Blob([u]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer(); }
	var KEY = [0x61, 0x6c, 0x6c, 0x6f, 0x77, 0x43, 0x6f, 0x6d, 0x6d, 0x61, 0x6e, 0x64, 0x73]; // "allowCommands"
	function findKey(u) {
		outer: for (var i = 3; i + KEY.length < u.length; i++) {
			if (u[i - 3] !== 1 || u[i - 2] !== 0 || u[i - 1] !== KEY.length) continue; // 바이트 태그(1) + 이름 길이(13)
			for (var j = 0; j < KEY.length; j++) if (u[i + j] !== KEY[j]) continue outer;
			return i + KEY.length; // 값 바이트 위치
		}
		return -1;
	}
	async function fixWorld(name) {
		var path = "worlds/" + name + "/level.dat";
		var rec = await get(path);
		if (!rec || !rec.data) return;
		var raw = new Uint8Array(rec.data), isGz = raw[0] === 31 && raw[1] === 139;
		var u; try { u = isGz ? await gunz(raw) : raw; } catch (e) { return; }
		var pos = findKey(u);
		if (pos < 0 || u[pos] === 1) { patched[name] = true; return; }
		u[pos] = 1;
		var out = isGz ? await gz(u) : u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
		await put(path, out);
		patched[name] = true;
	}
	async function scan() {
		if (busy) return; busy = true;
		try {
			await new Promise(function (r) { open(r); });
			if (!db) return;
			var list = await get("worlds_list.txt"), names = [];
			if (list && list.data) names = new TextDecoder().decode(list.data).split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean);
			// 목록 형식을 모를 때를 대비해 level.dat 키를 직접 찾기
			if (!names.length || names.some(function (n) { return n.indexOf("\u0000") >= 0; })) names = [];
			if (!names.length) {
				names = await new Promise(function (res) {
					var out = [];
					try {
						var c = db.transaction("filesystem").objectStore("filesystem").openKeyCursor(IDBKeyRange.bound(["worlds/"], ["worlds0"]));
						c.onsuccess = function () { var cur = c.result; if (!cur) { res(out); return; } var k = String(cur.key[0] !== undefined ? cur.key[0] : cur.key); var m = /^worlds\/([^\/]+)\/level\.dat$/.exec(k); if (m) out.push(m[1]); cur.continue(); };
						c.onerror = function () { res(out); };
					} catch (e) { res(out); }
				});
			}
			for (var i = 0; i < names.length; i++) await fixWorld(names[i]);
		} catch (e) {} finally { busy = false; }
	}
	setInterval(scan, 250);
	window.__shWorld = { scan: scan, patched: function () { return patched; } };
})();

/* shinjaewon: "Shin English Quiz" 모드 자동 설치 + 유지
   게임의 Mods 메뉴가 쓰는 저장 위치(IndexedDB 파일시스템: zeus/mods/<id>.zip, zeus/mods.json)에
   게임이 시작될 때 최신 모드 zip 을 써 넣고 활성화합니다. 이후에도 주기적으로 확인해서
   파일이 지워지거나 비활성으로 바뀌면 되돌립니다. (학생이 따로 가져오기 할 필요 없음) */
(function () {
	"use strict";
	var DB = "_net_lax1dude_eaglercraft_v1_8_internal_PlatformFilesystem_1_8_8_worlds";
	var ID = "shin_quiz";
	function open(cb) {
		var q;
		try { q = indexedDB.open(DB, 1); } catch (e) { return; }
		q.onupgradeneeded = function () { var d = q.result; if (!d.objectStoreNames.contains("filesystem")) d.createObjectStore("filesystem", { keyPath: ["path"] }); };
		q.onsuccess = function () { cb(q.result); };
	}
	function get(db, path) { return new Promise(function (res) { try { var g = db.transaction("filesystem").objectStore("filesystem").get([path]); g.onsuccess = function () { res(g.result || null); }; g.onerror = function () { res(null); }; } catch (e) { res(null); } }); }
	function put(db, path, buf) { return new Promise(function (res) { try { var t = db.transaction("filesystem", "readwrite"); t.objectStore("filesystem").put({ path: path, data: buf }); t.oncomplete = function () { res(true); }; t.onerror = t.onabort = function () { res(false); }; } catch (e) { res(false); } }); }
	function b64ToBuf(b64) { var bin = atob(b64), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; }
	function same(a, b) {
		if (!a || !b || a.byteLength !== b.byteLength) return false;
		var x = new Uint8Array(a), y = new Uint8Array(b);
		for (var i = 0; i < x.length; i++) if (x[i] !== y[i]) return false;
		return true;
	}

	async function ensure(db) {
		if (!window.__shModZip) return;
		for (var d of ["zeus/.eaglerfsdir", "zeus/mods/.eaglerfsdir", "zeus/data/.eaglerfsdir"]) {
			if (!(await get(db, d))) await put(db, d, new ArrayBuffer(0));
		}
		var want = b64ToBuf(window.__shModZip);
		var zp = "zeus/mods/" + ID + ".zip", zr = await get(db, zp);
		if (!zr || !same(zr.data, want)) await put(db, zp, want);
		var rec = await get(db, "zeus/mods.json"), cfg = { format: 1, mods: [] }, changed = !rec;
		if (rec && rec.data) { try { cfg = JSON.parse(new TextDecoder().decode(rec.data)); } catch (e) { changed = true; } }
		if (!cfg || !Array.isArray(cfg.mods)) { cfg = { format: 1, mods: [] }; changed = true; }
		var found = false;
		cfg.mods.forEach(function (m) { if (m && m.id === ID) { found = true; if (m.enabled !== true) { m.enabled = true; changed = true; } } });
		if (!found) { cfg.mods.push({ enabled: true, id: ID }); changed = true; }
		if (changed) {
			var out = new TextEncoder().encode(JSON.stringify(cfg, null, 2));
			await put(db, "zeus/mods.json", out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength));
		}
		window.__shModInstalled = true;
	}
	open(function (db) {
		ensure(db).then(function () {
			setInterval(function () { ensure(db).catch(function () {}); }, 20000);
		});
	});
})();

#!/usr/bin/env python3
"""가벼운 EaglerSP 릴레이 서버 (파일 하나, 표준 입력 없이 백그라운드 실행용).
  - 하는 일: 호스트(월드 열기)와 손님(코드 입력)이 서로를 찾도록 접속 정보(SDP/ICE) 몇 개를 한 번 전달.
    그 뒤 게임 데이터(월드/채팅)는 기기끼리 직접 오가며 이 서버를 거치지 않는다.
  - 실행:  pip install websockets   →   python3 relay_lean.py [--host 127.0.0.1] [--port 6699] [--code-length 7]
  - 같은 공인 IP(같은 학교/와이파이)에서 연 월드는 멀티플레이 목록에도 자동으로 뜬다(패킷 07).
  - 통신 규칙은 EaglerSPRelay 와 같다 (relay_dl/__main__.py)."""
import argparse
import datetime
import asyncio
import json
import logging
import os
import random
import time
import urllib.request

import websockets

log = logging.getLogger("relay")
PROTOCOL = 1
STUN = ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"]
CODE_CHARS = "abcdefghijklmnopqrstuvwxyz0123456789"
MAX_CONN_PER_IP = 64
MAX_WORLDS_PER_IP = 8


def a8(s):
    b = (s or "").encode("utf-8")[:255]
    return bytes([len(b)]) + b


def b16(b):
    return len(b).to_bytes(2, "big") + b


class Rd:
    def __init__(self, data):
        self.d, self.p = data, 0

    def u8(self):
        v = self.d[self.p]; self.p += 1; return v

    def a8(self):
        n = self.u8(); s = self.d[self.p:self.p + n].decode("utf-8", "ignore"); self.p += n; return s

    def b16(self):
        n = int.from_bytes(self.d[self.p:self.p + 2], "big"); self.p += 2
        v = self.d[self.p:self.p + n]; self.p += n; return v


# 서로 다른 네트워크/막힌 와이파이에서도 붙으려면 TURN(중계) 서버가 필요함.
# Cloudflare TURN 키를 환경변수로 주면 접속할 때마다 임시 계정을 받아 손님/호스트에게 내려 줌 (없으면 STUN 만 사용).
#   export CF_TURN_KEY_ID=...   export CF_TURN_TOKEN=...
TURN_KEY_ID = os.environ.get("CF_TURN_KEY_ID", "")
TURN_TOKEN = os.environ.get("CF_TURN_TOKEN", "")
_turn = {"exp": 0, "list": []}


def _fetch_turn():
    req = urllib.request.Request(
        "https://rtc.live.cloudflare.com/v1/turn/keys/%s/credentials/generate" % TURN_KEY_ID,
        data=json.dumps({"ttl": 86400}).encode(),
        headers={"Authorization": "Bearer " + TURN_TOKEN, "Content-Type": "application/json"}, method="POST")
    with urllib.request.urlopen(req, timeout=8) as r:
        d = json.load(r)["iceServers"]
    if isinstance(d, list):
        d = d[0]
    urls = [u for u in d["urls"] if u.startswith("turn")]
    keep = [u for u in urls if u.startswith("turn:") and "transport=udp" in u] + [u for u in urls if u.startswith("turns:") and ":443" in u]
    return [("T", u, d["username"], d["credential"]) for u in (keep or urls)[:3]]


async def ice_servers():
    out = [("S", u, "", "") for u in STUN]
    if TURN_KEY_ID and TURN_TOKEN:
        if time.time() > _turn["exp"]:
            try:
                _turn["list"] = await asyncio.get_running_loop().run_in_executor(None, _fetch_turn)
                _turn["exp"] = time.time() + 3600
                log.info("TURN credentials refreshed (%d urls)", len(_turn["list"]))
            except Exception as e:
                log.warning("TURN fetch failed: %s", e)
                _turn["exp"] = time.time() + 60
        out += _turn["list"]
    return out


async def ice_packet():
    lst = await ice_servers()
    out = bytearray([0x01]) + len(lst).to_bytes(2, "big")
    for typ, url, user, pw in lst:
        out += typ.encode() + len(url).to_bytes(2, "big") + url.encode() + a8(user) + a8(pw)
    return bytes(out)


# 학교 시간표 잠금(한국 시간, 평일): 쉬는 시간/점심시간에는 월드 열기·접속 불가
BREAKS = [(585, 595), (640, 650), (695, 705), (750, 810), (855, 865)]


def school_blocked():
    now = datetime.datetime.utcnow() + datetime.timedelta(hours=9)
    if now.weekday() >= 5:
        return False
    m = now.hour * 60 + now.minute
    return any(a <= m < b for a, b in BREAKS)


class Peer:
    def __init__(self, ws, ip):
        self.ws, self.ip = ws, ip
        self.role = None          # "host" / "guest"
        self.code = None          # 호스트: 방 코드 / 손님: 접속한 방 코드
        self.name = ""
        self.hidden = False
        self.cid = None           # 손님 id
        self.state = 0            # 손님 진행 단계
        self.clients = {}         # 호스트: {cid: Peer}
        self.born = time.time()

    async def send(self, data):
        try:
            await self.ws.send(data)
        except Exception:
            pass


class Relay:
    def __init__(self, code_length):
        self.code_length = code_length
        self.hosts = {}           # code -> Peer
        self.conns_by_ip = {}
        self.worlds_by_ip = {}

    def new_code(self):
        while True:
            c = "".join(random.choice(CODE_CHARS) for _ in range(self.code_length))
            if c not in self.hosts:
                return c

    @staticmethod
    def real_ip(ws):
        try:
            h = ws.request.headers if hasattr(ws, "request") else ws.request_headers
            for k in ("CF-Connecting-IP", "X-Real-IP", "X-Forwarded-For"):
                v = h.get(k)
                if v:
                    return v.split(",")[0].strip()
        except Exception:
            pass
        return ws.remote_address[0] if ws.remote_address else "?"

    async def handler(self, ws, path=None):
        ip = self.real_ip(ws)
        if self.conns_by_ip.get(ip, 0) >= MAX_CONN_PER_IP:
            await ws.close(); return
        self.conns_by_ip[ip] = self.conns_by_ip.get(ip, 0) + 1
        peer = Peer(ws, ip)
        try:
            first = True
            async for msg in ws:
                if not isinstance(msg, (bytes, bytearray)):
                    continue
                if first:
                    first = False
                    if not await self.handshake(peer, bytes(msg)):
                        break
                else:
                    await self.relay(peer, bytes(msg))
        except Exception:
            pass
        finally:
            self.conns_by_ip[ip] = max(0, self.conns_by_ip.get(ip, 1) - 1)
            await self.cleanup(peer)

    async def handshake(self, peer, msg):
        r = Rd(msg)
        if r.u8() != 0x00:
            await peer.send(bytes([0xFF, 3]) + b16(b"Unexpected Init Packet")); return False
        ctype, ver, code = r.u8(), r.u8(), r.a8()
        if ver != PROTOCOL:
            await peer.send(bytes([0xFF, 1]) + b16(b"Outdated Client!" if ver < PROTOCOL else b"Outdated Server!")); return False
        if ctype in (1, 2) and school_blocked():
            await peer.send(bytes([0xFF, 5]) + b16(b"Closed during break time")); return False
        if ctype == 1:  # 호스트
            if self.worlds_by_ip.get(peer.ip, 0) >= MAX_WORLDS_PER_IP:
                return False
            name = code
            if name.endswith(";1"): peer.hidden, name = True, name[:-2]
            elif name.endswith(";0"): name = name[:-2]
            peer.role, peer.name, peer.code = "host", name, self.new_code()
            self.hosts[peer.code] = peer
            self.worlds_by_ip[peer.ip] = self.worlds_by_ip.get(peer.ip, 0) + 1
            await peer.send(bytes([0x00, 1, PROTOCOL]) + a8(peer.code))
            await peer.send(await ice_packet())
            log.info("host %s opened world code=%s", peer.ip, peer.code)
            return True
        if ctype == 2:  # 손님
            host = self.hosts.get(code.lower())
            if not host:
                await peer.send(bytes([0xFF, 5]) + b16(b"Invalid code")); return False
            peer.role, peer.code = "guest", code.lower()
            peer.cid = "".join(random.choice("ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789") for _ in range(16))
            host.clients[peer.cid] = peer
            await peer.send(bytes([0x00, 2, PROTOCOL]) + a8(peer.cid))
            await host.send(bytes([0x02]) + a8(peer.cid))
            await peer.send(await ice_packet())
            log.info("guest %s -> %s", peer.ip, peer.code)
            asyncio.create_task(self.guest_timeout(peer))
            return True
        if ctype == 3:  # 핑
            await peer.send(bytes([0x69, PROTOCOL]) + a8("Relay") + a8("Relay")); return False
        if ctype == 4:  # 같은 공인 IP 의 월드 목록
            worlds = [h for h in self.hosts.values() if h.ip == peer.ip and not h.hidden][:255]
            out = bytearray([0x07, len(worlds)])
            for h in worlds:
                out += a8(h.name) + a8(h.code)
            await peer.send(bytes(out)); return False
        return False

    async def enforcer(self):
        # 쉬는 시간이 되면 열려 있는 월드를 모두 닫음 (손님 연결도 함께 끊김)
        while True:
            await asyncio.sleep(10)
            if school_blocked():
                for h in list(self.hosts.values()):
                    try:
                        await h.ws.close()
                    except Exception:
                        pass

    async def guest_timeout(self, guest):
        await asyncio.sleep(25)
        if guest.state != 5:
            await self.disconnect_guest(guest, 2, "Took too long to connect")

    async def disconnect_guest(self, guest, code, reason):
        host = self.hosts.get(guest.code)
        if host and guest.cid in host.clients:
            if code != 0:
                await host.send(bytes([0xFE]) + a8(guest.cid) + bytes([code]) + b16(reason.encode()))
            host.clients.pop(guest.cid, None)
        await guest.send(bytes([0xFE]) + a8(guest.cid) + bytes([code]) + b16(reason.encode()))
        try:
            await guest.ws.close()
        except Exception:
            pass

    async def relay(self, peer, msg):
        r = Rd(msg)
        pid = r.u8()
        if peer.role == "guest":
            host = self.hosts.get(peer.code)
            if not host:
                return
            if pid == 0x04 and peer.state == 0:           # 손님 → 호스트: 설명
                peer.state = 3
                r.a8(); await host.send(bytes([0x04]) + a8(peer.cid) + b16(r.b16()))
            elif pid == 0x03 and peer.state == 4:         # 손님 → 호스트: 후보
                peer.state = 1
                r.a8(); await host.send(bytes([0x03]) + a8(peer.cid) + b16(r.b16()))
            elif pid in (0x05, 0x06) and peer.state in (1, 2):
                peer.state = 5
                await host.send(bytes([pid]) + a8(peer.cid))
                if pid == 0x05:
                    host.clients.pop(peer.cid, None)
                    try:
                        await peer.ws.close(1000)   # 성공: 손님에게 연결 끊김 신호(FE)를 보내지 않고 조용히 닫음
                    except Exception:
                        pass
                else:
                    await self.disconnect_guest(peer, 1, "Failed connection")
        elif peer.role == "host":
            cid = r.a8()
            guest = peer.clients.get(cid)
            if not guest:
                return
            if pid == 0x04 and guest.state == 3:          # 호스트 → 손님: 설명(답)
                guest.state = 4
                await guest.send(bytes([0x04]) + a8("") + b16(r.b16()))
            elif pid == 0x03 and guest.state == 1:        # 호스트 → 손님: 후보
                guest.state = 2
                await guest.send(bytes([0x03]) + a8("") + b16(r.b16()))
            elif pid == 0xFE:
                await self.disconnect_guest(guest, r.u8(), "closed by host")

    async def cleanup(self, peer):
        if peer.role == "host":
            if self.hosts.get(peer.code) is peer:
                del self.hosts[peer.code]
            self.worlds_by_ip[peer.ip] = max(0, self.worlds_by_ip.get(peer.ip, 1) - 1)
            for g in list(peer.clients.values()):
                await g.send(bytes([0xFE]) + a8(g.cid) + bytes([6]) + b16(b"Server disconnected"))
                try:
                    await g.ws.close()
                except Exception:
                    pass
            log.info("host closed code=%s", peer.code)
        elif peer.role == "guest":
            host = self.hosts.get(peer.code)
            if host and peer.cid in host.clients:
                del host.clients[peer.cid]
                if peer.state != 5:
                    await host.send(bytes([0xFE]) + a8(peer.cid) + bytes([255]) + b16(b"End of stream"))


async def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--host", default="127.0.0.1")
    ap.add_argument("--port", type=int, default=6699)
    ap.add_argument("--code-length", type=int, default=7)
    a = ap.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(message)s", datefmt="%H:%M:%S")
    relay = Relay(a.code_length)
    asyncio.create_task(relay.enforcer())
    async with websockets.serve(relay.handler, a.host, a.port, max_size=65536, ping_interval=30):
        log.info("relay listening on %s:%d (code length %d)", a.host, a.port, a.code_length)
        await asyncio.Future()


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        pass

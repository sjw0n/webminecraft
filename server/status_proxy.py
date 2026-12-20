"""jdmc.corerepublix.co.kr 앞단:
  - 웹소켓 접속(이글러 게임)  → 마인크래프트 서버(127.0.0.1:25565)로 그대로 연결
  - 그냥 브라우저로 열기       → 서버 상태 화면: 켜져 있으면 초록 / 꺼져 있으면 빨강 배경, 왼쪽 위에 접속 인원
  서버가 꺼져 있어도 이 프로그램은 켜져 있어서 빨간 화면을 보여 줍니다."""
import asyncio
import json
import sys
import time

sys.path.insert(0, r'E:\webcraft\work26\pylibs')
import websockets  # noqa: E402

MC = ('127.0.0.1', 25565)
LISTEN = ('127.0.0.1', 8081)
_cache = {'t': 0, 'v': {'up': False, 'online': 0}}

PAGE = """<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>JDMS MC SERVER</title>
<style>html,body{margin:0;height:100%;overflow:hidden}body{background:#d93636;transition:background .4s;font:700 20px/1 "Malgun Gothic",sans-serif;color:#fff}
body.up{background:#1faa59}#n{position:fixed;left:14px;top:12px}</style></head>
<body><div id="n"></div><script>
var b=document.body,n=document.getElementById("n");
function t(){fetch("/__status",{cache:"no-store"}).then(function(r){return r.json()}).then(function(s){b.className=s.up?"up":"";n.textContent=s.up?("접속 "+s.online+"명"):""}).catch(function(){b.className="";n.textContent=""})}
t();setInterval(t,5000);
</script></body></html>"""


async def status():
    if time.time() - _cache['t'] < 3:
        return _cache['v']
    v = {'up': False, 'online': 0}
    try:
        async with websockets.connect('ws://%s:%d/' % MC, max_size=None, open_timeout=3, close_timeout=1) as ws:
            await ws.send('Accept: MOTD')
            m = json.loads(await asyncio.wait_for(ws.recv(), 3))
            v = {'up': True, 'online': int(m.get('data', {}).get('online', 0))}
    except Exception:
        pass
    _cache['t'], _cache['v'] = time.time(), v
    return v


async def pipe(r, w):
    try:
        while True:
            d = await r.read(65536)
            if not d:
                break
            w.write(d)
            await w.drain()
    except Exception:
        pass
    finally:
        try:
            w.close()
        except Exception:
            pass


async def handle(cr, cw):
    try:
        head = await asyncio.wait_for(cr.readuntil(b'\r\n\r\n'), 10)
    except Exception:
        cw.close(); return
    low = head.lower()
    if b'upgrade: websocket' in low:
        try:
            sr, sw = await asyncio.wait_for(asyncio.open_connection(*MC), 5)
        except Exception:
            cw.close(); return
        sw.write(head)
        await sw.drain()
        await asyncio.gather(pipe(cr, sw), pipe(sr, cw))
        return
    path = head.split(b' ', 2)[1] if head.count(b' ') >= 2 else b'/'
    if path.startswith(b'/__time'):
        body = json.dumps({'ms': int(time.time() * 1000)}).encode()   # 학교 시간표 잠금이 쓰는 서버 시간
        ctype = b'application/json'
    elif path.startswith(b'/__status'):
        body = json.dumps(await status()).encode()
        ctype = b'application/json'
    else:
        body = PAGE.encode('utf-8')
        ctype = b'text/html; charset=utf-8'
    cw.write(b'HTTP/1.1 200 OK\r\nContent-Type: ' + ctype + b'\r\nContent-Length: ' + str(len(body)).encode() +
             b'\r\nCache-Control: no-store\r\nAccess-Control-Allow-Origin: *\r\nConnection: close\r\n\r\n' + body)
    try:
        await cw.drain()
    except Exception:
        pass
    cw.close()


async def main():
    srv = await asyncio.start_server(handle, *LISTEN)
    async with srv:
        await srv.serve_forever()


if __name__ == '__main__':
    asyncio.run(main())

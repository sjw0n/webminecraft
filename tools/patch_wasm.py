"""클라이언트 wasm 의 보이는 문자열을 '길이를 그대로 유지한 채' 치환한다.
(wasm 데이터 영역의 문자열은 [길이 1바이트][내용] 으로 이어져 있어서, 길이가 바뀌면 뒤 문자열이 전부 깨진다.)"""
import re

def pad(s, n):
    b = s.encode('utf-8')
    assert len(b) <= n, (s, len(b), n)
    return b + b' ' * (n - len(b))

# (원본 bytes, 새 문자열) — 원본 길이에 맞춰 공백으로 채움
EXACT = [
    (b'Eaglercraft %s', 'Minecraft %s'),
    (b'o_xer + Eaglercraft.com', 'Shin Jaewon'),
    (b'26.2 (zeus/master)', '26.2 (Shin Jaewon)'),
    (b'Eaglercraft Credits', 'Shin Jaewon Credits'),
    (b'\n\nHeavily based on EaglercraftX 1.8 by lax1dude.', '\n\nMade by Shin Jaewon. Thanks for playing!'),
    (b'\n\nOriginal EaglercraftX 1.8 contributors', '\n\nThanks to everyone who helped test'),
    (b'\n\nlax1dude', '\n\nJaewon'),
    (b'\nCreator of Eaglercraft; TeaVM port, browser platform, renderer, multiplayer backends, relays, touch support and build system.',
     '\nPlanning, programming, English quiz, optimization and translation.'),
    (b'\n\nayunami2000', '\n\nShin Jaewon'),
    (b'\nBug fixes, WebRTC shared worlds and voice chat, touch support, resource packs and other client features.', '\nTesting and bug reports.'),
    (b'\n\ncire3', '\n\nShin'),
    (b'\nGradle plugin and Kotlin DSL work.', '\nHelped with testing.'),
    (b'Based on the original EaglercraftX 1.8 workspace', 'Made by Shin Jaewon'),
    # 날짜 특수 스플래시 (바이트 길이 유지)
    (b'Eaglercraft Public', 'LAN Code'),
    (b'Merry X-mas!', 'Umi T Manse!'),
    (b'Happy new year!', 'JeongUmiT Manse'),
    (b'OOoooOOOoooo! Spooky!', 'Jeong Umi T Manse!'),
]

def patch(b):
    b = bytearray(b)
    log = []
    for old, new in EXACT:
        n = 0
        pos = 0
        rep = pad(new, len(old))
        while True:
            i = bytes(b).find(old, pos)
            if i < 0: break
            b[i:i + len(old)] = rep
            pos = i + len(old); n += 1
        log.append((old[:30], n))
    # 남은 'Eaglercraft' 단어 (식별자 describeEaglercraftSignIn 등은 건드리지 않음)
    s = bytes(b)
    def sub(pattern, repl):
        nonlocal s
        out, cnt = [], 0
        last = 0
        for m in re.finditer(pattern, s):
            assert len(repl) == len(m.group(0))
            out.append(s[last:m.start()]); out.append(repl); last = m.end(); cnt += 1
        out.append(s[last:]); s = b''.join(out)
        return cnt
    c1 = sub(rb'(?<![A-Za-z$_.])EaglercraftX(?![A-Za-z$_])', b'Jaewoncraft ')
    c2 = sub(rb'(?<![A-Za-z$_.])Eaglercraft(?![A-Za-z$_])', b'Jaewoncraft')
    log.append(('EaglercraftX', c1)); log.append(('Eaglercraft', c2))
    assert len(s) == len(b)
    return s, log

if __name__ == '__main__':
    import sys
    data = open(sys.argv[1], 'rb').read()
    out, log = patch(data)
    for l in log: print(l)
    open(sys.argv[2], 'wb').write(out)



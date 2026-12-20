"""original-26.2.html 에서 빌드에 필요한 중간 파일을 만든다 (extracted/, assets_tree/).
사용: python tools/prepare.py   (한 번만 하면 됨)"""
import os, re, sys, base64, pickle
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'pylibs')); sys.path.insert(0, os.path.join(ROOT, 'handoff'))
import brotli
from epk2 import parse
SRC = os.path.join(ROOT, 'original-26.2.html'); EX = os.path.join(ROOT, 'extracted'); TREE = os.path.join(ROOT, 'assets_tree')
os.makedirs(EX, exist_ok=True)
s = open(SRC, encoding='utf-8', errors='replace').read()
# 1) inline 데이터(<script id="eag-inline-...">) 풀기
for m in re.finditer(r'<script([^>]*)>', s):
    attrs = m.group(1); end = s.index('</script>', m.end()); body = s[m.end():end]
    idm = re.search(r'id="([^"]+)"', attrs)
    if idm and 'eag-inline' in idm.group(1):
        raw = base64.b64decode(body.strip()); n = idm.group(1)
        open(os.path.join(EX, n + '.raw'), 'wb').write(raw)
        if n.endswith('-br'):
            open(os.path.join(EX, n[:-3] + '.bin'), 'wb').write(brotli.decompress(raw))
# 2) 나머지 스크립트/머리말/꼬리말 나누기
i = 0
for m in re.finditer(r'<script([^>]*)>', s):
    end = s.index('</script>', m.end())
    if 'octet-stream' in m.group(1): continue
    i += 1; open(os.path.join(EX, 'js%d.js' % i), 'w', encoding='utf-8').write(s[m.end():end])
open(os.path.join(EX, 'head.html'), 'w', encoding='utf-8').write(s[:s.index('<script')])
open(os.path.join(EX, 'tail.html'), 'w', encoding='utf-8').write(s[s.rindex('</script>') + 9:])
# 3) 에셋 묶음(EPK) 풀기 → assets.pkl + assets_tree/
raw = open(os.path.join(EX, 'eag-inline-assets.bin'), 'rb').read()
o = raw.index(b'HEAD')
heads, ents, tail = parse(raw[o:])
for n, d, c in ents:
    p = os.path.join(TREE, n.replace('/', os.sep)); os.makedirs(os.path.dirname(p), exist_ok=True); open(p, 'wb').write(d)
pickle.dump((o, heads, ents, tail), open(os.path.join(EX, 'assets.pkl'), 'wb'))
print('준비 완료: extracted/, assets_tree/ (', len(ents), '개 에셋 )')

import os as _os
ROOT = _os.path.dirname(_os.path.dirname(_os.path.abspath(__file__)))
import sys, re
sys.path.insert(0, (ROOT + r'\pylibs'))
from playwright.sync_api import sync_playwright
s = open((ROOT + r'\out\shinjaewon-26.2.html'), encoding='utf-8').read()
blocks = []
for m in re.finditer(r'<script(?![^>]*type="application/octet-stream")[^>]*>(.*?)</script>', s, re.S):
    body = m.group(1)
    if len(body) < 400000:
        blocks.append((m.start(), body))
print(len(blocks), 'blocks')
with sync_playwright() as p:
    ctx = p.chromium.launch_persistent_context((ROOT + r'\tmp\edgeprof5'), executable_path=r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe', headless=True)
    pg = ctx.new_page(); pg.goto('about:blank')
    for pos, body in blocks:
        r = pg.evaluate('(s)=>{try{new Function(s);return "ok"}catch(e){return String(e)}}', body)
        if r != 'ok':
            print(pos, len(body), r, repr(body[:80]))
    ctx.close()

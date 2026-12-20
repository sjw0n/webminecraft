import os as _os
ROOT = _os.path.dirname(_os.path.dirname(_os.path.abspath(__file__)))
import sys, time
sys.path.insert(0, (ROOT + r'\pylibs'))
from playwright.sync_api import sync_playwright
errs, cons = [], []
with sync_playwright() as p:
    prof = (ROOT + r'\tmp\edgeprof_err_') + str(int(time.time()))
    b = p.chromium.launch_persistent_context(prof, executable_path=r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe', headless=True,
        viewport={'width': 1100, 'height': 650}, args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    pg = b.new_page()
    pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.on('console', lambda m: cons.append(m.type + ': ' + m.text[:160]) if (m.type in ('error', 'warning') or 'zeus' in m.text.lower() or 'lua' in m.text.lower()) else None)
    pg.goto('file:///E:/webcraft/work26/out/shinjaewon-26.2.html', wait_until='commit')
    time.sleep(45)
    pg.screenshot(path=(ROOT + r'\tmp\errscan.png'), timeout=30000)
    print('lock visible:', pg.evaluate('(()=>{var e=document.getElementById("shin_lock");return !!e && getComputedStyle(e).display!=="none"})()'))
    b.close()
print('PAGE ERRORS', len(errs)); [print(' ', e) for e in errs[:10]]
print('CONSOLE', len(cons)); [print(' ', c) for c in sorted(set(cons))[:20]]

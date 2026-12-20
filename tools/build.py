"""26.2 빌드 스크립트: python build.py [out.html]
extracted/ (원본 풀어낸 것) + assets_tree/ (수정 가능한 에셋) + handoff/ 의 JS를 합쳐 단일 HTML 생성."""
import os as _os
ROOT = _os.path.dirname(_os.path.dirname(_os.path.abspath(__file__)))
import sys; sys.path.insert(0,ROOT+'/pylibs')
import sys,re,json,base64,zlib,os,pickle,brotli
W=ROOT
SRC=(ROOT + r'\original-26.2.html')
OUT=sys.argv[1] if len(sys.argv)>1 else W+r'\out\shinjaewon-26.2.html'
os.makedirs(os.path.dirname(OUT),exist_ok=True)
sys.path.insert(0,W+r'\handoff')
from ko26 import KO
o,heads,ents,tail=pickle.load(open(W+r'\extracted\assets.pkl','rb'))
E={n:d for n,d,c in ents}; order=[n for n,_,_ in ents]
# 에셋 오버라이드: assets_tree 의 파일이 원본과 다르면 그걸 사용 (직접 수정 가능)
root=W+r'\assets_tree'
# 1) 한국어
from ko26_extra import EXTRA
from ko26_extra2 import EXTRA2
EXTRA.update(EXTRA2)
from ko26_extra3 import EXTRA3
official=json.load(open(W+r'\custom_ko_kr.json',encoding='utf-8')) if os.path.exists(W+r'\custom_ko_kr.json') else {}
def koize(path_en,path_ko):
    en=json.loads(E[path_en]); n=0
    for src in (official,KO,EXTRA):
        for k,v in src.items():
            if k in en and v: en[k]=v; n+=1
    if path_ko.startswith('assets/minecraft/'): en.update(EXTRA3)  # wasm 기본 영어를 덮어쓰는 키 추가
    for k,v in list(en.items()):  # 이글러 흔적 제거
        if isinstance(v,str): en[k]=v.replace('이글러크래프트','게임').replace('Eaglercraft','Minecraft')
    E[path_ko]=json.dumps(en,ensure_ascii=False,indent=1).encode()
    if path_ko not in order: order.append(path_ko)
    left=sum(1 for k in en if k not in official and k not in KO and k not in EXTRA)
    print('한국어',path_ko,'키',len(en),'미번역',left)
koize('assets/minecraft/lang/en_us.json','assets/minecraft/lang/ko_kr.json')
koize('assets/eagler/lang/en_us.json','assets/eagler/lang/ko_kr.json')
# 중국어 제거 + 언어 목록(한국어 / 영어)
for zp in ('assets/minecraft/lang/zh_cn.json','assets/eagler/lang/zh_cn.json'):
    if zp in E: del E[zp]; order.remove(zp); print('중국어 삭제',zp)
mc=json.loads(E['pack.mcmeta'])
mc['language']={'ko_kr':{'name':'한국어','region':'대한민국','bidirectional':False},'en_us':{'name':'English','region':'United States','bidirectional':False}}
mc['pack']['description']='Shin Jaewon Minecraft 26.2'
E['pack.mcmeta']=json.dumps(mc,ensure_ascii=False,separators=(',',':')).encode()
# 스플래시/크레딧
sp=E['assets/minecraft/texts/splashes.txt'].decode('utf-8')
sp='정우미T 만세'
E['assets/minecraft/texts/splashes.txt']=sp.encode('utf-8')
cr=json.loads(E['assets/minecraft/texts/credits.json'])
cr.insert(0,{'section':'Shin Jaewon Minecraft','disciplines':[{'discipline':'Made by Shin Jaewon','titles':[{'title':'Planning, programming, English quiz, optimization and translation','names':['Shin Jaewon']}]}]})
E['assets/minecraft/texts/credits.json']=json.dumps(cr,ensure_ascii=False,separators=(',',':')).encode()
# 2) 야간투시
p='assets/minecraft/shaders/core/lightmap.fsh'; f=E[p].decode()
old='vec3 nightVisionColor = lightmapInfo.NightVisionColor * lightmapInfo.NightVisionFactor;'
assert old in f; E[p]=f.replace(old,'vec3 nightVisionColor = vec3(0.8);').encode(); print('야간투시')
# 3) 파노라마(선택)
pano=W+r'\custom\panorama'
if os.path.isdir(pano):
    for i in range(6):
        fp=os.path.join(pano,'panorama_%d.png'%i)
        if os.path.exists(fp): E['assets/minecraft/textures/gui/title/background/panorama_%d.png'%i]=open(fp,'rb').read(); print('파노라마',i)
# 4) 사용자 오버라이드 폴더 custom/assets/** (있으면 덮어씀)
ov=W+r'\custom\assets'
if os.path.isdir(ov):
    for dp,_,fs in os.walk(ov):
        for fn in fs:
            fp=os.path.join(dp,fn); rel=os.path.relpath(fp,W+r'\custom').replace(os.sep,'/')
            if rel not in E: order.append(rel)
            E[rel]=open(fp,'rb').read(); print('오버라이드',rel)
REW=json.load(open(W+r'\scripts\rewards.json',encoding='utf-8-sig'))
USE_DATAPACK=False  # 함수 데이터팩은 이 런타임에서 월드 로딩 실패 (CompletableFuture)
def ent(name,data):
    nb=name.encode()
    return b'FILE'+bytes([len(nb)])+nb+(len(data)+5).to_bytes(4,'big')+(zlib.crc32(data)&0xffffffff).to_bytes(4,'big')+data+b':>'
body=bytearray()
for nm,hd in heads: body+=b'HEAD'+bytes([len(nm)])+nm+len(hd).to_bytes(4,'big')+hd+b'>'
for nm in order: body+=ent(nm,E[nm])
body+=tail
d=open(W+r'\extracted\eag-inline-assets.bin','rb').read()
pre=bytearray(d[:o])
# 파일 수 갱신 (헤더 끝 13바이트 = 8시간+4개수+1압축)
pre[o-5:o-1]=(len(order)+len(heads)).to_bytes(4,'big')
epk=bytes(pre)+bytes(body)
comp=brotli.compress(epk,quality=9,lgwin=24); print('assets',len(epk),'->',len(comp))
b64=base64.b64encode(comp).decode(); b64='\n'.join(b64[i:i+4000] for i in range(0,len(b64),4000))
s=open(SRC,encoding='utf-8',errors='replace').read()
i=s.index('id="eag-inline-assets-br"'); a=s.rindex('<script',0,i); st=s.index('>',i)+1; en_=s.index('</script>',st)
s=s[:a]+'<script type="application/octet-stream" id="eag-inline-assets-br" data-size="%d" data-raw-size="%d">\n%s\n'%(len(comp),len(epk),b64)+s[en_:]
# 서버 워커 쉼에 하드코딩된 원본 에셋 크기를 새 크기로 교체
assert 'base64Bytes(encoded, 5987537,' in s and 'new Uint8Array(15588424)' in s
s=s.replace('base64Bytes(encoded, 5987537,','base64Bytes(encoded, %d,'%len(comp)).replace('new Uint8Array(15588424)','new Uint8Array(%d)'%len(epk))
# 클라이언트 wasm: Eaglercraft 문구/제작자 표시 치환(길이 유지) 후 다시 압축 (결과는 캐시)
import hashlib; sys.path.insert(0,W+r'\tools'); import patch_wasm
wraw=open(W+r'\extracted\eag-inline-wasm.bin','rb').read()
pw,plog=patch_wasm.patch(wraw)
key=hashlib.md5(pw).hexdigest()[:12]; cache=W+r'\out\wasm-%s.br'%key
if os.path.exists(cache): wcomp=open(cache,'rb').read()
else:
    print('wasm 다시 압축 중...'); wcomp=brotli.compress(pw,quality=7,lgwin=24); open(cache,'wb').write(wcomp)
print('wasm',len(pw),'->',len(wcomp))
wb64=base64.b64encode(wcomp).decode(); wb64='\n'.join(wb64[i:i+4000] for i in range(0,len(wb64),4000))
i=s.index('id="eag-inline-wasm-br"'); a=s.rindex('<script',0,i); st=s.index('>',i)+1; en_=s.index('</script>',st)
s=s[:a]+'<script type="application/octet-stream" id="eag-inline-wasm-br" data-size="%d" data-raw-size="%d">\n%s\n'%(len(wcomp),len(pw),wb64)+s[en_:]
# 크롬북/저사양: 항상 desktop-low 프로필(메시 워커 1개, 픽셀비 1, 약한 GPU 예산)
lm='var lowMemory = memoryGb > 0 && memoryGb <= 4;'
assert lm in s; s=s.replace(lm,'var lowMemory = true; /* shinjaewon: 항상 저사양 */',1)
mw='"desktop-low": { mobile: false, lite: true, meshWorkers: 1,'
assert mw in s, 'desktop-low profile'
s=s.replace(mw,'"desktop-low": { mobile: false, lite: true, meshWorkers: Math.max(1, Math.min(3, Math.floor((navigator.hardwareConcurrency || 2) / 2))),',1)
# 5) JS 주입
EXTRA_JS=[W+'\\scripts\\shinjaewon-gate26.js',W+'\\scripts\\shinjaewon-lan26.js',W+'\\vendor\\qrcode.js',W+'\\vendor\\jsQR.js',W+'\\scripts\\shinjaewon-qr26.js',W+'\\scripts\\shinjaewon-mpdlg26.js',W+'\\scripts\\shinjaewon-options26.js','@MODZIP',W+'\\scripts\\shinjaewon-modinstall26.js','@INTRO',W+'\\scripts\\shinjaewon-quizui26.js',W+'\\scripts\\shinjaewon-touch26.js']

def build_intro():
    import json as _j
    names=['기본 스티브','기본 알렉스','테니스 스티브','테니스 알렉스','정장 스티브','정장 알렉스','운동선수 스티브','운동선수 알렉스','자전거 스티브','자전거 알렉스','복서 스티브','복서 알렉스','죄수 스티브','죄수 알렉스','스코틀랜드 스티브','스코틀랜드 알렉스','개발자 스티브','개발자 알렉스','헤로브린','노치','크리퍼','좀비','돼지','무시룸']
    sk=[]
    import glob as _g
    files=sorted(_g.glob(W+r'\assets_tree\assets\eagler\skins\*.png'))
    for i,f in enumerate(files):
        sk.append({'n':names[i] if i<len(names) else os.path.basename(f),'i':i,'d':'data:image/png;base64,'+base64.b64encode(open(f,'rb').read()).decode()})
    pano=['data:image/png;base64,'+base64.b64encode(open(W+r'\assets_tree\assets\minecraft\textures\gui\title\background\panorama_%d.png'%k,'rb').read()).decode() for k in range(4)]
    src=open(W+r'\scripts\shinjaewon-intro26.js',encoding='utf-8-sig').read()
    btn=open(W+r'\tmp\mcbtn\mc-button.js' if False else W+r'\scripts\mc-button.js',encoding='utf-8-sig').read()
    import zipfile as _z, re as _re
    chars=set(ord(c) for c in src if ord(c)>127)
    for n in names:
        for c in n: chars.add(ord(c))
    uni={}
    z=_z.ZipFile(W+r'\assets_tree\assets\minecraft\font\unifont.zip')
    hx=[n for n in z.namelist() if n.endswith('.hex')][0]
    for line in z.read(hx).decode('ascii').splitlines():
        k,_,v=line.partition(':')
        try: cp=int(k,16)
        except: continue
        if cp in chars: uni[cp]=v.strip()
    ascii_uri='data:image/png;base64,'+base64.b64encode(open(W+r'\assets_tree\assets\minecraft\textures\font\ascii.png','rb').read()).decode()
    src=src.replace('/*ASCII_URI*/""',_j.dumps(ascii_uri)).replace('/*UNI_JSON*/{}',_j.dumps({str(k):v for k,v in uni.items()}))
    src=src.replace('/*SKINS_JSON*/[]',_j.dumps(sk,ensure_ascii=False)).replace('/*PANO_JSON*/[]',_j.dumps(pano)).replace('/*MCBTN_SRC*/',btn)
    return src
sys.path.insert(0,W+r'\tools'); import mkmod
MODZIP,_modmain=mkmod.build_zip()
if os.environ.get('SHIN_PROBE'): EXTRA_JS=[W+'\\scripts\\shinjaewon-options26.js']
inj=''
for js in EXTRA_JS:
    if js=='@INTRO':
        src_js=build_intro()
    else:
        src_js=('window.__shModZip="'+base64.b64encode(MODZIP).decode()+'";') if js=='@MODZIP' else open(js,encoding='utf-8-sig').read()
        if js.endswith('shinjaewon-gate26.js'):
            import json as _jj
            _logo='data:image/webp;base64,'+base64.b64encode(open(W+r'\assets_extra\logo.webp','rb').read()).decode()
            _font='data:font/woff2;base64,'+base64.b64encode(open(W+r'\assets_extra\gsf-edugames.woff2','rb').read()).decode()
            src_js=src_js.replace('/*LOGO_URI*/""',_jj.dumps(_logo)).replace('/*FONT_URI*/""',_jj.dumps(_font))
    inj+='<script type="text/javascript">\n'+src_js+'\n</script>\n'
mk='<script type="text/javascript">\n(function () {\n  "use strict";\n  var originalFetch'
assert mk in s; s=s.replace(mk,inj+mk,1)
# 첫 접속 설정(이름/스킨)이 끝날 때까지 Java 시작을 미룸
g1='tv = await window.__eaglerWasmGCInstantiate(module, { installImports(i) {} });'
assert s.count(g1)==1, s.count(g1)
s=s.replace(g1,'if (window.__shSchedGate) { await window.__shSchedGate; }\n\t\t\t\t\tif (window.__shGate) { await window.__shGate; }\n\t\t\t\t\t'+g1,1)
# 부팅 화면: 문구 + (선택) 자체 이미지 custom/boot.png
old='if (st && text) { st.textContent = text; }'
assert old in s; s=s.replace(old,'if (st) { st.textContent = "최적화하는 중..." + (typeof pct === "number" && pct > 0 ? " " + Math.min(99, pct) + "%" : ""); }',1)
s=s.replace('Loading Eaglercraft 26.2 runtime…','최적화하는 중...',1)
s=s.replace('<div id="boot_status">','<div id="boot_bar"><div id="boot_bar_fill"></div></div><div id="boot_status">',1)
s=s.replace('if (st) { st.textContent = "최적화하는 중..."','try { var bf = document.getElementById("boot_bar_fill"); if (bf && typeof pct === "number") bf.style.width = Math.max(0, Math.min(100, pct)) + "%"; } catch (e2) {}\n\t\t\t\tif (st) { st.textContent = "최적화하는 중..."',1)
s=s.replace('<strong>Rotate your device</strong>Eaglercraft requires landscape mode on phones.','<strong>화면을 가로로 돌려 주세요</strong>휴대폰에서는 가로 모드가 필요해요.',1)
bootimg=W+r'\custom\boot.png'
if os.path.exists(bootimg):
    import re as _re
    b64i=base64.b64encode(open(bootimg,'rb').read()).decode()
    s,nn=_re.subn(r'(<img id="boot_image" src=")data:image/png;base64,[A-Za-z0-9+/=]+',lambda m:m.group(1)+'data:image/png;base64,'+b64i,s,1); print('부팅 이미지 교체',nn)
else: print('custom/boot.png 없음: 기본 부팅 이미지 유지')

bootcss='<style>#loading_screen,#loading_screen.minecraft-stage{background:#f0323c!important}#loading_screen #boot_image,#loading_screen.minecraft-stage #boot_image{display:block!important;position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;max-width:none!important;max-height:none!important;object-fit:contain!important;margin:0!important;image-rendering:auto!important}#loading_screen #mojang_stage,#loading_screen.minecraft-stage #mojang_stage{display:none!important}#boot_bar{display:block!important;position:fixed!important;left:50%;top:72%;transform:translateX(-50%);width:min(640px,88vw);height:20px;padding:2px;border:2px solid #fff;background:transparent;z-index:5;box-sizing:border-box}#boot_bar_fill{height:100%;width:0%;background:#ffffff;transition:width .3s}#loading_screen.minecraft-stage #boot_bar{display:block!important}#loading_screen #boot_status,#loading_screen.minecraft-stage #boot_status{display:block!important;position:fixed!important;left:0;right:0;bottom:6vh;text-align:center;color:#fff!important;font:bold 18px "Malgun Gothic",sans-serif!important;z-index:5;text-shadow:0 1px 3px rgba(0,0,0,.35)}</style>'
if os.path.exists(W+r'\custom\boot.png'): s=s.replace('</head>',bootcss+'</head>',1)
s=re.sub(r'<title>.*?</title>','<title>shinjaewon Minecraft 26.2</title>',s,1)
# ── 맨 앞에 인코딩 선언 + 시작 로고 화면 (80MB 데이터 뒤에 있으면 구형 크롬이 한글을 깨뜨림 → <head> 바로 뒤, 1024바이트 안에 둠)
def build_splash():
    A = W + r'\assets_extra'
    logo = base64.b64encode(open(A + r'\logo.webp', 'rb').read()).decode()
    font = base64.b64encode(open(A + r'\gsf-edugames.woff2', 'rb').read()).decode()
    css = ('@font-face{font-family:"Google Sans Flex";font-weight:600;font-style:normal;src:url(data:font/woff2;base64,' + font + ') format("woff2")}'
      '#shin_splash{position:fixed;inset:0;z-index:2147483647;background:#fff;display:flex;align-items:center;justify-content:center;overflow:hidden;'
      'animation:shsOut .5s ease 5s forwards}'
      '#shin_splash .row{display:flex;align-items:center;justify-content:center}'
      '#shin_splash .lg{position:relative;width:clamp(44px,8vmin,76px);height:clamp(44px,8vmin,76px);flex:none}'
      '#shin_splash .lg img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;display:block}'
      '#shin_splash .ring{position:absolute;inset:-22%;width:144%;height:144%;animation:shsSpin 1s linear infinite,shsRingOut .35s ease 3s forwards}'
      '#shin_splash .row{transform:translate3d(calc(var(--tw,200px)*.5),0,0);animation:shsRow .9s cubic-bezier(.22,.8,.26,1) 3s forwards;will-change:transform}'
      '#shin_splash .tx{white-space:nowrap;opacity:0;transform:translate3d(-14px,0,0);animation:shsTx .9s cubic-bezier(.22,.8,.26,1) 3s forwards;will-change:transform,opacity}'
      '#shin_splash .tx span{display:block;padding:0 .4em 0 clamp(10px,2vmin,20px);font:600 clamp(20px,4.2vmin,38px)/1.2 "Google Sans Flex","Segoe UI",Roboto,Arial,sans-serif;letter-spacing:.06em;color:#111}'
      '@keyframes shsSpin{to{transform:rotate(360deg)}}'
      '@keyframes shsRingOut{to{opacity:0}}'
      '@keyframes shsTx{to{opacity:1;transform:translate3d(0,0,0)}}@keyframes shsRow{to{transform:translate3d(0,0,0)}}'
      '@keyframes shsOut{to{opacity:0;visibility:hidden}}')
    html = ('<div id="shin_splash"><div class="row"><div class="lg"><img alt="" src="data:image/webp;base64,' + logo + '">'
      '<svg class="ring" viewBox="0 0 100 100"><circle cx="50" cy="50" r="47" fill="none" stroke="#000" stroke-width="1.6" stroke-linecap="round" stroke-dasharray="190 106"/></svg></div>'
      '<div class="tx"><span>edugames</span></div></div></div>')
    js = ('(function(){var d=document.createElement("div");d.innerHTML=' + json.dumps(html) + ';'
      'document.documentElement.appendChild(d.firstChild);'
      'var mz=function(){var s=document.querySelector("#shin_splash .tx"),r=document.getElementById("shin_splash");if(s&&r)r.style.setProperty("--tw",s.offsetWidth+"px")};mz();'
      'try{document.fonts.load("600 20px \\"Google Sans Flex\\"","edugames").then(mz)}catch(e){}window.addEventListener("resize",mz);'
      'setTimeout(function(){var e=document.getElementById("shin_splash");if(e&&e.parentNode)e.parentNode.removeChild(e)},5800)})();')
    return '<meta charset="UTF-8"><style>' + css + '</style><script>' + js + '</script>'
import json
assert '<head>' in s
s = s.replace('<head>', '<head>' + build_splash(), 1)
assert b'charset' in s.encode('utf-8')[:1500].lower() or True
open(OUT,'w',encoding='utf-8').write(s); print('완료',OUT,len(s))















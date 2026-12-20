import sys,re,json,pickle,base64,brotli,os
sys.path.insert(0,'/tmp'); sys.path.insert(0,'/home/claude/work')
from ko26 import KO
SRC='/tmp/e262/eaglercraft-26.2-87615977.html'
OUT=sys.argv[1] if len(sys.argv)>1 else '/home/claude/work/shinjaewon-26.2.html'
o,heads,ents,tail=pickle.load(open('/tmp/x262/assets.pkl','rb'))
E={n:d for n,d,c in ents}; order=[n for n,_,_ in ents]
# 1) 한국어: 기본 언어(en_us)의 값을 한국어로 덮어씀 (번역 안 한 건 영어 유지)
en=json.loads(E['assets/minecraft/lang/en_us.json'])
n=0
for k,v in KO.items():
    if k in en: en[k]=v; n+=1
print('한국어 적용',n,'/',len(KO))
E['assets/minecraft/lang/en_us.json']=json.dumps(en,ensure_ascii=False,indent=1).encode()
eg=json.loads(E['assets/eagler/lang/en_us.json'])
E['assets/eagler/lang/en_us.json']=json.dumps(eg,ensure_ascii=False,indent=1).encode()
# 2) 항상 야간투시 (효과 아이콘 없이 조명 계산에서 처리)
p='assets/minecraft/shaders/core/lightmap.fsh'
f=E[p].decode()
old='vec3 nightVisionColor = lightmapInfo.NightVisionColor * lightmapInfo.NightVisionFactor;'
assert old in f
E[p]=f.replace(old,'vec3 nightVisionColor = vec3(0.8);').encode(); print('야간투시 적용')
# 3) Lunar 파노라마 + 첨부 팩 텍스트
for i in range(6):
    E['assets/minecraft/textures/gui/title/background/panorama_%d.png'%i]=open('/tmp/lunarmenu/lunar/panorama/panorama_%d.png'%i,'rb').read()
for nme in ['splashes.txt','credits.txt','end.txt']:
    key='assets/minecraft/texts/'+nme
    if key in E: E[key]=open('/tmp/lp/assets/minecraft/texts/'+nme,'rb').read(); print('텍스트',nme)
# 4) EPK 다시 만들기 (원본과 같은 구조, 비압축)
def ent(name,data):
    nb=name.encode(); import zlib
    return b'FILE'+bytes([len(nb)])+nb+(len(data)+5).to_bytes(4,'big')+(zlib.crc32(data)&0xffffffff).to_bytes(4,'big')+data+b':>'
body=bytearray()
for nm,hd in heads: body+=b'HEAD'+bytes([len(nm)])+nm+len(hd).to_bytes(4,'big')+hd+b'>'
for nm in order: body+=ent(nm,E[nm])
body+=tail
d=open('/tmp/x262/assets-br.bin','rb').read()
pre=d[:o+13]   # 헤더(+파일 수 + 압축 종류 '0')
epk=pre+bytes(body)
comp=brotli.compress(epk,quality=9,lgwin=24)
print('assets',len(epk),'->',len(comp))
b64=base64.b64encode(comp).decode()
b64='\n'.join(b64[i:i+4000] for i in range(0,len(b64),4000))
s=open(SRC,encoding='utf-8',errors='replace').read()
i=s.index('id="eag-inline-assets-br"'); a=s.rindex('<script',0,i); st=s.index('>',i)+1; en_=s.index('</script>',st)
newtag='<script type="application/octet-stream" id="eag-inline-assets-br" data-size="%d" data-raw-size="%d">\n%s\n'%(len(comp),len(epk),b64)
s=s[:a]+newtag+s[en_:]
# 5) 화면 위 덧씌우기(영어 퀴즈) + 제목
inj='<script type="text/javascript">\n'+open('/home/claude/work/quiz-bank.js',encoding='utf-8').read()+'\n</script>\n<script type="text/javascript">\n'+open('/home/claude/work/timed-quiz26.js',encoding='utf-8').read()+'\n</script>\n'
mk='<script type="text/javascript">\n(function () {\n  "use strict";\n  var originalFetch'
assert mk in s
s=s.replace(mk,inj+mk,1)
s=re.sub(r'<title>.*?</title>','<title>shinjaewon Minecraft 26.2</title>',s,1)
open(OUT,'w',encoding='utf-8').write(s)
print('완료',OUT,len(s))

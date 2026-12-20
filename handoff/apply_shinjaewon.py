#!/usr/bin/env python3
"""eaglymc-chromebook: 화면에 보이는 Eaglercraft/EaglyMC 문구를 shinjaewon 으로 바꾸고,
크롬북용 저사양 최적화를 적용합니다. (내부 클래스명/저장 키/경로는 건드리지 않음)
사용법: python apply_shinjaewon.py [eaglymc-chromebook 폴더]   (lowspec.js 를 같은 폴더에 두세요)"""
import re, shutil, sys, pathlib

NAME = "shinjaewon"
root = pathlib.Path(__file__).resolve().parent
target = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else root / "eaglymc-chromebook"
cj = target / "classes.js"
if not cj.exists():
    sys.exit("classes.js 를 찾지 못했습니다: %s" % cj)

s = cj.read_text(encoding="utf-8")

# ── 1) 눈에 보이는 문구 ──────────────────────────────────────────
WORD = re.compile(r"(?<![A-Za-z])(?:Eaglercraft(?:X)?|EaglyMC|Eagler|Eagl)(?![A-Za-z_])")
SKIP = ("window.", "eaglercraftXOpts", "_eaglercraftX", "eagler:", "/assets/", "eagler://", "EAGLER",
        "offline_template", "Music_For_", "net_lax1dude", "_", "$",
        "\\n\\n #", "Duplicate", "opts are", "byte buffer", "Recieved unsuppoorted", "EPK", "profile backup")
STRING = re.compile(r'"((?:[^"\\\n]|\\.){1,300}?)"')

def visible(t):
    if not WORD.search(t):
        return False
    if t in ("Eagler", "Eagl", "EaglercraftX", "EaglyMC"):      # 이름 풀 / 브랜드 값
        return True
    if " " not in t:                                              # 클래스명·키 등 내부 식별자
        return False
    if t.startswith(" of the EaglerXBungee"):                    # 서버 플러그인 이름
        return False
    return not any(x in t for x in SKIP if x not in ("_", "$")) and "$" not in t

def new_text(t):
    if t == "Eagl":
        return "shinjae"
    return WORD.sub(NAME, t).replace("an " + NAME, "a " + NAME)

targets = {}
for m in STRING.finditer(s):
    t = m.group(1)
    if visible(t):
        targets[t] = new_text(t)

total = 0
for old, new in targets.items():
    n = s.count('"%s"' % old)
    if n:
        s = s.replace('"%s"' % old, '"%s"' % new)
        total += n
        print("  %-60s -> %s" % (old[:60], new[:60]))
print("문구 %d종 / %d곳 변경" % (len(targets), total))

# ── 1-b) 추가 패치 ────────────────────────────────────────────
# (a) "Made by Made by ..." 중복 제거
s = s.replace('"Made by Made by Jaewon  "', '"Made by Jaewon"')
# (b) 버튼 호버 시 글자색이 노랗게 변하지 않게 (호버색 0xFFFFA0 -> 기본색 0xE0E0E0)
s = s.replace("16777120", "14737632")
# (c) 월드/서버 입장 시 "최적화하는 중..." 로딩 화면 연결 (지형 다운로드 화면이 그려질 때 호출)
anchor = "case 0:e=a.d;f=a.l;g=a.x;$p=1;case 1:Cfe(e,f,g);if(B()){break _;}e=a.z;h=C(10187);"
if "__shinLoading" not in s:
    if s.count(anchor) != 1:
        sys.exit("지형 다운로드 화면 코드를 찾지 못했습니다")
    s = s.replace(anchor, "case 0:window.__shinLoading&&window.__shinLoading();" + anchor[len("case 0:"):])
    print("로딩 화면 연결 완료")

# (d) HUD: FPS 줄에서 청크/엔티티 상세 정보를 빼고 "N fps"만 표시 + 매 프레임 청크 순회 제거
if "j=C(5574);$p=3;" not in s:
    old1 = "if(e>=f){$p=1;continue _;}g=a.hj;$p=8;continue _;case 1:"
    old2 = "Bm(i,c);Be(i,47);Bm(i,b);j=C(6197);$p=4;case 4:"
    if s.count(old1) == 1 and s.count(old2) == 1:
        s = s.replace(old1, "$p=1;continue _;case 1:")
        s = s.replace("j=C(6196);$p=3;case 3:Cpo(i,j);if(B()){break _;}" + old2,
                      "j=C(5574);$p=3;case 3:Cpo(i,j);if(B()){break _;}$p=7;continue _;case 4:")
        print("FPS 표시 간소화 완료")
    else:
        print("경고: FPS 문구 코드를 찾지 못했어요 (건너뜀)")
# (e) HUD 글자 뒤 반투명 둥근 배경 (FPS / 좌표)
if "__shinBoxInit" not in s:
    loop = ("$p=%(a)d;case %(a)d:if(window.__sh.n>=5){$p=%(d)d;continue _;}window.__sh.a=window.__sh.r[window.__sh.n];$p=%(b)d;"
            "case %(b)d:DNF(window.__sh.a[0],window.__sh.a[1],window.__sh.a[2],window.__sh.a[3],window.__sh.a[4]);"
            "if(B()){break _;}window.__sh.n++;$p=%(a)d;continue _;case %(d)d:")
    pat1 = re.compile(r"case 4:EWM\(f,e,l,l,g\);if\s*\(B\(\)\)\{break _;\}\$p=5;")
    pat2 = "case 12:EWM(e,b,l,q,g);if(B()){break _;}b=a.eb;e=b.b6;"
    m1 = pat1.search(s)
    if m1 and s.count(pat2) == 1:
        init1 = "case 4:window.__sh=window.__sh||{};window.__shinBoxInit?window.__shinBoxInit(Cc(f,e),l,l):(window.__sh.n=5);"
        new1 = init1 + loop % {"a": 9002, "b": 9003, "d": 9004} + "EWM(f,e,l,l,g);if(B()){break _;}$p=5;"
        s = s[:m1.start()] + new1 + s[m1.end():]
        init2 = "case 12:window.__sh=window.__sh||{};window.__shinBoxInit?window.__shinBoxInit(Cc(e,b),l,q):(window.__sh.n=5);"
        new2 = init2 + loop % {"a": 9012, "b": 9013, "d": 9014} + "EWM(e,b,l,q,g);if(B()){break _;}b=a.eb;e=b.b6;"
        s = s.replace(pat2, new2)
        print("HUD 둥근 배경 적용 완료")
    else:
        print("경고: HUD 그리기 코드를 찾지 못했어요 (건너뜀)")
# (f) 소듐 같은 가벼운 렌더링: 멀리 있는 엔티티/타일엔티티 그리지 않기
s = s.replace("d=c*64.0*a.bhJ;return b>=d*d?0:1;", "d=c*40.0*a.bhJ;return b>=d*d?0:1;")
s = s.replace("case 0:return 4096.0;default:DH();}}Cg().s(a,$p);}", "case 0:return 1024.0;default:DH();}}Cg().s(a,$p);}")

# (g) 타이틀/프로필 화면의 크레딧류 버튼 제거 + 흰 배경 로고(초기 로딩 화면) 제거
def sub1(old, new, label, count=1):
    global s
    n = s.count(old)
    if n >= 1:
        s = s.replace(old, new)
        print("적용:", label, "(%d곳)" % n)
    elif new in s:
        print("이미 적용됨:", label)
    else:
        print("경고: 코드를 찾지 못했어요 ->", label)

# 프로필 편집 화면 오른쪽 위 "Patch Notes" 버튼 (만들지도, 추가하지도 않음)
sub1("j=C(6324);$p=14;case 14:BnP(e,d,i,f,g,h,j);if(B()){break _;}$p=15;case 15:T(b,e);if(B()){break _;}$p=16;",
     "j=C(6324);$p=14;case 14:$p=15;case 15:$p=16;", "Patch Notes 버튼 제거")
# 타이틀 화면 오른쪽 위 "CREDITS.txt" 버튼: 글자/배경/호버/클릭 모두 제거
sub1('"CREDITS.txt"', '""', "CREDITS.txt 글자 제거")
sub1("if(b>=((f-e|0)-4|0)&&b<=f&&c>=0&&c<=10){g=C(6304);$p=3;continue _;}", "", "CREDITS.txt 클릭 제거")
sub1("if(b>=g&&b<=f&&c>=0&&c<=9){I0();e=KAj;$p=60;continue _;}", "", "CREDITS.txt 호버 제거")
sub1("h=0;j=10;k=1428160512;$p=40;continue _;", "h=0;j=10;k=0;$p=40;continue _;", "CREDITS.txt 배경 제거")
# 타이틀 화면 왼쪽 위의 빈 어두운 상자(서명/업데이트 안내 자리) 제거
sub1("i=Cb(Cc(a.z,C(6300)),Cc(a.z,C(6301)));if(i<=0){$p=41;continue _;}",
     "i=Cb(Cc(a.z,C(6300)),Cc(a.z,C(6301)));if(i<=0||1){$p=41;continue _;}", "왼쪽 위 빈 상자 제거")
# 게임 시작 때 흰 배경에 뜨는 저화질 로고(early load screen) 건너뛰기
_m = re.search(r"if\(!i\)\{b=C\(363\);\$p=97;continue _;\}b=HbL;\$p\s*=98;continue _;", s)
if _m:
    s = s[:_m.start()] + "b=HbK;d=C(365);$p=107;continue _;" + s[_m.end():]
    print("적용: 흰 배경 로고 화면 제거")
elif "case 96:EdW(b,d,h);if(B()){break _;}b=HbK;d=C(365);$p=107;" in s:
    print("이미 적용됨: 흰 배경 로고 화면 제거")
else:
    print("경고: 흰 배경 로고 코드를 찾지 못했어요")

# (h) 청크 불러오기(RenderGlobal.updateChunks): 한 프레임에 만드는 청크 수/시간 제한 (lowspec.js 의 설정을 따름)
sub1("case 0:c=a.ND;d=a.S6;$p=1;case 1:$z=EIY();",
     "case 0:window.__shBegin&&window.__shBegin();c=a.ND;d=a.S6;$p=1;case 1:$z=EIY();", "청크 갱신 시작 훅")
sub1("m=$z;if(Ea(b,m)){e=d.tf;$p=7;continue _;}e=d.tf;$p=3;continue _;case 16:",
     "m=$z;if(Ea(b,m)||(window.__shStop&&window.__shStop())){e=d.tf;$p=7;continue _;}e=d.tf;$p=3;continue _;case 16:", "청크 갱신 제한")

# (i) 더블클릭 "같은 아이템 모으기": 제작칸(재료)과 결과칸은 건드리지 않게
sub1("case 110:$z=bo.d6k();if(B()){break _;}b=$z;if(b){b=1;$p=112;continue _;}",
     "case 110:$z=bo.d6k();if(B()){break _;}b=$z;if(b&&(bo instanceof BH0||bo.Dt instanceof B3$))b=0;if(b){b=1;$p=112;continue _;}",
     "더블클릭 모으기에서 제작칸 제외")

# (j) 싱글플레이 새 월드는 치트 허용으로 시작 (40초 퀴즈 보상을 /give 로 주기 위해)
sub1("if(a.a0R&&!a.FA)AUl(f);", "if(!a.FA)AUl(f);", "새 월드 치트 허용")

# (k) 인게임 화면(Dy$)에서: 퀴즈 훅 호출 + 대기 중인 /give 명령을 플레이어 채팅으로 보내기
_i = s.find("\nfunction Dy$(a,b){")
if _i >= 0:
    _j = s.find("\nfunction ", _i + 10)
    _f = s[_i:_j]
    if "__shHud" not in _f:
        _old = "case 0:a.cpn=0;c=b.gt;d=b.fW;e=a.eb;f=e.n;"
        _new = ("case 0:window.__shHud&&window.__shHud();if(window.__shCmd&&a.eb.w&&!window.__shBusy){r=window.__shCmd;window.__shCmd=null;window.__shBusy=1;$p=9020;continue _;}"
                "window.__shBusy=0;a.cpn=0;c=b.gt;d=b.fW;e=a.eb;f=e.n;")
        _tail = "default:DH();}}"
        if _f.count(_old) == 1 and _f.count(_tail) == 1:
            _f = _f.replace(_old, _new).replace(_tail, "case 9020:ChQ(a.eb.w,$rt_str(r));if(B()){break _;}$p=0;continue _;" + _tail)
            s = s[:_i] + _f + s[_j:]
            print("적용: 인게임 퀴즈/지급 훅")
        else:
            print("경고: Dy$ 훅 위치를 찾지 못했어요")
    else:
        print("이미 적용됨: 인게임 퀴즈/지급 훅")
else:
    print("경고: Dy$ 함수를 찾지 못했어요")

# (l) 상시 야간투시(효과 아이콘/파티클 없이): 조명 계산에서 항상 야간투시로 처리
sub1("$z=B9c(s,u);if(B()){break _;}h=$z;if(h){s=a.Y.w;$p=14;continue _;}",
     "$z=B9c(s,u);if(B()){break _;}h=1;s=a.Y.w;$p=14;continue _;",
     "야간투시 상시 적용(조명)")
sub1("b=$z;e=b.kW;return e>200?1.0:", "b=$z;if(!b)return 1.0;e=b.kW;return e>200?1.0:", "야간투시 밝기 계산 안전장치")

# 제작대 퀴즈 패치가 이미 들어있으면 그대로 유지됨(문구만 건드림)
cj.write_text(s, encoding="utf-8")

# ── 2) index.html 최적화 ─────────────────────────────────────────
ih = target / "index.html"
h = ih.read_text(encoding="utf-8")
for old, new in [
    # 내장 서버(월드 생성/청크 계산)를 별도 스레드(워커)에서 돌려 화면이 끊기지 않게
    ("singleThreadMode: true", "singleThreadMode: false"),
    ("checkRelaysForUpdates: true", "checkRelaysForUpdates: false"),
    ("allowFNAWSkins: false,", "allowFNAWSkins: false,"),
]:
    h = h.replace(old, new)
if "allowVoiceClient" not in h:
    h = re.sub(r"(singleThreadMode: (?:true|false),)", r"\1\n\t\t\t\t\tallowVoiceClient: false,\n\t\t\t\t\tallowFNAWSkins: false,", h, count=1)
shutil.copy(root / "lowspec.js", target / "lowspec.js")
if (root / "assets-lunar.epk").exists():
    shutil.copy(root / "assets-lunar.epk", target / "assets.epk")
    print("적용: Lunar 리소스팩/배경 내장 assets.epk")
for _n in ("quiz-bank.js", "timed-quiz.js", "craft-quiz.js"):
    if (root / _n).exists():
        shutil.copy(root / _n, target / _n)
for _n, _anchor in (("quiz-bank.js", '<script type="text/javascript" src="craft-quiz.js'),
                    ("timed-quiz.js", '<script type="text/javascript" src="classes.js')):
    if _n not in h and _anchor in h:
        h = h.replace(_anchor, '<script type="text/javascript" src="%s?v=1"></script>\n\t' % _n + _anchor, 1)
if "lowspec.js" not in h:
    h = h.replace('<script type="text/javascript" src="jaewon-boot.js',
                  '<script type="text/javascript" src="lowspec.js?v=8"></script>\n\t<script type="text/javascript" src="jaewon-boot.js', 1)
h = re.sub(r'classes\.js\?v=\d+', 'classes.js?v=30', h)
h = re.sub(r'lowspec\.js\?v=\d+', 'lowspec.js?v=8', h)
ih.write_text(h, encoding="utf-8")
print("index.html / lowspec.js 적용 완료")


# ── 3) 한국어 번역 보강 (lang/ko_kr.lang 에 없는 키 채우기) ─────────────
extra = root / "ko_extra.lang"
lang = target / "lang" / "ko_kr.lang"
if extra.exists() and lang.exists():
    base = lang.read_text(encoding="utf-8")
    have = {l.split("=", 1)[0] for l in base.splitlines() if "=" in l}
    fixes = {  # 영어로 남아 있던 기존 항목
        "disconnect.endOfStream": "스트림이 끝났어요",
        "disconnect.overflow": "버퍼 오버플로",
        "selectServer.defaultName": "마인크래프트 서버",
    }
    out, added = [], 0
    for l in base.splitlines():
        k = l.split("=", 1)[0]
        out.append(k + "=" + fixes[k] if k in fixes else l)
    for l in extra.read_text(encoding="utf-8").splitlines():
        if "=" in l and l.split("=", 1)[0] not in have:
            out.append(l); added += 1
    lang.write_text("\n".join(out) + "\n", encoding="utf-8")
    print("한국어 번역 %d줄 추가" % added)

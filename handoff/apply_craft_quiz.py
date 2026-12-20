#!/usr/bin/env python3
"""eaglymc-chromebook(1.20 저사양)에 '제작대 영어 퀴즈'를 적용합니다.
사용법: 저장소 루트에서  python apply_craft_quiz.py  (craft-quiz.js 를 같은 폴더에 두세요)"""
import re, shutil, sys, pathlib

root = pathlib.Path(__file__).resolve().parent
target = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else root / "eaglymc-chromebook"
if not (target / "classes.js").exists():
    sys.exit("eaglymc-chromebook 폴더를 찾지 못했습니다: %s" % target)

src_js = root / "craft-quiz.js"
if not src_js.exists():
    sys.exit("craft-quiz.js 가 같은 폴더에 필요합니다")
shutil.copy(src_js, target / "craft-quiz.js")

# 1) classes.js — SlotCrafting 에 canTakeStack(ba5) 재정의 추가 (제작대 3x3 일 때만 퀴즈)
cj = target / "classes.js"
s = cj.read_text(encoding="utf-8")
if "__craftQuizGate" in s:
    print("classes.js: 이미 적용됨")
else:
    old = 'BH0,"SlotCrafting",41,I7,[],0,3,[0,0,0],0,["qu",G_V(FEf),"cfu",G_V(CRH),"cqX",G_W(Fer),"bBg",G_W(Epu)]'
    new = ('BH0,"SlotCrafting",41,I7,[],0,3,[0,0,0],0,["qu",G_V(FEf),"cfu",G_V(CRH),"cqX",G_W(Fer),"bBg",G_W(Epu),'
           '"ba5",function(b){var t=this.nA,w=0,k;for(k in t){if(t[k] instanceof A9n){w=1;break;}}'
           'return(w&&typeof window!=="undefined"&&window.__craftQuizGate)?window.__craftQuizGate():1;}]')
    if s.count(old) != 1:
        sys.exit("classes.js 에서 SlotCrafting 정의를 정확히 1곳 찾지 못했습니다 (%d)" % s.count(old))
    cj.write_text(s.replace(old, new), encoding="utf-8")
    print("classes.js 패치 완료")

# 2) index.html — 스크립트 추가 + 캐시 버전 올리기
ih = target / "index.html"
h = ih.read_text(encoding="utf-8")
if "craft-quiz.js" not in h:
    h = h.replace('<script type="text/javascript" src="classes.js?v=22"></script>',
                  '<script type="text/javascript" src="craft-quiz.js?v=1"></script>\n\t<script type="text/javascript" src="classes.js?v=23"></script>')
    ih.write_text(h, encoding="utf-8")
    print("index.html 패치 완료")
else:
    print("index.html: 이미 적용됨")

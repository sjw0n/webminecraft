# shinjaewon Minecraft — 인수인계 요약 (2026-12-04)

## 프로젝트
- 저장소: `jaewondeveloper/webminecraft`, 폴더 `eaglymc-chromebook/` ("1.20 저사양", 크롬북용). Eaglercraft 1.8.8 기반, TeaVM이 만든 난독화된 `classes.js`(~14MB)를 문자열 치환으로 직접 패치함.
- 패치 도구: `apply_shinjaewon.py <폴더>` (멱등), `apply_craft_quiz.py`. `lowspec.js`/`craft-quiz.js`/`quiz-bank.js`/`timed-quiz.js`는 따로 복사됨.
- 작업 폴더(샌드박스, 사라질 수 있음): `/home/claude/work`, 저장소 클론 `/home/claude/repo/webminecraft/eaglymc-chromebook`(커밋/푸시 안 됨).

## 지금 빌드(1.20 저사양)에 이미 들어간 것 (zip 전달 완료: shinjaewon-minecraft-full.zip)
- 이름 shinjaewon 변경, 한국어 번역, FPS+좌표 HUD(둥근 반투명 상자), "최적화하는 중..." 로딩, 노란 호버 제거, 음악 끔(비/동물/블록 소리 유지)
- 청크 로딩 쓰로틀(`__shBegin/__shStop`), 화질 수동 설정 패널("⚙ 화질", 오른쪽 아래), CREDITS.txt 버튼/흰 로고 화면 제거
- 제작대 3x3 영어퀴즈(`craft-quiz.js`, 결과칸 canTakeStack 훅; 워커에서 `window` 없음 오류 → `typeof window` 가드로 수정)
- 더블클릭 모으기(PICKUP_ALL)가 제작칸/결과칸을 건드리지 않게 수정(EAH case 110)
- 40초마다 오른쪽 가운데 영어 퀴즈(객관식+주관식, `quiz-bank.js` 문제은행 = 첨부 PDF Lesson 7/8), 보상은 `/give`(Dy$ 훅 case 9020, `ChQ(player,$rt_str(r))`); 새 월드는 치트 허용
- 상시 야간투시(F67 라이트맵 `h=1`, E6a null 가드), 첨부 리소스팩 + Lunar 파노라마를 `assets.epk`에 합침(EPK v2.0: gzip 'G' + 끝에 `:::YEE:>`, 항목 `FILE+len+name+len(data+5)+crc+data+":>"`)
- index.html 버전: classes.js?v=30, lowspec.js?v=8, timed-quiz.js?v=2, craft-quiz.js?v=2, jaewon-boot.js?v=26

## 새 작업: Eaglercraft 26.2(공식, 26.3은 온라인 전용·오프라인 zip 없음)로 교체
- 사용자가 올린 `eaglercraft-26_2-87615977-8e6e6c04.zip` = 단일 HTML(76.8MB) `eaglercraft-26.2-87615977.html`.
- 구조(모두 `<script type="application/octet-stream" id=...>` base64):
  - `eag-inline-decoder`(brotli용 wasm), `eag-inline-wasm-br`(클라이언트 WASM-GC 110MB, brotli), `eag-inline-mesh-wasm-br`(15MB), `eag-inline-server-wasm-br`(싱글플레이 서버 42MB), `eag-inline-terrain-wasm-br`(2.8MB), `eag-inline-assets-br`(EPK 15.6MB), `eag-inline-sounds`(EPK 26MB, 비압축)
  - 압축 해제: `pip install brotli`, base64 디코드 후 `brotli.decompress`. 결과를 `/tmp/x262/*.bin`(wasm-br.bin, server-wasm-br.bin 등)에 풀어 둠(샌드박스, 재생성 가능).
  - assets EPK: 헤더 뒤 8바이트 시간+4바이트 파일수+압축종류 `'0'`(비압축), HEAD 3개(file-type, world-name, world-owner) + FILE 19511개 + `END$:::YEE:>`. 파서 `epk2.py`.
- 에셋(수정 가능): `assets/minecraft/lang/en_us.json`(8530키, ko_kr 없음, pack.mcmeta에 en_us/zh_cn만), `shaders/core/lightmap.fsh`, 파노라마 텍스처 등.
- WASM-GC 코드는 아직 건드리지 않음(wasm-tools/wabt 같은 도구 없음, 사용자가 Claude Code에서 진행 예정). 이 빌드엔 제 JS 훅(`window.__sh*`)이 없음.
- `build26.py`(만들어서 실행 완료 → `shinjaewon-26.2.html`, 77.7MB 생성, **게임에서 실행 테스트는 아직 안 함**):
  1. en_us.json 값을 한국어로 덮어씀(`ko26.py`, 398개 중 377개 키 적용 — 주요 화면 위주, 나머지는 영어)
  2. lightmap.fsh 야간투시 상시 적용(`vec3 nightVisionColor = vec3(0.8);`) — 시각 확인 필요
  3. Lunar 파노라마 6장 + 팩 texts 교체
  4. EPK 재조립 → brotli(q9) → HTML의 assets 블록 교체, `<title>` 변경
  5. `quiz-bank.js` + `timed-quiz26.js`를 HTML 인라인 주입(포인터 잠금 중 40초 퀴즈, 보상은 키 이벤트로 `t`+`/give ...`+Enter 시뮬레이션 — **이게 게임에서 먹히는지 미검증**)
- 기본 실행 확인: 헤드리스 크롬(swiftshader)에서 원본 26.2는 타이틀/프로필 화면까지 뜸. 프로필 화면 "Done"(640,617) → "Default Username Detected" → "Continue Anyway"(640,575) 순.

## 남은 일 / 한계
1. `shinjaewon-26.2.html` 실제 부팅·한국어·야간투시·파노라마 확인(브라우저/헤드리스).
2. 퀴즈 보상 키 시뮬레이션 동작 확인(안 되면 WASM에서 채팅 전송 함수를 후킹하거나 직접 /give 실행 경로 찾기).
3. WASM-GC 패치로 가능한 것: 더블클릭 수정, 제작대 퀴즈 게이트, 치트 기본 허용, 네이티브 HUD(FPS/좌표), 청크 쓰로틀 — 모두 wasm 바이너리 분석 필요(110MB 클라이언트 + 42MB 서버 wasm).
4. 성능: 26.2는 클라이언트 wasm만 110MB(압축 15MB)라 크롬북에서 현재 1.20 저사양 빌드보다 훨씬 무거울 수 있음(사용자에게 고지함).
5. 한국어는 부분 번역(블록/아이템/자막/명령어 등 대부분 영어). 필요 시 ko_kr 전체 번역 추가.
6. ramdiskMode(월드 저장 안 됨)는 1.20 빌드 설정 — 26.2는 별도.

## 사용자 선호
- 한국어로 답변, HTML을 게시하면 다운로드 가능한 파일도 함께 제공.

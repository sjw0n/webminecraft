> 이 저장소(`source` 브랜치)에서는 문서의 `E:\webcraft\work26` 이 저장소 폴더를 뜻합니다. 처음 빌드는 **README.md** 순서대로 하세요(`python tools/prepare.py` → `python tools/build.py`).

# CLAUDE.md — 웹 마크(Eaglercraft 26.2) 학교 빌드 작업 안내

이 폴더(`E:\webcraft\work26`)는 **Eaglercraft 26.2 WASM-GC 단일 HTML 빌드**를 한국 중학교 크롬북용으로 고친 프로젝트입니다.
이 문서는 다른 사람(또는 다른 Claude)이 이어서 작업할 때 필요한 정보를 모았습니다. **작업 전에 끝까지 읽으세요.**

---

## 0. 반드시 지킬 것 (먼저 읽기)

### 0-1. ⚠ 멀티플레이(LAN): 지금은 동작하지만 **보완이 필요할 수 있음** — 사용자에게 꼭 알릴 것
> 상태 요약: 사용자가 **크롬북끼리 LAN 연결에 성공**했다고 보고했습니다(다시 동작함). 다만 아래 한계가 있어 **보완이 필요할 수 있습니다**: ① 윈도우 PC 호스트 + 폰 손님 조합은 연결 실패(원인 미확정) ② 손님 2명 이상·학교 와이파이에서는 미검증 ③ TURN(중계)을 쓰지 않아 직접 연결이 막힌 네트워크에서는 안 됨 ④ "LAN을 끄면 호스트도 튕김" 미해결. 작업할 때는 "되는 환경/안 되는 환경/미검증"을 구분해서 사용자에게 알리세요.
- **최신 상태(사용자 보고): 크롬북끼리는 LAN 연결이 됩니다.** 안 되던 조합은 호스트=윈도우 PC(Edge) + 손님=안드로이드 폰이었고, 원인은 코드가 아니라 그 PC/폰 네트워크(UDP 직접 연결 차단: 방화벽·Tailscale·공유기 등)일 가능성이 큽니다(미확정). **손님 2명 이상은 아직 시험한 적이 없고**, 호스트가 느려지는 한계도 있습니다. 아래 "고지 의무"는 그대로 유지하세요(되는 환경과 안 되는 환경을 구분해서 알릴 것).
- (이전 상황) **LAN(코드 8자리) 멀티플레이는 윈도우 PC 호스트 + 폰 손님 조합에서 연결에 성공한 적이 없습니다.** 이 사실을 **작업을 시작할 때와 끝낼 때 사용자에게 분명히 알리세요.** "고쳤다/된다"고 말하려면 **실제 호스트 기기와 손님 기기 두 대로 접속까지 해 본 결과**가 있어야 합니다. 시험용 가짜 호스트로만 확인한 것은 "시험 환경에서만 확인"이라고 정확히 적으세요.
- 지금까지 알아낸 것
  - 코드 주고받기(PeerJS 중개)와 연결 정보 교환은 **정상**입니다. 호스트 로그에 "손님 접속 신호 → 게임 패킷 4 → 손님에게 전달 → 손님 패킷 3 → 호스트 패킷 3"까지 보입니다.
  - 그 뒤 기기끼리 **직접 연결(UDP, WebRTC ICE)이 `checking`에서 멈췄다가 약 15초 뒤 `disconnected`** 됩니다. 호스트(윈도우 PC)와 손님(폰)이 같은 와이파이인데도 그렇습니다(ping은 통함).
  - 의심 원인: 호스트 PC 윈도우 방화벽에서 Edge UDP 수신 허용 규칙 없음, Tailscale/가상 어댑터 간섭, 공유기/폰의 UDP 차단. **확정하지 못했습니다.**
  - 예전에 연결에 성공했던 것은 **Cloudflare TURN(중계)** 을 거쳤을 때뿐이었습니다. **사용자가 "TURN은 유료이고 내 계정/내 것을 절대 거쳐가면 안 된다"고 해서 TURN은 쓰지 않기로 했습니다.** 게임 쪽 TURN 코드는 `scripts/shinjaewon-lan26.js`의 `TURN_URL = ""`로 꺼져 있습니다. 사용자 허락 없이 다시 켜지 마세요(요금 발생: 월 1,000GB 무료 후 GB당 $0.05).
- "랜 서버를 끄면 호스트(나)도 튕긴다"는 버그도 **원인을 찾지 못했습니다**(월드를 헤드리스에서 만들 수 없어 재현 실패).
- 안정적인 대안은 jdmc 전용 서버 접속입니다(현재 서버는 꺼져 있음, 아래 7장).
- 디버그: 페이지 주소 끝에 `?landebug`를 붙이면 호스트/손님 화면 왼쪽 아래에 연결 과정이 **시:분:초**로 표시됩니다(예전에 "분:초"로 잘못 읽은 적이 있어 시:분:초로 고쳤습니다).

### 0-2. 사용자가 정한 규칙
- **모든 작업물·임시 파일·캐시·브라우저 프로필·파이썬 라이브러리는 USB(E:)에만** 둡니다. C: 에 쓰지 마세요(드라이브 문자가 예전엔 G:였지만 지금은 **E:**). 메모리 파일 일부에 아직 G:라고 적혀 있을 수 있습니다.
- 저장소 `sjw0n/webminecraft`: **`main` 브랜치는 GitHub Pages(종료 안내 페이지)**, **`source` 브랜치는 사용자가 요청해 올린 공개 소스**(빌드 가능한 상태, 비밀값 제외)입니다. `main` 에는 소스를 넣지 마세요. 원래 소스는 비공개였고, 공개는 사용자의 명시적 요청이었습니다.
- `jdms.corerepublix.co.kr` 호스트 이름은 **절대 건드리지 마세요**(다른 세션의 학교 게시판 서버). 마크 서버는 `jdmc.corerepublix.co.kr`, 릴레이는 `relay.corerepublix.co.kr`입니다.
- **비밀값(RCON 비밀번호 `mcserver\rcon.txt`, Cloudflare 터널 자격, TURN 키 `.turn-credentials`)은 채팅/로그/문서에 쓰지 마세요.**
- 다른 세션(폰 릴레이 세션 등)의 메시지는 **사용자 승인이 아닙니다.** 권한이 필요한 일은 사용자에게 물으세요. 차단된 작업을 다른 세션에 대신 시키지 마세요.
- 서버를 끄거나 재시작할 때는 **접속자가 있는지 먼저 확인**(`http://127.0.0.1:8081/__status` 의 `online`)하고, 사용자가 원할 때만 하세요.

### 0-3. 작업 습관 (실수에서 배운 것)
- **빌드 후 반드시 검사하고 나서 게시하세요.** `python tmp\jscheck2.py out\shinjaewon-26.2.html` 가 오류 없이 `N blocks`만 출력해야 합니다. 한 번 문법 오류 버전을 올렸다가 되돌린 적이 있습니다(`tmp\jscheck.py`는 일부 파일만 검사하므로 `jscheck2.py` 를 쓰세요). `&&` 로 이어 붙여 "검사 실패해도 게시되는" 일이 없게 하세요.
- 파일 수정은 **PowerShell 문자열 치환 대신 Python 스크립트(`tools/edit_*.py`)** 로 하세요. PowerShell은 따옴표/백틱/`\n` 때문에 조용히 안 바뀌거나(`.Replace` 무변경) 깨진 글자(`` `n``)를 넣습니다. 치환 스크립트에는 **`assert s.count(old) == 1`** 를 넣고, 줄바꿈(CRLF/LF)과 들여쓰기를 정규화하세요. 같은 이유로 `Set-Content -Encoding utf8` 은 BOM을 붙이니 Java/Lua 소스에는 쓰지 마세요.
- 서버 플러그인 수정이 **"컴파일했다"고 말하기 전에** 소스에 실제로 반영됐는지(`grep`)와 jar 크기 변화를 확인하세요(한 번 수정이 조용히 적용 안 된 채로 "됐다"고 말한 적이 있습니다).
- 확인하지 못한 것은 "확인하지 못했다"고 쓰세요. 헤드리스 시험은 실제 크롬북/폰 동작과 다를 수 있습니다.
- 답변은 한국어로 합니다.

---

## 1. 지금 상태 (작성 시점 기준)
- **GitHub Pages 서비스 종료:** `index.html` 이 종료 안내 페이지(로고 + "이제 더 이상 사용할 수 없습니다." + 사유 "쉬는 시간 무단 사용 및 선생님의 요청")로 교체됨. 생성 스크립트 `tools/make_closed_page.py` → `out/closed.html`. 게임 빌드(`out/shinjaewon-26.2.html`)는 이 PC에 보존, GitHub 커밋 기록에도 이전 버전이 남아 있음(저장소가 공개면 기록으로 받아 볼 수 있음).
- **jdmc 마크 서버: 꺼져 있음.** 감시 프로그램(supervisor)도 꺼 둠. PC를 다시 켜서 로그인하면 시작 폴더의 `JDMS-MC-Server.vbs` 때문에 **자동으로 다시 켜짐**(끄고 싶으면 그 파일을 삭제/이동).
- 학교 시간표 잠금(쉬는 시간 차단)은 **모든 곳에서 꺼 둠**(사용자 요청). 게임 `gate26.js`의 `ENABLED=false`, 서버 플러그인 `blocked()`는 항상 false, 폰 릴레이 `school_blocked()`도 항상 false.
- 지역(IP) 차단 장치는 있으나 `BLOCKED_IPS = []`(비어 있음). 와이파이 이름(SSID)은 웹페이지가 읽을 수 없어서 공인 IP로만 막을 수 있음(주소 끝에 `?myip`).

## 2. 폴더 지도 (`E:\webcraft\work26`)
| 경로 | 설명 |
|---|---|
| `original-26.2.html` | 원본 Eaglercraft 26.2 단일 HTML (수정하지 않음) |
| `extracted/`, `assets_tree/`, `assets_extra/` | 원본에서 풀어낸 에셋 / 수정 가능한 에셋 트리 / 로고·폰트 등 추가 에셋 |
| `handoff/` | 한글화(`ko26.py`, `ko26_extra3.py`), 문제 데이터 원본(`quiz-bank.js`) 등 |
| `scripts/` | 게임에 주입하는 JS (아래 4장), `scripts/mod/` 는 Lua 모드, `scripts/rewards.json` 보상표 |
| `tools/` | `build.py`(마스터 빌더), `mkmod.py`(모드 zip), `patch_wasm.py`, 그리고 수정 이력용 `edit_*.py` 스크립트 다수 |
| `vendor/` | `qrcode.js`(MIT), `jsQR.js`(Apache-2.0) — QR 연결용, 빌드에 인라인 |
| `out/` | 빌드 결과 `shinjaewon-26.2.html`(약 83MB), `closed.html` |
| `tmp/` | 시험 스크립트(`jscheck2.py`, `errscan.py`, `luacheck.py`, `guesttest*.py`, `lantest*.py` …) |
| `pylibs/` | 파이썬 라이브러리(playwright, lupa, brotli …) — C: 가 아니라 여기에 설치 |
| `relay_dl/relay_lean.py` | 폰에서 도는 EaglerSP 릴레이(지금은 신호 중계에 쓰지 않음) |
| `lua_api/` | Zeus 모드 API 탐색 기록 |
| 그 밖 | `E:\webcraft\mcserver`(서버), `E:\webcraft\publish_site`(GitHub 저장소 작업 복사본), `E:\webcraft\tools\git`(포터블 git) |

## 3. 빌드·시험 방법
```powershell
cd E:\webcraft\work26
$env:PYTHONIOENCODING='utf-8'
python tools\build.py                      # → out\shinjaewon-26.2.html (약 83MB)
python tmp\luacheck.py                     # 모드 Lua 문법 + 문제 은행 검사 (OK, (VOCAB수, CLOZE수, ADV수, SUB2수, 오류목록))
python tmp\jscheck2.py out\shinjaewon-26.2.html   # 주입된 모든 inline script 문법 검사 → "N blocks"
python tmp\errscan.py                      # 헤드리스로 45초 로드해 JS/모드 오류 수집 (PAGE ERRORS 0, CONSOLE 0 이어야 함)
```
- 헤드리스 브라우저: Playwright + Edge(`C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`), 인자 `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader`, 새 프로필 폴더는 `tmp\edgeprof_*`(USB). 부팅: 이름 입력창에 입력 후 "플레이" 클릭 → 약 5초 뒤 타이틀. 타이틀 좌표(1280x720): 싱글 (640,354), 멀티 (640,426), 주의 화면 "Proceed" (400,563), "Direct Connection" (638,594).
- **월드 만들기는 헤드리스에서 끝까지 진행되지 않았습니다**(그래서 인게임 동작은 직접 못 봄).
- 빌드가 하는 일: 원본 HTML 에 `scripts/*.js` 를 `EXTRA_JS` 순서대로 `<script>` 로 주입, 모드 zip 내장(`@MODZIP`), 로고/폰트 base64 삽입, `<meta charset>` 를 맨 앞에 두는 스플래시 주입, 한글화/로고 교체/WASM 문자열 패치, 부팅 게이트(`__shSchedGate`/`__shGate`) 삽입.
- **테스트용 환경변수(`SHIN_QUIZ_PERIOD`, `SHIN_TESTKEYS`, `SHIN_UNLOCK`, `SHIN_PROBE`, `SHIN_FPS_LOW`)는 배포 빌드에서 반드시 비워 둘 것.**

## 4. 게임에 주입되는 스크립트 (`scripts/`)
`build.py` 의 `EXTRA_JS` 순서: `gate26` → `lan26` → `vendor/qrcode.js` → `vendor/jsQR.js` → `qr26` → `mpdlg26` → `options26` → `@MODZIP` → `modinstall26` → `@INTRO`(intro26) → `quizui26` → `touch26`.
- `shinjaewon-gate26.js` — 부팅 전 잠금(시간표/지역). `ENABLED=false`, `BLOCKED_IPS`, `?myip`.
- `shinjaewon-lan26.js` — **LAN 연결 핵심.** `WebSocket` 을 가짜로 바꿔 `wss://…relay…` 주소로 가는 접속을 `FakeRelay` 로 처리. 8자리 코드를 만들고, 신호(WebRTC 연결 정보)는 PeerJS 공개 중개(`wss://0.peerjs.com/peerjs?key=peerjs`)로 주고받음. 알아낸 규칙:
  - PeerJS 는 `type:"CANDIDATE"` 모양의 쪽지만 전달함(`payload.candidate.candidate` 에 글자를 담음).
  - 실제 게임 손님은 접속 직후 **자기 offer(0x04)** 를 먼저 보내고, 호스트 답장(0x04)을 받은 뒤 **자기 후보(0x03)** 를 보냄. 호스트 게임은 손님 후보를 받은 뒤 **자기 후보를 JSON 배열 하나로(0x03)** 보냄. 손님은 **자기 후보를 보낸 뒤에만** 호스트 후보(0x03)를 받을 수 있음(그 전에 주면 "Unexpected P2P signaling packet" 오류). 이 순서로 `_toGuest/_onBrokerGuest` 가 전달함.
  - 연결이 열리기 전에 쌓인 패킷이 접속 신호(join)보다 먼저 가서 버려지던 경쟁 문제를 고침(OPEN 시 join 먼저, 호스트는 모르는 손님의 pk 도 받아들임).
  - STUN 은 구글 2개, TURN 은 꺼짐. QR 연결은 중개 서비스가 막힐 때의 대체 수단.
  - `?landebug`, `LAN.dbg`, WebRTC 상태/후보 종류 로그.
- `shinjaewon-qr26.js` — QR 만들기/스캔(`BarcodeDetector` 또는 jsQR), "QR 연결" 버튼, 호스트 답장 QR 을 채팅창이 열릴 때 보여 주려는 도크(게임이 채팅 화면을 어떻게 알려 주는지 확인 못 함 → 실제 표시 여부 **미확인**).
- `shinjaewon-mpdlg26.js` — 멀티플레이의 "직접 연결"/"서버 추가" 화면을 **입력창 하나(코드 8자리 또는 wss:// 주소) + 연결/추가/취소** 로 대신함. 모드가 화면 위젯 위치(`SHIN_MP|…`)를 알려 주면 이 스크립트가 마우스 클릭/타자 이벤트를 게임 캔버스에 보냄. 입력 전에 칸을 지움(게임이 마지막 주소를 미리 채워 둠). 화면 판별은 엄격히(세 모드 버튼이 같은 줄에 있는 화면만).
- `shinjaewon-options26.js` — 기본 옵션(시야 16칸, 청크 빠르게, 자동점프 끔, 터치 UI 끔), 항상 PC 화면(터치 정보 숨김), 청크 처리 대기열(프레임이 느리면 처리량 감소), 눌린 키 해제, 마이크 허용 요청 아님(그건 lan26).
- `shinjaewon-quizui26.js` — 퀴즈 창(HTML). 4장 아래 5장 참고.
- `shinjaewon-touch26.js` — 모바일 오버레이는 꺼져 있음. 현재는 **웅크리기(Shift)+방패 자동 올리기**(메인손/보조손)와 일부 상태 파싱만 사용.
- `shinjaewon-intro26.js` — 첫 접속 이름/스킨 화면. `shinjaewon-modinstall26.js` — 모드 zip 자동 설치.
- (`shinjaewon-quiz26.js`, `world26` 등 옛 파일은 빌드에 안 들어가거나 참고용)

### 모드 ↔ 웹페이지 신호 (콘솔 로그 규약)
| 방향 | 형식 | 의미 |
|---|---|---|
| 모드→JS | `SHIN_SCREEN\|<종류>\|<제목>\|W\|H` | 화면이 열림 (종류: title/multiplayer/singleplayer/other/container/inventory/…) |
| 모드→JS | `SHIN_STATE\|world\|0/1`, `screen\|0/1`, `held\|<아이템>`, `off\|<보조손아이템>`, `quiz\|0/1` | 상태 |
| 모드→JS | `SHIN_MP\|<종류>\|<제목>\|W\|H\|[위젯JSON]` | 멀티플레이 화면 위젯 위치 |
| 모드→JS | `SHIN_QUIZ\|{"tag","text","opts":[...]}` / `SHIN_QUIZR\|ok\|보상` / `bad\|정답\|연속횟수` / `dead\|정답` | 퀴즈 표시/결과 |
| 모드→JS | `SHIN_CLICK x y W H` | 이 좌표를 클릭해 달라는 요청(options26) |
| JS→모드 | 캔버스에 합성 키 이벤트 | Z/X/C/V = 퀴즈 답 1~4, F10 = 월드 저장(`shin_save_close`) |

## 5. 퀴즈 (문제 모드)
### 5-1. 경로
- **모드 본체:** `scripts/mod/main.lua` (이름 "Shin English Quiz", id `shin_quiz`). 게임이 Lua 5.4 "Zeus" 모드 API(`on`, `hud`, `keys`, `commands`, `game`, `player`, `ui`, `chat`, `screens`)로 실행.
- **문제 은행:**
  - `handoff/quiz-bank.js` — `VOCAB`(단어), `CLOZE`(빈칸), `SUB`(쓰기) 원본(JS 배열). `tools/mkmod.py` 가 Lua 로 변환해 `--@@DATA@@` 자리에 넣음.
  - `scripts/mod/bank2.lua` — `ADV`(고급 문법 객관식), `SYN`, `SUB2`. `--@@BANK2@@` 자리에 들어감.
  - `scripts/mod/bank3.lua` — 수업 자료(Lesson 7/8) 추가분. `addAll(VOCAB|CLOZE|ADV|SUB2, {...})`. `--@@BANK3@@` 자리에 들어감. **문제를 추가할 때 가장 편한 파일.**
  - `scripts/rewards.json` — 보상표(아이템 id, 개수, 한글 이름) 24개. 앞 절반은 흔한 것, 뒤 절반은 귀한 것.
- **조립:** `tools/mkmod.py` 의 `build_zip()` 이 위를 합쳐 모드 zip 생성 → `build.py` 가 HTML 에 `window.__shModZip` 로 내장. (`PERIOD` 는 mkmod 가 `local PERIOD = 60 * 20` 줄을 바꿈)
- **서버 쪽:** `E:\webcraft\mcserver\plugin_src\src\kr\jdms\QuizReward.java` 가 보상표(같은 24개)를 **코드에 내장**하고 있어서, `rewards.json` 을 바꾸면 플러그인도 맞춰서 다시 컴파일해야 합니다.

### 5-2. 문제 추가하는 법
`scripts/mod/bank3.lua` 에 항목을 추가하세요(쉼표 주의).
```lua
-- 빈칸 객관식(CLOZE): { 문장(빈칸은 정확히 _____ 5개), 정답, { 오답 3개 } }
addAll(CLOZE, {
  { "She _____ to school every day.", "goes", { "go", "going", "gone" } },
})
-- 문법/고급 문법(ADV): 같은 모양. "Which sentence is correct?\n" 문제는 정답/오답이 문장 전체
addAll(ADV, {
  { "Which sentence is correct?\n", "It is not easy to learn a new language.", { "It is not easy learn a new language.", "It not is easy to learn a new language.", "It is not easy for learn a new language." } },
})
-- 단어(VOCAB): { 단어, 뜻, 영영풀이 }
addAll(VOCAB, { { "panic", "겁에 질려 어쩔 줄 모른다", "to suddenly feel so frightened and worried" } })
-- 쓰기(SUB2, 현재 출제에는 안 씀): { 한글 문장, "핵심단어, ...", { 정답 문장들 } }
```
- **규칙:** 오답은 **정확히 3개**, `CLOZE` 의 문장에는 `_____`(밑줄 5개)가 있어야 함. 긴 문장도 괜찮지만 보기가 너무 길면 화면에서 읽기 힘들 수 있음.
- 추가 후 `python tmp\luacheck.py` → `OK` 와 개수 튜플의 **마지막 값(오류 목록)이 빈 문자열**인지 확인. (이 검사는 `bank3.lua` 안의 CLOZE/ADV/SUB2 형식을 검사함. `bank2.lua`/`quiz-bank.js` 를 고쳤으면 직접 확인.)
- 다시 `python tools\build.py` 후 게시.

### 5-3. 출제 방식과 규칙(현재)
- `newCraftQuestion()` — **빈칸/문법 문제만** 낸다(50% `mcAdv`, 50% `mcCloze`). 단어/쓰기 문제는 현재 출제하지 않음(사용자 요청).
- **1분(`PERIOD = 60*20` 틱)마다** 화면 **가운데 창**(읽기 좋은 글꼴, `quizui26.js`)으로 문제가 뜸. 풀기 전에는 게임 조작이 막힘(마우스 해제). 열려 있는 상자/채팅 화면이 있으면 닫힌 뒤에 뜸.
- **정답:** 창이 바로 닫히고 보상(`giveReward`, 3연속 정답이면 보상 2개). **오답:** 정답을 3초 보여 주고 3초 뒤 다음 문제, 체력 **2.5칸(5) 감소하되 최소 반 칸(1)은 남김**. **6연속 오답이면 쓰러짐**(중간에 맞추면 초기화). 창에 "틀리면 체력이 깎인다" 주의 문구 표시.
- **푸는 동안 보호:** 싱글/LAN 호스트는 효과 명령(피해 무효·투명·주변 몬스터 둔화), 서버는 플러그인이 무적 + 몬스터 목표 해제(최대 2분). 오답 시 보호를 먼저 풀고 피해를 줌.
- **서버에서의 신호(채팅 `!shin <id> <6자리토큰>`, 플러그인이 가로채 채팅에 안 보임):** id `1~24` 보상 지급, `9001` 오답 피해, `9002` 보호 시작, `9003` 보호 끝, `9004` 6연속 오답 쓰러짐. 토큰은 `이름:id:shinjaewon-quiz` 의 해시(모드 `token()` 과 플러그인 `token()` 이 같아야 함). 10초에 2번까지 제한.
- 퀴즈 창이 뜨는 동안 `Z X C V`/`1~4` 로도 답할 수 있음.

## 6. 그 밖의 모드 기능 (`main.lua`)
방패 자동 올리기(보조손 포함), 1분마다 `save-all`(싱글), 공허 구조(Y<-80 → 위로), 크리에이티브 차단, 월드 만들기 화면의 게임모드/치트/규칙 버튼 잠금(`LOCK`), 적응형 시야 거리(FPS가 낮으면 줄임, 바닥 3), 프로필 화면 자동 완료, F10 저장(`shin_save_close`), 좌표 HUD. `LAG_RULES` 로 월드 입장 5초 뒤 가벼운 게임규칙 적용. **`on("screen_close")` 안에서 화면 정보 변수를 지우면 새 화면 정보를 잃는 문제가 있었음**(멀티플레이 위젯 보고에서 겪음).

## 7. 서버 (`E:\webcraft\mcserver`)
- Paper 26.2 build 135 + EaglerXPaper(v1.1.1-Stable2) + ViaVersion/ViaBackwards 5.13.0 + Chunky + 자체 플러그인 `JdmsQuizReward.jar`. Java 25(포터블 `jdk\`), `online-mode=false`(닉네임 위조 가능), 포트 25565(127.0.0.1), RCON 25575(로컬만).
- 도메인 `jdmc.corerepublix.co.kr` → Cloudflare 터널(`cf\`, 터널 이름 `jdmc-mc`) → `status_proxy.py`(8081): WebSocket 은 서버로 중계, 일반 접속은 상태 페이지(초록/빨강 + 접속 N명), `/__status`(JSON), `/__time`(JSON `{ms}`).
- `supervisor.ps1`: 30초마다 java/cloudflared/status_proxy 가 꺼져 있으면 다시 켬. **서버를 정말 끄려면 supervisor(powershell) 를 먼저 끄세요.** 시작 폴더 `...\Startup\JDMS-MC-Server.vbs` 가 로그인 때 supervisor 를 숨김 실행.
- RCON 도구: `python rcon.py "명령" ...`. **인자 없이 실행하면 안 됨**(저장 후 `stop` 을 보내는 용도로 쓰던 도구이니 명령을 꼭 넘길 것).
- 월드: 현재 맵 `world_village`(마을 근처 스폰 396,66,-1080, `respawn_radius 3`), **예전 맵 `world` 폴더는 저장만 해 둠**(`level-name` 으로 전환). 맵을 바꿀 땐 `server.properties` 의 `level-name` 변경 → 서버 저장 후 재시작.
- 설정 메모: `view-distance 12`, `simulation-distance 6`, `bukkit.yml autosave 1200`, `paper-world-defaults.yml auto-save-interval 600`, `paper-global.yml player-max-chunk-send-rate 100`, java `-Xms2G -Xmx4G`(가용 메모리가 부족하면 `-Xms4G`/AlwaysPreTouch 가 실패한 적 있음).
- **플러그인 수정/컴파일** (`E:\webcraft\mcserver\plugin_src`): 소스 `src\kr\jdms\QuizReward.java`(UTF-8 **BOM 없이**), `lib\paper-api.jar` + `libraries\` 를 클래스패스로 `jdk\jdk-25.0.5.1+2\bin\javac.exe -encoding UTF-8 -cp ... -d out src\kr\jdms\QuizReward.java`, `out\` 에서 `jar cf ..\JdmsQuizReward.new.jar plugin.yml kr`. 실행 중에는 `plugins\JdmsQuizReward.jar` 를 덮어쓸 수 없으므로 **서버 정지 직후(supervisor 가 켜져 있으면 30초 안에) 복사**하거나 supervisor 를 먼저 끄고 교체.
- 플러그인 기능: 보상 지급(`!shin`), 퀴즈 보호/오답 피해/쓰러짐(9001~9004), 접속자 정보 30초마다 저장, 공허 구조, 청크 대기(주변 청크가 전달되기 전엔 중력 끔), (꺼진) 시간표 잠금.

## 8. 폰 릴레이 (`relay_dl/relay_lean.py`, 다른 세션이 폰에서 운영)
- EaglerSP 릴레이(websockets). 코드 길이 8(`--code-length 8`), `relay.corerepublix.co.kr`. **현재 게임은 신호 중계에 이 릴레이를 쓰지 않음**(PeerJS 사용). 시간표 잠금은 `school_blocked()` 가 항상 False. TURN 자격은 폰의 `.turn-credentials`(600 권한)에 있음 — 열어 보거나 출력하지 말 것. TURN 인증 주소(`/turn`) 추가 요청은 **사용자가 비용 때문에 취소**했음.

## 9. 게시(GitHub)
```powershell
$env:Path="E:\webcraft\tools\git\cmd;"+$env:Path
cd E:\webcraft\publish_site          # 저장소 sjw0n/webminecraft (git 로그인: GCM, 계정 sjw0n)
# 게임 복구 시: Copy-Item E:\webcraft\work26\out\shinjaewon-26.2.html index.html -Force
git add index.html; git commit -m "메시지"; git push
```
- 추적 파일: `index.html`, `.nojekyll`, `README.md`, (`CNAME`). **소스(scripts, tools 등)는 절대 추가하지 않음.**
- 커밋 메시지 끝에 `Co-Authored-By: ...` 규칙 등은 세션의 시스템 안내를 따를 것.

## 10. 아직 모르는 것 / 미확인 (고지 대상)
- **LAN 멀티플레이 연결 실패(0-1장)**, "LAN 끄면 호스트도 튕김".
- 아이템이 안 주워짐/음식이 안 먹어짐/구조물이 사라짐/스페이스 안 눌렀는데 점프 — 원인 미확정. 청크 대기열 순서 유지·프레임 느릴 때 처리량 감소, 자동점프 끄기 등을 적용했으나 **실제 크롬북에서 효과 미확인**.
- QR 연결(스캔/채팅 도크), 서버 연결 입력창의 "내 맵에서 나오면 창이 뜨는 오류" 수정 효과, 서버의 퀴즈 보호/6연속 쓰러짐 — **헤드리스/코드 수준 확인만** 되었고 실제 사용자 환경 확인 전.
- 사용자 환경 메모: 호스트 = 윈도우 PC(Edge, Tailscale 설치됨), 손님 = 안드로이드 폰(삼성 인터넷 계열). 학교 크롬북 대상 서비스였음.

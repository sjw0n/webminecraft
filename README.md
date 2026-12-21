# 웹 마크 26.2 학교 빌드 (소스)

Eaglercraft 26.2 WASM-GC 단일 HTML 빌드를 한국 학교용으로 고친 프로젝트의 **소스**입니다.
(서비스 자체는 종료되었습니다. 이 브랜치는 다시 만들어 빌드할 수 있게 올린 소스입니다.)

## 빌드 방법 (Windows)
1. Python 3.12 설치 후 `pip install -r requirements.txt` (또는 `pip install --target pylibs -r requirements.txt` 로 이 폴더의 `pylibs/` 에 설치 — 스크립트가 `pylibs/` 를 먼저 찾습니다).
2. **한 번만:** `python tools/prepare.py` — `original-26.2.html` 에서 `extracted/`, `assets_tree/` 를 만듭니다.
3. `python tools/build.py` — 결과 `out/shinjaewon-26.2.html` (약 80MB, 단일 HTML 파일).
4. 검사: `python check/luacheck.py`(모드 Lua/문제 은행), `python check/jscheck2.py out/shinjaewon-26.2.html`(주입된 JS 문법), `python check/errscan.py`(헤드리스 Edge 로 로드해 오류 수집, Edge 필요).

`original-26.2.html` 의 SHA-256: `7fb5e7c97be4511bf78d4cdfd4cb152fad83fc56b9689aa3664669b25db51bbd`

같은 입력으로 만든 빌드는 모드 zip 안의 파일 시간 정보를 빼면 바이트 단위로 같습니다(빌드 재현을 확인함).

## 폴더
- `scripts/` 게임에 주입하는 JS(`shinjaewon-*.js`)와 Lua 모드(`scripts/mod/`), 보상표 `rewards.json`
- `handoff/` 한글화(`ko26*.py`), 문제 은행 원본(`quiz-bank.js`), EPK 해석(`epk2.py`)
- `tools/` 빌드(`build.py`, `mkmod.py`, `patch_wasm.py`, `prepare.py`)
- `check/` 검사 스크립트, `vendor/` QR 라이브러리(MIT/Apache-2.0), `custom/`·`assets_extra/` 우리가 만든 에셋
- `relay_dl/` EaglerSP 릴레이(참고용), `server/` 서버 플러그인 소스와 운영 스크립트(비밀값 제외)
- `CLAUDE.md` 작업 안내(문제 추가 방법, 구조, **알려진 버그와 고지 의무** 포함)

## 알려진 문제
- **LAN(코드 8자리) 멀티플레이: 크롬북끼리는 연결에 성공했지만 보완이 필요할 수 있음.** 윈도우 PC 호스트 + 폰 손님 조합은 실패했고(원인 미확정), 손님 2명 이상과 학교 와이파이에서는 아직 검증하지 못했습니다. 자세한 내용은 `CLAUDE.md` 0-1장.

## 권리/라이선스
- 게임 본체/에셋은 Mojang/Microsoft 및 Eaglercraft 제작자의 것이며, 이 저장소의 `original-26.2.html` 은 변경하지 않은 입력 파일입니다. 이 저장소의 우리 코드(스크립트, 모드, 한글화)는 학교 프로젝트용입니다. `vendor/` 의 라이브러리는 각 파일의 라이선스를 따릅니다.

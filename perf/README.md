# 찜질중 성능 테스트 (테스트 전용, 운영과 분리)

`claude/perf-bench` 브랜치에서만 쓰는 도구입니다. **운영 코드(`scene.js`, `social.js`, `net.js` 등)는 수정하지 않았고, Supabase·DB에는 연결하지 않습니다.**
GitHub Pages는 `main`만 배포하므로 이 브랜치의 `perf/`는 운영 사이트(jjimjiljung.yullul.com)에 올라가지 않습니다.

| 구분 | 위치 | 무엇을 재나 |
| --- | --- | --- |
| 렌더링 테스트 | `perf/index.html` + `perf/bench.js` | 실제 방·실제 캐릭터·실제 길찾기로 가상 사용자 N명을 그려 FPS, 1% Low, Draw Calls, Triangles, JS Heap, CPU 시간 |
| 동시 접속 부하 테스트 | `perf/ws/server.mjs` + `perf/ws/load.mjs` | 렌더링 없이 WebSocket 가상 사용자 N명이 게임과 같은 `state` 메시지를 주고받을 때 전달률, 지연(p50/p95/p99), 서버 송신량·CPU·메모리 |

두 테스트는 완전히 분리되어 있습니다. 렌더링 테스트는 네트워크를 쓰지 않고, 부하 테스트는 화면을 그리지 않습니다.

## 1. 렌더링 테스트

### 실행
```bash
git checkout claude/perf-bench
python3 -m http.server 8123          # 저장소 루트에서
# PC:     http://127.0.0.1:8123/perf/
# 휴대폰: 같은 Wi-Fi에서 http://<PC의 IP>:8123/perf/
```
- **인원**: 10 / 30 / 50 / 100 / 150 / 200명. 기존 캐릭터(맨머리·양머리 몸 반반, 랜덤 옷)를 그대로 씁니다.
- **배치**: `중앙 휴게실 밀집`(모두 휴게실 안에서 돌아다님) / `찜질방 전체 분산`.
- **행동**: 실제 길찾기(`planPath`)로 걷고, 진행 방향으로 돌고, 도착하면 앉기·서기·눕기·손 흔들기(앉아서·누워서 포함)를 몇 초씩 하다 다시 걷습니다. 서로 부딪히지 않게 `avoidVisitors`를 씁니다.
- **버튼**:
  - `시작`: 선택한 인원·시간으로 한 번 측정해요.
  - `10→200 연속`: 6단계를 차례로 측정해요.
  - `10분 연속`: 선택한 인원으로 600초 동안 측정하고, 처음 1분과 마지막 1분 FPS를 비교해요.
  - `CSV`: 측정 결과를 내려받아요.
- **`모두 그림자`**: 모든 캐릭터가 실제 그림자를 드리우게 해요. 게임은 내 캐릭터만 그림자를 드리워요.
- **화면 표시**: 현재 FPS, 평균 FPS, 1% Low FPS, Draw Calls, Triangles, JS Heap(Chrome만), 경과 시간.
- **1% Low**: 가장 느린 1% 프레임 시간의 평균으로 계산해요(1000 / 평균 ms).
- **시작 직후 3초**: 셰이더 컴파일 때문에 끊기는 구간이라 측정에서 빼요.
- **CSV 내용**:
  - 기기 정보: GPU, DPR, 코어 수.
  - 단계별 요약: 평균·1% Low·p99 프레임, 업데이트/렌더 CPU ms, Draw Calls, Triangles, 첫/마지막 1분 FPS와 저하율, Heap, geometry/texture/program 수.
  - 초 단위 기록.
- **화면 없이 실행**: 주소에 옵션을 붙여요. 예: `?auto=sweep&seconds=20&mode=crowd`, `?auto=soak&n=50&seconds=600`, `?sizes=10,50`, `?shadows=1`, `?dpr=1`.

### 이 환경에서 잰 값 (참고용)
이 측정은 GPU가 없는 클라우드 컨테이너의 소프트웨어 렌더러(SwiftShader)로 잰 값입니다.
- **FPS 절대값은 실제 폰·PC와 전혀 다릅니다.** 인원에 따라 얼마나 늘어나는지만 보세요.
- **Triangles와 Draw Calls는 기기와 상관없이 같습니다.**
- **실제 아이폰·안드로이드·PC 측정은 아직 하지 않았습니다.** 위 방법으로 각 기기에서 측정한 뒤 CSV를 모아 주세요.

RESULTS_PLACEHOLDER

## 2. 동시 접속 부하 테스트 (WebSocket)

### 실행
```bash
cd perf/ws && npm install
node server.mjs 8787                          # 터미널 1: 로컬 중계 서버
node load.mjs --seconds 30 --out result.csv   # 터미널 2: 10→200명 단계별
```
- **`server.mjs`**: 게임이 Supabase Realtime에 요구하는 동작을 로컬에서 흉내 내요.
  - 공개 채널 1개를 둬요.
  - presence: 누가 들어오거나 나가면 전체 명단을 모두에게 보내요.
  - broadcast: 한 사람이 보낸 메시지를 나머지 모두에게 보내요.
- **`load.mjs`**: 가상 사용자마다 WebSocket을 하나씩 열어요.
  - 게임(`social.js`)과 같은 필드의 `state` 메시지를 보내요.
  - 보내는 간격은 걷는 중 200ms, 쉬는 중 2.5초예요. 걷는 사람 비율은 `--walking`(기본 0.6)로 정해요.
  - 받는 쪽이 지연과 전달률을 계산해요.
- **안전장치**: `load.mjs`는 `127.0.0.1`/`localhost`가 아니면 실행을 거부해요. 운영 Supabase 주소(`supabase.co`)는 항상 거부해요.

WS_PLACEHOLDER

## 3. 병목 지점

BOTTLENECK_PLACEHOLDER

## 4. 최적화 방안 (우선순위 순)

OPTIMIZE_PLACEHOLDER

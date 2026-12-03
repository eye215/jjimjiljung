# Popup Crowd Bench — 온라인 팝업 3D 렌더링 성능 검증 PoC

브랜드 온라인 팝업에 3D 캐릭터 100명 이상이 한 공간에 있을 때 모바일·PC 웹에서 얼마나 부드럽게 그려지는지 측정하는 독립 프로젝트입니다.
Three.js 0.170 + TypeScript + Vite로 만들었고, 서버나 DB 없이 브라우저만으로 동작합니다.

## 실행
```bash
npm install
npm run dev        # 개발 서버 (같은 Wi-Fi의 휴대폰에서 http://<PC IP>:5173 으로 접속)
npm run build      # 타입 검사 + dist/ 빌드 (base './' 라 어느 HTTPS 경로에 올려도 동작)
npm run preview    # dist/ 미리보기 (http://127.0.0.1:4173)
```
- **HTTPS 테스트 페이지(현재):** Claude 아티팩트에 `dist-artifact` 빌드를 올려 두었습니다. 링크는 공유 설정에 따라 열 수 있는 사람이 정해집니다.
- **아티팩트 빌드:** `VITE_INLINE_SAMPLES=1 vite build --outDir dist-artifact` 후 `node scripts/artifact.mjs dist-artifact`로 만듭니다. 아티팩트는 `.glb` 파일을 서빙하지 않아서, Meshy 샘플 2종을 스크립트 청크 안에 data URI로 넣고 고를 때만 불러옵니다(맨머리 약 4.1MB, 양머리 약 3.7MB).
- **GitHub Pages 배포:** 저장소에 올리면 `dist/`를 Pages에 배포하면 됩니다. Meshy 샘플도 포함됩니다.

## 기능
| 요구사항 | 구현 |
| --- | --- |
| 가상 사용자 1/10/30/50/100/150/200 | `테스트 › 캐릭터 수`. 같은 시드로 매번 같은 배치를 만들어 비교 가능 |
| 랜덤 배치, 자동 이동·방향 전환 | 광장 안 임의 목표로 걷고 진행 방향으로 회전, 도착하면 잠시 대기 후 다시 이동. 격자 기반 이웃 탐색으로 서로 밀어냄 (O(n)) |
| 대기·걷기 애니메이션 | idle↔walk 크로스페이드. GLB는 클립 이름으로 idle/walk(run) 자동 선택, idle이 없으면 기본 자세 |
| 밀집 테스트 | `밀집 모드`를 켜면 모두 한 지점(주황 원)으로 모임. 바닥 더블탭/더블클릭으로 지점 이동 |
| 카메라 | OrbitControls: 회전·확대·이동, 터치 지원 |
| 기본 저폴리곤 캐릭터 | 코드로 만든 스킨드 치비(뼈 11개, idle/walk 클립), 고품질·저품질 2단계. 캐릭터당 삼각형 수는 `모델` 탭에 표시 |
| GLB/GLTF 교체·업로드, Meshy 모델 | `모델` 탭에서 Meshy 치비 맨머리·양머리(사용자가 Meshy로 만든 찜질중 캐릭터, 4.6만·4만 정점) 선택, 또는 `GLB 업로드` |
| 스켈레톤·애니메이션 복제 | `SkeletonUtils.clone` + 캐릭터별 `AnimationMixer` |
| 의상·색상 랜덤 | 기본 캐릭터: 피부·머리·상의·하의·신발 색. GLB: 흰 옷 계열 텍셀만 캐릭터별 색으로 염색(셰이더) |
| LOD | 기준 거리보다 먼 캐릭터를 인스턴싱한 단순 인형 1개 draw call로 대체 |
| 그림자 | 켜면 모든 캐릭터·소품이 그림자를 드리움(2048 섀도맵) |
| 화면 밖 렌더링 제외 | 카메라 절두체 밖 캐릭터는 그리지도, 애니메이션하지도 않음 |
| 애니메이션 갱신 빈도 | 매 프레임 / 30Hz / 15Hz / 거리별(15m 안 매 프레임, 밖 10Hz) |
| 모델·텍스처 품질 | 기본 캐릭터 고/저품질, GLB 텍스처 최대 원본/1024/512/256 |
| 모바일 렌더 해상도 | 렌더 해상도 50/75/100%와 최대 픽셀 비율 1/1.5/2/3 |
| 측정 | 현재·평균 FPS, 1% Low, 프레임 ms(p50/p95/p99), CPU ms, Draw Calls, Triangles, 로딩(모델+배치) ms, JS 메모리(Chrome) |
| 연속 측정 | 20초 / 1분 / 5분 / 10분. 처음 3초는 워밍업이라 제외하고, 2분 이상이면 첫 1분 대비 마지막 1분 FPS 저하율도 계산 |
| 결과 관리 | 측정 일시, 기기·브라우저·GPU·DPR, 캐릭터 수, 모델 정보(삼각형·뼈·클립·텍스처·파일 크기), 최적화 설정, 결과와 초 단위 기록. 이 브라우저에 최근 50건 보관 |
| 다운로드 | `결과 › JSON 저장 / CSV 저장` |
| 목표 판정 | 목표 FPS(모바일 30, PC 60)에 대해 평균 FPS ≥ 목표 그리고 1% Low ≥ 목표의 50%이면 `충족` |

## 자동 비교 측정
```bash
npm run build && npm run preview &
npx playwright install chromium   # 처음 한 번
node scripts/bench.mjs --counts 1,10,30,50,100,150,200 --seconds 60 --presets off,mobile --models procedural,meshy
GPU=1 node scripts/bench.mjs ...  # GPU 있는 PC에서 실제 GPU로
```
- 모델 × 프리셋(`off`: 최적화 끔, `mobile`: 모바일 권장) × 인원 조합을 차례로 측정해 `results/*.json`과 `*.csv`로 저장합니다.
- 주소 옵션으로 설정을 지정할 수 있습니다. 예: `?count=100&gather=1&model=meshy&lod=1&shadows=0&cull=1&animRate=distance&renderScale=0.75&duration=60&auto=1`.

## 구조
```
src/main.ts        렌더러·장면·카메라·UI·측정 루프·파일 저장
src/crowd.ts       가상 사용자 행동, 분리(격자), LOD 인스턴싱, 컬링, 애니메이션 빈도
src/procedural.ts  기본 저폴리곤 스킨드 캐릭터와 idle/walk 클립
src/gltf.ts        GLB 로드, 1.7m 정규화, 클립 선택, 텍스처 축소, 캐릭터별 염색
src/metrics.ts     FPS·1% Low·백분위, 결과 레코드, CSV
scripts/bench.mjs  헤드리스 비교 측정
docs/RESULTS.md    측정 결과와 목표 충족 여부
```

## 다음 단계 (멀티플레이)
렌더링 검증이 끝나면 실제 WebSocket 서버를 세우고, 가상 클라이언트 50~200개의 접속과 위치 동기화 부하를 따로 측정합니다.
같은 방식의 로컬 중계 서버와 부하 클라이언트가 `eye215/jjimjiljung`의 `claude/perf-bench` 브랜치 `perf/ws/`에 있으니 출발점으로 쓸 수 있습니다.

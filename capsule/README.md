# 3D 캡슐 립마스크 뽑기 POC

`feature/capsule-draw-poc` 브랜치의 독립 웹 콘텐츠입니다. 찜질중 본 서비스(루트의 `index.html`, `scene.js` 등)와 코드를 공유하지 않습니다. 이 폴더만 정적 서버에 올리면 그대로 실행됩니다. 로그인, 결제, 서버, 실제 경품은 없습니다.

## 실행

```bash
# 저장소 루트에서
python3 -m http.server 8000
# 브라우저: http://localhost:8000/capsule/
```

`file://`로 열면 ES 모듈이 막히므로 꼭 http로 엽니다. 따로 배포할 때는 `capsule/` 폴더를 통째로 올리면 됩니다. Three.js(0.170.0, MIT)는 `capsule/vendor/`에 같이 들어 있어서 CDN을 쓰지 않습니다.

## 흐름

| 단계 | 조작 | 연출 |
| --- | --- | --- |
| 1 코인 투입 | 화면 아래 3D 코인을 끌어 오른쪽 투입구에 놓기 | 코인이 세로로 돌며 슬롯에 들어감, 투입음, 전구가 차례로 켜짐 |
| 2 손잡이 | 하트 손잡이를 잡고 원을 그리며 시계 방향으로 돌리기 | 각도대로 회전, 30°마다 딸깍(진동), 반대로는 래칫에 걸림, 돔 안 캡슐이 통통 튐, 진행 링. 한 바퀴(설정값)에서 배출 |
| 3 배출 | 자동 | 덮개를 밀고 굴러 나와 트레이에서 통통 튐 → 화면 가운데로 떠오르며 카메라 확대, 배경 흐림, 반짝이 |
| 4 열기 | 좌우로 드래그(또는 두 손가락 비틀기, ←/→ 키) | 위 뚜껑이 돌며 조금씩 벌어지고 틈으로 빛이 샘 → 팝! 빛·파티클, 제품 등장 |
| 5 공개 | 자동 | 제품이 떠올라 회전, 제품별 파티클, 배경·조명 색 전환, 이름·소개 |
| 6 결과 | 드래그 360° 회전, 핀치·휠 확대(더블클릭 초기화) | 체험하기, 다시 뽑기, 이미지 저장, 컬렉션 |

컬렉션(상단 ▦ 버튼)에서는 획득한 제품의 3D 렌더와 보유 개수를 보여 주고, 아직 못 얻은 제품은 실루엣으로 보여 줍니다. 획득한 카드를 누르면 3D로 다시 볼 수 있습니다. 같은 제품이 다시 나올 수 있고(중복 획득), 테스트 코인 다시 받기와 컬렉션 비우기 버튼이 있습니다.

## 파일

| 파일 | 역할 |
| --- | --- |
| `products.js` | **교체용 데이터**: 브랜드(간판 글자·이미지), 설정(코인 수, 회전량, 열기 난이도, 저장 키, 체험 모듈 연결), 제품 목록(이름, 소개, 확률 weight, 캡슐 색, 테마 색, 파티클 종류, 효과음 화음, 3D 모델) |
| `logic.js` | 순수 로직: 가중치 뽑기, 저장 상태, 코인·크레딧, 컬렉션, 손잡이 각도 누적, 체험 모듈 전달 데이터 |
| `models.js` | 코드로 만드는 3D: 뽑기 기계, 젤리 캡슐, 코인, 과일 장식, 립마스크, 무대, 반사용 환경맵, GLB 로더 |
| `fx.js` | 파티클(하트·딸기 조각·별·크림·버블·반짝이), 빛 폭발, 배경 흐림 2패스 렌더 |
| `audio.js` | Web Audio로 합성한 효과음(음원 파일 없음): 코인, 딸깍, 회전, 캡슐 부딪힘, 굴러감, 튕김, 비틀림, 팝, 몽환 화음 |
| `main.js` | 상태 흐름, 입력(마우스·터치·키보드), 카메라, 화면 안내, 결과·컬렉션 UI, 이미지 저장 |

## 데이터 바꾸기

- **제품 추가/수정**: `products.js`의 `PRODUCTS`에 항목을 넣습니다. `id`는 바꾸지 않는 것이 좋습니다(저장된 컬렉션 키).
- **확률**: `weight`는 상대값입니다. 40/35/25면 40%/35%/25%입니다.
- **색·조명**: `capsule`(돔 속 캡슐 색), `theme`(공개 때 배경 위/아래, 조명, 포인트 색).
- **효과**: `particles`에 `heart`, `strawberrySlice`, `star`, `cream`, `bubble`, `sparkle` 중 원하는 것을 넣습니다. `chord`는 등장음 화음(Hz)입니다.
- **실제 제품 3D 모델**: `model: { type: 'gltf', url: './models/xxx.glb', scale: 0.5, y: 0 }`로 바꾸면 GLB를 불러옵니다(긴 변이 `scale` 크기가 되도록 맞추고 가운데 정렬). 불러오지 못하면 코드로 만든 기본 립마스크를 보여 줍니다.
- **브랜드 로고**: `BRAND.name`, `BRAND.sub`, 색을 바꿉니다. `BRAND.logoImage`에 이미지 경로(예: `'./brand/logo.png'`, 가로 약 8:3)를 넣으면 기계 간판을 그 이미지로 바꿉니다(이미지 교체는 실제 파일로는 미검증).

## 립마스크 체험 모듈로 넘기기

결과 화면의 **제품 체험하기**를 누르면 아래 데이터를 다음 경로로 넘깁니다(3·4는 설정했을 때만).

1. `localStorage['capsule-draw:handoff']`에 JSON 저장
2. `window`에 `capsule:experience` CustomEvent(`event.detail` = 데이터)
3. `CONFIG.handoff.postMessageOrigin`을 정하면 iframe 부모 창에 `postMessage`
4. `CONFIG.handoff.experienceUrl`을 정하면 `?product=<id>`를 붙여 그 페이지로 이동

```json
{
  "type": "capsule-draw/product",
  "version": 1,
  "source": "capsule-draw-poc",
  "drawId": "draw-…",
  "obtainedAt": "2026-12-18T05:00:00.000Z",
  "ownedCount": 1,
  "product": { "id": "strawberry-milk", "fruit": "strawberry", "name": "…", "short": "…", "tagline": "…", "description": "…", "theme": { … }, "model": { … } }
}
```

획득 기록 전체는 `localStorage['capsule-draw:v1']`(`coins`, `credit`, `collection[id] = { count, firstAt, lastAt }`, `history`, `draws`)에 있습니다. 찜질중 본 서비스의 `jjimjiljung-` 키와 겹치지 않습니다.

## 테스트

```bash
node tests/capsule-logic.cjs   # 확률 분포, 코인·크레딧, 중복 획득, 저장 복구, 래칫, 전달 데이터, 데이터 파일 형식
node tests/capsule.cjs         # 390×844 모바일 터치로 STEP 1~6, 체험 전달, 이미지 저장, 컬렉션, 코인 초기화, 새로고침 유지
npm run test:capsule           # 위 두 개
```

스크린샷은 `test-results/capsule-*.png`에 저장됩니다. 헤드리스 Chromium의 소프트웨어 WebGL로 돌아서 느립니다(약 2~3분).

## 확인하지 못한 것(미검증)

- 실제 휴대폰(iOS Safari, Android Chrome)에서의 손맛, 프레임, 발열. 테스트는 헤드리스 Chromium의 소프트웨어 렌더링과 터치 흉내로만 했습니다.
- 소리: 합성 코드는 동작하지만 헤드리스 환경이라 귀로 들어 보지 못했습니다. iOS는 무음 스위치가 켜져 있으면 소리가 나지 않을 수 있습니다.
- 진동은 Android에서만 동작합니다(iOS Safari는 Vibration API 미지원).
- 모바일 공유 시트로 이미지 저장(`navigator.share`). 테스트는 다운로드 경로만 확인했습니다.
- 첨부하신다던 캐릭터 이미지는 받지 못해 찜질중 캐릭터의 말랑 클레이 톤(점 눈·볼터치 포함)을 참고했습니다.

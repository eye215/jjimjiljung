# 3D 립 슬리핑 마스크: 캡슐 뽑기 + 화장대 체험 POC

`feature/capsule-draw-poc`(뽑기)와 `feature/lipmask-experience-poc`(화장대 체험·전체 흐름) 브랜치의 독립 웹 콘텐츠입니다. 찜질중 본 서비스(루트의 `index.html`, `scene.js` 등)와 코드를 공유하지 않고, 이 폴더만 정적 서버에 올리면 그대로 실행됩니다. 로그인·결제·서버·실제 경품은 없습니다.

| 주소 | 내용 |
| --- | --- |
| `capsule/play.html` | **전체 체험(한 주소)**: 뽑기 1~5단계 → 화장대 체험 6~11단계를 이어서 진행 |
| `capsule/index.html` | 캡슐 뽑기만 따로(‘제품 체험하기’를 누르면 `experience.html?product=<id>`로 이동) |
| `capsule/experience.html` | 화장대 체험만 따로(`?product=<id>` → 뽑기에서 넘긴 제품 → 기본 딸기 순으로 제품 결정, 상단 제품 칩으로 바꾸기) |

## 실행

```bash
# 저장소 루트에서
python3 -m http.server 8000
# 브라우저: http://localhost:8000/capsule/play.html
```

`file://`로 열면 ES 모듈이 막히므로 꼭 http로 엽니다. Three.js(0.170.0, MIT)는 `capsule/vendor/`에 같이 들어 있어서 CDN을 쓰지 않습니다.

## 전체 11단계

| # | 단계 | 조작 | 연출 |
| --- | --- | --- | --- |
| 1 | 코인 투입 | 3D 코인(테스트 1개)을 끌어 투입구에 놓기. 0개일 때 코인 칩을 누르면 다시 받음 | 투입음, 전구가 차례로 켜짐 |
| 2 | 손잡이 | 하트 손잡이를 시계 방향으로 한 바퀴 | 30°마다 딸깍, 래칫, 돔 안 캡슐이 통통 튐 |
| 3 | 캡슐 배출 | 자동 | 굴러 나와 튕김 → 카메라 확대, 배경 흐림 |
| 4 | 캡슐 열기 | 좌우 드래그/두 손가락 비틀기 | 조금씩 벌어지고 빛이 샘 → 팝 |
| 5 | 제품 획득 | 360° 회전·확대 | 제품별 파티클·테마색, ‘제품 체험하기’ |
| 6 | 언박싱 | ① 리본 끝을 잡아당겨 풀기 ② 포장지를 손가락으로 쭉쭉 찢기 ③ 상자 뚜껑 위로 쓸어 올리기 ④ 제품 끌어올려 꺼내기 ⑤ 용기 뚜껑 반시계로 돌리기 | 새틴 리본이 늘어나다 풀려 띠째 벗겨짐 → 손가락을 따라 종이가 띠처럼 찢겨 말려 올라가고(앞면 무늬·뒷면 흰 종이) 화장대에 떨어짐, 찢긴 자리엔 흰 섬유 가장자리 → 30%쯤 찢으면 남은 면이 구멍 난 채로 한 장씩 벗겨짐 → 뚜껑 열림 빛·종이 → 습자지가 열리며 제품이 떠올라 코스터로 → 나사산 딸깍, 실링 ‘뽁’ |
| 7 | 덜어내기 | 스패출러를 제형 속에 꾹 넣고 휘저은 뒤 위로 | 표면이 눌려 자국, 스패출러에 제형이 묻어 커짐, 실처럼 늘어나다 ‘톡’ 끊기고 작은 뿔이 남음 |
| 8 | 바르기 | 화장대에 앉은 봉제인형 캐릭터(양머리 수건)의 입술 위를 문지름 | 지나간 자리만 제품 색·광택, 실제 칠한 면적(앞면 기준) 75% 이상이면 ‘잠자기’ 활성 |
| 9 | 취침 | ‘잠자기’ 버튼(약 4.7초) | 조명이 어두워지고 창밖 달·별, Zzz·별 파티클, 시계가 10:30 → 7:00으로 빠르게, 새벽 → 햇살, 아침 조명 |
| 10 | 아침 케어 | 티슈로 캐릭터 입술을 살살 닦기 | 밤사이 남은 촉촉한 막이 닦인 자리만 걷히고 건강한 입술색, 80% 이상이면 반짝임 |
| 11 | 특수 효과 | 체험 완료 / 처음부터 다시 하기 | 러그 위에 과일 발자국이 차례로 톡톡 생겼다 사라짐 + 제품별 파티클, 제품이 함께 떠서 회전 |

상단에는 전체 11칸 진행 막대와 `n/11` 단계 표시, 소리 켜기/끄기, 처음부터(↺) 버튼이 있습니다. 하단에는 지금 조작의 진행 막대가 있습니다.

### 아침 케어 문구 교체

아침 단계의 안내 문구(`experience.js`의 `GUIDE.wipe`)와 닦기 기준(`wipeAlong`의 80%)은 브랜드 공식 사용 가이드에 맞춰 바꾸면 됩니다. 각질 제거·문지름이 강한 표현은 넣지 않았습니다.

컬렉션(상단 ▦ 버튼)에서는 획득한 제품의 3D 렌더와 보유 개수를 보여 주고, 아직 못 얻은 제품은 실루엣으로 보여 줍니다. 획득한 카드를 누르면 3D로 다시 볼 수 있습니다. 같은 제품이 다시 나올 수 있고(중복 획득), 테스트 코인 다시 받기와 컬렉션 비우기 버튼이 있습니다.

## 파일

| 파일 | 역할 |
| --- | --- |
| `products.js` | **교체용 데이터**: 브랜드(간판 글자·이미지), 설정(코인 수, 회전량, 열기 난이도, 저장 키, 체험 모듈 연결), 제품 목록(이름, 소개, 확률 weight, 캡슐 색, 테마 색, 파티클 종류, 효과음 화음, 3D 모델) |
| `logic.js` | 순수 로직: 가중치 뽑기, 저장 상태, 코인·크레딧, 컬렉션, 손잡이 각도 누적, 체험 모듈 전달 데이터 |
| `models.js` | 코드로 만드는 3D: 뽑기 기계, 젤리 캡슐, 코인, 과일 장식, 립마스크, 무대, 반사용 환경맵, GLB 로더 |
| `fx.js` | 파티클(하트·딸기 조각·별·크림·버블·반짝이), 빛 폭발, 배경 흐림 2패스 렌더 |
| `audio.js` | Web Audio로 합성한 효과음(음원 파일 없음): 코인, 딸깍, 회전, 캡슐 부딪힘, 굴러감, 튕김, 비틀림, 팝, 몽환 화음 |
| `main.js` | 뽑기 상태 흐름, 입력(마우스·터치·키보드), 카메라, 화면 안내, 결과·컬렉션 UI, 이미지 저장 |
| `flow.js` | 전체 11단계 정의, 진행 막대, 전체 체험 안(iframe)인지 판단, 바깥 창과 메시지, 전체 초기화 |
| `vanity.js` | 화장대 체험 3D: 방·화장대·거울·달 조명·창밖 하늘 셰이더·시계·티슈, 포장 상자(새틴 리본, 구김 노멀맵·찢김 알파맵 포장지, 테이프, 습자지, 벗겨지는 패널), 여닫는 용기와 눌리는 제형, 스패출러, 클레이 입술(칠하기·잔여막·닦기 캔버스)을 단 봉제인형 캐릭터(`buildPlushFace`: 양머리 수건·점 눈·볼터치·찜질방 옷, 가방 없음, 표정 idle 깜빡임/sleep 감은 눈/happy 웃는 눈), 과일 발자국 |
| `experience.js` | 화장대 체험 상태 흐름(ribbon → unwrap → lid → takeout → twist → scoop → apply → sleep → wipe → effect → done), 입력, 카메라, 조명·하늘·시계 타임라인 |
| `experience.html`, `experience.css` | 화장대 체험 화면 |
| `play.html`, `play.js` | 한 주소 전체 체험: 뽑기와 체험을 같은 출처 iframe으로 바꿔 끼움(페이드), 같은 탭 새로고침 때 이어 하기 |

## 데이터 바꾸기

- **제품 추가/수정**: `products.js`의 `PRODUCTS`에 항목을 넣습니다. `id`는 바꾸지 않는 것이 좋습니다(저장된 컬렉션 키).
- **확률**: `weight`는 상대값입니다. 40/35/25면 40%/35%/25%입니다.
- **색·조명**: `capsule`(돔 속 캡슐 색), `theme`(공개 때 배경 위/아래, 조명, 포인트 색).
- **효과**: `particles`에 `heart`, `strawberrySlice`, `strawberry`, `star`, `banana`, `cream`, `bubble`, `sparkle` 중 원하는 것을 넣습니다. `chord`는 등장음 화음(Hz)입니다.
- **체험 패키지·제형·특수 효과**: `package`(상자·뚜껑·포장지·무늬·리본 색), `formula`(제형 색·광택·자고 난 뒤 잔여막·건강한 입술 틴트), `effect`(효과 이름·발자국 모양 `strawberry|banana|blueberry`·파티클·색·설명). 발자국과 제형 모양을 바꾸려면 `vanity.js`의 `makeFootprint`, `makeJar`를 고칩니다.
- **실제 제품 3D 모델**: `model: { type: 'gltf', url: './models/xxx.glb', scale: 0.5, y: 0 }`로 바꾸면 GLB를 불러옵니다(긴 변이 `scale` 크기가 되도록 맞추고 가운데 정렬). 불러오지 못하면 코드로 만든 기본 립마스크를 보여 줍니다.
- **브랜드 로고**: `BRAND.name`, `BRAND.sub`, 색을 바꿉니다. `BRAND.logoImage`에 이미지 경로(예: `'./brand/logo.png'`, 가로 약 8:3)를 넣으면 기계 간판을 그 이미지로 바꿉니다(이미지 교체는 실제 파일로는 미검증).

## 립마스크 체험 모듈로 넘기기

결과 화면의 **제품 체험하기**를 누르면 아래 데이터를 다음 경로로 넘깁니다(3·4는 설정했을 때만).

1. `localStorage['capsule-draw:handoff']`에 JSON 저장
2. `window`에 `capsule:experience` CustomEvent(`event.detail` = 데이터)
3. 전체 체험(`play.html`) 안이면 바깥 창에 `{ type: 'capsule:obtained', payload }`를 보내고, 바깥 창이 화장대 체험으로 바꿔 끼움
4. 따로 실행이면 `CONFIG.handoff.experienceUrl`(기본 `./experience.html`)에 `?product=<id>`를 붙여 이동
5. 다른 사이트의 iframe에 넣을 때는 `CONFIG.handoff.postMessageOrigin`을 정하면 그 부모 창에 `postMessage`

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

## 체험 완료 데이터

‘체험 완료’를 누르면 `localStorage['capsule-draw:effect']`(마지막 효과)와 `localStorage['capsule-draw:effects'][productId]`에 아래를 저장하고, `window`에 `lipmask:complete` CustomEvent, 전체 체험 안이면 바깥 창에 `{ type: 'lipmask:complete', payload }`를 보냅니다. 실제 캐릭터 이동·맵과의 연결은 아직 하지 않았습니다.

```json
{ "type": "capsule-draw/effect", "version": 1, "productId": "banana-cream", "fruit": "banana",
  "effect": { "name": "바나나 발자국", "footprint": "banana", "particles": ["star", "sparkle"], "color": "#ffd24d", "description": "…" },
  "unlockedAt": "2026-12-18T05:00:00.000Z" }
```

전체 초기화(화장대의 ↺·‘처음부터 다시 하기’, 뽑기 컬렉션의 ‘전체 체험 처음부터’)는 `capsule-draw:*`, `lipmask-poc:*` 키만 지우고 코인을 1개로 되돌립니다.

## 테스트

```bash
node tests/capsule-logic.cjs   # 확률 분포, 코인·크레딧, 중복 획득, 저장 복구, 래칫, 전달 데이터, 칠한 면적, 뚜껑 돌리기, 효과 데이터, 데이터 파일 형식
node tests/capsule.cjs         # 390×844 모바일 터치로 뽑기 1~5단계, 이미지 저장, 컬렉션, 코인 초기화, 새로고침 유지, 체험으로 전달·이동
node tests/lipmask.cjs         # 390×844 모바일 터치로 리본 → 찢기 → 뚜껑 → 꺼내기 → 용기 → 덜기 → 바르기 → 취침 → 닦기 → 효과 → 완료 저장 → 다시 하기·제품 바꾸기
node tests/lipmask-play.cjs    # play.html 한 주소 흐름: 뽑기 → 체험 전환, 새로고침 이어 하기, 전체 초기화
npm run test:capsule           # 위 네 개
```

스크린샷은 `test-results/capsule-*.png`, `lipmask-*.png`, `play-*.png`에 저장됩니다. 헤드리스 Chromium의 소프트웨어 WebGL로 돌아서 느립니다(체험 테스트는 약 5~8분).

## 확인하지 못한 것(미검증)

- 실제 휴대폰(iOS Safari, Android Chrome)에서의 손맛, 프레임, 발열. 테스트는 헤드리스 Chromium의 소프트웨어 렌더링과 터치 흉내로만 했습니다.
- 소리: 합성 코드는 동작하지만 헤드리스 환경이라 귀로 들어 보지 못했습니다. iOS는 무음 스위치가 켜져 있으면 소리가 나지 않을 수 있습니다.
- 진동은 Android에서만 동작합니다(iOS Safari는 Vibration API 미지원).
- 모바일 공유 시트로 이미지 저장(`navigator.share`). 테스트는 다운로드 경로만 확인했습니다.
- 첨부하신다던 캐릭터 이미지는 받지 못해 찜질중 캐릭터의 말랑 클레이 톤(점 눈·볼터치 포함)을 참고했습니다.
- 화장대 체험의 손맛(찢기 속도·뚜껑 돌리기 감도·제형 늘어남 길이)은 터치 흉내로만 맞췄습니다. 실제 손가락으로 해 보고 숫자(`experience.js`의 `UNWRAP_AT`, `TWIST_MAX`, `DIG_NEED`, 바르기 75%·닦기 80%)를 조정해야 합니다.
- 화면을 가로로 둔 태블릿·PC 넓은 화면 구도는 390px 세로 위주로 맞췄습니다.
- 첨부하신다던 라벤더 트윈테일 캐릭터 이미지도 받지 못했습니다(이 체험에는 캐릭터를 넣지 않았습니다).

# 02. 스무디 제조 미니게임 PoC

`feature/smoothie-making-poc` 브랜치 전용 독립 페이지입니다. **main에는 병합하지 않고**, 게임 파일(`scene.js`, `character.js` 등)도 건드리지 않습니다.

- 주소(로컬): `npx http-server` 등으로 저장소 루트를 띄운 뒤 `/smoothie/` (예: `http://localhost:8765/smoothie/`)
- `?recipe=strawberry|banana|blueberry`를 붙이면 레시피 선택을 건너뜁니다.
- 외부 요청 없음: Three.js는 `../vendor/`의 것을 쓰고, 모델·텍스처·소리는 모두 코드로 만듭니다(파일 다운로드 0개).

## 플레이 흐름

| 단계 | 사용자가 직접 하는 것 | 화면 연출 |
| --- | --- | --- |
| 1 재료 | 레시피 선택 → 재료를 꾹 잡고 블렌더 위로 끌어다 놓기 | 과일이 통통 튀며 쌓임(찌그러졌다 펴짐), 우유팩이 기울어 따르면 수위 상승, 얼음은 짤랑 소리, 놓으면 안 되는 곳에서 놓으면 쟁반으로 되돌아감 |
| 2 블렌딩 | 뚜껑을 끌어 올리거나 톡 눌러 닫기 → 버튼(화면 버튼, 블렌더 앞 노란 버튼, 스페이스바)을 길게 누르기 | 블렌더가 통통 진동, 칼날 회전, 과일이 돌며 작아짐, 액체 색이 우유색 → 스무디색으로, 알갱이 → 매끈 → 거품으로 질감 변화, 소용돌이. 게이지의 반짝이 구간에서 떼면 **Perfect**, 그 밖은 **Good**(30% 전에 떼면 잠시 멈춤) |
| 3 따르기 | 블렌더 통을 끌어 컵 위로 옮기고, 계속 오른쪽(또는 아래)으로 끌어 기울이기 | 기울기에 따라 실제로 수면이 주둥이를 넘을 때만 흘러나옴, 줄기 굵기·소리 변화, 컵 수위 상승(차오를수록 소리가 높아짐), 과일 모양 튀는 파티클, 가득 차면 자동 정지 후 통이 제자리로 |
| 4 완성 | 다시 만들기 / 꾸미러 가기 | 제품 촬영 스튜디오(그라데이션 배경·받침대·림 조명)에서 컵이 천천히 360° 회전, 반짝이·과일 파티클, 레시피명·판정·질감·재료 표시 |

판정과 상관없이 항상 완성됩니다. 떼는 시점이 결과 질감에 남습니다(일찍: 알갱이, 적정: 실크, 늦게: 거품).

## 파일 구조

| 파일 | 역할 |
| --- | --- |
| `index.html`, `smoothie.css` | 화면 UI(단계 표시, 재료 칩, 레시피 시트, 게이지·홀드 버튼, 결과 카드). 390px 세로 우선, 860px 이상은 결과 카드를 오른쪽에 |
| `game.js` | 장면·조명·카메라(고정 3/4 시점, 단계별로 같은 각도에서 거리만 조정), 입력(Pointer Events = 터치·마우스 공통), 단계 흐름, 연출 |
| `recipes.js` | **데이터와 순수 규칙**(Three.js 없음, 단위 테스트 대상): 재료·레시피, 색 섞기, 재료 안내, 판정, 질감, 부피 계산, 결과 데이터 |
| `models.js` | 클레이 토이 모델(블렌더·컵·뚜껑·과일·우유팩·얼음·쟁반·가게·스튜디오). 둥근 상자/선반 모양 회전체로 만든 매트한 파스텔 재질 |
| `liquid.js` | 액체 셰이더(용기 안 부피를 수평 수면으로 잘라 기울여도 수면이 수평, 과일 알갱이·마블·거품), 유리 셰이더(뒤를 어둡게 만들지 않는 프레넬 유리) |
| `audio.js` | Web Audio 합성음: 말랑한 팝, 얼음 짤랑, 블렌더 모터(+얼음 부서지는 소리), 따르는 소리, 완성 징글 |

물리 엔진은 쓰지 않았습니다. 과일 낙하·튕김은 간단한 1축 탄성 계산, 블렌딩은 궤도 애니메이션, 액체는 셰이더로 처리해서 모바일에서도 가볍게 돌아갑니다.

## 재료·레시피 추가

`recipes.js`만 고치면 됩니다.

```js
// 재료: color = 스무디에 주는 색, weight = 색 영향, volume = 수위 상승, perDrop = 한 번 끌 때 들어가는 개수
INGREDIENTS.mango = { name: '망고', unit: '개', color: '#FFD49A', kind: 'fruit', model: 'mango', perDrop: 1, weight: 1, volume: 0.07, radius: 0.16, max: 5, sound: 'pop' };
// 레시피: needs = 필요한 '끌어 넣기' 횟수, perfect = Perfect 게이지 구간
RECIPES.mango = { name: '망고 스무디', tagline: '...', needs: { mango: 2, milk: 1, ice: 2 }, perfect: [0.6, 0.78], garnish: 'mango' };
```

전용 모델이 없으면 같은 색의 말랑한 덩어리로 자동 대체되고, 쟁반 자리도 자동 배치됩니다. 모델을 만들려면 `models.js`의 `pieceModel`/`ingredientSource`에 분기를 하나 추가합니다.

## 꾸미기 모듈(03) 연동

완성 순간 결과 데이터를 세 가지 방법으로 내보냅니다.

1. `window`의 `smoothie:complete` 이벤트(`event.detail`)
2. `localStorage['jjimjiljung-smoothie-result']`
3. `?embed=1`로 iframe 안에서 실행하면 부모 창에 `postMessage({ type: 'smoothie:result', result })`

```json
{
  "version": 1, "type": "smoothie", "recipeId": "strawberry", "name": "딸기 스무디",
  "judgement": "perfect", "blend": { "progress": 0.68, "perfectZone": [0.62, 0.8] },
  "color": "#F5BAC8", "flecks": ["#F3ADC1", "#F3ADC1", "#F3ADC1"],
  "texture": { "smoothness": 1, "foam": 0.289, "label": "실크처럼 부드럽게" },
  "ingredients": [{ "id": "strawberry", "name": "딸기", "drops": 3, "pieces": 3 }, ...],
  "extras": [], "cup": { "id": "classic-tumbler", "fill": 0.878 },
  "garnishHint": "strawberry", "createdAt": "2026-12-18T00:00:00.000Z"
}
```

꾸미기 모듈은 `color`·`flecks`·`texture`로 같은 액체 셰이더(`liquid.js`)를 다시 그릴 수 있고, `cup.id`/`fill`로 컵을 바꿔 끼우면 됩니다.

## 테스트

- `node tests/smoothie.cjs`: 데이터·색 섞기·판정·질감·부피·결과 데이터
- `node tests/smoothie-browser.cjs [mobile|touch|desktop]`: 실제 브라우저에서 레시피 선택 → 드래그로 재료 넣기(쟁반 밖에 놓으면 무효) → 뚜껑 → 길게 눌러 Perfect → 통 끌어 기울여 따르기 → 결과 데이터 → 다시 만들기. 390px 마우스, 390px 실제 터치(CDP), 1280px 데스크톱. 외부 요청 0건·페이지 오류 0건 확인. 스크린샷은 `test-results/smoothie/`
- `npm run test:smoothie`로 둘 다 실행

## 아직 확인 못 한 것

- 실제 휴대폰(iOS Safari·Android Chrome)에서의 손맛·프레임·소리·진동(`navigator.vibrate`는 iOS 미지원)
- 첨부했다는 캐릭터 이미지는 이 대화에 들어오지 않아서, 찜질중 기존 파스텔 톤(라벤더·딸기우유 핑크·버터 옐로우·밀키 크림)에 맞췄습니다

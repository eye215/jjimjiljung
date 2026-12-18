# 스무디 꾸미기 PoC (`smoothie/`)

찜질중 게임과 **분리된** 독립 실행형 3D 스무디 꾸미기 콘텐츠입니다. 브랜치 `feature/smoothie-decoration-poc`에서만 작업하며 main에는 병합하지 않았습니다. 게임 코드(`index.html`, `scene.js`, `character.js` 등)는 건드리지 않고 `vendor/three.module.min.js`만 함께 씁니다.

- 실행: 저장소 루트를 정적 서버로 열고 `/smoothie/` 접속 (예: `python3 -m http.server 8080` → `http://localhost:8080/smoothie/`)
- 로그인·서버·외부 리소스 없음. 모델은 모두 코드로 만든 절차적 3D(Three.js), 소리는 Web Audio 합성.
- 캐시 버전: `?v=sm-N` (게임의 `rpg-N`과 별개). 모듈을 바꾸면 `index.html`과 모든 import의 `sm-N`을 함께 올립니다.

## 흐름 (7단계, 시간 제한·점수 없음)

| 단계 | 내용 |
| --- | --- |
| 1 스무디 | 딸기·바나나·블루베리·딸기바나나 + '스무디 만들기' 결과가 있으면 MY 카드 |
| 2 컵 | 투명·하트·딸기·별·파스텔 그라데이션 (컵 교체 애니메이션) |
| 3 크림 | 바닐라·딸기·바나나·블루베리·핑크라벤더 투톤. **꾹 짜기 버튼(또는 Space)** = 회오리 자동 짜기, **컵 위를 문지르기** = 원하는 경로로 짜기. 별깍지 단면 튜브를 높이맵 위에 쌓아 올림(유체 시뮬레이션 아님), 크림 지우기 |
| 4 토핑 | 딸기·반쪽 딸기·바나나·블루베리·체리·하트 초코·마시멜로·별사탕 + 스프링클(드래그로 뿌리기). 카드 탭=빈자리 자동 배치, 카드 위로 끌기=원하는 곳에 놓기, 놓인 토핑 탭→회전·삭제·끌어 옮기기, 겹침 방지 |
| 5 빨대·장식 | 파스텔·줄무늬(구부러진) / 하트·별(토퍼) 빨대, 리본·과일 참·립마스크 참 |
| 6 시럽 | 딸기·블루베리·카라멜(드래그 경로, 옆면 흘러내림), 펄 |
| 7 완성 | 360° 회전·하트/반짝 효과, 배경색 6종, 이름, 로고 표시 토글, PNG 저장(1080×1350), 다시 꾸미기 |

공통: 드래그 회전, 핀치/휠 줌, 되돌리기/다시하기(Ctrl/Cmd+Z), 전체 초기화, 작업 자동 저장(새로고침 후 복원).

## 파일

| 파일 | 역할 |
| --- | --- |
| `items.js` | 아이템 카탈로그(스무디·컵·크림·토핑·빨대·장식·시럽·배경)와 단계·한도. **아이템 추가는 여기 한 줄 + 필요 시 `models.js` 빌더 하나** |
| `design.js` | 꾸미기 상태(불변 데이터)·액션 `reduce`·History·겹침 해소 `resolveSpot`·직렬화/검증 `sanitize`·결과 요약 `summarize` |
| `heightfield.js` | 컵 위 크림 높이맵(쌓기·샘플·법선·레이 교차), 회오리 경로 |
| `tube.js` | 점진적으로 늘어나는 튜브 메시(별깍지 단면, 버퍼 미리 할당) |
| `models.js` | 컵·음료·토핑·빨대·장식·짜개·가게 배경 3D 모델 |
| `stage.js` | 렌더러·카메라·턴테이블, 디자인→장면 반영, 크림/시럽/스프링클 입력 처리, 사진 내보내기 |
| `app.js` | UI(상단 바·단계 탭·아이템 시트·조작 도구·완성 화면)와 제스처 |
| `sound.js` | 짜기·톡·반짝 효과음(Web Audio 합성) |

## 다른 콘텐츠와 연결

**입력 — 스무디 만들기 결과**: `?blend=<JSON>` 또는 `localStorage['jjimjiljung-smoothie-blend-v1']`

```json
{ "base": "strawberry", "colors": ["#ff9fb8", "#ffe28a"], "name": "딸기바나나 듬뿍" }
```

`base`는 `items.js` SMOOTHIES id, `colors`는 음료 줄무늬 색(최대 4개).

**출력 — 완성/저장 시**
- `localStorage['jjimjiljung-smoothie-deco-result-v1']`에 `{ type, summary, design, savedAt }`
- `window.parent` / `window.opener`에 `postMessage({ type: 'smoothie-decoration:complete' | ':saved', summary, design })`
- 같은 창에 `CustomEvent('smoothie:complete' | 'smoothie:saved')`
- `window.SmoothieDeco.design()` / `.summary()` / `.load(json)`

`summary` 예: `{ kind: 'jjimjiljung.smoothie-decoration', name, smoothie, cup, straw, creams: ['vanilla'], creamHeight, toppings: { strawberry: 3, sprinkles: 120 }, syrups, accessories, pieces }`

작업 중 상태는 `localStorage['jjimjiljung-smoothie-deco-v1']`.

## 테스트

```sh
npm run test:smoothie   # 로직(node) + 390×844 터치 브라우저 시나리오(Playwright)
```

브라우저 테스트는 모든 단계·회오리/드래그 크림·토핑 탭/끌기/겹침/회전/삭제·스프링클·시럽·되돌리기·새로고침 복원·완성 이벤트·PNG(1080×1350) 저장·`?blend=` 불러오기를 확인하고 `test-results/smoothie/`에 스크린샷을 남깁니다.

## 아직 확인하지 못한 것

- 실제 iPhone/Android 기기에서의 프레임 속도·발열, 실제 손가락 핀치 (헤드리스 소프트웨어 렌더링으로만 확인)
- 소리(헤드리스라 들리지 않음), 모바일 공유 시트(`navigator.share`) 저장 흐름
- 미구현: 복숭아·쿠키·리본 초코 토핑, 리본 컵(리본은 장식으로 제공)

// 캡슐 뽑기 POC 데이터. 제품·확률·색·효과·브랜드는 모두 여기서 바꿉니다.
// 코드(main.js 등)는 이 파일의 구조만 읽으므로, 항목을 추가하거나 값을 바꿔도 다른 파일은 고칠 필요가 없습니다.

export const BRAND = {
  // 기계 위 간판과 상단 바에 쓰이는 브랜드 영역. logoImage(같은 폴더 기준 경로)를 넣으면 글자 대신 이미지를 그립니다.
  name: 'MALLANG LAB',
  sub: 'LIP MASK CAPSULE',
  logoImage: null,
  signColor: '#fffaf1',
  signInk: '#8a6fc4'
};

export const CONFIG = {
  testCoins: 1,                 // 처음 주는 테스트 코인
  turnsToDispense: 1,           // 손잡이를 몇 바퀴(360°) 돌려야 캡슐이 나오는지
  clickEveryDeg: 30,            // 딸깍 소리 간격
  openDragScreens: 1.15,        // 캡슐을 여는 데 필요한 좌우 드래그 총량(화면 너비 배수)
  domeCapsules: 16,             // 돔 안 캡슐 수
  storageKey: 'capsule-draw:v1',
  handoff: {
    // 립마스크 체험 모듈로 넘길 때 사용. 비워 두면 localStorage + CustomEvent만 남깁니다.
    storageKey: 'capsule-draw:handoff',
    experienceUrl: './experience.html', // 단독 실행 때 '제품 체험하기'로 이동할 화장대 체험(?product=<id>)
    postMessageOrigin: ''       // iframe으로 넣을 때 부모 창 origin (예: 'https://example.com')
  }
};

// weight: 상대 확률(합이 100일 필요 없음). particles: 등장 효과 종류(fx.js의 KINDS 참고).
// theme: 제품 공개 때 배경·조명이 이 색으로 바뀝니다.
// package: 체험의 포장 상자·포장지·리본 색. formula: 립마스크 제형 색(바를 때·자고 난 뒤 잔여물). effect: 체험 완료 특수 효과.
// model: { type: 'procedural', ... } 이면 코드로 만든 립마스크, { type: 'gltf', url, scale, y } 이면 GLB 파일을 불러옵니다.
export const PRODUCTS = [
  {
    id: 'strawberry-milk',
    fruit: 'strawberry',
    name: '딸기우유 립 슬리핑 마스크',
    short: 'Strawberry Milk',
    tagline: '밀키 핑크 · 촉촉 보습',
    description: '잠든 사이 딸기우유처럼 말랑하게. 밀키 핑크 젤리 텍스처가 입술 각질을 부드럽게 감싸 줍니다.',
    weight: 40,
    rarity: 'COMMON',
    capsule: { color: '#ffb3c7', glow: '#ffd6e2' },
    theme: { top: '#ffe4ee', bottom: '#ffc4d6', light: '#ffd3e0', key: '#fff1f5', accent: '#ff8fb1' },
    particles: ['strawberry', 'strawberrySlice', 'heart'],
    chord: [523.25, 659.25, 783.99, 987.77],
    model: { type: 'procedural', jar: '#fff4f6', lid: '#ff9fbc', balm: '#ffc2d3', label: '#ff7fa6' },
    package: { box: '#ffd3e0', lid: '#ffb8cc', wrap: '#ffe9f0', pattern: '#ff9fbc', ribbon: '#ff86a8' },
    formula: { color: '#ff9fbc', shine: '#fff0f5', residue: '#ffd9e4', tint: '#f39aae' },
    effect: { name: '딸기 발자국', footprint: 'strawberry', particles: ['heart', 'sparkle'], color: '#ff8fab', description: '걸을 때마다 말랑한 딸기 발자국과 분홍 하트가 톡톡 피어나요.' }
  },
  {
    id: 'banana-cream',
    fruit: 'banana',
    name: '바나나 크림 립 마스크',
    short: 'Banana Cream',
    tagline: '버터 옐로우 · 영양 광택',
    description: '버터처럼 녹아드는 바나나 크림 밤. 은은한 광택과 함께 하루 종일 부드러운 입술로.',
    weight: 35,
    rarity: 'RARE',
    capsule: { color: '#ffe08a', glow: '#fff1c4' },
    theme: { top: '#fff6d8', bottom: '#ffe6a3', light: '#fff0c2', key: '#fffbea', accent: '#f6c445' },
    particles: ['star', 'banana', 'cream'],
    chord: [440.0, 554.37, 659.25, 880.0],
    model: { type: 'procedural', jar: '#fffbea', lid: '#ffd766', balm: '#ffe9a6', label: '#e0a92c' },
    package: { box: '#fff0b8', lid: '#ffe08a', wrap: '#fff8de', pattern: '#f6c445', ribbon: '#f2b632' },
    formula: { color: '#ffd96b', shine: '#fffbe6', residue: '#fff0c4', tint: '#f4a7a4' },
    effect: { name: '바나나 발자국', footprint: 'banana', particles: ['star', 'sparkle'], color: '#ffd24d', description: '한 걸음마다 바나나 발자국과 노란 별이 반짝 튀어 올라요.' }
  },
  {
    id: 'blueberry-jelly',
    fruit: 'blueberry',
    name: '블루베리 젤리 립 마스크',
    short: 'Blueberry Jelly',
    tagline: '소프트 라벤더 · 진정 쿨링',
    description: '톡톡 터지는 블루베리 젤리 한 스푼. 라벤더 빛 쿨링 젤이 지친 입술을 산뜻하게 진정시켜요.',
    weight: 25,
    rarity: 'SPECIAL',
    capsule: { color: '#c3b1ff', glow: '#e4dbff' },
    theme: { top: '#efe9ff', bottom: '#cfc2ff', light: '#ddd2ff', key: '#f6f2ff', accent: '#8f7ae8' },
    particles: ['bubble', 'sparkle'],
    chord: [392.0, 493.88, 587.33, 739.99],
    model: { type: 'procedural', jar: '#f8f5ff', lid: '#b9a3ff', balm: '#d4c6ff', label: '#7f68dd' },
    package: { box: '#e2d8ff', lid: '#cbbcff', wrap: '#f3efff', pattern: '#a995ff', ribbon: '#8f7ae8' },
    formula: { color: '#b8a6ff', shine: '#f6f2ff', residue: '#e6deff', tint: '#e9a0b4' },
    effect: { name: '블루베리 발자국', footprint: 'blueberry', particles: ['bubble', 'sparkle'], color: '#8f8ae6', description: '지나간 자리마다 블루베리 발자국과 보라 버블이 몽글몽글 떠올라요.' }
  }
];

export const DEFAULT_THEME = { top: '#f5efff', bottom: '#ffe7ef', light: '#fff4ea', key: '#fffaf3', accent: '#a58bea' };

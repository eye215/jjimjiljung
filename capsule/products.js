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
  testCoins: 3,                 // 처음 주는 테스트 코인
  turnsToDispense: 1,           // 손잡이를 몇 바퀴(360°) 돌려야 캡슐이 나오는지
  clickEveryDeg: 30,            // 딸깍 소리 간격
  openDragScreens: 1.15,        // 캡슐을 여는 데 필요한 좌우 드래그 총량(화면 너비 배수)
  domeCapsules: 16,             // 돔 안 캡슐 수
  storageKey: 'capsule-draw:v1',
  handoff: {
    // 립마스크 체험 모듈로 넘길 때 사용. 비워 두면 localStorage + CustomEvent만 남깁니다.
    storageKey: 'capsule-draw:handoff',
    experienceUrl: '',          // 예: '../lip-experience/index.html' → ?product=<id> 를 붙여 이동
    postMessageOrigin: ''       // iframe으로 넣을 때 부모 창 origin (예: 'https://example.com')
  }
};

// weight: 상대 확률(합이 100일 필요 없음). particles: 등장 효과 종류(fx.js의 KINDS 참고).
// theme: 제품 공개 때 배경·조명이 이 색으로 바뀝니다.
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
    particles: ['strawberrySlice', 'heart'],
    chord: [523.25, 659.25, 783.99, 987.77],
    model: { type: 'procedural', jar: '#fff4f6', lid: '#ff9fbc', balm: '#ffc2d3', label: '#ff7fa6' }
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
    particles: ['star', 'cream'],
    chord: [440.0, 554.37, 659.25, 880.0],
    model: { type: 'procedural', jar: '#fffbea', lid: '#ffd766', balm: '#ffe9a6', label: '#e0a92c' }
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
    model: { type: 'procedural', jar: '#f8f5ff', lid: '#b9a3ff', balm: '#d4c6ff', label: '#7f68dd' }
  }
];

export const DEFAULT_THEME = { top: '#f5efff', bottom: '#ffe7ef', light: '#fff4ea', key: '#fffaf3', accent: '#a58bea' };

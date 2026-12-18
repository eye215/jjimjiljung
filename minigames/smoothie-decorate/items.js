// Smoothie decoration catalog. Every item is plain data: to add one, append an entry here
// (and, only for a brand-new shape, add a builder in models.js under the same `model` key).
// Colours follow the art direction: lavender, strawberry milk pink, butter yellow, milky cream.

export const SMOOTHIES = [
  { id: 'strawberry', name: '딸기', base: '#f6a0b6', deep: '#e46d8b', top: '#ffd9e3', fleck: '#b8344f', style: 'seed' },
  { id: 'banana', name: '바나나', base: '#ffe5a0', deep: '#f2c867', top: '#fff6d8', fleck: '#7a5634', style: 'fleck' },
  { id: 'blueberry', name: '블루베리', base: '#b4a6ea', deep: '#7f6fcf', top: '#e6dfff', fleck: '#43347f', style: 'skin' },
  { id: 'mix', name: '딸기바나나', base: '#f8b3a6', deep: '#ffe09a', top: '#ffe4dc', fleck: '#b8344f', style: 'layer' }
];

// Cups: the glass is shared, `pattern` picks a drawn sleeve. Add a pattern by adding a case in models.js drawCupPattern.
export const CUPS = [
  { id: 'clear', name: '투명 컵', pattern: 'none', tint: '#ffffff' },
  { id: 'hearts', name: '하트 컵', pattern: 'hearts', tint: '#ff9fbd', accent: '#ffd3e1' },
  { id: 'berries', name: '딸기 컵', pattern: 'berries', tint: '#f2667f', accent: '#9fd59a' },
  { id: 'stars', name: '별 컵', pattern: 'stars', tint: '#ffd66b', accent: '#c9b8ff' },
  { id: 'gradient', name: '파스텔 컵', pattern: 'gradient', tint: '#ffc6da', accent: '#cbbcff' }
];

// Whipped creams: one or two colours (two = striped piping bag).
export const CREAMS = [
  { id: 'vanilla', name: '바닐라', colors: ['#fff6e8'] },
  { id: 'strawberry', name: '딸기', colors: ['#ffc8d7'] },
  { id: 'banana', name: '바나나', colors: ['#fff0b5'] },
  { id: 'blueberry', name: '블루베리', colors: ['#d9d1ff'] },
  { id: 'twotone', name: '핑크·라벤더', colors: ['#ffbfd4', '#d6c6ff'] }
];

// Toppings. radius = footprint used for overlap checks (cup radius is 0.6), sink = how far it sits into the cream.
// mode 'piece' = placed one by one, 'spray' = scattered along the drag path.
export const TOPPINGS = [
  { id: 'strawberry', name: '통딸기', group: 'fruit', model: 'strawberry', radius: 0.156, sink: 0.091 },
  { id: 'halfberry', name: '반쪽 딸기', group: 'fruit', model: 'halfStrawberry', radius: 0.156, sink: 0.078 },
  { id: 'banana', name: '바나나', group: 'fruit', model: 'bananaSlice', radius: 0.143, sink: 0.052 },
  { id: 'blueberry', name: '블루베리', group: 'fruit', model: 'blueberry', radius: 0.085, sink: 0.026 },
  { id: 'cherry', name: '체리', group: 'fruit', model: 'cherry', radius: 0.111, sink: 0.039 },
  { id: 'heart', name: '하트 초콜릿', group: 'dessert', model: 'heartChoco', radius: 0.13, sink: 0.065 },
  { id: 'marshmallow', name: '마시멜로', group: 'dessert', model: 'marshmallow', radius: 0.098, sink: 0.026 },
  { id: 'starcandy', name: '별사탕', group: 'dessert', model: 'starCandy', radius: 0.078, sink: 0.019 },
  { id: 'sprinkles', name: '스프링클', group: 'dessert', model: 'sprinkle', radius: 0.026, mode: 'spray', colors: ['#ff9fbd', '#c7b6ff', '#ffe08a', '#9fdcc8', '#ffffff', '#8fc8ff'] }
];

export const STRAWS = [
  { id: 'pastel', name: '파스텔', shape: 'bendy', colors: ['#cdbfff', '#cdbfff'] },
  { id: 'stripe', name: '스트라이프', shape: 'bendy', colors: ['#ff9fbd', '#ffffff'], stripe: true },
  { id: 'heart', name: '하트', shape: 'straight', colors: ['#ffc2d6', '#ffc2d6'], topper: 'heart', topperColor: '#ff7fa6' },
  { id: 'star', name: '별', shape: 'straight', colors: ['#fff0b0', '#ffffff'], stripe: true, topper: 'star', topperColor: '#ffd35c' }
];

export const ACCESSORIES = [
  { id: 'ribbon', name: '리본', model: 'ribbon', color: '#ffa8c4' },
  { id: 'fruitcharm', name: '딸기 참', model: 'fruitCharm', color: '#f2667f' },
  { id: 'lipcharm', name: '립마스크 참', model: 'lipCharm', color: '#ffb7cc' }
];

export const SYRUPS = [
  { id: 'strawberry', name: '딸기 시럽', color: '#e8496c', kind: 'line' },
  { id: 'blueberry', name: '블루베리 시럽', color: '#6a55c9', kind: 'line' },
  { id: 'caramel', name: '캐러멜 시럽', color: '#d4893b', kind: 'line' },
  { id: 'pearl', name: '반짝 펄', color: '#fff4fb', kind: 'pearl' }
];

export const BACKDROPS = [
  { id: 'shop', name: '스무디샵', top: '#fff3ea', bottom: '#ffe1ea' },
  { id: 'pink', name: '딸기우유', top: '#ffe3ec', bottom: '#ffc3d5' },
  { id: 'lavender', name: '라벤더', top: '#efe9ff', bottom: '#cfc2ff' },
  { id: 'butter', name: '버터', top: '#fff8dc', bottom: '#ffe39b' },
  { id: 'mint', name: '민트', top: '#e9fbf4', bottom: '#bfeadb' },
  { id: 'milk', name: '밀키', top: '#fffdf8', bottom: '#f3e8da' }
];

export const STEPS = [
  { id: 'smoothie', name: '스무디', hint: '스무디를 골라요' },
  { id: 'cup', name: '컵', hint: '컵을 골라요' },
  { id: 'cream', name: '크림', hint: '컵 위를 문지르거나 꾹 버튼을 눌러 크림을 짜요' },
  { id: 'topping', name: '토핑', hint: '토핑을 눌러 올리거나 컵 위로 끌어다 놓아요' },
  { id: 'straw', name: '빨대', hint: '빨대를 골라요' },
  { id: 'syrup', name: '시럽', hint: '크림 위를 문지르면 시럽이 뿌려져요' },
  { id: 'deco', name: '장식', hint: '컵에 달 장식을 골라요' }
];

export const LIMITS = { toppings: 40, sprinkles: 700, creamPoints: 2600, strokePoints: 900, syrupPoints: 1600, history: 60 };

export const byId = (list, id) => list.find(item => item.id === id) || null;

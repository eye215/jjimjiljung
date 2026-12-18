// Brand pack: everything a popup brand swaps lives here (character loader, bone map,
// expressions, backgrounds, frames, logo, effects, sounds). The booth code reads only this
// object, so a new brand is a new file with the same shape (see README.md).
import { createCharacterKit, loadPlushModel, PALETTES } from '../../character.js?v=rpg-60';

const FONT = '"Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif';

// Backgrounds are drawn (no image downloads); `draw(ctx, w, h, t)` may animate with t (seconds).
const backgrounds = [
  { id: 'sauna', name: '찜질방', draw(c, w, h) {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#f7d8b5'); g.addColorStop(.62, '#e9b88a'); g.addColorStop(.63, '#b9784b'); g.addColorStop(1, '#94593a');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    // Wood planks on the wall and a row of round warm lamps.
    c.strokeStyle = 'rgba(150,90,50,.18)'; c.lineWidth = Math.max(2, w / 300);
    for (let x = 0; x < w; x += w / 9) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h * .62); c.stroke(); }
    for (let i = 0; i < 4; i++) { const x = w * (.14 + i * .24), y = h * .12; const r = c.createRadialGradient(x, y, 0, x, y, w * .12); r.addColorStop(0, 'rgba(255,240,200,.9)'); r.addColorStop(1, 'rgba(255,240,200,0)'); c.fillStyle = r; c.fillRect(x - w * .12, y - w * .12, w * .24, w * .24); }
    // Rolled sheep towels on the floor line.
    for (let i = 0; i < 6; i++) { const x = w * (.08 + i * .17), y = h * .64; c.fillStyle = i % 2 ? '#fff4e4' : '#ffd9d0'; c.beginPath(); c.ellipse(x, y, w * .055, w * .035, 0, 0, 7); c.fill(); c.strokeStyle = 'rgba(160,110,80,.35)'; c.beginPath(); c.ellipse(x, y, w * .028, w * .018, 0, 0, 7); c.stroke(); }
  } },
  { id: 'pastel', name: '파스텔', draw(c, w, h) {
    const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#ffe3ec'); g.addColorStop(.5, '#fff4dc'); g.addColorStop(1, '#dff1ff'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(255,255,255,.55)'; for (let i = 0; i < 26; i++) { const x = (i * 197) % w, y = (i * 331) % h; c.beginPath(); c.arc(x, y, w * (.012 + (i % 4) * .006), 0, 7); c.fill(); }
  } },
  { id: 'night', name: '별밤', draw(c, w, h, t = 0) {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#1c2350'); g.addColorStop(1, '#5a3c7a'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) { const x = (i * 263) % w, y = (i * 151) % (h * .8); const a = .4 + .6 * Math.abs(Math.sin(t * 1.5 + i)); c.fillStyle = `rgba(255,250,220,${a})`; c.beginPath(); c.arc(x, y, w * (.002 + (i % 3) * .0015), 0, 7); c.fill(); }
    c.fillStyle = '#fff6cf'; c.beginPath(); c.arc(w * .8, h * .14, w * .07, 0, 7); c.fill(); c.fillStyle = '#2a2d5e'; c.beginPath(); c.arc(w * .77, h * .125, w * .065, 0, 7); c.fill();
  }, animated: true },
  { id: 'hearts', name: '하트', draw(c, w, h) {
    c.fillStyle = '#ffd1dc'; c.fillRect(0, 0, w, h);
    for (let y = 0, row = 0; y < h + w * .1; y += w * .1, row++) for (let x = row % 2 ? w * .05 : 0; x < w + w * .1; x += w * .1) heart(c, x, y, w * .028, 'rgba(255,255,255,.6)');
  } }
];

function heart(c, x, y, s, color) {
  c.fillStyle = color; c.beginPath(); c.moveTo(x, y + s * .9);
  c.bezierCurveTo(x - s * 1.6, y - s * .2, x - s * .6, y - s * 1.3, x, y - s * .45);
  c.bezierCurveTo(x + s * .6, y - s * 1.3, x + s * 1.6, y - s * .2, x, y + s * .9); c.fill();
}
function logo(c, x, y, size, color = '#7a4a2c') {
  c.save(); c.font = `900 ${size}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.lineWidth = size * .22; c.strokeStyle = '#fff8ee'; c.lineJoin = 'round'; c.strokeText('찜질중', x, y); c.fillStyle = color; c.fillText('찜질중', x, y); c.restore();
}
const stamp = () => { const d = new Date(); return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`; };

// Frames draw over the finished photo. `inset` is how much of each edge they cover (0..1),
// so the live preview can show the same border.
const frames = [
  { id: 'none', name: '없음', draw(c, w, h) { logo(c, w * .86, h * .955, w * .045); } },
  { id: 'polaroid', name: '폴라로이드', draw(c, w, h) {
    const side = w * .045, bottom = h * .14; c.fillStyle = '#fffdf8';
    c.fillRect(0, 0, w, side); c.fillRect(0, 0, side, h); c.fillRect(w - side, 0, side, h); c.fillRect(0, h - bottom, w, bottom);
    logo(c, w / 2, h - bottom * .55, w * .07); c.fillStyle = '#b89a86'; c.font = `600 ${w * .028}px ${FONT}`; c.textAlign = 'right'; c.fillText(stamp(), w - side * 1.4, h - bottom * .22);
  } },
  { id: 'sticker', name: '스티커', draw(c, w, h) {
    c.lineWidth = w * .035; c.strokeStyle = '#ff9fb4'; c.strokeRect(w * .02, w * .02, w - w * .04, h - w * .04);
    c.setLineDash([w * .02, w * .02]); c.lineWidth = w * .006; c.strokeStyle = '#fff'; c.strokeRect(w * .045, w * .045, w - w * .09, h - w * .09); c.setLineDash([]);
    heart(c, w * .1, h * .08, w * .04, '#ff7d9c'); heart(c, w * .9, h * .88, w * .05, '#ffb0c2'); logo(c, w * .5, h * .93, w * .06, '#d94f74');
  } },
  { id: 'film', name: '필름', draw(c, w, h) {
    const band = w * .085; c.fillStyle = '#211a17'; c.fillRect(0, 0, band, h); c.fillRect(w - band, 0, band, h);
    c.fillStyle = '#f4ead9'; for (let y = h * .02; y < h; y += h * .06) { c.fillRect(band * .3, y, band * .4, h * .03); c.fillRect(w - band * .7, y, band * .4, h * .03); }
    logo(c, w / 2, h * .94, w * .055, '#3a2620');
  } }
];

// Expression presets combine eye and mouth patches (character.js textures plus a few drawn
// here). `null` shows the model's own baked feature.
const expressions = [
  { id: 'normal', name: '기본', eyes: null, mouth: null },
  { id: 'smile', name: '웃음', eyes: 'happy', mouth: 'smile' },
  { id: 'laugh', name: '활짝', eyes: 'happy', mouth: 'open' },
  { id: 'surprise', name: '놀람', eyes: null, mouth: 'o' },
  { id: 'kiss', name: '뽀뽀', eyes: 'relax', mouth: 'pucker' },
  { id: 'wink', name: '윙크', eyes: 'happy', mouth: 'smile', wink: true },
  { id: 'sleepy', name: '졸림', eyes: 'sleep', mouth: null },
  { id: 'dizzy', name: '어질', eyes: 'dizzy', mouth: 'wavy' }
];

// Manual poses (no camera, or tracking off). Directions in the character's body frame
// (x = the character's left, y = up, z = forward): `upper` = shoulder → elbow,
// `fore` = elbow → wrist, for the character's left arm; the right arm mirrors it unless given.
// The arms are short and the head is big, so "over the head" poses go up beside the head.
const poses = [
  { id: 'idle', name: '기본', arms: null },
  { id: 'wave', name: '손 흔들기', arms: { right: { upper: [-.8, .4, .45], fore: [-.1, .8, .6], swing: true } } },
  { id: 'cheer', name: '만세', arms: { both: { upper: [.8, .45, .4], fore: [.3, .8, .55] } } },
  { id: 'heart', name: '머리 위 하트', arms: { both: { upper: [.75, .45, .5], fore: [-.3, .75, .6] } } },
  { id: 'cheek', name: '볼 하트', arms: { both: { upper: [.45, -.35, .82], fore: [-.35, .75, .55] } }, head: { roll: .16 } },
  { id: 'v', name: '브이', arms: { right: { upper: [-.6, .1, .8], fore: [.05, .9, .4] } }, head: { roll: -.14 } },
  { id: 'open', name: '팔 벌리기', arms: { both: { upper: [.95, .15, .25], fore: [.9, .3, .3] } } },
  { id: 'shy', name: '수줍', arms: { both: { upper: [.25, -.7, .66], fore: [-.6, -.2, .77] } }, head: { pitch: .2, roll: .2 } }
];

export default {
  id: 'jjimjiljung',
  name: '찜질중',
  accent: '#e9876c',
  // Character: returns { kit, createCharacter } using the game's own loader and rig.
  async loadCharacter(renderer) {
    const model = await loadPlushModel();
    const kit = createCharacterKit(renderer, model, {});
    // Friends mode: each extra person gets the next outfit colour.
    const palettes = [PALETTES.peach, PALETTES.lilac, PALETTES.mint];
    return { plush: kit.plush, create: (i = 0) => kit.createCharacter(palettes[i % palettes.length]), height: 1.35, actorScale: .62 };
  },
  // Rig bones the retargeter drives (names inside the GLB). Swap for another rig.
  bones: {
    prefix: 'mixamorig',
    head: 'Head', neck: 'Neck', spine1: 'Spine1', spine2: 'Spine2',
    upperArm: ['LeftArm', 'RightArm'], foreArm: ['LeftForeArm', 'RightForeArm'], hand: ['LeftHand', 'RightHand'],
    // Chibi limits: big head, short arms (radians / unit-vector bounds).
    // maxArmUp: the sleeves are skinned to the torso, so the upper arm stops ~30° above
    // horizontal (higher stretches the cloth); the forearm takes the rest of the reach.
    limits: { yaw: .75, pitch: .45, roll: .45, spineYaw: .4, spineRoll: .3, minArmZ: -.35, maxBend: 2.4, maxArmUp: .5 },
    // Spread head motion over the neck and head so the big head does not snap.
    headShare: { neck: .35, head: .65 },
    // Booth-only skin-weight fix around the shoulders (see stage.js softenShoulders).
    softenShoulders: { radius: .55, reach: .35 }
  },
  backgrounds, frames, expressions, poses,
  // Gesture → effect and preset pose (the plush has mitten hands, no fingers).
  gestures: {
    Victory: { effect: 'sparkle', label: '브이' },
    Open_Palm: { effect: 'sparkle', label: '손바닥' },
    Closed_Fist: { effect: 'flash', label: '주먹' },
    Thumb_Up: { effect: 'sparkle', label: '엄지' },
    ILoveYou: { effect: 'heart', label: '사랑해' },
    FingerHeart: { effect: 'heart', label: '손가락 하트' },
    // Read from the body pose (retarget.js poseGesture). `pose` = preset used when the arms
    // themselves are out of frame.
    HeadHeart: { effect: 'heart', label: '머리 위 하트', pose: 'heart' },
    CheekHeart: { effect: 'heart', label: '볼 하트', pose: 'cheek' },
    Wave: { effect: 'sparkle', label: '안녕!', pose: 'wave' }
  },
  // Expression-reactive effects.
  reactions: { smile: 'sparkle', laugh: 'sparkle', kiss: 'heart', wink: 'heart' },
  drawLogo: logo,
  heart,
  output: { width: 1080, height: 1440 }
};

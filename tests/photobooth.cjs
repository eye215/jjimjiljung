// Photo booth PoC: pure retargeting math (no browser).
const assert = require('node:assert/strict');
(async () => {
  const r = await import('../photobooth/retarget.js');
  const limits = { yaw: .75, pitch: .45, roll: .45, spineYaw: .4, spineRoll: .3, minArmZ: -.35, maxBend: 2.4, maxArmUp: .5 };
  // One Euro: converges to a held value, passes the first sample through.
  const f = new r.OneEuro(1, .02); assert.equal(f.filter(1, 0), 1); let v = 0; for (let i = 1; i <= 60; i++) v = f.filter(2, i / 30); assert(Math.abs(v - 2) < .02);
  // Arm limits: never behind the body, raised arm capped, elbow fold capped.
  let a = r.limitArm(0, [0, 0, -1], [0, -1, 0], limits); assert(a.upper[2] >= -.36);
  a = r.limitArm(0, [0, 1, 0], [0, 1, 0], limits); assert(a.upper[1] <= .51 && a.upper[0] > .8, 'raised arm goes out to the side'); assert(a.fore[1] > .9, 'forearm keeps the reach');
  a = r.limitArm(1, [-1, 0, 0], [1, 0, 0], limits); const bend = Math.acos(a.upper[0] * a.fore[0] + a.upper[1] * a.fore[1] + a.upper[2] * a.fore[2]); assert(bend <= 2.41);
  // Expressions from blendshapes.
  const e = o => r.classifyExpression({ smile: 0, jaw: 0, pucker: 0, blinkL: 0, blinkR: 0, ...o }).id;
  assert.equal(e({}), 'normal'); assert.equal(e({ smile: .8 }), 'smile'); assert.equal(e({ smile: .6, jaw: .5 }), 'laugh'); assert.equal(e({ jaw: .6 }), 'surprise');
  assert.equal(e({ pucker: .7 }), 'kiss'); assert.equal(e({ blinkL: .9, blinkR: .1 }), 'wink'); assert.equal(e({ blinkL: .9, blinkR: .9 }), 'sleepy');
  // Mirroring: the user's left arm drives the character's right arm when mirrored.
  const brand = { bones: { limits } };
  const world = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0, v: 1 })), image = Array.from({ length: 33 }, () => ({ x: .5, y: .5, v: 1 }));
  Object.assign(world[11], { x: .2, y: -.5 }); Object.assign(world[12], { x: -.2, y: -.5 });
  Object.assign(world[13], { x: .5, y: -.5 }); Object.assign(world[15], { x: .8, y: -.5 }); // user's left arm straight out
  Object.assign(world[14], { x: -.2, y: -.2 }); Object.assign(world[16], { x: -.2, y: .1 }); // right arm down
  const pose = { world, image };
  let out = r.createRetargeter(brand).solve({ pose }, { mirror: false, now: 1 });
  assert(out.arms[0].upper[0] > .9, 'unmirrored: character left arm out to its left (+x)');
  out = r.createRetargeter(brand).solve({ pose }, { mirror: true, now: 1 });
  assert(out.arms[1].upper[0] < -.9, 'mirrored: character right arm out to its right (-x)');
  assert(out.arms[0].upper[1] < -.9, 'mirrored: the other arm hangs down');
  // Head roll flips with the mirror; pitch does not.
  const face = { yaw: .2, pitch: .1, roll: .15, blinkL: 0, blinkR: 0, smile: 0, jaw: 0, pucker: 0 };
  const h1 = r.createRetargeter(brand).solve({ face }, { mirror: true, now: 1 }).head, h2 = r.createRetargeter(brand).solve({ face }, { mirror: false, now: 1 }).head;
  assert(h1.roll < 0 && h2.roll > 0 && h1.yaw < 0 && h2.yaw > 0 && h1.pitch === h2.pitch);
  // Finger heart: thumb and index tips touch, other fingers curled.
  const pts = Array.from({ length: 21 }, () => ({ x: .5, y: .5 })); pts[0] = { x: .5, y: .7 }; pts[9] = { x: .5, y: .5 }; pts[5] = { x: .45, y: .55 };
  pts[4] = { x: .5, y: .38 }; pts[8] = { x: .51, y: .39 }; for (const [tip, pip] of [[12, 10], [16, 14], [20, 18]]) { pts[pip] = { x: .52, y: .52 }; pts[tip] = { x: .52, y: .6 }; }
  assert(r.isFingerHeart(pts));
  console.log('PASS photobooth retarget');
})().catch(e => { console.error(e); process.exit(1); });

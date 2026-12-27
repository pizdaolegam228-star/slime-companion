import * as THREE from 'three';

let W = innerWidth, H = innerHeight, S = 70;
const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(W, H);
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(0, W, H, 0, -2000, 2000);
camera.position.z = 1000;
addEventListener('resize', () => {
  let k = 3; while (k > 0 && s < startOf(k)) k--;
  const part = (s - startOf(k)) / lengths()[k];
  W = innerWidth; H = innerHeight; renderer.setSize(W, H);
  camera.right = W; camera.top = H; camera.updateProjectionMatrix();
  s = startOf(k) + part * lengths()[k];
});

// ---------- body ----------
const NU = 96, NV = 40;
const geo = new THREE.BufferGeometry();
const pos = new Float32Array((NU + 1) * (NV + 1) * 3), uv = new Float32Array((NU + 1) * (NV + 1) * 2), idx = [];
for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) uv.set([i / NU, j / NV], (j * (NU + 1) + i) * 2);
for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
  const a = j * (NU + 1) + i, b = a + 1, c = a + NU + 1, d = c + 1;
  idx.push(a, c, b, b, c, d);
}
geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
geo.setIndex(idx);

const shape = { sy: 1, shear: 0, drip: 0, flare: 1, air: 0, t: 0 };
// point of the slime surface: u around the body (PI/2 faces the viewer), v from base (0) to top (1)
function point(u, v, out) {
  const t = shape.t, h = Math.sin(v * Math.PI / 2);
  let r = 0.86 * Math.pow(Math.max(0, 1 - Math.pow(h, 2.3)), 0.55);
  const low = Math.exp(-h * 8);
  r += 0.34 * low * shape.flare;
  r *= 1 + low * (0.06 * Math.sin(5 * u + 1 + t * 1.3) + 0.04 * Math.sin(3 * u - t)) * shape.flare;
  const d = shape.drip;
  r *= 1 - d * 0.38 * Math.sin(Math.PI * Math.min(1, h * 1.25)) + d * 0.2 * Math.exp(-((h - 0.85) ** 2) * 40);
  const sx = 1 / Math.sqrt(shape.sy);
  const y = h * 1.18 * shape.sy * (1 + d * h);
  const ripple = 1 + 0.012 * Math.sin(u * 4 + h * 7 + t * 2.4) * h;
  let px = r * Math.cos(u) * sx * ripple + shape.shear * h * h, py = y, pz = r * Math.sin(u) * sx * 0.72;
  if (shape.air > 0) { // off the surface the slime gathers into a soft ball with a closed bottom
    const a = -Math.PI / 2 + Math.PI * Math.pow(v, .75), br = 1.02 * Math.cos(a) * (1 - .17 * Math.sin(a)) * ripple; // heavier at the bottom
    px += (br * Math.cos(u) - px) * shape.air;
    py += (.72 * (1 + Math.sin(a)) - py) * shape.air;
    pz += (br * Math.sin(u) * .72 - pz) * shape.air;
  }
  return out.set(px * S, py * S, pz * S);
}
const tmp = new THREE.Vector3();
function updateBody() {
  for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
    point(i / NU * Math.PI * 2, j / NV, tmp);
    const p = world(tmp.x, tmp.y);
    pos.set([p.x, p.y, tmp.z], (j * (NU + 1) + i) * 3);
  }
  geo.attributes.position.needsUpdate = true;
  geo.computeVertexNormals();
  // weld the seam so no line shows
  const n = geo.attributes.normal.array;
  for (let j = 0; j <= NV; j++) {
    const a = j * (NU + 1) * 3, b = a + NU * 3;
    for (let k = 0; k < 3; k++) n[a + k] = n[b + k] = (n[a + k] + n[b + k]) / 2;
  }
}
const vert = `varying vec3 n; varying vec2 vUv; uniform float grow;
  void main(){ vUv=uv; n=normalize(normalMatrix*normal);
    vec4 p=modelViewMatrix*vec4(position,1.); p.xy+=n.xy*grow; p.z-=grow*3.; gl_Position=projectionMatrix*p; }`;
const bodyMat = new THREE.ShaderMaterial({
  side: THREE.DoubleSide, transparent: true, uniforms: { grow: { value: 0 } }, vertexShader: vert,
  fragmentShader: `varying vec3 n; varying vec2 vUv;
    void main(){
      vec3 N=normalize(n); if(!gl_FrontFacing) N=-N;
      vec3 light=vec3(.54,.84,.45), mid=vec3(.47,.78,.32), dark=vec3(.36,.70,.28);
      float side=smoothstep(.02,.2,dot(N,normalize(vec3(-.45,.45,.77)))-.62);
      vec3 c=mix(mid,light,side);
      float p1=length((vUv-vec2(.10,.42))*vec2(9.,4.5)), p2=length((vUv-vec2(.33,.2))*vec2(8.,8.)), p3=length((vUv-vec2(.19,.14))*vec2(14.,11.));
      c=mix(c,dark,(1.-smoothstep(.85,1.,min(p1,min(p2,p3))))*.8);
      c=mix(c,vec3(.63,.91,.40),smoothstep(.45,.8,1.-abs(N.z))*.75);
      gl_FragColor=vec4(c,.95);
    }`
});
const lineMat = new THREE.ShaderMaterial({
  side: THREE.DoubleSide, uniforms: { grow: { value: 4 } }, vertexShader: vert,
  fragmentShader: `void main(){ gl_FragColor=vec4(.25,.55,.22,1.); }`
});
const slime = new THREE.Group();
const body = new THREE.Mesh(geo, bodyMat), line = new THREE.Mesh(geo, lineMat);
line.renderOrder = 0; body.renderOrder = 1; body.frustumCulled = line.frustumCulled = false;
slime.add(line, body);

// ---------- eyes and glints (drawn on top of the body) ----------
const disc = new THREE.CircleGeometry(1, 40);
function oval(color, order, opacity = 1) {
  const m = new THREE.Mesh(disc, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false }));
  m.renderOrder = order; slime.add(m); return m;
}
const eyeL = { rim: oval(0x161815, 3), ball: oval(0x1b1d1a, 4), glint: oval(0x6c6f6a, 5) };
const eyeR = { rim: oval(0x161815, 3), ball: oval(0xff8a0f, 4), glint: oval(0xffc83d, 5) };
const glints = [[2.55, .7, .085, .2, -.75], [2.0, .86, .055, .055, 0], [2.45, .42, .035, .035, 0], [2.4, .17, .15, .07, .45]]
  .map(g => ({ g, m: oval(0xdcfcb8, 2, .95) }));
scene.add(slime);
const falling = new THREE.Group(); scene.add(falling);
{ const a = new THREE.Mesh(disc, new THREE.MeshBasicMaterial({ color: 0x3f8a34 })), b = a.clone();
  b.material = new THREE.MeshBasicMaterial({ color: 0x86d655 }); a.scale.set(10, 13, 1); b.scale.set(7, 10, 1); b.position.z = 1; falling.add(a, b); falling.visible = false; }

// ---------- path along the screen edges ----------
// s is the distance along the screen perimeter. Near a corner the body is blended between the two
// sides, so it flows round instead of turning like a rigid picture.
const sides = () => [ // origin, tangent, inward normal: floor, right, ceiling, left
  [0, 0, 1, 0, 0, 1], [W, 0, 0, 1, -1, 0], [W, H, -1, 0, 0, -1], [0, H, 0, -1, 1, 0]];
const lengths = () => [W, H, W, H];
const total = () => 2 * (W + H);
const startOf = k => lengths().slice(0, k).reduce((a, b) => a + b, 0);
const middle = k => startOf(k) + lengths()[k] / 2;
const zone = () => Math.min(4.6 * S, H * .9);
function corner(u) { // nearest corner j (start of side j) and signed distance from it
  const len = total(); u = ((u % len) + len) % len;
  let j = 0, t = 1e9;
  for (let k = 0; k < 4; k++) { let d = u - startOf(k); d -= len * Math.round(d / len); if (Math.abs(d) < Math.abs(t)) { t = d; j = k; } }
  const k = Math.max(0, Math.min(1, t / zone() + .5));
  return { j, t, w: k * k * (3 - 2 * k) };
}
function onPath(u, y) {
  const { j, t, w } = corner(u), f = sides(), a = f[(j + 3) % 4], b = f[j], la = lengths()[(j + 3) % 4];
  // the base follows both edges exactly; the height direction turns gradually from one side to the other
  const nx = (1 - w) * a[4] + w * b[4], ny = (1 - w) * a[5] + w * b[5], n = Math.hypot(nx, ny);
  const [o, d] = t < 0 ? [a, la + t] : [b, t];
  return { x: o[0] + o[2] * d + nx / n * y, y: o[1] + o[3] * d + ny / n * y };
}
function weights(u) { const { j, w } = corner(u), r = [0, 0, 0, 0]; r[(j + 3) % 4] += 1 - w; r[j] += w; return r; }
const angleDiff = (to, from) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

// ---------- behaviour ----------
const rnd = (a, b) => a + Math.random() * (b - a);
let s = W * 0.6, mode = 'idle', until = 3, dir = 1, now = 0, phase = 0;
let cursor = { x: W / 2, y: H / 2 }, watchUntil = 0, nextWatch = 3, blinkAt = 2;
let free = null, grab = null, over = false, squash = 0, squashV = 0;
let drop = null, nextDrop = 4;
let mix = 0, held = { x: 0, y: 0, a: 0 };
// jelly: stretch as a vector with a doubled angle (length = amount), driven by a loose spring
const jelly = { x: 0, y: 0, vx: 0, vy: 0 };
function kick(angle, amount) { jelly.vx += Math.cos(2 * angle) * amount; jelly.vy += Math.sin(2 * angle) * amount; }
function wobble(dt, tx, ty) {
  for (let t = dt; t > 0; t -= .008) {
    const h = Math.min(.008, t);
    jelly.vx += ((tx - jelly.x) * 260 - jelly.vx * 10) * h; jelly.vy += ((ty - jelly.y) * 260 - jelly.vy * 10) * h;
    jelly.x += jelly.vx * h; jelly.y += jelly.vy * h;
  }
}
// On a surface: the upper body is one round dome that turns gradually in a corner and is squashed
// against the screen edges; the base flows exactly along the edges.
function attached(x, y) {
  const o = onPath(s, 0), a = facing(s), c = Math.cos(a), d = Math.sin(a);
  const w = corner(s).w, up = y + 1.6 * S * w * (1 - w) * Math.min(1, Math.max(0, y) / S); // do not sink into the corner
  const px = Math.max(0, Math.min(W, o.x + x * c - up * d)), py = Math.max(0, Math.min(H, o.y + x * d + up * c));
  const q = onPath(s + x, y), low = Math.exp(-Math.max(0, y) / (.3 * S));
  return { x: px + (q.x - px) * low, y: py + (q.y - py) * low };
}
function facing(u) { // tangent angle, turning smoothly round the corners
  const { j, w } = corner(u), f = sides(), a = f[(j + 3) % 4], b = f[j];
  return Math.atan2(-((1 - w) * a[4] + w * b[4]), (1 - w) * a[5] + w * b[5]);
}
// slime coordinates in pixels (x along the surface, y away from it) -> screen, y up
function world(x, y) {
  const p = free && mix === 1 ? { x: 0, y: 0 } : attached(x, y);
  if (mix > 0) {
    const c = Math.cos(held.a), d = Math.sin(held.a), mid = .72 * S;
    let rx = x * c - (y - mid) * d, ry = x * d + (y - mid) * c;
    const k = Math.min(.36, Math.hypot(jelly.x, jelly.y)), f = Math.atan2(jelly.y, jelly.x) / 2, fc = Math.cos(f), fs = Math.sin(f);
    const along = (rx * fc + ry * fs) * (1 + k), across = (ry * fc - rx * fs) / (1 + k);
    rx = along * fc - across * fs; ry = along * fs + across * fc;
    // whatever sticks out of the screen gets flattened against the edge
    const hx = Math.max(0, Math.min(W, held.x + rx)), hy = Math.max(0, Math.min(H, held.y + ry));
    p.x += (hx - p.x) * mix; p.y += (hy - p.y) * mix;
  }
  return p;
}
const tangent = (x, y) => { const a = world(x - 2, y), b = world(x + 2, y); return Math.atan2(b.y - a.y, b.x - a.x); };
function choose() {
  const c = corner(s);
  if (mode === 'crawl' && Math.abs(c.t) < zone() / 2) { until = now + 1; return; } // do not stop halfway round a corner
  const side = weights(s).indexOf(Math.max(...weights(s)));
  if (mode === 'crawl' && Math.random() < (side === 0 ? .65 : .35)) { mode = 'idle'; until = now + rnd(4, side === 0 ? 14 : 8); }
  else { if (mode === 'idle') dir = Math.random() < .5 ? -1 : 1; mode = 'crawl'; until = now + rnd(6, 18); }
}

// ---------- hunting the cursor ----------
let hunt = null, hunting = true, nextHunt = rnd(10, 20), movedAt = -9, quietUntil = 0, frozen = false;
const settled = () => Math.abs(corner(s).t) >= zone() / 2; // not in the middle of a corner
function stopHunt() { hunt = null; nextHunt = now + rnd(15, 40); }
function detach() { // from the surface into the air, keeping the body where it is
  const o = world(0, 0), a = tangent(0, .6 * S), mid = .72 * S;
  held = { x: o.x - mid * Math.sin(a), y: o.y + mid * Math.cos(a), a }; // centre of the body
  free = { x: held.x, y: held.y - mid, vx: 0, vy: 0 }; mix = 1;
}
function pounce() {
  detach();
  free.x = Math.max(S, Math.min(W - S, free.x)); free.y = Math.max(0, Math.min(H - 1.56 * S, free.y));
  const x = Math.max(S, Math.min(W - S, cursor.x)), y = Math.max(0, Math.min(H - 1.6 * S, H - cursor.y - .72 * S));
  const T = Math.max(.38, Math.min(.8, Math.hypot(x - free.x, y - free.y) / 900));
  free.vx = Math.max(-1800, Math.min(1800, (x - free.x) / T));
  free.vy = (y - free.y) / T + 1100 * T;
  if (free.y < S) free.vy = Math.max(650, free.vy); // always a real hop off the floor
  free.vy = Math.min(2100, free.vy);
  hunt = { phase: 'leap', caught: false };
  kick(Math.atan2(free.vy, free.vx), 3);
}

// ---------- mouse ----------
function local(px, py) { // screen point -> slime coordinates (units of S)
  const o = world(0, 0), a = -tangent(0, .6 * S), dx = px - o.x, dy = (H - py) - o.y;
  return { x: (dx * Math.cos(a) - dy * Math.sin(a)) / S, y: (dx * Math.sin(a) + dy * Math.cos(a)) / S };
}
let sentAt = 0; // repeated once a second: Windows can lose the window's click setting, e.g. after sleep
function setOver(v) {
  const t = performance.now();
  if (v === over && t - sentAt < 1000) return;
  over = v; sentAt = t; window.host.hit(v); document.body.style.cursor = v ? 'grab' : '';
}
window.host.on('cursor', c => {
  if (frozen) return;
  if (Math.hypot(c.x - cursor.x, c.y - cursor.y) > 4) movedAt = now;
  if (Math.hypot(c.x - cursor.x, c.y - cursor.y) > 60 && now > nextWatch - 3) watchUntil = now + 2.5;
  cursor = c;
  const m = world(0, .55 * S * shape.sy * (1 + shape.drip));
  setOver(!!grab || hunt?.phase !== 'leap' && now > quietUntil && Math.hypot(c.x - m.x, H - c.y - m.y) < 1.1 * S);
});
// After a long uptime Windows can swallow the button press: no mousedown comes and moves report no
// button held. The main process still learns about the click and reports it as 'press'.
let upAt = -1e9;
const justPressed = () => grab && performance.now() - grab.born < 150;
function press(cx, cy, eaten) {
  release();
  stopHunt();
  grab = { x: cx, y: H - cy, vx: 0, vy: 0, t: performance.now(), born: performance.now(), moved: 0, eaten };
  if (free) { // caught in mid air: hold it where it is
    grab.ox = free.x - grab.x; grab.oy = free.y - grab.y; free.vx = free.vy = 0;
  }
}
function lostPress(p) { // ignored when the usual mousedown came too, or the button is already up again
  if (over && !justPressed() && performance.now() - upAt > 100) press(p.x, p.y, true);
}
window.host.on('press', lostPress);
addEventListener('mousedown', e => {
  if (e.button !== 0 || !over) return;
  if (justPressed() && grab.eaten) grab.eaten = false; // 'press' was just faster
  else press(e.clientX, e.clientY, false);
});
function lift() { // the slime leaves the surface only once the mouse really moves
  detach();
  grab.ox = free.x - grab.x; grab.oy = free.y - grab.y;
  kick(Math.PI / 2, 4);
}
addEventListener('mousemove', e => {
  if (!grab) return;
  if (!grab.eaten && !(e.buttons & 1)) return release();
  const x = e.clientX, y = H - e.clientY, t = performance.now(), dt = Math.max(8, t - grab.t) / 1000;
  grab.vx += ((x - grab.x) / dt - grab.vx) * .6; grab.vy += ((y - grab.y) / dt - grab.vy) * .6;
  grab.moved += Math.hypot(x - grab.x, y - grab.y); Object.assign(grab, { x, y, t });
  if (!free && grab.moved > 5) lift();
});
addEventListener('mouseup', e => { if (e.button === 0) { upAt = performance.now(); release(); } });
addEventListener('blur', () => release());
function release() {
  if (!grab) return;
  if (!free) squashV = -4;
  else if (grab.moved > 5) {
    if (performance.now() - grab.t > 120) grab.vx = grab.vy = 0;
    free.vx = Math.max(-2200, Math.min(2200, grab.vx)); free.vy = Math.max(-2200, Math.min(2200, grab.vy));
    // put down gently next to a wall or the ceiling: it sticks there
    const near = S * 1.6, slow = Math.hypot(free.vx, free.vy) < 500;
    if (slow && grab.x < near) land(3, grab.y); else if (slow && grab.x > W - near) land(1, grab.y); else if (slow && grab.y > H - near) land(2, grab.x);
  }
  grab = null;
}
function land(side, at) {
  const m = lengths()[side], r = zone() / 2;
  const along = [at, at, W - at, H - at][side];
  s = startOf(side) + Math.max(r, Math.min(m - r, along));
  free = null; mode = 'idle'; until = now + 4; squashV = -5;
}
window.host.on('go', where => { const side = { bottom: 0, right: 1, top: 2, left: 3 }[where]; stopHunt(); s = middle(side); free = null; mix = 0; mode = 'idle'; until = now + 5; squashV = -4; });
window.host.on('size', v => { S = v; });
window.host.on('hunt', v => { hunting = v; if (!v && hunt && hunt.phase !== 'leap') stopHunt(); });

// ---------- frame ----------
const ease = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
let look = { x: 0, y: 0 };
function step(dt) {
  now += dt; shape.t = now;
  let sy = 1, shear = 0, drip = 0, flare = 1;
  squashV += (-squash * 130 - squashV * 9) * dt; squash += squashV * dt * .3;

  // mouse events stopped coming although the cursor has gone elsewhere: the release was lost
  if (grab && performance.now() - grab.t > 500 && Math.hypot(cursor.x - grab.x, H - cursor.y - grab.y) > 60) release();
  let tx = 0, ty = 0; // what the jelly is pulled towards
  if (free) {
    if (grab) { // it follows the mouse on an elastic, so it swings and overshoots a little
      for (let t = dt; t > 0; t -= .008) {
        const h = Math.min(.008, t);
        free.vx += ((grab.x + grab.ox - free.x) * 320 - free.vx * 22) * h; free.vy += ((grab.y + grab.oy - free.y) * 320 - free.vy * 22) * h;
        free.x += free.vx * h; free.y += free.vy * h;
      }
      // while carried it stays fully on screen
      free.x = Math.max(1.05 * S, Math.min(W - 1.05 * S, free.x)); free.y = Math.max(0, Math.min(H - 1.56 * S, free.y));
      grab.vx *= Math.exp(-6 * dt); grab.vy *= Math.exp(-6 * dt);
      ty = 0; tx = -.1; // hanging: gravity draws it out downwards
    } else {
      free.vy -= 2200 * dt; free.x += free.vx * dt; free.y += free.vy * dt; free.vx *= Math.exp(-.3 * dt);
      const hit = (v, angle) => { if (Math.abs(v) > 150) kick(angle, -Math.min(9, Math.abs(v) / 170)); };
      if (free.x < S) { free.x = S; hit(free.vx, 0); free.vx *= -.55; }
      if (free.x > W - S) { free.x = W - S; hit(free.vx, 0); free.vx *= -.55; }
      if (free.y > H - 1.45 * S) { free.y = H - 1.45 * S; hit(free.vy, Math.PI / 2); free.vy *= -.4; }
      if (free.y <= 0) {
        const v = -free.vy; free.y = 0; hit(v, Math.PI / 2);
        if (v > 550) { free.vy = v * .38; free.vx *= .75; }
        else { land(0, free.x); squashV = -Math.min(8, 3 + v / 120); }
      }
    }
    if (free) {
      const speed = Math.hypot(free.vx, free.vy), k = Math.min(.24, speed / 6000), f = 2 * Math.atan2(free.vy, free.vx);
      tx += k * Math.cos(f); ty += k * Math.sin(f);
    }
  }
  if (free && hunt?.phase === 'leap' && Math.hypot(cursor.x - free.x, H - cursor.y - free.y - .72 * S) < 1.1 * S) hunt.caught = true;
  if (free && !Number.isFinite(free.x + free.y + free.vx + free.vy)) { s = middle(0); free = null; mix = 0; grab = null; } // never let it disappear
  wobble(dt, tx, ty);
  shape.air = ease(shape.air, free ? 1 : 0, free ? 12 : 18, dt);
  if (free) {
    mix = 1; held.x = free.x; held.y = free.y + .72 * S; held.a += angleDiff(0, held.a) * (1 - Math.exp(-12 * dt));
  } else {
    if (mix > 0) { held.a += angleDiff(tangent(0, .6 * S), held.a) * (1 - Math.exp(-14 * dt)); mix *= Math.exp(-9 * dt); if (mix < .004) mix = 0; }
    if (hunt?.phase === 'leap') { // landed
      quietUntil = now + 1.2; setOver(false);
      if (hunt.caught) hunt = { phase: 'joy', t: now }; else stopHunt();
    }
    // notices a moving cursor now and then
    if (hunting && !hunt && !grab && !over && now > nextHunt && now - movedAt < .3 && settled())
      hunt = { phase: weights(s)[0] > .99 ? 'stalk' : 'aim', t: now };
    if (!hunt && now > until) choose();
    const [floor, right, ceil, left] = weights(s);
    if (hunt?.phase === 'stalk') { // sneaks up, pressed low
      const dx = cursor.x - s; dir = Math.sign(dx) || 1;
      phase += dt * 9; sy = .82 - .05 * Math.sin(phase); shear = -dir * .14; flare = 1.15;
      const next = s + dir * S * 2.1 * dt;
      if (Math.abs(dx) < 3.5 * S || now - hunt.t > 3.5 || Math.abs(corner(next).t) < zone() / 2) hunt = { phase: 'aim', t: now };
      else s = next;
    } else if (hunt?.phase === 'aim') { // crouches and wiggles before the jump
      const k = Math.min(1, (now - hunt.t) / .35);
      sy = 1 - .36 * k; shear = .13 * k * Math.sin(now * 26); flare = 1 + .25 * k;
      if (now - hunt.t > .85) pounce();
    } else if (hunt?.phase === 'joy') { // got it: a happy little dance of jelly
      sy = 1 + .22 * Math.sin((now - hunt.t) * 17);
      if (now - hunt.t > 1.1) stopHunt();
    } else if (mode === 'crawl') {
      phase += dt * 4.2;
      s += dir * S * .75 * dt * (1 + .8 * Math.cos(phase));
      sy = 1 - .13 * Math.sin(phase); shear = -dir * (.1 * floor + .24 * (1 - floor)); flare = 1.1;
    } else sy = 1 + .035 * Math.sin(now * 2.2);
    s = ((s % total()) + total()) % total();
    shear += .12 * (left - right); // weight pulls it down the wall
    if (ceil > 0) { // ceiling: stretches down as if about to drip
      const k = Math.pow(Math.max(0, Math.sin(now * 1.15)), 2);
      drip = ceil * ceil * (.22 + .38 * k); flare += .15 * ceil; sy *= 1 - .05 * ceil;
      if (!drop && now > nextDrop && k > .9 && ceil > .99) { const p = world(shape.shear * S, S * 1.18 * (1 + drip) * sy); drop = { x: p.x, y: p.y, v: 0 }; }
    }
  }

  // looking at the mouse now and then
  if (mode === 'idle' && now > nextWatch) { watchUntil = now + rnd(2.5, 6); nextWatch = watchUntil + rnd(3, 8); }
  const l = local(cursor.x, cursor.y), watching = now < watchUntil || grab || hunt;
  let gx = 0, gy = 0;
  if (watching) { const d = Math.max(3, Math.hypot(l.x, l.y - .6)); gx = l.x / d; gy = (l.y - .6) / d; }
  else if (mode === 'crawl') gx = dir * .8;
  look.x = ease(look.x, gx, 9, dt); look.y = ease(look.y, gy, 9, dt);
  if (watching && !free && mode === 'idle') shear += look.x * .1;

  shape.sy = ease(shape.sy, sy, 18, dt); shape.shear = ease(shape.shear, shear, 10, dt);
  shape.drip = ease(shape.drip, drip, 6, dt); shape.flare = ease(shape.flare, flare, 8, dt);
  const keep = shape.sy;
  shape.sy = Math.max(.6, Math.min(1.5, keep + squash));
  updateBody();

  if (now > blinkAt + .14) blinkAt = now + rnd(2, 6);
  const shut = now > blinkAt ? .12 : 1;
  const eye = (e, u, rx, ry, rim) => {
    point(u - look.x * .28, .43 + look.y * .09, tmp);
    const fy = .5 * S * shape.sy * (1 + shape.drip * .7), fx = shape.shear * .25 * S - look.x * .1 * S;
    const f = world(fx, fy), a = tangent(fx, fy);
    const dx = tmp.x + look.x * S * .05 - fx, dy = tmp.y + look.y * S * .04 - fy;
    const p = { x: f.x + dx * Math.cos(a) - dy * Math.sin(a), y: f.y + dx * Math.sin(a) + dy * Math.cos(a) };
    const x = p.x, y = p.y, c = Math.cos(a), d = Math.sin(a);
    e.rim.rotation.z = e.ball.rotation.z = e.glint.rotation.z = a;
    e.rim.position.set(x, y, 500); e.rim.scale.set((rx + rim) * S, (ry + rim) * S * shut, 1);
    e.ball.position.set(x, y, 501); e.ball.scale.set(rx * S, ry * S * shut, 1);
    const ox = (look.x * .03 - .035) * S, oy = (.07 + look.y * .02) * S * shut;
    e.glint.position.set(x + ox * c - oy * d, y + ox * d + oy * c, 502);
    e.glint.scale.set(.04 * S, .06 * S * shut, 1);
  };
  eye(eyeL, Math.PI / 2 + .5, .14, .19, 0);
  eye(eyeR, Math.PI / 2 - .5, .11, .16, .035);
  for (const { g: [u, v, rx, ry, rot], m } of glints) {
    point(u, v, tmp); const p = world(tmp.x, tmp.y); m.position.set(p.x, p.y, 400); m.scale.set(rx * S, ry * S, 1); m.rotation.z = rot + tangent(tmp.x, tmp.y);
  }
  shape.sy = keep;

  if (drop) {
    drop.v += 900 * dt; drop.y -= drop.v * dt; falling.visible = true; falling.position.set(drop.x, drop.y, 0); falling.scale.setScalar(S / 70);
    if (drop.y < -20) { drop = null; falling.visible = false; nextDrop = now + rnd(3, 9); }
  }
  renderer.render(scene, camera);
}
let last = performance.now();
renderer.setAnimationLoop(t => { step(Math.min(.05, Math.max(0, (t - last) / 1000))); last = t; });

window.slime = {
  // used by the automated screenshots
  test(o) {
    if (o.side !== undefined) { s = middle(o.side); free = null; mix = 0; }
    if (o.s !== undefined) { s = o.s; free = null; mix = 0; }
    if (o.mode) { mode = o.mode; until = now + 99; }
    if (o.dir) dir = o.dir;
    if (o.watch) watchUntil = now + 99;
    if (o.cursor) cursor = o.cursor;
    if (o.over !== undefined) over = o.over;
    if (o.press) lostPress(o.press);
    if (o.size) S = o.size;
    if (o.noBlink) blinkAt = 1e9;
    if (o.frozen !== undefined) frozen = o.frozen;
    if (o.hunt) { nextHunt = 0; movedAt = now + 99; }
    if (o.noHunt) { hunt = null; nextHunt = 1e9; }
  },
  state: () => { const o = world(0, 0); return { x: o.x, y: H - o.y, s, free: !!free, hunt: hunt?.phase || null, caught: !!hunt?.caught, over }; }
};

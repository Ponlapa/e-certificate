// AR certificate page: camera background + three.js hologram scene.
import * as THREE from 'three';
import { makeCanvas, drawPanel, drawPlatformTop, drawBeam, drawDot, drawOrb, drawBackdrop, thaiDate, textBoxes, selfieLayout, drawSelfieStatic, drawSelfieSign, drawSelfieMascot } from './art.js?v=20261218-1146';

// stamped by `node tools/build.js --stamp` before each publish (also the ?v= cache busters)
const APP_VERSION = '20261218-1146';

const CFG = window.CERT_CONFIG;
const $ = (id) => document.getElementById(id);
const video = $('cam');
const glCanvas = $('gl');

// ---------------------------------------------------------------- motion tuning (one place)
// 2026-12-12: user found the overlay too fast → everything roughly halved.
const MOTION = {
  orbitSpeed: 0.125, orbitSwing: 0.35,   // auto orbit: rad/s phase, ±20° swing
  tiltSpeed: 0.1, tiltSwing: 0.04,
  zoomSpeed: 0.09, zoomSwing: 0.04,
  dragYaw: 0.004, dragPitch: 0.002,      // rad per pixel (full-width swipe ≈ 90°)
  inertia: 0.85,                         // per-frame decay of drag spin
  gyroGain: 0.6, gyroSmooth: 0.07,       // phone turn → view turn; lower smooth = calmer
  // 2026-12-12: user — scene must stay on screen → gyro is a small tilt only, and the
  // reference angle follows the phone so the scene drifts back to centre when held still.
  gyroMax: 0.04,                         // rad (~2.3°) max view turn from the gyro
  gyroRecenter: 0.8,                     // 1/s: how fast the reference follows the phone (~1–2 s)
  orbSpeed: 0.11, orbBobSpeed: 0.65, orbBob: 0.12,
  ringSpeed: 0.1, beamPulse: 1.5,
  panelBobSpeed: 0.6, panelBob: 0.04,
  mascotBobSpeed: 0.8, mascotBob: 0.04, modelSway: 0.25,
  particleMin: 0.12, particleRand: 0.3
};

// ---------------------------------------------------------------- data
let mode = 'ar';            // 'ar' = hologram scene (opens first) | 'selfie' = photo frame (mode 2)
let facing = 'environment'; // camera in use: 'environment' (back) | 'user' (front)
let cert = window.CertLink.parseHash(location.hash);
let demo = false;
function recipient() {
  if (cert) {
    // one name holding English + Thai (LPB#1 QR already issued, 2026-12-17) → Thai line + English line
    const sp = !cert.nameEn ? window.CertLink.splitMixedName(cert.name) : null;
    if (sp) return { name: sp.th, nameEn: sp.en, date: cert.date || CFG.defaultDate };
    return { name: cert.name, nameEn: cert.nameEn || '', date: cert.date || CFG.defaultDate };
  }
  return { name: 'ตัวอย่าง ชื่อ-นามสกุล', nameEn: 'Sample Name', date: CFG.defaultDate };
}

document.title = CFG.pageTitle;
$('title').textContent = CFG.pageTitle;
$('startKicker').textContent = CFG.heading;
$('startCourse').textContent = CFG.courseTitle;

// ---------------------------------------------------------------- renderer
const renderer = new THREE.WebGLRenderer({ canvas: glCanvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
renderer.setClearColor(0x000000, 0);
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();

// Camera feed is drawn by WebGL as the scene background (cover-cropped here), NOT by the
// <video> element: iOS 18 Safari painted the MediaStream video smaller than its own
// full-screen box (debug readout 2026-12-12: box 428x781, fit cover, picture ~half size).
// The <video> only receives frames; it stays in the DOM, tiny and invisible.
const camTex = new THREE.VideoTexture(video);
camTex.colorSpace = THREE.SRGBColorSpace;
camTex.generateMipmaps = false;
camTex.minFilter = THREE.LinearFilter;
// Front camera like the iPhone camera app (user choice 2026-12-18): the screen shows a mirror,
// the saved photo is the true orientation (snapshot() renders once with mirror = false).
function fitCamTex(mirror = facing === 'user') {
  const vw = video.videoWidth, vh = video.videoHeight;
  const sw = glCanvas.width || window.innerWidth, sh = glCanvas.height || window.innerHeight;
  if (!vw || !vh || !sw || !sh) return;
  const va = vw / vh, sa = sw / sh;
  if (va > sa) { camTex.repeat.set(sa / va, 1); camTex.offset.set((1 - sa / va) / 2, 0); }
  else { camTex.repeat.set(1, va / sa); camTex.offset.set(0, (1 - va / sa) / 2); }
  if (mirror) { camTex.offset.x += camTex.repeat.x; camTex.repeat.x = -camTex.repeat.x; }
}
video.addEventListener('loadedmetadata', () => fitCamTex());   // not fitCamTex directly: the event
video.addEventListener('resize', () => fitCamTex());           // object would become `mirror`
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
// Fit box: platform bottom (~-1.0 after camera tilt) to panel top (~7.1; panel 1024x860 since 2026-12-15).
const TARGET = new THREE.Vector3(0, 3.1, 0);
// Fit box (world units) kept fully on screen at zoom 1, incl. orbs at any orbit point and the
// gyro tilt. Tuned with tests/ui-check.js "scene stays on screen" (bounds() <= 1).
const SCENE_W = 6.2, SCENE_H = 10.1, ELEV = THREE.MathUtils.degToRad(14);
let baseDist = 12;

scene.add(new THREE.HemisphereLight(0xaee6ff, 0x0a1430, 1.4));
const sun = new THREE.DirectionalLight(0xffffff, 1.2);
sun.position.set(3, 6, 5);
scene.add(sun);
const padLight = new THREE.PointLight(0x5fe1ff, 8, 8);
padLight.position.set(0, 1.2, 0.8);
scene.add(padLight);

function canvasTexture(canvas) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return t;
}

// ---------------------------------------------------------------- platform
const platform = new THREE.Group();
scene.add(platform);
const PAD_TOP = 0.42;
{
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(2.25, 2.45, 0.38, 72),
    new THREE.MeshStandardMaterial({ color: 0x1b2747, metalness: 0.7, roughness: 0.35 })
  );
  base.position.y = 0.19;
  platform.add(base);
  const tier = new THREE.Mesh(
    new THREE.CylinderGeometry(1.45, 1.55, 0.08, 64),
    new THREE.MeshStandardMaterial({ color: 0x24345c, metalness: 0.6, roughness: 0.3 })
  );
  tier.position.y = PAD_TOP - 0.02;
  platform.add(tier);
  const neon = (r, y, color) => {
    const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.03, 8, 120), new THREE.MeshBasicMaterial({ color }));
    m.rotation.x = Math.PI / 2; m.position.y = y; platform.add(m);
  };
  neon(2.27, 0.37, 0x5fe1ff);
  neon(2.4, 0.06, 0xb46bff);
  neon(1.5, PAD_TOP + 0.02, 0x5fe1ff);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.07, 0.04), new THREE.MeshBasicMaterial({ color: i % 2 ? 0xb46bff : 0x5fe1ff }));
    pod.position.set(Math.sin(a) * 2.37, 0.2, Math.cos(a) * 2.37);
    pod.rotation.y = a;
    platform.add(pod);
  }
}
const topTex = canvasTexture((() => { const c = makeCanvas(1024, 1024); drawPlatformTop(c); return c; })());
const padTop = new THREE.Mesh(
  new THREE.CircleGeometry(2.25, 96),
  new THREE.MeshBasicMaterial({ map: topTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })
);
padTop.rotation.x = -Math.PI / 2;
padTop.position.y = 0.385;
platform.add(padTop);

const beamTex = canvasTexture((() => { const c = makeCanvas(256, 256); drawBeam(c); return c; })());
const beam = new THREE.Mesh(
  new THREE.CylinderGeometry(1.05, 1.45, 2.9, 64, 1, true),
  new THREE.MeshBasicMaterial({ map: beamTex, color: 0x5fe1ff, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
);
beam.position.y = PAD_TOP + 1.45;
scene.add(beam);

// ---------------------------------------------------------------- particles
const dotTex = canvasTexture((() => { const c = makeCanvas(64, 64); drawDot(c); return c; })());
const N_PART = 140;
const partPos = new Float32Array(N_PART * 3);
const partSpeed = new Float32Array(N_PART);
function resetParticle(i, anyHeight) {
  const a = Math.random() * Math.PI * 2, r = 0.3 + Math.random() * 1.6;
  partPos[i * 3] = Math.cos(a) * r;
  partPos[i * 3 + 1] = anyHeight ? PAD_TOP + Math.random() * 3.2 : PAD_TOP;
  partPos[i * 3 + 2] = Math.sin(a) * r;
  partSpeed[i] = MOTION.particleMin + Math.random() * MOTION.particleRand;
}
for (let i = 0; i < N_PART; i++) resetParticle(i, true);
const partGeo = new THREE.BufferGeometry();
partGeo.setAttribute('position', new THREE.BufferAttribute(partPos, 3));
const particles = new THREE.Points(partGeo, new THREE.PointsMaterial({
  map: dotTex, size: 0.09, color: 0x9ef3ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false
}));
scene.add(particles);

// ---------------------------------------------------------------- mascot
const MASCOT_H = 2.7;
const mascot = new THREE.Group();
mascot.position.y = PAD_TOP;
scene.add(mascot);
function addMascotSprite() {
  new THREE.TextureLoader().load(CFG.mascotImage, (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    const aspect = tex.image.width / tex.image.height;
    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(MASCOT_H * aspect, MASCOT_H),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.05, side: THREE.DoubleSide })
    );
    plane.position.y = MASCOT_H / 2;
    plane.userData.billboard = true;
    mascot.add(plane);
  });
}
if (CFG.mascotModel) {
  import('three/addons/loaders/GLTFLoader.js').then(({ GLTFLoader }) => {
    new GLTFLoader().load(CFG.mascotModel, (gltf) => {
      const obj = gltf.scene;
      const box = new THREE.Box3().setFromObject(obj);
      const size = box.getSize(new THREE.Vector3());
      const s = MASCOT_H / (size.y || 1);
      obj.scale.setScalar(s);
      box.setFromObject(obj);
      obj.position.y -= box.min.y;
      obj.position.x -= (box.min.x + box.max.x) / 2;
      obj.position.z -= (box.min.z + box.max.z) / 2;
      mascot.add(obj);
      mascot.userData.model = true;
    }, undefined, () => addMascotSprite());
  }).catch(() => addMascotSprite());
} else {
  addMascotSprite();
}

// ---------------------------------------------------------------- tool orbs
const ORBIT_R = 2.35;
const orbCanvases = [];    // also drawn in the selfie frame corner
const orbs = CFG.tools.map((label, i) => {
  const c = makeCanvas(256, 320);
  drawOrb(c, label);
  orbCanvases.push(c);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTexture(c), transparent: true, depthWrite: false }));
  sp.scale.set(0.95, 0.95 * 320 / 256, 1);
  sp.userData = { phase: (i / CFG.tools.length) * Math.PI * 2 };
  scene.add(sp);
  return sp;
});

// ---------------------------------------------------------------- certificate panel
// canvas 1024 x 860: logo, heading, course, label, Thai + English name, date, photo, trainers
const PANEL_PX_W = 1024, PANEL_PX_H = 860;
const panelCanvas = makeCanvas(PANEL_PX_W, PANEL_PX_H);
const panelTex = canvasTexture(panelCanvas);
const PANEL_W = 4.3, PANEL_H = PANEL_W * PANEL_PX_H / PANEL_PX_W;
const panel = new THREE.Mesh(
  new THREE.PlaneGeometry(PANEL_W, PANEL_H),
  new THREE.MeshBasicMaterial({ map: panelTex, transparent: true, depthWrite: false, side: THREE.DoubleSide })
);
panel.userData.billboard = true;
const PANEL_Y = PAD_TOP + MASCOT_H + 0.25 + PANEL_H / 2;
panel.position.y = PANEL_Y;
panel.renderOrder = 2;
scene.add(panel);

let eventPhoto = null, logoImg = null;
function paintPanel() {
  const r = recipient();
  drawPanel(panelCanvas, {
    heading: CFG.heading,
    course: CFG.courseTitle,
    label: CFG.recipientLabel,
    name: r.name,
    nameEn: r.nameEn,
    dateLabel: CFG.dateLabel,
    date: thaiDate(r.date),
    photo: eventPhoto,
    logo: logoImg,
    logoPlate: CFG.logoPlate !== false,
    trainers: CFG.trainers && CFG.trainers.length ? `${CFG.trainerLabel || 'Trainers'}: ${CFG.trainers.join(' · ')}` : ''
  });
  panelTex.needsUpdate = true;
  frameDirty = true;    // name/logo changed → selfie frame text too
}
paintPanel();
function loadPanelImage(src, done) {
  if (!src) return;
  const img = new Image();
  img.onload = () => { done(img); paintPanel(); };
  img.onerror = () => {};            // no photo uploaded yet → keep the placeholder
  img.src = src;
}
// Each training round has its own photo (assets/rounds/<YYYY-MM-DD-r>.jpg), picked by d= + r=
// in the link; a link without a round (or the demo) uses CFG.eventPhoto. Photos are uploaded
// from the admin page without a new web version, so the URL changes every 5 minutes to get past
// phone/browser caches. Missing file = placeholder.
let photoSrc = null;
function photoPath() {
  const id = cert ? window.CertLink.roundId(cert.date, cert.round) : '';
  if (id && CFG.roundPhotoDir) return CFG.roundPhotoDir + id + '.jpg';
  return CFG.eventPhoto || '';
}
function loadEventPhoto() {
  const p = photoPath();
  if (p === photoSrc) return;
  photoSrc = p;
  eventPhoto = null;
  paintPanel();
  if (!p) return;
  const sep = p.includes('?') ? '&' : '?';
  loadPanelImage(p + sep + 't=' + Math.floor(Date.now() / 300000), (img) => { if (photoSrc === p) eventPhoto = img; });
}
loadEventPhoto();
loadPanelImage(CFG.logoImage, (img) => { logoImg = img; });

// ---------------------------------------------------------------- view control (auto orbit + drag/pinch + gyro)
const look = { yaw: 0, pitch: 0, tYaw: 0, tPitch: 0 };
// user view: yaw is unbounded (full 360° orbit), zoom multiplies the fitted distance
const view = { yaw: 0, pitch: 0, zoom: 1, vYaw: 0 };
// zoom in at most ~15% (user: keep the scene on screen); zoom out stays free
const ZOOM_MIN = 0.85, ZOOM_MAX = 1.8, PITCH_MIN = -0.2, PITCH_MAX = 0.45;
const AUTO_IDLE_S = 4;          // auto orbit resumes after this many seconds without touch
let autoW = 1;                  // 0..1 weight of the auto orbit
let lastInteract = -Infinity;   // performance.now() of the last touch/drag/wheel
const gyro = { on: false, a: null, b: null, a0: null, b0: null, yaw: 0, pitch: 0 };
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const D2R = Math.PI / 180;
const wrap180 = (d) => ((d + 540) % 360) - 180;

// raw angles only; the tilt is computed per frame in updateGyro()
function onOrient(e) {
  if (e.alpha === null || e.beta === null) return;
  gyro.a = e.alpha; gyro.b = e.beta; gyro.on = true;
}
// small tilt (±gyroMax) relative to a reference that slowly follows the phone,
// so holding the phone still at a new angle brings the scene back to the centre
function updateGyro(dt) {
  if (gyro.a === null) return;
  if (gyro.a0 === null) { gyro.a0 = gyro.a; gyro.b0 = gyro.b; }
  const g = D2R * MOTION.gyroGain;
  const lim = MOTION.gyroMax / g;            // degrees of phone turn that give the max tilt
  const k = Math.min(1, dt * MOTION.gyroRecenter);
  // reference is dragged along so it is never more than `lim` away (big turns recover as fast as small ones)
  let da = clamp(wrap180(gyro.a - gyro.a0), -lim, lim) * (1 - k);
  let db = clamp(gyro.b - gyro.b0, -lim, lim) * (1 - k);
  gyro.a0 = (gyro.a - da + 360) % 360;
  gyro.b0 = gyro.b - db;
  gyro.yaw = da * g;
  gyro.pitch = db * g;
}
async function enableGyro() {
  try {
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      const res = await DeviceOrientationEvent.requestPermission();
      if (res !== 'granted') return;
    }
    window.addEventListener('deviceorientation', onOrient);
  } catch (e) { /* motion not available: drag still works */ }
}
function recenter() {
  gyro.a0 = null; gyro.yaw = 0; gyro.pitch = 0;
  view.yaw = 0; view.pitch = 0; view.zoom = 1; view.vYaw = 0;
}

// one finger / mouse = orbit (360°) + tilt; two fingers = pinch zoom; wheel = zoom
const pointers = new Map();
let gesture = null, lastTap = 0;
const touched = () => { lastInteract = performance.now(); };
const pinchDist = () => {
  const [a, b] = [...pointers.values()];
  return Math.hypot(a.x - b.x, a.y - b.y) || 1;
};
function startGesture() {
  if (pointers.size >= 2) gesture = { type: 'pinch', dist: pinchDist(), zoom: view.zoom };
  else if (pointers.size === 1) gesture = { type: 'drag' };
  else gesture = null;
}
glCanvas.addEventListener('pointerdown', (e) => {
  try { glCanvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  view.vYaw = 0;
  touched();
  if (pointers.size === 1) {
    const now = Date.now();
    if (now - lastTap < 300) { recenter(); toast('จัดกึ่งกลางใหม่แล้ว'); }
    lastTap = now;
  }
  startGesture();
});
glCanvas.addEventListener('pointermove', (e) => {
  const prev = pointers.get(e.pointerId);
  if (!prev || !gesture) return;
  const cur = { x: e.clientX, y: e.clientY };
  pointers.set(e.pointerId, cur);
  touched();
  if (gesture.type === 'drag') {
    const dYaw = -(cur.x - prev.x) * MOTION.dragYaw;
    view.yaw += dYaw;
    view.vYaw = dYaw;
    view.pitch = clamp(view.pitch + (cur.y - prev.y) * MOTION.dragPitch, PITCH_MIN, PITCH_MAX);
  } else if (gesture.type === 'pinch' && pointers.size >= 2) {
    view.zoom = clamp(gesture.zoom * gesture.dist / pinchDist(), ZOOM_MIN, ZOOM_MAX);
  }
});
const endPointer = (e) => {
  if (!pointers.delete(e.pointerId)) return;
  touched();
  startGesture();
};
glCanvas.addEventListener('pointerup', endPointer);
glCanvas.addEventListener('pointercancel', endPointer);
glCanvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  view.zoom = clamp(view.zoom * (1 + e.deltaY * 0.001), ZOOM_MIN, ZOOM_MAX);
  touched();
}, { passive: false });

// ---------------------------------------------------------------- layout
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  baseDist = Math.max((SCENE_H / 2) / t, (SCENE_W / 2) / (t * camera.aspect));
  camera.updateProjectionMatrix();
  fitCamTex();
  frameLayout = null;   // selfie frame re-lays out (portrait ↔ landscape) on the next frame
}
window.addEventListener('resize', resize);
resize();

// ---------------------------------------------------------------- loop
const clock = new THREE.Clock();
const tmp = new THREE.Vector3();
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  // camera: auto orbit (when idle) + user orbit/zoom; gyro turns the view (AR feel)
  const idle = (performance.now() - lastInteract) / 1000 > AUTO_IDLE_S;
  autoW += ((idle ? 1 : 0) - autoW) * Math.min(1, dt * (idle ? 0.7 : 5));
  if (!gesture) { view.yaw += view.vYaw; view.vYaw *= MOTION.inertia; } // drag inertia
  const orbit = view.yaw + autoW * Math.sin(t * MOTION.orbitSpeed) * MOTION.orbitSwing;
  const elev = ELEV + view.pitch + autoW * Math.sin(t * MOTION.tiltSpeed) * MOTION.tiltSwing;
  const dist = baseDist * view.zoom * (1 + autoW * Math.sin(t * MOTION.zoomSpeed) * MOTION.zoomSwing);
  camera.position.set(
    TARGET.x + dist * Math.cos(elev) * Math.sin(orbit),
    TARGET.y + dist * Math.sin(elev),
    TARGET.z + dist * Math.cos(elev) * Math.cos(orbit)
  );
  camera.lookAt(TARGET);
  updateGyro(dt);
  look.tYaw = gyro.yaw; look.tPitch = gyro.pitch;
  look.yaw += (look.tYaw - look.yaw) * MOTION.gyroSmooth;
  look.pitch += (look.tPitch - look.pitch) * MOTION.gyroSmooth;
  camera.rotateY(look.yaw);
  camera.rotateX(look.pitch);

  // billboards face the camera around Y
  const faceY = (obj) => {
    obj.getWorldPosition(tmp);
    obj.rotation.y = Math.atan2(camera.position.x - tmp.x, camera.position.z - tmp.z);
  };
  panel.position.y = PANEL_Y + Math.sin(t * MOTION.panelBobSpeed) * MOTION.panelBob;
  faceY(panel);
  mascot.position.y = PAD_TOP + 0.04 + Math.sin(t * MOTION.mascotBobSpeed) * MOTION.mascotBob;
  if (mascot.userData.model) mascot.rotation.y = Math.sin(t * MOTION.modelSway) * 0.4;
  mascot.children.forEach((c) => { if (c.userData.billboard) faceY(c); });

  padTop.rotation.z = t * MOTION.ringSpeed;
  beam.material.opacity = 0.26 + Math.sin(t * MOTION.beamPulse) * 0.06;

  orbs.forEach((sp, i) => {
    const a = sp.userData.phase + t * MOTION.orbSpeed;
    sp.position.set(Math.sin(a) * ORBIT_R, 0.95 + Math.sin(t * MOTION.orbBobSpeed + i) * MOTION.orbBob, Math.cos(a) * ORBIT_R);
  });

  for (let i = 0; i < N_PART; i++) {
    partPos[i * 3 + 1] += partSpeed[i] * dt;
    if (partPos[i * 3 + 1] > PAD_TOP + 3.3) resetParticle(i, false);
  }
  partGeo.attributes.position.needsUpdate = true;

  renderer.render(scene, camera);
  if (mode === 'selfie') drawFrame(t, fctx);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---------------------------------------------------------------- camera feed
let camOn = false;
let stream = null;
function setCam(on) {
  camOn = on;
  document.body.classList.toggle('cam-on', on);
  scene.background = on ? camTex : null;
  if (on) fitCamTex();
}
async function startCamera() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    toast('อุปกรณ์นี้เปิดกล้องผ่านเว็บไม่ได้ — แสดงพื้นหลังแทน');
    return;
  }
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: facing }, width: { ideal: 1920 }, height: { ideal: 1080 } },
      audio: false
    });
    video.srcObject = stream;
    await video.play();
    setCam(true);
  } catch (e) {
    setCam(false);
    toast('เปิดกล้องไม่ได้ (ยังไม่อนุญาต?) — แสดงพื้นหลังแทน');
  }
}
function streamLive() {
  return !!stream && stream.getVideoTracks().some((tr) => tr.readyState === 'live');
}
// AR button: hide/show the running camera instead of stopping and re-requesting it.
// Re-attaching a new stream made iOS Safari draw the video small (user bug 2026-12-12).
function toggleCamera() {
  if (!streamLive()) { startCamera(); return; }
  const on = !camOn;
  stream.getVideoTracks().forEach((tr) => { tr.enabled = on; });
  if (on) video.play().catch(() => {});
  setCam(on);
}

// ---------------------------------------------------------------- mode 2: selfie frame
// The QR opens the hologram (mode 1) as before; the "เซลฟี่" switch hides the 3D scene and draws
// a neon photo frame (art.js) over the camera, front camera first. Flip works in both modes.
const frameCanvas = $('frame');
const fctx = frameCanvas.getContext('2d');
const frameStatic = makeCanvas(2, 2);
const frameSign = makeCanvas(2, 2);          // floating name sign, moved up/down each frame
var frameLayout = null, frameDirty = true;   // var: resize()/paintPanel() run before this block
let selfieBoxes = [];
const mascotImg = new Image();
mascotImg.onload = () => { frameDirty = true; };
mascotImg.src = CFG.mascotImage;
function sizeFrame() {
  const W = glCanvas.width, H = glCanvas.height;           // same pixels as WebGL → snapshot stacks them
  if (frameCanvas.width !== W || frameCanvas.height !== H) {
    frameCanvas.width = W; frameCanvas.height = H; frameStatic.width = W; frameStatic.height = H;
    frameSign.width = W; frameSign.height = H;
  }
  // keep the name box above the on-screen buttons (mode switch row)
  // portrait: buttons below → keep the sign above them; landscape: buttons in a right column
  const px = W / window.innerWidth;
  // only buttons that sit in the bottom band count (in selfie the switch may be a side column)
  const low = (r) => r.bottom > window.innerHeight * 0.8;
  const tops = [$('modebar'), $('btnShot'), $('btnFlip')].map((el) => el.getBoundingClientRect())
    .filter((r) => r.width > 0 && low(r)).map((r) => r.top);
  const uiTop = tops.length ? Math.min(...tops) : window.innerHeight;
  const uiBottom = Math.max(0, window.innerHeight - uiTop + 8);
  // a button column on the right (none since 2026-12-18, kept for safety): keep the mascot left of it
  const barLeft = document.querySelector('.bottombar').getBoundingClientRect().left;
  const uiRight = barLeft > window.innerWidth / 2 ? Math.max(0, window.innerWidth - barLeft) : 0;
  frameLayout = selfieLayout(W, H, uiBottom * px, uiRight * px);
  frameDirty = true;
}
function drawFrame(t, ctx) {
  if (!frameLayout) sizeFrame();
  if (frameDirty) {
    const r = recipient();
    const d = {
      logo: logoImg, heading: CFG.heading, course: CFG.courseTitle, label: CFG.recipientLabel,
      name: r.name, nameEn: r.nameEn, dateLabel: CFG.dateLabel, date: thaiDate(r.date),
      trainers: CFG.trainers && CFG.trainers.length ? `${CFG.trainerLabel || 'Trainers'}: ${CFG.trainers.join(' · ')}` : ''
    };
    selfieBoxes = drawSelfieStatic(frameStatic, frameLayout, d).concat(drawSelfieSign(frameSign, frameLayout, d));
    frameDirty = false;
  }
  if (ctx === fctx) fctx.clearRect(0, 0, frameCanvas.width, frameCanvas.height);
  ctx.drawImage(frameStatic, 0, 0);
  ctx.drawImage(frameSign, 0, Math.sin(t * 1.1) * frameLayout.u * 0.6);   // the sign hovers
  drawSelfieMascot(ctx, frameLayout, { orbs: orbCanvases, mascot: mascotImg }, t);
}

// switch to the front or back camera (stop the old stream, ask for the other one)
async function useFacing(f) {
  if (streamLive() && facing === f) { if (!camOn) toggleCamera(); return; }
  facing = f;
  if (stream) { stream.getTracks().forEach((tr) => tr.stop()); stream = null; }
  setCam(false);            // backdrop until the other camera delivers frames
  await startCamera();
}
async function setMode(m) {
  if (m === mode) return;
  mode = m;
  document.body.classList.toggle('selfie', m === 'selfie');
  $('btnModeAR').classList.toggle('on', m === 'ar');
  $('btnModeSelfie').classList.toggle('on', m === 'selfie');
  scene.children.forEach((o) => { if (!o.isLight) o.visible = m === 'ar'; });
  frameCanvas.hidden = m !== 'selfie';
  if (m === 'selfie') sizeFrame();
  const want = m === 'selfie' ? 'user' : 'environment';
  if (m === 'selfie' || streamLive()) await useFacing(want);
  else facing = want;
}

// ---------------------------------------------------------------- capture & save
function safeName(s) {
  return String(s).replace(/[\\/:*?"<>|#%&{}$!'@+`=]/g, '').replace(/\s+/g, '_').slice(0, 60) || 'certificate';
}
// withCamera: the camera is already the WebGL background, so the canvas is the photo.
// Otherwise render once without it on top of the branded backdrop.
function snapshot(withCamera) {
  const useCam = withCamera && camOn && video.videoWidth > 0;
  const bg = scene.background;
  if (!useCam) scene.background = null;
  const unmirror = useCam && facing === 'user';
  if (unmirror) fitCamTex(false);          // the photo is the true orientation (the screen was a mirror)
  renderer.render(scene, camera);
  const W = glCanvas.width, H = glCanvas.height;
  const out = makeCanvas(W, H);
  const ctx = out.getContext('2d');
  if (!useCam) drawBackdrop(ctx, W, H);
  ctx.drawImage(glCanvas, 0, 0);
  if (mode === 'selfie') drawFrame(clock.elapsedTime, ctx);
  scene.background = bg;
  if (unmirror) fitCamTex();               // back to the mirror on screen
  lastShotMirrored = unmirror ? false : camTex.repeat.x < 0;
  return out;
}
let lastShotMirrored = null;   // tests: was the camera mirrored in the last photo?

// selfie: 3-2-1 countdown so the person can pose, then the same capture
let counting = false;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function shoot() {
  if (mode !== 'selfie') { openPreview(snapshot(true), 'photo'); return; }
  if (counting) return;
  counting = true;
  const el = $('count');
  try {
    for (const n of [3, 2, 1]) { el.textContent = n; el.hidden = false; await sleep(750); }
    el.hidden = true;
    openPreview(snapshot(true), 'selfie');
  } catch (e) {
    el.hidden = true;
    console.error('selfie capture failed', e);
    toast('ถ่ายภาพไม่สำเร็จ — ลองอีกครั้ง');
  } finally {
    counting = false;
  }
}

let pending = null; // { blob, url, file }
function openPreview(canvas, suffix) {
  // toBlob sometimes never calls back (seen in the selfie mode, headless Chrome 2026-12-17):
  // after 1.5 s fall back to toDataURL so the shutter never silently does nothing.
  let done = false;
  const fallback = setTimeout(() => {
    if (done) return;
    done = true;
    try {
      const bin = atob(canvas.toDataURL('image/png').split(',')[1]);
      const u8 = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      showBlob(new Blob([u8], { type: 'image/png' }));
    } catch (e) { toast('สร้างภาพไม่สำเร็จ'); }
  }, 1500);
  canvas.toBlob((blob) => {
    if (done) return;
    done = true;
    clearTimeout(fallback);
    showBlob(blob);
  }, 'image/png');
  function showBlob(blob) {
    if (!blob) { toast('สร้างภาพไม่สำเร็จ'); return; }
    if (pending) URL.revokeObjectURL(pending.url);
    const name = `${CFG.filePrefix}_${safeName(recipient().name)}_${suffix}.png`;
    pending = { blob, url: URL.createObjectURL(blob), file: new File([blob], name, { type: 'image/png' }) };
    $('previewImg').src = pending.url;
    $('preview').hidden = false;
  }
}
async function savePending() {
  if (!pending) return;
  const { file, url } = pending;
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: CFG.pageTitle });
      return;
    } catch (e) {
      if (e && e.name === 'AbortError') return;
    }
  }
  const a = document.createElement('a');
  a.href = url; a.download = file.name;
  document.body.appendChild(a); a.click(); a.remove();
  toast('บันทึกภาพแล้ว');
}

// ---------------------------------------------------------------- UI
let toastTimer = 0;
function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

function showStart() {
  if (!cert && !demo) {
    $('start').hidden = true;
    $('nodata').hidden = false;
    return;
  }
  $('nodata').hidden = true;
  $('startName').textContent = recipient().name;
  $('start').hidden = false;
}

// Full screen (no browser bars) where the browser allows it from a page — Android Chrome, iPad.
// iPhone Safari has no element full screen: skipped (users can hide Safari's toolbar themselves).
// Must run inside the tap, before any await (user request 2026-12-18).
function goFullscreen() {
  const el = document.documentElement;
  const req = el.requestFullscreen || el.webkitRequestFullscreen;
  if (!req || document.fullscreenElement || document.webkitFullscreenElement) return;
  try {
    const p = req.call(el, { navigationUI: 'hide' });
    if (p && p.catch) p.catch(() => {});
  } catch (e) { /* not allowed here: keep the normal page */ }
}
$('btnStartCam').addEventListener('click', async () => {
  goFullscreen();
  $('start').hidden = true;
  const g = enableGyro(); // must start inside the tap for iOS
  await startCamera();
  await g;
});
$('btnStartNoCam').addEventListener('click', () => {
  $('start').hidden = true;
  enableGyro();
});
$('btnDemo').addEventListener('click', () => { demo = true; paintPanel(); showStart(); });
$('btnAR').addEventListener('click', toggleCamera);
$('btnShot').addEventListener('click', shoot);
$('btnModeAR').addEventListener('click', () => setMode('ar'));
$('btnModeSelfie').addEventListener('click', () => setMode('selfie'));
$('btnFlip').addEventListener('click', () => useFacing(facing === 'user' ? 'environment' : 'user'));
$('btnFull').addEventListener('click', () => openPreview(snapshot(false), 'full'));
$('btnSave').addEventListener('click', savePending);
$('btnClose').addEventListener('click', () => { $('preview').hidden = true; });
window.addEventListener('hashchange', () => {
  cert = window.CertLink.parseHash(location.hash);
  loadEventPhoto();
  paintPanel();
  showStart();
});

showStart();

// iPhone Safari: no page full screen → show the guide link (start card + corner button).
// Not when opened as a Home Screen web app (no Safari bars there).
const IPHONE = /iPhone|iPod/.test(navigator.userAgent) && !navigator.standalone;
$('btnSafariHelp').hidden = !IPHONE;
$('helpSafari').hidden = !IPHONE;

// version label (tells which build the phone is really running)
$('ver').textContent = 'v' + APP_VERSION;

// ?debug=1 → live readout of camera/video sizes, for phone bug reports (screenshot it)
if (/[?&]debug=1/.test(location.search)) {
  const box = document.createElement('pre');
  box.id = 'debugBox';
  box.style.cssText = 'position:fixed;left:8px;top:calc(env(safe-area-inset-top) + 44px);z-index:30;margin:0;padding:8px 10px;' +
    'max-width:94vw;background:rgba(0,0,0,.72);color:#9ef3ff;font:11px/1.45 ui-monospace,Menlo,Consolas,monospace;' +
    'border-radius:8px;white-space:pre-wrap;pointer-events:none';
  document.body.appendChild(box);
  const ev = { vresize: 0, wresize: 0, orient: 0 };
  video.addEventListener('resize', () => { ev.vresize++; });
  window.addEventListener('resize', () => { ev.wresize++; });
  window.addEventListener('orientationchange', () => { ev.orient++; });
  setInterval(() => {
    const r = video.getBoundingClientRect();
    const cs = getComputedStyle(video);
    const tr = stream && stream.getVideoTracks()[0];
    const st = tr && tr.getSettings ? tr.getSettings() : {};
    const vv = window.visualViewport;
    box.textContent = [
      'ver ' + APP_VERSION + ' | ' + navigator.userAgent.replace(/^.*?\(([^)]*)\).*$/, '$1'),
      'window ' + innerWidth + 'x' + innerHeight + ' dpr ' + devicePixelRatio + (vv ? ' | vv ' + Math.round(vv.width) + 'x' + Math.round(vv.height) + ' s' + vv.scale.toFixed(2) : ''),
      'video src ' + video.videoWidth + 'x' + video.videoHeight + ' | box ' + Math.round(r.left) + ',' + Math.round(r.top) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height),
      'css fit ' + cs.objectFit + ' vis ' + cs.visibility + ' disp ' + cs.display + ' | camOn ' + camOn,
      'gl bg ' + (scene.background === camTex ? 'camera' : 'none') + ' canvas ' + glCanvas.width + 'x' + glCanvas.height +
        ' rep ' + camTex.repeat.x.toFixed(3) + ',' + camTex.repeat.y.toFixed(3) + ' off ' + camTex.offset.x.toFixed(3) + ',' + camTex.offset.y.toFixed(3),
      'track ' + (tr ? tr.readyState + ' en=' + tr.enabled + ' ' + (st.width || '?') + 'x' + (st.height || '?') + ' ' + (st.facingMode || '') : 'none'),
      'events video-resize ' + ev.vresize + ' win-resize ' + ev.wresize + ' orient ' + ev.orient
    ].join('\n');
  }, 500);
}

// read-only handle for automated tests (tests/ui-check.js)
// bounds(): how far the scene reaches on screen, in normalised device coords (±1 = screen edge)
function sceneBounds() {
  camera.updateMatrixWorld();
  const pts = [];
  const hw = PANEL_W / 2, hh = PANEL_H / 2;
  [[-hw, -hh], [hw, -hh], [-hw, hh], [hw, hh]].forEach(([x, y]) => pts.push(panel.localToWorld(new THREE.Vector3(x, y, 0))));
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.sin(a) * 2.45, 0, Math.cos(a) * 2.45), new THREE.Vector3(Math.sin(a) * 2.45, 0.4, Math.cos(a) * 2.45));
  }
  pts.push(new THREE.Vector3(0, PAD_TOP + MASCOT_H, 0));
  // every point an orb can reach on its orbit (not just where they are right now)
  const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
  const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
  const sx = orbs[0].scale.x / 2, sy = orbs[0].scale.y / 2;
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    [0.95 - MOTION.orbBob, 0.95 + MOTION.orbBob].forEach((y) => {
      const c = new THREE.Vector3(Math.sin(a) * ORBIT_R, y, Math.cos(a) * ORBIT_R);
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([u, v]) => pts.push(c.clone().addScaledVector(right, u * sx).addScaledVector(up, v * sy)));
    });
  }
  let maxX = 0, maxY = 0;
  pts.forEach((p) => { p.project(camera); maxX = Math.max(maxX, Math.abs(p.x)); maxY = Math.max(maxY, Math.abs(p.y)); });
  return { maxX: +maxX.toFixed(3), maxY: +maxY.toFixed(3) };
}
window.__ecertDebug = { camera, view, look, gyro, bounds: sceneBounds, get autoW() { return autoW; }, get photo() { return !!eventPhoto; }, get photoSrc() { return photoSrc; }, get textBoxes() { return textBoxes.slice(); },
  get mode() { return mode; }, get facing() { return facing; }, get mirrored() { return camTex.repeat.x < 0; },
  get lastShotMirrored() { return lastShotMirrored; },
  get selfieBoxes() { return selfieBoxes.slice(); }, get frameLayout() { return frameLayout; },
  get arVisible() { return panel.visible && platform.visible; } };

// test hook (headless screenshots): ?auto=1 skips the start card
if (/[?&]auto=1/.test(location.search)) { $('start').hidden = true; $('nodata').hidden = true; }

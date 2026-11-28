import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { PRIZES, SIZES } from './specs.js';
import { CAB, CHUTE, HOLES } from './sim.js';

const PINK = 0xff3ea5, TEAL = 0x2ff3dc;
const TARGET = new THREE.Vector3(0, 0.36, 0);
// camera stations, written for the standard 0.80 x 0.66 x 0.86 m cabinet and scaled to the format
const BASE_VIEWS = {
  front: { pos: [0, 0.7, 1.32], label: 'Front' },
  left: { pos: [-1.3, 0.62, 0.3], label: 'Left side' },
  right: { pos: [1.3, 0.62, 0.3], label: 'Right side' },
  top: { pos: [0.001, 1.75, 0.22], label: 'Overhead' },
  low: { pos: [0.22, 0.2, 1.05], label: 'Glass level' },
};
export const VIEWS = JSON.parse(JSON.stringify(BASE_VIEWS));
let VK = 1; // overall scale of the current cabinet vs the standard one
function scaleViews() {
  VK = (CAB.W / 0.8 + CAB.TOP / 0.86) / 2;
  TARGET.set(0, 0.36 * CAB.TOP / 0.86, 0);
  for (const [k, v] of Object.entries(BASE_VIEWS)) {
    const [x, y, z] = v.pos;
    VIEWS[k].pos = [x * VK, TARGET.y + (y - 0.36) * VK, z * VK];
  }
  if (CAB.format === 'mini') VIEWS.low.pos[1] = 0.11; // minis sit at chest height: glass level is easy
}

function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function noiseTex(size, scale = 1) {
  return canvasTex(size, size, (g, w, h) => {
    const img = g.createImageData(w, h);
    for (let i = 0; i < w * h; i++) {
      const v = 128 + (Math.random() - 0.5) * 255 * scale;
      img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }, false);
}

// Akihabara-style sign: sunburst rays, rainbow letters with a white + ink keyline, 3D extrusion,
// katakana strapline and blinking bulbs. Drawn to a canvas texture on the cabinet's canopy.
function drawMarquee(g, w, h, title) {
  g.save(); g.clearRect(0, 0, w, h);
  const bg = g.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#ff2d8a'); bg.addColorStop(1, '#7a0a7c'); g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.translate(w / 2, h * 1.25);
  for (let i = 0; i < 36; i++) { g.rotate(Math.PI / 18); g.fillStyle = i % 2 ? 'rgba(255,230,0,.28)' : 'rgba(255,255,255,.08)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(-90, -w); g.lineTo(90, -w); g.closePath(); g.fill(); }
  g.setTransform(1, 0, 0, 1, 0, 0);
  // bulbs round the edge
  for (let x = 14; x < w; x += 28) for (const y of [10, h - 10]) { g.fillStyle = (x / 28 | 0) % 2 ? '#fff6b0' : '#ffe600'; g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); }
  const text = String(title).toUpperCase(), cols = ['#ffe600', '#2ff3dc', '#ffffff', '#7dff5a', '#ff8a00', '#b9f2ff'];
  let fs = 132; const face = (px) => `400 ${px}px "Dela Gothic One", Bungee, Impact, sans-serif`;
  g.font = face(fs); while (g.measureText(text).width > w * 0.9 && fs > 40) g.font = face(fs -= 4);
  const tw = g.measureText(text).width; let x = (w - tw) / 2; const y = h * 0.56;
  g.textBaseline = 'middle'; g.lineJoin = 'round';
  g.save(); g.translate(w / 2, y); g.transform(1, 0, -0.14, 1, 0, 0); g.rotate(-0.03); g.translate(-w / 2, -y);
  [...text].forEach((ch, i) => {
    const cw = g.measureText(ch).width, dy = (i % 2 ? -1 : 1) * fs * 0.03;
    for (let k = 9; k > 0; k--) { g.fillStyle = k > 6 ? '#1a0630' : '#ff3ea5'; g.fillText(ch, x + k * 1.1, y + dy + k * 1.3); } // extrusion
    g.lineWidth = fs * 0.2; g.strokeStyle = '#ffffff'; g.strokeText(ch, x, y + dy);
    g.lineWidth = fs * 0.09; g.strokeStyle = '#1a0630'; g.strokeText(ch, x, y + dy);
    g.fillStyle = cols[i % cols.length]; g.fillText(ch, x, y + dy);
    g.fillStyle = 'rgba(255,255,255,.55)'; g.save(); g.beginPath(); g.rect(x, y + dy - fs * 0.5, cw, fs * 0.22); g.clip(); g.fillText(ch, x, y + dy); g.restore(); // shine
    x += cw;
  });
  g.restore();
  g.font = '400 30px "Dela Gothic One", sans-serif'; g.textAlign = 'center'; g.lineWidth = 7; g.strokeStyle = '#1a0630';
  const kana = '★ クレーンゲーム ★ 景品ゲット！ ★'; g.strokeText(kana, w / 2, h * 0.14 + 18); g.fillStyle = '#ffe600'; g.fillText(kana, w / 2, h * 0.14 + 18);
  g.restore();
}

// The spaceman from the Garden of Delight: fifteen rigid shells, each mesh's origin at its joint (standing, 1.8 m).
const RIG = { pelvis: null, torso: 'pelvis', head: 'torso', armU_L: 'torso', armL_L: 'armU_L', hand_L: 'armL_L', armU_R: 'torso', armL_R: 'armU_R', hand_R: 'armL_R',
  thigh_L: 'pelvis', shin_L: 'thigh_L', foot_L: 'shin_L', thigh_R: 'pelvis', shin_R: 'thigh_R', foot_R: 'shin_R' };
const ARM = ['armU', 'armL', 'hand'];
let astroP = null;
function loadAstronaut() {
  return astroP ||= new Promise((res, rej) => new GLTFLoader().load('assets/astronaut.json', g => res(g.scene), undefined, rej));
}
function suitMaterial() { // flat cel shading from the suit's painted vertex colours; alpha .6 marks the glow strips
  const m = new THREE.MeshToonMaterial({ vertexColors: true });
  m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n#if defined( USE_COLOR_ALPHA )\nif (vColor.a > 0.5 && vColor.a < 0.7) totalEmissiveRadiance += vColor.rgb * 1.4;\n#endif'); };
  return m;
}

// the cabinets beside this one: copies of it, except next to the big formats, where they are standard cranes
const NB = () => ['jumbo', 'giant', 'human'].includes(CAB.format) ? { W: 0.8, D: 0.66, TOP: 0.86, small: true } : { W: CAB.W, D: CAB.D, TOP: CAB.TOP };
// a mini bank's lower row: its canopy tucks under the upper row's base (which runs from -0.15 to -0.05)
const LOWER_Y = () => -0.15 - 0.08 - CAB.TOP;

// back-wall decor per machine theme: centrepieces for the round spot, small shapes for the rest, and neon colours
const DECOR = {
  arcade:    { center: ['rings', 'star', 'bolt'], small: ['sparkle', 'star', 'circle', 'bolt'], cols: [0x6a7bff, 0xff3ea5, 0x2ff3dc, 0xffe600] },
  kawaii:    { center: ['heart', 'star', 'rings'], small: ['heart', 'sparkle', 'star'], cols: [0xff6bcb, 0xffb3e6, 0x9d8bff, 0x7fe9ff] },
  carnival:  { center: ['starburst', 'star', 'rings'], small: ['star', 'sparkle', 'circle'], cols: [0xffc21a, 0xff2d2d, 0xffffff, 0x2fa8ff] },
  cpop:      { center: ['bolt', 'heart', 'rings'], small: ['sparkle', 'bolt', 'heart'], cols: [0xff2d87, 0x00e5ff, 0xb6ff00, 0xffffff] },
  eurodance: { center: ['eq', 'rings', 'bolt'], small: ['sparkle', 'circle', 'diamond'], cols: [0x00e5ff, 0xff00d4, 0xfff200, 0x7a5cff] },
  casino:    { center: ['dice', 'diamond', 'starburst'], small: ['diamond', 'dice', 'sparkle'], cols: [0xffd23f, 0xff2d2d, 0x2fff9b, 0xffffff] },
  gacha:     { center: ['capsule', 'rings', 'star'], small: ['capsule', 'sparkle', 'star'], cols: [0xff5f5f, 0x5fd0ff, 0xffe066, 0xff8ae2] },
  vintage:   { center: ['starburst', 'rings', 'diamond'], small: ['star', 'diamond'], cols: [0xffc46b, 0xfff2d0, 0xff7a3d] },
  shark:     { center: ['fin', 'rings', 'diamond'], small: ['fin', 'circle', 'sparkle'], cols: [0x00e5c0, 0xff2448, 0x3a7bff] },
  ufo:       { center: ['ufo', 'planet', 'rings'], small: ['sparkle', 'star', 'circle'], cols: [0x7dff5a, 0x2ff3dc, 0xb06bff, 0xffe600] },
  space:     { center: ['blackhole', 'planet', 'ufo'], small: ['sparkle', 'planet', 'star'], cols: [0xffa32b, 0x8a5cff, 0x2ff3dc, 0xffffff] },
};

export class Renderer {
  constructor(canvas) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.85;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    const scene = this.scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0d0716);
    scene.fog = new THREE.Fog(0x0d0716, 2.6, 6);
    const pm = new THREE.PMREMGenerator(r);
    scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.28;
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.02, 20);
    this.camera.position.set(...VIEWS.front.pos);
    // XR rig: in a headset you stand on the arcade floor in front of a life-size cabinet
    this.rig = new THREE.Group(); scene.add(this.rig); this.rig.add(this.camera);
    r.xr.enabled = true; r.xr.setReferenceSpaceType('local-floor');
    r.xr.addEventListener('sessionstart', () => { this._saved = { p: this.camera.position.clone(), q: this.camera.quaternion.clone() }; this.rig.position.set(0, CAB.floor, CAB.D / 2 + 0.62); this.rig.rotation.set(0, 0, 0); this.board.visible = true; });
    r.xr.addEventListener('sessionend', () => { this.rig.position.set(0, 0, 0); this.rig.rotation.set(0, 0, 0); if (this._saved) { this.camera.position.copy(this._saved.p); this.camera.quaternion.copy(this._saved.q); } this.board.visible = false; this.controls.update(); });
    // stereo without a headset: side-by-side (phone viewer), cross-eyed, or red-cyan anaglyph
    this.stereoMode = 'off'; this.stereoCam = new THREE.StereoCamera(); this.stereoCam.eyeSep = 0.064;
    this.gyro = null;
    this.ana = { glasses: 'dubois', depth: 1.2, plane: 'claw', swap: false };
    const oc = this.controls = new OrbitControls(this.camera, canvas);
    oc.target.copy(TARGET); oc.enableDamping = true; oc.dampingFactor = 0.08;
    oc.minDistance = 0.55; oc.maxDistance = 2.4; oc.maxPolarAngle = Math.PI * 0.53; oc.minPolarAngle = 0.02;
    oc.enablePan = false; oc.rotateSpeed = 0.7;
    this.flyTo = null;
    this.fabric = noiseTex(256, 0.9); this.fabric.wrapS = this.fabric.wrapT = THREE.RepeatWrapping; this.fabric.repeat.set(3, 3);
    this.mats = {}; this.tex = {};
    this._room();
    this.setFormat();
    this._claw();
    this.plushMeshes = new Map();
    this.last = performance.now();
  }

  resize(w, h) {
    this.size = [w, h];
    this.renderer.setSize(w, h, false);
    this.camera.aspect = (this.stereoMode === 'sbs' || this.stereoMode === 'cross') ? (w / 2) / h : w / h;
    this.camera.fov = this.camera.aspect < 0.8 ? 62 : 44;
    this.camera.updateProjectionMatrix();
  }

  // how far you can lean/walk around given the neighbours
  setReach(mode) {
    const lean = 0.5, c = this.controls;
    c.minAzimuthAngle = mode === 'left' || mode === 'both' ? -lean : -Infinity;
    c.maxAzimuthAngle = mode === 'right' || mode === 'both' ? lean : Infinity;
    if (mode === 'none') { c.minAzimuthAngle = -Infinity; c.maxAzimuthAngle = Infinity; }
    this.reach = mode;
  }

  view(name) {
    const v = VIEWS[name]; if (!v) return;
    let to = new THREE.Vector3(...v.pos);
    const blocked = (name === 'left' && (this.reach === 'left' || this.reach === 'both')) || (name === 'right' && (this.reach === 'right' || this.reach === 'both'));
    if (blocked) { // can't walk round: lean as far as the next cabinet allows
      const a = (name === 'left' ? -1 : 1) * 0.49, r = 1.38 * VK, el = 0.33;
      to = new THREE.Vector3(TARGET.x + r * Math.sin(a) * Math.cos(el), TARGET.y + r * Math.sin(el), TARGET.z + r * Math.cos(a) * Math.cos(el));
    }
    this.flyTo = { from: this.camera.position.clone(), to, t: 0 };
    return blocked;
  }

  _room() {
    const s = this.scene;
    s.add(new THREE.HemisphereLight(0xd9c9ff, 0x221133, 0.35));
    const key = new THREE.DirectionalLight(0xffe2f4, 0.35); key.position.set(0.8, 1.6, 1.8); s.add(key);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.MeshStandardMaterial({ color: 0x150c20, roughness: 0.6, metalness: 0.2 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -0.67; floor.receiveShadow = true; s.add(floor); this.floorM = floor;
    // soda vending machines either side: everyone knows how big one is (about 183 cm tall, 99 cm wide, 86 cm deep)
    this.farCabs = [-1, 1].map(sx => { const v = this._vending(sx < 0 ? 'fizz' : 'aqua'); v.userData.sx = sx; s.add(v); return v; });
  }

  _vending(brand) {
    const g = new THREE.Group(), Wv = 0.99, Hv = 1.83, Dv = 0.86;
    const col = brand === 'fizz' ? ['#c8102e', '#ffffff', '#ffd23f'] : ['#0a5bd6', '#bfefff', '#ffffff'];
    const body = new THREE.Mesh(new RoundedBoxGeometry(Wv, Hv, Dv, 3, 0.03), new THREE.MeshPhysicalMaterial({ color: col[0], roughness: 0.35, clearcoat: 0.6 }));
    body.position.y = Hv / 2; g.add(body);
    const art = canvasTex(400, 740, (c, w, h) => { // invented brands, drawn here
      c.fillStyle = '#111'; c.fillRect(0, 0, w, h);
      const pw = w * 0.7; // lit display panel on the left
      const gr = c.createLinearGradient(0, 0, pw, 0); gr.addColorStop(0, col[0]); gr.addColorStop(0.5, '#ffffff'); gr.addColorStop(1, col[0]);
      c.fillStyle = gr; c.fillRect(8, 8, pw - 8, h * 0.78);
      c.save(); c.translate(pw / 2 + 4, h * 0.4); c.rotate(-0.12); // a giant can
      c.fillStyle = col[0]; c.fillRect(-70, -170, 140, 340); c.fillStyle = '#d8dce4'; c.fillRect(-64, -190, 128, 22); c.fillRect(-60, 168, 120, 16);
      c.fillStyle = col[1]; c.fillRect(-70, -20, 140, 40);
      c.font = '700 54px Bungee, Impact, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = col[1];
      c.save(); c.rotate(-Math.PI / 2); c.fillText(brand === 'fizz' ? 'FIZZ' : 'AQUA', 90, 0); c.restore(); c.restore();
      c.font = '700 44px Bungee, Impact, sans-serif'; c.textAlign = 'center'; c.fillStyle = col[2]; c.strokeStyle = '#111'; c.lineWidth = 6;
      const word = brand === 'fizz' ? 'ICE COLD' : 'STAY WET'; c.strokeText(word, pw / 2 + 4, h * 0.73); c.fillText(word, pw / 2 + 4, h * 0.73);
      // selection buttons, money slots and the delivery door on the right
      for (let i = 0; i < 8; i++) { const y = 40 + i * 58; c.fillStyle = '#e9edf3'; c.fillRect(pw + 18, y, w - pw - 36, 44); c.fillStyle = i % 2 ? col[0] : '#3a3a3a'; c.fillRect(pw + 24, y + 6, 22, 32); c.fillStyle = '#111'; c.font = '700 16px sans-serif'; c.textAlign = 'left'; c.fillText('$2', pw + 54, y + 28); }
      c.fillStyle = '#1aff8c'; c.fillRect(pw + 18, 520, w - pw - 36, 28); c.fillStyle = '#222'; c.fillRect(pw + 30, 566, w - pw - 60, 14); c.fillRect(pw + 30, 596, w - pw - 60, 30);
      c.fillStyle = '#050505'; c.fillRect(30, h * 0.84, pw - 50, h * 0.12); c.fillStyle = '#666'; c.font = '700 22px sans-serif'; c.textAlign = 'center'; c.fillText('PUSH', pw / 2, h * 0.91);
    });
    const face = new THREE.Mesh(new THREE.PlaneGeometry(Wv - 0.04, Hv - 0.06), new THREE.MeshStandardMaterial({ map: art, emissive: 0xffffff, emissiveMap: art, emissiveIntensity: 0.55, roughness: 0.3 }));
    face.position.set(0, Hv / 2, Dv / 2 + 0.002); g.add(face);
    return g;
  }

  _placeVending() {
    // with a neighbour on that side: just past it, in the row. Alone: well clear and set back, so you can walk
    // round to the side view with nothing between you and the glass.
    const side = { '-1': this.nbMode === 'left' || this.nbMode === 'both', '1': this.nbMode === 'right' || this.nbMode === 'both' };
    for (const v of this.farCabs) {
      const sx = v.userData.sx;
      if (side[sx]) { const nw = NB().W; v.position.set(sx * (CAB.W / 2 + 0.06 + nw + 0.12 + 0.06 + 0.56), CAB.floor, CAB.D / 2 + 0.06 - 0.43); v.rotation.y = -sx * 0.12; }
      else { v.position.set(sx * (CAB.W / 2 + 1.35 * VK + 0.9), CAB.floor, -CAB.D / 2 - 0.25); v.rotation.y = -sx * 0.35; }
    }
  }

  // Rebuild everything that depends on the cabinet format (size, holes, bridge, lights, views)
  setFormat() {
    if (this.cab) this.scene.remove(this.cab);
    this.builtFormat = CAB.format;
    scaleViews();
    this._cabinet();
    this._lcd();
    this.floorM.position.y = CAB.floor;
    this._placeVending();
    this.scene.fog.near = 2.6 * Math.max(1, VK); this.scene.fog.far = 6 * Math.max(1, VK); // the arcade's haze, scaled so a giant cabinet isn't lost in it
    this.camera.far = 20 * Math.max(1, VK); this.camera.updateProjectionMatrix();
    const oc = this.controls;
    oc.minDistance = 0.55 * VK; oc.maxDistance = 2.4 * VK; oc.target.copy(TARGET);
    this.camera.position.set(...VIEWS.front.pos); oc.update();
    if (this.board) this.board.position.set(0, CAB.TOP + 0.44, CAB.D / 2 + 0.08);
    this._sizeRefs();
  }

  // ---- size references: things everyone knows the size of, so a mini or a giant reads as one ----
  setSizeRefs(on) { this.sizeOn = on; this._sizeRefs(); }
  _sizeRefs() {
    if (this.sizeG) { this.scene.remove(this.sizeG); this.sizeG = null; }
    if (!this.sizeOn) return;
    const { W, D, TOP } = CAB, g = this.sizeG = new THREE.Group(); this.scene.add(g);
    const side = this.nbMode === 'left' ? 1 : -1, crowded = this.nbMode === 'both';
    // 1. a 355 ml soda can (12.2 cm tall, 6.6 cm across) on the control panel, right of the button
    const label = canvasTex(256, 128, (c, w, h) => { c.fillStyle = '#d9203a'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.fillRect(0, h * 0.42, w, h * 0.16); c.font = '700 40px Bungee, Impact, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.fillText('FIZZ', w * 0.25, h * 0.27); c.fillText('FIZZ', w * 0.75, h * 0.27); c.fillStyle = '#d9203a'; c.font = '700 18px sans-serif'; c.fillText('355 ml', w * 0.25, h * 0.5); c.fillText('355 ml', w * 0.75, h * 0.5); });
    const can = new THREE.Group(), al = new THREE.MeshStandardMaterial({ color: 0xd8dce4, metalness: 1, roughness: 0.25 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.033, 0.11, 32, 1, true), new THREE.MeshPhysicalMaterial({ map: label, metalness: 0.5, roughness: 0.3, clearcoat: 1 }));
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.033, 0.012, 32), al); top.position.y = 0.061;
    const bot = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.029, 0.006, 32), al); bot.position.y = -0.058;
    can.add(body, top, bot); can.traverse(o => { o.castShadow = true; });
    can.position.set(0.21, -0.075 + 0.061, D / 2 + 0.11); can.rotation.set(0.18, 0.6, 0); g.add(can);
    // 2. arcade stools, one in front of each cabinet, pushed a little to one side the way players leave them:
    //    a 65 cm seat (counter height), 36 cm across, on a chrome column with a foot ring
    const fronts = [0, ...(this.nbMode === 'both' ? [-1, 1] : this.nbMode === 'left' ? [-1] : this.nbMode === 'right' ? [1] : [])
      .map(sx => sx * (W / 2 + 0.06 + NB().W / 2 + 0.06))];
    fronts.forEach((x, i) => { const st = this._stool(i ? 0x2a6fdb : 0xd9203a); st.position.set(x + 0.16 * (i % 2 ? -1 : 1), CAB.floor, D / 2 + 0.44); st.rotation.y = 0.4 * i; g.add(st); });
    // 3. a person: the Garden of Delight spaceman, 1.8 m in his boots, standing beside the cabinet
    loadAstronaut().then(sc => {
      if (this.sizeG !== g) return;
      const man = sc.clone(true), mat = suitMaterial(); man.traverse(o => { if (o.isMesh) { o.material = mat; o.castShadow = true; } });
      // standing at the soda machine, a customer's step in front of it, on the cabinet's side of it: the two read as a
      // pair, and both stay out of the front and side views (you see them when you step back or orbit)
      const v = this.farCabs.find(f => f.userData.sx === side), vp = v.position;
      man.position.set(vp.x - side * 0.7, CAB.floor, vp.z + 0.75);
      man.rotation.y = side * 0.55; g.add(man);
    }, () => {});
  }

  _stool(color) { // a chrome-pedestal arcade stool, its seat 65 cm off the floor
    const g = new THREE.Group(), chrome = new THREE.MeshStandardMaterial({ color: 0xe4e8ee, metalness: 1, roughness: 0.18 });
    const vinyl = new THREE.MeshPhysicalMaterial({ color, roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.3 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.22, 0.025, 40), chrome); base.position.y = 0.0125;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.03, 0.56, 20), chrome); col.position.y = 0.3;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.011, 10, 48), chrome); ring.rotation.x = Math.PI / 2; ring.position.y = 0.3;
    g.add(base, col, ring);
    for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2, sp = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.15, 8), chrome);
      sp.rotation.z = Math.PI / 2; sp.rotation.y = a; sp.position.set(Math.cos(a) * 0.095, 0.3, -Math.sin(a) * 0.095); g.add(sp); }
    const pan = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.11, 0.03, 40), chrome); pan.position.y = 0.595;
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.175, 0.04, 48), vinyl); seat.position.y = 0.618;
    const top = new THREE.Mesh(new THREE.SphereGeometry(0.18, 48, 12, 0, Math.PI * 2, 0, Math.PI / 2), vinyl); top.scale.y = 0.07; top.position.y = 0.638;
    const pipe = new THREE.Mesh(new THREE.TorusGeometry(0.178, 0.006, 8, 64), chrome); pipe.rotation.x = Math.PI / 2; pipe.position.y = 0.595;
    g.add(pan, seat, top, pipe); g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return g;
  }

  // ---- back-wall decor ----
  setDecor(theme) { this.decorTheme = theme; this._buildDecor(); }

  _neonLine(pts, color, closed = false, rad = 0.005, glow = 0.12) { // a bent neon tube with its halo
    const curve = new THREE.CatmullRomCurve3(pts, closed, 'catmullrom', 0.05), n = Math.max(24, pts.length * 6), g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, n, rad, 8, closed), this._neon(color, 2.6)));
    g.add(this._halo(new THREE.TubeGeometry(curve, n, rad * 3.2, 8, closed), color, glow));
    return g;
  }

  _shape(kind, R, cols) { // a neon drawing of `kind`, radius R, in the wall plane (x right, y up)
    const g = new THREE.Group(), V = (x, y) => new THREE.Vector3(x * R, y * R, 0), c0 = cols[0], c1 = cols[1 % cols.length], c2 = cols[2 % cols.length];
    const ring = (r, n = 64, cx = 0, cy = 0, sx = 1, sy = 1) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return V(cx + Math.cos(a) * r * sx, cy + Math.sin(a) * r * sy); });
    const rad = Math.max(0.0035, R * 0.035), add = (pts, c, closed = true, k = 1) => g.add(this._neonLine(pts, c, closed, rad * k));
    const star = (n, ro, ri, rot = Math.PI / 2) => Array.from({ length: 2 * n }, (_, i) => { const a = rot + (i * Math.PI) / n, r = i % 2 ? ri : ro; return V(Math.cos(a) * r, Math.sin(a) * r); });
    switch (kind) {
      case 'rings': add(ring(1), c0); add(ring(0.8), c1, true, 0.75); break;
      case 'star': add(star(5, 1, 0.45), c0); break;
      case 'sparkle': add(star(4, 1, 0.22, 0), c0); break;
      case 'circle': add(ring(1, 40), c0); break;
      case 'heart': add(Array.from({ length: 64 }, (_, i) => { const t = (i / 64) * Math.PI * 2; return V(Math.sin(t) ** 3, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16 + 0.1); }), c0); break;
      case 'bolt': add([V(0.25, 1), V(-0.45, 0.05), V(0.05, 0.05), V(-0.3, -1), V(0.5, 0.15), V(0.0, 0.15), V(0.4, 1)], c0); break;
      case 'diamond': add([V(0, 1), V(0.65, 0), V(0, -1), V(-0.65, 0)], c0); break;
      case 'capsule': add(ring(1), c0); add([V(-1, 0), V(1, 0)], c1, false); add(ring(0.18, 24, 0, 0), c2, true, 0.7); break;
      case 'starburst': add(ring(0.55, 48), c0); for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, r1 = 0.68, r2 = i % 2 ? 0.95 : 0.82; add([V(Math.cos(a) * r1, Math.sin(a) * r1), V(Math.cos(a) * r2, Math.sin(a) * r2)], i % 2 ? c1 : c2, false, 0.7); } break;
      case 'dice': add([V(-0.8, -0.8), V(0.8, -0.8), V(0.8, 0.8), V(-0.8, 0.8)], c0); for (const [x, y] of [[-0.45, 0.45], [0, 0], [0.45, -0.45], [0.45, 0.45], [-0.45, -0.45]]) add(ring(0.1, 16, x, y), c1, true, 0.8); break;
      case 'fin': add([V(-1, -0.55), V(-0.35, -0.2), V(0.15, 0.6), V(0.25, 1), V(0.35, 0.2), V(0.6, -0.4), V(1, -0.55)], c0, false); add([V(-1, -0.75), V(-0.5, -0.62), V(0, -0.75), V(0.5, -0.62), V(1, -0.75)], c1, false, 0.7); break;
      case 'ufo': add(ring(1, 48, 0, -0.05, 1, 0.3), c0); add(Array.from({ length: 17 }, (_, i) => { const a = (i / 16) * Math.PI; return V(Math.cos(a) * 0.45, 0.2 + Math.sin(a) * 0.45); }), c1, false); for (const x of [-0.35, 0, 0.35]) add([V(x * 0.6, -0.4), V(x * 1.4, -1)], c2, false, 0.6); break;
      case 'planet': add(ring(0.6), c0); add(ring(1, 64, 0, 0, 1, 0.28).map(v => v.applyAxisAngle(new THREE.Vector3(0, 0, 1), -0.35)), c1, true, 0.7); break;
      case 'blackhole': add(ring(0.42), c0); for (let k = 0; k < 2; k++) add(Array.from({ length: 40 }, (_, i) => { const t = i / 39, a = k * Math.PI + t * Math.PI * 2.2, r = 0.5 + t * 0.5; return V(Math.cos(a) * r, Math.sin(a) * r * 0.55); }), k ? c2 : c1, false, 0.7); break;
      case 'eq': { const bars = []; for (let i = 0; i < 7; i++) { const x = -0.9 + i * 0.3, b = this._neonLine([V(x, -0.9), V(x, 0.9)], cols[i % cols.length], false, rad); b.userData.x = x; bars.push(b); g.add(b); }
        g.userData.eq = bars; add([V(-1.05, -1), V(1.05, -1)], c0, false, 0.7); break; }
      default: add(ring(1), c0);
    }
    return g;
  }

  _buildDecor() {
    if (!this.decorG) return;
    const G = this.decorG, S = this.decorSpot; G.clear(); this.decorAnim = [];
    const T = DECOR[this.decorTheme] || DECOR.arcade, pick = (a) => a[Math.floor(Math.random() * a.length)];
    const cols = [...T.cols].sort(() => Math.random() - 0.5);
    // centrepiece: the round spot. With the mirror on, the mirror sits in it and the piece becomes its frame (rings).
    const kind = this.mirror ? 'rings' : pick(T.center);
    const c = this._shape(kind, S.r * (this.mirror ? 1.12 : 1), cols); c.position.set(S.x, S.y, S.z); G.add(c);
    if (c.userData.eq) this.decorAnim.push((t) => c.userData.eq.forEach((b, i) => { b.scale.y = 0.35 + 0.65 * Math.abs(Math.sin(t * (2.1 + i * 0.37) + i)); }));
    // a few small shapes scattered on the wall, kept clear of the centrepiece
    const { W, TOP } = CAB, n = 3 + Math.floor(Math.random() * 4), placed = [{ x: S.x, y: S.y, r: S.r * 1.35 }];
    for (let i = 0, tries = 0; i < n && tries < 80; tries++) {
      const r = S.r * (0.18 + Math.random() * 0.22), x = (Math.random() - 0.5) * (W - 2 * r - 0.06), y = r + 0.08 * TOP + Math.random() * (TOP * 0.82 - 2 * r);
      if (placed.some(p => Math.hypot(p.x - x, p.y - y) < p.r + r + 0.02)) continue;
      placed.push({ x, y, r }); i++;
      const sh = this._shape(pick(T.small), r, [cols[i % cols.length], cols[(i + 1) % cols.length], cols[(i + 2) % cols.length]]);
      sh.position.set(x, y, S.z + 0.004); sh.rotation.z = (Math.random() - 0.5) * 0.6; G.add(sh);
      if (Math.random() < 0.4) { const ph = Math.random() * 6, sp = 1.5 + Math.random() * 3; this.decorAnim.push((t) => { sh.visible = Math.sin(t * sp + ph) > -0.55; }); } // some blink
    }
    if (this.mirror) this._placeMirror();
  }

  // ---- mirror mode: the centre circle shows the player, face kept centred ----
  setMirror(video) {
    if (this.mirrorM) { this.decorG?.remove(this.mirrorM); this.mirrorM.geometry.dispose(); this.mirrorM.material.map?.dispose(); this.mirrorM = null; }
    this.mirror = video || null;
    this._buildDecor();
  }

  _placeMirror() {
    const S = this.decorSpot, tex = new THREE.VideoTexture(this.mirror); tex.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.CircleGeometry(S.r * 0.98, 64), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, toneMapped: false }));
    m.scale.x = -1; // a mirror, not a camera: left is left
    m.position.set(S.x, S.y, S.z + 0.002); this.decorG.add(m);
    const glass = new THREE.Mesh(new THREE.CircleGeometry(S.r * 0.98, 64), new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.12, roughness: 0.05, metalness: 0.9, clearcoat: 1, depthWrite: false }));
    glass.position.set(S.x, S.y, S.z + 0.004); this.decorG.add(glass);
    this.mirrorM = m; this.setMirrorCrop(0.5, 0.5, 1);
  }

  // crop: face centre (cx, cy) and size (fraction of the frame's height), in video pixels' 0..1 space
  setMirrorCrop(cx, cy, size) {
    const m = this.mirrorM; if (!m) return; const v = this.mirror, tex = m.material.map;
    const vw = v.videoWidth || 640, vh = v.videoHeight || 480, side = Math.min(vw, vh, size * vh);
    const rx = side / vw, ry = side / vh;
    tex.repeat.set(rx, ry);
    tex.offset.set(Math.min(1 - rx, Math.max(0, cx - rx / 2)), Math.min(1 - ry, Math.max(0, 1 - cy - ry / 2)));
  }

  _lights(g) {
    const { W, TOP } = CAB;
    const top = new THREE.SpotLight(0xfff6f0, 4.5 * Math.max(1, VK * VK * 0.8), 3 * VK, Math.PI / 3.2, 0.6, 1.2);
    top.position.set(0, TOP + 0.22, 0.02); top.target.position.set(0, 0, 0);
    top.castShadow = true; top.shadow.mapSize.set(1024, 1024); top.shadow.bias = -0.0004; top.shadow.radius = 4;
    top.shadow.camera.near = 0.1; top.shadow.camera.far = TOP + 0.8;
    g.add(top, top.target);
    for (const x of [-W / 2 - 0.05, W / 2 + 0.05]) {
      const p = new THREE.PointLight(PINK, 0.35, 1.6 * VK, 2); p.position.set(x, 0.5 * TOP / 0.86, 0.36); g.add(p);
    }
    const tl = new THREE.PointLight(TEAL, 0.5, 1.8, 2); tl.position.set(0, -0.25, CAB.D / 2 + 0.37); g.add(tl);
    if (VK > 1.6) { // a room-sized cabinet needs its own lighting rig, not one lamp in the lid
      const key = new THREE.DirectionalLight(0xfff2ea, 0.9 + 0.25 * VK); key.position.set(0.6 * W, TOP * 1.6, CAB.D * 1.8); key.target.position.set(0, TOP * 0.25, 0); g.add(key, key.target);
      for (const x of [-W / 3, W / 3]) { const pl = new THREE.PointLight(0xffe8f6, 2.2 * VK, 4 * VK, 1.6); pl.position.set(x, TOP * 0.85, 0); g.add(pl); }
    }
  }

  // soft additive halo around a neon tube (cheap stand-in for bloom)
  _halo(geom, color, opacity = 0.16) {
    const m = new THREE.Mesh(geom, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.renderOrder = 2; return m;
  }

  _neon(color, intensity = 3.2) {
    return new THREE.MeshStandardMaterial({ color: 0x000000, emissive: color, emissiveIntensity: intensity, roughness: 0.4 });
  }

  _cabinet() {
    const s = this.scene, { W, D, TOP } = CAB;
    const g = this.cab = new THREE.Group(); s.add(g);
    this._lights(g);
    // fur bed: the cabinet floor minus its holes, cut on the same grid as the physics
    const fur = this.furMat ||= new THREE.MeshPhysicalMaterial({ color: 0xf4f1fa, roughness: 1, sheen: 1, sheenColor: 0xffffff, sheenRoughness: 0.6, bumpMap: this.fabric, bumpScale: 2.5 });
    const T = 0.04;
    const xs = [...new Set([-W / 2, W / 2, ...HOLES.flatMap(h => [h.x0, h.x1])])].sort((a, b) => a - b);
    const zs = [...new Set([-D / 2, D / 2, ...HOLES.flatMap(h => [h.z0, h.z1])])].sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < zs.length; j++) {
      const cx = (xs[i] + xs[i + 1]) / 2, cz = (zs[j] + zs[j + 1]) / 2;
      if (xs[i + 1] - xs[i] < 1e-3 || zs[j + 1] - zs[j] < 1e-3 || HOLES.some(h => cx > h.x0 && cx < h.x1 && cz > h.z0 && cz < h.z1)) continue;
      const b = new THREE.Mesh(new THREE.BoxGeometry(xs[i + 1] - xs[i], T, zs[j + 1] - zs[j]), fur);
      b.position.set(cx, -T / 2, cz); b.receiveShadow = true; g.add(b);
    }
    // back wall tiles
    const tiles = canvasTex(1024, 1024, (c, w, h) => {
      c.fillStyle = '#f6f4fb'; c.fillRect(0, 0, w, h);
      c.strokeStyle = '#c9c4d6'; c.lineWidth = 3;
      for (let i = 0; i <= 12; i++) { c.beginPath(); c.moveTo(i * w / 12, 0); c.lineTo(i * w / 12, h); c.stroke(); c.beginPath(); c.moveTo(0, i * h / 12); c.lineTo(w, i * h / 12); c.stroke(); }
    });
    tiles.wrapS = tiles.wrapT = THREE.RepeatWrapping; tiles.repeat.set(W / 0.8, (TOP + 0.1) / 0.96);
    const back = new THREE.Mesh(new THREE.PlaneGeometry(W, TOP + 0.1), new THREE.MeshStandardMaterial({ map: tiles, roughness: 0.35, emissive: 0xffffff, emissiveMap: tiles, emissiveIntensity: 0.04 }));
    back.position.set(0, (TOP + 0.1) / 2 - 0.02, -D / 2 - 0.005); back.receiveShadow = true; g.add(back);
    // neon sign on back wall
    // back-wall decor: a centrepiece (the spot the mirror takes) plus a few small neon shapes, themed per machine
    const rk = Math.min(W / 0.8, TOP / 0.86);
    this.decorSpot = { x: 0.08 * rk, y: 0.5 * TOP / 0.86, z: -D / 2 + 0.02, r: 0.15 * rk };
    this.decorG = new THREE.Group(); g.add(this.decorG); this.decorAnim = [];
    this._buildDecor();
    // side walls tiles (dim)
    for (const sx of [-1, 1]) {
      const sw = new THREE.Mesh(new THREE.PlaneGeometry(D, TOP + 0.1), new THREE.MeshPhysicalMaterial({ color: 0xffd6ee, roughness: 0.05, transparent: true, opacity: 0.08, envMapIntensity: 0.2, side: THREE.DoubleSide, depthWrite: false }));
      sw.rotation.y = sx * Math.PI / 2; sw.position.set(sx * (W / 2 + 0.005), (TOP + 0.1) / 2 - 0.02, 0); g.add(sw);
    }
    // front glass
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(W, TOP + 0.1), new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.02, metalness: 0, transparent: true, opacity: 0.05, envMapIntensity: 0.25, depthWrite: false }));
    glass.position.set(0, (TOP + 0.1) / 2 - 0.02, D / 2 + 0.006); g.add(glass);
    // chute guard (acrylic) + shaft
    const acr = new THREE.MeshPhysicalMaterial({ color: 0xe6f7ff, roughness: 0.08, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false });
    this.lipMat = acr; this.lipG = new THREE.Group(); g.add(this.lipG);
    const glowMat = this._neon(TEAL, 0.0); this.chuteGlow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), glowMat); // material shared by every hole
    for (const H of HOLES) {
      const hw = H.x1 - H.x0, hd = H.z1 - H.z0, cx = (H.x0 + H.x1) / 2, cz = (H.z0 + H.z1) / 2;
      const shaft = new THREE.Mesh(new THREE.BoxGeometry(hw, 0.4, hd), new THREE.MeshStandardMaterial({ color: 0x1a1024, roughness: 0.9, side: THREE.BackSide }));
      shaft.position.set(cx, -0.22, cz); g.add(shaft);
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(hw - 0.01, hd - 0.01), glowMat);
      glow.rotation.x = -Math.PI / 2; glow.position.set(cx, -0.42, cz); g.add(glow);
    }
    // UFO bridge: two chrome bars across the pit, on end posts
    if (CAB.bridge) {
      const b = CAB.bridge, bar = new THREE.MeshStandardMaterial({ color: 0xe9edf5, metalness: 1, roughness: 0.18 });
      for (const sz of [-1, 1]) {
        const m = new THREE.Mesh(new THREE.CylinderGeometry(b.barR, b.barR, 2 * b.hx + 2 * b.barR, 20), bar);
        m.rotation.z = Math.PI / 2; m.position.set(0, -b.barR, b.zc + sz * b.gap / 2); m.castShadow = m.receiveShadow = true; g.add(m);
        for (const sx of [-1, 1]) { const post = new THREE.Mesh(new THREE.CylinderGeometry(b.barR * 1.3, b.barR * 1.3, 0.4, 12), bar); post.position.set(sx * (b.hx + b.barR), -0.21, b.zc + sz * b.gap / 2); g.add(post); }
      }
      const rubber = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.8 });
      for (const sz of [-1, 1]) for (const sx of [-1, 1]) { const cap = new THREE.Mesh(new THREE.SphereGeometry(b.barR * 1.25, 12, 8), rubber); cap.position.set(sx * (b.hx + b.barR), -b.barR, b.zc + sz * b.gap / 2); g.add(cap); }
    }
    // shelf
    this.shelf = new THREE.Mesh(new THREE.BoxGeometry(0.56 * W / 0.8, 0.012, 0.12), acr); this.shelf.position.set(0.05 * W / 0.8, 0.16 * TOP / 0.86, -D / 2 + 0.06); this.shelf.visible = false; g.add(this.shelf);
    // cabinet shell
    const shell = new THREE.MeshPhysicalMaterial({ color: 0xf3eef7, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.2 });
    const pinkShell = new THREE.MeshPhysicalMaterial({ color: 0xff7cc4, roughness: 0.3, clearcoat: 0.8 });
    const bh = CAB.format === 'mini' ? 0.1 : -0.05 - CAB.floor;
    const base = new THREE.Mesh(new RoundedBoxGeometry(W + 0.12, bh, D + 0.12, 4, 0.025), shell);
    base.position.set(0, -0.05 - bh / 2, 0); base.castShadow = base.receiveShadow = true; g.add(base);
    const canopy = new THREE.Mesh(new RoundedBoxGeometry(W + 0.12, 0.2, D + 0.12, 4, 0.02), pinkShell);
    canopy.position.set(0, TOP + 0.2, 0); g.add(canopy);
    this.lid = [canopy];
    const mq = canvasTex(1024, 256, (c, w, h) => drawMarquee(c, w, h, this.marqueeTitle || 'MEGACLAW'));
    this.marqueeTex = mq;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(W + 0.06, 0.19 * Math.min(1.4, W / 0.8)), new THREE.MeshStandardMaterial({ map: mq, emissive: 0xffffff, emissiveMap: mq, emissiveIntensity: 1.6 }));
    sign.position.set(0, TOP + 0.2, D / 2 + 0.062); g.add(sign); this.lid.push(sign);
    // LED strip under canopy
    const led = new THREE.Mesh(new THREE.BoxGeometry(W - 0.1, 0.01, 0.05), this._neon(0xffffff, 1.4)); led.position.set(0, TOP + 0.09, 0.05); g.add(led);
    // corner neon tubes
    for (const [x, z] of [[-W / 2 - 0.045, D / 2 + 0.045], [W / 2 + 0.045, D / 2 + 0.045], [-W / 2 - 0.045, -D / 2 - 0.045], [W / 2 + 0.045, -D / 2 - 0.045]]) {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, TOP + 0.08, 10), this._neon(PINK, 3.4)); tube.position.set(x, TOP / 2 + 0.02, z); g.add(tube);
      const halo = this._halo(new THREE.CylinderGeometry(0.03, 0.03, TOP + 0.1, 12, 1, true), PINK, 0.12); halo.position.copy(tube.position); g.add(halo);
    }
    // control panel
    const panel = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.05, 0.16, 3, 0.015), new THREE.MeshPhysicalMaterial({ color: 0x23182e, roughness: 0.3, clearcoat: 1 }));
    panel.position.set(0, -0.1, D / 2 + 0.11); panel.rotation.x = 0.18; g.add(panel);
    this.stick = new THREE.Group(); this.stick.position.set(-0.13, -0.075, D / 2 + 0.11);
    const shaftM = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.06), new THREE.MeshStandardMaterial({ color: 0xcccccc, metalness: 1, roughness: 0.25 }));
    shaftM.position.y = 0.03; const ball = new THREE.Mesh(new THREE.SphereGeometry(0.018, 24, 16), new THREE.MeshPhysicalMaterial({ color: 0xf5f5f5, roughness: 0.15, clearcoat: 1 }));
    ball.position.y = 0.065; this.stick.add(shaftM, ball); g.add(this.stick);
    this.btnMat = new THREE.MeshPhysicalMaterial({ color: 0xff2d55, emissive: 0xff2d55, emissiveIntensity: 0.6, roughness: 0.2, clearcoat: 1 });
    this.btn = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.02, 32), this.btnMat); this.btn.position.set(0.13, -0.07, D / 2 + 0.11); g.add(this.btn);
    const trimPath = new THREE.CatmullRomCurve3([[-0.3, -0.06], [-0.3, -0.2], [0.3, -0.2], [0.3, -0.06]].map(([x, y]) => new THREE.Vector3(x, y, D / 2 + 0.065)));
    g.add(new THREE.Mesh(new THREE.TubeGeometry(trimPath, 40, 0.006, 8), this._neon(TEAL, 3)));
    g.add(this._halo(new THREE.TubeGeometry(trimPath, 40, 0.02, 8), TEAL, 0.14));
    const trim2 = new THREE.CatmullRomCurve3([[-0.26, -0.24], [-0.26, -0.3], [0.26, -0.3], [0.26, -0.24]].map(([x, y]) => new THREE.Vector3(x, y, D / 2 + 0.065)));
    g.add(new THREE.Mesh(new THREE.TubeGeometry(trim2, 40, 0.006, 8), this._neon(PINK, 3)));
    g.add(this._halo(new THREE.TubeGeometry(trim2, 40, 0.02, 8), PINK, 0.14));
    // gantry rails
    const metal = this.chrome = new THREE.MeshStandardMaterial({ color: 0xd8dbe2, metalness: 1, roughness: 0.22 });
    for (const sx of [-1, 1]) { const rail = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, D), metal); rail.position.set(sx * (W / 2 - 0.02), TOP + 0.06, 0); g.add(rail); }
    this.bridge = new THREE.Mesh(new THREE.BoxGeometry(W - 0.03, 0.018, 0.03), metal); this.bridge.position.y = TOP + 0.06; g.add(this.bridge);
    // a mini crane bank is stacked two high: a second row of minis under this one
    if (CAB.format === 'mini') g.add(this._dummyCab({ x: 0, y: LOWER_Y(), hue: TEAL, types: this.stock?.types, size: this.stock?.size, lower: true, seed: 11 }));
  }

  // game-centre sign on the canopy: the machine's name, garish
  setMarquee(title) {
    this.marqueeTitle = title;
    const draw = () => { const t = this.marqueeTex, c = t.image; drawMarquee(c.getContext('2d'), c.width, c.height, this.marqueeTitle); t.needsUpdate = true; };
    draw();
    if (document.fonts && !this._fontsAsked) { this._fontsAsked = true; Promise.all([document.fonts.load('100px "Dela Gothic One"', 'ABCクレーンゲーム景品ゲット'), document.fonts.load('100px "Rampart One"', 'ABC')]).then(() => draw(), () => {}); }
  }

  setCabinet(m) {
    const st = { types: m.prize.types, size: m.prize.size, key: m.prize.types.join() + m.prize.size };
    const restock = this.stock?.key !== st.key; this.stock = st;
    if (CAB.format !== this.builtFormat || (CAB.format === 'mini' && restock)) this.setFormat();
    const { W, D } = CAB;
    this.lipG.clear();
    for (const H of HOLES) {
      const lip = H === CHUTE && CAB.bridge ? 0 : Math.max(0.01, m.chuteLip);
      if (!lip) continue;
      const add = (w, d, x, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, lip, d), this.lipMat); b.position.set(x, lip / 2, z); this.lipG.add(b); };
      if (H.x0 > -W / 2 + 1e-3) add(0.006, H.z1 - H.z0, H.x0 - 0.004, (H.z0 + H.z1) / 2);
      if (H.x1 < W / 2 - 1e-3) add(0.006, H.z1 - H.z0, H.x1 + 0.004, (H.z0 + H.z1) / 2);
      if (H.z0 > -D / 2 + 1e-3) add(H.x1 - H.x0 + 0.006, 0.006, (H.x0 + H.x1) / 2, H.z0 - 0.004);
      if (H.z1 < D / 2 - 1e-3) add(H.x1 - H.x0 + 0.006, 0.006, (H.x0 + H.x1) / 2, H.z1 + 0.004);
    }
    this.shelf.visible = !!m.shelf;
  }

  _claw() {
    const g = this.clawG = new THREE.Group(); this.scene.add(g);
    this.trolley = new THREE.Mesh(new RoundedBoxGeometry(0.07, 0.04, 0.06, 2, 0.008), this.chrome);
    this.scene.add(this.trolley);
    this.headM = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.038, 0.06, 40), this.chrome); body.castShadow = true;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.0385, 0.0385, 0.012, 40), new THREE.MeshPhysicalMaterial({ color: 0xd3122f, roughness: 0.3, clearcoat: 1 }));
    band.position.y = 0.02;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.034, 0.014, 32), this.chrome); cap.position.y = 0.037;
    this.headM.add(body, band, cap);
    g.add(this.headM);
    // coiled cord (helix), scaled to length each frame
    const pts = []; for (let i = 0; i <= 400; i++) { const t = i / 400; pts.push(new THREE.Vector3(Math.cos(t * 60 * Math.PI) * 0.011, -t, Math.sin(t * 60 * Math.PI) * 0.011)); }
    this.cord = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 800, 0.0022, 6), new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.5 }));
    this.cord.castShadow = true; this.scene.add(this.cord);
    this.prongM = [];
  }

  buildClaw(sim) {
    for (const p of this.prongM) this.scene.remove(p);
    this.prongM = [];
    const cs = this.cs = sim.m.clawScale ?? 1;
    this.human = !!sim.m.human;
    this.headM.scale.setScalar(cs); this.trolley.scale.setScalar(Math.min(3, Math.max(1, cs * 0.8))); this.cord.scale.x = this.cord.scale.z = Math.min(2.2, Math.sqrt(cs));
    if (this.spaceman) this.spaceman.all.forEach(o => { o.visible = this.human; });
    if (this.human && !this.spaceman) loadAstronaut().then(sc => { this._buildSpaceman(sc); this.spaceman.all.forEach(o => { o.visible = this.human; }); }, () => {});
    for (const p of sim.prongs) {
      const grp = new THREE.Group();
      const pts = p.prof.map(v => new THREE.Vector3(...v));
      const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.2);
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, p.rad, 10), this.chrome); tube.castShadow = true;
      grp.add(tube);
      const tipBall = new THREE.Mesh(new THREE.SphereGeometry(p.rad * 1.15, 12, 8), new THREE.MeshPhysicalMaterial({ color: 0x222222, roughness: 0.6 }));
      tipBall.position.copy(pts[pts.length - 1]); grp.add(tipBall);
      if (sim.m.tips === 'pad') { // flat rubber paddles on the fingers (UFO-catcher arms)
        const L = sim.m.prongLen, w = (sim.m.prongs === 2 ? 0.052 : 0.032) * L, padM = new THREE.MeshStandardMaterial({ color: 0x2b2b30, roughness: 0.85 });
        for (const [a, b] of [[1, 2], [2, 3]]) {
          const A = pts[a], B = pts[b], d = B.clone().sub(A), len = d.length();
          const pad = new THREE.Mesh(new THREE.BoxGeometry(w, len + 0.004, 0.006), padM);
          pad.position.copy(A).add(B).multiplyScalar(0.5);
          const ax = new THREE.Vector3(p.axis.x, 0, p.axis.z).normalize(), up = d.normalize(), nrm = new THREE.Vector3().crossVectors(ax, up).normalize();
          pad.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(ax, up, nrm)); pad.castShadow = true; grp.add(pad);
        }
      } else if (sim.m.prongs === 2) {
        const foot = new THREE.Mesh(new THREE.CylinderGeometry(p.rad, p.rad, 0.048 * sim.m.prongLen, 10), this.chrome);
        foot.position.copy(pts[2]); foot.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(p.axis.x, 0, p.axis.z)); grp.add(foot);
      }
      this.scene.add(grp); this.prongM.push(grp);
    }
  }

  // printed artwork for boxes, packs, balls, bags and bottles (all invented brands)
  _print(kind, c0, c1) {
    const key = kind + c0 + c1; if (this.tex[key]) return this.tex[key];
    const F = (px) => `700 ${px}px Bungee, Impact, sans-serif`;
    const star = (g, x, y, r, n = 5) => { g.beginPath(); for (let i = 0; i < 2 * n; i++) { const a = -Math.PI / 2 + i * Math.PI / n, rr = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); g.fill(); };
    const face = (g, x, y, r, col) => { // a little invented mascot
      g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      g.beginPath(); g.arc(x - r * 0.62, y - r * 0.78, r * 0.32, 0, 7); g.arc(x + r * 0.62, y - r * 0.78, r * 0.32, 0, 7); g.fill();
      g.fillStyle = '#1b1324'; g.beginPath(); g.arc(x - r * 0.33, y - r * 0.05, r * 0.1, 0, 7); g.arc(x + r * 0.33, y - r * 0.05, r * 0.1, 0, 7); g.fill();
      g.strokeStyle = '#1b1324'; g.lineWidth = r * 0.07; g.beginPath(); g.arc(x, y + r * 0.18, r * 0.16, 0.2, Math.PI - 0.2); g.stroke();
      g.fillStyle = 'rgba(255,120,150,.55)'; g.beginPath(); g.arc(x - r * 0.55, y + r * 0.2, r * 0.13, 0, 7); g.arc(x + r * 0.55, y + r * 0.2, r * 0.13, 0, 7); g.fill();
    };
    let t;
    if (kind === 'figure') t = canvasTex(256, 384, (g, w, h) => {
      g.fillStyle = c0; g.fillRect(0, 0, w, h);
      g.fillStyle = c1; g.fillRect(0, h * 0.78, w, h * 0.22); g.fillRect(0, 0, w, h * 0.08);
      g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(w * 0.14, h * 0.16, w * 0.72, h * 0.56);
      face(g, w / 2, h * 0.44, w * 0.2, c1);
      g.fillStyle = '#fff'; g.font = F(34); g.textAlign = 'center'; g.fillText('MEGA', w / 2, h * 0.9);
    });
    else if (kind === 'pack') t = canvasTex(256, 416, (g, w, h) => { // trading-card booster (invented "Card Quest")
      const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, c0); gr.addColorStop(0.5, '#ffffff'); gr.addColorStop(0.55, c0); gr.addColorStop(1, c1);
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(0,0,0,.25)'; for (let y = 0; y < h; y += 8) g.fillRect(0, y, w, 1); // crimp + foil lines
      g.fillStyle = '#ccc'; g.fillRect(0, 0, w, 18); g.fillRect(0, h - 18, w, 18);
      g.fillStyle = c1; star(g, w / 2, h * 0.47, w * 0.34, 8);
      face(g, w / 2, h * 0.5, w * 0.17, '#ffe36b');
      g.fillStyle = '#fff'; g.strokeStyle = '#1b1324'; g.lineWidth = 6; g.font = F(40); g.textAlign = 'center';
      g.strokeText('CARD', w / 2, h * 0.17); g.fillText('CARD', w / 2, h * 0.17); g.strokeText('QUEST', w / 2, h * 0.26); g.fillText('QUEST', w / 2, h * 0.26);
      g.font = F(20); g.fillStyle = '#1b1324'; g.fillText('10 CARDS', w / 2, h * 0.86);
    });
    else if (kind === 'blind') t = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = c0; g.fillRect(0, 0, w, h);
      g.fillStyle = c1; for (let i = 0; i < 14; i++) { g.globalAlpha = 0.25; star(g, (i * 71) % w, (i * 113) % h, 14); } g.globalAlpha = 1;
      g.fillStyle = c1; g.font = F(150); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', w / 2, h * 0.52);
      g.font = F(22); g.fillText('MYSTERY', w / 2, h * 0.9);
    });
    else if (kind === 'candy') t = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = c0; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 40; i++) { g.fillStyle = [c1, '#fff', '#ff922b', '#74c0fc'][i % 4]; g.beginPath(); g.arc((i * 53) % w, (i * 97) % h, 9, 0, 7); g.fill(); }
      g.fillStyle = '#fff'; g.fillRect(0, h * 0.38, w, h * 0.24); g.fillStyle = c0; g.font = F(42); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('YUMMIX', w / 2, h / 2);
    });
    else if (kind === 'stripes') t = canvasTex(512, 256, (g, w, h) => { // beach-ball style panels
      for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? c1 : c0; g.fillRect(i * w / 6, 0, w / 6 + 1, h); }
      g.fillStyle = '#fff'; g.beginPath(); g.ellipse(w / 2, 0, w, h * 0.08, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(w / 2, h, w, h * 0.08, 0, 0, 7); g.fill();
    });
    else if (kind === 'swirl') t = canvasTex(256, 128, (g, w, h) => {
      g.fillStyle = c0; g.fillRect(0, 0, w, h);
      g.strokeStyle = c1; g.lineWidth = 14; for (let i = -2; i < 6; i++) { g.beginPath(); for (let x = 0; x <= w; x += 8) g.lineTo(x, i * 28 + Math.sin(x / 22 + i) * 18); g.stroke(); }
      g.fillStyle = 'rgba(255,255,255,.7)'; for (let i = 0; i < 30; i++) g.fillRect((i * 37) % w, (i * 59) % h, 3, 3);
    });
    else if (kind === 'charm') t = canvasTex(256, 320, (g, w, h) => { // clear acrylic with a printed mascot
      g.fillStyle = 'rgba(230,245,255,0.28)'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#fff'; g.beginPath(); g.arc(w / 2, h * 0.52, w * 0.36, 0, 7); g.fill();
      face(g, w / 2, h * 0.56, w * 0.27, c0);
      g.fillStyle = c0; star(g, w * 0.82, h * 0.2, 22);
    });
    else if (kind === 'bottle') t = canvasTex(512, 256, (g, w, h) => {
      g.fillStyle = 'rgba(220,240,255,0.25)'; g.fillRect(0, 0, w, h);
      g.fillStyle = c1; g.fillRect(0, h * 0.36, w, h * 0.3);
      g.fillStyle = '#fff'; g.font = F(44); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('AQUA·GO', w * 0.25, h * 0.51); g.fillText('AQUA·GO', w * 0.75, h * 0.51);
    });
    return (this.tex[key] = t);
  }

  _plushMat(kind, color, accent, print) {
    const key = kind + color + accent + (print || '');
    if (this.mats[key]) return this.mats[key];
    let m;
    const P = (k) => this._print(k, color, accent);
    if (kind === 'body' || kind === 'accent') {
      const c = new THREE.Color(kind === 'body' ? color : accent);
      m = new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.92, sheen: 1, sheenColor: c.clone().lerp(new THREE.Color(0xffffff), 0.55), sheenRoughness: 0.42, bumpMap: this.fabric, bumpScale: 1.4 });
    } else if (kind === 'eye') m = new THREE.MeshPhysicalMaterial({ color: 0x0c0a10, roughness: 0.08, clearcoat: 1 });
    else if (kind === 'nose') m = new THREE.MeshPhysicalMaterial({ color: 0x3b2320, roughness: 0.5, sheen: 0.5 });
    else if (kind === 'plastic') m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.12, clearcoat: 1 });
    else if (kind === 'plastic2') m = new THREE.MeshPhysicalMaterial({ color: accent, roughness: 0.2, clearcoat: 0.8 });
    else if (kind === 'vinyl' || kind === 'vinylAccent') m = new THREE.MeshPhysicalMaterial({ color: kind === 'vinyl' ? color : accent, roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.3 });
    else if (kind === 'rubber') m = new THREE.MeshPhysicalMaterial({ map: P('swirl'), roughness: 0.35, clearcoat: 0.4 });
    else if (kind === 'metal') m = new THREE.MeshStandardMaterial({ color: 0xd9dde6, metalness: 1, roughness: 0.2 });
    else if (kind === 'ballprint') m = new THREE.MeshPhysicalMaterial({ map: P('stripes'), roughness: 0.28, clearcoat: 0.7 });
    else if (kind === 'foil') m = new THREE.MeshPhysicalMaterial({ map: P(print || 'pack'), metalness: 0.55, roughness: 0.22, iridescence: 0.9, iridescenceIOR: 1.6, clearcoat: 0.6 });
    else if (kind === 'acrylic') m = new THREE.MeshPhysicalMaterial({ map: P('charm'), transparent: true, roughness: 0.05, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false });
    else if (kind === 'clear') m = new THREE.MeshPhysicalMaterial({ map: P('bottle'), color: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.5), transparent: true, roughness: 0.06, clearcoat: 1, depthWrite: false });
    else if (kind === 'print') m = new THREE.MeshPhysicalMaterial({ map: P(print || 'blind'), roughness: 0.5, clearcoat: 0.3 });
    else /* card */ m = new THREE.MeshPhysicalMaterial({ map: P(print || 'figure'), roughness: 0.45, clearcoat: 0.5 });
    return (this.mats[key] = m);
  }

  addPlush(p) {
    const grp = this._plushGroup(p.type, p.s, p.palette);
    this.scene.add(grp);
    this.plushMeshes.set(p.id, { grp, p });
  }

  _plushGroup(type, s, palette, shadows = true) {
    const spec = PRIZES[type], [c0, c1] = palette;
    const grp = new THREE.Group();
    for (const part of spec.parts) {
      let mesh, mat = this._plushMat(part.m, c0, c1, spec.print);
      if (part.k === 'ell' || part.k === 'sph') {
        const r = part.k === 'sph' ? [part.r, part.r, part.r] : part.r;
        if (spec.capsule) { // two-tone gacha ball
          const top = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), this._plushMat('plastic', c0, c1));
          const bot = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), this._plushMat('plastic', '#f4f6fb', c1));
          const seam = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.025, 8, 60), this._plushMat('plastic', '#cfd3dd', c1)); seam.rotation.x = Math.PI / 2;
          mesh = new THREE.Group(); mesh.add(top, bot, seam);
          for (const ch of mesh.children) ch.castShadow = true;
        } else mesh = new THREE.Mesh(new THREE.SphereGeometry(1, part.m === 'eye' ? 12 : 28, part.m === 'eye' ? 8 : 20), mat);
        mesh.scale.set(r[0] * s, r[1] * s, r[2] * s);
        mesh.position.set(part.c[0] * s, part.c[1] * s, part.c[2] * s);
      } else if (part.k === 'cap') {
        const a = new THREE.Vector3(...part.a).multiplyScalar(s), b = new THREE.Vector3(...part.b).multiplyScalar(s);
        const L = a.distanceTo(b);
        mesh = new THREE.Mesh(new THREE.CapsuleGeometry(part.r * s, L, 8, 18), mat);
        mesh.position.copy(a).add(b).multiplyScalar(0.5);
        mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
      } else if (part.k === 'box') {
        const rr = Math.min(0.004, 0.45 * Math.min(...part.h) * s);
        // flat prizes (packs, charms) show their art on the big face: put it on top
        const flat = part.h[1] < 0.3 * Math.min(part.h[0], part.h[2]);
        mesh = new THREE.Mesh(flat ? new THREE.BoxGeometry(part.h[0] * 2 * s, part.h[2] * 2 * s, part.h[1] * 2 * s) : new RoundedBoxGeometry(part.h[0] * 2 * s, part.h[1] * 2 * s, part.h[2] * 2 * s, 3, rr), mat);
        if (flat) mesh.rotation.x = -Math.PI / 2; // box's z-face becomes the top
        mesh.position.set(part.c[0] * s, part.c[1] * s, part.c[2] * s);
      } else if (part.k === 'cyl') {
        mesh = new THREE.Mesh(new THREE.CylinderGeometry(part.r * s, part.r * s, part.hh * 2 * s, 32, 1), mat);
        mesh.position.set(part.c[0] * s, part.c[1] * s, part.c[2] * s);
      } else if (part.k === 'ring') { // split ring
        mesh = new THREE.Mesh(new THREE.TorusGeometry(part.R * s, part.r * s, 8, 28), mat);
        if (part.n === 'y') mesh.rotation.x = Math.PI / 2; else if (part.n === 'x') mesh.rotation.y = Math.PI / 2;
        mesh.position.set(part.c[0] * s, part.c[1] * s, part.c[2] * s);
      } else if (part.k === 'chain') { // ball chain
        mesh = new THREE.Group(); const a = new THREE.Vector3(...part.a), b = new THREE.Vector3(...part.b), geo = new THREE.SphereGeometry(0.0016 * s, 6, 4);
        for (let i = 0; i <= part.n; i++) { const bead = new THREE.Mesh(geo, mat); bead.position.copy(a.clone().lerp(b, i / part.n)).multiplyScalar(s); mesh.add(bead); }
      } else if (part.k === 'spikes') { // puffer-ball filaments, soft rubbery tips
        const n = part.n, geo = new THREE.CapsuleGeometry(0.0042 * s, part.len * s, 3, 6), inst = new THREE.InstancedMesh(geo, mat, n);
        const M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Vector3(...part.c).multiplyScalar(s);
        for (let i = 0; i < n; i++) { // Fibonacci sphere
          const y = 1 - 2 * (i + 0.5) / n, r = Math.sqrt(1 - y * y), th = i * 2.39996;
          const d = new THREE.Vector3(Math.cos(th) * r, y, Math.sin(th) * r);
          q.setFromUnitVectors(up, d);
          M.compose(c.clone().addScaledVector(d, (part.r + part.len / 2) * s), q, new THREE.Vector3(1, 1, 1)); inst.setMatrixAt(i, M);
        }
        mesh = inst; mesh.castShadow = true;
      }
      if (mesh.isMesh) { mesh.castShadow = part.m !== 'eye'; mesh.receiveShadow = true; }
      grp.add(mesh);
    }
    if (spec.cat === 'Plush') { // little white sewn-in tag
      const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.012 * s, 0.022 * s), new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide, roughness: 0.8 }));
      tag.position.set(0.03 * s, 0.02 * s, -0.04 * s); tag.rotation.set(0.3, 0.6, 0); grp.add(tag);
    }
    if (!shadows) grp.traverse(o => { o.castShadow = false; });
    return grp;
  }

  // Neighbouring cabinets, flush against this one: they block walking around, and you see
  // their glass, neon and stock through your side panels — like a real row of machines.
  setNeighbors(mode) {
    for (const g of this.neighbors || []) this.scene.remove(g);
    this.neighbors = [];
    this.nbMode = mode;
    const sides = mode === 'both' ? [-1, 1] : mode === 'left' ? [-1] : mode === 'right' ? [1] : [];
    const N = NB(); // next to a giant, the neighbours are ordinary cranes: the contrast is the point
    for (const sx of sides) {
      const hue = sx < 0 ? 0x5ad1ff : 0xffd23f, x = sx * (CAB.W / 2 + 0.06 + N.W / 2 + 0.06);
      const g = N.small ? this._dummyCab({ x, y: 0, z: CAB.D / 2 - N.D / 2, hue, dims: N, seed: sx > 0 ? 7 : 3 })
        : this._dummyCab({ x, y: 0, hue, types: this.stock?.types, size: this.stock?.size, seed: sx > 0 ? 7 : 3 });
      if (CAB.format === 'mini') g.add(this._dummyCab({ x: 0, y: LOWER_Y(), hue, types: this.stock?.types, size: this.stock?.size, lower: true, seed: sx > 0 ? 5 : 9 }));
      this.scene.add(g); this.neighbors.push(g);
    }
    this._placeVending();
    this._sizeRefs();
  }

  // a static look-alike cabinet of the current format, stocked with the same kind of prizes
  _dummyCab({ x, y, z = 0, hue, types, size, lower = false, seed = 3, dims = null }) {
    const { W, D, TOP } = dims || CAB, g = new THREE.Group(); g.position.set(x, y, z);
    const H = TOP; // a lower-row mini is the same squat window as the one above it
    const shell = new THREE.MeshPhysicalMaterial({ color: 0xf3eef7, roughness: 0.35, clearcoat: 0.6 });
    // base down to the floor (an upper mini sits on the row below instead)
    const bh = lower ? y - CAB.floor : CAB.format === 'mini' ? 0.1 : -0.05 - CAB.floor;
    const base = new THREE.Mesh(new RoundedBoxGeometry(W + 0.12, bh, D + 0.12, 4, 0.025), shell); base.position.y = lower ? -bh / 2 : -0.05 - bh / 2; g.add(base);
    const pnl = new THREE.Mesh(new RoundedBoxGeometry(Math.min(0.46, W), 0.045, 0.14, 3, 0.012), new THREE.MeshPhysicalMaterial({ color: 0x23182e, roughness: 0.3, clearcoat: 1 }));
    pnl.position.set(0, -0.06, D / 2 + 0.1); pnl.rotation.x = 0.18; g.add(pnl);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.018, 16, 10), new THREE.MeshPhysicalMaterial({ color: 0xff3ea5, clearcoat: 1 })); knob.position.set(-0.08, -0.02, D / 2 + 0.1); g.add(knob);
    const canopy = new THREE.Mesh(new RoundedBoxGeometry(W + 0.12, lower ? 0.08 : 0.2, D + 0.12, 4, 0.02), new THREE.MeshPhysicalMaterial({ color: hue === TEAL ? 0x8ff5e8 : hue === 0x5ad1ff ? 0x7ec8ff : 0xffd86b, roughness: 0.3, clearcoat: 0.8 }));
    canopy.position.y = H + (lower ? 0.04 : 0.2); g.add(canopy);
    const fur = new THREE.Mesh(new THREE.BoxGeometry(W, 0.04, D), new THREE.MeshPhysicalMaterial({ color: 0xf1eef8, roughness: 1, sheen: 1, sheenColor: 0xffffff, bumpMap: this.fabric, bumpScale: 2 }));
    fur.position.y = -0.02; g.add(fur);
    const back = new THREE.Mesh(new THREE.PlaneGeometry(W, H + 0.1), new THREE.MeshStandardMaterial({ color: 0xf4f1fa, roughness: 0.4 }));
    back.position.set(0, (H + 0.1) / 2 - 0.02, -D / 2); g.add(back);
    const glassM = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.03, transparent: true, opacity: 0.09, envMapIntensity: 0.3, side: THREE.DoubleSide, depthWrite: false });
    const front = new THREE.Mesh(new THREE.PlaneGeometry(W, H + 0.1), glassM); front.position.set(0, (H + 0.1) / 2 - 0.02, D / 2); g.add(front);
    for (const ex of [-1, 1]) { const side = new THREE.Mesh(new THREE.PlaneGeometry(D, H + 0.1), glassM); side.rotation.y = Math.PI / 2; side.position.set(ex * W / 2, (H + 0.1) / 2 - 0.02, 0); g.add(side); }
    for (const [tx, tz] of [[-W / 2 - 0.045, D / 2 + 0.045], [W / 2 + 0.045, D / 2 + 0.045]]) {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, H + 0.08, 10), this._neon(hue, 3)); tube.position.set(tx, H / 2 + 0.02, tz); g.add(tube);
      const halo = this._halo(new THREE.CylinderGeometry(0.03, 0.03, H + 0.1, 12, 1, true), hue, 0.1); halo.position.copy(tube.position); g.add(halo);
    }
    const led = new THREE.Mesh(new THREE.BoxGeometry(W - 0.06, 0.01, 0.04), this._neon(0xffffff, 1.2)); led.position.set(0, H + 0.01, 0.05); g.add(led);
    const pl = new THREE.PointLight(0xfff4ee, 0.6, 1.4 * VK, 2); pl.position.set(0, H, 0); g.add(pl);
    // its own stock (static) and a parked claw
    const R = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const list = (types && types.length) ? types : ['bear', 'bunny', 'duck', 'blob', 'longcat', 'star'];
    const s = SIZES[size] || 1;
    const lim = { x0: -W / 2 + 0.01, x1: W / 2 - 0.01, z0: -D / 2 + 0.01, z1: D / 2 - 0.01 };
    if (CAB.bridge && !lower) { // its own bridge with a box on it
      const b = CAB.bridge, bar = this.chrome;
      for (const sz of [-1, 1]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(b.barR, b.barR, 2 * b.hx, 16), bar); m.rotation.z = Math.PI / 2; m.position.set(0, -b.barR, b.zc + sz * b.gap / 2); g.add(m); }
      const t = list[0], spec = PRIZES[t], m = this._plushGroup(t, s, spec.palettes[Math.floor(R() * spec.palettes.length)], false);
      m.position.set((R() - 0.5) * 0.06, 0, b.zc); m.rotation.y = (R() - 0.5) * 0.5; g.add(m);
    } else {
      const n = Math.round(Math.min(30, Math.max(6, (W * D) / (0.02 * s * s * (lower ? 1.4 : 1)))));
      for (let i = 0; i < n; i++) {
        const t = list[i % list.length], spec = PRIZES[t];
        const m = this._plushGroup(t, s, spec.palettes[Math.floor(R() * spec.palettes.length)], false);
        m.position.set((R() - 0.5) * (W - 0.16 * s), Math.floor(i / 8) * 0.05 * s, (R() - 0.5) * (D - 0.16 * s));
        m.rotation.set(R() < 0.4 ? Math.PI / 2 : 0, R() * 6.28, 0); g.add(m);
        // keep the display pile inside its own glass
        m.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(m), gx = g.position.x, gy = g.position.y;
        const lo = { x: gx + lim.x0, z: lim.z0 }, hi = { x: gx + lim.x1, z: lim.z1 };
        if (bb.min.x < lo.x) m.position.x += lo.x - bb.min.x; if (bb.max.x > hi.x) m.position.x -= bb.max.x - hi.x;
        if (bb.min.z < lo.z) m.position.z += lo.z - bb.min.z; if (bb.max.z > hi.z) m.position.z -= bb.max.z - hi.z;
        if (bb.min.y < gy) m.position.y += gy - bb.min.y;
      }
    }
    const cs = dims ? 1 : this.cs || 1, hx = -W / 2 + 0.12 * Math.max(1, cs * 0.6), hz = D / 2 - 0.12 * Math.max(1, cs * 0.6);
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.038, 0.06, 24), this.chrome); head.scale.setScalar(lower ? 0.55 : cs); head.position.set(hx, H - 0.06 * (lower ? 0.55 : cs), hz); g.add(head);
    for (let i = 0; i < 3; i++) { const k = lower ? 0.55 : cs, a = Math.PI / 2 + i * 2.094; const pr = new THREE.Mesh(new THREE.CylinderGeometry(0.005 * k, 0.005 * k, 0.2 * k, 6), this.chrome); pr.position.set(hx + Math.cos(a) * 0.05 * k, H - 0.17 * k, hz + Math.sin(a) * 0.05 * k); pr.rotation.set(Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4); g.add(pr); }
    return g;
  }

  clearPlush() { for (const { grp } of this.plushMeshes.values()) this.scene.remove(grp); this.plushMeshes.clear(); }
  removePlush(id) { const e = this.plushMeshes.get(id); if (e) { e.fall = 0; } }

  sync(sim, input) {
    for (const [id, e] of this.plushMeshes) {
      const p = e.p;
      if (!p.alive) { // fall down the chute and vanish
        e.fall = (e.fall || 0) + 1;
        e.grp.position.y -= 0.01; if (e.fall > 50) { this.scene.remove(e.grp); this.plushMeshes.delete(id); }
        continue;
      }
      const t = p.body.translation(), q = p.body.rotation();
      e.grp.position.set(t.x, t.y, t.z); e.grp.quaternion.set(q.x, q.y, q.z, q.w);
    }
    const h = sim.head.translation();
    this.headM.position.set(h.x, h.y, h.z);
    const cs = this.cs || 1;
    this.trolley.position.set(sim.gpos.x, CAB.TOP + 0.04 * cs, sim.gpos.z);
    this.bridge.position.z = sim.gpos.z;
    const L = Math.max(0.01, CAB.TOP + 0.04 * cs - (h.y + 0.037 * cs));
    this.cord.position.set(sim.gpos.x, CAB.TOP + 0.04 * cs - 0.02, sim.gpos.z);
    this.cord.scale.y = L;
    this.headM.visible = !this.human;
    if (this.human && this.spaceman) this._syncSpaceman(sim);
    sim.prongs.forEach((p, i) => {
      const m = this.prongM[i]; if (!m) return;
      m.visible = !this.human; // the person's arms replace the prongs (nothing drawn until the suit has loaded)
      const t = p.body.translation(), q = p.body.rotation();
      m.position.set(t.x, t.y, t.z); m.quaternion.set(q.x, q.y, q.z, q.w);
    });
    this.stick.rotation.set(input.z * 0.35, 0, -input.x * 0.35);
    this.btnMat.emissiveIntensity = input.drop || sim.phase === 'drop' ? 2.4 : 0.6 + 0.3 * Math.sin(performance.now() / 300);
    this.chuteGlow.material.emissiveIntensity *= 0.95; // shared by every hole's glow
  }

  flash() { this.chuteGlow.material.emissiveIntensity = 4; }

  // a person on the line: body and legs ride the harness; each arm follows one of the claw's two "prongs"
  _buildSpaceman(sc) {
    sc.updateMatrixWorld(true);
    const mat = suitMaterial(), mesh = {}, joint = {};
    sc.traverse(o => { if (o.isMesh && o.name in RIG) { mesh[o.name] = o; joint[o.name] = o.getWorldPosition(new THREE.Vector3()); } });
    if (Object.keys(mesh).length < 15) return;
    const B = {}, root = new THREE.Group(), all = [root], arms = {};
    for (const n in RIG) {
      if (ARM.some(a => n.startsWith(a))) continue; // arms live in the world, steered by the physics
      B[n] = new THREE.Group(); B[n].position.copy(joint[n]); if (RIG[n]) B[n].position.sub(joint[RIG[n]]);
      const mm = new THREE.Mesh(mesh[n].geometry, mat); mm.castShadow = true; B[n].add(mm);
    }
    for (const n in B) (RIG[n] ? B[RIG[n]] : root).add(B[n]);
    for (const side of ['L', 'R']) {
      arms[side] = ARM.map(a => { const g = new THREE.Group(), mm = new THREE.Mesh(mesh[`${a}_${side}`].geometry, mat); mm.castShadow = true; g.add(mm); this.scene.add(g); all.push(g); return g; });
      arms[side].rest = [joint[`armL_${side}`].clone().sub(joint[`armU_${side}`]).normalize(), joint[`hand_${side}`].clone().sub(joint[`armL_${side}`]).normalize()];
    }
    this.scene.add(root);
    this.spaceman = { root, B, arms, all, shoulderY: joint.armU_L.y };
  }

  _syncSpaceman(sim) {
    const S = this.spaceman, hq = sim.head.rotation(), Q = new THREE.Quaternion(hq.x, hq.y, hq.z, hq.w);
    const lie = Q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2)); // face-down, head toward the glass
    const sides = { L: sim.prongs[0], R: sim.prongs[1] }, W = (p, k) => { const v = sim.tipWorld(p, k); return new THREE.Vector3(v.x, v.y, v.z); };
    const mid = W(sides.L, 0).add(W(sides.R, 0)).multiplyScalar(0.5);
    S.root.quaternion.copy(lie);
    S.root.position.copy(mid).sub(new THREE.Vector3(0, S.shoulderY, 0).applyQuaternion(lie));
    for (const side of ['L', 'R']) { // shoulder -> elbow -> hand, straight from the arm's physics
      const p = sides[side], a = S.arms[side], P = [W(p, 0), W(p, 1), W(p, 2)];
      for (let k = 0; k < 2; k++) {
        const dir = P[k + 1].clone().sub(P[k]).normalize(), q = new THREE.Quaternion().setFromUnitVectors(a.rest[k], dir);
        a[k].position.copy(P[k]); a[k].quaternion.copy(q);
      }
      a[2].position.copy(P[2]); a[2].quaternion.copy(a[1].quaternion);
    }
    const t = performance.now() / 1000, kick = sim.phase === 'idle' ? 0.12 : 0.35; // dangling legs, knees bent up behind
    S.B.thigh_L.rotation.x = 0.25 + kick * 0.4 * Math.sin(t * 3.1); S.B.thigh_R.rotation.x = 0.25 + kick * 0.4 * Math.sin(t * 3.1 + 2);
    S.B.shin_L.rotation.x = Math.PI / 2 + kick * Math.sin(t * 3.1 + 0.6); S.B.shin_R.rotation.x = Math.PI / 2 + kick * Math.sin(t * 3.1 + 2.6);
    S.B.head.rotation.x = -0.5; // looking down the pile
  }

  setStereo(mode) {
    this.stereoMode = mode;
    const [w, h] = this.size; this.camera.aspect = (mode === 'sbs' || mode === 'cross') ? (w / 2) / h : w / h;
    this.camera.fov = this.camera.aspect < 0.8 ? 62 : 44; this.camera.updateProjectionMatrix();
  }

  // ---- anaglyph (coloured-glasses) stereo ----
  // Each eye is rendered to its own HDR target, tone-mapped and sRGB-encoded in the composite
  // shader, then mixed by a 3x3 colour matrix per eye. Matrix choice = glasses type:
  //   dubois  red-cyan, least ghosting with colour (Dubois 2009 least-squares matrices)
  //   half    red-cyan half-colour: left eye sees grey, so red/cyan prizes don't vanish from one eye
  //   grey    red-cyan monochrome: no colour, cleanest depth, no retinal rivalry
  //   redblue red-blue glasses (old paper 3D), monochrome
  //   gm      green-magenta (TrioScopics-style), monochrome
  // The zero-parallax ("screen") plane can sit at the claw, the prize pile or the front glass.
  setAnaglyph(opts) { Object.assign(this.ana, opts); if (this.anaMat) this._anaMatrices(); }

  _anaMatrices() {
    const Y = [0.299, 0.587, 0.114], Z = [0, 0, 0], rows = (a, b, c) => new THREE.Matrix3().set(...a, ...b, ...c);
    const g = this.ana.glasses, u = this.anaMat.uniforms;
    if (g === 'dubois') {
      u.mL.value.fromArray([0.456100, -0.0400822, -0.0152161, 0.500484, -0.0378246, -0.0205971, 0.176381, -0.0157589, -0.00546856]);
      u.mR.value.fromArray([-0.0434706, 0.378476, -0.0721527, -0.0879388, 0.73364, -0.112961, -0.00155529, -0.0184503, 1.2264]);
    } else if (g === 'half') { u.mL.value = rows(Y, Z, Z); u.mR.value = rows(Z, [0, 1, 0], [0, 0, 1]); }
    else if (g === 'grey') { u.mL.value = rows(Y, Z, Z); u.mR.value = rows(Z, Y, Y); }
    else if (g === 'redblue') { u.mL.value = rows(Y, Z, Z); u.mR.value = rows(Z, Z, Y); }
    else if (g === 'gm') { u.mL.value = rows(Z, Y, Z); u.mR.value = rows(Y, Z, Y); }
  }

  _anaInit() {
    const mk = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    this.anaRT = [mk(), mk()];
    this.anaMat = new THREE.ShaderMaterial({
      uniforms: { tL: { value: this.anaRT[0].texture }, tR: { value: this.anaRT[1].texture }, mL: { value: new THREE.Matrix3() }, mR: { value: new THREE.Matrix3() }, exposure: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `
        uniform sampler2D tL, tR; uniform mat3 mL, mR; uniform float exposure; varying vec2 vUv;
        vec3 aces(vec3 c) { // same ACES fit three.js uses on screen
          const mat3 IN = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
          const mat3 OUT = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
          c *= exposure / 0.6; c = IN * c;
          vec3 a = c * (c + 0.0245786) - 0.000090537, b = c * (0.983729 * c + 0.4329510) + 0.238081;
          return clamp(OUT * (a / b), 0., 1.);
        }
        vec3 srgb(vec3 c) { return mix(c * 12.92, pow(c, vec3(1. / 2.4)) * 1.055 - 0.055, step(vec3(0.0031308), c)); }
        void main() {
          vec3 l = srgb(aces(texture2D(tL, vUv).rgb)), r = srgb(aces(texture2D(tR, vUv).rgb));
          gl_FragColor = vec4(clamp(mL * l + mR * r, 0., 1.), 1.);
        }`,
      depthTest: false, depthWrite: false, toneMapped: false,
    });
    this.anaScene = new THREE.Scene(); const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.anaMat); quad.frustumCulled = false; this.anaScene.add(quad);
    this.anaCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this._anaMatrices();
  }

  _renderAnaglyph(dt = 0.016) {
    const r = this.renderer, a = this.ana;
    if (!this.anaRT) this._anaInit();
    const sz = r.getDrawingBufferSize(new THREE.Vector2());
    for (const t of this.anaRT) if (t.width !== sz.x || t.height !== sz.y) t.setSize(sz.x, sz.y);
    this.camera.updateMatrixWorld();
    // where the screen sits in depth: things nearer pop out, things farther sink in
    const p = new THREE.Vector3();
    if (a.plane === 'claw') this.headM.getWorldPosition(p);
    else if (a.plane === 'prizes') p.set(0, 0.06 * VK, 0);
    else p.set(this.camera.position.x * 0.2, TARGET.y, CAB.D / 2);
    const f = Math.max(0.2, this.camera.position.distanceTo(p));
    this._anaFocus = this._anaFocus ? this._anaFocus + (f - this._anaFocus) * Math.min(1, dt * 6) : f;
    this.camera.focus = this._anaFocus;
    this.stereoCam.eyeSep = 0.064 * a.depth;
    this.stereoCam.update(this.camera);
    const [L, R] = a.swap ? [this.stereoCam.cameraR, this.stereoCam.cameraL] : [this.stereoCam.cameraL, this.stereoCam.cameraR];
    r.setRenderTarget(this.anaRT[0]); r.clear(); r.render(this.scene, L);
    r.setRenderTarget(this.anaRT[1]); r.clear(); r.render(this.scene, R);
    r.setRenderTarget(null);
    this.anaMat.uniforms.exposure.value = r.toneMappingExposure;
    r.render(this.anaScene, this.anaCam);
  }

  // phone gyro: look around from where you stand, like a head-mounted viewer
  setGyro(on) {
    if (this.gyro) { removeEventListener('deviceorientation', this.gyro.fn); this.gyro = null; this.controls.enabled = true; return false; }
    if (!on) return false;
    const E = new THREE.Euler(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5)), Z = new THREE.Vector3(0, 0, 1);
    const g = { base: null, q: new THREE.Quaternion() };
    g.fn = (e) => {
      if (e.alpha == null) return;
      const d = THREE.MathUtils.DEG2RAD, orient = (screen.orientation?.angle ?? window.orientation ?? 0) * d;
      E.set(e.beta * d, e.alpha * d, -e.gamma * d, 'YXZ');
      g.q.setFromEuler(E).multiply(q1).multiply(q0.setFromAxisAngle(Z, -orient));
      if (!g.base) { // keep the current view direction as "straight ahead"
        const yawNow = new THREE.Euler().setFromQuaternion(this.camera.quaternion, 'YXZ').y;
        const yawDev = new THREE.Euler().setFromQuaternion(g.q, 'YXZ').y;
        g.base = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yawNow - yawDev);
      }
      this.camera.quaternion.copy(g.base).multiply(g.q);
    };
    addEventListener('deviceorientation', g.fn);
    this.gyro = g; this.controls.enabled = false;
    return true;
  }

  // little LCD on the control panel (credits / time), like the real cabinet's
  _lcd() {
    if (!this.lcd) { const c = document.createElement('canvas'); c.width = 256; c.height = 96; const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; this.lcd = { c, tex, last: '' }; }
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.075, 0.028), new THREE.MeshBasicMaterial({ map: this.lcd.tex, toneMapped: false }));
    m.position.set(0, -0.0745, CAB.D / 2 + 0.1155); m.rotation.x = -Math.PI / 2 + 0.18; this.cab.add(m);
    if (this.board) return;
    // floating status board, shown in VR (no DOM there)
    const bc = document.createElement('canvas'); bc.width = 1024; bc.height = 256;
    const bt = new THREE.CanvasTexture(bc); bt.colorSpace = THREE.SRGBColorSpace;
    this.board = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.18), new THREE.MeshBasicMaterial({ map: bt, transparent: true, toneMapped: false }));
    this.board.position.set(0, CAB.TOP + 0.44, CAB.D / 2 + 0.08); this.board.visible = false; this.scene.add(this.board);
    this.boardC = { c: bc, tex: bt, last: '' };
  }

  setLCD(a, b) {
    if (!this.lcd) this._lcd();
    const key = a + '|' + b; if (key === this.lcd.last) return; this.lcd.last = key;
    const g = this.lcd.c.getContext('2d');
    g.fillStyle = '#0a2a6a'; g.fillRect(0, 0, 256, 96);
    g.fillStyle = '#7fd2ff'; g.font = '700 44px ui-monospace, Menlo, monospace'; g.textBaseline = 'middle';
    g.textAlign = 'left'; g.fillText(a, 14, 50); g.textAlign = 'right'; g.fillText(b, 242, 50);
    this.lcd.tex.needsUpdate = true;
  }

  setBoard(line1, line2, hot) {
    if (!this.lcd) this._lcd();
    const key = line1 + '|' + line2 + '|' + hot; if (key === this.boardC.last) return; this.boardC.last = key;
    const g = this.boardC.c.getContext('2d');
    g.clearRect(0, 0, 1024, 256);
    g.fillStyle = 'rgba(13,7,22,.82)'; g.beginPath(); g.roundRect(8, 8, 1008, 240, 36); g.fill();
    g.strokeStyle = hot ? '#ffd23f' : '#ff3ea5'; g.lineWidth = 6; g.stroke();
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = hot ? '#ffe680' : '#ffd1ec'; g.font = '400 78px Bungee, Impact, sans-serif'; g.fillText(line1, 512, 92);
    g.fillStyle = '#b7a6cf'; g.font = '700 46px "Atkinson Hyperlegible", sans-serif'; g.fillText(line2, 512, 186);
    this.boardC.tex.needsUpdate = true;
  }

  frame() {
    const now = performance.now(), dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
    for (const f of this.decorAnim || []) f(now / 1000);
    if (this.flyTo && this.gyro) this.gyro.base = null;
    if (this.flyTo) {
      const f = this.flyTo; f.t = Math.min(1, f.t + dt * 2.2);
      const e = f.t < 0.5 ? 4 * f.t ** 3 : 1 - (-2 * f.t + 2) ** 3 / 2;
      this.camera.position.lerpVectors(f.from, f.to, e);
      if (f.t >= 1) this.flyTo = null;
    }
    if (!this.gyro && !this.renderer.xr.isPresenting) this.controls.update();
    else if (this.flyTo) this.camera.lookAt(TARGET);
    const above = !this.renderer.xr.isPresenting && this.camera.position.y > CAB.TOP + 0.12; // lift the lid for overhead looks
    for (const m of this.lid) m.visible = !above;
    const r = this.renderer, m = this.stereoMode;
    if (r.xr.isPresenting || m === 'off') r.render(this.scene, this.camera);
    else if (m === 'anaglyph') this._renderAnaglyph(dt);
    else { // side-by-side; cross-eyed swaps the eyes
      this.camera.updateMatrixWorld(); this.stereoCam.eyeSep = 0.064;
      this.camera.focus = this.camera.position.distanceTo(TARGET);
      this.stereoCam.update(this.camera);
      const [w, h] = this.size, L = m === 'cross' ? this.stereoCam.cameraR : this.stereoCam.cameraL, Rc = m === 'cross' ? this.stereoCam.cameraL : this.stereoCam.cameraR;
      r.setScissorTest(true);
      r.setScissor(0, 0, w / 2, h); r.setViewport(0, 0, w / 2, h); r.render(this.scene, L);
      r.setScissor(w / 2, 0, w / 2, h); r.setViewport(w / 2, 0, w / 2, h); r.render(this.scene, Rc);
      r.setScissorTest(false); r.setViewport(0, 0, w, h);
    }
    return dt;
  }
}

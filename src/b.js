// SPDX-License-Identifier: GPL-3.0-or-later
// Hearthlight, copyright (C) 2026 The Benn (BMKoscak) and Blind Dragon Studios
import * as THREE from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {mergeGeometries, mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import * as CANNON from 'cannon-es';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

/* ───────── Tuning ───────── */
const T = {
  walk: 4.3, run: 7.4, accel: 9, turn: 1.75, jump: 5.2, grav: 14,
  sledMax: 21, sledGrip: 2.6, sledDrag: .16, sledPull: 9.5,
  camDist: 6.4, camUp: 2.5, chill: .3, fireWarm: 9, sitWarm: 15,
  fireCost: 3, fireLife: 260, teaTime: 150,  edge: 252, ride: 7.5, gallop: 14, throwV: 21, trainV: 9.5
};
const $ = id => document.getElementById(id);
const {sin, cos, abs, min, max, hypot, PI, floor, exp, atan2, random} = Math;
const clamp = (v, a = 0, b = 1) => min(b, max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
const damp = (a, b, k, dt) => lerp(a, b, 1 - exp(-k * dt));
const angDiff = (a, b) => { let d = (b - a) % (2 * PI); if (d > PI) d -= 2 * PI; if (d < -PI) d += 2 * PI; return d; };
let seed = 2412;
const R = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const RR = (a, b) => a + R() * (b - a);
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

/* ───────── Height field ───────── */
const perm = new Uint8Array(512); { const p = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = floor(R() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) perm[i] = p[i & 255]; }
const vn = (x, y) => { const xi = floor(x), yi = floor(y); let fx = x - xi, fy = y - yi; fx = fx * fx * fx * (fx * (fx * 6 - 15) + 10); fy = fy * fy * fy * (fy * (fy * 6 - 15) + 10); const a = xi & 255, b = yi & 255, h = (i, j) => perm[perm[(a + i) & 255] + ((b + j) & 255)] / 255; return lerp(lerp(h(0, 0), h(1, 0), fx), lerp(h(0, 1), h(1, 1), fx), fy); };
const fbm = (x, y, o) => { let s = 0, a = .5, n = 0; for (let i = 0; i < o; i++) { s += vn(x, y) * a; n += a; a *= .5; x = x * 2.03 + 17; y = y * 2.03 + 9; } return s / n; };
const ridge = (x, y) => { let s = 0, a = .55, w = 1; for (let i = 0; i < 6; i++) { let n = 1 - abs(vn(x, y) * 2 - 1); n *= n * w; w = clamp(n * 1.8); s += n * a; a *= .48; x = x * 2.1 + 31; y = y * 2.1 + 7; } return s; };

const SITES = {
  tree: {x: 0, z: 0, r: 26, h: 1.2}, cabin: {x: 21, z: -7, r: 15, h: 1.2}, lake: {x: -72, z: 38, r: 42},
  summit: {x: 88, z: -78, r: 11}, stones: {x: -92, z: -48, r: 17}, glade: {x: 82, z: 56, r: 20},
  bell: {x: -14, z: -112, r: 15}, lane: {x: 30, z: 108, r: 14}, snowman: {x: -46, z: 114, r: 13},
  village: {x: 150, z: 152, r: 34}, spring: {x: -168, z: 72, r: 15}, grotto: {x: -164, z: -92, r: 17}, dragon: {x: -72, z: -206, r: 13}
};
const LAKE = SITES.lake, LAKER = 30;
const rawH = (x, z) => {
  const r = hypot(x, z);
  let h = (fbm(x * .013 + 5, z * .013 + 9, 4) - .5) * 24 + (vn(x * .11, z * .11) - .5) * .7;
  h += 27 * exp(-((x - 88) ** 2 + (z + 78) ** 2) / 1050);
  h += 46 * exp(-((x - 180) ** 2 + (z + 152) ** 2) / 2600);
  const e = min(max(0, r - 236), 62); h += e * e * .0135;
  const m = smooth(285, 760, r); if (m > 0) h += m * (30 + ridge(x * .0031 + 3, z * .0031) * 330);
  return h;
};
for (const k in SITES) SITES[k].h ??= rawH(SITES[k].x, SITES[k].z);
const siteList = Object.values(SITES);
const lakeEdge = (x, z) => LAKER + (vn(x * .06 + 40, z * .06) - .5) * 9;
const CB = {x: 21, z: -7, a: -.95, c: cos(-.95), s: sin(-.95)}; // the home cabin: position, turn, and local/world helpers
const cabL = (x, z) => { const dx = x - CB.x, dz = z - CB.z; return [dx * CB.c - dz * CB.s, dx * CB.s + dz * CB.c]; }, cabW = (lx, lz) => [CB.x + lx * CB.c + lz * CB.s, CB.z - lx * CB.s + lz * CB.c];
const inCab = (x, z) => { if (abs(x - CB.x) > 6 || abs(z - CB.z) > 6) return false; const [a, b] = cabL(x, z); return abs(a) < 3.35 && b > -2.6 && b < 2.62; };
const terr0 = (x, z) => {
  let h = rawH(x, z);
  for (const s of siteList) { const d2 = (x - s.x) ** 2 + (z - s.z) ** 2; if (d2 < s.r * s.r * 1.96) h = lerp(h, s.h + (h - s.h) * .06, 1 - smooth(s.r * .62, s.r * 1.4, Math.sqrt(d2))); }
  const ld = hypot(x - LAKE.x, z - LAKE.z); if (ld < 44) h = lerp(h, LAKE.h - 1.6, 1 - smooth(-4, 3.5, ld - lakeEdge(x, z)));
  const td = x * x + z * z; if (td < 121) h = lerp(SITES.tree.h, h, smooth(8.4, 11, Math.sqrt(td)));
  const cd = hypot(x - CB.x, z - CB.z); if (cd < 9) h = lerp(SITES.cabin.h - .1, h, smooth(6.2, 9, cd));
  const sd = hypot(x - SITES.spring.x, z - SITES.spring.z); if (sd < 9) h = lerp(h, SITES.spring.h - 1.1, 1 - smooth(3.4, 5.4, sd + (vn(x * .5, z * .5) - .5)));
  return h;
};
/* Railway loop and sled run: splines that also grade the ground beneath them */
class Track {
  constructor(pts, closed, step, reach) {
    const c = new THREE.CatmullRomCurve3(pts.map(p => V3(p[0], 0, p[1])), closed, 'centripetal'); this.closed = closed; this.len = c.getLength(); this.n = Math.round(this.len / step); this.step = this.len / this.n; c.arcLengthDivisions = 1200; c.updateArcLengths();
    this.p = c.getSpacedPoints(this.n); if (closed) this.p.pop(); this.m = this.p.length; this.h = new Float32Array(this.m); this.reach = reach; this.g = new Int16Array(240 * 240).fill(-1); const best = new Float32Array(240 * 240).fill(1e9), q = Math.ceil(reach / 2.5) + 1;
    this.p.forEach((p, i) => { const cx = floor(p.x / 2.5) + 120, cz = floor(p.z / 2.5) + 120; for (let a = -q; a <= q; a++) for (let b = -q; b <= q; b++) { const X = cx + a, Z = cz + b; if (X < 0 || Z < 0 || X > 239 || Z > 239) continue; const d = hypot((X - 119.5) * 2.5 - p.x, (Z - 119.5) * 2.5 - p.z), k = Z * 240 + X; if (d < best[k] && d < reach + 4) { best[k] = d; this.g[k] = i; } } }); this.o = {d: 1e9, s: 0, h: 0};
  }
  ix(i) { return this.closed ? (i % this.m + this.m) % this.m : clamp(i, 0, this.m - 1); }
  near(x, z) { const o = this.o, X = floor(x / 2.5) + 120, Z = floor(z / 2.5) + 120; o.d = 1e9; if (X < 0 || Z < 0 || X > 239 || Z > 239) return o; const c = this.g[Z * 240 + X]; if (c < 0) return o;
    for (let j = c - 3; j < c + 3; j++) { if (!this.closed && (j < 0 || j >= this.m - 1)) continue; const a = this.ix(j), b = this.ix(j + 1), A = this.p[a], B = this.p[b], dx = B.x - A.x, dz = B.z - A.z, t = clamp(((x - A.x) * dx + (z - A.z) * dz) / (dx * dx + dz * dz)), d = hypot(x - A.x - dx * t, z - A.z - dz * t); if (d < o.d) { o.d = d; o.s = (a + t) * this.step; o.h = lerp(this.h[a], this.h[b], t); } } return o; }
  at(s, out) { const f = this.closed ? (s / this.step % this.m + this.m) % this.m : clamp(s / this.step, 0, this.m - 1.001), i = floor(f), t = f - i, a = this.ix(i), b = this.ix(i + 1); out.set(lerp(this.p[a].x, this.p[b].x, t), lerp(this.h[a], this.h[b], t), lerp(this.p[a].z, this.p[b].z, t)); return out; }
}
const RAIL = new Track([[39, -4], [44, 24], [48, 52], [58, 84], [98, 106], [122, 122], [116, 188], [60, 207], [-10, 186], [-75, 162], [-132, 122], [-143, 62], [-126, 5], [-131, -45], [-122, -92], [-80, -122], [-46, -94], [-14, -66], [14, -44], [32, -26]], true, 2, 14);
{ const m = RAIL.m, raw = RAIL.p.map(p => { const h = terr0(p.x, p.z); return hypot(p.x - LAKE.x, p.z - LAKE.z) < 46 ? max(h, LAKE.h + .5) : h; }); let a = Float32Array.from(raw); for (let k = 0; k < 90; k++) { const b = a.slice(); for (let i = 0; i < m; i++) b[i] = (a[(i + m - 2) % m] + a[(i + m - 1) % m] + a[i] + a[(i + 1) % m] + a[(i + 2) % m]) / 5; a = b; } RAIL.h.set(a.map(v => v + .25)); }
const RUN = new Track([[183, -160], [200, -132], [196, -104], [168, -84], [160, -58], [182, -34], [190, -8], [168, 14], [150, 36], [152, 62]], false, 1.5, 20);
{ const h0 = terr0(183, -160), h1 = terr0(152, 62) + .4; for (let i = 0; i < RUN.m; i++) { const t = i / (RUN.m - 1); RUN.h[i] = lerp(h0, h1, t < .06 ? t * .5 : .03 + (t - .06) / .94 * .97) + sin(t * PI * 9) * 1.1 * smooth(.06, .2, t) * smooth(1, .82, t) - 3.5 * sin(t * PI) ** 2; } }
const terrainH = (x, z) => {
  let h = terr0(x, z); if (abs(x) > 295 || abs(z) > 295) return h;
  const q = RUN.near(x, z); if (q.d < 20) h = lerp(q.h + smooth(3.6, 8, q.d) * 1.5, h, smooth(8, 20, q.d));
  const w = RAIL.near(x, z); if (w.d < 14) h = lerp(w.h - smooth(1.6, 3.2, w.d) * .3, h, smooth(3, 14, w.d));
  return h;
};
const iceY = LAKE.h - .25;
const onIce = (x, z) => hypot(x - LAKE.x, z - LAKE.z) < 40 && terrainH(x, z) < iceY;
// station platforms you can stand on: a flat deck with a ramp at each end and one behind
const DECKS = [], deckH = (x, z) => { for (const d of DECKS) { const dx = x - d.x, dz = z - d.z; if (abs(dx) + abs(dz) > 20) continue; const a = (dx * d.c - dz * d.s) * d.q, bs = dx * d.s + dz * d.c, b = abs(bs); if (b < 11 && a > d.x0[clamp(floor((bs + 11) / .5), 0, 43)] - .02 && a < 3.95) { if (b < 8.32) return d.y; if (b < 11) return d.y - (b - 8.32) * .42; } else if (a >= 3.95 && a < 6.7 && b < 1.42) return d.y - (a - 3.95) * .5; } return -1e3; }, onDeck = (x, z) => deckH(x, z) > terrainH(x, z);
const groundH = (x, z) => { let h = max(terrainH(x, z), deckH(x, z)); if (abs(x - CB.x) < 7 && abs(z - CB.z) < 7) { const [a, b] = cabL(x, z); if (abs(a) < 3.6 && b > -2.8 && b < 4.9) h = max(h, SITES.cabin.h + .17); } return h < iceY && hypot(x - LAKE.x, z - LAKE.z) < 42 ? iceY : h; };

/* ───────── Renderer, shared uniforms, sky ───────── */
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({canvas, antialias: false, powerPreference: 'high-performance'});
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(52, 1, .15, 3200);
const col = h => new THREE.Color(h);
scene.fog = new THREE.FogExp2(0xcfa6ad, .006);
const SUN = V3(-.62, .23, -.75).normalize(), MOON = V3(.5, .44, -.74).normalize();
const noiseTex = (() => { const d = new Uint8Array(256 * 256 * 4); for (let i = 0; i < d.length; i++) d[i] = R() * 256; const t = new THREE.DataTexture(d, 256, 256); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; })();
// drifted-snow normals and height, baked once into a 32 m tile (rg: slope, b: height)
const snowTex = (() => { const N = 512, h = new Float32Array(N * N), v = (x, y, px, py) => { const xi = floor(x), yi = floor(y); let fx = x - xi, fy = y - yi; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); const q = (i, j) => perm[perm[(xi + i) % px & 255] + ((yi + j) % py & 255)] / 255; return lerp(lerp(q(0, 0), q(1, 0), fx), lerp(q(0, 1), q(1, 1), fx), fy); };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = i / N, y = j / N; let s = 0; for (const [fx, fy, a] of [[18, 18, .25], [37, 37, .135], [75, 75, .075], [150, 150, .035], [51, 22, .065], [104, 46, .035]]) s += v(x * fx, y * fy, fx, fy) * a; h[j * N + i] = s; }
  const d = new Uint8Array(N * N * 4), k = N / 32 / 2 * .42 * 1.15; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const o = (j * N + i) * 4, at = (a, q) => h[((j + q + N) % N) * N + (a + i + N) % N]; d[o] = clamp(.5 + (at(1, 0) - at(-1, 0)) * k, 0, 1) * 255; d[o + 1] = clamp(.5 + (at(0, 1) - at(0, -1)) * k, 0, 1) * 255; d[o + 2] = h[j * N + i] * 1.5 * 255; d[o + 3] = 255; } const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t; })();
const G = {
  uNz: {value: noiseTex}, uSn: {value: snowTex},
  uTime: {value: 0}, uSun: {value: SUN}, uMoon: {value: MOON}, uFogSun: {value: col('#ffb066')},
  uZen: {value: col('#4a6fa8')}, uHor: {value: col('#d9a8a8')}, uSunC: {value: col('#ffb066')}, uNight: {value: 0}, uAur: {value: 0},
  uKey: {value: col('#fff')}, uAmb: {value: col('#fff')}, uWind: {value: 1},
  uTrail: {value: null}, uTC: {value: new THREE.Vector2()}, uRes: {value: new THREE.Vector2(1, 1)}, uCut: {value: 6}, uLan: {value: V3(0, 0, 0)}, uPx: {value: 1}, uIn: {value: 0}, uShake: {value: new THREE.Vector3(0, 0, 0)}
};
THREE.ShaderChunk.fog_pars_vertex = `#ifdef USE_FOG
varying float vFogDepth; varying vec3 vFogW;
#endif`;
THREE.ShaderChunk.fog_vertex = `#ifdef USE_FOG
vFogDepth=-mvPosition.z; vFogW=cameraPosition+mvPosition.xyz*mat3(viewMatrix);
#endif`;
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
uniform vec3 fogColor,uFogSun,uSun; uniform float fogDensity; varying float vFogDepth; varying vec3 vFogW;
#endif`;
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
{ vec3 fd=vFogW-cameraPosition; float fl=length(fd); fd/=fl;
 float hf=mix(1.,.32,smoothstep(8.,150.,vFogW.y)); float ff=1.-exp(-pow(fogDensity*hf*fl,1.35));
 vec3 fc=mix(fogColor,uFogSun,pow(max(dot(fd,uSun),0.),5.)*.8);
 gl_FragColor.rgb=mix(gl_FragColor.rgb,fc,ff*.97); }
#endif`;
const inj = s => Object.assign(s.uniforms, G);
THREE.Material.prototype.onBeforeCompile = inj;
const NZ = `
float h21(vec2 p){p=fract(p*vec2(234.34,435.345));p+=dot(p,p+34.23);return fract(p.x*p.y);}
uniform sampler2D uNz;
float ns(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return texture2D(uNz,(i+f+.5)/256.).r;}
float fb(vec2 p){return ns(p)*.5+ns(p*2.1+7.)*.27+ns(p*4.3+3.)*.15+ns(p*8.7)*.08;}
`;
const SKY = NZ + `
uniform vec3 uZen,uHor,uSunC,uSun,uMoon; uniform float uNight,uAur,uTime;
vec3 aur(vec3 d){ if(uAur<.01||d.y<.03) return vec3(0); vec3 c=vec3(0); vec2 q=d.xz/(d.y+.16); float jt=h21(gl_FragCoord.xy*.37);
 for(int i=0;i<AN;i++){ float f=(float(i)+jt)/float(AN); vec2 p=q*(1.+f*.55); p+=vec2(uTime*.012,uTime*.006);
  float w=ns(p*.55+3.)*2.2; float n=ns(vec2(p.x*1.5+w,p.y*.8-w*.4)); float b=pow(1.-abs(n*2.-1.),6.);
  b*=.55+.45*ns(vec2(p.x*7.+w*3.,p.y*2.+uTime*.12));
  c+=b*mix(vec3(.1,1.,.55),vec3(.55,.2,.95),smoothstep(.1,.95,f))*exp(-f*1.7); }
 return c*(7./float(AN))*smoothstep(.03,.32,d.y)*uAur; }
vec3 sky(vec3 d){ float y=max(d.y,0.); float sd=max(dot(d,uSun),0.);
 vec3 h=mix(uHor,uSunC,pow(sd,4.)*.9); vec3 c=mix(h,uZen,1.-exp(-y*3.6));
 float day=1.-smoothstep(.1,.75,uNight);
 c+=uSunC*(pow(sd,700.)*26.+pow(sd,40.)*.7+pow(sd,8.)*.22)*day;
 vec2 cp=d.xz/(d.y+.22)*1.5+vec2(uTime*.004,0.); float cl=smoothstep(.5,.86,fb(cp*vec2(1.,1.9)))*smoothstep(.02,.22,d.y);
 c=mix(c,mix(uHor*1.05,uSunC*1.35,pow(sd,3.)),cl*.62*(1.-uNight*.75));
 float md=dot(d,uMoon); float disc=smoothstep(.99955,.9997,md); vec3 mp=d*70.;
 c+=uNight*(disc*vec3(1.9,1.95,2.1)*(.72+.4*fb(mp.xy))+pow(max(md,0.),240.)*vec3(.3,.36,.55)+pow(max(md,0.),14.)*vec3(.035,.05,.1));
 #ifdef STARS
 if(d.y>0.){ vec3 a=abs(d); vec2 s=a.y>.6?d.xz/a.y:vec2(atan(d.x,d.z)*1.9,d.y*2.2); for(int i=0;i<2;i++){ float k=i==0?46.:95.; vec2 g=s*k,id=floor(g); float r=h21(id+float(i)*17.); vec2 o=fract(g)-.5-(vec2(h21(id+3.),h21(id+9.))-.5)*.6;
  float st=smoothstep(.13,.0,length(o))*step(.9,r)*(.5+.5*sin(uTime*(1.+r*3.)+r*90.)*.6+.2); c+=uNight*uNight*st*(1.-cl*.7)*(1.-disc)*mix(vec3(.75,.85,1.3),vec3(1.3,1.05,.8),h21(id))*1.5*smoothstep(0.,.18,d.y); } }
 #endif
 return c+aur(d); }`;
const sky = new THREE.Mesh(new THREE.SphereGeometry(2600, 32, 24), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, uniforms: G, defines: {AN: 14, STARS: 1},
  vertexShader: 'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: SKY + 'varying vec3 vD;void main(){gl_FragColor=vec4(sky(normalize(vD)),1.);}'
}));
sky.frustumCulled = false; sky.renderOrder = 3; scene.add(sky);
const hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1), key = new THREE.DirectionalLight(0xffffff, 3);
key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
{ const c = key.shadow.camera; c.left = c.bottom = -44; c.right = c.top = 44; c.near = 1; c.far = 330; key.shadow.normalBias = .07; key.shadow.bias = -.0004; key.shadow.radius = 2.2; }
scene.add(hemi, key, key.target);

const PAL = [
  {zen: '#4672b4', hor: '#e2adab', sun: '#ffa552', fog: '#cfa3ae', hs: '#a4bdf0', hg: '#d7a79b', hi: 1.45, key: '#ffb06a', ki: 5.2, fd: .0033},
  {zen: '#22397a', hor: '#9583ba', sun: '#f08c93', fog: '#7a78ad', hs: '#8ba3e6', hg: '#9a87b8', hi: 1.5, key: '#e59ac0', ki: .5, fd: .005},
  {zen: '#081233', hor: '#2c4c82', sun: '#35568c', fog: '#1f3666', hs: '#6286d2', hg: '#46639f', hi: 1.15, key: '#b3caff', ki: 2.1, fd: .0038}
  , {zen: '#1f62d0', hor: '#8fbdf2', sun: '#ffe6b8', fog: '#94baea', hs: '#8db4fa', hg: '#c4d2f0', hi: 1.22, key: '#ffeccb', ki: 4.0, fd: .0021}
].map(p => { for (const k of ['zen', 'hor', 'sun', 'fog', 'hs', 'hg', 'key']) p[k] = col(p[k]); return p; });
const E = {clk: 16, skip: 0, tod: 0, squall: 0, aur: 0, aurGoal: 0};
// hour of the day -> palette (0 golden, 1 blue hour, 2 night, 3 day)
const KF = [[0, 2], [5.6, 2], [6.9, 1], [8, 0], [9.6, 3], [14.7, 3], [16.1, 0], [17.4, 1], [18.7, 2], [24, 2]], TODV = [0, .5, 1, 0];
const skipTo = h => { E.skip = ((h - E.clk) % 24 + 24) % 24; };
function updClock(dt) { // one full day takes about 22 minutes, and lingers over sunrise and sunset
  let d = dt / ((E.clk > 6.8 && E.clk < 9) || (E.clk > 15.4 && E.clk < 17.8) ? 95 : 46); if (E.skip > 0) { const q = min(E.skip, dt * min(5, .6 + E.skip * 2.4)); E.skip = E.skip - q < .002 ? 0 : E.skip - q; d = q; } else if (!S.home && E.clk > 16.8 && E.clk < 17.4) d = 0; E.clk = (E.clk + d) % 24; }
function applySky() {
  let i = 0; while (E.clk >= KF[i + 1][0]) i++; const f = smooth(KF[i][0], KF[i + 1][0], E.clk), a = PAL[KF[i][1]], b = PAL[KF[i + 1][1]], q = E.squall; E.tod = lerp(TODV[KF[i][1]], TODV[KF[i + 1][1]], f); E.day = (KF[i][1] === 3 ? 1 - f : 0) + (KF[i + 1][1] === 3 ? f : 0);
  G.uZen.value.lerpColors(a.zen, b.zen, f); G.uHor.value.lerpColors(a.hor, b.hor, f); G.uSunC.value.lerpColors(a.sun, b.sun, f);
  scene.fog.color.lerpColors(a.fog, b.fog, f); G.uFogSun.value.lerpColors(scene.fog.color, G.uSunC.value, .85 * (1 - smooth(.45, .8, E.tod)));
  hemi.color.lerpColors(a.hs, b.hs, f); hemi.groundColor.lerpColors(a.hg, b.hg, f); hemi.intensity = lerp(a.hi, b.hi, f);
  const night = smooth(.38, .92, E.tod); G.uNight.value = night;
  const arc = (v, f, lo, hi) => { const u = clamp(f, -.04, 1.04), e = f < -.04 || f > 1.04 ? -.25 : lo + sin(u * PI) * hi, z = lerp(1.9, 3.92, u); return v.set(sin(z) * cos(e), sin(e), cos(z) * cos(e)); };
  arc(SUN, (E.clk - 7.2) / 10.3, .03, .52); arc(MOON, ((E.clk - 17.7 + 24) % 24) / 13.4, .08, .55);
  const si = lerp(a.ki, b.ki, f) * smooth(-.02, .2, SUN.y) * (1 - night), mi = PAL[2].ki * smooth(.02, .2, MOON.y) * night, sun = si >= mi; // the brighter of sun and moon casts the shadows
  if (hypot(keyDir.x - (sun ? SUN : MOON).x, keyDir.y - (sun ? SUN : MOON).y) > .004) keyDir.copy(sun ? SUN : MOON); if (sun) key.color.lerpColors(a.key, b.key, f); else key.color.copy(PAL[2].key);
  key.intensity = abs(si - mi) * (1 - q * .75); scene.fog.density = lerp(lerp(a.fd, b.fd, f), .026, q);
  G.uAur.value = E.aur * night * (1 - q * .8);
  G.uKey.value.copy(key.color).multiplyScalar(key.intensity * .3); G.uAmb.value.copy(hemi.color).multiplyScalar(hemi.intensity * .38).add(G.uKey.value);
}
const keyDir = V3(0, 1, 0);

/* ───────── Materials ───────── */
// one patched standard material: grain noise, snow settling on upward faces, soft rim light
function surf(o = {}) {
  const {snow = 0, grain = 0, rim = 0, cut = 0, indoor = 0, person = 0, ...rest} = o;
  const m = new THREE.MeshStandardMaterial({roughness: .85, vertexColors: true, ...rest});
  m.onBeforeCompile = s => {
    inj(s);
    if (person) s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uIn;').replace('#include <aomap_fragment>', '#include <aomap_fragment>\n reflectedLight.indirectDiffuse*=1.-uIn*.5;');
    if (indoor) s.fragmentShader = s.fragmentShader.replace('#include <aomap_fragment>', `#include <aomap_fragment>\n reflectedLight.indirectDiffuse*=${indoor.toFixed(2)};`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + NZ + 'uniform vec3 uAmb;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 wn=inverseTransformDirection(normal,viewMatrix); vec3 wp=vFogW;
      #if ${grain ? 1 : 0}
       float g=fb(vec2(wp.x+wp.z,wp.y*3.)*3.)*.6+fb(wp.xz*5.+wp.y)*.4; diffuseColor.rgb*=mix(1.,.45+g*1.1,${grain.toFixed(2)});
      #endif
      #if ${snow ? 1 : 0}
       float sn=smoothstep(${(1 - snow).toFixed(2)},${(1.22 - snow).toFixed(2)},wn.y+(fb(wp.xz*4.+wp.y*2.)-.5)*.5); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.88,.92,1.),sn); roughnessFactor=mix(roughnessFactor,.75,sn);
      #endif
      }`)
      .replace('#include <map_fragment>', cut ? 'if(vViewPosition.z<4.2&&uCut>.01&&fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00583))))>smoothstep(2.6,4.2,vViewPosition.z))discard;' : '').replace('uniform vec3 uAmb;', 'uniform vec3 uAmb;uniform float uCut;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      #if ${rim ? 1 : 0}
       totalEmissiveRadiance+=uAmb*pow(1.-max(dot(normal,normalize(vViewPosition)),0.),3.)*${rim.toFixed(2)};
      #endif`);
  };
  m.customProgramCacheKey = () => `s${snow}|${grain}|${rim}|${cut}|${indoor}|${person}`;
  return m;
}
const MAT = {wood: surf({snow: .52, grain: .9}), stone: surf({snow: .5, grain: .8}), plain: surf({rim: .22}), fur: surf({rim: .3, roughness: 1, person: 1}), snow: surf({rim: .25, roughness: .8}), metal: surf({roughness: .45, metalness: .55})};
const glow = (c, i = 1) => new THREE.MeshBasicMaterial({color: col(c).multiplyScalar(i), fog: true});

// Bag: merge many primitives into one vertex-coloured mesh
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
class Bag {
  constructor() { this.l = []; }
  add(geo, c, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone(); for (const k in g.attributes) if (!['position', 'normal'].includes(k)) g.deleteAttribute(k);
    const n = g.attributes.position.count, a = new Float32Array(n * 3), k = col(c); for (let i = 0; i < n; i++) k.toArray(a, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.applyMatrix4(_m.compose(V3(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), V3(sx, sy, sz))); this.l.push(g); return this;
  }
  geo() { return mergeGeometries(this.l); }
  mesh(mat = MAT.plain, parent, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(this.geo(), mat); m.castShadow = m.receiveShadow = true; m.position.set(x, y, z); parent?.add(m); return m; }
}
const sph = (r = 1, a = 20, b = 14) => new THREE.SphereGeometry(r, a, b), cyl = (a, b, h, n = 12) => new THREE.CylinderGeometry(a, b, h, n), box = (x, y, z) => new THREE.BoxGeometry(x, y, z), rbox = (x, y, z, r = .05) => new RoundedBoxGeometry(x, y, z, r < .035 || max(x, y, z) < .3 ? 1 : 2, min(r, x / 2, y / 2, z / 2)), cone = (r, h, n = 14) => new THREE.ConeGeometry(r, h, n), tor = (r, t, a = 10, b = 28, arc = 2 * PI) => new THREE.TorusGeometry(r, t, a, b, arc), cap = (r, l) => new THREE.CapsuleGeometry(r, l, 6, 14), lathe = (p, n = 24) => new THREE.LatheGeometry(p.map(a => new THREE.Vector2(...a)), n);
const cvs = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const glowTex = cvs(128, 128, g => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.18, 'rgba(255,255,255,.5)'); r.addColorStop(.5, 'rgba(255,255,255,.12)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
const halo = (c, s, i = 1) => { const p = new THREE.Sprite(new THREE.SpriteMaterial({map: glowTex, color: col(c).multiplyScalar(i), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false})); p.scale.setScalar(s); return p; };

/* ───────── Footprint map: a small window of the world, redrawn from a ring of stamps ───────── */
const TW = 76, NST = 900;
const trailRT = new THREE.WebGLRenderTarget(1024, 1024, {depthBuffer: false}); G.uTrail.value = trailRT.texture;
const stampA = new THREE.InstancedBufferAttribute(new Float32Array(NST * 4), 4), stampB = new THREE.InstancedBufferAttribute(new Float32Array(NST * 2), 2);
const stampG = new THREE.InstancedBufferGeometry(); stampG.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); stampG.setIndex([0, 1, 2, 0, 2, 3]); stampG.setAttribute('a', stampA); stampG.setAttribute('b', stampB); stampG.instanceCount = 0;
const stampM = new THREE.Mesh(stampG, new THREE.ShaderMaterial({
  uniforms: {uTC: G.uTC}, side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  vertexShader: `attribute vec4 a;attribute vec2 b;uniform vec2 uTC;varying vec2 q;varying float s;void main(){q=position.xy;s=b.y;float c=cos(a.z),n=sin(a.z);vec2 l=q*vec2(a.w,a.w*b.x);vec2 p=a.xy+vec2(l.x*c+l.y*n,-l.x*n+l.y*c);gl_Position=vec4((p-uTC)/${(TW / 2).toFixed(1)},0.,1.);}`,
  fragmentShader: 'varying vec2 q;varying float s;void main(){float d=length(q);gl_FragColor=vec4((1.-smoothstep(.35,.68,d))*s,smoothstep(.5,.72,d)*(1.-smoothstep(.74,1.,d))*s*.8,0.,1.);}'
})); stampM.frustumCulled = false;
const stampS = new THREE.Scene(), stampC = new THREE.Camera(); stampS.add(stampM); let stampI = 0, stampDirty = true;
function stamp(x, z, h, w, asp = 1.7, s = 1) { stampA.setXYZW(stampI, x, z, h, w); stampB.setXY(stampI, asp, s); stampA.needsUpdate = stampB.needsUpdate = true; stampI = (stampI + 1) % NST; stampG.instanceCount = min(NST, max(stampG.instanceCount, stampI)) || NST; stampDirty = true; }
function drawTrail(px, pz) {
  const c = G.uTC.value; if (hypot(px - c.x, pz - c.y) > 14) { c.set(floor(px), floor(pz)); stampDirty = true; }
  if (!stampDirty) return; stampDirty = false; const t = renderer.getRenderTarget(); renderer.setRenderTarget(trailRT); renderer.setClearColor(0, 1); renderer.clear(); renderer.render(stampS, stampC); renderer.setRenderTarget(t);
}

const grp = (p, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); p?.add(g); return g; };
/* ───────── Terrain ───────── */
const solids = []; // {x,z,r}
const cells = new Map(), CK = (x, z) => floor(x / 8) * 1000 + floor(z / 8);
const addSolid = (x, z, r, h = 6) => { const s = {x, z, r, h}; solids.push(s); const k = CK(x, z); (cells.get(k) || cells.set(k, []).get(k)).push(s); };
const segDist = (x, z, a, b) => { const dx = b.x - a.x, dz = b.z - a.z, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)); return hypot(x - a.x - dx * t, z - a.z - dz * t); };
const PATHS = [...['lake', 'summit', 'stones', 'glade', 'bell', 'lane', 'snowman'].map(k => [SITES.tree, SITES[k]]), [SITES.glade, SITES.village], [SITES.lake, SITES.spring], [SITES.stones, SITES.grotto], [SITES.bell, SITES.dragon], [SITES.summit, {x: 183, z: -160}], [SITES.lane, SITES.village], [SITES.glade, {x: 152, z: 64}]];
const pathDist = (x, z) => { const wx = x + (vn(x * .04, z * .04) - .5) * 16, wz = z + (vn(x * .04 + 50, z * .04) - .5) * 16; let d = 1e9; for (const s of PATHS) d = min(d, segDist(wx, wz, s[0], s[1])); return d; };

const trees = [];
{ const st = 5.2; for (let gx = -440; gx < 440; gx += st) for (let gz = -440; gz < 440; gz += st) {
  const x = gx + RR(-.42, .42) * st, z = gz + RR(-.42, .42) * st, r = hypot(x, z); if (r > 435 || (r > 262 && R() < .5)) continue;
  const d = vn(x * .022 + 11, z * .022 + 4); if (d < (r > 255 ? .28 : .4) || R() < .2) continue;
  if (siteList.some(s => hypot(x - s.x, z - s.z) < s.r * (s === LAKE ? .92 : 1.02))) continue;
  if (r < 262 && (pathDist(x, z) < 4.6 || RAIL.near(x, z).d < 5.5 || [[38, -4], [36, 4], [34, -12], [122, 122], [-143, 62], [-126, -70], [152, 64]].some(q => hypot(x - q[0], z - q[1]) < 11) || RUN.near(x, z).d < 9.5)) continue;
  if (hypot(x + 4, z - 42) < 8 || segDist(x, z, {x: -29, z: 28}, {x: -8, z: 28}) < 7.5 || segDist(x, z, {x: -18, z: 27}, {x: 14, z: 8}) < 7) continue;
  const y = terrainH(x, z); if (r > 265 && y > 105 + R() * 30) continue;
  const s = RR(.62, 1.35) * (.75 + d * .5); trees.push({x, y, z, s, sy: s * RR(.9, 1.2), a: R() * 6.3, k: r < 262 && R() < .06 ? 1 : 0});
  if (r < 262) addSolid(x, z, .42 * s);
} }

const TN = 430; let terrain;
{ const map = u => 325 * u + 1500 * u ** 13, n = TN + 1, pos = new Float32Array(n * n * 3), ao = new Float32Array(n * n), idx = new Uint32Array(TN * TN * 6);
  const near = new Map(); for (const t of trees) { const k = CK(t.x, t.z); (near.get(k) || near.set(k, []).get(k)).push(t); }
  let p = 0; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = map(i / TN * 2 - 1), z = map(j / TN * 2 - 1), q = j * n + i; pos[q * 3] = x; pos[q * 3 + 1] = terrainH(x, z); pos[q * 3 + 2] = z;
    let a = 1; if (abs(x) < 275 && abs(z) < 275) for (let ox = -8; ox <= 8; ox += 8) for (let oz = -8; oz <= 8; oz += 8) for (const t of near.get(CK(x + ox, z + oz)) || []) a *= lerp(t.k ? .85 : .5, 1, smooth(.2, 3 * t.s, hypot(x - t.x, z - t.z))); ao[q] = a;
    if (i < TN && j < TN) { const a = q, b = q + 1, c = q + n, d = q + n + 1; if ((i + j) & 1) idx.set([a, c, b, b, c, d], p); else idx.set([a, c, d, a, d, b], p); p += 6; } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('ao', new THREE.BufferAttribute(ao, 1)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeVertexNormals();
  const m = new THREE.MeshLambertMaterial({color: 0xffffff});
  m.onBeforeCompile = s => {
    inj(s);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float ao;varying float vAo;varying vec3 vGN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAo=ao;vGN=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
    ${NZ} varying float vAo;varying vec3 vGN;uniform sampler2D uTrail;uniform vec2 uTC;uniform vec3 uKey,uAmb;uniform float uNight;float spark;
    uniform sampler2D uSn;
    float tr(vec2 u){vec2 t=texture2D(uTrail,u).rg;return t.g*.5-t.r;}`)
    .replace('#include <normal_fragment_maps>', `
     vec2 wp=vFogW.xz; float dist=length(vViewPosition); float nf=1.-smoothstep(18.,90.,dist);
     vec3 s1=texture2D(uSn,wp/32.).rgb,s2=texture2D(uSn,mat2(.8,.6,-.6,.8)*wp/141.).rgb; float h0=mix(s1.b,s2.b,.4)/1.5; vec2 gr=((s1.rg-.5)*2.*nf+(s2.rg-.5)*mat2(.8,.6,-.6,.8)*.5);
     vec2 tu=(wp-uTC)/${TW.toFixed(1)}+.5; vec2 te=abs(tu-.5); float tm=(1.-smoothstep(.44,.495,max(te.x,te.y))); float dep=0.;
     if(tm>0.){ vec2 x=vec2(1./1024.,0.); float c=tr(tu); dep=max(-c,0.)*tm; gr+=vec2(tr(tu+x.xy)-tr(tu-x.xy),tr(tu+x.yx)-tr(tu-x.yx))*.85*tm; }
     normal=normalize(normal+(viewMatrix*vec4(-gr.x,0.,-gr.y,0.)).xyz);
     float steep=smoothstep(.8,.6,vGN.y+(fb(wp*.12)-.5)*.35)*smoothstep(12.,34.,vFogW.y);
     vec3 snowC=mix(vec3(.80,.86,.97),vec3(.95,.96,1.),clamp(h0*1.5,0.,1.)); snowC=mix(snowC,vec3(.5,.6,.86),dep*.62);
     if(steep>.01) snowC=mix(snowC,mix(vec3(.13,.13,.17),vec3(.3,.28,.32),fb(vec2(wp.x+wp.y,vFogW.y*2.5)*.11)),steep);
     diffuseColor.rgb=snowC*vAo*mix(vec3(.86,.9,1.),vec3(1.),vAo);
     vec2 sc=floor(wp*34.); float r=h21(sc); vec3 vd=normalize(cameraPosition-vFogW);
     float ph=fract(r*91.+dot(vd,vec3(7.,3.,9.))*1.9); spark=0.; if(dist<26.) spark=step(.985,r)*smoothstep(.9,1.,ph)*(1.-smoothstep(6.,26.,dist))*(1.-steep);
    `).replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=spark*(uKey*2.2+uAmb*.6)*vAo+vec3(.006,.012,.03)*(1.-steep);');
  };
  m.customProgramCacheKey = () => 'terrain'; terrain = grp(scene); const CH = 43, V = []; for (let cj = 0; cj < TN; cj += CH) for (let ci = 0; ci < TN; ci += CH) { const ix = new Uint32Array(CH * CH * 6); let p = 0, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9; for (let j = cj; j < min(TN, cj + CH); j++) { const s = (j * TN + ci) * 6; ix.set(idx.subarray(s, s + CH * 6), p); p += CH * 6; } for (let j = cj; j <= min(TN, cj + CH); j += 3) for (let i = ci; i <= ci + CH; i += 3) { const q = (j * n + min(i, TN)) * 3; x0 = min(x0, pos[q]); x1 = max(x1, pos[q]); y0 = min(y0, pos[q + 1]); y1 = max(y1, pos[q + 1]); z0 = min(z0, pos[q + 2]); z1 = max(z1, pos[q + 2]); }
    const c = new THREE.BufferGeometry(); for (const k in g.attributes) c.setAttribute(k, g.attributes[k]); c.setIndex(new THREE.BufferAttribute(ix.subarray(0, p), 1)); c.boundingSphere = new THREE.Sphere(V3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + 9); const q = new THREE.Mesh(c, m); q.receiveShadow = true; q.renderOrder = 1; q.matrixAutoUpdate = false; terrain.add(q); }
}
// lake ice reflects the real sky function, aurora included
const ice = new THREE.Mesh(new THREE.CircleGeometry(39, 64).rotateX(-PI / 2), new THREE.ShaderMaterial({
  uniforms: G, defines: {AN: 8, STARS: 1}, vertexShader: 'varying vec3 w;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
  fragmentShader: SKY + `varying vec3 w;uniform vec3 uAmb,uLan,uFogSun;
  float crk(vec2 p){vec2 i=floor(p),f=fract(p);float a=9.,b=9.;for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 g=vec2(x,y);vec2 o=vec2(h21(i+g),h21(i+g+31.));float d=length(g+o-f);if(d<a){b=a;a=d;}else if(d<b)b=d;}return b-a;}
  void main(){ vec3 v=normalize(w-cameraPosition); vec2 p=w.xz; float n1=fb(p*.9),n2=fb(p*.9+40.);
   vec3 n=normalize(vec3((n1-.5)*.07,1.,(n2-.5)*.07)); vec3 r=reflect(v,n); r.y=abs(r.y); float f=.05+.95*pow(1.-max(dot(-v,n),0.),4.);
   vec2 q=p+(vec2(n1,n2)-.5)*1.6; float c=smoothstep(.05,.0,crk(q*.22))+smoothstep(.035,.0,crk(q*.6+9.))*.45; vec2 dp=q+v.xz/max(-v.y,.12)*.35; float c2=smoothstep(.09,.0,crk(dp*.22));
   vec3 deep=mix(vec3(.02,.07,.13),vec3(.07,.22,.32),fb(p*.18)); vec3 col=deep*(uAmb*1.8)+(c*.5+c2*.16)*uAmb*.75;
   float ld=length(w-uLan); col+=vec3(1.,.55,.2)*(.5/(1.+ld*ld*.35))*(deep*5.+c*.4);
   col=mix(col,sky(normalize(r)),clamp(f,0.,.82)); float sn=smoothstep(.5,.78,fb(p*.13+7.)+smoothstep(26.,36.,length(p-vec2(${LAKE.x}.,${LAKE.z}.)))*.35); col=mix(col,vec3(.85,.9,1.)*uAmb*.8,sn*.75);
   float fd=1.-exp(-length(w-cameraPosition)*.004); col=mix(col,uFogSun,fd*.6); gl_FragColor=vec4(col,1.);}`
})); ice.renderOrder = 2; ice.position.set(LAKE.x, iceY, LAKE.z); scene.add(ice);

/* ───────── Trees ───────── */
const branchTex = cvs(1024, 512, (g, W, Hh) => {
  g.lineCap = 'round'; const mid = 230;
  const needle = (x, y, a, l, c, w) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(x + cos(a) * l, y + sin(a) * l); g.stroke(); };
  const greens = ['#1f4430', '#28533a', '#336347', '#3f7353', '#548a66'];
  const spray = (x0, y0, a, len, dens) => { for (let i = 0; i < len; i += dens) { const x = x0 + cos(a) * i, y = y0 + sin(a) * i, f = 1 - i / len * .55; for (const s of [-1, 1]) needle(x, y, a + s * RR(.55, 1.05), RR(15, 27) * f, greens[floor(R() * 5)], RR(2, 3.6)); } };
  g.strokeStyle = '#3a2a1f'; g.lineWidth = 11; g.beginPath(); g.moveTo(0, mid); g.lineTo(900, mid); g.stroke();
  const tw = []; for (let i = 0; i < 27; i++) { const f = i / 27, x = 12 + f * 900, l = (1 - f) ** .75 * 205 + 34; for (const s of [-1, 1]) tw.push([x + RR(-9, 9), s * RR(.72, .98), l * RR(.8, 1.05)]); }
  for (const [x, a, l] of tw) { g.strokeStyle = '#33271e'; g.lineWidth = 4; g.beginPath(); g.moveTo(x, mid); g.lineTo(x + cos(a) * l, mid + sin(a) * l); g.stroke(); spray(x, mid, a, l, 4); }
  spray(20, mid, 0, 960, 4);
  for (const [x, a, l] of tw) for (let i = l * .22; i < l * .95; i += 8) { if (fbm(x * .02 + i * .03, l * .1 + a, 2) < .47) continue; g.fillStyle = `rgba(${225 + R() * 25},${234 + R() * 18},255,${RR(.55, .95)})`; g.beginPath(); g.ellipse(x + cos(a) * i, mid + sin(a) * i, RR(6, 15), RR(4, 8), a, 0, 7); g.fill(); }
  for (let i = 40; i < 930; i += 13) if (R() < .7) { g.fillStyle = 'rgba(240,246,255,.93)'; g.beginPath(); g.ellipse(i, mid, RR(10, 20), RR(5, 10), 0, 0, 7); g.fill(); }
  g.fillStyle = '#4a382c'; g.fillRect(0, 478, W, 34); for (let i = 0; i < 160; i++) { g.fillStyle = R() < .5 ? '#33261d' : '#66503f'; g.fillRect(R() * W, 478 + R() * 34, RR(20, 70), 2); }
});
const MIDV = 1 - 230 / 512, HV = 226 / 512;
function treeGeo(H, Rd, whorls, per, segs, trunkN) {
  const P = [], N = [], U = [], C = [];
  const quad = (a, b, c, d) => { for (const v of [a, b, c, a, c, d]) { P.push(...v.p); const l = hypot(...v.n); N.push(v.n[0] / l, v.n[1] / l, v.n[2] / l); U.push(...v.u); C.push(v.c, v.c, v.c); } };
  for (let w = 0; w < whorls; w++) {
    const t = w / (whorls - 1), y0 = H * (.1 + .84 * t ** .92), len = Rd * (1 - t) ** .82 + H * .05, n = max(4, floor(per * (1 - t * .45)));
    for (let k = 0; k < n; k++) {
      const a = k / n * 2 * PI + w * 2.4 + RR(-.22, .22), L = len * RR(.82, 1.12), dx = cos(a), dz = sin(a), W = L * .36 + .16, rise = t > .9 ? 1.1 : RR(.05, .2) + t * .3, drop = lerp(.62, .28, t), y1 = y0 + RR(-.4, .4) * H / whorls;
      const pt = (s, side) => { const r = L * s, wd = side * W * (.35 + .65 * sin(min(1, s * 1.25 + .16) * PI * .86)); return {p: [dx * r - dz * wd, y1 + L * (rise * s - drop * s * s) - abs(wd) * .55, dz * r + dx * wd], n: [dx * .75 - dz * side * .3, .75, dz * .75 + dx * side * .3], u: [s * .97 + .01, MIDV + side * HV * .99], c: lerp(.3, 1.08, s ** .8) * lerp(.72, 1, t)}; };
      for (let i = 0; i < segs; i++) { const s0 = i / segs, s1 = (i + 1) / segs; for (const sd of [-1, 1]) quad(pt(s0, 0), pt(s1, 0), pt(s1, sd), pt(s0, sd)); }
    }
  }
  for (let k = 0; k < 3; k++) { const a = k * PI / 3, w = H * .035, q = (s, h) => ({p: [cos(a) * w * s, H * (.9 + .13 * h), sin(a) * w * s], n: [cos(a) * s * .5, .7, sin(a) * s * .5], u: [.45 + h * .5, MIDV + s * HV * .55], c: 1}); quad(q(-1, 0), q(1, 0), q(1, 1), q(-1, 1)); }
  const tr = H * .017 + .05; for (let k = 0; k < trunkN; k++) { const q = (i, h) => { const a = i / trunkN * 2 * PI, r = tr * (h ? .15 : 1.25); return {p: [cos(a) * r, h ? H * .95 : -.5, sin(a) * r], n: [cos(a), .1, sin(a)], u: [i / trunkN, h ? .06 : .01], c: h ? .4 : .85}; }; quad(q(k, 0), q(k, 1), q(k + 1, 1), q(k + 1, 0)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return g;
}
function leafMat(cut) {
  const m = new THREE.MeshLambertMaterial({map: branchTex, alphaTest: .32, side: THREE.DoubleSide, vertexColors: true});
  m.onBeforeCompile = s => { inj(s);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime,uWind;uniform vec3 uShake;').replace('#include <begin_vertex>', `#include <begin_vertex>
     #ifdef USE_INSTANCING
      vec2 ip=instanceMatrix[3].xz; float wv=sin(uTime*1.3+ip.x*.13+ip.y*.1)*.6+sin(uTime*2.9+ip.x+position.x*1.5+position.y)*.25; { float sk=uShake.z*(1.-smoothstep(.5,1.6,distance(ip,uShake.xy))); transformed.x+=sin(uTime*34.+position.y)*sk*.05*position.y*.4; transformed.y+=sin(uTime*41.+position.x*3.)*sk*.06*length(position.xz); } transformed.xz+=vec2(.8,.35)*wv*uWind*position.y*position.y*.0011+wv*uWind*.012*length(position.xz);
     #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec2 uRes;uniform float uCut;uniform vec3 uKey;uniform vec3 uSun;'.replace('uniform vec3 uSun;', ''))
     .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(vNormal);')
     .replace('#include <alphatest_fragment>', `diffuseColor.a*=1.+min(2.,length(fwidth(vMapUv))*26.);\n#include <alphatest_fragment>
     #if ${cut ? 1 : 0}
      { vec2 sc=(gl_FragCoord.xy/uRes-.5)*vec2(uRes.x/uRes.y,1.); float dz=vViewPosition.z; float k=(1.-smoothstep(.22,.42,length(sc)))*(1.-smoothstep(uCut-1.1,uCut-.3,dz)); k=max(k,step(.01,uCut)*(1.-smoothstep(2.4,3.6,dz))); float bay=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); if(k*1.05>bay+.02) discard; }
     #endif`)
     .replace('#include <emissivemap_fragment>', `{ vec3 vd=normalize(vFogW-cameraPosition); totalEmissiveRadiance+=diffuseColor.rgb*uKey*pow(max(dot(vd,uSun),0.),6.)*.5; }`);
  }; m.customProgramCacheKey = () => 'leaf' + cut; return m;
}
const mLeaf = leafMat(1), mLeafFar = leafMat(0), mImp = leafMat(0);
const gHi = treeGeo(8.6, 2.6, 18, 10, 2, 6), gLo = treeGeo(8.6, 2.75, 13, 5, 1, 3), gFar = (() => { const P = [], N = [], U = [], C = []; for (const a of [.3, .3 + PI / 2]) { const c = cos(a), s = sin(a), v = (x, y) => { P.push(c * x * 3, y * 9.4 - .3, s * x * 3); N.push(c * x * .6, .75, s * x * .6); U.push(x * .5 + .5, y); C.push(1, 1, 1); }; for (const [x, y] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]) v(x, y); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return g; })();
// distant trees are pictures of the real tree, taken once at start-up
const farTex = (() => { const rt = new THREE.WebGLRenderTarget(256, 384, {type: THREE.HalfFloatType, samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter}), s = new THREE.Scene(), m = new THREE.Mesh(gHi, new THREE.MeshBasicMaterial({map: branchTex, alphaTest: .3, side: THREE.DoubleSide, vertexColors: true, fog: false})), c = new THREE.OrthographicCamera(-3, 3, 9.1, -.3, .1, 20); m.material.onBeforeCompile = () => {}; m.material.customProgramCacheKey = () => 'imp'; c.position.set(0, 0, 10); s.add(m); renderer.setRenderTarget(rt); renderer.setClearColor(0x24452f, 0); renderer.clear(); renderer.render(s, c); renderer.setRenderTarget(null); rt.texture.anisotropy = 4; return rt.texture; })();
const birch = (() => { const b = new Bag(); b.add(cyl(.05, .13, 6, 7), '#d9d5d0', 0, 3, 0); for (let i = 0; i < 9; i++) b.add(cyl(.135, .135, .05, 7), '#3a3535', RR(-.01, .01), RR(.4, 4), 0, 0, 0, 0, .85); const tw = (x, y, z, a, p, l, r, d) => { const ex = x + cos(a) * cos(p) * l, ey = y + sin(p) * l, ez = z + sin(a) * cos(p) * l; const q = new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), V3(ex - x, ey - y, ez - z).normalize()), e = new THREE.Euler().setFromQuaternion(q); b.add(cyl(r * .35, r, l, 4), d ? '#6b5a55' : '#b9b0aa', (x + ex) / 2, (y + ey) / 2, (z + ez) / 2, e.x, e.y, e.z); if (d < 2) for (let i = 0; i < 3; i++) tw(lerp(x, ex, .45 + i * .27), lerp(y, ey, .45 + i * .27), lerp(z, ez, .45 + i * .27), a + RR(-1, 1), p + RR(-.3, .4), l * .55, r * .5, d + 1); }; for (let i = 0; i < 10; i++) tw(0, 2.2 + i * .38, 0, i * 2.4, RR(.5, .9), 1.7 - i * .09, .04, 0); return b.geo(); })();
mImp.map = farTex; const treeCells = [];
{ const by = new Map(); for (const t of trees) { const k = floor(t.x / 44) + ',' + floor(t.z / 44) + ',' + t.k; (by.get(k) || by.set(k, []).get(k)).push(t); }
  const c = new THREE.Color(); for (const [k, l] of by) { const isB = k.endsWith(',1'), mk = (g, m) => { const im = new THREE.InstancedMesh(g, m, l.length); l.forEach((t, i) => { im.setMatrixAt(i, _m.compose(V3(t.x, t.y - .1, t.z), _q.setFromEuler(_e.set(0, t.a, 0)), V3(t.s, t.sy, t.s))); if (!isB) im.setColorAt(i, c.setHSL(.55, .1, .5).lerp(col('#ffffff'), .55 + (t.a * 7 % 1) * .45)); }); im.computeBoundingSphere(); scene.add(im); return im; };
    const cx = l.reduce((a, t) => a + t.x, 0) / l.length, cz = l.reduce((a, t) => a + t.z, 0) / l.length;
    if (isB) { const im = mk(birch, MAT.birch ??= surf({snow: .35, grain: .3, cut: 1})); im.castShadow = im.receiveShadow = true; treeCells.push({cx, cz, hi: im, lo: null}); }
    else { const hi = hypot(cx, cz) < 300 ? mk(gHi, mLeaf) : null, lo = hypot(cx, cz) < 330 ? mk(gLo, mLeafFar) : null, far = mk(gFar, mImp); if (hi) hi.castShadow = hi.receiveShadow = true; treeCells.push({cx, cz, hi, lo, far}); } } }
const LOD = {hi: 66, lo: 2.1, far: 400, birch: 120, k: 1}; const updLOD = (x, z) => { const H = LOD.hi * LOD.k; for (const c of treeCells) { const d = hypot(x - c.cx, z - c.cz), n = c.hi && d < H; if (c.far) { const l = !n && c.lo && d < H * LOD.lo; c.hi && (c.hi.visible = n); c.lo && (c.lo.visible = l); c.far.visible = !n && !l && d < LOD.far; if (c.hi) c.hi.renderOrder = d * .0004; if (c.lo) c.lo.renderOrder = d * .0004; c.far.renderOrder = 1.5 + d * .0004; } else c.hi.visible = d < LOD.birch * LOD.k; } };
// instanced things that only exist on the GPU when you are near them
const NEAR = []; class Near { constructor(geo, mat, list, D) { this.l = list; this.D = D; this.im = new THREE.InstancedMesh(geo, mat, max(1, list.length)); this.im.castShadow = this.im.receiveShadow = true; this.im.frustumCulled = false; this.im.count = 0; this.slot = new Map(); scene.add(this.im); NEAR.push(this); }
  put(o) { const s = this.slot.get(o); if (s === undefined) return; this.im.setMatrixAt(s, o.mat(o)); this.im.instanceMatrix.needsUpdate = true; }
  refresh(x, z, k) { const D = this.D * k; this.slot.clear(); let n = 0; for (const o of this.l) if (abs(o.x - x) < D && abs(o.z - z) < D) { this.slot.set(o, n); this.im.setMatrixAt(n++, o.mat(o)); } this.im.count = n; this.im.instanceMatrix.needsUpdate = true; } }
const CULL = [], cullAt = (o, x, z, D) => { CULL.push({o, x, z, D}); return o; }; let nearX = 1e9, nearZ = 1e9;
function updNear(x, z, force) { if (!force && hypot(x - nearX, z - nearZ) < 7) return; nearX = x; nearZ = z; const k = LOD.k * (LOD.hi / 66) ** .5; for (const n of NEAR) n.refresh(x, z, k); for (const c of CULL) c.o.visible = hypot(x - c.x, z - c.z) < c.D; }

// rocks
{ let g0 = new THREE.IcosahedronGeometry(1, 3); g0.deleteAttribute('normal'); g0.deleteAttribute('uv'); g0 = mergeVertices(g0); const p = g0.attributes.position; for (let i = 0; i < p.count; i++) { const v = V3().fromBufferAttribute(p, i), n = 1 + (vn(v.x * 1.6 + 9, v.y * 1.6 + v.z * 1.9 + 9) - .5) * .8; v.multiplyScalar(n); p.setXYZ(i, v.x, v.y * .72, v.z); } g0.computeVertexNormals(); const g = new Bag().add(g0, '#6d6a74').geo(); const L = []; for (let i = 0; i < 1100 && L.length < 360; i++) { const a = R() * 6.3, r = Math.sqrt(R()) * 262, x = cos(a) * r, z = sin(a) * r; if (siteList.some(s => hypot(x - s.x, z - s.z) < s.r * .95) || pathDist(x, z) < 4 || RAIL.near(x, z).d < 5 || RUN.near(x, z).d < 10 || hypot(x + 4, z - 42) < 7) continue; const s = RR(.3, 1) ** 2 * 2 + .25; L.push([x, z, s]); if (s > .5) addSolid(x, z, s * .85, s * .8); }
  new Near(g, surf({snow: .5, grain: .8, cut: 1}), L.map(([x, z, s]) => { const M = new THREE.Matrix4().compose(V3(x, terrainH(x, z) - s * .12, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(RR(-.3, .3), R() * 6, RR(-.3, .3))), V3(s, s * RR(.7, 1.2), s)); return {x, z, mat: () => M}; }), 150); }

/* ───────── The great tree ───────── */
const tree = new THREE.Group(); tree.position.set(0, terrainH(0, 0) - .1, 0); scene.add(tree);
const TH = 21, TR = 6.4; addSolid(0, 0, 3.3);
{ const m = new THREE.Mesh(treeGeo(TH, TR, 27, 17, 3, 12), mLeaf); m.castShadow = m.receiveShadow = true; tree.add(m); }
const tierR = h => TR * (1 - clamp((h / TH - .1) / .84)) ** .82 * .86 + .55;
const tiers = [], TIERC = ['#ffb45e', '#ff6f5e', '#ffd98a', '#7fd0ff', '#ffa0c0', '#a6f0b0', '#fff0c8'];
for (let i = 0; i < 7; i++) {
  const n = floor(64 - i * 6.5), g = sph(.085, 8, 6), mat = new THREE.MeshBasicMaterial({color: 0x2a2f3c}), im = new THREE.InstancedMesh(g, mat, n), y0 = 2.3 + i * 2.45;
  for (let k = 0; k < n; k++) { const f = k / n, a = f * 2 * PI * 1.5 + i, y = y0 + f * 2.4, r = tierR(y) + .1; im.setMatrixAt(k, _m.makeTranslation(cos(a) * r, y - r * .22 + sin(k * 1.9) * .1, sin(a) * r)); im.setColorAt(k, col(k % 3 ? '#ffc070' : TIERC[i])); }
  const b = new THREE.InstancedMesh(sph(.2, 16, 12), new THREE.MeshStandardMaterial({color: 0xffffff, roughness: .22, metalness: .35, emissive: 0x000000}), 9); for (let k = 0; k < 9; k++) { const a = k / 9 * 6.283 + i * .7, y = y0 + .9 + sin(k * 2.3) * .5, r = tierR(y) + .02; b.setMatrixAt(k, _m.makeTranslation(cos(a) * r, y - r * .25 - .2, sin(a) * r)); b.setColorAt(k, col(['#c62d32', '#d9a441', '#e8e2da', '#2f7a57'][k % 4])); }
  const h = halo(i % 2 ? '#ffb070' : '#ffcf8a', 0, .16); h.position.y = y0 + 1; tree.add(im, b, h); tiers.push({mat, h, y: y0 + 1.2, on: 0, goal: 0, s: tierR(y0 + 1) * 4});
}
const star = new THREE.Mesh((() => { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i * PI / 5 + PI / 2, r = i % 2 ? .36 : .9; s[i ? 'lineTo' : 'moveTo'](cos(a) * r, sin(a) * r); } return new THREE.ExtrudeGeometry(s, {depth: .1, bevelEnabled: true, bevelSize: .06, bevelThickness: .14, bevelSegments: 2}).translate(0, 0, -.05); })(), new THREE.MeshStandardMaterial({color: 0xd9a441, metalness: .6, roughness: .3, emissive: 0xffb84a, emissiveIntensity: 0}));
star.position.y = TH * 1.035 + .5; star.castShadow = true; const starH = halo('#ffd58a', 0, .9); starH.position.copy(star.position); tree.add(star, starH);
const treeL = new THREE.PointLight(0xffb870, 0, 46, 1.7); treeL.position.set(0, 5, 8.5); tree.add(treeL);

/* ───────── Cabin ───────── */
const cabin = new THREE.Group(), CA = -.95; cabin.position.set(SITES.cabin.x, SITES.cabin.h, SITES.cabin.z); cabin.rotation.y = CA; scene.add(cabin);
const winMat = glow('#ffa64d', .05); let cabinHalo;
function buildCabin(cabin, winMat, LG = '#7a5236', LG2 = '#8d6342', DR = '#7d2f2a', real = false) { const bulbs = [], b = new Bag(), W = 7, D = 5.4, n = 9, r = .17;
  const run = (y, holes, len, f) => { let e = [[-len / 2, len / 2]]; for (const [c, w, lo, hi] of holes) if (y > lo && y < hi) e = e.flatMap(([a, q]) => [[a, min(q, c - w)], [max(a, c + w), q]].filter(s => s[1] - s[0] > .05)); for (const [a, q] of e) f((a + q) / 2, q - a); }, FH = real ? [[0, .64, 0, 2.2], [-2.3, .58, .9, 1.9], [2.3, .58, .9, 1.9]] : [[0, 1.095, 0, 2.15]], SH = real ? [[0, .56, .9, 1.7]] : [], wy = real ? 1.27 : 1.4;
  for (let i = 0; i < n; i++) { const y = r + i * r * 1.86, c = i % 2 ? LG : LG2; b.add(cyl(r, r, W + .7, 10), c, 0, y, -D / 2, 0, 0, PI / 2); for (const q of [-1, 1]) run(y + r * .9, SH, D + .7, (m, l) => b.add(cyl(r, r, l, 10), c, q * W / 2, y + r * .9, m, PI / 2)); run(y, FH, W + .7, (m, l) => b.add(cyl(r, r, l, 10), c, m, y, D / 2, 0, 0, PI / 2)); }
  const eave = n * r * 1.86 + .1, rise = 2.3, sl = hypot(D / 2 + .1, rise), ang = atan2(rise, D / 2 + .1);
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const f = i / 9, w2 = D * (1 - f) - .05; b.add(cyl(r, r, w2, 8), i % 2 ? LG : LG2, s * W / 2, eave + i * rise / 9 + .1, 0, PI / 2); }
  b.add(box(W + .5, .16, D + .4), '#5b3d29', 0, .02, 0); b.add(box(W + .3, .14, 2.2), '#6e4b33', 0, .1, D / 2 + 1.1);
  for (const x of [-3.4, -1.15, 1.15, 3.4]) b.add(cyl(.09, .1, 2.6, 8), '#6e4b33', x, 1.4, D / 2 + 2.05); b.add(cyl(.09, .09, W + .4, 8), '#6e4b33', 0, 2.62, D / 2 + 2.05, 0, 0, PI / 2);
  for (const x of [-2.3, 2.3]) b.add(cyl(.05, .05, 2.2, 6), '#6e4b33', x, .95, D / 2 + 2.05, 0, 0, PI / 2);
  if (real) { for (const q of [-1, 1]) b.add(box(.12, 2.15, .42), '#5b3d29', q * .68, 1.2, D / 2); b.add(box(1.48, .14, .42), '#5b3d29', 0, 2.3, D / 2); } else { b.add(rbox(1.15, 2.05, .12, .04), DR, 0, 1.15, D / 2 + .02); for (let i = -2; i < 3; i++) b.add(box(.02, 1.9, .14), '#5a1f1c', i * .22, 1.15, D / 2 + .03); b.add(sph(.05, 8, 8), '#d9a441', .42, 1.1, D / 2 + .12); }
  for (const x of [-2.3, 2.3]) { b.add(box(1.3, .1, .16), '#efe3cf', x, .82, D / 2 + .22); b.add(box(1.3, .1, .16), '#efe3cf', x, 1.95, D / 2 + .22); for (const k of [-.6, 0, .6]) b.add(box(k ? .1 : .05, 1.1, .16), '#efe3cf', x + k, 1.4, D / 2 + .22); b.add(box(1.1, .04, .15), '#efe3cf', x, 1.4, D / 2 + .22); }
  b.add(rbox(1.5, .09, .42, .03), '#8d6342', -2.3, .55, D / 2 + .7); for (const k of [-.6, .6]) b.add(box(.1, .4, .36), '#6e4b33', -2.3 + k, .33, D / 2 + .7);
  for (let i = 0; i < 13; i++) b.add(cyl(.1, .1, .5, 8), '#a87a50', 1.6 + (i % 5) * .22 + (floor(i / 5) % 2) * .1, .28 + floor(i / 5) * .19, D / 2 + .5, PI / 2);
  b.mesh(MAT.wood, cabin);
  const s = new Bag(), sb = (w, l) => { const g = rbox(w, .34, l, .16); return g; };
  s.add(sb(W + 1.3, sl + .85), '#eef3ff', 0, eave + rise / 2 + .08, D / 4 + .18, ang); s.add(sb(W + 1.3, sl + .85), '#eef3ff', 0, eave + rise / 2 + .08, -D / 4 - .18, -ang); s.add(cap(.2, W + .85), '#eef3ff', 0, eave + rise + .27, 0, 0, 0, PI / 2);
  s.add(sb(W + .9, 2.6), '#eef3ff', 0, 2.95, D / 2 + 1.35, .17); s.add(sph(1, 16, 10), '#eef3ff', 0, -.12, -D / 2 - (real ? 1.5 : .6), 0, 0, 0, 4.6, .7, 1.3); s.add(sph(1, 16, 10), '#eef3ff', W / 2 + (real ? 1.42 : .7), -.1, -.4, 0, 0, 0, 1.2, .75, 3); s.add(sph(1, 16, 10), '#eef3ff', -W / 2 - (real ? 1.42 : .7), -.1, -.2, 0, 0, 0, 1.2, .8, 3);
  s.mesh(MAT.snow, cabin);
  const CX = real ? 0 : 2, CZ = real ? -1.9 : -1, st = new Bag(); for (let i = 0; i < 10; i++) for (let k = 0; k < 4; k++) { const a = k * PI / 2 + (i % 2) * .4; st.add(rbox(.62, .4, .5, .09), ['#7b7680', '#8b8488', '#6a6670'][(i + k) % 3], CX + cos(a) * .28, 3.1 + i * .27, CZ + sin(a) * .28, 0, -a, 0); } st.add(rbox(1.25, .16, 1.25, .05), '#8b8488', CX, 5.85, CZ); st.mesh(MAT.stone, cabin);
  const pane = new THREE.Mesh(mergeGeometries([-2.3, 2.3].map(x => new THREE.PlaneGeometry(1.15, 1.1).translate(x, 1.4, D / 2 + (real ? .1 : .19))).concat([-1, 1].map(q => new THREE.PlaneGeometry(1.1, .9).rotateY(q * PI / 2).translate(q * (W / 2 + (real ? .1 : .2)), wy, 0)))), winMat); if (real) pane.renderOrder = 2; cabin.add(pane);
  for (const q of [-1, 1]) new Bag().add(box(.08, 1.1, .07), '#efe3cf').add(box(.08, .06, 1.2), '#efe3cf').add(box(.1, .1, 1.4), '#efe3cf', 0, .5).add(box(.1, .1, 1.4), '#efe3cf', 0, -.5).mesh(MAT.plain, cabin, q * (W / 2 + .22), wy, 0);
  const wr = new Bag(); for (let i = 0; i < 46; i++) { const a = i / 46 * 6.283 * 2; wr.add(cone(.05, .2, 5), i % 3 ? '#2c5a3a' : '#3f7350', cos(a) * RR(.24, .32), sin(a) * RR(.24, .32), RR(0, .06), RR(-.6, .6), RR(-.6, .6), a + RR(.6, 1.9)); } for (let i = 0; i < 9; i++) wr.add(sph(.035, 8, 6), '#d8342f', cos(i * 2.2) * .28, sin(i * 2.2) * .28, .1); wr.add(sph(.07, 8, 6), '#d8342f', -.07, -.3, .1, 0, 0, .4, 1.3, .8, .7).add(sph(.07, 8, 6), '#d8342f', .07, -.3, .1, 0, 0, -.4, 1.3, .8, .7); const DO = grp(cabin, 0, 0, 0); if (real) { DO.position.set(-.62, .17, D / 2); cabin.userData.door = DO; const db = new Bag().add(rbox(1.22, 2.05, .09, .03), DR, .62, 1.03, 0); for (let i = -2; i < 3; i++) db.add(box(.02, 1.92, .11), '#5a1f1c', .62 + i * .23, 1.03, 0); for (const y of [.35, 1.7]) db.add(rbox(1.1, .1, .12, .02), '#5a1f1c', .62, y, 0).add(rbox(.5, .05, .13, .01), '#2c3038', .28, y, 0); for (const q of [-1, 1]) db.add(sph(.05, 10, 8), '#d9a441', 1.12, .98, q * .09); db.mesh(MAT.plain, DO); } wr.mesh(MAT.plain, DO, real ? .62 : 0, real ? 1.5 : 1.7, real ? .1 : D / 2 + .16);
  const strand = (pts, sag) => { for (let j = 0; j < pts.length - 1; j++) { const [a, c] = [pts[j], pts[j + 1]], L = hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]), m = max(3, floor(L / .3)); for (let i = 0; i < m; i++) { const f = i / m; bulbs.push([lerp(a[0], c[0], f), lerp(a[1], c[1], f) - sin(f * PI) * sag, lerp(a[2], c[2], f)]); } } };
  strand([[-3.9, 2.58, 4.85], [-1.15, 2.58, 4.85], [1.15, 2.58, 4.85], [3.9, 2.58, 4.85]], .28); for (const x of [-4.1, 4.1]) strand([[x, eave - .25, 3.2], [x, eave + rise + .1, 0], [x, eave - .25, -3.2]], 0);
  const bm = new THREE.InstancedMesh(sph(.06, 8, 6), new THREE.MeshBasicMaterial({color: 0x20242e}), bulbs.length); bulbs.forEach((p, i) => { bm.setMatrixAt(i, _m.makeTranslation(...p)); bm.setColorAt(i, col(['#ffb45e', '#ff5f4e', '#ffd98a', '#7fe0a0', '#79c4ff'][i % 5])); }); cabin.add(bm); cabin.userData.bulbs = bm;
  const hl = halo('#ff9a45', 0, .3); hl.position.set(0, 1.5, D / 2 + .8); cabin.add(hl); return hl;
}
// real glass: clear in the middle, frosted at the edges, see-through from both sides
const glassMat = new THREE.ShaderMaterial({uniforms: G, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'varying vec2 v;varying vec3 w;void main(){v=uv;vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}', fragmentShader: NZ + 'uniform vec3 uAmb;varying vec2 v;varying vec3 w;void main(){float e=max(abs(v.x-.5),abs(v.y-.5))*2.;float n=fb(v*8.+w.xz);float fr=smoothstep(.72,1.3,e+n*.42+(1.-v.y)*.12);float f=.05+.12*pow(ns(v*3.+1.),2.);gl_FragColor=vec4(uAmb*1.1+vec3(.02,.03,.05),clamp(fr*.85+f,0.,.9));}'});
cabinHalo = buildCabin(cabin, glassMat, undefined, undefined, undefined, true);
const cabinL = new THREE.PointLight(0xff9a45, 0, 22, 1.8); cabinL.position.set(0, 1.9, 4); cabin.add(cabinL);
const HOUSES = [{x: cabin.position.x, z: cabin.position.z, a: CA, k: 1, open: 1}];
// walls, porch rails and furniture of the home cabin, in its own coordinates
const CABR = [[-3.9, 3.9, -3, -2.42], [-3.9, -3.22, -3, 2.95], [3.22, 3.9, -3, 2.95], [-3.9, -.62, 2.45, 2.95], [.62, 3.9, 2.45, 2.95], [-3.5, -1.05, 4.62, 4.88], [1.05, 3.5, 4.62, 4.88], [-3.1, -1.5, 3.15, 3.65], [1.45, 2.8, 2.95, 3.5], [-1.6, 1.6, -2.5, -1.5], [-3.25, -1.95, -2.4, -1.15], [-3.25, -1.72, -.05, 2.45], [.85, 1.9, -.72, .42], [1.75, 2.45, .67, 1.37], [2.05, 3.25, -2.5, -2.05]];
const cabOut = (o, rad) => { rad = min(rad, .2); let [x, z] = cabL(o.x, o.z), hit = 0; if (abs(x) > 4.3 || z < -3.4 || z > 5.3) return; for (let q = 0; q < 2; q++) for (const [a, b, c, d] of CABR) { const l = x - a + rad, r2 = b + rad - x, t = z - c + rad, u = d + rad - z; if (l <= 0 || r2 <= 0 || t <= 0 || u <= 0) continue; const m = min(l, r2, t, u); hit = 1; if (m === l) x = a - rad; else if (m === r2) x = b + rad; else if (m === t) z = c - rad; else z = d + rad; } if (hit) [o.x, o.z] = cabW(x, z); };
const boxOut = (o, rad) => { for (const H of HOUSES) if (abs(o.x - H.x) < 12 && abs(o.z - H.z) < 12) houseOut(o, rad, H); };
const houseOut = (o, rad, H, solid) => { // keep o outside the walls
  if (H.open && !solid) return cabOut(o, rad);
  const K = H.k, c = cos(H.a), s = sin(H.a), dx = o.x - H.x, dz = o.z - H.z; let lx = dx * c - dz * s, lz = dx * s + dz * c; const hx = 3.9 * K + rad, z0 = -3.1 * K - rad, z1 = (H.p ?? 4.75) * K + rad; if (abs(lx) > hx || lz < z0 || lz > z1) return;
  const d = [hx - lx, lx + hx, z1 - lz, lz - z0], m = min(...d); if (m === d[0]) lx = hx; else if (m === d[1]) lx = -hx; else if (m === d[2]) lz = z1; else lz = z0; o.x = H.x + lx * c + lz * s; o.z = H.z - lx * s + lz * c;
};

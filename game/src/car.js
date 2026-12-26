// Cars: one detailed base mesh reshaped into five body types, plus paint, liveries, wheels and parts
import * as THREE from 'three';
import { U, bytes, loadTex } from './gfx.js';
const S = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const FA = 1.4857, RA = -1.314;

export const MODELS = [
  { id: 'vanta', name: 'Vanta GT', cls: 'Supercar a motore centrale', hp: 640, kg: 1420, drv: 'RWD', top: 318, eng: 'V8', red: 8400, grip: 1.03, wr: .384, sx: 1, sy: 0, defs: { spoiler: 'none', color: '#d9a400', color2: '#0b0c0e' }, warp: p => p },
  { id: 'kestrel', name: 'Kestrel RS', cls: 'Hot hatch turbo', hp: 420, kg: 1240, drv: 'AWD', top: 272, eng: 'I4', red: 7600, grip: 1.0, wr: .36, sx: .95, sy: 0, defs: { spoiler: 'duck', color: '#c9ccd1', color2: '#c8102e' },
    warp: ([x, y, z]) => { const g = S(.74, 1.08, y); let Z = z > 1.6 ? 1.6 + (z - 1.6) * .74 : z < -1.42 ? -1.42 + (z + 1.42) * .5 : z; const rear = S(-.35, -1.55, z); return [x * .95 * (1 - g * .03), y + g * .20 + rear * S(.62, 1.0, y) * .12, Z - g * rear * .0]; } },
  { id: 'morrigan', name: 'Morrigan V8', cls: 'Muscle GT a trazione posteriore', hp: 710, kg: 1690, drv: 'RWD', top: 306, eng: 'V8X', red: 7000, grip: .96, wr: .39, sx: 1.02, sy: 0, defs: { spoiler: 'duck', color: '#5a0a0e', color2: '#111214', livery: 1, lcol: '#d8d4c8' },
    warp: ([x, y, z]) => { const g = S(.70, .98, y) * S(1.95, 1.2, z) * S(-1.75, -1.1, z); let Z = z - g * .36; if (z > 1.62) Z = z + (z - 1.62) * .32; const hood = S(.52, .74, y) * S(.55, 1.2, z) * S(2.4, 1.7, z); return [x * 1.02, y + g * .07 + hood * .075 + S(-1.2, -1.9, z) * S(.6, .95, y) * .03, Z]; } },
  { id: 'talus', name: 'Talus XR', cls: 'Rally rialzata a trazione integrale', hp: 520, kg: 1480, drv: 'AWD', top: 264, eng: 'I6', red: 7400, grip: 1.06, wr: .425, sx: 1.05, sy: .10, defs: { spoiler: 'gt', roofbar: 1, color: '#1f4e5f', color2: '#e8e4da', livery: 3, lcol: '#ff7a1a' },
    warp: ([x, y, z]) => { const g = S(.74, 1.08, y); let Z = z > 1.62 ? 1.62 + (z - 1.62) * .72 : z < -1.45 ? -1.45 + (z + 1.45) * .75 : z; return [x * (1 + .05 * S(.8, .4, y)), y + .10 + g * .13 + S(-.5, -1.6, z) * S(.6, 1, y) * .04, Z]; } },
  { id: 'aether', name: 'Aether LM', cls: 'Prototipo coda lunga', hp: 900, kg: 1180, drv: 'RWD', top: 352, eng: 'V10', red: 9400, grip: 1.14, wr: .384, sx: 1.05, sy: 0, defs: { spoiler: 'lm', splitter: 1, diffuser: 1, color: '#e9eaec', color2: '#0a0b0d', livery: 2, lcol: '#0b57d0', num: '07' },
    warp: ([x, y, z]) => { const g = S(.72, 1.1, y); let Z = z < -1.42 ? -1.42 + (z + 1.42) * 1.95 : z > 1.62 ? 1.62 + (z - 1.62) * 1.14 : z; return [x * (1 + .05 * S(.95, .6, y)) * (1 - g * .05), y - g * .055 - S(-1.5, -1.95, z) * S(.6, 1, y) * .05, Z]; } }
];
export const FINISH = ['Lucida', 'Metallizzata', 'Perlata', 'Satinata', 'Opaca', 'Cromata', 'Camaleonte', 'Carbonio'];
export const LIVERIES = ['Nessuna', 'Doppia striscia', 'Taglio laterale', 'Sfumata', 'Digitale', 'Lampo', 'Tricolore'];
export const RIMS = ['Turbina', 'Cinque razze', 'Mesh', 'Multirazza', 'Disco aero', 'Y doppia'];
export const SPOILERS = { none: 'Nessuno', duck: 'Ducktail', gt: 'Ala GT', swan: 'Collo di cigno', lm: 'Le Mans + pinna' };
export const DEF = { fin: 1, livery: 0, lcol: '#f2f2f2', num: '', wear: 0, rim: 0, rimCol: '#15161a', rimFin: 1, rimSize: 1, cal: '#c8102e', tint: .55, spoiler: 'none', splitter: 0, skirts: 0, diffuser: 0, scoop: 0, roofbar: 0, canards: 0, carbon: 0, exhaust: 1, neon: 0, neonCol: '#22c8ff', head: '#dbe8ff', int: '#7a0d12', ride: 0, camber: 0, plate: 'WETLINE', eng: 0, tyre: 1, brk: 1, wgt: 0, nos: 1, gear: 0, bal: .5 };

let raw, tex = {}, shared, cache = {};
const srgb = h => new THREE.Color(h);
export async function initCars() {
  const b = bytes('car.bin').buffer, hl = new DataView(b).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, hl))), o = 4 + hl; raw = {};
  for (const k in H) { const h = H[k], P = new Int16Array(b, o + h.p, h.n * 3), N = new Int8Array(b, o + h.N, h.n * 3); raw[k] = { n: h.n, p: Float32Array.from(P, v => v / 32767 * 3), N: Float32Array.from(N, v => v / 127), u: h.u >= 0 ? new Float32Array(b, o + h.u, h.n * 2) : null, c: h.c >= 0 ? new Uint8Array(b, o + h.c, h.n * 4) : null, x: h.w == 16 ? new Uint16Array(b, o + h.x, h.i) : new Uint32Array(b, o + h.x, h.i) }; }
  { const c = document.createElement('canvas'); c.width = c.height = 1024; const x = c.getContext('2d'); x.fillStyle = '#1b1b1c'; x.fillRect(0, 0, 1024, 1024); x.fillStyle = '#d9d9d4'; x.font = 'italic 800 46px "Barlow Condensed"'; x.textAlign = 'center'; x.textBaseline = 'middle'; for (const [a0, t] of [[Math.PI, 'WETLINE'], [0, 'WETLINE']]) [...t].forEach((ch, i) => { const a = a0 + (i - 3) * .058; x.save(); x.translate(512 + Math.cos(a) * 474, 512 + Math.sin(a) * 474); x.rotate(a + Math.PI / 2); x.fillText(ch, 0, 0); x.restore(); }); tex.sideC = new THREE.CanvasTexture(c); tex.sideC.flipY = false; tex.sideC.colorSpace = THREE.SRGBColorSpace; tex.sideC.anisotropy = 8; } tex.sideN = await loadTex('Tireside_N.jpg', 'image/jpeg'); tex.treadN = await loadTex('Tiretread_N.webp', 'image/webp'); tex.treadN.repeat.set(1, 4); tex.carb = await loadTex('Carbon.png', 'image/png', true); tex.carb.repeat.set(9, 9);
  // brushed + drilled disc
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'); x.fillStyle = '#5c5f63'; x.fillRect(0, 0, 512, 512); for (let r = 40; r < 256; r += 1) { x.strokeStyle = `rgba(${Math.random() > .5 ? '255,255,255' : '0,0,0'},.10)`; x.beginPath(); x.arc(256, 256, r, 0, 7); x.stroke(); } x.fillStyle = '#141416'; for (let i = 0; i < 28; i++) for (const r of [160, 190, 222]) { const a = i / 28 * 6.283 + r * .012; x.beginPath(); x.arc(256 + Math.cos(a) * r, 256 + Math.sin(a) * r, 5, 0, 7); x.fill(); } x.beginPath(); x.arc(256, 256, 120, 0, 7); x.fillStyle = '#2a2b2e'; x.fill(); tex.disc = new THREE.CanvasTexture(c); tex.disc.colorSpace = THREE.SRGBColorSpace;
  const std = o => new THREE.MeshStandardMaterial(o);
  shared = {
    misc: patchRough(std({ vertexColors: true, metalness: .1, side: THREE.DoubleSide })), mirror: std({ color: '#cfd6de', metalness: 1, roughness: .04 }), tire: std({ map: tex.sideC, normalMap: tex.sideN, roughness: .62, color: '#bbb' }), tread: std({ color: '#0d0d0e', normalMap: tex.treadN, roughness: .7 }), disc: std({ map: tex.disc, metalness: .85, roughness: .38 }), dark: std({ color: '#08080a', roughness: .5, side: THREE.DoubleSide }), metal: std({ color: '#b9bcc2', metalness: 1, roughness: .22 }), hot: std({ color: '#1a1a1c', metalness: 1, roughness: .35 }), dash: new THREE.MeshBasicMaterial({ color: new THREE.Color(.05, .012, .002) }),
    carbon: new THREE.MeshPhysicalMaterial({ map: tex.carb, color: '#4a4a4e', roughness: .55, metalness: .1, clearcoat: .45, clearcoatRoughness: .12, side: THREE.DoubleSide }) };
}
function patchRough(m) { m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vRg;attribute float aRg;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRg=aRg;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vRg;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=max(vRg,.25);'); }; return m; }

function geoOf(name, warp) {
  const r = raw[name], p = new Float32Array(r.p.length), N = new Float32Array(r.N.length), e = .004;
  if (warp) for (let i = 0; i < r.n; i++) { const a = [r.p[i * 3], r.p[i * 3 + 1], r.p[i * 3 + 2]], q = warp(a), n = [r.N[i * 3], r.N[i * 3 + 1], r.N[i * 3 + 2]]; p.set(q, i * 3);
    // normals through the inverse-transpose Jacobian
    const X = warp([a[0] + e, a[1], a[2]]), Y = warp([a[0], a[1] + e, a[2]]), Z = warp([a[0], a[1], a[2] + e]); const A = X.map((v, k) => (v - q[k]) / e), B = Y.map((v, k) => (v - q[k]) / e), C = Z.map((v, k) => (v - q[k]) / e);
    const cr = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], a1 = cr(B, C), a2 = cr(C, A), a3 = cr(A, B); let o = [0, 1, 2].map(k => a1[k] * n[0] + a2[k] * n[1] + a3[k] * n[2]); const l = Math.hypot(...o) || 1; N.set(o.map(v => v / l), i * 3); }
  else { p.set(r.p); N.set(r.N); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); if (r.u) g.setAttribute('uv', new THREE.BufferAttribute(r.u, 2));
  if (r.c) { const c = new Float32Array(r.n * 3), q = new Float32Array(r.n); for (let i = 0; i < r.n; i++) { for (let j = 0; j < 3; j++) c[i * 3 + j] = (r.c[i * 4 + j] / 255) ** 2; q[i] = r.c[i * 4 + 3] / 255; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('aRg', new THREE.BufferAttribute(q, 1)); }
  if (/^p[12]/.test(name)) g.setAttribute('aR', new THREE.BufferAttribute(r.p, 3)); g.setIndex(new THREE.BufferAttribute(r.x, 1)); return g;
}
const G = (m, name) => { const k = m.id + name; return cache[k] ||= geoOf(name, m.warp); };
const G0 = name => cache['_' + name] ||= geoOf(name);

// paint: flakes, colour shift, livery masks, rain beads, scratches, rust
function paintMat() {
  const u = { cB: { value: new THREE.Color() }, cL: { value: new THREE.Color() }, uK: { value: new THREE.Vector4() }, uNum: { value: null }, uHasN: { value: 0 }, uWear: { value: 0 }, uDrop: { value: 0 }, uFlk: { value: 0 }, uCam: { value: 0 }, uCb: { value: 0 }, uN: U.uNoise, uT: U.uTime, uCT: { value: tex.carb }, uDet: { value: 0 }, uBrk: { value: 0 }, uNm: { value: null }, uKeep: { value: 0 } };
  const m = new THREE.MeshPhysicalMaterial({ side: THREE.DoubleSide, clearcoat: 1, clearcoatRoughness: .03 }); m.u = u;
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO,vON,vR;attribute vec3 aR;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;vON=normal;vR=aR;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vO,vON,vR; uniform vec3 cB,cL; uniform float uDet,uBrk; uniform sampler2D uNm; float gIn=0.; vec3 gEm=vec3(0.); vec2 gTilt=vec2(0.);
float rb(vec2 p,vec2 b,float r){ vec2 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
float hex(vec2 p){ p*=vec2(1.,1.1547); vec2 a=fract(p)-.5,b=fract(p+.5)-.5; vec2 g=dot(a,a)<dot(b,b)?a:b; g=abs(g); return max(g.x*.866+g.y*.5,g.y); }
float ln(float d,float w,float e){ return smoothstep(w+e,w,abs(d)); }
 uniform vec4 uK; uniform sampler2D uNum,uN,uCT; uniform float uHasN,uWear,uDrop,uFlk,uCam,uCb,uT; float gWear=0.; float gRust=0.;
vec4 tri(float k){ vec3 w=pow(abs(vON),vec3(4.)); w/=w.x+w.y+w.z; return texture2D(uN,vO.zy*k)*w.x+texture2D(uN,vO.xz*k)*w.y+texture2D(uN,vO.xy*k)*w.z; }`)
      .replace('#include <color_fragment>', `vec3 O=vO; float ax=abs(O.x), L=uK.x, mk=0.; float e=fwidth(O.x)+fwidth(O.z)+fwidth(O.y);
 if(L>.5&&L<1.5) mk=smoothstep(.07-e,.07+e,ax)*smoothstep(.27+e,.27-e,ax)*step(.0,vON.y+.35);
 else if(L<2.5&&L>1.5){ float d=O.y-(.56+.16*O.z*.6+.05*sin(O.z*2.)); mk=smoothstep(e,-e,d); float d2=d-.035; mk=max(mk,smoothstep(.012+e,.012,abs(d2-.02))); }
 else if(L<3.5&&L>2.5) mk=smoothstep(.6,-1.5,O.z+.6*(tri(.9).r-.5));
 else if(L<4.5&&L>3.5){ vec2 c=floor(vec2(O.z,O.y+ax*.5)*9.); mk=step(.52,fract(sin(dot(c,vec2(12.9,78.2)))*43758.5))*step(fract(sin(dot(floor(c/3.),vec2(39.3,11.1)))*4375.5),.62); }
 else if(L<5.5&&L>4.5){ float z=O.z*.9, tr=abs(fract(z)-.5)*.34; float d=abs(O.y-.60-tr+.08)-.055*(1.-abs(O.z)*.35); mk=smoothstep(e,-e,d); }
 vec3 liv=cL; if(L>5.5){ float w=O.x+.0; mk=smoothstep(.24+e,.24,ax)*step(0.,vON.y+.35); liv=w>.08?vec3(.0,.22,.07):w>-.08?vec3(.8):vec3(.55,.01,.02); }
 diffuseColor.rgb=mix(diffuseColor.rgb,liv,mk);
 if(uHasN>.5&&abs(vON.x)>.35){ vec2 q=vec2((O.z+.12)*sign(O.x),O.y-.56-uK.w)/vec2(.62,.42); vec2 nuv=vec2(.5)+vec2(-q.x,q.y); vec4 nt=texture2D(uNum,clamp(nuv,0.,1.)); float inn=step(abs(q.x),.5)*step(abs(q.y),.5); diffuseColor.rgb=mix(diffuseColor.rgb,nt.rgb,nt.a*inn); }
 vec3 Vv=normalize(vViewPosition); float nv=abs(dot(normalize(vNormal),Vv)); if(uCam>.5) diffuseColor.rgb=mix(cB,diffuseColor.rgb,smoothstep(.25,.85,nv));
 if(uCb>.5) diffuseColor.rgb=texture2D(uCT,vec2(O.z,O.y+O.x)*9.).rgb*.5;
 if(uDet>.5){ vec3 R=vR; float ax=abs(R.x), fr=step(1.75,R.z)*smoothstep(.05,.25,vON.z), re=step(R.z,-1.45)*smoothstep(.05,.2,-vON.z); float e1=fwidth(R.x)+fwidth(R.y); vec2 q=vec2(ax,R.y); float sd=1.; float md=uDet;
  if(fr>0.){ vec2 k=q; if(md<1.5){ k.x+=(R.y-.38)*.35; sd=rb(k-vec2(.72,.385),vec2(.17,.095),.03); sd=min(sd,rb(q-vec2(0.,.27),vec2(.40,.045),.02)); }
   else if(md<2.5){ k.x+=(R.y-.36)*.5; sd=rb(k-vec2(0.,.355),vec2(.50,.115),.05); sd=min(sd,rb(q-vec2(.80,.36),vec2(.10,.055),.02)); }
   else if(md<3.5){ k.x-=(R.y-.50)*.6; sd=rb(k-vec2(0.,.505),vec2(.56,.062),.02); sd=min(sd,rb(q-vec2(0.,.30),vec2(.52,.07),.03)); sd=min(sd,rb(q-vec2(.80,.31),vec2(.09,.05),.02)); }
   else if(md<4.5){ k.x+=(R.y-.36)*.25; sd=rb(k-vec2(0.,.345),vec2(.46,.10),.02); sd=min(sd,rb(q-vec2(0.,.52),vec2(.24,.030),.015)); sd=min(sd,length(q-vec2(.72,.39))-.062); }
   else { k.x+=(R.y-.40)*.8; sd=rb(k-vec2(.62,.39),vec2(.27,.125),.03); sd=min(sd,rb(q-vec2(0.,.255),vec2(.32,.05),.02)); } sd=mix(1.,sd,fr); }
  if(re>0.){ float s2=md<1.5?rb(q-vec2(0.,.735),vec2(.66,.060),.03):md<2.5?rb(q-vec2(0.,.74),vec2(.58,.035),.03):md<3.5?rb(q-vec2(0.,.745),vec2(.74,.062),.012):md<4.5?rb(q-vec2(0.,.74),vec2(.62,.045),.02):rb(q-vec2(0.,.70),vec2(.78,.10),.04); sd=min(sd,mix(1.,s2,re)); }
  float sid=smoothstep(.55,.8,abs(vON.x))*step(.8,ax); if(sid>0.&&(md<1.5||(md>2.5&&md<3.5)||md>4.5)){ vec2 w=vec2(R.z-.90+(R.y-.62)*.7,R.y-.62); sd=min(sd,mix(1.,rb(w,vec2(.055,.10),.02),step(.01,sid))); }
  float inn=smoothstep(e1*.7,-e1*.7,sd); gIn=inn; float dp=clamp(-sd/.022,0.,1.); vec2 hp=(sid>.5?vec2(R.z,R.y):vec2(R.x,R.y)); float cs=md>1.5&&md<2.5?22.:30.; hp-= normalize(vViewPosition).xy*.012; float hx; if(md>2.5&&md<3.5&&R.z>0.){ hx=smoothstep(.30,.42,abs(fract(hp.y*30.)-.5)); } else hx=smoothstep(.40,.46,hex(hp*cs)); float ff=smoothstep(.014,.004,e1); hx=mix(.25,hx,ff);
  vec3 gc=mix(vec3(.0006),vec3(.10,.103,.11),hx)*(.35+.65*smoothstep(-.09,.0,sd)); gc=mix(vec3(.010,.011,.012),gc,smoothstep(.25,.75,dp)); diffuseColor.rgb=mix(diffuseColor.rgb,gc,inn);
  if(md>3.5&&md<4.5&&fr>.5){ float l=length(q-vec2(.72,.39)); gEm+=vec3(1.,.72,.3)*3.*smoothstep(.040,.030,l)*(.6+.4*step(.5,fract(R.x*70.))); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.4),ln(l-.050,.004,e1)); }
  if(md<1.5&&fr>.5) gEm+=vec3(.75,.88,1.)*4.5*smoothstep(e1,-e1,rb(vec2(q.x+(R.y-.38)*.35,q.y)-vec2(.895,.40),vec2(.006,.075),.004));
  if(re>.5){ float lw=md<2.5?.66:md<3.5?.70:md<4.5?.60:.74; float ly=md>4.5?.775:.755; float bar=smoothstep(e1*.8,-e1*.8,rb(q-vec2(0.,ly),vec2(lw*.93,.0065),.004)); if(md>2.5&&md<3.5) bar=smoothstep(e1*.8,-e1*.8,rb(vec2(abs(q.x-.52),q.y)-vec2(.0,.745),vec2(.17,.034),.01))*step(.25,fract(q.x*17.)); gEm+=vec3(1.,.035,.02)*bar*mix(2.6,11.,uBrk);
   vec2 nu=vec2(-R.x/.62+.5,(R.y-.625)/.085+.5); if(nu.x>0.&&nu.x<1.&&nu.y>0.&&nu.y<1.){ float t=texture2D(uNm,nu).r; diffuseColor.rgb=mix(diffuseColor.rgb,dot(diffuseColor.rgb,vec3(.3,.6,.1))>.22?vec3(.012):vec3(.6),t); } }
  // shut lines, fuel cap, front badge
  float up=smoothstep(.45,.7,vON.y), g=0.; g=max(g,up*step(1.02,R.z)*step(R.z,2.12)*ln(ax-(.76-.13*(R.z-1.)),.0022,e1)); g=max(g,step(1.9,R.z)*up*step(ax,.63)*ln(R.z-2.12,.0024,fwidth(R.z)));
  g=max(g,step(.75,ax)*step(1.75,R.z)*(1.-up)*ln(R.y-.555-.05*(R.z-2.),.0022,fwidth(R.y))); g=max(g,re*ln(R.y-.565,.0024,fwidth(R.y))*(1.-inn)); if(R.x>.6&&R.z<-.55&&R.z>-1.1) g=max(g,ln(rb(vec2(R.z+.83,R.y-.80),vec2(.075,.06),.03),.0018,fwidth(R.z)+fwidth(R.y)));
  diffuseColor.rgb*=1.-.88*g*(1.-inn); gIn=max(gIn,g*.8); if(fr>.5||up>.5){ float bd=length(vec2(R.x,(R.z-2.19)*1.3)); if(R.z>2.1&&up>.2&&bd<.032){ float rg=smoothstep(.032,.029,bd); float tri2=step(abs(R.x)*1.6,.021-(2.205-R.z)*.6)*step(2.172,R.z); diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.02),vec3(.75),max(tri2,smoothstep(.024,.027,bd))),rg); } } }
 if(uWear>0.){ vec4 a=tri(.45), b=tri(2.3); vec4 st=texture2D(uN,vec2(O.z*.35+O.y*.1,O.y*5.+O.x*3.)); float low=smoothstep(.75,.15,O.y); gWear=smoothstep(1.02-uWear*.55-low*.10,1.06-uWear*.50,a.r*.55+b.g*.45+.22*low); gRust=gWear*smoothstep(.42,.6,b.r+uWear*.12); float scr=smoothstep(.985-uWear*.03,.995,st.g*.5+.5*b.r+.18*uWear)*uWear; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.33,.32,.31),max(scr*.8,gWear*.7)); diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.20,.065,.02),vec3(.09,.03,.015),b.g),gRust); diffuseColor.rgb*=1.-.45*uWear*low*a.g; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(roughness,.85,max(max(gWear*.7,gRust),gIn*.62));').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=metalness*(1.-max(gRust,gIn));').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=gEm;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
 if(uFlk>0.){ vec3 f=vec3(texture2D(uN,vO.zy*7.).a,texture2D(uN,vO.xz*7.+.3).a,texture2D(uN,vO.xy*7.+.6).a)-.5; float fd=smoothstep(.02,.004,fwidth(vO.z)+fwidth(vO.x)+fwidth(vO.y)); normal=normalize(normal+f*uFlk*fd); }`)
      .replace('#include <clearcoat_normal_fragment_maps>', `#include <clearcoat_normal_fragment_maps>
#ifdef USE_CLEARCOAT
 if(uDrop>0.){ float fd=smoothstep(.018,.003,fwidth(vO.z)+fwidth(vO.x)+fwidth(vO.y)); vec3 w=abs(vON); vec2 q=(w.y>w.x&&w.y>w.z?vO.xz:w.x>w.z?vO.zy:vO.xy)*46.; vec2 id=floor(q); vec3 r=fract(sin(vec3(dot(id,vec2(127.1,311.7)),dot(id,vec2(269.5,183.3)),dot(id,vec2(419.2,371.9))))*43758.5); vec2 d=fract(q)-.5-(r.xy-.5)*.45; float R=.12+.24*r.z; float l=length(d); float m=smoothstep(R,R*.7,l)*step(.35,fract(r.x*7.)); clearcoatNormal=normalize(clearcoatNormal+vec3(d.x,d.y,0.)*m*3.2*uDrop*fd); }
#endif`)
      .replace('material.clearcoat = clearcoat;', 'material.clearcoat = clearcoat;'); 
    s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat*=1.-max(max(gWear*.8,gRust),gIn*.9);\n#endif\nmaterial.specularColor*=1.-gIn*.8;material.specularF90*=1.-gIn*.85;'); };
  return m;
}

// ---------- wheels ----------
function rimGeo(style) {
  const k = 'rim' + style; if (cache[k]) return cache[k]; const parts = [], add = (g, m) => { g = g.index ? g.toNonIndexed() : g; if (m) g.applyMatrix4(m); g.deleteAttribute('uv'); parts.push(g); }; const E = (x, y, z) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(x, y, z));
  const lathe = pts => { const g = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), 56); g.rotateZ(-Math.PI / 2); return g; };
  add(lathe([[.270, -.13], [.262, -.12], [.252, -.03], [.256, .06], [.268, .105], [.285, .118], [.300, .124], [.303, .132], [.296, .138], [.280, .134], [.264, .118]]));
  add(lathe([[0, .080], [.030, .080], [.046, .074], [.058, .055], [.062, .02], [.05, .0]]));
  const spoke = (w0, w1, dep, a, x0 = .072, x1 = .118, twist = 0, r0 = .04, r1 = .272) => { const n = 7, P = [], q = (r, u, t) => { const c = Math.cos(a + t), s = Math.sin(a + t); return [r * c - u * s, r * s + u * c]; }; const ring = i => { const f = i / n, r = r0 + (r1 - r0) * f, w = (w0 + (w1 - w0) * f) / 2, x = x0 + (x1 - x0) * f * f - .022 * Math.sin(f * 3.1), t = twist * f; const A = q(r, -w, t), B = q(r, w, t), a2 = q(r, -w * .55, t), b2 = q(r, w * .55, t); return [[x - dep, ...A], [x - .006, ...A], [x, ...a2], [x, ...b2], [x - .006, ...B], [x - dep, ...B]]; };
    for (let i = 0; i < n; i++) { const R = ring(i), T = ring(i + 1); for (let j = 0; j < 6; j++) { const l = (j + 1) % 6; P.push(...R[j], ...T[j], ...R[l], ...R[l], ...T[j], ...T[l]); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); add(g); };
  const PI2 = Math.PI * 2;
  if (style == 1) for (let i = 0; i < 5; i++) spoke(.075, .10, .045, i / 5 * PI2); if (style == 2) for (let i = 0; i < 12; i++) { spoke(.016, .016, .03, i / 12 * PI2, .07, .116, .30); spoke(.016, .016, .03, i / 12 * PI2, .07, .116, -.30); }
  if (style == 3) for (let i = 0; i < 10; i++) spoke(.026, .034, .04, i / 10 * PI2, .07, .12); if (style == 4) { add(lathe([[.05, .078], [.12, .088], [.20, .100], [.262, .112]])); for (let i = 0; i < 7; i++) spoke(.018, .10, .02, i / 7 * PI2, .080, .122, .18); }
  if (style == 5) for (let i = 0; i < 7; i++) { const a = i / 7 * PI2; spoke(.036, .034, .04, a, .072, .098, 0, .04, .165); spoke(.026, .022, .035, a, .097, .12, .19, .155, .272); spoke(.026, .022, .035, a, .097, .12, -.19, .155, .272); }
  for (let i = 0; i < 5; i++) { const a = i / 5 * PI2 + .3; add(new THREE.CylinderGeometry(.007, .007, .02, 6), new THREE.Matrix4().makeTranslation(.076, Math.cos(a) * .040, Math.sin(a) * .040).multiply(E(0, 0, Math.PI / 2))); }
  const P = [], N = []; for (const g of parts) { P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); return cache[k] = g;
}
const FO = (() => { const o = new THREE.Vector3(0, .369, -.929).normalize(); return o; })();

const numCache = {};
function numTex(t) { if (numCache[t]) return numCache[t]; const c = document.createElement('canvas'); c.width = 512; c.height = 340; const x = c.getContext('2d'); x.font = 'italic 800 330px "Barlow Condensed",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 26; x.strokeStyle = '#0a0a0a'; x.lineJoin = 'round'; x.strokeText(t, 256, 185); x.fillStyle = '#f4f4f0'; x.fillText(t, 256, 185); const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; return numCache[t] = tx; }
function nameTex(t) { if (numCache['n' + t]) return numCache['n' + t]; const c = document.createElement('canvas'); c.width = 768; c.height = 105; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 768, 105); x.fillStyle = '#fff'; x.font = 'italic 800 78px "Barlow Condensed",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; try { x.letterSpacing = '16px'; } catch (e) {} x.fillText(t.toUpperCase(), 384, 56); const tx = new THREE.CanvasTexture(c); tx.anisotropy = 8; return numCache['n' + t] = tx; }
function plateTex(t) { const c = document.createElement('canvas'); c.width = 512; c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#e9e8e2'; x.fillRect(0, 0, 512, 128); x.fillStyle = '#1c3f94'; x.fillRect(0, 0, 44, 128); x.fillStyle = '#111'; x.font = '700 104px "Barlow Condensed",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, 280, 70, 440); const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; return tx; }
const glowTex = (() => { let t; return () => { if (t) return t; const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.15, 'rgba(255,255,255,.35)'); g.addColorStop(.5, 'rgba(255,255,255,.06)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return t = new THREE.CanvasTexture(c); }; })();
export const addBlend = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, depthWrite: false, transparent: true };

export class Car {
  constructor(mid, cfg, lo = false) {
    this.lo = lo; this.g = new THREE.Group(); this.body = new THREE.Group(); this.g.add(this.body); this.wheels = []; this.x = this.z = this.yaw = 0; this.spin = 0;
    this.p1 = paintMat(); this.p2 = paintMat(); this.mRim = new THREE.MeshPhysicalMaterial({ side: THREE.DoubleSide }); this.mCal = new THREE.MeshPhysicalMaterial({ clearcoat: 1, roughness: .4 }); this.mGl = new THREE.MeshPhysicalMaterial({ color: '#05070a', roughness: .02, metalness: 0, transparent: true, opacity: .5, side: THREE.DoubleSide, specularIntensity: 1, ior: 1.6 }); this.mInt = new THREE.MeshStandardMaterial({ roughness: .55, side: THREE.DoubleSide });
    const em = c => new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide }); this.mHead = em(0xffffff); this.mTail = em(0xff0000); this.mSig = em(0xff8800); this.mRev = em(0xffffff); this.brake = 0; this.set(mid, cfg);
  }
  set(mid, cfg) {
    const M = this.M = MODELS.find(m => m.id == mid) || MODELS[0], c = this.cfg = { ...DEF, ...M.defs, ...cfg }, lo = this.lo ? '_lo' : ''; this.sw = null; this.apply(); this.body.clear(); this.g.children.slice().forEach(o => o !== this.body && this.g.remove(o)); this.wheels = [];
    const add = (geo, mat, par = this.body) => { const m = new THREE.Mesh(geo, mat); par.add(m); return m; }, W = M.warp;
    if (M.imp) return this.setImp(M.imp, add);
    add(G(M, 'p1' + lo), c.carbon == 2 ? shared.carbon : this.p1); add(G(M, 'p2' + lo), c.carbon >= 1 ? shared.carbon : this.p2); add(G(M, 'misc' + lo), shared.misc); add(G(M, 'mirror' + lo), shared.mirror); add(G(M, 'head' + lo), this.mHead); add(G(M, 'tail' + lo), this.mTail); add(G(M, 'sig' + lo), this.mSig);
    if (!this.lo) { add(G(M, 'int3'), this.mInt); add(G(M, 'dash'), shared.dash); // steering wheel on its own pivot
      const pv = W([0, .55127, 1.16254]); const g = cache[M.id + 'st'] ||= G(M, 'steer').clone().translate(-pv[0], -pv[1], -pv[2]); this.sw = add(g, shared.misc); this.sw.position.set(...pv); }
    this.glass = add(G(M, 'glass' + lo), this.mGl); this.glass.renderOrder = 5;
    // parts
    const at = (x, y, z) => W([x, y, z]), box = (w, h, d, x, y, z, mat, ry = 0, rx = 0, rz = 0) => { const m = add(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); return m; }, cb = shared.carbon, dk = shared.dark;
    const wing = (sp, ch, y, z, a = .12) => { const sh = new THREE.Shape(); sh.moveTo(ch / 2, 0); sh.bezierCurveTo(ch * .4, -.035, -ch * .2, -.03, -ch / 2, .018); sh.bezierCurveTo(-ch * .2, .012, ch * .3, .022, ch / 2, 0); const g = new THREE.ExtrudeGeometry(sh, { depth: sp, bevelEnabled: false, steps: 1, curveSegments: 10 }); g.translate(0, 0, -sp / 2); g.rotateY(-Math.PI / 2); const m = add(g, cb); m.position.set(0, y, z); m.rotation.x = a; return m; };
    const tz = W([0, .95, -1.75])[2], ty = W([0, .95, -1.6])[1], sp = c.spoiler;
    if (sp == 'duck') { wing(1.52, .30, ty + .045, tz + .08, .30); wing(1.50, .22, ty + .01, tz + .13, .16); }
    if (sp == 'gt' || sp == 'swan') { const h = sp == 'gt' ? .21 : .27; wing(1.62, .30, ty + h, tz + .02, .14); wing(1.60, .10, ty + h + .055, tz - .15, .55); for (const s of [-1, 1]) { box(.012, .16, .36, s * .815, ty + h, tz - .01, cb); if (sp == 'gt') box(.022, h + .06, .13, s * .48, ty + h / 2 - .03, tz + .06, dk, 0, -.18); else { box(.018, .10, .20, s * .48, ty + h + .05, tz + .10, dk, 0, .5); box(.018, h + .08, .09, s * .48, ty + h / 2, tz + .20, dk, 0, .10); } } }
    if (sp == 'lm') { wing(1.80, .32, ty + .17, tz - .06, .12); for (const s of [-1, 1]) { box(.018, .22, .44, s * .905, ty + .11, tz - .05, cb); box(.02, .20, .14, s * .42, ty + .07, tz, dk); } const f = new THREE.Shape(), a = at(0, 1.12, -.35), b = [0, ty, tz]; f.moveTo(a[2], a[1] - .02); f.lineTo(b[2] - .1, a[1] + .10); f.lineTo(b[2] - .1, b[1] - .03); f.lineTo(a[2], a[1] - .14); const g = new THREE.ExtrudeGeometry(f, { depth: .014, bevelEnabled: false }); g.rotateY(-Math.PI / 2); g.translate(.007, 0, 0); add(g, this.p1); }
    const fz = at(0, .15, 2.38)[2], lift = M.sy, wx = 1.06 * M.sx;
    if (c.splitter) { const s = new THREE.Shape(); s.moveTo(-wx, 0); s.lineTo(-wx * .96, .50); s.quadraticCurveTo(0, .78, wx * .96, .50); s.lineTo(wx, 0); const g = new THREE.ExtrudeGeometry(s, { depth: .02, bevelEnabled: false, curveSegments: 16 }); g.rotateX(Math.PI / 2); const m = add(g, cb); m.position.set(0, .125 + lift, fz - .60); for (const k of [-1, 1]) { const r = add(new THREE.CylinderGeometry(.006, .006, .2, 6), shared.metal); r.position.set(k * .42, .20 + lift, fz + .02); r.rotation.x = .5; } }
    if (c.skirts) for (const k of [-1, 1]) { box(.13, .025, 1.95, k * (wx + .02), .135 + lift, -.08, cb); box(.015, .09, .32, k * (wx + .08), .17 + lift, -.86, cb); }
    if (c.diffuser) { const z = at(0, .2, -1.9)[2]; box(1.35, .02, .5, 0, .20 + lift, z + .08, cb, 0, .22); for (let i = -3; i <= 3; i++) box(.012, .15, .46, i * .19, .20 + lift, z + .06, cb); }
    if (c.scoop) { const y = at(0, 1.13, -.1)[1], z = at(0, 1.13, -.1)[2]; const s = new THREE.Shape(); s.moveTo(-.17, 0); s.lineTo(-.13, .11); s.lineTo(.13, .11); s.lineTo(.17, 0); const g = new THREE.ExtrudeGeometry(s, { depth: .62, bevelEnabled: true, bevelSize: .01, bevelThickness: .01, bevelSegments: 2 }), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const f = (P.getZ(i)) / .62; P.setY(i, P.getY(i) * (.12 + .88 * f)); P.setX(i, P.getX(i) * (.65 + .35 * f)); } g.computeVertexNormals(); const m = add(g, this.p1); m.position.set(0, y - .015, z - .42); box(.24, .075, .02, 0, y + .045, z + .215, dk); }
    if (c.canards) for (const k of [-1, 1]) for (const y of [.34, .46]) box(.20, .012, .20, k * wx * .99, y + lift, at(0, .3, 2.05)[2], cb, k * .35, -.18, k * .1);
    if (c.roofbar) { const q = at(0, 1.13, .15); box(1.05, .035, .05, 0, q[1] + .055, q[2] + .10, dk); for (let i = 0; i < 4; i++) { const o = add(new THREE.CylinderGeometry(.075, .06, .08, 18), dk); o.rotation.x = Math.PI / 2; o.position.set((i - 1.5) * .25, q[1] + .10, q[2] + .11); const l = add(new THREE.CircleGeometry(.062, 18), this.mHead); l.position.set((i - 1.5) * .25, q[1] + .10, q[2] + .153); } }
    if (c.exhaust) { const z = at(0, .3, -1.92)[2], n = c.exhaust; for (const k of [-1, 1]) for (let i = 0; i < (n > 1 ? 2 : 1); i++) { const m = add(cache.exh ||= new THREE.LatheGeometry([[.038, -.12], [.046, -.12], [.052, .10], [.048, .112], [.042, .10], [.038, -.10]].map(p => new THREE.Vector2(...p)), 22), n == 3 ? shared.hot : shared.metal); m.rotation.x = -Math.PI / 2; m.position.set(k * ((n > 1 ? .20 : .32) + i * .125), .30 + lift, z + .03); const h = add(new THREE.CircleGeometry(.040, 14), dk); h.rotation.y = Math.PI; h.position.set(m.position.x, m.position.y, z + .02); } this.exZ = z; this.exY = .30 + lift; }
    { const z = at(0, .42, -1.93)[2] - .012; const m = add(new THREE.PlaneGeometry(.44, .11), new THREE.MeshStandardMaterial({ map: plateTex(c.plate || ' '), roughness: .5, emissive: '#fff', emissiveMap: null, emissiveIntensity: .015 })); m.rotation.y = Math.PI; m.position.set(0, (M.id == 'aether' ? .375 : .43) + lift, z - (M.id == 'aether' ? .03 : 0)); }
    // wheels
    const r = M.wr, k0 = r / .379; [[1, FA], [-1, FA], [1, RA], [-1, RA]].forEach(([s, z], i) => { const st = new THREE.Group(), cm = new THREE.Group(), sp = new THREE.Group(); st.position.set(s * .977 * M.sx, r, z); st.add(cm); cm.scale.set(k0 * (i > 1 ? 1.08 : 1), k0, k0); cm.add(sp); if (s < 0) cm.rotation.y = Math.PI; const rs = 1 + (c.rimSize - 1) * .07;
      const rim = new THREE.Group(); rim.scale.set(1, rs, rs); if (c.rim == 0) { add(G0('rim1' + lo), this.mRim, rim); add(G0('rim2' + lo), shared.metal, rim); } else add(rimGeo(c.rim), this.mRim, rim); sp.add(rim); add(this.tireG(rs, 'tire'), shared.tire, sp); add(G0('tread'), shared.tread, sp); if (!this.lo) { add(G0('disc'), shared.disc, sp).scale.set(1, 1.12, 1.12); add(G0('pad'), this.mCal, cm).scale.set(1, 1.12, 1.12); } this.g.add(st); this.wheels.push({ st, cm, sp, s, z, r }); });
    this.pose({});
  }
  // a car read from the user's own file
  setImp(I, add) {
    const c = this.cfg, G = (e, par) => { const m = e.k == 'paint' && c.ownPaint !== 1 ? this.p1 : e.k == 'glass' ? this.mGl : e.k == 'head' ? this.mHead : e.k == 'tail' ? this.mTail : e.m; if (m === this.p1 && !e.g.attributes.aR) e.g.setAttribute('aR', e.g.attributes.position); if (m === e.m && !m._f) { m._f = 1; if (m.isMeshBasicMaterial) m.color.multiplyScalar(.12); if (m.transmission) { m.transmission = 0; m.transparent = true; m.opacity = Math.min(m.opacity, .35); } if (e.g.attributes.color) m.vertexColors = true; [m.map, m.normalMap].forEach(t => t && (t.anisotropy = 8)); } const o = add(e.g, m, par); if (m.transparent) o.renderOrder = 5; return o; };
    this.impM = new Set(); this.glass = new THREE.Group(); this.body.add(this.glass); for (const e of I.body) { const o = G(e, e.k == 'glass' ? this.glass : this.body); if (o.material.isMeshStandardMaterial) this.impM.add(o.material); }
    const own = I.wheels && c.impW !== 1; I.hub.forEach((h, i) => { const s = i % 2 ? -1 : 1, st = new THREE.Group(), cm = new THREE.Group(), sp = new THREE.Group(); st.position.set(h.x, h.r, h.z); st.add(cm); cm.add(sp); if (own) { for (const e of I.wheels[i].spin) { const o = G(e, sp); this.impM.add(o.material); } for (const e of I.wheels[i].fix) this.impM.add(G(e, cm).material); } else { const k = h.r / .379; cm.scale.set(Math.min(1.15, Math.max(.75, h.w / .27)), k, k); if (s < 0) cm.rotation.y = Math.PI; const rs = 1 + (c.rimSize - 1) * .07, rim = new THREE.Group(); rim.scale.set(1, rs, rs); if (c.rim == 0) { add(G0('rim1'), this.mRim, rim); add(G0('rim2'), shared.metal, rim); } else add(rimGeo(c.rim), this.mRim, rim); sp.add(rim); add(this.tireG(rs, 'tire'), shared.tire, sp); add(G0('tread'), shared.tread, sp); add(G0('disc'), shared.disc, sp); add(G0('pad'), this.mCal, cm); } this.g.add(st); this.wheels.push({ st, cm, sp, s: own ? 1 : s, z: h.z, x: h.x, r: h.r }); }); this.pose({});
  }
  // larger rims = lower profile tyre: sidewall inner edge follows the rim
  tireG(rs, n) { return cache['t' + rs] ||= (() => { const g = G0(n).clone(), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), z = p.getZ(i), r = Math.hypot(y, z), f = 1 + (rs - 1) * Math.max(0, Math.min(1, (.36 - r) / .07)); p.setY(i, y * f); p.setZ(i, z * f); } return g; })(); }
  apply() {
    const c = this.cfg, F = [[.0, .55, 1, 0], [.72, .34, 1, .22], [.35, .32, 1, .12], [.55, .42, .25, .10], [.05, .78, 0, 0], [1, .05, .6, 0], [.75, .28, 1, .10], [.2, .4, 1, 0]][c.fin];
    for (const [m, col, isP2] of [[this.p1, c.color, 0], [this.p2, c.color2, 1]]) { const f = isP2 ? [.35, .35, .7, .06] : F; m.color.copy(srgb(col)); if (!isP2 && c.fin == 5) m.color.lerp(new THREE.Color(1, 1, 1), .55); m.metalness = f[0]; m.roughness = f[1]; m.clearcoat = f[2]; m.u.uFlk.value = f[3]; m.iridescence = !isP2 && c.fin == 2 ? .7 : 0; m.iridescenceIOR = 1.5; m.u.uCam.value = !isP2 && c.fin == 6 ? 1 : 0; m.u.uCb.value = !isP2 && c.fin == 7 ? 1 : 0; m.u.cB.value.copy(srgb(c.color2)).lerp(srgb(c.lcol), .35); m.u.cL.value.copy(srgb(c.lcol)); m.u.uK.value.set(isP2 ? 0 : c.livery, 0, 0, this.M.sy); m.u.uWear.value = c.wear; m.u.uDet.value = isP2 || this.M.imp ? 0 : MODELS.indexOf(this.M) + 1; m.u.uNm.value = nameTex(this.M.imp ? ' ' : this.M.name); m.u.uHasN.value = c.num && !isP2 ? 1 : 0; m.u.uNum.value = c.num ? numTex(c.num) : numCache._ ||= numTex(' '); }
    this.mRim.color.copy(srgb(c.rimCol)); this.mRim.metalness = [.1, .75, 1][c.rimFin]; this.mRim.roughness = [.7, .3, .08][c.rimFin]; this.mRim.clearcoat = c.rimFin == 1 ? .8 : 0; this.mCal.color.copy(srgb(c.cal)); this.mInt.color.copy(srgb(c.int)); this.mGl.opacity = .22 + c.tint * .68; if (this.lo) this.mGl.opacity = .93;
    this.lights(this.on ?? 1, this.brake);
  }
  drops(v) { this.p1.u.uDrop.value = this.p2.u.uDrop.value = v; }
  lights(on, brake, rev) { this.on = on; this.brake = brake; const h = srgb(this.cfg.head); this.mHead.color.copy(h).multiplyScalar(on ? 22 : .3); this.p1.u.uBrk.value = brake ? 1 : on ? 0 : -.2; this.mTail.color.setRGB(brake ? 26 : on ? 5 : .15, brake ? .55 : .08, brake ? .3 : .04); this.mSig.color.setRGB(.5, .10, 0); if (rev) this.mSig.color.setRGB(5, 5, 5); }
  env(t, k = 1) { for (const m of [this.p1, this.p2, this.mRim, this.mCal, this.mGl, this.mInt, ...Object.values(shared), ...(this.M.imp ? this.impM : [])]) if (m.isMeshStandardMaterial) { m.envMap = t; m.envMapIntensity = m._int ? k * .3 : k; } }
  pose({ steer = 0, spin = 0, roll = 0, pitch = 0, heave = 0, sus = [0, 0, 0, 0] }) { const c = this.cfg, low = -.035 - c.ride * .001; this.body.position.y = (this.M.wr - .384) * .0 + low * .6 + .02 + heave; this.body.rotation.set(pitch, 0, roll); this.wheels.forEach((w, i) => { w.st.rotation.y = i < 2 ? steer : 0; w.st.rotation.z = w.s * -c.camber * .0175 * -1; w.sp.rotation.x = spin * w.s; w.st.position.y = w.r; }); if (this.sw) this.sw.quaternion.setFromAxisAngle(FO, steer * 7); }
  place(x, z, yaw) { this.x = x; this.z = z; this.yaw = yaw; this.g.position.set(x, 0, z); this.g.rotation.y = yaw; }
  local(x, y, z, o = new THREE.Vector3()) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); return o.set(this.x + x * c + z * s, y, this.z - x * s + z * c); }
}

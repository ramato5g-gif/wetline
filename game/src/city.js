// Track + procedural city. Everything repeated (facades, lamps, balconies, signs...) is GPU instanced.
import * as THREE from 'three';
import { U, COMMON } from './gfx.js';

export const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const S = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

export const TRACKS = [
  { id: 'distretto', name: 'Distretto 9', desc: 'Centro storico: mattoni, insegne al neon, ritmo serrato.', hw: 8, seed: 11, hMin: 16, hMax: 58, style: [0, 0, 1, 3], neon: 1, tun: [], lamp: [.70, .87, 1], set: 8.5,
    pts: [[0, 0], [0, 260], [40, 330], [150, 350], [330, 350], [400, 300], [410, 190], [470, 120], [600, 110], [660, 40], [655, -90], [600, -160], [470, -175], [380, -120], [290, -90], [200, -150], [120, -220], [40, -200], [0, -130]] },
  { id: 'tangenziale', name: 'Tangenziale Est', desc: 'Curvoni veloci, grattacieli di vetro e due gallerie. Qui conta la velocità massima.', hw: 10, seed: 42, hMin: 34, hMax: 150, style: [2, 2, 1, 3], neon: .55, tun: [[.18, .27], [.64, .71]], lamp: [.72, .88, 1], set: 9,
    pts: [[0, 0], [0, 420], [60, 720], [260, 900], [560, 940], [860, 860], [1010, 640], [1000, 380], [880, 180], [900, -80], [1010, -330], [930, -600], [680, -720], [400, -660], [250, -480], [70, -350]] },
  { id: 'porto', name: 'Porto Vecchio', desc: 'Capannoni, container e gru. Stretto, tecnico, molto bagnato.', hw: 7.5, seed: 77, hMin: 9, hMax: 26, style: [1, 0, 1, 0], neon: .35, tun: [[.42, .47]], lamp: [.74, .92, .98], set: 5.5, port: 1,
    pts: [[0, 0], [0, 190], [50, 260], [150, 270], [215, 330], [220, 440], [290, 510], [400, 500], [450, 420], [440, 310], [500, 240], [610, 230], [660, 150], [650, 20], [580, -50], [440, -50], [360, -110], [250, -140], [90, -140], [20, -90]] }
];

export class Track {
  constructor(def) {
    this.def = def; this.hw = def.hw;
    const c = new THREE.CatmullRomCurve3(def.pts.map(p => new THREE.Vector3(p[0], 0, p[1])), true, 'centripetal'); c.arcLengthDivisions = 3000;
    this.len = c.getLength(); const n = this.n = Math.round(this.len / 2); this.ds = this.len / n;
    this.x = new Float32Array(n); this.z = new Float32Array(n); this.tx = new Float32Array(n); this.tz = new Float32Array(n); this.k = new Float32Array(n);
    let px = [], pz = []; for (let i = 0; i < n; i++) { const p = c.getPointAt(i / n); px.push(p.x); pz.push(p.z); }
    for (let it = 0; it < 5; it++) { const qx = px.slice(), qz = pz.slice(); for (let i = 0; i < n; i++) { const a = (i - 3 + n) % n, b = (i + 3) % n; px[i] = qx[i] * .5 + (qx[a] + qx[b]) * .25; pz[i] = qz[i] * .5 + (qz[a] + qz[b]) * .25; } }
    let L = 0; for (let i = 0; i < n; i++) { this.x[i] = px[i]; this.z[i] = pz[i]; const b = (i + 1) % n; L += Math.hypot(px[b] - px[i], pz[b] - pz[i]); } this.len = L; this.ds = L / n;
    for (let i = 0; i < n; i++) { const a = (i - 1 + n) % n, b = (i + 1) % n, dx = px[b] - px[a], dz = pz[b] - pz[a], l = Math.hypot(dx, dz); this.tx[i] = dx / l; this.tz[i] = dz / l; }
    const kk = []; for (let i = 0; i < n; i++) { const a = (i - 2 + n) % n, b = (i + 2) % n; kk.push((this.tz[a] * this.tx[b] - this.tx[a] * this.tz[b]) / (4 * this.ds)); }
    for (let i = 0; i < n; i++) { let s = 0; for (let j = -5; j <= 5; j++) s += kk[(i + j + n) % n]; this.k[i] = s / 11; } // + = left
    // racing line: lateral offset towards the inside of corners, smoothed
    let o = Array.from(this.k, k => Math.max(-1, Math.min(1, k * 45)) * (this.hw - 3)); for (let it = 0; it < 60; it++) { const q = o.slice(); for (let i = 0; i < n; i++) o[i] = (q[(i - 2 + n) % n] + q[i] * 2 + q[(i + 2) % n]) / 4; } this.line = Float32Array.from(o);
    this.tun = def.tun.map(([a, b]) => [a * this.len, b * this.len]);
  }
  at(s, t, out = {}) { const n = this.n, f = ((s / this.ds) % n + n) % n, i = f | 0, j = (i + 1) % n, u = f - i; let tx = this.tx[i] * (1 - u) + this.tx[j] * u, tz = this.tz[i] * (1 - u) + this.tz[j] * u; const l = Math.hypot(tx, tz); tx /= l; tz /= l;
    out.x = this.x[i] * (1 - u) + this.x[j] * u + tz * t; out.z = this.z[i] * (1 - u) + this.z[j] * u - tx * t; out.tx = tx; out.tz = tz; out.k = this.k[i] * (1 - u) + this.k[j] * u; out.line = this.line[i]; out.yaw = Math.atan2(tx, tz); return out; }
  // nearest point, searching around a known index
  near(x, z, hint = -1, out = {}) { const n = this.n; let b = 0, bd = 1e18; const from = hint < 0 ? 0 : hint - 25, to = hint < 0 ? n : hint + 26;
    for (let q = from; q < to; q++) { const i = ((q % n) + n) % n, d = (this.x[i] - x) ** 2 + (this.z[i] - z) ** 2; if (d < bd) { bd = d; b = i; } }
    if (hint >= 0 && bd > 2500) return this.near(x, z, -1, out);
    const dx = x - this.x[b], dz = z - this.z[b], tx = this.tx[b], tz = this.tz[b]; out.i = b; out.t = dx * tz - dz * tx; out.s = b * this.ds + dx * tx + dz * tz; out.tx = tx; out.tz = tz; out.k = this.k[b]; return out; }
  inTun(s) { s = (s % this.len + this.len) % this.len; return this.tun.some(([a, b]) => s > a && s < b); }
}

// ---------- geometry builder for props ----------
class GB {
  constructor() { this.p = []; this.n = []; this.c = []; this.e = []; }
  add(g, m, col, emi = 0, rough = .6) { g = g.index ? g.toNonIndexed() : g; g.applyMatrix4(m); const P = g.attributes.position, N = g.attributes.normal, c = new THREE.Color(col); for (let i = 0; i < P.count; i++) { this.p.push(P.getX(i), P.getY(i), P.getZ(i)); this.n.push(N.getX(i), N.getY(i), N.getZ(i)); this.c.push(c.r, c.g, c.b); this.e.push(emi, rough); } return this; }
  box(w, h, d, x, y, z, col, emi, rough, ry = 0, rx = 0, rz = 0) { return this.add(new THREE.BoxGeometry(w, h, d), new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)), col, emi, rough); }
  cyl(r0, r1, h, x, y, z, col, emi, rough, rx = 0, rz = 0, seg = 8) { return this.add(new THREE.CylinderGeometry(r1, r0, h, seg), new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz)), new THREE.Vector3(1, 1, 1)), col, emi, rough); }
  done() { const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.Float32BufferAttribute(a, n); g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('color', f(this.c, 3)); g.setAttribute('aE', f(this.e, 2)); return g; }
}

const uni = extra => ({ ...U, ...extra });

// Street props: metal, concrete, plastic. Lit by lamps, neon glow, headlights
const propMat = () => new THREE.ShaderMaterial({ uniforms: uni({}), vertexShader: /*glsl*/`
  attribute vec3 color; attribute vec2 aE; attribute vec4 iST; attribute vec3 iCol; varying vec3 vP,vN,vC,vL; varying vec2 vE,vT; varying vec4 vS;
  void main(){ vec4 w=modelMatrix*instanceMatrix*vec4(position,1.); vP=w.xyz; vN=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*normal); vC=color*iCol; vE=aE; vL=position;
   vec3 o=(instanceMatrix*vec4(0.,0.,0.,1.)).xyz; vec2 d=w.xz-o.xz; vT=iST.zw; vS=vec4(iST.x+dot(d,vT),iST.y+dot(d,vec2(vT.y,-vT.x)),0.,0.); gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader: COMMON + /*glsl*/`varying vec3 vP,vN,vC,vL; varying vec2 vE,vT; varying vec4 vS;
  void main(){ vec3 n=normalize(vN)*(gl_FrontFacing?1.:-1.); vec3 V=normalize(cameraPosition-vP); vec3 lf=vec3(dot(n.xz,vT),dot(n.xz,vec2(vT.y,-vT.x)),n.y);
   vec4 ns=texture2D(uNoise,vP.xz*.21+vP.y*vec2(.13,.29)); vec3 alb=vC*(.55+.75*ns.r); float rough=mix(vE.y,vE.y*.45,uWet*(.4+.6*max(n.y,0.)));
   vec3 E=lampE(vS.x,vS.y,vP.y,lf)+glowE(vS.x,vS.y,vP.y)*(.75-.35*lf.y*sign(vS.y))+uAmb*(1.+n.y)+spotE(vP,n);
   E+=neonE(vP.xz)*exp(-vP.y*2.5)*1.5; vec3 c=alb*E*.55; vec3 R=reflect(-V,n); float F=.04+.96*pow(1.-max(dot(n,V),0.),5.); float g=1.-rough;
   vec3 env=glowE(vS.x,vS.y,vP.y+R.y*6.)*(1.-abs(R.y))+uLampCol*.35*smoothstep(.55,.95,R.y)*(1.-inTun(vS.x)); c+=env*(F*g*1.4+g*g*.10);
   c+=vC*vE.x; gl_FragColor=vec4(fogIt(c,vP),0.); }`, side: THREE.DoubleSide });

class Inst {
  constructor(geo, mat, sc, layers = [0]) { this.geo = geo; this.mat = mat; this.m = []; this.st = []; this.c = []; this.sc = sc; this.layers = layers; }
  add(m, s, t, tx, tz, col = [1, 1, 1]) { this.m.push(m.clone()); this.st.push(s, t, tx, tz); this.c.push(...col); }
  // split into chunks along the track, so frustum culling works
  flush(track) { if (this.det) this.layers = [4]; const N = this.m.length; if (!N) return; const CH = 14, bins = Array.from({ length: CH }, () => []); for (let i = 0; i < N; i++) bins[Math.min(CH - 1, Math.max(0, ((this.st[i * 4] % track.len + track.len) % track.len) / track.len * CH | 0))].push(i);
    for (const b of bins) { if (!b.length) continue; const g = this.geo.clone(), st = new Float32Array(b.length * 4), c = new Float32Array(b.length * 3); const im = new THREE.InstancedMesh(g, this.mat, b.length);
      b.forEach((i, k) => { im.setMatrixAt(k, this.m[i]); st.set(this.st.slice(i * 4, i * 4 + 4), k * 4); c.set(this.c.slice(i * 3, i * 3 + 3), k * 3); });
      g.setAttribute('iST', new THREE.InstancedBufferAttribute(st, 4)); g.setAttribute('iCol', new THREE.InstancedBufferAttribute(c, 3)); im.computeBoundingSphere(); im.layers.set(this.layers[0]); this.layers.forEach(l => im.layers.enable(l)); im.matrixAutoUpdate = false; this.sc.add(im); } }
}

// ---------- facades: PBR brick / concrete / glass / tile, recessed windows and rooms with real depth (interior mapping) ----------
const facadeMat = () => new THREE.ShaderMaterial({ uniforms: uni({}), vertexShader: /*glsl*/`
  attribute vec4 iA,iB,iC; varying vec3 vP,vL,vN; flat varying vec3 vD; flat varying vec4 vI; varying vec2 vS; flat varying vec4 vF;
  void main(){ vec3 d=iB.xyz; vec3 l=vec3(position.x,position.y+.5,position.z)*d; vec2 Z=iA.zw, X=vec2(Z.y,-Z.x); vec2 o=X*l.x+Z*l.z; vP=vec3(iA.x+o.x,l.y+iC.w,iA.y+o.y); vL=l; vN=normal; vD=d; vI=vec4(iB.w,iC.x,iC.y,iC.z);
   vec2 T=iC.z>0.?-X:X; vF=vec4(X,Z); vec2 L=vec2(T.y,-T.x); vS=vec2(iC.y+dot(o,T),iC.z+dot(o,L)); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`,
  fragmentShader: COMMON + /*glsl*/`uniform sampler2D uBrickC,uBrickH,uAsph,uSigns; varying vec3 vP,vL,vN; flat varying vec3 vD; flat varying vec4 vI; varying vec2 vS; flat varying vec4 vF;
  vec3 room(vec2 p,vec3 rd,vec2 sz,vec3 r,float lit){ float D=4.2; vec3 q=vec3(p-sz*.5,0.), h=vec3(sz*.5,D); vec3 inv=1./(rd+sign(rd)*1e-4); float tx=(sign(rd.x)*h.x-q.x)*inv.x, ty=(sign(rd.y)*h.y-q.y)*inv.y, tz=D*inv.z; float t=min(min(tx,ty),tz); vec3 e=q+rd*t;
    vec3 wall=mix(vec3(.62,.52,.40),vec3(.42,.5,.55),step(.6,r.x)); wall=mix(wall,vec3(.55,.28,.2),step(.88,r.y)); vec3 c; vec2 u;
    if(t==tz){ u=e.xy/sz+.5; c=wall; float fx=step(abs(u.x-.25-.5*r.z),.13)*step(u.y,.55)*step(.05,u.y); c=mix(c,wall*.22,fx); float pic=step(abs(u.x-.8+.55*r.x),.08)*step(abs(u.y-.62),.10); c=mix(c,vec3(.12,.2,.3),pic); }
    else if(t==ty){ c=rd.y>0.?vec3(.42):vec3(.2,.13,.08); if(rd.y>0.){ float l=smoothstep(.75,.55,length(vec2(e.x,e.z-D*.45))); c+=l*1.5; } } else c=wall*.75;
    c*=.35+.65*exp(-e.z*.18)+.25*(e.y/sz.y+.5); float fig=0.; if(r.y>.7){ float tf=1.3*inv.z; vec2 f=q.xy+rd.xy*tf-vec2((r.x-.5)*sz.x*.6,-.35); fig=smoothstep(.06,.0,max(abs(f.x)-.22+.05*f.y,abs(f.y)-.75))+smoothstep(.2,.15,length(f-vec2(0.,.95))); } c=mix(c,vec3(.02),clamp(fig,0.,1.));
    return c*lit; }
  void main(){ vec3 V=normalize(cameraPosition-vP); vec3 N; vec2 p; float w; vec3 T3; vec3 X3=vec3(vF.x,0.,vF.y),Z3=vec3(vF.z,0.,vF.w);
   if(vN.y>.5){ vec3 c=vec3(.03)*(uAmb*3.+glowE(vS.x,vS.y,9.)*.3); gl_FragColor=vec4(fogIt(c,vP),0.); return; }
   if(abs(vN.z)>.5){ N=Z3*vN.z; T3=X3*vN.z; p=vec2(vL.x*vN.z,vL.y); w=vD.x; } else { N=X3*vN.x; T3=-Z3*vN.x; p=vec2(-vL.z*vN.x,vL.y); w=vD.z; }
   float seed=vI.x+floor(vN.x*3.+vN.z*7.+.5), st=vI.y; float H=vD.y; p.x+=w*.5; vec3 rd=vec3(dot(-V,T3),-V.y,dot(-V,-N)); rd.z=max(rd.z,.03);
   vec3 sr=h23(vec2(seed,3.7)); float gh=st>1.5&&st<2.5?5.6:4.6; bool gr=p.y<gh; float fh=st>1.5&&st<2.5?3.6:3.25;
   float cw=gr?w/max(1.,floor(w/(5.+sr.x*2.))):w/max(1.,floor(w/(st>1.5&&st<2.5?1.7:2.5+sr.y*1.3))); vec2 cell=vec2(cw,gr?gh:fh); vec2 q=vec2(p.x,gr?p.y:p.y-gh); vec2 id=floor(q/cell); vec2 f=q-id*cell; vec3 r=h23(id+seed*13.1+(gr?77.:0.)); float px=fwidth(p.x)+fwidth(p.y);
   vec4 wr; if(gr) wr=vec4(cw*.07,.35,cw*.93,gh-1.15); else if(st<.5) wr=vec4(cw*.24,.85,cw*.76,2.65); else if(st<1.5) wr=vec4(cw*.12,.95,cw*.88,2.55); else if(st<2.5) wr=vec4(.05,.12,cw-.05,fh-.32); else wr=vec4(cw*.28,.35,cw*.72,2.7);
   float dep=gr?.35:(st<.5?.24:st<1.5?.3:st<2.5?.06:.2); bool top=(!gr)&&p.y>H-1.1; vec2 ins=min(f-wr.xy,wr.zw-f); float inW=top?-1.:min(ins.x,ins.y); float mW=smoothstep(-px*.5,px*.5,inW);
   // wall material
   vec3 alb; float rough=.85, spec=.04; vec2 bp=vec2(p.x+vI.x*7.,p.y); vec3 nn=vec3(0.,0.,1.); vec4 nz=texture2D(uNoise,bp*.045), n2=texture2D(uNoise,bp*.4);
   float det=smoothstep(.10,.015,px);
   if(st<.5){ vec2 u=bp*.34; alb=texture2D(uBrickC,u).rgb*mix(vec3(1.,.72,.6),vec3(.62,.5,.48),sr.x)*(sr.y>.7?1.35:.95); float b=texture2D(uBrickH,u).r; nn.xy=-vec2(texture2D(uBrickH,u+vec2(.0022,0.)).r-b,texture2D(uBrickH,u+vec2(0.,.0022)).r-b)*3.4*det; rough=.8; }
   else if(st<1.5){ alb=mix(vec3(.30,.29,.27),vec3(.20,.21,.23),sr.x); vec2 pn=fract(vec2(p.x/cw,(p.y-gh)/fh)); float se=min(min(pn.x,1.-pn.x)*cw,min(pn.y,1.-pn.y)*fh); alb*=mix(.35,1.,smoothstep(0.,.03+px,se)); nn.xy=(texture2D(uAsph,bp*.5).xy-.5)*.35*det; }
   else if(st<2.5){ alb=vec3(.035,.04,.045); rough=.3; spec=.3; }
   else { vec2 tl=bp*vec2(3.3,6.6); vec2 tf=fract(tl); float g=smoothstep(0.,.07+px*5.,min(tf.x,1.-tf.x))*smoothstep(0.,.12+px*8.,min(tf.y,1.-tf.y)); alb=mix(vec3(.10,.10,.09),mix(vec3(.42,.40,.34),vec3(.16,.25,.24),step(.55,sr.x))*(.8+.35*h21(floor(tl))),mix(.8,g,det)); rough=.35; spec=.05; }
   alb*=.55+.7*nz.r; float drip=texture2D(uNoise,vec2(bp.x*.32,bp.y*.012)).g; alb*=mix(1.,.45+.6*drip,.75); alb*=mix(.5,1.,smoothstep(0.,2.2,p.y)); // grime
   if(gr){ alb=mix(alb,vec3(.045,.045,.05),.8); rough=.4; } if(top)alb*=.7;
   float sill=(!gr&&st!=2.)?smoothstep(.16,.10,abs(f.y-wr.y+.1))*step(wr.x-.12,f.x)*step(f.x,wr.z+.12):0.; alb=mix(alb,vec3(.26,.25,.23),sill*.8);
   vec3 lf=vec3(dot(N.xz,normalize(vec2(vF.x,vF.y)*(vS.y>0.?-1.:1.))),0.,0.); vec2 Tk=vS.y>0.?-vF.xy:vF.xy; lf=vec3(dot(N.xz,Tk),dot(N.xz,vec2(Tk.y,-Tk.x)),nn.y); lf.xy+=vec2(dot(T3.xz,Tk),dot(T3.xz,vec2(Tk.y,-Tk.x)))*nn.x; lf=normalize(lf);
   vec3 G=glowE(vS.x,-vS.y*.6,vP.y)*.8+glowE(vS.x,vS.y,vP.y)*.45; float road=step(.5,abs(vN.z))*step(0.,vN.z);
   vec3 E=lampE(vS.x,vS.y,vP.y,lf)*1.2+G*mix(.35,1.,road)+uAmb*2.2+uFogCol*1.6*exp(-vP.y*.02)+spotE(vP,normalize(N+T3*nn.x+vec3(0.,nn.y,0.)));
   float shW=smoothstep(.0,.35,-inW); vec3 col=alb*E*(st<2.5?.62:.5)*mix(.62,1.,shW); vec3 R=reflect(-V,normalize(N+T3*nn.x*.4+vec3(0.,nn.y*.4,0.))); float F=spec+(1.-spec)*pow(1.-max(dot(N,V),0.),5.); vec3 env=mix(G*1.3+uLampCol*.05,uFogCol*3.,smoothstep(-.1,.5,R.y)); col+=env*F*(1.-rough)*1.2;
   // window: recessed reveal, frame, room
   if(mW>0.){ vec2 o=rd.xy/rd.z*dep; vec2 g=f+o; vec2 gi=min(g-wr.xy,wr.zw-g); float mi=min(gi.x,gi.y); vec3 wc;
     if(mi<0.){ wc=alb*E*.35; } else { float fr=gr?.06:.07; vec2 mu=vec2((wr.x+wr.z)*.5,mix(wr.y,wr.w,st<.5?.5:.68)); float bar=min(mi,st>1.5&&st<2.5?9.:min(abs(g.x-mu.x),st<.5?abs(g.y-mu.y):9.)); float frm=1.-smoothstep(fr*.5,fr*.5+px+.01,bar);
       float on=gr?step(r.x,.50):step(r.x,vI.x>900.?.5:(.10+.13*sr.z)); vec3 lc=mix(vec3(.74,.88,1.),vec3(1.,.70,.40),step(.76,r.y)); if(st>1.5&&st<2.5){ float fl=h11(id.y+seed*3.); on=step(.66,fl)*step(.40,r.x); lc=vec3(.72,.87,1.); }
       vec3 rc; if(gr){ vec3 sc=.45+.55*cos(6.2832*(r.z+vec3(0.,.33,.67))); lc=mix(vec3(.78,.90,1.),sc*1.5,.08+.30*step(.72,r.y))*.55; vec2 sz=wr.zw-wr.xy; float tz=(1.4+2.2*r.x)/rd.z; vec2 e=(g-wr.xy)+rd.xy*tz; float shz=step(0.,e.x)*step(e.x,sz.x)*step(e.y,sz.y*.78); vec2 su=vec2(e.x*4.5,e.y*1.9); vec3 gd=h23(floor(su)+seed); float gdm=step(fract(su.y),.35+.45*gd.x)*step(.08,fract(su.x))*shz; float plank=step(.92,fract(su.y))*shz; rc=on>.5?room(g-wr.xy,rd,sz,r,1.)*lc*.95:vec3(.05)*(E+.1)*(.6+.4*smoothstep(.3,.7,abs(fract(g.y*9.)-.5)*2.)); if(on>.5&&r.z>.22){ float fd=smoothstep(.12,.03,px); rc=mix(rc,(.12+.75*gd*gd.x)*lc*.62*mix(.75,1.,fd),gdm*.9); rc=mix(rc,lc*.10,plank); } }
       else { rc=room(g-wr.xy,rd,wr.zw-wr.xy,r,mix(.010,.75+.7*r.z,on))*lc; float bl=step(.62,r.z)*step(wr.w-(wr.w-wr.y)*(.3+.6*r.y),g.y); rc=mix(rc,lc*on*.42*(.75+.25*step(.5,fract(g.y*9.)))+.006,bl*.92); float cu=step(.45,r.y)*smoothstep(.02,.0,abs(g.x-mu.x)*-1.+(wr.z-wr.x)*.31); rc=mix(rc,lc*on*.28*(.7+.3*sin(g.x*42.))+.004,cu*(1.-bl)); }
       float Fg=.05+.95*pow(1.-max(dot(N,V),0.),5.); vec3 Rg=reflect(-V,N); vec3 ev=mix(G*1.1+uLampCol*.10*step(.62,fract((vS.x+Rg.x*8.)*.07)),uFogCol*4.*(.6+.8*texture2D(uNoise,Rg.xz*.3+vP.xz*.002).r),smoothstep(-.05,.35,Rg.y)); if(st>1.5&&st<2.5)Fg=.10+.9*pow(1.-max(dot(N,V),0.),4.);
       wc=mix(rc,ev,Fg)+ev*.03; wc=mix(wc,alb*.0+vec3(.05)*E+env*.02,frm); wc*=mix(.55,1.,smoothstep(0.,.18,gi.y)); }
     col=mix(col,wc,mW); }
   if(gr&&abs(vN.z)>.5&&sr.z>.25){ float bd=smoothstep(gh-1.02,gh-1.0,p.y)*smoothstep(gh-.16,gh-.18,p.y); float ce=step(.05,f.x)*step(f.x,cw-.05); vec3 sc=r.y<.38?vec3(1.,.13,.58):r.y<.7?vec3(.1,.7,1.):r.y<.85?vec3(.5,.25,1.):vec3(.7,.85,1.); vec2 tu=vec2((f.x-cw*.5)/2.6+.5,(p.y-gh+1.0)/.84); float ce2=step(abs(tu.x-.5),.46); float ci=floor(r.x*16.); vec2 su=vec2((mod(ci,4.)+tu.x)/4.,1.-(floor(ci/4.)+1.)/8.+(.22+.56*tu.y)/8.); float tx=textureLod(uSigns,su,clamp(log2(px*700.),0.,6.)).r*ce2; vec3 bg=r.z>.5?sc*sc*.30:vec3(.012); vec3 fg=r.z>.5?vec3(1.3,1.35,1.5):sc*3.4; float lit=step(.38,r.x); vec3 fa=mix(bg*lit+vec3(.01),fg*(.12+.88*lit),smoothstep(.3,.8,tx)); fa*=.8+.35*smoothstep(1.4,.0,abs(f.x-cw*.5)/cw*2.); col=mix(col,fa,bd*ce); }
   gl_FragColor=vec4(fogIt(col,vP),0.); }` });

// ---------- road: wet asphalt with puddles, ripples, planar reflection ----------
const roadMat = () => new THREE.ShaderMaterial({ uniforms: uni({ uRes: { value: new THREE.Vector2(1, 1) } }), vertexShader: /*glsl*/`
  attribute vec4 aS; attribute vec2 aT; varying vec3 vP,vN; varying vec4 vS; varying vec2 vT; void main(){ vP=position; vN=normal; vS=aS; vT=aT; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
  fragmentShader: COMMON + /*glsl*/`uniform sampler2D uAsph,uRefl; uniform mat4 uRM; varying vec3 vP,vN; varying vec4 vS; varying vec2 vT;
  vec2 ripple(vec2 p){ vec2 n=vec2(0.); for(int k=0;k<3;k++){ vec2 g=p*(1.7+float(k)*.9)+float(k)*7.3, id=floor(g); vec3 r=h23(id+float(k)*31.); float t=fract(uTime*1.3+r.z); vec2 d=fract(g)-.5-(r.xy-.5)*.5; float l=length(d), w=(l-t*.45)*42.; n+=d/(l+.001)*sin(w)*exp(-w*w*.06)*(1.-t); } return n; }
  void main(){ vec3 V=cameraPosition-vP; float dist=length(V); V/=dist; float s=vS.x,t=vS.y,kind=vS.z; vec2 p=vP.xz; vec2 L2=vec2(vT.y,-vT.x); float px=fwidth(t)+fwidth(s)*.3;
   vec4 a1=texture2D(uAsph,p*.55), a2=texture2D(uAsph,p*.137+.31), nz=texture2D(uNoise,p*.021), n3=texture2D(uNoise,p*.11), n4=texture2D(uNoise,vec2(s*.008,t*.06)); float det=exp(-dist*.035); vec3 N=normalize(vN); vec3 alb; float wetK=uWet; float pud; vec2 nm=((a1.xy-.5)*1.0+(a2.xy-.5)*.7)*det;
   if(kind<.5){ alb=vec3(.050,.050,.053)*(.5+.9*a1.w)*(.65+.6*nz.r); float at=abs(t);
     float ruts=exp(-pow(abs(fract((t+uHW)/4.)-.5)*4.-.85,2.)*7.); alb*=1.-.22*ruts;
     float pat=step(.80,h21(floor(vec2(s/9.,(t+uHW)/4.))))*step(abs(fract(s/9.)-.5),.36); alb=mix(alb,vec3(.028)*(.6+.8*a1.w),pat*.8);
     float crk=smoothstep(.022,.0,abs(texture2D(uNoise,p*.05+.4).g-.5))*smoothstep(.45,.62,nz.g); alb*=1.-.7*crk;
     float wear=smoothstep(.18,.55,n3.g+.25*a1.w); float ln=smoothstep(.075+px,.075,abs(at-(uHW-.45)))*1.; float l2=0.; float yl=smoothstep(.055+min(px,.10),.055,abs(at-.13))*wear; float lanes=floor(uHW/4.+.5); for(int i=-2;i<=2;i++){ float o=float(i)*4.; if(abs(o)<uHW-2.&&i!=0) l2=max(l2,smoothstep(.07+px,.07,abs(t-o))*smoothstep(0.,.05,fract(s/12.))*step(fract(s/12.),.42)); } float mk=max(ln,l2)*wear;
     float zc=step(.0,s-5.)*step(s,8.6)*step(.5,fract(t/1.1)); mk=max(mk,zc*wear*step(at,uHW-.8)); float fin=step(s,1.6)*step(0.,s); vec2 ck=floor(vec2(s/.8,t/.8)); if(fin>.5){ alb=mix(vec3(.03),vec3(.5),mod(ck.x+ck.y,2.)); mk=0.; }
     alb=mix(alb,vec3(.55,.55,.53),mk*.85); alb=mix(alb,vec3(.62,.36,.035),yl*.85*(1.-fin)*step(3.6,abs(s-6.8))); vec2 mh=vec2(fract(s/47.)*47.-20.,t-2.3+4.*step(.5,fract(s/94.))); float ml=length(mh); float mhk=smoothstep(.36,.34,ml); alb=mix(alb,vec3(.06)*(.6+.6*step(.5,fract(mh.x*9.))),mhk);
     pud=smoothstep(.44,.585,nz.r*.75+.25*n4.g+.10*ruts+.06*smoothstep(uHW-1.4,uHW-.2,at)-.02*a1.w)*wetK; wetK=uWet*(1.-.85*inTun(s)); pud*=1.-.9*inTun(s); }
   else { vec2 tl=kind<1.5?vec2(s,t)*vec2(1.25,1.25):vec2(s*.5,vP.y); vec2 tf=fract(tl); float g=smoothstep(0.,.03+px,min(tf.x,1.-tf.x))*smoothstep(0.,.03+px,min(tf.y,1.-tf.y)); alb=vec3(.115,.112,.105)*(.6+.6*nz.g)*mix(.45,1.,g)*(.8+.3*h21(floor(tl))); if(kind>1.5)alb=vec3(.16,.155,.145)*(.6+.6*n3.r); pud=smoothstep(.56,.66,nz.g)*wetK*step(kind,1.5); wetK*=1.-.9*inTun(s); pud*=1.-inTun(s); }
   vec2 rp=ripple(p)*uRain*exp(-dist*.06)*(1.-inTun(s)); nm=mix(nm,nm*.06,pud); nm+=rp*(.10+.5*pud)*.55; if(N.y>.5)N=normalize(vec3(nm.x*.9,1.,nm.y*.9)); 
   float rough=mix(.92,.40,wetK); rough=mix(rough,.05,pud); alb*=mix(1.,.42,wetK*(1.-pud*.3));
   float sh=1.; for(int i=0;i<NCAR;i++){ vec2 d=p-uCars[i].xy; if(dot(d,d)<16.){ vec2 q=abs(vec2(dot(d,vec2(uCars[i].w,-uCars[i].z)),dot(d,uCars[i].zw)))-vec2(.78,2.0); float sd=length(max(q,0.))+min(max(q.x,q.y),0.); sh*=mix(.06,1.,smoothstep(-.35,.75,sd)); } }
   vec3 lf=vec3(dot(N.xz,vT),dot(N.xz,L2),N.y); vec3 E=lampE(s,t,vP.y,lf)*sh+glowE(s,t,0.)*(.5+.5*sh)+uAmb*(1.+N.y)*sh+spotE(vP,normalize(N+vec3(0.,.0,0.)));
   E+=neonE(p)*2.6; vec3 c=alb*E; float nv=max(dot(N,V),0.03); float F=.035+.965*pow(1.-nv,4.2); float gl=mix(.10,1.,wetK);
   vec3 rf; if(uReflOn>.5&&uCube<.5&&N.y>.5){ vec4 q=uRM*vec4(vP.x,0.,vP.z,1.); vec2 uv=q.xy/q.w; vec3 vn=(viewMatrix*vec4(N.x,0.,N.z,0.)).xyz; uv+=vec2(-vn.x,vn.z)*(.05+.05*pud)*min(1.,14./dist+.12); float ld=rough*6.2; float sm=mix(.075,.0014,smoothstep(.4,.05,rough))*min(1.,18./dist+.25); rf=vec3(0.); float W=0.; for(int i=-3;i<=3;i++){ float k=1.-abs(float(i))*.22; rf+=min(textureLod(uRefl,uv+vec2(0.,float(i)*sm),ld).rgb,vec3(mix(1.6,5.,pud)))*k; W+=k; } rf/=W; }
   else { vec3 R=reflect(-V,N); rf=uFogCol*2.*(1.-R.y)+glowE(s,t,2.)*.6*(1.-R.y)+lampE(s,t,0.,vec3(0.,0.,1.))*.05; }
   c=mix(c,rf,clamp(F*gl*mix(.42,1.,pud)+.02*wetK,0.,1.)*mix(.55,1.,sh)); c+=rf*wetK*.05+neonE(p)*(.035+.10*wetK)*(.6+.8*a1.w);
   gl_FragColor=vec4(fogIt(c,vP),0.); }` });

const signMat = () => new THREE.ShaderMaterial({ uniforms: uni({}), side: THREE.DoubleSide, vertexShader: /*glsl*/`attribute vec4 iUV; attribute vec4 iK; varying vec2 vU; varying vec4 vK; varying vec3 vP; varying float vF; void main(){ vec4 w=instanceMatrix*vec4(position,1.); vP=w.xyz; vK=iK; vF=abs(normal.z); vU=mix(iUV.xy,iUV.zw,vec2(uv.x,uv.y)); gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader: COMMON + `uniform sampler2D uSigns; varying vec2 vU; varying vec4 vK; varying vec3 vP; varying float vF; void main(){ vec3 c=vec3(.015); if(vF>.5){ vec3 t=texture2D(uSigns,vU).rgb; float f=1.; if(vK.w>.93)f=.35+.65*step(.25,fract(sin(floor(uTime*13.)+vK.w*99.)*43.)); c+=t*t*vK.rgb*4.6*f; } else c+=vK.rgb*.05; gl_FragColor=vec4(fogIt(c,vP),0.); }` });

const skyMat = () => new THREE.ShaderMaterial({ uniforms: uni({}), side: THREE.BackSide, depthWrite: false, vertexShader: `varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*viewMatrix*vec4(position*380.+cameraPosition,1.);gl_Position=p;}`,
  fragmentShader: COMMON + `varying vec3 vD;void main(){vec3 d=normalize(vD);float h=max(d.y,0.);vec2 u=d.xz/(h+.22);float n=texture2D(uNoise,u*.07+uTime*.0011).r*.6+texture2D(uNoise,u*.19-uTime*.0016).g*.4;vec3 c=uFogCol*(2.6*exp(-h*3.2)+.35);c+=uFogCol*vec3(1.2,.95,.85)*smoothstep(.35,.8,n)*2.2*exp(-h*1.6);gl_FragColor=vec4(c,0.);}` });

function signAtlas(rnd) {
  const c = document.createElement('canvas'); c.width = c.height = 2048; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 2048, 2048); x.textAlign = 'center'; x.textBaseline = 'middle';
  const H = ['BAR NOTTURNO', 'RAMEN 24', 'FARMACIA', 'HOTEL AURORA', 'OFFICINA', 'KARAOKE', 'PIZZA', 'DISCO VOLT', 'TABACCHI', 'CINEMA ORIONE', 'TATTOO', 'GELATERIA', 'ARCADE', 'BLUES CLUB', 'TRATTORIA', 'GOMMISTA'], W = ['HOTEL', 'BAR', 'SUSHI', 'NEON', 'MOTEL', 'CLUB', 'TAXI', 'GARAGE', 'CAFFÈ', 'VIDEO', 'PARK', 'OPEN', 'RADIO', 'LUNA', 'BOXE', 'JAZZ'];
  const glow = (t, px, py, f) => { x.font = f; x.shadowColor = '#999'; x.shadowBlur = 16; x.strokeStyle = '#fff'; x.lineWidth = 4; x.fillStyle = '#fff'; x.fillText(t, px, py); x.shadowBlur = 0; };
  H.forEach((t, i) => { const X = (i % 4) * 512, Y = (i >> 2) * 256; x.strokeStyle = '#bbb'; x.lineWidth = 7; if (i % 3) x.strokeRect(X + 20, Y + 20, 472, 216); if (i % 4 == 0) { x.fillStyle = '#555'; x.fillRect(X + 20, Y + 20, 472, 216); } let fs = Math.min(120, 760 / t.length * 1.15); glow(t, X + 256, Y + 132, `800 ${fs}px "Barlow Condensed",sans-serif`); });
  W.forEach((t, i) => { const X = (i % 16) * 128, Y = 1024; x.strokeStyle = '#ccc'; x.lineWidth = 6; if (i % 2) x.strokeRect(X + 10, Y + 10, 108, 492); [...t].forEach((ch, k) => glow(ch, X + 64, Y + 256 + (k - (t.length - 1) / 2) * 84, '800 92px "Barlow Condensed",sans-serif')); });
  const J = ['ネオン', 'ラーメン', 'ホテル', 'カラオケ', '居酒屋', '月光', '電気街', '寿司'];
  if (/Android|Windows|Mac/.test(navigator.userAgent)) J.forEach((t, i) => { const X = i * 2 * 128, Y = 1024; x.fillStyle = '#000'; x.fillRect(X, Y, 128, 512); x.strokeStyle = '#ddd'; x.lineWidth = 7; x.strokeRect(X + 10, Y + 10, 108, 492); const n = t.length, st = Math.min(118, 460 / n); [...t].forEach((ch, k) => glow(ch, X + 64, Y + 256 + (k - (n - 1) / 2) * st, `700 ${Math.min(94, st * .92)}px "Noto Sans JP","Yu Gothic","Noto Sans CJK JP",sans-serif`)); });
  // billboards: original posters for invented brands
  for (let i = 0; i < 4; i++) { const X = i * 512, Y = 1536; x.save(); x.beginPath(); x.rect(X, Y, 512, 512); x.clip(); const P = [['#ff2f92', '#5b1bd6', '#ffd1ec'], ['#19c3ff', '#0b2f8a', '#e9fbff'], ['#ff5fa8', '#ffb36b', '#3a0f4f'], ['#7b2cff', '#12d6c5', '#f3ecff']][i], g = x.createLinearGradient(X, Y, X + 300, Y + 512); g.addColorStop(0, P[0]); g.addColorStop(1, P[1]); x.fillStyle = g; x.fillRect(X, Y, 512, 512); x.fillStyle = P[2];
    if (i == 0) { x.globalAlpha = .95; x.beginPath(); x.arc(X + 350, Y + 170, 120, 0, 7); x.fill(); x.globalAlpha = 1; x.fillStyle = '#1a0838'; x.beginPath(); x.moveTo(X, Y + 340); for (let k = 0; k <= 16; k++) x.lineTo(X + k * 32, Y + 300 - (rnd() * 110 | 0) * (k % 3 ? 1 : .3)); x.lineTo(X + 512, Y + 360); x.lineTo(X, Y + 360); x.fill(); }
    if (i == 1) { for (let k = 0; k < 22; k++) { x.globalAlpha = .2 + rnd() * .6; x.beginPath(); x.arc(X + rnd() * 512, Y + rnd() * 330, 8 + rnd() * 46, 0, 7); x.fill(); } x.globalAlpha = 1; x.fillStyle = '#fff'; x.beginPath(); x.roundRect(X + 206, Y + 50, 100, 260, 30); x.fill(); x.fillStyle = '#ff2f6d'; x.fillRect(X + 206, Y + 140, 100, 90); }
    if (i == 2) { for (let k = 6; k > 0; k--) { x.globalAlpha = .9; x.fillStyle = k % 2 ? P[2] : '#fff3e4'; x.beginPath(); x.arc(X + 170, Y + 190, k * 26, 0, 7); x.fill(); } x.globalAlpha = 1; x.fillStyle = '#fff'; for (let k = 0; k < 9; k++) x.fillRect(X + 350 + k * 14, Y + 190 - 30 - Math.abs(Math.sin(k * 1.3)) * 80, 8, 60 + Math.abs(Math.sin(k * 1.3)) * 160); }
    if (i == 3) { x.lineWidth = 16; x.strokeStyle = '#fff'; for (let k = 0; k < 7; k++) { x.globalAlpha = 1 - k * .12; x.beginPath(); x.moveTo(X - 20, Y + 90 + k * 34); x.bezierCurveTo(X + 180, Y + k * 40, X + 300, Y + 330 - k * 10, X + 540, Y + 70 + k * 36); x.stroke(); } x.globalAlpha = 1; }
    x.fillStyle = i ? '#000000b0' : '#000'; x.fillRect(X, Y + 356, 512, 156); x.fillStyle = '#fff'; x.font = 'italic 800 108px "Barlow Condensed"'; x.fillText(['WETLINE', 'VELA COLA', 'NOTTE FM', 'OROBICA'][i], X + 256, Y + 436); x.restore(); }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.colorSpace = THREE.NoColorSpace; return t;
}

const NEON = [[1, .10, .55], [.08, .72, 1], [1, .16, .75], [.55, .18, 1], [.1, .95, .85], [1, .14, .24], [1, .30, .70], [.55, .78, 1]];

export function buildCity(track, density = 1) {
  const def = track.def, sc = new THREE.Scene(), R = rng(def.seed), hw = track.hw, len = track.len, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), P = {}, lamps = [], stats = { inst: 0 };
  U.uHW.value = hw; U.uLen.value = len; const nl = Math.round(len / 30), LD = len / nl; U.uLampD.value = LD; U.uLampCol.value.setRGB(...def.lamp); const T = track.tun; U.uTun.value.set(T[0]?.[0] ?? -99, T[0]?.[1] ?? -99, T[1]?.[0] ?? -99, T[1]?.[1] ?? -99);
  U.uSigns.value?.dispose?.(); U.uSigns.value = signAtlas(R);
  const pm = propMat(), glow = new Float32Array(1024 * 2 * 3), addGlow = (s, side, col, k) => { const c = s / len * 1024; for (let j = -12; j <= 12; j++) { const i = ((Math.round(c + j) % 1024) + 1024) % 1024, m = len / 1024, w = Math.exp(-((j * m) ** 2) / 60) * k; const o = (side > 0 ? 1024 : 0) + i; for (let q = 0; q < 3; q++) glow[o * 3 + q] += col[q] * w; } };
  // --- road ribbons
  const swW = 15, rib = [[-hw, 0, hw, 0, 0, 14], [-hw - swW, .16, -hw - .25, .16, 1, 4], [hw + .25, .16, hw + swW, .16, 1, 4], [-hw - .25, .16, -hw, 0, 2, 1], [hw, 0, hw + .25, .16, 2, 1]], road = roadMat(); const n = track.n, CH = 16;
  for (let ch = 0; ch < CH; ch++) { const a = Math.floor(ch * n / CH), b = Math.floor((ch + 1) * n / CH), pos = [], nor = [], st = [], tt = [], ix = [];
    for (const [t0, y0, t1, y1, kind, cols] of rib) { const base = pos.length / 3; for (let i = a; i <= b; i++) { const k = i % n; for (let c = 0; c <= cols; c++) { const u = c / cols, t = t0 + (t1 - t0) * u; pos.push(track.x[k] + track.tz[k] * t, y0 + (y1 - y0) * u, track.z[k] - track.tx[k] * t); if (kind == 2) { const sg = -Math.sign(t0); nor.push(track.tz[k] * sg * .85, .5, -track.tx[k] * sg * .85); } else nor.push(0, 1, 0); st.push(i * track.ds, t, kind, 0); tt.push(track.tx[k], track.tz[k]); } }
      const w = cols + 1; for (let i = 0; i < b - a; i++) for (let c = 0; c < cols; c++) { const o = base + i * w + c; ix.push(o, o + w, o + 1, o + 1, o + w, o + w + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(st, 4)); g.setAttribute('aT', new THREE.Float32BufferAttribute(tt, 2)); g.setIndex(ix); const m = new THREE.Mesh(g, road); road.side = THREE.DoubleSide; m.layers.enable(1); m.layers.set(3); m.layers.enable(1); sc.add(m); }
  const gnd = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: uni({}), vertexShader: 'varying vec3 vP;void main(){vP=position+vec3(0.,-.12,0.);gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}', fragmentShader: COMMON + 'varying vec3 vP;void main(){gl_FragColor=vec4(fogIt(vec3(.006,.006,.007)*(.5+texture2D(uNoise,vP.xz*.03).r),vP),0.);}' })); gnd.layers.set(3); sc.add(gnd);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 14), skyMat()); sky.frustumCulled = false; sky.renderOrder = -10; sky.layers.enable(1); sc.add(sky);

  // --- helpers
  const place = (inst, s, t, y = 0, yaw = 0, sx = 1, sy = 1, sz = 1, col) => { track.at(s, t, P); Q.setFromAxisAngle(Y, P.yaw + yaw); M.compose(new THREE.Vector3(P.x, y, P.z), Q, new THREE.Vector3(sx, sy, sz)); inst.add(M, s, t, P.tx, P.tz, col); };
  const cellS = 24, grid = new Map(); for (let i = 0; i < n; i++) { const k = Math.floor(track.x[i] / cellS) + ',' + Math.floor(track.z[i] / cellS); (grid.get(k) || grid.set(k, []).get(k)).push(i); }
  const dTrack = (x, z) => { let m = 1e9; const a = Math.floor(x / cellS), b = Math.floor(z / cellS); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const k of grid.get((a + i) + ',' + (b + j)) || []) m = Math.min(m, Math.hypot(track.x[k] - x, track.z[k] - z)); return m; };

  // --- facades
  const bA = [], bB = [], bC = [], bS = [];
  const signs = []; const cor = new Inst(new GB().box(1, .5, .5, 0, 0, .1, '#6b665c').box(1, .18, .8, 0, .3, .2, '#7a756a').done(), pm, sc);
  const balc = new Inst(new GB().box(2.6, .14, 1.2, 0, 0, .6, '#59554d').box(2.6, .06, .05, 0, 1, 1.18, '#1b1b1d', 0, .4).box(.05, .06, 1.2, -1.28, 1, .6, '#1b1b1d', 0, .4).box(.05, .06, 1.2, 1.28, 1, .6, '#1b1b1d', 0, .4).add(rails(2.6, 12, 1.0), new THREE.Matrix4().makeTranslation(0, .5, 1.18), '#1b1b1d', 0, .4).done(), pm, sc);
  const ac = new Inst(new GB().box(.85, .6, .35, 0, 0, .2, '#8d8d88', 0, .5).cyl(.23, .23, .04, .1, 0, .39, '#222', 0, .5, Math.PI / 2, 0, 12).box(.04, .5, .3, -.3, -.4, .15, '#333').box(.04, .5, .3, .3, -.4, .15, '#333').done(), pm, sc);
  const pipe = new Inst(new GB().cyl(.07, .07, 1, 0, .5, .1, '#4c4a46', 0, .4, 0, 0, 6).done(), pm, sc);
  const awn = new Inst(new GB().box(3.4, .06, 1.5, 0, 0, .7, '#ffffff', 0, .8, 0, .32).box(3.4, .3, .03, 0, -.38, 1.42, '#ffffff', 0, .8).done(), pm, sc);
  const roof = new Inst(new GB().box(3, 2.4, 2.2, 0, 1.2, 0, '#3a3a3c').cyl(.03, .03, 7, 1, 3.5, 0, '#222').box(.12, .12, .12, 1, 7, 0, '#ff2010', 9).box(1.4, 1.2, 1.4, -3, .6, .6, '#55565a').done(), pm, sc);
  const tank = new Inst(new GB().cyl(1.7, 1.7, 3, 0, 4, 0, '#4a3324', 0, .8, 0, 0, 16).cyl(1.8, .1, 1.1, 0, 6, 0, '#2c2420', 0, .8, 0, 0, 16).cyl(.09, .09, 2.6, 1.1, 1.3, 1.1, '#222').cyl(.09, .09, 2.6, -1.1, 1.3, 1.1, '#222').cyl(.09, .09, 2.6, 1.1, 1.3, -1.1, '#222').cyl(.09, .09, 2.6, -1.1, 1.3, -1.1, '#222').done(), pm, sc);
  const fire = new Inst(fireEscape().done(), pm, sc);
  function rails(w, k, h) { const g = new GB(); for (let i = 0; i <= k; i++) g.box(.025, h, .025, -w / 2 + w * i / k, 0, 0, '#fff'); const d = g.done(); return d; }
  function fireEscape() { const g = new GB(), c = '#2a1d17'; g.box(4, .06, 1.1, 0, 0, .55, c).box(4, .05, .04, 0, 1, 1.08, c).box(4, .04, .04, 0, .55, 1.08, c); for (let i = 0; i < 9; i++) g.box(.03, 1, .03, -2 + i * .5, .5, 1.08, c); g.box(3.9, .1, .08, 0, 1.62, .75, c, 0, .6, 0, 0, .70).box(3.9, .1, .08, 0, 1.62, .35, c, 0, .6, 0, 0, .70); for (let i = 0; i < 10; i++) g.box(.26, .03, .5, -1.3 + i * .29, .2 + i * .33, .55, c); return g; }
  const addB = (s, t, w, h, d, style, y = 0) => { track.at(s, t, P); const side = Math.sign(t); const zx = -side * P.tz, zz = side * P.tx; // facing the road
    bA.push(P.x, P.z, zx, zz); bB.push(w, h, d, Math.floor(R() * 800)); bC.push(style, s, t, y); bS.push(s); return { x: P.x, z: P.z, zx, zz }; };
  const okB = (s, t, w, d, clr) => { track.at(s, t, P); const side = Math.sign(t), zx = -side * P.tz, zz = side * P.tx, xx = zz, xz = -zx; for (const a of [-.5, 0, .5]) for (const b of [-.5, .5]) if (dTrack(P.x + xx * a * w + zx * b * d, P.z + xz * a * w + zz * b * d) < clr) return false; return true; };
  const face = side => side > 0 ? -Math.PI / 2 : Math.PI / 2; // yaw so local +z looks at the road
  const set = def.set;
  for (const side of [-1, 1]) { let s = 0; while (s < len - 8) { const w = def.port ? 18 + R() * 22 : 13 + R() * 15, d = 14 + R() * 8, mid = s + w / 2; s += w + (R() < .10 ? 4 : .05); if (track.inTun(mid)) continue; const t = side * (hw + set + d / 2); if (!okB(mid, t, w, d, hw + 3.2)) continue;
      let h = def.hMin + Math.pow(R(), 1.6) * (def.hMax - def.hMin); const st = def.style[R() * 4 | 0]; h = Math.round(h / 3.25) * 3.25 + 5.7; addB(mid, t, w, h, d, st); const tf = side * (hw + set), ya = face(side); stats.inst++;
      if (R() < def.neon * .9) { const col = NEON[R() * 8 | 0]; if (R() < .55) { const vh = 3.4 + R() * 2.4; signs.push([mid + (R() - .5) * w * .8, side * (hw + set - .85), 5.6 + vh / 2 + R() * 3, 0, 1.3, vh, col, 16 + (R() * 16 | 0)]); } else signs.push([mid, side * (hw + set - .22), 5.2 + R() * 2.2, ya, 5.4, 2.6, col, R() * 16 | 0]); addGlow(mid, side, col, .34); }
      if (R() < .12 && h > 24) { const col = [.8, .85, 1]; signs.push([mid, side * (hw + set - .3), 13 + R() * 5, ya, 9, 7.5, [.75, .75, .75], 32 + (R() * 4 | 0)]); addGlow(mid, side, NEON[R() * 8 | 0], .35); }
      const sc2 = .45 + R() * .5; addGlow(mid, side, [1 * sc2, .72 * sc2, .46 * sc2], .26);
      if (st != 2) { place(cor, mid, tf, h - .3, ya, w + .3, 1.4, 1.2); place(cor, mid, tf, st == 0 ? 4.7 : 4.65, ya, w, .8, .8); }
      if (!def.port && st != 2) { const fl = Math.floor((h - 5.7) / 3.25); if (st == 0 && R() < .6 && w > 15) { const o = (R() - .5) * (w - 6); for (let f = 0; f < Math.min(fl, 9); f++) place(fire, mid + o, tf, 5.3 + f * 3.25, ya); }
        for (let f = 0; f < fl && f < 14; f++) for (let c = 0; c < 4; c++) { const o = (c - 1.5) * w / 4.4, y = 4.6 + f * 3.25 + .35; if (st == 3 && (c == 1 || c == 2)) place(balc, mid + o, tf, y, ya); else if (R() < .16) place(ac, mid + o + .8, tf, y + .2, ya); } }
      for (let k = 0; k < 2; k++) place(pipe, mid + (R() - .5) * w * .95, tf, 0, ya, 1, h - 1, 1);
      if (!def.port && R() < .55) for (let k = 0; k < 3; k++) if (R() < .6) place(awn, mid + (k - 1) * w / 3.2, tf, 3.75, ya, 1, 1, 1, [[.5, .04, .05], [.05, .2, .14], [.5, .4, .2], [.06, .09, .25]][R() * 4 | 0]);
      if (h < 90) { if (R() < .6) place(roof, mid, t, h, R() * 6); if (R() < .35 && st == 0) place(tank, mid + 3, t, h, R()); }
      // second row behind, taller
      const w2 = w * 1.35, d2 = 22; if (okB(mid, side * (hw + set + d + 8 + d2 / 2), w2, d2, hw + 8)) addB(mid, side * (hw + set + d + 8 + d2 / 2), w2, h * (1.15 + R() * .9) + 8, d2, def.style[R() * 4 | 0]);
  } }
  const bea = new Inst(new GB().box(.9, .9, .9, 0, 0, 0, '#ff1a10', 14).done(), pm, sc, [0, 1]);
  // distant skyline
  let cx = 0, cz = 0; for (let i = 0; i < n; i++) { cx += track.x[i] / n; cz += track.z[i] / n; }
  const maxR = Math.max(...Array.from(track.x, (x, i) => Math.hypot(x - cx, track.z[i] - cz)));
  for (let i = 0; i < 260; i++) { const a = R() * 6.283, r = R() < .45 ? R() * maxR * .8 : maxR + 60 + R() * 260, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, w = 22 + R() * 26; if (dTrack(x, z) < hw + 58) continue; const f = R() * 6.28; bA.push(x, z, Math.sin(f), Math.cos(f)); bB.push(w, (def.port ? 25 : 45) + R() * (def.port ? 60 : 150), w * (.7 + R() * .5), 1000 + (R() * 800 | 0)); bC.push([1, 2, 2, 0][R() * 4 | 0], track.near(x, z).s, 90, 0); bS.push(track.near(x, z).s); if (i % 2 == 0) for (const o of [-.45, .45]) { M.makeTranslation(x + o * w * Math.cos(f), bB.at(-3) + .5, z - o * w * Math.sin(f)); bea.add(M, track.near(x, z).s, 60, 0, 1); } }
  { const mat = facadeMat(), cube = new THREE.BoxGeometry(1, 1, 1), N = bS.length, CH2 = 18, bins = Array.from({ length: CH2 }, () => []); for (let i = 0; i < N; i++) bins[Math.min(CH2 - 1, Math.max(0, bS[i] / len * CH2 | 0))].push(i); stats.b = N;
    for (const b of bins) { if (!b.length) continue; const g = new THREE.InstancedBufferGeometry(); g.index = cube.index; g.attributes.position = cube.attributes.position; g.attributes.normal = cube.attributes.normal; g.instanceCount = b.length; const bb = new THREE.Box3(); for (const [k, src] of [['iA', bA], ['iB', bB], ['iC', bC]]) { const f = new Float32Array(b.length * 4); b.forEach((i, j) => f.set(src.slice(i * 4, i * 4 + 4), j * 4)); g.setAttribute(k, new THREE.InstancedBufferAttribute(f, 4)); }
      b.forEach(i => { const r = Math.hypot(bB[i * 4], bB[i * 4 + 2]) / 2; bb.expandByPoint(new THREE.Vector3(bA[i * 4] - r, 0, bA[i * 4 + 1] - r)); bb.expandByPoint(new THREE.Vector3(bA[i * 4] + r, bB[i * 4 + 1], bA[i * 4 + 1] + r)); }); g.boundingSphere = bb.getBoundingSphere(new THREE.Sphere()); const m = new THREE.Mesh(g, mat); m.layers.enable(1); sc.add(m); } }

  // --- street furniture
  const lampG = new GB().cyl(.13, .08, 8.6, 0, 4.3, 0, '#26282b', 0, .4).cyl(.2, .2, .7, 0, .35, 0, '#1c1d20', 0, .4).box(.09, .09, 2.4, 0, 8.72, 1.1, '#26282b', 0, .4, 0, -.06).box(.34, .13, .85, 0, 8.74, 2.45, '#1c1d20', 0, .4);
  const lamp = new Inst(lampG.done(), pm, sc, [0, 1]), bulb = new Inst(new GB().box(.27, .035, .72, 0, 8.655, 2.45, '#ffffff', 15).done(), pm, sc, [0, 1]);
  for (const side of [1, -1]) for (let k = 0; k < nl; k++) { const s = (k + (side > 0 ? 0 : .5)) * LD; if (track.inTun(s) || track.inTun(s + 5) || track.inTun(s - 5)) continue; const ya = face(side); place(lamp, s, side * (hw + .85), .1, ya); place(bulb, s, side * (hw + .85), .1, ya, 1, 1, 1, def.lamp); track.at(s, side * (hw - 1.6), P); lamps.push({ x: P.x, z: P.z, s }); }
  const barr = new Inst(def.port ? new GB().box(.45, .35, 3.9, 0, .17, 0, '#8d8a80').box(.28, .5, 3.9, 0, .55, 0, '#8d8a80').box(.3, .12, 3.9, 0, .72, 0, '#a88a20', 0, .6).done() : new GB().box(.05, .30, 4.02, 0, .62, 0, '#a7abb0', 0, .32).box(.09, .05, 4.02, 0, .76, 0, '#b4b8bd', 0, .3).box(.09, .05, 4.02, 0, .49, 0, '#b4b8bd', 0, .3).box(.1, .8, .12, 0, .4, 0, '#6d7074', 0, .4).box(.03, .07, .1, -.04, .64, 0, '#ff5a10', 1.2).done(), pm, sc);
  for (const side of [1, -1]) { const nb = Math.round(len / 4); for (let i = 0; i < nb; i++) place(barr, (i + .5) * len / nb, side * (hw + .42), .1, side > 0 ? 0 : Math.PI, 1, 1, len / nb / 4 * 1.02); }
  const bin = new Inst(new GB().box(1.5, 1.2, .9, 0, .65, 0, '#24423a', 0, .5).box(1.55, .1, .95, 0, 1.3, 0, '#16211e', 0, .5, 0, .08).cyl(.1, .1, .1, .6, .08, .3, '#111').cyl(.1, .1, .1, -.6, .08, .3, '#111').done(), pm, sc), boll = new Inst(new GB().cyl(.09, .08, .95, 0, .47, 0, '#33363a', 0, .4).cyl(.095, .095, .08, 0, .8, 0, '#d8d8d0', 0, .4).done(), pm, sc), box = new Inst(new GB().box(.9, 1.5, .45, 0, .75, 0, '#6a6f6b', 0, .5).box(.8, .02, .5, 0, 1.5, 0, '#444').done(), pm, sc), tree = new Inst(treeG().done(), pm, sc);
  function treeG() { const g = new GB(); g.cyl(.14, .07, 3, 0, 1.5, 0, '#2a211a', 0, .9); for (let i = 0; i < 9; i++) { const a = i * 2.4, l = 1.3 + (i % 3) * .5; g.cyl(.05, .015, l, Math.cos(a) * l * .28, 2.7 + i * .14 + l * .3, Math.sin(a) * l * .28, '#2a211a', 0, .9, Math.sin(a) * .7, -Math.cos(a) * .7, 5); } g.box(1.3, .5, 1.3, 0, .2, 0, '#5b5750'); return g; }
  for (const side of [1, -1]) for (let s = 6; s < len; s += 7.5) { if (track.inTun(s)) continue; const r = R(); const t = side * (hw + 3.6); if (r < .10) place(bin, s, t, .16, face(side)); else if (r < .16) place(box, s, t, .16, face(side)); else if (r < .34) for (let k = 0; k < 4; k++) place(boll, s + k * 1.5, side * (hw + 1.3), .16); else if (r < .42 && !def.port) place(tree, s, side * (hw + 2.3), .16, R() * 6); }
  const palm = new Inst((() => { const g = new GB(); for (let i = 0; i < 7; i++) g.cyl(.20 - i * .013, .19 - i * .013, 1.25, Math.sin(i * .3) * .16, .6 + i * 1.2, 0, '#2b241d', 0, .9, 0, -.05, 7); for (let f = 0; f < 13; f++) { const a = f / 13 * 6.283, u = .5 + (f % 3) * .22; let r = 0, y = 8.75; for (let k = 0; k < 6; k++) { const dr = u - k * .32, l = .56; const cx = Math.cos(a) * (r + Math.cos(dr) * l / 2), cz = Math.sin(a) * (r + Math.cos(dr) * l / 2); const w = [.25, .52, .62, .56, .38, .16][k]; for (const sd of [-1, 1]) g.add(new THREE.BoxGeometry(l * 1.05, .012, w), new THREE.Matrix4().compose(new THREE.Vector3(cx - Math.sin(a) * sd * w * .42, y + Math.sin(dr) * l / 2 - w * .16, cz + Math.cos(a) * sd * w * .42), new THREE.Quaternion().setFromEuler(new THREE.Euler(sd * .45, -a, dr, 'YZX')), new THREE.Vector3(1, 1, 1)), k % 2 ? '#16321c' : '#1d3d22', 0, .55); r += Math.cos(dr) * l; y += Math.sin(dr) * l; } } return g; })().done(), pm, sc);
  const leaf = new Inst((() => { const g = new GB(), q = rng(3); g.cyl(.17, .10, 3.4, 0, 1.7, 0, '#241c16', 0, .9); for (let i = 0; i < 6; i++) { const a = i * 1.05; g.cyl(.07, .02, 2.2, Math.cos(a) * .6, 3.8, Math.sin(a) * .6, '#241c16', 0, .9, Math.sin(a) * .6, -Math.cos(a) * .6, 5); } for (let i = 0; i < 210; i++) { const a = q() * 6.283, h = q() * 2 - 1, r = 1.9 * Math.sqrt(1 - h * h * .8) * (.55 + .45 * q()); g.add(new THREE.PlaneGeometry(.52, .40), new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(a) * r, 5 + h * 1.35, Math.sin(a) * r), new THREE.Quaternion().setFromEuler(new THREE.Euler(q() * 6, q() * 6, q() * 6)), new THREE.Vector3(1, 1, 1)), ['#14291a', '#1b3521', '#0f2015'][i % 3], 0, .5); } return g; })().done(), pm, sc);
  const bbp = new Inst(new GB().cyl(.28, .24, 9, 0, 4.5, 0, '#24272b', 0, .4, 0, 0, 10).box(9.6, 5.5, .35, 0, 11.4, 0, '#15171a', 0, .4).box(9.6, .12, 1, 0, 8.55, 0, '#24272b').box(.2, .08, .3, -3, 8.7, -.9, '#cfe4ff', 6).box(.2, .08, .3, 3, 8.7, -.9, '#cfe4ff', 6).done(), pm, sc, [0, 1]);
  const tl = col => new Inst(new GB().cyl(.12, .09, 6.4, 0, 3.2, 0, '#202327', 0, .4).box(.1, .1, 5.6, 0, 6.3, 2.8, '#202327', 0, .4).box(.36, 1.05, .30, 0, 6.0, 5.2, '#101214', 0, .5).box(.36, 1.05, .30, 0, 6.0, 3.0, '#101214', 0, .5).box(.05, .24, .24, -.19, col ? 5.68 : 6.33, 5.2, col ? '#18ffa0' : '#ff1c12', 16).box(.05, .24, .24, -.19, col ? 5.68 : 6.33, 3.0, col ? '#18ffa0' : '#ff1c12', 16).done(), pm, sc, [0, 1]); const tlR = tl(0), tlG = tl(1);
  if (!def.port) for (const side of [1, -1]) for (let s = 14 + side * 5; s < len; s += 16 + R() * 14) { if (track.inTun(s)) continue; const r = R(); place(r < .5 ? palm : leaf, s, side * (hw + 4.4 + R() * 1.4), .1, R() * 6.28, .9 + R() * .25, .85 + R() * .35, .9 + R() * .25); }
  for (let s = 90, k = 0; s < len - 40; s += 125 + R() * 70, k++) { if (track.inTun(s) || track.inTun(s + 30)) continue; const side = k % 2 ? 1 : -1, t = side * (hw + (def.port ? 4.2 : 6.4)); track.at(s, t, P); if (dTrack(P.x, P.z) < hw + 3.5) continue; place(bbp, s, t, .1, side * .22); signs.push([s - .2, t, 11.4, side * .22, 9.2, 5.1, [.85, .85, .85], 32 + k % 4]); addGlow(s - 6, side, NEON[k % 8], .4); }
  for (let s = 60, k = 0; s < len - 30; s += 210 + R() * 90, k++) if (!track.inTun(s)) for (const side of [1, -1]) place(R() < .5 ? tlR : tlG, s, side * (hw + 1.0), .1, side > 0 ? -Math.PI / 2 - Math.PI / 2 + Math.PI : 0 );
  // overhead cables, gantries, bridges
  const cable = new Inst(new GB().box(1, .03, .03, 0, 0, 0, '#0c0c0e').done(), pm, sc); for (let s = 20; s < len; s += 38 + R() * 40) if (!track.inTun(s)) for (let k = 0; k < 3; k++) place(cable, s + k * .6, 0, 7.6 + R() * 2.4, (R() - .5) * .3, 2 * (hw + set), 1, 1);
  const gan = new Inst(gantry().done(), pm, sc, [0, 1]); function gantry() { const g = new GB(), W = 2 * hw + 3.4; g.box(.35, 7.4, .35, -W / 2, 3.7, 0, '#3b3e42', 0, .4).box(.35, 7.4, .35, W / 2, 3.7, 0, '#3b3e42', 0, .4).box(W, .25, .25, 0, 7.4, .25, '#3b3e42', 0, .4).box(W, .25, .25, 0, 6.6, -.25, '#3b3e42', 0, .4); for (let i = 0; i < 14; i++) g.box(.07, 1.05, .07, -W / 2 + (i + .5) * W / 14, 7, 0, '#3b3e42', 0, .4, 0, 0, i % 2 ? .6 : -.6); for (const x of [-hw / 2, hw / 2]) g.box(4.6, 1.9, .12, x, 6.9, -.42, '#0c5a3a', .85, .5).box(3.6, .12, .02, x, 7.35, -.5, '#e8f4ee', 1.1).box(2.4, .12, .02, x - .4, 6.95, -.5, '#e8f4ee', 1.1).box(.3, .5, .02, x + 1.6, 6.6, -.5, '#e8f4ee', 1.1); return g; }
  for (let s = 180; s < len - 60; s += 330 + R() * 160) if (!track.inTun(s) && !track.inTun(s + 10)) place(gan, s, 0, 0);
  const br = new GB(), BW = 2 * hw + 44; br.box(BW, 1.3, 7, 0, 9.4, 0, '#55524c').box(BW, .9, .25, 0, 10.4, 3.4, '#6b675f').box(BW, .9, .25, 0, 10.4, -3.4, '#6b675f').box(BW, .06, .06, 0, 8.72, 3.3, '#ffd9a8', 3).box(BW, .06, .06, 0, 8.72, -3.3, '#ffd9a8', 3); for (const x of [-1, 1]) br.box(1.1, 8.8, 5, x * (hw + 2.6), 4.4, 0, '#4d4a45'); const brI = new Inst(br.done(), pm, sc, [0, 1]);
  for (let s = len * .37; s < len; s += len * .29) if (!track.inTun(s) && Math.abs(track.at(s, 0, P).k) < .004) place(brI, s, 0, 0);
  // start arch
  const arch = new Inst((() => { const g = new GB(), W = 2 * hw + 2.6; g.box(.5, 8, .6, -W / 2, 4, 0, '#1b1c1f', 0, .35).box(.5, 8, .6, W / 2, 4, 0, '#1b1c1f', 0, .35).box(W + .5, 1.9, .6, 0, 8, 0, '#1b1c1f', 0, .35).box(W + .5, .04, .64, 0, 7.02, 0, '#ff2f92', 2.4).box(W + .5, .04, .64, 0, 8.98, 0, '#2f8bff', 2.4); return g; })().done(), pm, sc, [0, 1]); place(arch, 1, 0, 0); signs.push([.45, 0, 8, 0, 9, 1.75, [.6, .75, .95], 36], [1.55, 0, 8, Math.PI, 9, 1.75, [.6, .75, .95], 36]);
  // port: container stacks and cranes
  if (def.port) { const co = new Inst(contG().done(), pm, sc), cols = [[.45, .08, .05], [.05, .16, .35], [.08, .28, .18], [.5, .28, .05], [.35, .35, .36], [.4, .33, .08]]; function contG() { const g = new GB(); g.box(2.44, 2.6, 12.2, 0, 1.3, 0, '#fff', 0, .55); for (let i = 0; i < 40; i++) g.box(2.52, 2.35, .14, 0, 1.3, -5.9 + i * .303, '#ddd', 0, .55); g.box(2.5, .14, 12.3, 0, 2.55, 0, '#bbb').box(2.5, .14, 12.3, 0, .07, 0, '#bbb'); return g; }
    for (const side of [1, -1]) for (let s = 10; s < len; s += 12.8) { if (track.inTun(s) || R() < .45) continue; const t = side * (hw + 2.9); track.at(s, t, P); if (dTrack(P.x, P.z) < hw + 2.4) continue; const k = 1 + (R() * 3 | 0); for (let y = 0; y < k; y++) place(co, s, t, .16 + y * 2.6, (R() - .5) * .02, 1, 1, 1, cols[R() * 6 | 0]); }
    const cr = new Inst((() => { const g = new GB(), c = '#b5651d'; for (const x of [-7, 7]) for (const z of [-6, 6]) g.box(.8, 34, .8, x, 17, z, c); g.box(15, 1, 1, 0, 34, 6, c).box(15, 1, 1, 0, 34, -6, c).box(1, 1.4, 70, -3, 38, 10, c).box(1, 1.4, 70, 3, 38, 10, c).box(7, 3, 8, 0, 36, -4, '#8d8d88').box(.8, 16, .8, 0, 45, -6, c).box(.3, .3, .3, 0, 53, -6, '#ff2010', 14).box(3, .2, .5, 0, 33.4, 6.4, '#fff', 14); return g; })().done(), pm, sc); for (let i = 0; i < 9; i++) { const s = (i + .5) * len / 9, side = i % 2 ? 1 : -1, t = side * (hw + 44); track.at(s, t, P); if (dTrack(P.x, P.z) > hw + 20) place(cr, s, t, 0, face(side)); } cr.flush(track); co.flush(track); }
  // tunnels
  for (const [a, b] of track.tun) { const seg = new Inst((() => { const g = new GB(), W = hw + 2.2; for (const x of [-1, 1]) { g.box(.5, 6.4, 4.02, x * (W + .25), 3.2, 0, '#8a857a', 0, .5).box(.06, 1.6, 3.9, x * (W - .02), 1.5, 0, '#b8b4a6', 0, .25).box(.12, .10, 4.02, x * (W - .08), 2.5, 0, '#ff9a3a', 2.2); g.box(.7, .5, 4.02, x * (W - .1), 6.2, 0, '#5f5b53'); } g.box(2 * W + 1, .5, 4.02, 0, 6.6, 0, '#6f6b62').box(2 * W, .5, .4, 0, 6.2, 0, '#5a564e'); for (const x of [-3.4, 3.4]) g.box(.3, .1, 1.9, x, 6.28, 0, '#ffe2b8', 13); return g; })().done(), pm, sc, [0, 1]); const nS = Math.round((b - a) / 4); for (let i = 0; i < nS; i++) place(seg, a + (i + .5) * (b - a) / nS, 0, 0); seg.flush(track);
    const por = new Inst(new GB().box(2 * hw + 26, 5, 1.6, 0, 9, 0, '#55524c').box(10, 7, 1.6, -hw - 7.6, 3.5, 0, '#55524c').box(10, 7, 1.6, hw + 7.6, 3.5, 0, '#55524c').box(2 * hw + 4, .14, 1.7, 0, 6.5, 0, '#ffd9a8', 5).done(), pm, sc, [0, 1]); place(por, a, 0, 0); place(por, b, 0, 0); por.flush(track); }
  [cor, ac, pipe, bin, boll, box, tree, cable, roof, palm, leaf].forEach(i => i.det = 1);
  [cor, balc, ac, pipe, awn, roof, tank, fire, lamp, bulb, barr, bin, boll, box, tree, cable, gan, brI, arch, palm, leaf, bbp, tlR, tlG, bea].forEach(i => { stats.inst += i.m.length; i.flush(track); });
  // neon signs
  { const g = new THREE.BoxGeometry(1, 1, 1), N = signs.length, im = new THREE.InstancedMesh(g, signMat(), N), uv = new Float32Array(N * 4), k = new Float32Array(N * 4); signs.forEach(([s, t, y, ya, w, h, col, cell], i) => { track.at(s, t, P); Q.setFromAxisAngle(Y, P.yaw + ya); im.setMatrixAt(i, M.compose(new THREE.Vector3(P.x, y, P.z), Q, new THREE.Vector3(w, h, .22))); let r; if (cell < 16) { const X = cell % 4 / 4, Yy = 1 - ((cell >> 2) + 1) / 8; r = [X, Yy, X + .25, Yy + .125]; } else if (cell < 32) { const X = (cell - 16) / 16; r = [X, .25, X + 1 / 16, .5]; } else if (cell < 36) { const X = (cell - 32) / 4; r = [X, 0, X + .25, .25]; } else r = [0, .02, .25, .075]; uv.set(r, i * 4); k.set([...col, R()], i * 4); });
    g.setAttribute('iUV', new THREE.InstancedBufferAttribute(uv, 4)); g.setAttribute('iK', new THREE.InstancedBufferAttribute(k, 4)); im.frustumCulled = false; im.layers.enable(1); sc.add(im); stats.inst += N; }
  const gd = new Float32Array(1024 * 2 * 4); for (let i = 0; i < 2048; i++) { gd[i * 4] = glow[i * 3]; gd[i * 4 + 1] = glow[i * 3 + 1]; gd[i * 4 + 2] = glow[i * 3 + 2]; gd[i * 4 + 3] = 1; } const half = new Uint16Array(gd.length); for (let i = 0; i < gd.length; i++) half[i] = THREE.DataUtils.toHalfFloat(gd[i]);
  const gt = new THREE.DataTexture(half, 1024, 2, THREE.RGBAFormat, THREE.HalfFloatType); gt.wrapS = THREE.RepeatWrapping; gt.magFilter = gt.minFilter = THREE.LinearFilter; gt.needsUpdate = true; U.uGlow.value?.dispose?.(); U.uGlow.value = gt;
  return { scene: sc, lamps, stats, sky };
}
export function disposeCity(c) { c.scene.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose?.(); o.dispose?.(); } }); }

// Rendering: common GLSL, planar reflections, volumetric light, bloom, motion blur, color grading
import * as THREE from 'three';

export const bytes = n => { const s = atob(globalThis.ASSETS[n]), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; };
export const NSP = 6, NVL = 14, NCAR = 8;
const arr4 = n => Array.from({ length: n }, () => new THREE.Vector4());

// Uniforms shared by every world material (same objects, updated once per frame)
export const U = {
  uTime: { value: 0 }, uWet: { value: 1 }, uRain: { value: 1 }, uHW: { value: 8 }, uLampD: { value: 30 }, uLen: { value: 1000 },
  uLampCol: { value: new THREE.Color(1, .66, .34) }, uTun: { value: new THREE.Vector4(-9, -9, -9, -9) },
  uGlow: { value: null }, uNoise: { value: null }, uAsph: { value: null }, uBrickC: { value: null }, uBrickH: { value: null }, uSigns: { value: null },
  uSpP: { value: arr4(NSP) }, uSpD: { value: arr4(NSP) }, uSpC: { value: arr4(NSP) },
  uTL: { value: arr4(NCAR) }, uCars: { value: arr4(NCAR) },
  uFogCol: { value: new THREE.Color(.018, .022, .03) }, uFogD: { value: .0032 }, uCube: { value: 0 },
  uRefl: { value: null }, uRM: { value: new THREE.Matrix4() }, uReflOn: { value: 1 }, uAmb: { value: new THREE.Color(.013, .021, .032) }, uNG: { value: new THREE.Color(0, 0, 0) }
};

export const COMMON = /*glsl*/`
#define NSP ${NSP}
#define NCAR ${NCAR}
uniform float uTime,uWet,uRain,uHW,uLampD,uLen,uFogD,uCube,uReflOn;
uniform vec3 uLampCol,uFogCol,uAmb,uNG; uniform vec4 uTun;
uniform sampler2D uGlow,uNoise;
uniform vec4 uSpP[NSP],uSpD[NSP],uSpC[NSP],uTL[NCAR],uCars[NCAR];
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 h23(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yxz+33.33);return fract((q.xxy+q.yzz)*q.zyx);}
float inTun(float s){return max(smoothstep(-6.,2.,s-uTun.x)*smoothstep(-6.,2.,uTun.y-s),smoothstep(-6.,2.,s-uTun.z)*smoothstep(-6.,2.,uTun.w-s));}
// Street lamps repeat along the track, so their light is evaluated analytically: no light count limit, no popping
vec3 lampE(float s,float t,float h,vec3 n){
  float tn=inTun(s); vec3 e=vec3(0.);
  for(int i=0;i<2;i++){ float sd=i==0?1.:-1., o=i==0?0.:.5, k=floor(s/uLampD-o);
    for(int j=0;j<2;j++){ vec3 L=vec3((k+o+float(j))*uLampD-s, sd*(uHW-1.6)-t, 8.6-h); float d2=dot(L,L); L*=inversesqrt(d2);
      e+=uLampCol*(smoothstep(.12,.8,L.z)*max(dot(n,L),0.)/(d2+4.)); } }
  e*=62.*(1.-tn);
  float up=5.6-h; e+=tn*vec3(1.,.82,.6)*(.75+.35*cos(s*6.2832/8.))*(n.z*.5+.55)*1.1*smoothstep(-1.,1.,up+1.);
  return e; }
vec3 glowE(float s,float t,float h){ return texture2D(uGlow,vec2(s/uLen,.5+clamp(t/(uHW*4.5),-.25,.25))).rgb*exp(-max(h-3.,0.)*.11); }
vec3 spotE(vec3 p,vec3 n){ vec3 e=vec3(0.);
  for(int i=0;i<NSP;i++){ vec3 L=uSpP[i].xyz-p; float d2=dot(L,L); if(d2>uSpC[i].w*uSpC[i].w)continue; float d=sqrt(d2);L/=d;
    float c=dot(-L,uSpD[i].xyz);
    float k=smoothstep(uSpD[i].w,mix(uSpD[i].w,1.,.55),c); e+=uSpC[i].rgb*k*max(dot(n,L)*.85+.15,0.)/(d*3.+d2*.12+4.)*(1.-d/uSpC[i].w); }
  for(int i=0;i<NCAR;i++){ vec3 L=uTL[i].xyz-p; float d2=dot(L,L); if(d2<160.) e+=vec3(1.,.03,.015)*uTL[i].w*max(dot(n,L)/sqrt(d2)*.6+.3,0.)/(d2+1.5)*(1.-d2/160.); }
  return e; }
// light tubes under the player's car
vec3 neonE(vec2 p){ vec2 d=p-uCars[0].xy; vec2 q=abs(vec2(dot(d,vec2(uCars[0].w,-uCars[0].z)),dot(d,uCars[0].zw)))-vec2(.80,1.75); float sd=length(max(q,0.))+min(max(q.x,q.y),0.); return uNG*(exp(-max(sd,0.)*2.9)*.55+exp(-abs(sd)*8.)*1.3); }
vec3 fogIt(vec3 c,vec3 wp){ vec3 v=wp-cameraPosition; float d=length(v); float f=1.-exp(-d*uFogD-d*d*uFogD*uFogD*.6);
  vec3 fc=uFogCol*(1.+1.6*exp(-max(wp.y,0.)*.03)); return mix(c,fc,f); }
`;

// ---------- generated textures ----------
export function makeNoise(rnd) {
  const S = 512, out = new Uint8Array(S * S * 4), fb = (seedP) => {
    const r = new Float32Array(S * S); let amp = 1, tot = 0;
    for (let o = 4; o <= 256; o *= 2) {
      const g = new Float32Array(o * o).map(() => rnd()); const st = S / o;
      for (let y = 0; y < S; y++) { const fy = y / st, y0 = fy | 0, ty = fy - y0, v = ty * ty * (3 - 2 * ty), a = y0 * o, b = ((y0 + 1) % o) * o;
        for (let x = 0; x < S; x++) { const fx = x / st, x0 = fx | 0, tx = fx - x0, u = tx * tx * (3 - 2 * tx), x1 = (x0 + 1) % o;
          r[y * S + x] += amp * ((g[a + x0] * (1 - u) + g[a + x1] * u) * (1 - v) + (g[b + x0] * (1 - u) + g[b + x1] * u) * v); } }
      tot += amp; amp *= .55;
    }
    let mn = 9, mx = -9; for (const v of r) { if (v < mn) mn = v; if (v > mx) mx = v; } return r.map(v => (v - mn) / (mx - mn));
  };
  const a = fb(), b = fb();
  // pebbles (cellular) for asphalt aggregate
  const C = 96, px = new Float32Array(C * C).map(() => rnd()), py = new Float32Array(C * C).map(() => rnd()), pr = new Float32Array(C * C).map(() => .45 + rnd() * .55), H = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const gx = x / S * C, gy = y / S * C, cx = gx | 0, cy = gy | 0; let m = 0;
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const k = ((cy + j + C) % C) * C + (cx + i + C) % C, dx = cx + i + px[k] - gx, dy = cy + j + py[k] - gy; const v = pr[k] - (dx * dx + dy * dy) * 1.3; if (v > m) m = v; }
    H[y * S + x] = m;
  }
  for (let i = 0; i < S * S; i++) { out[i * 4] = a[i] * 255; out[i * 4 + 1] = b[i] * 255; out[i * 4 + 2] = Math.min(255, H[i] * 255); out[i * 4 + 3] = rnd() * 255; }
  const N = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const g = (X, Y) => H[((Y + S) % S) * S + (X + S) % S], dx = (g(x + 1, y) - g(x - 1, y)) * 1.5, dy = (g(x, y + 1) - g(x, y - 1)) * 1.5, l = 1 / Math.hypot(dx, dy, 1), i = (y * S + x) * 4;
    N[i] = (-dx * l * .5 + .5) * 255; N[i + 1] = (-dy * l * .5 + .5) * 255; N[i + 2] = l * 255; N[i + 3] = H[y * S + x] * 255;
  }
  const mk = d => { const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t; };
  U.uNoise.value = mk(out); U.uAsph.value = mk(N);
}
export async function loadTex(name, mime, srgb, repeat = true) {
  const bmp = await createImageBitmap(new Blob([bytes(name)], { type: mime }), { imageOrientation: 'flipY' });
  const t = new THREE.Texture(bmp); t.flipY = false; t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true; return t;
}

// ---------- fullscreen passes ----------
const VS = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const pass = (fs, u) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false, blending: THREE.NoBlending });

export class Gfx {
  constructor(canvas) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, preserveDrawingBuffer: !!globalThis.__TEST });
    r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping; r.autoClear = false; r.info.autoReset = false;
    this.fs = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.fs.frustumCulled = false; this.fsS = new THREE.Scene(); this.fsS.add(this.fs); this.fsC = new THREE.Camera();
    this.q = { scale: 1, refl: .5, vol: 1, mblur: 1, msaa: 4, env: 1, bloom: 1, grain: 1 };
    this.vcam = new THREE.PerspectiveCamera(); this.prevVP = new THREE.Matrix4(); this.first = true;
    this.pm = new THREE.PMREMGenerator(r);
    this.cubeRT = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType, generateMipmaps: false });
    this.cube = new THREE.CubeCamera(.4, 420, this.cubeRT); this.cube.layers.set(1); this.cube.children.forEach(c => c.layers.set(1)); this.envRT = null; this.face = 0;
    this.lights = { value: arr4(NVL) };
    const D = { value: null }, P = { value: new THREE.Matrix4() };
    this.uv = { tD: D, uIVP: P, uCam: { value: new THREE.Vector3() }, uL: this.lights, uLC: U.uLampCol, uSpP: U.uSpP, uSpD: U.uSpD, uSpC: U.uSpC, uTime: U.uTime, uNoise: U.uNoise, uDens: { value: .02 }, uF: { value: 0 } };
    // Volumetric light: real ray march through lamp cones and headlights, stopped by the depth buffer
    this.mVol = pass(/*glsl*/`varying vec2 vUv;uniform sampler2D tD,uNoise;uniform mat4 uIVP;uniform vec3 uCam,uLC;uniform vec4 uL[${NVL}],uSpP[${NSP}],uSpD[${NSP}],uSpC[${NSP}];uniform float uTime,uDens,uF;
      void main(){ float z=texture2D(tD,vUv).r; vec4 w=uIVP*vec4(vUv*2.-1.,z*2.-1.,1.);w/=w.w; vec3 rd=w.xyz-uCam; float L=min(length(rd),110.); rd=normalize(rd);
        float j=fract(52.9829189*fract(dot(gl_FragCoord.xy+uF*5.588,vec2(.06711056,.00583715)))); vec3 a=vec3(0.); const int N=${globalThis.__LITE ? 14 : 26}; float pt=0.;
        for(int i=0;i<N;i++){ float u=(float(i)+j)/float(N), t=L*u*u; float dt=L*(2.*u)/float(N); vec3 p=uCam+rd*t; vec3 s=vec3(0.);
          for(int k=0;k<${NVL};k++){ if(uL[k].w<=0.)continue; vec3 q=uL[k].xyz-p; float d2=dot(q,q); if(d2>320.)continue; float c=q.y*inversesqrt(d2); s+=uLC*uL[k].w*smoothstep(.70,.97,c)*30./(d2+5.); }
          for(int k=0;k<${NSP};k++){ vec3 q=p-uSpP[k].xyz; float d2=dot(q,q),d=sqrt(d2)+.001; float R=uSpC[k].w; if(d>R)continue; float c=dot(q/d,uSpD[k].xyz); s+=uSpC[k].rgb*smoothstep(mix(uSpD[k].w,1.,.25),1.,c)*(1.-d/R)*(1.-d/R)*.016/(d*.10+1.); }
          float n=texture2D(uNoise,p.xz*.018+vec2(uTime*.012,p.y*.03)).r; a+=s*dt*(.45+1.1*n)*exp(-t*.012); }
        gl_FragColor=vec4(a*uDens,1.); }`, this.uv);
    this.uvb = { t: { value: null }, d: { value: new THREE.Vector2() } };
    this.mBlur = pass(`varying vec2 vUv;uniform sampler2D t;uniform vec2 d;void main(){vec4 c=texture2D(t,vUv)*.3;c+=(texture2D(t,vUv+d*1.4)+texture2D(t,vUv-d*1.4))*.25;c+=(texture2D(t,vUv+d*3.3)+texture2D(t,vUv-d*3.3))*.1;gl_FragColor=c;}`, this.uvb);
    this.uc = { tC: { value: null }, tD: D, tV: { value: null }, uIVP: P, uPVP: { value: new THREE.Matrix4() }, uMB: { value: 1 }, uAsp: { value: 1 }, uCam: this.uv.uCam, uDof: { value: 0 }, uFoc: { value: 6 } };
    // Motion blur (camera reprojection) and lens blur share one set of samples; cars are masked and stay sharp
    this.mComp = pass(/*glsl*/`varying vec2 vUv;uniform sampler2D tC,tD,tV;uniform mat4 uIVP,uPVP;uniform vec3 uCam;uniform float uMB,uAsp,uDof,uFoc;
      void main(){ vec4 c0=texture2D(tC,vUv); vec3 c=c0.rgb;
        if(uMB+uDof>0.&&c0.a<.5){ float z=texture2D(tD,vUv).r; vec4 w=uIVP*vec4(vUv*2.-1.,z*2.-1.,1.);w/=w.w; vec4 p=uPVP*vec4(w.xyz,1.); vec2 v=(vUv-(p.xy/p.w*.5+.5))*uMB; float l=length(v*vec2(uAsp,1.)); v*=min(1.,.06/max(l,1e-5)); l=min(l,.06);
          float d=length(w.xyz-uCam), coc=uDof*clamp(d>uFoc?1.-uFoc/d:(uFoc/d-1.)*.6,0.,1.)*.0085;
          if(l+coc>.0007){ const int N=${globalThis.__LITE ? 10 : 18}; float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); float W=.6; c*=.6;
            for(int i=0;i<N;i++){ float f=(float(i)+.5)/float(N), a=float(i)*2.39996+j*6.2832; vec4 s=texture2D(tC,vUv+v*(fract(f+j)-.5)+vec2(cos(a)/uAsp,sin(a))*sqrt(f)*coc); float k=(1.-step(.5,s.a))*(1.+min(max(s.r,max(s.g,s.b)),6.)*step(.0015,coc)*1.2); c+=min(s.rgb,vec3(24.))*k; W+=k; } c/=W; } }
        gl_FragColor=vec4(c+texture2D(tV,vUv).rgb,1.); }`, this.uc);
    this.ud = { t: { value: null }, p: { value: new THREE.Vector2() }, f: { value: 0 } };
    this.mDown = pass(/*glsl*/`varying vec2 vUv;uniform sampler2D t;uniform vec2 p;uniform float f;vec3 s(vec2 o){vec3 c=min(texture2D(t,vUv+o*p).rgb,vec3(60.));if(f>.5){float l=max(c.r,max(c.g,c.b));c*=max(l-.75,0.)/max(l,1e-4);c/=1.+l*.06;}return c;}
      void main(){vec3 a=s(vec2(0.))*.125;a+=(s(vec2(-2.,-2.))+s(vec2(2.,-2.))+s(vec2(-2.,2.))+s(vec2(2.,2.)))*.03125;a+=(s(vec2(0.,2.))+s(vec2(0.,-2.))+s(vec2(2.,0.))+s(vec2(-2.,0.)))*.0625;a+=(s(vec2(-1.))+s(vec2(1.))+s(vec2(-1.,1.))+s(vec2(1.,-1.)))*.125;gl_FragColor=vec4(a,1.);}`, this.ud);
    this.uu = { t: { value: null }, b: { value: null }, p: { value: new THREE.Vector2() }, k: { value: 1 } };
    this.mUp = pass(`varying vec2 vUv;uniform sampler2D t,b;uniform vec2 p;uniform float k;void main(){vec3 a=vec3(0.);for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){float w=(x==0?2.:1.)*(y==0?2.:1.);a+=texture2D(t,vUv+vec2(x,y)*p).rgb*w;}gl_FragColor=vec4(texture2D(b,vUv).rgb+a/16.*k,1.);}`, this.uu);
    this.uf = { tC: { value: null }, tB: { value: null }, uT: U.uTime, uExp: { value: 1.25 }, uBl: { value: .20 }, uSp: { value: 0 }, uLens: { value: 0 }, uAsp: { value: 1 }, uGr: { value: 1 }, uFade: { value: 0 }, uN2: { value: 0 }, uGrade: { value: 1 } };
    // Film look: ACES tone curve, teal shadows / warm lights, vignette, slight lens fringing, grain, drops on the lens
    this.mFin = pass(/*glsl*/`varying vec2 vUv;uniform sampler2D tC,tB;uniform float uT,uExp,uBl,uSp,uLens,uAsp,uGr,uFade,uN2,uGrade;
      float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
      vec2 drops(vec2 uv,float t){ vec2 o=vec2(0.); for(int k=0;k<2;k++){ float S=k==0?9.:17.; vec2 g=uv*vec2(uAsp,1.)*S; g.y+=t*(k==0?.25:.05); vec2 id=floor(g),f=fract(g)-.5; float r=h(id+float(k)*17.); if(r<.72)continue; vec2 c=(vec2(h(id+3.),h(id+7.))-.5)*.5; vec2 d=f-c; float R=.08+.16*h(id+11.); float l=length(d*vec2(1.,.8)); float life=fract(t*.12+r*7.); float m=smoothstep(R,R*.6,l)*smoothstep(1.,.6,life); o+=-d*m*.55; } return o; }
      vec3 aces(vec3 v){ v=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*v; vec3 a=v*(v+.0245786)-.000090537,b=v*(.983729*v+.432951)+.238081; v=a/b; return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*v,0.,1.); }
      void main(){ vec2 uv=vUv; if(uLens>0.)uv+=drops(vUv,uT)*uLens*.22; vec2 d=uv-.5; float r2=dot(d,d); float ca=(.0016+.004*uSp)*r2*4.;
        vec3 c=vec3(texture2D(tC,uv-d*ca).r,texture2D(tC,uv).g,texture2D(tC,uv+d*ca).b); c+=texture2D(tB,uv).rgb*uBl; c*=uExp; c+=vec3(.02,.05,.13)*uN2*r2;
        c*=1.-r2*.85; c=aces(c*1.5); float l=dot(c,vec3(.2126,.7152,.0722));
        c=mix(c,c*mix(vec3(.62,.96,1.30),vec3(1.0,1.0,1.02),smoothstep(.01,.55,l)),.85*uGrade); c+=vec3(-.003,.002,.007)*(1.-l)*uGrade; c=mix(vec3(l),c,1.10); c=mix(c,c*c*(3.-2.*c),.34);
        c=pow(max(c,0.),vec3(1./2.2)); c+=(h(gl_FragCoord.xy+fract(uT)*91.)-.5)*.028*uGr*(1.-l*.6); gl_FragColor=vec4(c*(1.-uFade),1.); }`, this.uf);
    this.size();
  }
  size() {
    const r = this.r, W = innerWidth || 1280, H = innerHeight || 720, q = this.q; r.setPixelRatio(1);
    const dpr = Math.min(devicePixelRatio || 1, 2), w = Math.max(320, Math.round(W * dpr * q.scale)), h = Math.max(180, Math.round(H * dpr * q.scale));
    r.setSize(Math.round(W * dpr), Math.round(H * dpr), false); this.w = w; this.h = h; this.asp = W / H;
    this.rts?.forEach(t => { t.depthTexture?.dispose(); t.dispose(); }); this.rts = [];
    const rt = (a, b, o = {}) => { const t = new THREE.WebGLRenderTarget(Math.max(1, a | 0), Math.max(1, b | 0), { type: THREE.HalfFloatType, depthBuffer: false, ...o }); this.rts.push(t); return t; };
    this.main = rt(w, h, { depthBuffer: true, samples: q.msaa, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
    this.comp = rt(w, h);
    this.vol = rt(w / 3, h / 3); this.vol2 = rt(w / 3, h / 3);
    this.refl = rt(w * q.refl, h * q.refl, { depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.down = []; this.up = []; for (let i = 1; i <= 6; i++) { this.down.push(rt(w >> i, h >> i)); if (i < 6) this.up.push(rt(w >> i, h >> i)); }
    this.blk = rt(1, 1); U.uRefl.value = this.refl.texture; this.uf.uAsp.value = this.uc.uAsp.value = w / h; this.first = true;
    r.setRenderTarget(this.blk); r.setClearColor(0, 1); r.clear();
  }
  run(m, t) { this.fs.material = m; this.r.setRenderTarget(t); this.r.render(this.fsS, this.fsC); }
  // One mirrored render of the world: the road samples it as a real reflection
  reflect(scene, cam, hide) {
    const v = this.vcam; v.fov = cam.fov; v.aspect = cam.aspect; v.near = cam.near; v.far = cam.far; v.updateProjectionMatrix(); cam.updateMatrixWorld();
    const p = new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld), f = new THREE.Vector3(0, 0, -1).transformDirection(cam.matrixWorld), u = new THREE.Vector3(0, 1, 0).transformDirection(cam.matrixWorld);
    v.position.set(p.x, -p.y, p.z); v.up.set(u.x, -u.y, u.z).negate(); f.y *= -1; v.lookAt(v.position.clone().add(f)); v.updateMatrixWorld();
    v.layers.mask = cam.layers.mask; v.layers.disable(3); if (this.q.lite) v.layers.disable(4); else v.layers.enable(4);
    U.uRM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse);
    hide.forEach(o => { o._v = o.visible; o.visible = false; });
    this.r.setRenderTarget(this.refl); this.r.setClearColor(0, 0); this.r.clear(); this.r.render(scene, v); hide.forEach(o => o.visible = o._v);
  }
  // Moving cube map around the car, so lamps and signs slide across the paint
  env(scene, pos, hide, faces = 2) {
    const c = this.cube, r = this.r; c.position.set(pos.x, 1.0, pos.z); c.updateMatrixWorld(true);
    if (c.coordinateSystem !== r.coordinateSystem) { c.coordinateSystem = r.coordinateSystem; c.updateCoordinateSystem(); }
    const h = hide.map(o => [o, o.visible]); hide.forEach(o => o.visible = false); U.uCube.value = 1;
    for (let i = 0; i < faces; i++) { r.setRenderTarget(this.cubeRT, this.face); r.setClearColor(0, 0); r.clear(); r.render(scene, c.children[this.face]); this.face = (this.face + 1) % 6; }
    U.uCube.value = 0; h.forEach(([o, v]) => o.visible = v);
    if (this.face === 0 || !this.envRT) { this.envRT = this.pm.fromCubemap(this.cubeRT.texture, this.envRT); }
    return this.envRT.texture;
  }
  render(scene, cam, { hide = [], vol = true, still = false } = {}) {
    const r = this.r, q = this.q; r.info.reset(); cam.updateMatrixWorld();
    if (q.refl > 0) { U.uReflOn.value = 1; this.reflect(scene, cam, hide); } else U.uReflOn.value = 0;
    r.setRenderTarget(this.main); r.setClearColor(0, 0); r.clear(); r.render(scene, cam);
    const vp = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.uv.uIVP.value.copy(vp).invert(); this.uv.tD.value = this.main.depthTexture; this.uv.uCam.value.setFromMatrixPosition(cam.matrixWorld);
    let V = this.blk; if (vol && q.vol) { this.uv.uF.value = (this.uv.uF.value + 1) % 8; this.run(this.mVol, this.vol); const b = this.uvb; b.t.value = this.vol.texture; b.d.value.set(1 / this.vol.width, 0); this.run(this.mBlur, this.vol2); b.t.value = this.vol2.texture; b.d.value.set(0, 1 / this.vol.height); this.run(this.mBlur, this.vol); V = this.vol; }
    const c = this.uc; c.tC.value = this.main.texture; c.tV.value = V.texture; c.uPVP.value.copy(this.first ? vp : this.prevVP); c.uMB.value = still ? 0 : q.mblur; this.prevVP.copy(vp); this.first = false; this.run(this.mComp, this.comp);
    if (q.bloom) {
      let src = this.comp; this.down.forEach((t, i) => { this.ud.t.value = src.texture; this.ud.p.value.set(1 / src.width, 1 / src.height); this.ud.f.value = i ? 0 : 1; this.run(this.mDown, t); src = t; });
      for (let i = 4; i >= 0; i--) { this.uu.t.value = src.texture; this.uu.b.value = this.down[i].texture; this.uu.p.value.set(1 / src.width, 1 / src.height); this.uu.k.value = 1; this.run(this.mUp, this.up[i]); src = this.up[i]; }
      this.uf.tB.value = this.up[0].texture;
    } else this.uf.tB.value = this.blk.texture;
    this.uf.tC.value = this.comp.texture; this.uf.uGr.value = q.grain; this.run(this.mFin, null);
  }
}

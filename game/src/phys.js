// Vehicle dynamics (4 wheel loads folded into a two-axle tyre model) and AI drivers
const cl = (v, a, b) => v < a ? a : v > b ? b : v, G = 9.81, L = 2.80, LA = 1.314, LB = 1.486;
const curve = x => Math.sin(1.45 * Math.atan(10.5 * x)); // tyre lateral curve, peak near 10 degrees
export const RATIO = [3.25, 2.12, 1.55, 1.2, .97, .80, .67];
export function specs(M, c) {
  const hp = M.hp * [1, 1.09, 1.19, 1.32][c.eng], kg = M.kg * [1, .955, .905][c.wgt], tyre = [.90, 1, 1.07, 1.14][c.tyre], brk = [.88, 1, 1.12][c.brk];
  const aero = (c.spoiler == 'gt' || c.spoiler == 'swan' ? 1 : c.spoiler == 'lm' ? 1.3 : c.spoiler == 'duck' ? .35 : 0) + c.splitter * .4 + c.diffuser * .4 + c.canards * .2;
  const top = (M.top * Math.cbrt(hp / M.hp) - aero * 3 - c.gear * 7) / 3.6, P = hp * 745.7;
  return { hp: Math.round(hp), kg: Math.round(kg), grip: M.grip * tyre, brk, df: .35 + aero * .55, top, P, drag: P * .86 / top ** 3, red: M.red, idle: 950, drv: M.drv, low: c.ride, nos: [0, 1, 1.6][c.nos], bal: c.bal, topG: top * 1.06 };
}
export function accel(sp) { let v = 0, t = 0; while (v < 27.78 && t < 20) { const mu = sp.grip * 1.18 * (sp.drv == 'AWD' ? 1 : .68); v += Math.min(sp.P * .82 / Math.max(v, 4) / sp.kg, mu * G) * .01; t += .01; } return t + .25; }

export class Player {
  constructor(sp) { this.sp = sp; this.reset(0, 0, 0); this.wet = 1; this.auto = true; this.tc = true; this.abs = true; this.esp = .6; }
  reset(x, z, yaw) { Object.assign(this, { x, z, yaw, vx: 0, vy: 0, r: 0, gear: 1, rpm: this.sp.idle, thr: 0, brk: 0, ax: 0, ay: 0, roll: 0, pitch: 0, spin: 0, slipR: 0, slipF: 0, wheelspin: 0, nos: 1, nosOn: false, shiftT: 0, hold: 0, steer: 0, hit: 0, scrape: 0, bov: 0, lastSh: 0, cut: 0, clutch: 0 }); }
  ratio(g) { if (g === 0) return 0; const v7 = this.sp.topG, k = v7 / (this.sp.red * .97) * RATIO[6]; return g < 0 ? -1 / (k / 3.3) : RATIO[g - 1] / k; } // rpm per m/s
  shift(d) { const n = cl(this.gear + d, -1, 7); if (n === this.gear) return; this.setGear(n); }
  setGear(n) { if (n === this.gear || this.shiftT > 0) return; const tr = Math.abs(this.vx * this.ratio(n)); if (n > 0 && n < this.gear && tr > this.sp.red * 1.06) return; if (n == -1 && this.vx > 4) return; if (this.thr > .5 && n > this.gear) this.bov = 1; this.gear = n; this.shiftT = .11; this.lastSh = 0; }
  step(dt, inp, surf) {
    const s = this.sp; this.lastSh += dt; const mu0 = s.grip * (1.36 - .20 * this.wet) * surf, v = Math.hypot(this.vx, this.vy), av = Math.abs(this.vx);
    let th = inp.thr, br = inp.brk; if (this.auto) { // brake doubles as reverse when stopped
      if (this.gear < 0) { [th, br] = [inp.brk, inp.thr]; if (inp.thr > .1 && av < 1.5) this.gear = 1; } else if (inp.brk > .3 && inp.thr < .05 && av < .8) { this.hold += dt; if (this.hold > .25) { this.gear = -1; this.hold = 0; } } else this.hold = 0; }
    this.thr = th; this.brk = br; this.shiftT = Math.max(0, this.shiftT - dt);
    // steering
    const sl = Math.atan2(this.vy, Math.max(av, 2)); let d = -inp.steer; if (inp.wheel) d *= .62; else { const lim = Math.min(.60, Math.atan(L * mu0 * G / Math.max(v * v, 1)) * 1.5 + .055); d = d * lim; if (v > 8) d += cl(-sl * .62 * -1, -.35, .35) * (inp.steer * sl < 0 ? .3 : 1); }
    this.steer += cl(d - this.steer, -dt * 9, dt * 9); const de = this.steer;
    // loads
    const df = s.df * v * v * .5, W = s.kg * G, tr = s.kg * this.ax * .44 / L, Ff = Math.max(W * LA / L - tr + df * .45, 400), Fr = Math.max(W * LB / L + tr + df * .55, 400);
    // engine
    const g = this.gear, rat = this.ratio(g), wr = Math.abs(this.vx * rat); const cIn = inp.clutch || 0; let coup = g === 0 || this.shiftT > 0 ? 0 : 1 - cl((cIn - .25) / .5, 0, 1);
    let tgt = coup > 0 ? Math.max(wr * (1 + this.wheelspin * .7), s.idle + th * (g == 1 || g == -1 ? 2600 : 900) * (av < 14 ? 1 : 0)) : s.idle + th * (s.red - s.idle); if (coup < 1 && coup > 0) tgt = tgt * coup + (s.idle + th * (s.red - s.idle)) * (1 - coup);
    this.rpm += (tgt - this.rpm) * Math.min(1, dt * (coup > .5 ? 26 : 9)); this.cut = Math.max(0, this.cut - dt); if (this.rpm > s.red) { this.rpm = s.red * .985; this.cut = .05; } this.rpm = Math.max(this.rpm, s.idle * .9);
    const x = this.rpm / s.red, pw = cl(1.32 * x * (1.62 - .82 * x) * .94, .12, 1); this.nosOn = !!(inp.nos && this.nos > .01 && th > .4 && s.nos && g > 0); if (this.nosOn) this.nos = Math.max(0, this.nos - dt * .16 / s.nos); else this.nos = Math.min(1, this.nos + dt * (.018 + Math.min(Math.abs(sl), .5) * (v > 12 ? .10 : 0)));
    let F = 0; if (g !== 0 && coup > 0 && !this.cut) F = Math.min(s.P * pw * (this.nosOn ? 1.42 : 1) * th * .88 / Math.max(wr / Math.abs(rat || 1), 3.2), s.kg * 13) * coup * Math.sign(g); if (wr > s.red * 1.01) F = 0;
    const eb = coup * (1 - th) * (av > 1.5 ? s.kg * (.35 + .5 * RATIO[Math.max(0, g - 1)] / 3.25 * x) : 0) * Math.sign(this.vx);
    const awd = s.drv == 'AWD', capR = mu0 * Fr, capF = mu0 * Ff; let Fxr = F * (awd ? .6 : 1), Fxf = F * (awd ? .4 : 0);
    if (this.tc && !inp.hb) { const m = capR * (.80 - Math.min(.35, Math.abs(sl) * .5)); if (Math.abs(Fxr) > m) Fxr = m * Math.sign(Fxr); if (Math.abs(Fxf) > capF * .7) Fxf = capF * .7 * Math.sign(Fxf); }
    const over = Math.max(0, Math.abs(Fxr) / capR - 1); this.wheelspin += (Math.min(1.4, over * .9) - this.wheelspin) * Math.min(1, dt * 10); if (over > 0) Fxr = capR * .88 * Math.sign(Fxr); Fxf = cl(Fxf, -capF * .85, capF * .85);
    const sg = Math.sign(this.vx) || 1, B = br * s.brk * W * 1.28; let bf = Math.min(B * (.44 + .28 * s.bal + .02), capF * (this.abs ? .93 : 9)), bb = Math.min(B * (.54 - .28 * s.bal), capR * (this.abs ? .88 : 9)); let lockF = 0, lockR = 0; if (!this.abs) { if (bf > capF) { lockF = 1; bf = capF * .78; } if (bb > capR) { lockR = 1; bb = capR * .78; } } if (inp.hb) { bb = Math.max(bb, capR * .60 * inp.hb); lockR = Math.max(lockR, inp.hb); }
    const still = av < .6; if (still && (br > .05 || inp.hb)) { this.vx *= Math.max(0, 1 - dt * 12); bf = bb = 0; } Fxf -= (bf) * sg; Fxr -= (bb + eb) * sg;
    // lateral tyre forces with friction ellipse
    const lv = Math.max(av, 1.5), af = Math.atan2(this.vy + LA * this.r, lv) - de * sg, ar = Math.atan2(this.vy - LB * this.r, lv);
    let ef = Math.sqrt(Math.max(.06, 1 - (Fxf / capF) ** 2)), er = Math.sqrt(Math.max(.10, 1 - (Fxr / capR) ** 2)); if (lockF) ef = .15; if (lockR) er = Math.min(er, 1 - .62 * lockR); if (over > 0) er = Math.min(er, .62 - .2 * Math.min(over, 1)); const lo = cl(v / 3, 0, 1);
    const Fyf = -capF * curve(af) * ef * lo, Fyr = -capR * 1.045 * curve(ar) * er * lo; this.slipF = Math.abs(af) * cl(v / 6, 0, 1); this.slipR = Math.max(Math.abs(ar) * cl(v / 6, 0, 1), this.wheelspin * .5, lockR * (v > 3 ? .3 : 0)); if (lockF) this.slipF = .4;
    const cd = Math.cos(de), sd = Math.sin(de), drag = s.drag * v * this.vx + s.kg * .13 * sg * (av > .3 ? 1 : av);
    const ax = (Fxr + Fxf * cd - Fyf * sd - drag) / s.kg, ay = (Fyr + Fyf * cd + Fxf * sd) / s.kg; let rr = (LA * (Fyf * cd + Fxf * sd) - LB * Fyr) / (s.kg * 1.62);
    if (this.esp > 0 && v > 6) { const want = this.vx * Math.tan(de) / (L * (1 + v * v / 1500)); rr += (want - this.r) * this.esp * (inp.hb ? .3 : 2.0) * (Math.abs(sl) > .12 ? 1.5 : 1); }
    this.vx += (ax + this.vy * this.r) * dt; this.vy += (ay - this.vx * this.r) * dt; this.r += rr * dt; if (v < 3) { const k = Math.min(1, dt * 8 * (1 - v / 3)); this.vy *= 1 - k; this.r += (this.vx * Math.tan(de) / L - this.r) * k; }
    this.yaw += this.r * dt; const S = Math.sin(this.yaw), C = Math.cos(this.yaw); this.x += (S * this.vx + C * this.vy) * dt; this.z += (C * this.vx - S * this.vy) * dt;
    this.ax += (ax - this.ax) * Math.min(1, dt * 9); this.ay += (ay - this.ay) * Math.min(1, dt * 9); this.roll += (this.ay * .0062 - this.roll) * Math.min(1, dt * 9); this.pitch += (-this.ax * .0044 - this.pitch) * Math.min(1, dt * 8);
    this.spin += (lockR && v > 2 ? 0 : this.vx * (1 + this.wheelspin * .8)) / .37 * dt;
    if (this.auto && g > 0 && this.shiftT <= 0 && this.lastSh > .45) { if (this.rpm > s.red * (.90 + .075 * th) && g < 7 && this.wheelspin < .35 && wr > s.red * .8) this.setGear(g + 1); else if (g > 1 && Math.abs(this.vx * this.ratio(g - 1)) < s.red * (.52 + .26 * Math.max(th, br))) this.setGear(g - 1); }
  }
  // continuous barriers on both sides
  walls(tr, q, dt) { this.scrape = Math.max(0, this.scrape - dt * 5); const lim = tr.hw + .30, rel = this.yaw - Math.atan2(q.tx, q.tz), c = Math.abs(Math.cos(rel)), sn = Math.abs(Math.sin(rel)), ext = .98 * c + 2.15 * sn, side = Math.sign(q.t); const pen = Math.abs(q.t) + ext - lim; if (pen <= 0) return 0;
    const nx = -side * q.tz, nz = side * q.tx; this.x += nx * pen; this.z += nz * pen; const S = Math.sin(this.yaw), C = Math.cos(this.yaw); let wx = S * this.vx + C * this.vy, wz = C * this.vx - S * this.vy; const vn = wx * nx + wz * nz; let imp = 0; if (vn < 0) { imp = -vn; wx -= vn * 1.28 * nx; wz -= vn * 1.28 * nz; const tl = 1 - Math.min(.35, imp * .012) - dt * .5; wx *= tl; wz *= tl; const r = Math.sin(rel), al = Math.cos(rel) >= 0 ? -r : r; this.r += al * Math.min(3, imp * .35) * 1; this.yaw += al * Math.min(.05, imp * .006); }
    this.vx = S * wx + C * wz; this.vy = C * wx - S * wz; this.scrape = Math.min(1, Math.hypot(wx, wz) / 25); if (imp > 1.5) this.hit = Math.min(1, imp / 14); this.wside = side; return imp; }
}

export class Rival {
  constructor(tr, s, t, car, sp, skill, traffic = 0) { Object.assign(this, { tr, s, t, car, sp, skill, v: 0, vt: 0, traffic, lane: t, prog: s, lap: 0, spin: 0, yawO: 0, bias: (Math.random() - .5) * 2.2, ax: 0, time: 0, fin: 0, stun: 0 }); this.q = {}; }
  update(dt, all, pl, wet, go) {
    const tr = this.tr, mu = (this.traffic ? .7 : 1.10 * this.skill) * this.sp.grip * (1.30 - .2 * wet); this.stun = Math.max(0, this.stun - dt);
    let vm = this.traffic ? this.traffic : this.sp.top * .97; for (let d = 0; d < 190; d += 7) { const k = Math.abs(tr.at(this.s + d, 0, this.q).k), vc = Math.sqrt(mu * G / Math.max(k * .84, 1e-4)); const a = Math.sqrt(vc * vc + 2 * 8.2 * this.skill * d); if (a < vm) vm = a; }
    if (!this.traffic && pl) { const gap = this.prog - pl.prog; vm *= gap > 60 ? .95 : gap < -90 ? 1.05 : 1; }
    let tgt = this.traffic ? this.lane : tr.line[((this.s / tr.ds | 0) % tr.n + tr.n) % tr.n] * .85 + this.bias;
    for (const o of all) { if (o === this) continue; let ds = o.s - this.s; const l = tr.len; ds = ((ds % l) + l * 1.5) % l - l / 2; if (ds > -4 && ds < 8 + Math.max(0, this.v - o.v) * 1.6 + this.v * .25) { const dt2 = o.t - this.t; if (Math.abs(dt2) < 2.5) { if (!this.traffic) { const side = dt2 > 0 || (Math.abs(o.t) > 2 && o.t > 0) ? -1 : 1; tgt = o.t + side * 2.9; if (Math.abs(tgt) > tr.hw - 1.4) tgt = o.t - side * 2.9; } if (ds > 0 && ds < 7 + (this.v - o.v) * 1.1 && Math.abs(dt2) < 2.0) vm = Math.min(vm, Math.max(o.v - 1, 0)); } } }
    tgt = cl(tgt, -tr.hw + 1.35, tr.hw - 1.35); if (!go) vm = 0; const pow = this.sp.P * .84 / Math.max(this.v, 6) / this.sp.kg, a = this.v < vm ? Math.min(pow, mu * G * (this.sp.drv == 'AWD' ? .9 : .66)) - this.sp.drag * this.v * this.v / this.sp.kg : -Math.min((this.v - vm) * 4, 10.5); this.ax += (a - this.ax) * Math.min(1, dt * 6);
    this.v = Math.max(0, this.v + a * dt * (this.stun > 0 ? .3 : 1)); const wt = cl((tgt - this.t) * .9, -1, 1) * Math.min(3.4, this.v * .12); this.vt += (wt - this.vt) * Math.min(1, dt * 3); this.t += this.vt * dt; if (Math.abs(this.t) > tr.hw - 1.05) { this.t = Math.sign(this.t) * (tr.hw - 1.05); this.vt *= -.3; }
    const P = tr.at(this.s, this.t, this.q); const dS = this.v * dt / Math.max(.6, 1 - P.k * this.t); this.s += dS; this.prog += dS; if (this.s > tr.len) this.s -= tr.len; this.spin += this.v / .37 * dt; this.yawO += (Math.atan2(this.vt, Math.max(this.v, 5)) - this.yawO) * Math.min(1, dt * 7);
    this.k = P.k; this.car.place(P.x, P.z, P.yaw + this.yawO); this.car.pose({ steer: cl(P.k * 3 + this.vt * .02, -.4, .4), spin: this.spin, roll: this.v * this.v * P.k * .005, pitch: -this.ax * .0035 }); const b = this.ax < -2.2; if (b !== this.car.brake) this.car.lights(1, b);
  }
}
// oriented box contact (two circles per car), exchanges momentum along the track frame
export function collide(p, r) {
  const C = r.car, off = [1.25, -1.25]; let hit = 0; const S = Math.sin(p.yaw), K = Math.cos(p.yaw), s2 = Math.sin(C.yaw), k2 = Math.cos(C.yaw); if ((p.x - C.x) ** 2 + (p.z - C.z) ** 2 > 36) return 0;
  for (const a of off) for (const b of off) { const dx = p.x + S * a - C.x - s2 * b, dz = p.z + K * a - C.z - k2 * b, d = Math.hypot(dx, dz), R = 1.92; if (d >= R || d < 1e-3) continue; const nx = dx / d, nz = dz / d, pen = R - d; p.x += nx * pen * .7; p.z += nz * pen * .7; const wx = S * p.vx + K * p.vy, wz = K * p.vx - S * p.vy, q = r.q, rx = q.tx * r.v + q.tz * r.vt, rz = q.tz * r.v - q.tx * r.vt, vn = (wx - rx) * nx + (wz - rz) * nz; r.t -= (nx * q.tz - nz * q.tx) * pen * .3;
    if (vn < 0) { const m = r.sp.kg / (r.sp.kg + p.sp.kg), j = -vn * 1.25; const ax = wx + nx * j * m, az = wz + nz * j * m; p.vx = S * ax + K * az; p.vy = K * ax - S * az; p.r += (a > 0 ? 1 : -1) * (nx * K - nz * S) * j * .09; const jr = j * (1 - m); r.v = Math.max(0, r.v - (nx * q.tx + nz * q.tz) * jr); r.vt -= (nx * q.tz - nz * q.tx) * jr; r.stun = .3; hit = Math.max(hit, -vn); } }
  return hit;
}

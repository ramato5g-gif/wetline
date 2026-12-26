// Keyboard, controllers, steering wheels (Logitech, Moza and any other), separate pedals and shifters, with guided setup
const cl = (v, a, b) => v < a ? a : v > b ? b : v, KEY = 'wetline.input.v1';
export const ACTIONS = [['steer', 'Sterzo', 'a'], ['thr', 'Acceleratore', 'p'], ['brk', 'Freno', 'p'], ['clutch', 'Frizione', 'p'], ['hb', 'Freno a mano', 'p'], ['up', 'Marcia su', 'b'], ['down', 'Marcia giù', 'b'], ['g1', 'Cambio H: 1ª', 'b'], ['g2', 'Cambio H: 2ª', 'b'], ['g3', 'Cambio H: 3ª', 'b'], ['g4', 'Cambio H: 4ª', 'b'], ['g5', 'Cambio H: 5ª', 'b'], ['g6', 'Cambio H: 6ª', 'b'], ['g7', 'Cambio H: 7ª', 'b'], ['gr', 'Cambio H: retro', 'b'], ['nos', 'Nitro', 'b'], ['cam', 'Cambia visuale', 'b'], ['look', 'Guarda dietro', 'b'], ['reset', 'Rimetti in pista', 'b'], ['pause', 'Pausa', 'b'], ['ok', 'Menu: conferma', 'b'], ['back', 'Menu: indietro', 'b']];
export const KEYS = [['Accelera', 'W / ↑'], ['Frena / retro', 'S / ↓'], ['Sterza', 'A D / ← →'], ['Freno a mano', 'Spazio'], ['Nitro', 'Maiusc'], ['Marcia su / giù', 'E / Q'], ['Visuale', 'C'], ['Guarda dietro', 'B'], ['Rimetti in pista', 'R'], ['Pausa', 'Esc']];
const VEND = { '046d': 'Logitech', '346e': 'MOZA', '044f': 'Thrustmaster', '0eb7': 'Fanatec', '3670': 'Simagic', '16d0': 'Simucube', '045e': 'Xbox', '054c': 'PlayStation' };
const LG29 = ['c24f', 'c260', 'c266', 'c267', 'c299', 'c29b', 'c294'], LG920 = ['c262', 'c26d', 'c26e', 'c261'];
export const devInfo = gp => { const id = gp.id.toLowerCase(), m = id.match(/vendor: ?([0-9a-f]{4}).*product: ?([0-9a-f]{4})/) || id.match(/^([0-9a-f]{4})-([0-9a-f]{4})/), v = m?.[1], p = m?.[2]; const name = gp.id.replace(/\s*\(.*$/, '').replace(/^[0-9a-f]{4}-[0-9a-f]{4}-/i, '').trim() || 'Periferica'; const wheel = v == '346e' || v == '0eb7' || v == '3670' || LG29.includes(p) || LG920.includes(p) || /wheel|volante|moza|racing|driving force|pedal|shifter/i.test(gp.id); return { v, p, brand: VEND[v] || '', name, wheel, key: gp.id }; };

export class Input {
  constructor() {
    this.k = {}; this.pk = {}; this.s = { bind: {}, rot: 450, dead: 0, lin: 1, sPed: 1, invert: false }; try { Object.assign(this.s, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
    this.steer = 0; this.thr = 0; this.brk = 0; this.prev = {}; this.seen = new Map(); this.ev = {}; this.blocked = false; this.capture = null; this.hasH = false; this.auto = new Set();
    addEventListener('keydown', e => { if (/INPUT|TEXTAREA/.test(e.target.tagName) && e.target.type != 'range') return; if (!e.repeat) this.ev[e.code] = 1; this.k[e.code] = 1; if (/^(Arrow|Space|Tab)/.test(e.code) && this.game) e.preventDefault(); });
    addEventListener('keyup', e => { this.k[e.code] = 0; }); addEventListener('blur', () => { this.k = {}; });
    addEventListener('gamepadconnected', e => this.onDev?.(e.gamepad, true)); addEventListener('gamepaddisconnected', e => this.onDev?.(e.gamepad, false));
  }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.s)); } catch (e) {} }
  pads() { if (this.fake) return this.fake; if (this.blocked) return []; try { return [...navigator.getGamepads()].filter(Boolean); } catch (e) { this.blocked = true; return []; } }
  dev(key) { return this.pads().find(p => p.id === key); }
  // An axis that has never moved reports 0 in Chrome: ignore it until it has
  live(gp, i) { const k = gp.id + i, v = gp.axes[i]; if (v !== 0) this.seen.set(k, 1); return this.seen.has(k); }
  raw(b) { const g = this.dev(b.d); if (!g) return null; if (b.k == 'b') return g.buttons[b.i]?.value ?? 0; return this.live(g, b.i) ? g.axes[b.i] : null; }
  pedal(b) { const v = this.raw(b); if (v === null) return 0; if (b.k == 'b') return v; return cl((v - b.r) / ((b.f - b.r) || 1) * 1.04 - .02, 0, 1); }
  pressed(b) { const v = this.raw(b); if (v === null) return false; return b.k == 'b' ? v > .5 : (v - b.r) / ((b.f - b.r) || 1) > .55; }
  presets() { // first-time defaults for known wheels
    for (const g of this.pads()) { const I = devInfo(g); if (this.auto.has(g.id)) continue; this.auto.add(g.id); if (!I.wheel || Object.values(this.s.bind).some(b => b && b.d === g.id)) continue; const B = this.s.bind, d = g.id, ax = (i, r, f) => ({ d, k: 'a', i, r, f }), bt = i => ({ d, k: 'b', i }); const put = (a, b) => { if (!B[a]) B[a] = b; };
      if (I.v == '046d' && (LG29.includes(I.p) || LG920.includes(I.p))) { const x = LG920.includes(I.p); put('steer', { d, k: 'a', i: 0, r: -1, f: 1 }); put('thr', ax(x ? 1 : 2, 1, -1)); put('brk', ax(x ? 2 : 5, 1, -1)); put('clutch', ax(x ? 5 : 1, 1, -1)); put('up', bt(4)); put('down', bt(5)); const h = x ? 12 : 12;['g1', 'g2', 'g3', 'g4', 'g5', 'g6', 'gr'].forEach((a, i) => put(a, bt(h + i))); put('ok', bt(0)); put('back', bt(1)); put('nos', bt(x ? 1 : 2)); put('cam', bt(3)); put('pause', bt(x ? 6 : 9)); put('look', bt(x ? 7 : 8)); this.preset = I.brand + ' ' + I.name; }
      else if (I.v == '346e' && g.axes.length) { put('steer', { d, k: 'a', i: 0, r: -1, f: 1 }); this.needSetup = I; }
      else this.needSetup = I; this.save(); } }
  wheelOn() { const b = this.s.bind.steer; return b && this.dev(b.d); }
  poll(dt, game) {
    this.game = game; this.presets(); const B = this.s.bind, k = this.k, o = { steer: 0, thr: 0, brk: 0, clutch: 0, hb: 0, nos: 0, look: 0, wheel: false }, pads = this.pads(); const kb = (a, b) => k[a] || k[b] ? 1 : 0;
    const ks = kb('KeyD', 'ArrowRight') - kb('KeyA', 'ArrowLeft'); this.steer += cl(ks - this.steer, -dt * (ks ? 4.2 : 6), dt * (ks ? 4.2 : 6)); if (ks && Math.sign(ks) != Math.sign(this.steer)) this.steer += ks * dt * 4; const kt = kb('KeyW', 'ArrowUp'), kbk = kb('KeyS', 'ArrowDown'); this.thr += cl(kt - this.thr, -dt * 8, dt * 5); this.brk += cl(kbk - this.brk, -dt * 9, dt * 5); o.steer = this.steer; o.thr = this.thr; o.brk = this.brk; o.hb = k.Space ? 1 : 0; o.nos = k.ShiftLeft || k.ShiftRight ? 1 : 0; o.look = k.KeyB ? 1 : 0;
    const now = {}; const hit = (n, v) => { now[n] = v; return v && !this.prev[n]; };
    const e = { up: this.ev.KeyE, down: this.ev.KeyQ, cam: this.ev.KeyC, reset: this.ev.KeyR, pause: this.ev.Escape || this.ev.KeyP, nav: null, ok: 0, back: 0 };
    // standard controllers
    for (const g of pads) { if (g.mapping !== 'standard' || devInfo(g).wheel) continue; const b = i => g.buttons[i]?.value || 0; let s = g.axes[0]; s = Math.abs(s) < .09 ? 0 : (s - Math.sign(s) * .09) / .91; s = Math.sign(s) * Math.pow(Math.abs(s), 1.5); if (Math.abs(s) > Math.abs(o.steer)) o.steer = s; o.thr = Math.max(o.thr, b(7)); o.brk = Math.max(o.brk, b(6)); o.hb = Math.max(o.hb, b(0)); o.nos = Math.max(o.nos, b(1)); o.look = Math.max(o.look, b(11)); const q = 'p' + g.index; if (hit(q + 'u', b(5) > .5)) e.up = 1; if (hit(q + 'd', b(4) > .5)) e.down = 1; if (hit(q + 'c', b(3) > .5)) e.cam = 1; if (hit(q + 's', b(9) > .5)) e.pause = 1; if (hit(q + 'r', b(8) > .5)) e.reset = 1; if (hit(q + 'ok', b(0) > .5)) e.ok = 1; if (hit(q + 'bk', b(1) > .5)) e.back = 1;[['ArrowUp', 12, 1, -1], ['ArrowDown', 13, 1, 1], ['ArrowLeft', 14, 0, -1], ['ArrowRight', 15, 0, 1]].forEach(([n, i, a, sg]) => { if (hit(q + n, b(i) > .5 || g.axes[a] * sg > .7)) e.nav = n; }); }
    // bound devices
    if (B.steer) { const v = this.raw(B.steer); if (v !== null) { let s = cl((v - B.steer.r) / ((B.steer.f - B.steer.r) || 1) * 2 - 1, -1, 1); const dz = this.s.dead; s = Math.abs(s) < dz ? 0 : (s - Math.sign(s) * dz) / (1 - dz); s = cl(s * (this.s.devRot || 900) / this.s.rot, -1, 1); s = Math.sign(s) * Math.pow(Math.abs(s), this.s.lin); this.wv = s; if (Math.abs(ks) < .5 && Math.abs(this.steer) < .02) { o.steer = s; o.wheel = true; } } }
    for (const a of ['thr', 'brk', 'clutch', 'hb']) if (B[a]) { const p = this.pedal(B[a]); o[a] = Math.max(o[a], a == 'brk' ? Math.pow(p, this.s.sPed) : p); }
    for (const a of ['nos', 'look']) if (B[a] && this.pressed(B[a])) o[a] = 1; for (const a of ['up', 'down', 'cam', 'reset', 'pause', 'ok', 'back']) if (B[a] && hit('b' + a, this.pressed(B[a]))) e[a] = 1;
    // H-pattern: gear follows the lever, neutral when it is out
    o.h = null; const H = ['g1', 'g2', 'g3', 'g4', 'g5', 'g6', 'g7', 'gr'].filter(a => B[a] && this.dev(B[a].d)); if (H.length) { const a = H.find(a => this.pressed(B[a])); if (a) { this.hasH = true; o.h = a == 'gr' ? -1 : +a[1]; } else if (this.hasH) o.h = 0; }
    if (this.touch) { const t = this.touch, x = t.poll(dt); if (game) { if (Math.abs(o.steer) > .05 || o.thr > .1 || o.brk > .1) this.phys = 4; else this.phys = Math.max(0, (this.phys || 0) - dt); if (Math.abs(t.steer) > Math.abs(o.steer)) { o.steer = t.steer; o.wheel = false; } if (!(this.phys > 0 && t.o.tauto)) o.thr = Math.max(o.thr, t.thr); for (const k of ['brk', 'hb', 'nos']) o[k] = Math.max(o[k], t[k]); for (const k in x) e[k] = 1; } }
    // hat switch on wheels (single axis) for menus
    for (const g of pads) if (devInfo(g).wheel && g.axes.length > 9 && this.live(g, 9)) { const v = g.axes[9], d = v < -.9 ? 'ArrowUp' : Math.abs(v + .428) < .1 ? 'ArrowRight' : Math.abs(v - .142) < .1 ? 'ArrowDown' : Math.abs(v - .714) < .1 ? 'ArrowLeft' : null; if (hit('h' + g.index + d, !!d) && d) e.nav = d; }
    this.prev = now; this.ev = {}; if (this.capture) this.doCapture(); o.e = e; return o;
  }
  // wait for the control that moves the most, on any connected device
  listen(kind, cb) { const base = new Map(); for (const g of this.pads()) base.set(g.id, { a: [...g.axes], l: g.axes.map((_, i) => this.live(g, i)), b: g.buttons.map(b => b.value) }); this.capture = { kind, cb, base, best: null, t: 0, ext: new Map() }; }
  doCapture() { const c = this.capture; for (const g of this.pads()) { let B = c.base.get(g.id); if (!B) { c.base.set(g.id, { a: [...g.axes], l: g.axes.map(() => false), b: g.buttons.map(b => b.value) }); continue; }
      if (c.kind != 'a') for (let i = 0; i < g.buttons.length; i++) if (g.buttons[i].value > .6 && B.b[i] < .3) { this.capture = null; return c.cb({ d: g.id, k: 'b', i }); }
      for (let i = 0; i < g.axes.length; i++) { const v = g.axes[i]; if (!this.live(g, i) || Math.abs(v) > 1.01) continue; if (!B.l[i]) { B.l[i] = true; B.a[i] = c.kind == 'a' ? v : Math.abs(v) > .5 ? Math.sign(v) : v; continue; } const k = g.id + '|' + i, m = c.ext.get(k) || { d: g.id, i, r: B.a[i], lo: v, hi: v, far: v }; m.lo = Math.min(m.lo, v); m.hi = Math.max(m.hi, v); if (Math.abs(v - m.r) > Math.abs(m.far - m.r)) m.far = v; m.v = v; c.ext.set(k, m); if (!c.best || (m.hi - m.lo) > (c.best.hi - c.best.lo)) c.best = m; } }
    const b = c.best; if (!b) return; if (c.kind == 'p' && Math.abs(b.far - b.r) > .5 && Math.abs(b.v - b.r) < Math.abs(b.far - b.r) * .25) { this.capture = null; c.cb({ d: b.d, k: 'a', i: b.i, r: b.r, f: b.far }); } if (c.kind == 'b' && Math.abs(b.far - b.r) > .8) { this.capture = null; c.cb({ d: b.d, k: 'a', i: b.i, r: b.r, f: b.far }); } }
  endSteer() { const b = this.capture?.best; if (!b || b.hi - b.lo < .15) return false; const first = b.far; this.capture = null; return { b, lo: b.lo, hi: b.hi }; }
}

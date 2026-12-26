// Phone controls: on-screen wheel, arrows or tilt; pedals; buttons. Only created on touch devices
export const TOUCH = globalThis.__TOUCH ?? (/Android|iPhone|iPad/i.test(navigator.userAgent) || (matchMedia('(pointer:coarse)').matches && navigator.maxTouchPoints > 0));
const cl = (v, a, b) => v < a ? a : v > b ? b : v, I = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
export const buzz = ms => { try { navigator.vibrate?.(ms); } catch (e) {} };
export class Touch {
  constructor(opt) {
    this.o = opt; this.steer = this.thr = this.brk = this.hb = this.nos = this.look = 0; this.ev = {}; this.h = {}; this.a = 0; this.roll = 0; const el = this.el = document.createElement('div'); el.id = 'touch'; el.hidden = true;
    el.innerHTML = `<div class="tw" data-c="wheel"><svg viewBox="0 0 200 200"><circle cx="100" cy="100" r="86"/><path d="M20 92h52M128 92h52M100 128v56"/><circle cx="100" cy="100" r="26"/><path class="mk" d="M100 6v18"/></svg></div>
      <button class="ta l" data-c="left" aria-label="Sinistra">${I('M16 4 7 12l9 8z')}</button><button class="ta r" data-c="right" aria-label="Destra">${I('M8 4l9 8-9 8z')}</button>
      <button class="tp gas" data-c="thr" aria-label="Acceleratore"><i></i><i></i><i></i><i></i></button><button class="tp brk" data-c="brk" aria-label="Freno"><i></i><i></i><i></i></button>
      <button class="tb nos" data-c="nos">Nitro</button><button class="tb hb" data-c="hb">Freno a mano</button><button class="tb up" data-c="up">Marcia +</button><button class="tb dn" data-c="down">Marcia -</button>
      <div class="tt"><button data-c="pause" aria-label="Pausa">${I('M6 4h4v16H6zM14 4h4v16h-4z')}</button><button data-c="cam" aria-label="Visuale">${I('M3 7h4l2-3h6l2 3h4v13H3zM12 9a4 4 0 1 0 0 8 4 4 0 0 0 0-8z')}</button><button data-c="reset" aria-label="Rimetti in pista">${I('M12 4V0L6 6l6 6V7a5.500 5.500 0 1 1-5.500 5.500H3.500A8.500 8.500 0 1 0 12 4z')}</button></div>`;
    document.body.append(el); this.w = el.querySelector('.tw'); this.ptr = new Map();
    el.addEventListener('pointerdown', e => { const b = e.target.closest('[data-c]'); if (!b) return; e.preventDefault(); const c = b.dataset.c; try { b.setPointerCapture(e.pointerId); } catch (x) {} this.ptr.set(e.pointerId, { b, c, a: this.ang(e) }); b.classList.add('on'); this.h[c] = 1; if (['up', 'down', 'pause', 'cam', 'reset'].includes(c)) { this.ev[c] = 1; buzz(12); } else if (c != 'wheel') buzz(8); });
    el.addEventListener('pointermove', e => { const p = this.ptr.get(e.pointerId); if (p?.c != 'wheel') return; const a = this.ang(e); let d = a - p.a; d = Math.atan2(Math.sin(d), Math.cos(d)); p.a = a; this.a = cl(this.a + d, -2.1, 2.1); });
    const up = e => { const p = this.ptr.get(e.pointerId); if (!p) return; this.ptr.delete(e.pointerId); if (![...this.ptr.values()].some(q => q.c == p.c)) { p.b.classList.remove('on'); this.h[p.c] = 0; } }; for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, up);
    el.addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('devicemotion', e => { const g = e.accelerationIncludingGravity; if (g?.x == null) return; const a = screen.orientation?.angle ?? 90, [ux, uy] = a == 90 ? [-g.y, g.x] : a == 270 ? [g.y, -g.x] : a == 180 ? [-g.x, -g.y] : [g.x, g.y]; if (Math.hypot(ux, uy) > 2) this.roll += (Math.atan2(-ux, uy) - this.roll) * .25; });
  }
  ang(e) { const r = this.w.getBoundingClientRect(); return Math.atan2(e.clientY - r.y - r.height / 2, e.clientX - r.x - r.width / 2); }
  show(v, man) { this.el.hidden = !v; if (!v) { this.h = {}; this.ptr.clear(); this.el.querySelectorAll('.on').forEach(b => b.classList.remove('on')); } this.el.dataset.m = this.o.tmode; this.el.classList.toggle('man', !!man); this.el.classList.toggle('auto', !!this.o.tauto); }
  poll(dt) { const h = this.h, o = this.o, r = (k, v, u, d) => this[k] += cl(v - this[k], -dt * d, dt * u); let s = 0; if (o.tmode == 'wheel') { if (!h.wheel) this.a *= Math.exp(-dt * 11); s = this.a / 1.75 * o.tsens; this.w.style.transform = `rotate(${this.a}rad)`; this.steer = cl(s, -1, 1); } else if (o.tmode == 'tilt') { s = this.roll / .5 * o.tsens; s = Math.abs(s) < .04 ? 0 : s; this.steer += (cl(s, -1, 1) - this.steer) * Math.min(1, dt * 14); } else r('steer', (h.right ? 1 : 0) - (h.left ? 1 : 0), 4.5 * o.tsens, 6);
    r('brk', h.brk ? 1 : 0, 6, 10); r('thr', h.thr || (o.tauto && !h.brk && !h.hb) ? 1 : 0, 7, 9); this.hb = h.hb ? 1 : 0; this.nos = h.nos ? 1 : 0; const e = this.ev; this.ev = {}; return e; }
}

/* Interactive research illustrations. Drawn for this site: not real scans or results. */
(() => {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  /* ---------- CT part: a metal flange, then scan it and pull it apart like a slinky ---------- */
  const ct = document.getElementById('ct');
  if (ct) {
    const cv = ct.querySelector('canvas'), g = cv.getContext('2d'), slider = ct.querySelector('input'), btn = ct.querySelector('.scan'), hint = ct.querySelector('.hint'), note = ct.querySelector('.note'), ask = ct.querySelector('.ask');
    const N = 15, HUB = 8, R = 104, F = 900, TAU = Math.PI * 2;
    let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;

    // slices 0-7 are the wide flange with bolt holes, 8-14 the narrower neck
    const ring = (cy, cz, r, n) => Array.from({ length: n }, (_, i) => [cy + r * Math.cos(i / n * TAU), cz + r * Math.sin(i / n * TAU)]);
    const holes = Array.from({ length: 6 }, (_, i) => [R * .75 * Math.cos(i * TAU / 6), R * .75 * Math.sin(i * TAU / 6), R * .105]);
    const bore = [0, 0, R * .3];
    const flange = { r: R, holes: [bore, ...holes] }, neck = { r: R * .54, holes: [bore] };
    for (const q of [flange, neck]) q.outline = [ring(0, 0, q.r, 64), ...q.holes.map(h => ring(h[0], h[1], h[2], h === bore ? 32 : 14))];
    const slices = Array.from({ length: N }, (_, i) => {
      const flaws = [], q = i < HUB ? flange : neck, want = i < HUB ? 2 + i % 3 : 1 + i % 2;
      while (flaws.length < want) {
        const a = rnd() * TAU, r = 3 + rnd() * (i < HUB ? 4 : 1.5), d = lerp(R * .3 + r + 3, q.r - r - 3, rnd()), y = d * Math.cos(a), z = d * Math.sin(a);
        if (q.holes.every(h => h === bore || Math.hypot(h[0] - y, h[1] - z) > h[2] + r + 6) && flaws.every(f => Math.hypot(f.y - y, f.z - z) > 22)) flaws.push({ y, z, r, pts: ring(y, z, r, 12).map(p => [p[0] + rnd() * 2 - 1, p[1] + rnd() * 2 - 1]), mark: ring(y, z, r + 5, 20) });
      }
      // scan artifacts: partial rings around the centre, and streaks between bolt holes
      const marks = [];
      for (let t = 0; t < 80 && marks.length < (i < HUB ? 2 : 1); t++) {
        const d = R * (i < HUB ? .4 + rnd() * .19 : .38 + rnd() * .1), a = rnd() * TAU, len = .9 + rnd() * .8;
        const arc = Array.from({ length: 22 }, (_, j) => [d * Math.cos(a + len * j / 21), d * Math.sin(a + len * j / 21)]);
        if (arc.every(p => flaws.every(f => Math.hypot(f.y - p[0], f.z - p[1]) > f.r + 8)) && marks.every(m => Math.abs(m.d - d) > 6)) marks.push({ d, pts: arc });
      }
      if (i < HUB && i % 2) {
        const n = Math.floor(rnd() * 6), A = holes[n], B = holes[(n + 1) % 6], L = Math.hypot(B[0] - A[0], B[1] - A[1]), u = [(B[0] - A[0]) / L, (B[1] - A[1]) / L];
        for (const o of [-4, 0, 4]) marks.push({ d: 0, pts: [[A[0] + u[0] * 14 - u[1] * o, A[1] + u[1] * 14 + u[0] * o], [B[0] - u[0] * 14 - u[1] * o, B[1] - u[1] * 14 + u[0] * o]] });
      }
      return { k: i - (N - 1) / 2, x: 0, v: 0, out: 0, flaws, marks, q, path: null, z: 0 };
    });

    let on = false, sweep = 0, part = null, open = 0, picked = -1, zoom = 1, zoomTo = 1, yaw = .62, pitch = .2, mx = 0, my = 0, touched = false;
    let scale = 1, w = 0, h = 0, raf = 0, last = 0, visible = false, t = 0;
    const gap = o => 7 + 28 * o;
    slices.forEach(s => s.x = s.k * gap(open));

    const size = () => {
      const d = Math.min(devicePixelRatio || 1, 2); w = cv.clientWidth; h = cv.clientHeight;
      cv.width = w * d; cv.height = h * d; g.setTransform(d, 0, 0, d, 0, 0); scale = w / 600; draw();
    };
    const setOpen = v => { open = clamp(v, 0, 1.12); slider.value = Math.round(clamp(open, 0, 1) * 100); wake(); };
    // the popup about flaws and scan marks: opens by itself after the first scan, then on request
    let told = false;
    const tell = (show, focus) => { note.hidden = !show; ask.hidden = show || !on || !told; if (show) told = true; if (focus) (show ? note.querySelector('button') : ask).focus({ preventScroll: true }); };
    const intro = () => { if (!on || told) return; told = true; tell(w > 420); };   // small screens only get the button
    const label = () => {
      ct.classList.toggle('scanned', on); btn.textContent = on ? 'Show the part' : 'Run CT scan';
      hint.textContent = on ? 'Pull it apart. Tap a slice.' : 'A solid metal part. What is inside?';
    };
    const scan = () => {
      on = !on; label(); tell(false); if (!on) { picked = -1; zoomTo = 1; setOpen(0); }
      if (still) { sweep = on ? 1 : 0; if (on) { setOpen(.65); intro(); } }
      wake();
    };
    const pick = i => { picked = i === picked ? -1 : i; wake(); };
    const used = () => { if (!touched) { touched = true; ct.classList.add('used'); } };

    function step(dt) {
      t += dt;
      const ty = .62 + mx * .3 + (still ? 0 : Math.sin(t * .5) * .05), tp = .2 + my * .28;
      const ease = still ? 1 : 1 - Math.exp(-dt * 7);
      yaw = lerp(yaw, ty, ease); pitch = lerp(pitch, tp, ease); zoom = lerp(zoom, zoomTo, ease);
      if (!still) {
        if (on && sweep < 1) { sweep = Math.min(1, sweep + dt / 1.5); if (sweep === 1) { setOpen(.65); setTimeout(intro, 900); } }
        else if (!on && sweep > 0 && slices.every(s => Math.abs(s.x - s.k * gap(0)) < 4 && s.out < .05)) sweep = Math.max(0, sweep - dt / 1.1);
      }
      slices.forEach((s, i) => {
        const goal = s.k * gap(open);
        if (still) { s.x = goal; s.out = i === picked ? 1 : 0; return; }
        const stiff = 150 / (1 + Math.abs(s.k) * .32);           // outer slices lag, so it wobbles like a slinky
        s.v += ((goal - s.x) * stiff - s.v * 7) * dt; s.x += s.v * dt;
        s.out = lerp(s.out, i === picked ? 1 : 0, 1 - Math.exp(-dt * 8));
      });
    }
    // solid metal between x = a and x = b, lit from the upper left
    const steel = l => { const v = clamp(l, 0, 1); return `rgb(${Math.round(40 + 196 * v)},${Math.round(47 + 196 * v)},${Math.round(62 + 186 * v)})`; };
    function metal(q, a, b, X, Y, S) {
      const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
      const P = (x, u, v) => { const z1 = v * cy - x * sy; return [x * cy + v * sy, u * cp - z1 * sp, u * sp + z1 * cp]; };
      const to = p => { const k = F / (F + p[2]) * S; return [X + p[0] * k, Y + p[1] * k]; };
      const wall = (h, n, dir) => {
        for (let i = 0; i < n; i++) {
          const A = i / n * TAU, B = (i + 1) / n * TAU, m = (A + B) / 2, c = P(b, h[0] + h[2] * Math.cos(m), h[1] + h[2] * Math.sin(m));
          const nv = Math.sin(m) * dir, nu = Math.cos(m) * dir, nz1 = nv * cy, nx = nv * sy, ny = nu * cp - nz1 * sp, nz = nu * sp + nz1 * cp;
          if (-nx * c[0] - ny * c[1] - nz * (F + c[2]) <= 0) continue;
          const d = -.42 * nx - .74 * ny - .52 * nz, l = dir > 0 ? .1 + .5 * Math.max(0, d) + .42 * Math.max(0, d) ** 14 : .03 + .3 * Math.max(0, d);
          const e = [[a, A], [b, A], [b, B], [a, B]].map(([x, t]) => to(P(x, h[0] + h[2] * Math.cos(t), h[1] + h[2] * Math.sin(t))));
          g.beginPath(); e.forEach((p, j) => j ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath();
          g.fillStyle = g.strokeStyle = steel(l); g.lineWidth = .7; g.fill(); g.stroke();
        }
      };
      q.holes.forEach(h => wall(h, h === bore ? 40 : 20, -1));
      wall([0, 0, q.r], 96, 1);
      const face = new Path2D(), rim = new Path2D();
      q.outline.forEach((o, i) => { for (const t of i ? [face] : [face, rim]) { o.forEach((p, j) => { const c = to(P(b, p[0], p[1])); j ? t.lineTo(c[0], c[1]) : t.moveTo(c[0], c[1]); }); t.closePath(); } });
      const o = to(P(b, 0, 0));
      if (g.createConicGradient) {                               // turned metal catches light in wedges
        const c = g.createConicGradient(-2.2 + yaw * .8 + pitch, o[0], o[1]);
        [.86, .5, .4, .52, .74, .5, .38, .5, .86].forEach((v, i) => c.addColorStop(i / 8, steel(v))); g.fillStyle = c;
      } else g.fillStyle = steel(.55);
      g.fill(face, 'evenodd');
      g.lineWidth = Math.max(.7, scale); g.strokeStyle = 'rgba(240,246,255,.55)'; g.stroke(face);
      return rim;
    }
    function draw() {
      if (!w) return;
      g.clearRect(0, 0, w, h);
      const X = w / 2, Y = h * .465, S = scale * zoom, any = Math.max(...slices.map(s => s.out));
      const G = gap(0), lo = -N / 2 * G, step = lo + HUB * G, xs = lerp(-lo, lo, sweep);
      part = null;
      if (sweep < 1) {
        part = metal(flange, lo, Math.min(step, xs), X, Y, S);
        if (xs > step) { const n = metal(neck, step, xs, X, Y, S); part.addPath(n); }
      }
      const order = slices.filter(s => sweep === 1 || s.k * G > xs).map(s => {
        const cp = Math.cos(pitch), sp = Math.sin(pitch), cy = Math.cos(yaw), sy = Math.sin(yaw);
        const x = s.x * cy, z0 = -s.x * sy;
        s.c = [lerp(x, 0, s.out), lerp(-z0 * sp, 0, s.out), lerp(z0 * cp, -190, s.out)];
        s.ya = lerp(yaw, Math.PI / 2, s.out); s.pi = lerp(pitch, 0, s.out); s.z = s.c[2]; return s;
      }).sort((a, b) => b.z - a.z);
      g.lineJoin = 'round';
      for (const s of order) {
        const cy = Math.cos(s.ya), sy = Math.sin(s.ya), cp = Math.cos(s.pi), sp = Math.sin(s.pi);
        const at = p => {
          const x = p[1] * sy, z1 = p[1] * cy, y = p[0] * cp - z1 * sp, z = p[0] * sp + z1 * cp, k = F / (F + s.c[2] + z) * S;
          return [X + (s.c[0] + x) * k, Y + (s.c[1] + y) * k];
        };
        const trace = (path, pts) => { pts.forEach((p, i) => { const q = at(p); i ? path.lineTo(q[0], q[1]) : path.moveTo(q[0], q[1]); }); path.closePath(); };
        const body = new Path2D(), edge = new Path2D();
        s.q.outline.forEach((o, i) => { trace(body, o); if (!i) trace(edge, o); }); s.path = edge;
        const near = clamp(.5 - s.z / 420, 0, 1), dim = lerp(1, .3, any * (1 - s.out)), o = s.out;
        const col = (a, b) => `rgba(${a.map((v, i) => Math.round(lerp(v, b[i], o))).join()},`;
        if (o > .02) { g.fillStyle = `rgba(9,14,28,${.82 * o})`; g.fill(edge); }
        g.fillStyle = col([92, 142, 255], [255, 178, 107]) + (.1 + .1 * near + .12 * o) * dim + ')'; g.fill(body, 'evenodd');
        g.lineWidth = 4 * scale; g.strokeStyle = col([96, 150, 255], [255, 160, 80]) + (.1 + .1 * o) * dim + ')'; g.stroke(body);   // glow
        g.lineWidth = Math.max(.8, 1.15 * scale); g.strokeStyle = col([176, 206, 255], [255, 222, 188]) + (.4 + .5 * near) * dim + ')'; g.stroke(body);
        g.lineWidth = lerp(1.1, 2.2, o) * scale; g.strokeStyle = `rgba(214,140,255,${lerp(.5, .95, o) * dim})`;
        for (const m of s.marks) { g.beginPath(); m.pts.forEach((p, i) => { const c = at(p); i ? g.lineTo(c[0], c[1]) : g.moveTo(c[0], c[1]); }); g.stroke(); }
        for (const f of s.flaws) {
          const p = new Path2D(); trace(p, f.pts); g.fillStyle = `rgba(255,138,61,${lerp(.45, .95, o) * dim})`; g.fill(p);
          if (o > .3) { const m = new Path2D(); trace(m, f.mark); g.lineWidth = 1.8 * scale; g.strokeStyle = `rgba(255,190,130,${(o - .3) / .7})`; g.stroke(m); }
        }
      }
      if (sweep > 0 && sweep < 1) {                              // the scan plane passing through
        const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), b = new Path2D();
        ring(0, 0, R * 1.22, 64).forEach((p, i) => { const z1 = p[1] * cy - xs * sy, z = p[0] * sp + z1 * cp, k = F / (F + z) * S, x = X + (xs * cy + p[1] * sy) * k, y = Y + (p[0] * cp - z1 * sp) * k; i ? b.lineTo(x, y) : b.moveTo(x, y); });
        b.closePath(); g.fillStyle = 'rgba(120,175,255,.14)'; g.fill(b);
        g.lineWidth = 7 * scale; g.strokeStyle = 'rgba(110,170,255,.25)'; g.stroke(b); g.lineWidth = 2 * scale; g.strokeStyle = '#CFE2FF'; g.stroke(b);
      }
    }
    const busy = () => pts.size || Math.abs(zoom - zoomTo) > .002 || slices.some((s, i) => Math.abs(s.v) > .3 || Math.abs(s.out - (i === picked ? 1 : 0)) > .004);
    function frame(now) {
      raf = 0; const dt = Math.min((now - last) / 1000 || .016, .033); last = now;
      step(dt / 2); step(dt / 2); draw();
      if (visible && (!still || busy())) raf = requestAnimationFrame(frame);
    }
    const wake = () => { if (!raf && visible) { last = performance.now(); raf = requestAnimationFrame(frame); } };

    /* pull sideways to open, tap a slice to take it out, pinch to zoom */
    const pts = new Map(); let start = null, pinch = 0;
    const spread = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    const pos = e => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    cv.addEventListener('pointerdown', e => {
      if (e.button) return;
      const p = pos(e); pts.set(e.pointerId, p); try { cv.setPointerCapture(e.pointerId); } catch (_) {}
      if (pts.size === 1) start = { ...p, open, side: p.x < w / 2 ? -1 : 1, moved: false };
      else if (pts.size === 2) { start = null; pinch = spread() / zoomTo; }
      wake();
    });
    cv.addEventListener('pointermove', e => {
      const p = pos(e);
      if (e.pointerType === 'mouse' || pts.size === 1) { mx = p.x / w * 2 - 1; my = p.y / h * 2 - 1; }
      if (pts.has(e.pointerId)) {
        pts.set(e.pointerId, p);
        if (pts.size === 2) { zoomTo = clamp(spread() / pinch, .7, 2.4); used(); }
        else if (start) {
          const dx = p.x - start.x; if (Math.hypot(dx, p.y - start.y) > 6) start.moved = true;
          if (start.moved && sweep === 1) { setOpen(start.open + start.side * dx / (w * .36)); used(); cv.classList.add('pull'); }
        }
      }
      wake();
    });
    const end = e => {
      if (!pts.delete(e.pointerId)) return;
      cv.classList.remove('pull');
      if (open > 1) setOpen(1);
      if (e.type === 'pointerup' && start && !start.moved && !pts.size && sweep < 1) { if (!on && g.isPointInPath(part, start.x * cv.width / w, start.y * cv.width / w)) scan(); }
      else if (e.type === 'pointerup' && start && !start.moved && !pts.size) {
        const d = cv.width / w, hit = [...slices].sort((a, b) => a.z - b.z).find(s => g.isPointInPath(s.path, start.x * d, start.y * d));
        if (hit) { if (open < .3 && picked < 0) setOpen(.6); pick(slices.indexOf(hit)); used(); } else if (picked >= 0) pick(picked);
      }
      if (!pts.size) start = null; wake();
    };
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
    cv.addEventListener('pointerleave', () => { if (!pts.size) { mx = my = 0; wake(); } });
    cv.addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
    cv.addEventListener('wheel', e => { if (!e.ctrlKey) return; e.preventDefault(); zoomTo = clamp(zoomTo * Math.exp(-e.deltaY * .01), .7, 2.4); used(); wake(); }, { passive: false });
    let gz = 1;                                                    // Safari trackpad pinch
    cv.addEventListener('gesturestart', e => { e.preventDefault(); gz = zoomTo; });
    cv.addEventListener('gesturechange', e => { e.preventDefault(); if (pts.size < 2) { zoomTo = clamp(gz * e.scale, .7, 2.4); wake(); } });
    cv.addEventListener('dblclick', () => { zoomTo = 1; wake(); });
    cv.addEventListener('keydown', e => {
      const k = e.key;
      if (k === 'Enter' || k === ' ') { e.preventDefault(); scan(); return; }
      if (sweep < 1 && k.startsWith('Arrow')) return;
      if (k === 'ArrowRight') setOpen(Math.min(1, open + .1)); else if (k === 'ArrowLeft') setOpen(open - .1);
      else if (k === 'ArrowUp' || k === 'ArrowDown') { const n = picked < 0 ? 7 : clamp(picked + (k === 'ArrowUp' ? 1 : -1), 0, N - 1); if (n !== picked) pick(n); }
      else if (k === '+' || k === '=') zoomTo = clamp(zoomTo * 1.2, .7, 2.4); else if (k === '-') zoomTo = clamp(zoomTo / 1.2, .7, 2.4);
      else if (k === 'Escape') { if (!note.hidden) tell(false); if (picked >= 0) pick(picked); zoomTo = 1; } else return;
      e.preventDefault(); used(); wake();
    });
    slider.addEventListener('input', () => { if (sweep < 1) { slider.value = 0; return; } setOpen(slider.value / 100); used(); });
    btn.addEventListener('click', scan);
    ask.addEventListener('click', () => tell(true, true));
    note.querySelector('button').addEventListener('click', () => tell(false, true));
    note.addEventListener('keydown', e => { if (e.key === 'Escape') tell(false, true); });

    new ResizeObserver(size).observe(cv);
    new IntersectionObserver(([e]) => {
      visible = e.isIntersecting; wake();
    }, { threshold: .35 }).observe(cv);
    slider.value = 0; label();
  }

  /* ---------- Eye: shine a light around, and see what glaucoma changes ---------- */
  const eye = document.getElementById('eye');
  if (eye) {
    const view = eye.querySelector('.view'), slider = eye.querySelector('input'), out = eye.querySelector('output');
    const cup = eye.querySelectorAll('.cup'), rest = [65, 49];
    const light = (x, y) => { eye.style.setProperty('--x', x + '%'); eye.style.setProperty('--y', y + '%'); eye.style.setProperty('--px', (50 - x) / 50); eye.style.setProperty('--py', (50 - y) / 50); };
    const change = () => {
      const v = slider.value / 100, r = .3 + .58 * v;               // the pale cup grows as nerve fibres are lost
      cup.forEach(c => { c.setAttribute('rx', 40 * r); c.setAttribute('ry', 44 * r); });
      eye.style.setProperty('--sick', v); out.textContent = v < .2 ? 'Healthy nerve: small pale center' : v < .7 ? 'Nerve fibers dying: the center grows' : 'Glaucoma: most nerve fibers are gone';
      slider.setAttribute('aria-valuetext', out.textContent);
    };
    const zoom = (to = !eye.classList.contains('near')) => { eye.classList.toggle('near', to); view.setAttribute('aria-pressed', to); eye.classList.add('used'); };
    view.addEventListener('pointermove', e => { const r = view.getBoundingClientRect(); light((e.clientX - r.left) / r.width * 100, (e.clientY - r.top) / r.height * 100); eye.classList.add('lit'); });
    view.addEventListener('pointerleave', () => { light(...rest); eye.classList.remove('lit'); });
    view.addEventListener('click', () => zoom());
    view.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); zoom(); } });
    slider.addEventListener('input', () => { change(); zoom(true); });   // zoom in so the change is easy to see
    light(...rest); change();
  }
})();

// Orthographic Three.js scene, rendered to Canvas 2D so phones without WebGL get the same graph.
// The latitude grid and axes are reference marks. Every dot and curve comes from network.json.
import { Vector3, Scene, Group, OrthographicCamera, Matrix4, QuadraticBezierCurve3 } from './vendor/three-0.188.0.js';

export function initGlobe({ $, NET, PEOPLE }, focusPair) {
  const canvas = $('#orbit'), g = canvas.getContext('2d'), box = $('#globe');
  if (!g || !NET || !focusPair) { box.hidden = true; return; }
  const years = $('#orbit-years'), motion = $('#orbit-motion'), tooltip = $('#node-readout');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const names = new Map(PEOPLE.map(p => [p.id, p.name]));
  const scene = new Scene(), globe = new Group(), camera = new OrthographicCamera(-1, 1, 1, -1, .1, 10);
  scene.add(globe); camera.position.z = 4; camera.updateMatrixWorld();
  const view = new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  const transform = new Matrix4(), pi = Math.PI, tau = pi * 2;
  const ids = Object.keys(NET.emails).filter(id => names.has(id));
  // Fixed Fibonacci layout. A year change leaves a person's position intact.
  const nodes = ids.map((id, i) => {
    const y = 1 - 2 * (i + .5) / ids.length, a = i * pi * (3 - Math.sqrt(5));
    const r = Math.sqrt(1 - y * y);
    return { id, pos: new Vector3(r * Math.cos(a), y, r * Math.sin(a)).multiplyScalar(.91),
      screen: new Vector3(), count: 0, links: 0 };
  });
  const index = new Map(nodes.map(n => [n.id, n]));
  const edges = NET.links.filter(([a, b]) => index.has(a) && index.has(b)).map(([a, b, total, byYear]) => {
    const from = index.get(a), to = index.get(b);
    const mid = from.pos.clone().add(to.pos).normalize().multiplyScalar(1.03);
    const curve = new QuadraticBezierCurve3(from.pos, mid, to.pos);
    return { from, to, total, byYear, curve, control: new Vector3() };
  });
  const available = [...new Set(Object.values(NET.years).flatMap(totals => Object.keys(totals)))].sort();
  for (const y of available) years.add(new Option(y, y));
  const peak = Math.log1p(Math.max(...nodes.map(n => NET.emails[n.id])));
  const edgePeak = Math.log1p(Math.max(...edges.map(e => e.total)));
  let shown = [], lines = [], selected = null, paused = reduce.matches, inView = false;
  let w = 0, h = 0, radius = 0, phase = .36, tilt = -.18, frame = 0, last = 0, drag = null;
  const shell = document.createElement('canvas');
  const setFocus = (node) => {
    if (selected === node) return;
    selected = node;
    canvas.style.cursor = node ? 'pointer' : 'grab';
    tooltip.hidden = !node;
    if (node) {
      tooltip.textContent = names.get(node.id) + ' · ' + node.count.toLocaleString('en-US') + (node.count === 1 ? ' email' : ' emails') + ' · ' + node.links + (node.links === 1 ? ' link' : ' links');
    }
    render();
    schedule();
  };
  function chooseYear() {
    setFocus(null);
    const year = years.value;
    nodes.forEach(n => {
      n.count = year ? NET.years[n.id]?.[year] || 0 : NET.emails[n.id];
      n.links = 0;
      n.size = 2.4 + 8 * (Math.log1p(n.count) / peak) ** 1.85;
    });
    shown = nodes.filter(n => n.count > 0);
    lines = edges.filter(e => {
      e.count = year ? e.byYear[year] || 0 : e.total;
      if (e.count < NET.min_shared || !e.from.count || !e.to.count) return false;
      e.from.links++; e.to.links++;
      e.weight = Math.log1p(e.count) / edgePeak;
      return true;
    });
    $('#globe-people').textContent = shown.length + (shown.length === 1 ? ' person' : ' people');
    $('#globe-links').textContent = lines.length + (lines.length === 1 ? ' link' : ' links');
    render();
  }
  function resize() {
    const bounds = canvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    w = bounds.width; h = bounds.height;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    shell.width = canvas.width = Math.round(w * dpr);
    shell.height = canvas.height = Math.round(h * dpr);
    radius = Math.min(w / 3.05, h / 2.22);
    // Cache a geometric wireframe. Only the actual graph needs to turn on each frame.
    const c = shell.getContext('2d');
    c.scale(dpr, dpr); c.translate(w / 2, h / 2);
    c.scale(radius, radius);
    const stroke = (color, opacity, weight, pattern = []) => {
      c.globalAlpha = opacity; c.strokeStyle = color;
      c.lineWidth = weight / radius; c.setLineDash(pattern.map(v => v / radius)); c.stroke();
    };
    const ellipse = (x, y, rx, ry, angle, alpha, dash) => {
      c.beginPath(); c.ellipse(x, y, rx, ry, angle, 0, tau); stroke('#54efd9', alpha, .8, dash);
    };
    const halo = c.createRadialGradient(0, 0, 0, 0, 0, 1.14);
    [[0, .09], [.6, .045], [.82, .09], [.875, .18], [.89, .04], [1, 0]].forEach(([at, a]) => halo.addColorStop(at, 'rgba(21,191,174,' + a + ')'));
    c.fillStyle = halo; c.fillRect(-1.5, -1.25, 3, 2.5);
    c.save(); c.rotate(-.15);
    for (let i = 1; i < 52; i++) {
      const u = i * pi / 52, y = Math.cos(u), x = Math.sin(u);
      ellipse(0, y * .984, x, x * .175, 0, .06 + .20 * y ** 4, [1, 3]);
      ellipse(0, 0, Math.abs(y) || .001, 1, 0, .10, [1, 3]);
    }
    c.restore();
    ellipse(0, 0, 1, 1, 0, .64, [1, 2.6]);
    ellipse(0, 0, 1.067, 1.067, 0, .46, [1, 5]);
    ellipse(0, 0, 1.45, .165, 0, .55, [1.6, 2.5]);
    for (const angle of [-.33, .33]) ellipse(0, 0, 1.32, .44, angle, .38, [1, 2.5]);
    c.beginPath(); c.moveTo(-1.49, 0); c.lineTo(1.49, 0); c.moveTo(0, -1.075); c.lineTo(0, 1.075);
    stroke('#7ee5dd', .35, .8, [1.8, 3]);
    for (const [x, y] of [[0,0],[0,1.07],[0,-1.07],[1.49,0],[-1.49,0]]) {
      const s = (x || y ? 4.2 : 7) / radius;
      c.beginPath(); c.moveTo(x - s, y); c.lineTo(x + s, y); c.moveTo(x, y - s); c.lineTo(x, y + s);
      stroke('#def8f6', .9, 1.2);
    }
    render();
  }
  function render() {
    if (!radius) return;
    g.resetTransform(); g.clearRect(0, 0, canvas.width, canvas.height); g.drawImage(shell, 0, 0);
    g.scale(canvas.width / w, canvas.height / h); g.translate(w / 2, h / 2);
    globe.rotation.set(tilt, phase, .045, 'XYZ'); scene.updateMatrixWorld();
    transform.multiplyMatrices(view, globe.matrixWorld);
    const project = (v, out) => {
      out.copy(v).applyMatrix4(transform);
      out.x *= radius; out.y *= -radius;
    };
    shown.forEach(n => project(n.pos, n.screen));
    const scale = Math.max(.72, radius / 215);
    for (const e of lines) {
      const active = selected && (e.from === selected || e.to === selected);
      const a = e.from.screen, b = e.to.screen, p = e.control;
      project(e.curve.v1, p);
      g.lineWidth = scale * (.58 + 1.15 * e.weight + (active ? .85 : 0));
      g.strokeStyle = active ? '#ffd283' : '#4af8dd';
      g.globalAlpha = active ? .95 : (.075 + .72 * e.weight ** 1.45) * (selected ? .19 : 1);
      g.beginPath(); g.moveTo(a.x, a.y); g.quadraticCurveTo(p.x, p.y, b.x, b.y); g.stroke();
    }
    for (const n of shown.slice().sort((a, b) => b.screen.z - a.screen.z)) {
      const {x, y} = n.screen, on = n === selected, r = n.size * scale;
      g.globalAlpha = selected && !on && !lines.some(e => (e.from === n && e.to === selected) || (e.to === n && e.from === selected)) ? .28 : 1;
      const glow = g.createRadialGradient(x, y, 0, x, y, r * 4.8);
      glow.addColorStop(0, on ? '#ffd480' : '#4ffffea1'); glow.addColorStop(.28, on ? '#ffb65465' : '#14ddbb47'); glow.addColorStop(1, '#0dbdac00');
      g.fillStyle = glow; g.fillRect(x - r*5, y - r*5, r*10, r*10);
      g.fillStyle = on ? '#ffcf72' : '#6affde';
      g.beginPath(); g.arc(x, y, r, 0, tau); g.fill();
      if (on) {
        g.beginPath(); g.arc(x, y, r + 4, 0, tau); g.lineWidth = 1.6; g.strokeStyle = '#ffdc91'; g.stroke();
      }
    }
    g.globalAlpha = 1;
  }
  const canSpin = () => !paused && inView && !document.hidden && !selected && !drag;
  function tick(t) {
    frame = 0;
    if (!canSpin()) return;
    if (t - last >= 32) {
      phase += Math.min(t - last, 60) * .000087;
      last = t; render();
    }
    schedule();
  }
  function schedule() {
    if (canSpin() && !frame) frame = requestAnimationFrame(tick);
    if (!canSpin() && frame) { cancelAnimationFrame(frame); frame = 0; }
  }
  function setPaused(value) {
    paused = value;
    const label = paused ? 'Start rotation' : 'Pause rotation';
    motion.setAttribute('aria-label', label); motion.title = label;
    motion.querySelector('path').setAttribute('d', paused ? 'M7 4l12 8-12 8Z' : 'M8 5v14M16 5v14');
    schedule();
  }
  function hit(e) {
    const b = canvas.getBoundingClientRect();
    const x = e.clientX - b.left - w/2, y = e.clientY - b.top - h/2;
    let d = e.pointerType === 'touch' ? 22 : 13, found = null;
    for (const n of shown) {
      const dist = Math.hypot(x - n.screen.x, y - n.screen.y);
      if (dist < d) { found = n; d = dist; }
    }
    return found;
  }
  function showNode(n) {
    if (!n) return;
    setFocus(null); focusPair(n.id, years.value ? Number(years.value) : null, NET.min_shared);
  }
  canvas.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button) return;
    canvas.setPointerCapture(e.pointerId);
    drag = {x:e.clientX,y:e.clientY,phase,tilt,node:hit(e),moved:false};
    schedule();
  });
  canvas.addEventListener('pointermove', e => {
    if (!e.isPrimary) return;
    if (!drag) { if (e.pointerType === 'mouse') setFocus(hit(e)); return; }
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 6) return;
    drag.moved = true; setFocus(null);
    phase = drag.phase + dx / radius; tilt = drag.tilt + dy / radius; render();
  });
  canvas.addEventListener('pointerup', e => {
    if (!drag || !e.isPrimary) return;
    const click = !drag.moved && drag.node; drag = null;
    showNode(click); schedule();
  });
  canvas.addEventListener('lostpointercapture', () => { drag = null; schedule(); });
  canvas.addEventListener('pointerleave', () => { if (!drag) setFocus(null); });
  canvas.addEventListener('blur', () => setFocus(null));
  canvas.addEventListener('keydown', e => {
    if (e.key === 'Escape') setFocus(null);
    else if (e.key === 'Enter') showNode(selected);
    else if (e.key.startsWith('Arrow') && shown.length) {
      e.preventDefault();
      const delta = ['ArrowLeft', 'ArrowUp'].includes(e.key) ? -1 : 1;
      const start = selected ? shown.indexOf(selected) : delta > 0 ? -1 : 0;
      setFocus(shown[(start + delta + shown.length) % shown.length]);
    }
  });
  $('.globe-map').addEventListener('click', e => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    focusPair(null, years.value ? Number(years.value) : null, NET.min_shared);
  });
  years.addEventListener('change', chooseYear);
  tooltip.setAttribute('aria-live', 'polite');
  motion.hidden = false; motion.addEventListener('click', () => setPaused(!paused));
  reduce.addEventListener('change', () => setPaused(reduce.matches));
  document.addEventListener('visibilitychange', schedule);
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; schedule(); }).observe(canvas);
  chooseYear(); resize(); setPaused(paused);
}

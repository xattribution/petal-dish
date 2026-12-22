import { scenePoint, dishPoint, explodeOffset, affine } from '../core/scene.js';
// Orthographic preview. Geometry buffers are built once per model, view mode and mesh toggle; selection, explosion
// and camera changes only redraw (explosion is a per-instance rigid offset passed as a uniform).
const vs = `attribute vec3 position;attribute vec3 normal;uniform vec3 center,offset;uniform float yaw,pitch,scale,aspect,depthRange;uniform vec2 pan;varying vec3 n;void main(){vec3 p=position+offset-center;float c=cos(yaw),s=sin(yaw);p=vec3(c*p.x-s*p.y,s*p.x+c*p.y,p.z);c=cos(pitch);s=sin(pitch);p=vec3(p.x,c*p.y+s*p.z,-s*p.y+c*p.z);gl_Position=vec4((p.x+pan.x)/(scale*aspect),(p.y+pan.y)/scale,-p.z/depthRange,1.);n=normal;}`;
const fs = `precision mediump float;varying vec3 n;uniform vec3 color;uniform float unlit;void main(){float light=.38+.62*abs(dot(n/max(length(n),.00001),normalize(vec3(-.35,-.45,1.))));gl_FragColor=vec4(color*mix(light,1.,unlit),1.);}`;
const ZERO = [0, 0, 0];
// The page's accent color (CSS --accent) for selected parts and the drop target, so a re-theme reaches the preview too.
function cssColor(el, name, fallback) {
  try {
    const doc = el.ownerDocument,
      v = doc.defaultView.getComputedStyle(doc.documentElement).getPropertyValue(name).trim(),
      m = /^#([0-9a-f]{6})$/i.exec(v);
    if (m) return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255);
  } catch {}
  return fallback;
}
// Bounds of a mesh under a 3 × 4 affine matrix.
const extent = (mesh, M) => {
  const min = [Infinity, Infinity, Infinity],
    max = [-Infinity, -Infinity, -Infinity];
  for (const v of mesh.v)
    for (let k = 0; k < 3; k++) {
      const x = M[k][0] * v[0] + M[k][1] * v[1] + M[k][2] * v[2] + M[k][3];
      if (x < min[k]) min[k] = x;
      if (x > max[k]) max[k] = x;
    }
  return { min, max };
};
const kindColor = (part, support) =>
  support
    ? [0.9, 0.43, 0.3]
    : part.kind === 'panel'
      ? part.row % 2
        ? [0.58, 0.6, 0.66]
        : [0.72, 0.73, 0.76]
      : part.kind === 'hub'
        ? [0.88, 0.65, 0.34]
        : part.kind === 'mount'
          ? [0.35, 0.48, 0.64]
          : part.kind === 'clip'
            ? [0.95, 0.58, 0.25]
            : part.kind === 'lever'
              ? part.flex
                ? [0.86, 0.8, 0.45]
                : [0.8, 0.36, 0.3]
              : part.kind === 'wedge'
                ? [0.84, 0.62, 0.18]
                : part.kind === 'feed'
                  ? [0.42, 0.7, 0.62]
                  : [0.46, 0.48, 0.54];
// Flat-shaded triangle soup (and optional edge lines) for a mesh under an affine map [[a b c d] x3].
function soup(mesh, M, wire) {
  const v = mesh.v,
    n = v.length,
    W = new Float64Array(n * 3);
  for (let i = 0; i < n; i++) {
    const q = v[i];
    for (let k = 0; k < 3; k++) W[i * 3 + k] = M[k][0] * q[0] + M[k][1] * q[1] + M[k][2] * q[2] + M[k][3];
  }
  const f = mesh.f,
    positions = new Float32Array(f.length * 9),
    normals = new Float32Array(f.length * 9),
    edges = wire ? new Float32Array(f.length * 18) : null;
  const min = [Infinity, Infinity, Infinity],
    max = [-Infinity, -Infinity, -Infinity];
  for (let t = 0; t < f.length; t++) {
    const a = f[t][0] * 3,
      b = f[t][1] * 3,
      c = f[t][2] * 3;
    const ux = W[b] - W[a],
      uy = W[b + 1] - W[a + 1],
      uz = W[b + 2] - W[a + 2],
      vx = W[c] - W[a],
      vy = W[c + 1] - W[a + 1],
      vz = W[c + 2] - W[a + 2];
    let nx = uy * vz - uz * vy,
      ny = uz * vx - ux * vz,
      nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l;
    ny /= l;
    nz /= l;
    for (let j = 0; j < 3; j++) {
      const s = f[t][j] * 3,
        o = t * 9 + j * 3;
      for (let k = 0; k < 3; k++) {
        const x = W[s + k];
        positions[o + k] = x;
        if (x < min[k]) min[k] = x;
        if (x > max[k]) max[k] = x;
      }
      normals[o] = nx;
      normals[o + 1] = ny;
      normals[o + 2] = nz;
    }
    if (edges) {
      const o = t * 18,
        pairs = [a, b, b, c, c, a];
      for (let j = 0; j < 6; j++) for (let k = 0; k < 3; k++) edges[o + j * 3 + k] = W[pairs[j] + k];
    }
  }
  return { positions, normals, edges, min, max };
}
export class Viewer {
  constructor(canvas) {
    this.canvas = canvas;
    this.yaw = -0.35;
    this.pitch = 0.92;
    this.zoom = 1;
    this.pan = [0, 0];
    this.navigation = 'orbit';
    this.mode = 'assembled';
    this.explode = 0.65;
    this.selected = '';
    this.focus = false;
    this.wire = false;
    this.jointSelection = null;
    this.frame = 0;
    this.dropPlate = -1;
    this.accent = cssColor(canvas, '--accent', [0.61, 0.73, 1]);
    const gl = canvas.getContext('webgl', { antialias: true, alpha: true });
    if (!gl) throw Error('3D preview needs WebGL. Geometry and downloads still work.');
    this.gl = gl;
    const shader = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
      return s;
    };
    this.program = gl.createProgram();
    gl.attachShader(this.program, shader(gl.VERTEX_SHADER, vs));
    gl.attachShader(this.program, shader(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(this.program);
    if (!gl.getProgramParameter(this.program, gl.LINK_STATUS)) throw Error('Preview shader could not link');
    this.loc = {};
    for (const x of ['yaw', 'pitch', 'scale', 'aspect', 'center', 'offset', 'color', 'unlit', 'pan', 'depthRange'])
      this.loc[x] = gl.getUniformLocation(this.program, x);
    this.pos = gl.getAttribLocation(this.program, 'position');
    this.norm = gl.getAttribLocation(this.program, 'normal');
    this.objects = [];
    this.overlays = [];
    const pointers = new Map();
    let gesture = null;
    const snapshot = () => {
      const points = [...pointers.values()];
      if (points.length > 1) {
        const [a, b] = points;
        return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y), pan: true };
      }
      return points[0] || null;
    };
    const movePan = (dx, dy) => {
      const r = canvas.getBoundingClientRect(),
        scale = ((this.extent * 0.66) / this.zoom) * Math.max(1, r.height / r.width);
      this.pan[0] += (dx * 2 * scale) / r.height;
      this.pan[1] -= (dy * 2 * scale) / r.height;
    };
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    // In every view a short press on a part selects it and a short press on empty space clears the selection. In the
    // layout view with packed plates, pressing a part and dragging moves it onto another plate. A drop leaves the part
    // where it was let go (the ghost) until the page answers with a new model or settle().
    let drag = null,
      click = null,
      hover = 0;
    const clearGhost = () => {
      for (const o of this.objects) o.drag = null;
      this.dropPlate = -1;
      this.requestDraw();
    };
    const endDrag = (keep = false) => {
      if (!drag) return;
      drag = null;
      canvas.style.cursor = '';
      if (!keep) clearGhost();
    };
    this.cancelDrag = () => endDrag();
    this.settle = clearGhost;
    canvas.addEventListener('pointerdown', (e) => {
      canvas.focus();
      if (drag) return;
      click = null;
      const packing = this.mode === 'layout' && this.grid,
        primary = e.button === 0 && !e.shiftKey && this.navigation !== 'pan';
      if (primary && pointers.size === 0) {
        const hit = packing ? this.pick(e) : null,
          main = hit?.copy && (hit.support ? this.objects.find((o) => o.copy === hit.copy && o.positions) : hit),
          at = main && this.camera().ground(e);
        if (main && at) {
          clearGhost();
          drag = {
            id: e.pointerId,
            copy: main.copy,
            partId: main.partId,
            center: [(main.min[0] + main.max[0]) / 2, (main.min[1] + main.max[1]) / 2],
            start: at,
            x: e.clientX,
            y: e.clientY,
            moved: false,
            allowed: this.canDrag?.() !== false,
          };
          canvas.setPointerCapture(e.pointerId);
          if (drag.allowed) canvas.style.cursor = 'grabbing';
          return;
        }
        click = { id: e.pointerId, x: e.clientX, y: e.clientY };
      }
      pointers.set(e.pointerId, {
        x: e.clientX,
        y: e.clientY,
        pan: e.button !== 0 || e.shiftKey || this.navigation === 'pan',
      });
      canvas.setPointerCapture(e.pointerId);
      gesture = snapshot();
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      if (!this.grid) {
        endDrag();
        return;
      }
      const at = this.camera().ground(e);
      if (!at) return;
      if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) return;
      if (!drag.moved) {
        drag.moved = true;
        if (!drag.allowed) this.onDragRefused?.();
      }
      if (!drag.allowed) return;
      const d = [at[0] - drag.start[0], at[1] - drag.start[1], 0];
      for (const o of this.objects) if (o.copy === drag.copy) o.drag = d;
      this.dropPlate = this.slotAt(at);
      this.requestDraw();
    });
    canvas.addEventListener('pointerup', (e) => {
      if (click?.id === e.pointerId) {
        const c = click;
        click = null;
        if (Math.hypot(e.clientX - c.x, e.clientY - c.y) < 5) this.onPickPart?.(this.pick(e)?.partId ?? '');
      }
      if (!drag || e.pointerId !== drag.id) return;
      const d = drag,
        at = this.camera().ground(e);
      if (!d.moved) {
        endDrag();
        this.onPickPart?.(d.partId);
        return;
      }
      const slot = at && d.allowed && this.grid ? this.slotAt(at) : -1;
      if (slot < 0 || slot > this.grid.count) {
        endDrag();
        return;
      }
      const c = this.slotCenter(slot);
      endDrag(true);
      // where the part's center ends up, relative to the target plate's center
      this.onDropPart?.({
        copy: d.copy,
        plate: slot,
        x: d.center[0] + at[0] - d.start[0] - c[0],
        y: d.center[1] + at[1] - d.start[1] - c[1],
      });
    });
    for (const event of ['pointercancel', 'lostpointercapture'])
      canvas.addEventListener(event, (e) => {
        if (drag && e.pointerId === drag.id) endDrag();
        if (click?.id === e.pointerId) click = null;
      });
    canvas.addEventListener('pointermove', (e) => {
      if (!pointers.has(e.pointerId)) return;
      const old = pointers.get(e.pointerId);
      pointers.set(e.pointerId, { ...old, x: e.clientX, y: e.clientY });
      const next = snapshot();
      if (gesture) {
        const dx = next.x - gesture.x,
          dy = next.y - gesture.y;
        if (next.pan) movePan(dx, dy);
        else {
          this.yaw += dx * 0.008;
          this.pitch = Math.max(-Math.PI, Math.min(Math.PI, this.pitch + dy * 0.008));
        }
        if (next.d && gesture.d) this.zoom = Math.max(0.05, Math.min(100, (this.zoom * next.d) / gesture.d));
      }
      gesture = next;
      this.requestDraw();
    });
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'])
      canvas.addEventListener(event, (e) => {
        pointers.delete(e.pointerId);
        gesture = snapshot();
      });
    // A grab cursor over parts that can be dragged to another plate (mouse and pen; checked once per frame).
    canvas.addEventListener('pointermove', (e) => {
      if (drag || pointers.size || e.pointerType === 'touch' || hover) return;
      const raf = globalThis.requestAnimationFrame;
      if (!raf) return;
      hover = raf(() => {
        hover = 0;
        const hit = this.mode === 'layout' && this.grid && this.navigation !== 'pan' ? this.pick(e) : null;
        canvas.style.cursor = hit?.copy ? 'grab' : '';
      });
    });
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const rect = canvas.getBoundingClientRect(),
          before = ((this.extent * 0.66) / this.zoom) * Math.max(1, rect.height / rect.width);
        this.zoom = Math.max(0.05, Math.min(100, this.zoom * Math.exp(-e.deltaY * 0.001)));
        const after = ((this.extent * 0.66) / this.zoom) * Math.max(1, rect.height / rect.width);
        this.pan[0] += ((e.clientX - rect.left - rect.width / 2) * 2 * (after - before)) / rect.height;
        this.pan[1] -= ((e.clientY - rect.top - rect.height / 2) * 2 * (after - before)) / rect.height;
        this.requestDraw();
      },
      { passive: false },
    );
    canvas.addEventListener('keydown', (e) => {
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '+', '-', '=', 'Home'].includes(e.key)) return;
      e.preventDefault();
      if (e.shiftKey) {
        const step = 30;
        movePan(
          e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0,
          e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0,
        );
      } else {
        if (e.key === 'ArrowLeft') this.yaw -= 0.1;
        if (e.key === 'ArrowRight') this.yaw += 0.1;
        if (e.key === 'ArrowUp') this.pitch += 0.1;
        if (e.key === 'ArrowDown') this.pitch -= 0.1;
      }
      if (e.key === '+' || e.key === '=') this.zoom = Math.min(100, this.zoom * 1.1);
      if (e.key === '-') this.zoom = Math.max(0.05, this.zoom / 1.1);
      if (e.key === 'Home') this.reset();
      this.requestDraw();
    });
    this.resize = new ResizeObserver(() => this.requestDraw());
    this.resize.observe(canvas);
  }
  // Home view for the current mode: the plates seen from the front and above, the dish from its front quarter.
  reset() {
    if (this.mode === 'layout') {
      this.yaw = 0;
      this.pitch = 0.85;
    } else {
      this.yaw = -0.35;
      this.pitch = 0.92;
    }
    this.zoom = 1;
    this.pan = [0, 0];
    this.requestDraw();
  }
  // Fit the scene again without turning it: for a model that grew, shrank or gained a mount or feed.
  fit() {
    this.zoom = 1;
    this.pan = [0, 0];
    this.requestDraw();
  }
  // Bed outline around a plate center (layout view); `corners` draws only its corners, for the empty drop slot.
  outline(center, corners = false) {
    const x = this.model.p.bedX / 2,
      y = this.model.p.bedY / 2,
      c = [
        [-x, -y],
        [x, -y],
        [x, y],
        [-x, y],
      ],
      ev = [];
    for (let k = 0; k < 4; k++) {
      const a = c[k],
        b = c[(k + 1) % 4];
      if (corners) {
        const t = 0.12;
        for (const [p, q] of [
          [a, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]],
          [[b[0] + (a[0] - b[0]) * t, b[1] + (a[1] - b[1]) * t], b],
        ])
          ev.push(p[0] + center[0], p[1] + center[1], -1, q[0] + center[0], q[1] + center[1], -1);
      } else for (const v of [a, b]) ev.push(v[0] + center[0], v[1] + center[1], -1);
    }
    return new Float32Array(ev);
  }
  // Plate grid slot i -> its center in the layout view (read like text: left to right, top row first); and back from a
  // world point.
  slotCenter(i) {
    const g = this.grid;
    return [((i % g.cols) - (g.cols - 1) / 2) * g.cell, ((g.rows - 1) / 2 - Math.floor(i / g.cols)) * g.cell, 0];
  }
  slotAt([x, y]) {
    const g = this.grid,
      col = Math.round(x / g.cell + (g.cols - 1) / 2),
      row = Math.round((g.rows - 1) / 2 - y / g.cell);
    if (col < 0 || col >= g.cols || row < 0 || row >= g.rows) return -1;
    return row * g.cols + col;
  }
  // Camera: world point -> view coordinates (x, y on screen, z toward the viewer), and a screen point -> the view ray.
  camera() {
    const rect = this.canvas.getBoundingClientRect(),
      scale = ((this.extent * 0.66) / this.zoom) * Math.max(1, rect.height / rect.width),
      aspect = rect.width / rect.height,
      c = Math.cos(this.yaw),
      s = Math.sin(this.yaw),
      cp = Math.cos(this.pitch),
      sp = Math.sin(this.pitch),
      C = this.center || ZERO;
    const toView = (x, y, z) => {
      x -= C[0];
      y -= C[1];
      z -= C[2];
      const X = c * x - s * y,
        Y = s * x + c * y;
      return [X, cp * Y + sp * z, -sp * Y + cp * z];
    };
    const fromView = (X, Y, Z) => {
      const y1 = cp * Y - sp * Z,
        z1 = sp * Y + cp * Z;
      return [c * X + s * y1 + C[0], -s * X + c * y1 + C[1], z1 + C[2]];
    };
    const ray = (e) => {
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1,
        ny = 1 - ((e.clientY - rect.top) / rect.height) * 2;
      return [nx * scale * aspect - this.pan[0], ny * scale - this.pan[1]];
    };
    return {
      toView,
      fromView,
      ray,
      ground: (e) => {
        const [X, Y] = ray(e);
        if (Math.abs(cp) < 0.02) return null;
        const Z = -(sp * Y + C[2]) / cp;
        return fromView(X, Y, Z);
      },
    };
  }
  // The part under the pointer, in any view: nearest triangle along the view ray, at the part's exploded or dragged
  // offset. Packed plate copies keep their world triangles; other parts are read from their mesh and placement matrix,
  // so picking costs no extra memory. View transform inlined (no allocation per vertex): X = c·x − s·y,
  // Y' = s·x + c·y, then Y = cp·Y' + sp·z and depth = −sp·Y' + cp·z.
  pick(e) {
    const cam = this.camera(),
      [X, Y] = cam.ray(e),
      c = Math.cos(this.yaw),
      s = Math.sin(this.yaw),
      cp = Math.cos(this.pitch),
      sp = Math.sin(this.pitch),
      ex = this.mode === 'exploded' ? this.explode : 0;
    let best = null,
      depth = -Infinity;
    const vx = new Float64Array(3),
      vy = new Float64Array(3),
      vz = new Float64Array(3);
    for (const o of this.objects) {
      if (o.lines || o.partId === undefined || (!o.positions && !o.mesh)) continue;
      const off = o.drag || (o.dir || ZERO).map((x) => x * ex),
        C = (this.center || ZERO).map((v, k) => v - off[k]);
      if (o.min) {
        let x0 = Infinity,
          x1 = -Infinity,
          y0 = Infinity,
          y1 = -Infinity;
        for (let k = 0; k < 8; k++) {
          const x = (k & 1 ? o.max[0] : o.min[0]) - C[0],
            y = (k & 2 ? o.max[1] : o.min[1]) - C[1],
            z = (k & 4 ? o.max[2] : o.min[2]) - C[2],
            a = c * x - s * y,
            b = cp * (s * x + c * y) + sp * z;
          if (a < x0) x0 = a;
          if (a > x1) x1 = a;
          if (b < y0) y0 = b;
          if (b > y1) y1 = b;
        }
        if (X < x0 || X > x1 || Y < y0 || Y > y1) continue;
      }
      const P = o.positions,
        M = o.M,
        V = o.mesh?.v,
        F = o.mesh?.f,
        n = P ? P.length / 9 : F.length;
      for (let t = 0; t < n; t++) {
        for (let j = 0; j < 3; j++) {
          let x, y, z;
          if (P) {
            x = P[t * 9 + j * 3];
            y = P[t * 9 + j * 3 + 1];
            z = P[t * 9 + j * 3 + 2];
          } else {
            const q = V[F[t][j]];
            x = M[0][0] * q[0] + M[0][1] * q[1] + M[0][2] * q[2] + M[0][3];
            y = M[1][0] * q[0] + M[1][1] * q[1] + M[1][2] * q[2] + M[1][3];
            z = M[2][0] * q[0] + M[2][1] * q[1] + M[2][2] * q[2] + M[2][3];
          }
          x -= C[0];
          y -= C[1];
          z -= C[2];
          const w = s * x + c * y;
          vx[j] = c * x - s * y;
          vy[j] = cp * w + sp * z;
          vz[j] = -sp * w + cp * z;
        }
        const den = (vy[1] - vy[2]) * (vx[0] - vx[2]) + (vx[2] - vx[1]) * (vy[0] - vy[2]);
        if (Math.abs(den) < 1e-12) continue;
        const u = ((vy[1] - vy[2]) * (X - vx[2]) + (vx[2] - vx[1]) * (Y - vy[2])) / den,
          v = ((vy[2] - vy[0]) * (X - vx[2]) + (vx[0] - vx[2]) * (Y - vy[2])) / den,
          w = 1 - u - v;
        if (u < 0 || v < 0 || w < 0) continue;
        const z = u * vz[0] + v * vz[1] + w * vz[2];
        if (z > depth) {
          depth = z;
          best = o;
        }
      }
    }
    return best;
  }
  // Coalesce bursts of pointer, wheel and slider events into one draw per frame.
  requestDraw() {
    if (this.frame) return;
    const raf = globalThis.requestAnimationFrame;
    if (!raf) {
      this.draw();
      return;
    }
    this.frame = raf(() => {
      this.frame = 0;
      this.draw();
    });
  }
  setModel(m) {
    this.model = m;
    this.rebuild();
  }
  buffer(data) {
    const gl = this.gl,
      b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    return b;
  }
  add(list, positions, normals, props) {
    if (!positions.length) return;
    list.push({
      p: this.buffer(positions),
      n: this.buffer(normals || new Float32Array(positions.length)),
      count: positions.length / 3,
      ...props,
    });
  }
  free(list) {
    for (const o of list) {
      this.gl.deleteBuffer(o.p);
      this.gl.deleteBuffer(o.n);
    }
    list.length = 0;
  }
  rebuild() {
    if (!this.model) return;
    const m = this.model;
    this.cancelDrag?.();
    this.dropPlate = -1;
    this.free(this.objects);
    this.slots = [];
    this.canvas.style.cursor = '';
    const layout = this.mode === 'layout',
      packing = layout && m.p.packPlates,
      printParts = m.parts.filter((p) => p.printIncluded !== false);
    const items = packing
      ? m.plates.flatMap((plate, i) =>
          plate.placements.flatMap((placement, j) => [
            { part: placement.part, yaw: placement.yaw, i, placement, first: j === 0 },
            ...placement.part.supportMeshes.map((mesh) => ({
              part: placement.part,
              yaw: placement.yaw,
              i,
              placement,
              supportMesh: mesh,
            })),
          ]),
        )
      : layout
        ? printParts.flatMap((part, i) => [
            { part, yaw: 0, i, first: true },
            ...part.supportMeshes.map((mesh) => ({ part, yaw: 0, i, supportMesh: mesh })),
          ])
        : m.instances.map((inst) => ({ part: inst.part, inst }));
    // With packed plates the grid has one more slot than plates: the place to drop a part for a new plate.
    const bedCount = packing ? m.plates.length : printParts.length,
      slots = bedCount + (packing ? 1 : 0),
      cell = Math.max(m.p.bedX, m.p.bedY) + 24;
    // a portrait screen (a phone) takes fewer, larger columns
    const r = this.canvas.getBoundingClientRect(),
      aspect = r.width && r.height ? r.width / r.height : 1,
      cols = Math.max(1, Math.ceil(Math.sqrt(slots * Math.min(1, Math.max(0.4, aspect))))),
      rowsN = Math.ceil(slots / cols);
    for (const item of items) {
      const { part } = item;
      let M,
        mesh,
        dir = ZERO,
        bed = null;
      if (layout) {
        const c = Math.cos((item.yaw * Math.PI) / 180),
          s = Math.sin((item.yaw * Math.PI) / 180),
          tr = [((item.i % cols) - (cols - 1) / 2) * cell, ((rowsN - 1) / 2 - Math.floor(item.i / cols)) * cell, 0];
        bed = [...tr];
        if (packing) {
          tr[0] += item.placement.x;
          tr[1] += item.placement.y;
        }
        M = [
          [c, -s, 0, tr[0]],
          [s, c, 0, tr[1]],
          [0, 0, 1, 0],
        ];
        mesh = item.supportMesh || (packing && !part.supportMeshes.length ? part.output : part.print);
      } else {
        M = affine((q) => scenePoint(m, item.inst, q));
        mesh = part.mesh;
        dir = explodeOffset(m, item.inst);
      }
      const g = soup(mesh, M, this.wire),
        whole = packing && !item.supportMesh && part.supportMeshes.length ? extent(part.output, M) : g,
        props = {
          partId: part.id,
          angle: item.inst?.a ?? 0,
          support: Boolean(item.supportMesh),
          base: kindColor(part, item.supportMesh),
          dir,
          min: whole.min,
          max: whole.max,
          copy: item.placement?.copy,
          plate: packing ? item.i : undefined,
        };
      this.add(
        this.objects,
        g.positions,
        g.normals,
        packing && !item.supportMesh ? { ...props, positions: g.positions } : { ...props, mesh, M },
      );
      if (g.edges) this.add(this.objects, g.edges, null, { ...props, lines: true, base: [0.1, 0.1, 0.12], edge: true });
      if (bed && item.first) {
        this.add(this.objects, this.outline(bed), null, {
          lines: true,
          base: [0.3, 0.3, 0.34],
          dir: ZERO,
          fixed: true,
          bed: packing ? item.i : undefined,
        });
        const n = packing && m.plates[item.i].placements.length;
        this.slots.push(
          packing
            ? { center: bed, text: `Plate ${item.i + 1}`, note: `${n} ${n === 1 ? 'part' : 'parts'}` }
            : { center: bed, text: part.name, note: '×' + part.qty },
        );
      }
    }
    this.layoutGrid = layout ? { cols, rows: rowsN, cell } : null;
    this.grid = packing ? { cols, cell, count: bedCount, rows: rowsN } : null;
    if (packing) {
      this.add(this.objects, this.outline(this.slotCenter(bedCount), true), null, {
        lines: true,
        base: [0.3, 0.3, 0.34],
        dir: ZERO,
        fixed: true,
        bed: bedCount,
      });
      this.slots.push({ center: this.slotCenter(bedCount), text: '+ new plate', empty: true });
    }
    this.rebuildOverlays();
  }
  // Grid, focus marker and rod centerlines.
  rebuildOverlays() {
    if (!this.model) return;
    const m = this.model;
    this.free(this.overlays);
    this.reach = 0;
    if (this.mode !== 'layout') {
      if (m.feed && this.mode === 'assembled') {
        const rods = [];
        for (const l of m.feed.legs) rods.push(...dishPoint(m, l.lower), ...dishPoint(m, l.upper));
        if (m.feed.mast?.tube) rods.push(...dishPoint(m, m.feed.mast.lower), ...dishPoint(m, m.feed.mast.upper));
        this.add(this.overlays, new Float32Array(rods), null, { lines: true, base: [0.4, 0.85, 0.72] });
      }
      // Tripod legs: centerlines through the sockets, continued 100 mm past the mouth.
      if (m.mount?.tripod && this.mode === 'assembled') {
        const t = m.mount.tripod,
          legs = [];
        for (const l of t.legs)
          legs.push(...l.boreEnd, ...l.boreEnd.map((v, k) => v + l.axis[k] * (t.engagement + 100)));
        this.add(this.overlays, new Float32Array(legs), null, { lines: true, base: [0.4, 0.85, 0.72] });
      }
      const r = m.p.diameter * 0.65,
        step = m.p.diameter / 10,
        grid = [];
      for (let v = -r; v <= r + 1e-9; v += step) grid.push(-r, v, -18, r, v, -18, v, -r, -18, v, r, -18);
      this.add(this.overlays, new Float32Array(grid), null, { lines: true, base: [0.13, 0.13, 0.15], grid: true });
      if (this.focus) {
        const f = m.focal,
          h = m.p.diameter * 0.015,
          lines = [-h, 0, f, h, 0, f, 0, -h, f, 0, h, f, 0, 0, f - h, 0, 0, f + h];
        for (let z = 0; z < f; z += f / 24) lines.push(0, 0, z, 0, 0, z + f / 48);
        const pts = [];
        for (let i = 0; i < lines.length; i += 3) pts.push(...dishPoint(m, lines.slice(i, i + 3)));
        this.add(this.overlays, new Float32Array(pts), null, { lines: true, base: [1, 0.7, 0.3] });
        this.reach = Math.max(this.reach, f * 1.65);
      }
      if (m.feed && this.mode === 'assembled') this.reach = Math.max(this.reach, m.feed.carrierFace * 1.7);
    }
    this.requestDraw();
  }
  // Layout framing: the plate grid fills the view's width or height, whichever binds first, with room for the parts
  // standing up from the plates (the view's short side spans 1.32 × extent; see draw()).
  layoutFrame() {
    const g = this.layoutGrid;
    if (!g) return 1;
    const r = this.canvas.getBoundingClientRect();
    if (!r.width || !r.height) return g.cell * Math.max(g.cols, g.rows);
    const fw = Math.max(1, r.width / r.height),
      fh = Math.max(1, r.height / r.width),
      tall = (this.model?.p?.bedZ || 250) * 0.75;
    return (Math.max((g.cols * g.cell) / fw, (g.rows * g.cell * 0.66 + tall) / fh) * 1.25) / 1.32;
  }
  // Framing from cached bounds at the current separation.
  frameScene() {
    if (this.mode === 'layout') {
      this.center = [0, 0, 0];
      this.extent = this.layoutFrame();
      return;
    }
    const e = this.mode === 'exploded' ? this.explode : 0,
      min = [Infinity, Infinity, Infinity],
      max = [-Infinity, -Infinity, -Infinity];
    for (const o of this.objects) {
      if (!o.min) continue;
      for (let k = 0; k < 3; k++) {
        min[k] = Math.min(min[k], o.min[k] + o.dir[k] * e);
        max[k] = Math.max(max[k], o.max[k] + o.dir[k] * e);
      }
    }
    if (!Number.isFinite(min[0])) {
      this.center = [0, 0, 0];
      this.extent = this.model?.p?.diameter || 400;
      return;
    }
    this.center = min.map((v, k) => (v + max[k]) / 2);
    const size = Math.max(...max.map((v, k) => v - min[k])),
      home = this.homeFit(min, max);
    this.extent =
      this.mode === 'exploded'
        ? Math.max(this.model.p.diameter * 1.3 * 1.15, size * 1.15, home)
        : Math.max(this.model.p.diameter, size, this.reach || 0, home);
  }
  // The extent that shows these bounds whole from the home angle (fixed, so orbiting never changes the zoom): a tall scene,
  // such as a dish on its mount and legs, then fits instead of running off the bottom.
  homeFit(min, max) {
    const r = this.canvas.getBoundingClientRect();
    if (!r.width || !r.height) return 0;
    const c = Math.cos(-0.35),
      s = Math.sin(-0.35),
      cp = Math.cos(0.92),
      sp = Math.sin(0.92);
    let x0 = Infinity,
      x1 = -Infinity,
      y0 = Infinity,
      y1 = -Infinity;
    for (let k = 0; k < 8; k++) {
      const x = k & 1 ? max[0] : min[0],
        y = k & 2 ? max[1] : min[1],
        z = k & 4 ? max[2] : min[2],
        X = c * x - s * y,
        Y = cp * (s * x + c * y) + sp * z;
      x0 = Math.min(x0, X);
      x1 = Math.max(x1, X);
      y0 = Math.min(y0, Y);
      y1 = Math.max(y1, Y);
    }
    return (
      (Math.max((x1 - x0) / Math.max(1, r.width / r.height), (y1 - y0) / Math.max(1, r.height / r.width)) * 1.05) / 1.32
    );
  }
  color(o) {
    let c = o.base;
    if (o.bed !== undefined && o.bed === this.dropPlate) return this.accent;
    if (o.edge || o.fixed || o.partId === undefined) return c;
    if (this.selected && o.partId !== this.selected) c = c.map((x) => x * 0.55);
    if (this.selected === o.partId && !o.support) c = this.accent;
    if (this.jointSelection) {
      const active = this.jointSelection.some((j) => j.part === o.partId && Math.abs(j.angle - o.angle) < 0.001);
      c = active ? this.accent : o.base.map((v) => v * 0.4);
    }
    return c;
  }
  draw() {
    const gl = this.gl;
    if (!this.model) return;
    if (this.model.p) this.frameScene();
    const rect = this.canvas.getBoundingClientRect(),
      dpr = Math.min(2, window.devicePixelRatio || 1),
      w = Math.max(1, Math.round(rect.width * dpr)),
      h = Math.max(1, Math.round(rect.height * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    gl.viewport(0, 0, w, h);
    gl.clearColor(0.031, 0.031, 0.035, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.useProgram(this.program);
    gl.uniform1f(this.loc.yaw, this.yaw);
    gl.uniform1f(this.loc.pitch, this.pitch);
    gl.uniform1f(this.loc.scale, ((this.extent * 0.66) / this.zoom) * Math.max(1, h / w));
    gl.uniform1f(this.loc.aspect, w / h);
    gl.uniform2fv(this.loc.pan, this.pan);
    gl.uniform1f(this.loc.depthRange, this.extent * 12);
    gl.uniform3fv(this.loc.center, this.center || ZERO);
    gl.enableVertexAttribArray(this.pos);
    gl.enableVertexAttribArray(this.norm);
    const e = this.mode === 'exploded' ? this.explode : 0,
      below = Math.cos(this.pitch) < 0.05;
    for (const o of [...this.objects, ...this.overlays]) {
      if (o.grid && below) continue;
      gl.bindBuffer(gl.ARRAY_BUFFER, o.p);
      gl.vertexAttribPointer(this.pos, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, o.n);
      gl.vertexAttribPointer(this.norm, 3, gl.FLOAT, false, 0, 0);
      gl.uniform3fv(this.loc.offset, o.drag ? o.drag : o.dir ? o.dir.map((x) => x * e) : ZERO);
      gl.uniform3fv(this.loc.color, this.color(o));
      gl.uniform1f(this.loc.unlit, o.lines ? 1 : 0);
      gl.drawArrays(o.lines ? gl.LINES : gl.TRIANGLES, 0, o.count);
    }
    this.labels();
  }
  // Plate numbers (and part names on single beds) as HTML over the layout view, each under its bed's nearest corner on screen.
  labels() {
    const layer = this.labelLayer;
    if (!layer) return;
    const slots = this.mode === 'layout' && this.model?.p ? this.slots || [] : [],
      doc = layer.ownerDocument;
    while (layer.children.length > slots.length) layer.lastChild.remove();
    if (!slots.length) return;
    while (layer.children.length < slots.length) {
      const el = doc.createElement('div');
      el.append(doc.createElement('span'), doc.createElement('small'));
      layer.append(el);
    }
    const rect = this.canvas.getBoundingClientRect(),
      cam = this.camera(),
      scale = ((this.extent * 0.66) / this.zoom) * Math.max(1, rect.height / rect.width),
      aspect = rect.width / rect.height,
      x = this.model.p.bedX / 2,
      y = this.model.p.bedY / 2;
    slots.forEach((slot, i) => {
      const el = layer.children[i];
      let best = null;
      let x0 = Infinity,
        x1 = -Infinity;
      for (const [dx, dy] of [
        [-x, -y],
        [x, -y],
        [x, y],
        [-x, y],
      ]) {
        const v = cam.toView(slot.center[0] + dx, slot.center[1] + dy, 0),
          px = (((v[0] + this.pan[0]) / (scale * aspect) + 1) / 2) * rect.width,
          py = ((1 - (v[1] + this.pan[1]) / scale) / 2) * rect.height;
        x0 = Math.min(x0, px);
        x1 = Math.max(x1, px);
        if (!best || py > best[1] + 1 || (Math.abs(py - best[1]) <= 1 && px < best[0])) best = [px, py];
      }
      el.className =
        'plate-label' +
        (slot.empty ? ' new' : '') +
        (this.grid && i === this.dropPlate ? ' target' : '') +
        (x1 - x0 < 130 ? ' compact' : '');
      el.children[0].textContent = x1 - x0 < 70 && !slot.empty && this.grid ? String(i + 1) : slot.text;
      el.children[1].textContent = slot.note || '';
      el.children[1].hidden = !slot.note || x1 - x0 < 130;
      el.style.left = best[0].toFixed(1) + 'px';
      el.style.top = best[1].toFixed(1) + 'px';
    });
  }
}

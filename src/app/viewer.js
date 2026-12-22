import { scenePoint, dishPoint, explodeOffset, affine, aimMotion } from '../core/scene.js';
import { shade, wireframe, extent, union, bar, IDENTITY } from './viewer-geometry.js';
import { signalPath } from './signal-path.js';
// Orthographic preview. Each part's buffers are built once per model; every copy is a matrix, so changing the view,
// selecting, exploding and aiming only redraw. The lights stand with the viewer: a part keeps its shape while it turns.
const vs = `attribute vec3 position;attribute vec3 normal;uniform mat3 turn;uniform vec3 move,center;uniform float yaw,pitch,scale,aspect,depthRange,shortest;uniform vec2 pan;varying vec3 n;vec3 view(vec3 p){float c=cos(yaw),s=sin(yaw);p=vec3(c*p.x-s*p.y,s*p.x+c*p.y,p.z);c=cos(pitch);s=sin(pitch);return vec3(p.x,c*p.y+s*p.z,-s*p.y+c*p.z);}void main(){vec3 p=view(turn*position+move-center);gl_Position=vec4((p.x+pan.x)/(scale*aspect),(p.y+pan.y)/scale,-p.z/depthRange,1.);n=view(turn*normal);float l=length(n.xy);if(l<max(.5*shortest,min(shortest,abs(n.z))))gl_Position=vec4(2.,2.,2.,1.);}`;
const fs = `precision mediump float;varying vec3 n;uniform vec3 color;uniform float unlit;void main(){vec3 m=n/max(length(n),.00001);if(m.z<0.)m=-m;float key=max(dot(m,normalize(vec3(-.45,.62,.65))),0.),fill=max(dot(m,normalize(vec3(.7,-.15,.55))),0.),shine=pow(max(dot(m,normalize(vec3(-.25,.34,.95))),0.),40.);vec3 lit=color*(.26+.62*key+.24*fill)+vec3(.09*shine);gl_FragColor=vec4(mix(lit,color,unlit),1.);}`;
const ZERO = [0, 0, 0];
const FLOOR_STEP = 100; // mm between the floor grid's lines
// Part colors by what a part is for. Orange marks what hands turn, snap or push; everything else stays quiet. A theme can
// override them with the CSS names on the left.
const COLORS = {
  '--part-petal': [0.78, 0.79, 0.82],
  '--part-petal-alt': [0.62, 0.64, 0.69],
  '--part-hub': [0.47, 0.51, 0.6],
  '--part-mount': [0.33, 0.45, 0.6],
  '--part-feed': [0.38, 0.62, 0.58],
  '--part-hand': [0.95, 0.42, 0.18],
  '--part-support': [0.5, 0.34, 0.32],
  '--part-stock': [0.66, 0.7, 0.74],
  '--part-other': [0.46, 0.48, 0.54],
  '--accent': [0.61, 0.73, 1],
};
function cssColor(el, name, fallback) {
  try {
    const doc = el.ownerDocument,
      v = doc.defaultView.getComputedStyle(doc.documentElement).getPropertyValue(name).trim(),
      m = /^#([0-9a-f]{6})$/i.exec(v);
    if (m) return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255);
  } catch {}
  return fallback;
}
const HAND = /^mount-(worm|azimuth-knob)|^feed-.*(knob|dial|disc|index|cartridge)/;
const colorName = (part, support) =>
  support
    ? '--part-support'
    : ['clip', 'lever', 'wedge'].includes(part.kind) || part.hand || HAND.test(part.id)
      ? '--part-hand'
      : part.kind === 'panel'
        ? part.row % 2
          ? '--part-petal-alt'
          : '--part-petal'
        : { hub: '--part-hub', mount: '--part-mount', feed: '--part-feed' }[part.kind] || '--part-other';
// Home, rear and side angles. A dish on a mount faces the horizon, so its front is seen from the other side.
const VIEWS = {
  front: (mount) => (mount ? [2.62, 1.22] : [-0.35, 0.92]),
  rear: (mount) => (mount ? [-0.5, 1.12] : [-0.35, 2.3]),
  side: () => [-Math.PI / 2, Math.PI / 2],
};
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
    this.colors = Object.fromEntries(Object.entries(COLORS).map(([k, v]) => [k, cssColor(canvas, k, v)]));
    this.accent = this.colors['--accent'];
    this.dimensions = false;
    this.pose = null;
    this.meshes = new Map();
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
    for (const x of [
      'yaw',
      'pitch',
      'scale',
      'aspect',
      'center',
      'turn',
      'move',
      'color',
      'unlit',
      'pan',
      'depthRange',
      'shortest',
    ])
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
          main = hit?.copy && (hit.support ? this.objects.find((o) => o.copy === hit.copy && !o.support) : hit),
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
      [this.yaw, this.pitch] = VIEWS.front(this.model?.mount);
    }
    this.zoom = 1;
    this.pan = [0, 0];
    this.requestDraw();
  }
  // Turn to the front, rear or side without changing the zoom.
  look(name) {
    [this.yaw, this.pitch] = VIEWS[name](this.model?.mount);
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
    return [
      ((i % g.cols) - (g.cols - 1) / 2) * g.cell,
      ((g.rows - 1) / 2 - Math.floor(i / g.cols)) * (g.rowCell ?? g.cell),
      0,
    ];
  }
  slotAt([x, y]) {
    const g = this.grid,
      col = Math.round(x / g.cell + (g.cols - 1) / 2),
      row = Math.round((g.rows - 1) / 2 - y / (g.rowCell ?? g.cell));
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
  // offset, read from the part's mesh and matrix. View transform inlined (no allocation per vertex): X = c·x − s·y,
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
      if (o.lines || o.partId === undefined || !o.mesh) continue;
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
      const M = o.M,
        V = o.mesh.v,
        F = o.mesh.f,
        n = F.length;
      for (let t = 0; t < n; t++) {
        for (let j = 0; j < 3; j++) {
          const q = V[F[t][j]],
            x = M[0][0] * q[0] + M[0][1] * q[1] + M[0][2] * q[2] + M[0][3] - C[0],
            y = M[1][0] * q[0] + M[1][1] * q[1] + M[1][2] * q[2] + M[1][3] - C[1],
            z = M[2][0] * q[0] + M[2][1] * q[1] + M[2][2] * q[2] + M[2][3] - C[2];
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
    for (const g of this.meshes.values()) this.drop(g);
    this.meshes.clear();
    this.model = m;
    this.pose = null;
    this.rebuild();
  }
  // Tilt and turn the dish at once, without a new model: every printed part keeps its shape when the aim changes.
  aim(elevation, azimuth) {
    if (!this.model?.mount) return;
    this.pose = { elevation, azimuth };
    if (this.mode === 'layout') return;
    for (const o of this.objects) this.place(o);
    this.rebuildOverlays();
  }
  // The model as aimed now.
  aimed(pose = this.pose) {
    return pose ? { ...this.model, p: { ...this.model.p, ...pose } } : this.model;
  }
  // Set an assembled object's matrix and exploded direction for the current aim. Without `exact` the pick box is taken
  // from the corners of the part's own box: loose, but it only has to skip parts far from the pointer.
  place(o, exact = false) {
    if (!o.inst) return;
    const m = this.aimed(),
      move = o.inst.part.kind === 'mount' && this.pose ? aimMotion(this.model, o.inst.part, this.pose) : null,
      point = move ? (q) => move(scenePoint(this.model, o.inst, q)) : (q) => scenePoint(m, o.inst, q);
    o.M = affine(point);
    o.dir = o.stock ? explodeOffset(m, o.inst).map((x) => x * 0.6) : explodeOffset(m, o.inst);
    if (exact) return Object.assign(o, extent(o.mesh, o.M));
    const g = this.data(o.mesh),
      corners = Array.from({ length: 8 }, (_, k) => g.min.map((x, j) => ((k >> j) & 1 ? g.max[j] : x)));
    Object.assign(o, extent({ v: corners }, o.M));
  }
  buffer(data) {
    const gl = this.gl,
      b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    return b;
  }
  // A mesh's buffers, built on first use and shared by every copy.
  data(mesh) {
    let g = this.meshes.get(mesh);
    if (!g) {
      const s = shade(mesh);
      g = {
        p: this.buffer(s.positions),
        n: this.buffer(s.normals),
        count: s.positions.length / 3,
        edges: s.edges.length ? this.lines(s.edges, true) : null,
        ...extent(mesh, IDENTITY),
      };
      this.meshes.set(mesh, g);
    }
    if (this.wire && !g.wire) g.wire = this.lines(wireframe(mesh));
    return g;
  }
  // Line segments. In place of a normal an edge carries its own vector, so the shader can leave out those that cover less
  // than a pixel or so: renderers draw them without a usable depth, as specks on the parts in front of them.
  lines(points, edge = false) {
    const along = new Float32Array(points.length);
    if (edge)
      for (let i = 0; i < points.length; i += 6)
        for (let k = 0; k < 6; k++) along[i + k] = points[i + 3 + (k % 3)] - points[i + (k % 3)];
    return { p: this.buffer(points), n: this.buffer(along), count: points.length / 3, edge };
  }
  drop(g) {
    for (const x of [g, g.edges, g.wire])
      if (x) {
        this.gl.deleteBuffer(x.p);
        this.gl.deleteBuffer(x.n);
      }
  }
  // Loose lines in world coordinates (bed outlines, the floor, dimensions).
  add(list, points, props) {
    if (points.length) list.push({ g: this.lines(points), M: IDENTITY, lines: true, own: true, dir: ZERO, ...props });
  }
  free(list) {
    for (const o of list) if (o.own) this.drop(o.g);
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
    if (this.mode === 'layout') this.rebuildPlates(m);
    else this.rebuildAssembly(m);
    this.rebuildOverlays();
  }
  rebuildAssembly(m) {
    this.layoutGrid = this.grid = null;
    const put = (inst, props = {}) => {
      const o = {
        inst,
        mesh: inst.part.mesh,
        g: this.data(inst.part.mesh),
        partId: inst.part.id,
        angle: inst.a ?? 0,
        base: this.colors[colorName(inst.part)],
        ...props,
      };
      this.place(o, true);
      if (m.mount) o.sweep = this.sweep(o);
      this.objects.push(o);
    };
    for (const inst of m.instances) put(inst);
    // bought rods and tubes, drawn at their real size
    const stock = (a, b, d, kind) =>
      put(
        { part: { kind, id: '', mesh: bar(a, b, d / 2) }, a: 0 },
        { partId: undefined, base: this.colors['--part-stock'], stock: true },
      );
    for (const l of m.feed?.legs || [])
      stock(l.lowerRodEnd || l.lower, l.upperRodEnd || l.upper, m.feed.rodDiameter || m.p.rodDiameter || 6, 'feed');
    if (m.feed?.mast?.tube) stock(m.feed.mast.lower, m.feed.mast.upper, m.feed.mast.diameter, 'feed');
  }
  // The space a part takes over the mount's whole elevation range. Framing uses it, so aiming never changes the zoom.
  sweep(o) {
    const [lo, hi] = this.model.mount.elevationRange,
      { azimuth } = this.model.p,
      was = this.pose;
    let box = { min: o.min, max: o.max };
    for (const elevation of [lo, (lo + hi) / 2, hi]) {
      this.pose = { elevation, azimuth };
      const t = { inst: o.inst, mesh: o.mesh, stock: o.stock };
      this.place(t, true);
      box = union(box, t);
    }
    this.pose = was;
    return box;
  }
  rebuildPlates(m) {
    const packing = m.p.packPlates,
      printParts = m.parts.filter((p) => p.printIncluded !== false),
      items = packing
        ? m.plates.flatMap((plate, i) =>
            plate.placements.map((placement, j) => ({
              part: placement.part,
              yaw: placement.yaw,
              i,
              placement,
              first: !j,
            })),
          )
        : printParts.map((part, i) => ({ part, yaw: 0, i, first: true }));
    // With packed plates the grid has one more slot than plates: the place to drop a part for a new plate.
    const bedCount = packing ? m.plates.length : printParts.length,
      slots = bedCount + (packing ? 1 : 0),
      cell = Math.max(m.p.bedX, m.p.bedY) + 24,
      // rows stand far enough apart that tall parts do not cover the plates behind them, seen from the home angle
      tallest = Math.max(0, ...items.map(({ part }) => part.dim?.[2] || 0)),
      rowCell = Math.max(cell, Math.min(m.p.bedY * 1.8, m.p.bedY + 24 + tallest * 0.7));
    // a portrait screen (a phone) takes fewer, larger columns
    const r = this.canvas.getBoundingClientRect(),
      aspect = r.width && r.height ? r.width / r.height : 1,
      cols = Math.max(1, Math.ceil(Math.sqrt(slots * Math.min(1, Math.max(0.4, aspect))))),
      rows = Math.ceil(slots / cols);
    this.layoutGrid = { cols, rows, cell, rowCell, tall: tallest };
    this.grid = packing ? { cols, cell, rowCell, count: bedCount, rows } : null;
    const at = (i) => [((i % cols) - (cols - 1) / 2) * cell, ((rows - 1) / 2 - Math.floor(i / cols)) * rowCell, 0];
    for (const item of items) {
      const { part } = item,
        bed = at(item.i),
        c = Math.cos((item.yaw * Math.PI) / 180),
        s = Math.sin((item.yaw * Math.PI) / 180),
        M = [
          [c, -s, 0, bed[0] + (item.placement?.x ?? 0)],
          [s, c, 0, bed[1] + (item.placement?.y ?? 0)],
          [0, 0, 1, 0],
        ],
        supported = part.supportMeshes.length > 0,
        whole = extent(packing && supported ? part.output : part.print, M);
      for (const mesh of [packing && !supported ? part.output : part.print, ...part.supportMeshes]) {
        const support = part.supportMeshes.includes(mesh);
        this.objects.push({
          mesh,
          g: this.data(mesh),
          M,
          dir: ZERO,
          partId: part.id,
          angle: 0,
          support,
          base: this.colors[colorName(part, support)],
          min: whole.min,
          max: whole.max,
          copy: item.placement?.copy,
          plate: packing ? item.i : undefined,
        });
      }
      if (!item.first) continue;
      this.add(this.objects, this.outline(bed), {
        base: [0.36, 0.36, 0.4],
        fixed: true,
        bed: packing ? item.i : undefined,
      });
      const n = packing && m.plates[item.i].placements.length;
      this.slots.push(
        packing
          ? {
              center: bed,
              text: `Plate ${item.i + 1}`,
              note: this.plateNote?.(item.i) || `${n} ${n === 1 ? 'part' : 'parts'}`,
            }
          : { center: bed, text: part.name, note: `${part.qty} to print` },
      );
    }
    if (packing) {
      const center = this.slotCenter(bedCount);
      this.add(this.objects, this.outline(center, true), { base: [0.36, 0.36, 0.4], fixed: true, bed: bedCount });
      this.slots.push({ center, text: 'New plate', empty: true });
    }
  }
  // Everything drawn that is not a printed part: the floor, tripod legs or post, signal path and dimensions.
  rebuildOverlays() {
    if (!this.model) return;
    this.free(this.overlays);
    this.notes = [];
    this.reach = 0;
    if (this.mode !== 'layout' && this.model.p?.diameter && this.model.focal) this.overlay(this.aimed());
    this.requestDraw();
  }
  overlay(m) {
    const D = m.p.diameter,
      whole = this.mode === 'assembled',
      base = m.mount ? (m.mount.lowestFaceZ ?? 0) : 0,
      tripod = m.mount?.tripod,
      drop = Math.max(0, m.mount?.sweepStandClearance ?? 0),
      floor = !m.mount ? -20 : tripod ? -tripod.height : base - (drop ? Math.ceil(drop / 10) * 10 + 10 : 0.5),
      bars = [];
    if (whole && tripod)
      for (const l of tripod.legs)
        bars.push(
          bar(
            l.boreEnd,
            l.boreEnd.map((v, k) => v + l.axis[k] * tripod.minLegLength),
            tripod.d / 2,
          ),
        );
    // a stand-in for the post or table edge the mount needs, so the drop below the base can be seen
    else if (whole && m.mount && drop) bars.push(bar([0, 0, floor], [0, 0, base - 0.2], 24, 40));
    for (const mesh of bars) {
      const s = shade(mesh);
      this.overlays.push({
        g: {
          p: this.buffer(s.positions),
          n: this.buffer(s.normals),
          count: s.positions.length / 3,
          edges: this.lines(s.edges, true),
        },
        own: true,
        M: IDENTITY,
        dir: ZERO,
        base: tripod ? this.colors['--part-stock'] : [0.2, 0.2, 0.23],
      });
    }
    this.floor = whole && m.mount ? floor : null;
    if (whole) {
      const r = Math.ceil((D * 0.7) / FLOOR_STEP) * FLOOR_STEP,
        grid = [];
      for (let v = -r; v <= r; v += FLOOR_STEP) grid.push(-r, v, floor, r, v, floor, v, -r, floor, v, r, floor);
      this.add(this.overlays, new Float32Array(grid), { base: [0.15, 0.15, 0.17], grid: true });
      this.notes.push({ floor: r, z: floor, text: `${FLOOR_STEP} mm squares` });
    }
    const inDish = (points) => new Float32Array(points.flatMap((q) => dishPoint(m, q)));
    if (this.focus && whole) {
      const f = m.focal,
        h = D * 0.015,
        cross = [
          [-h, 0, f],
          [h, 0, f],
          [0, -h, f],
          [0, h, f],
          [0, 0, f - h],
          [0, 0, f + h],
        ],
        rays = signalPath(m).flatMap((ray) => ray.slice(1).flatMap((q, i) => [ray[i], q]));
      this.add(this.overlays, inDish(rays), { base: [0.5, 0.66, 0.95], over: false });
      this.add(this.overlays, inDish(cross), { base: [0.95, 0.96, 1] });
      if (!this.dimensions) this.notes.push({ at: dishPoint(m, [0, 0, f]), text: 'Focus' });
      this.reach = Math.max(this.reach, f * 1.65);
    }
    if (this.dimensions && whole) this.measure(m, inDish);
    if (m.feed && whole) this.reach = Math.max(this.reach, m.feed.carrierFace * 1.7);
  }
  // Diameter, depth and focus as a drawing would show them, in the plane the side view looks at.
  measure(m, inDish) {
    const R = m.p.diameter / 2,
      f = m.focal,
      depth = (R * R) / (4 * f),
      out = R * 1.1,
      t = R * 0.03,
      top = Math.max(f, depth) + R * 0.18,
      lines = [];
    const put = (...points) => lines.push(...points.map(([y, z]) => [0, y, z]));
    const line = (a, b, tick, text) => {
      put(a, b);
      for (const [y, z] of [a, b]) put([y - tick[0] * t, z - tick[1] * t], [y + tick[0] * t, z + tick[1] * t]);
      this.notes.push({ at: dishPoint(m, [0, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2]), text });
    };
    line([-R, top], [R, top], [0, 1], `${m.p.diameter} mm across`);
    for (const y of [-R, R]) put([y, depth + t], [y, top]);
    line([out, 0], [out, depth], [1, 0], `${Math.round(depth)} mm deep`);
    line([-out, 0], [-out, f], [1, 0], `Focus at ${Math.round(f)} mm`);
    put([-out, f], [0, f]);
    this.add(this.overlays, inDish(lines), { base: [0.8, 0.82, 0.86] });
  }
  // Layout framing: the plate grid fills the view's width or height, whichever binds first, with room for the parts
  // standing up from the plates (the view's short side spans 1.32 × extent; see draw()).
  layoutFrame() {
    const g = this.layoutGrid;
    if (!g) return 1;
    const r = this.canvas.getBoundingClientRect();
    const rowCell = g.rowCell ?? g.cell;
    if (!r.width || !r.height) return g.cell * Math.max(g.cols, g.rows);
    const fw = Math.max(1, r.width / r.height),
      fh = Math.max(1, r.height / r.width),
      tall = (g.tall ?? this.model?.p?.bedZ ?? 250) * 0.75;
    return (Math.max((g.cols * g.cell) / fw, (((g.rows - 1) * rowCell + g.cell) * 0.66 + tall) / fh) * 1.25) / 1.32;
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
      const box = o.sweep || o;
      for (let k = 0; k < 3; k++) {
        min[k] = Math.min(min[k], box.min[k] + o.dir[k] * e);
        max[k] = Math.max(max[k], box.max[k] + o.dir[k] * e);
      }
    }
    if (this.floor !== null && this.floor !== undefined) min[2] = Math.min(min[2], Math.max(this.floor, min[2] - 60));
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
    const [yaw, pitch] = VIEWS.front(this.model?.mount),
      c = Math.cos(yaw),
      s = Math.sin(yaw),
      cp = Math.cos(pitch),
      sp = Math.sin(pitch);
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
    if (o.fixed || o.partId === undefined) return c;
    if (this.selected && o.partId !== this.selected) c = c.map((x) => x * 0.55);
    // the first copy in full accent, the others of the same part in half
    if (this.selected === o.partId && !o.support)
      c = this.mode === 'layout' || this.first(o) ? this.accent : this.accent.map((x, k) => (x * 0.45 + c[k]) / 1.6);
    if (this.jointSelection) {
      const active = this.jointSelection.some((j) => j.part === o.partId && Math.abs(j.angle - o.angle) < 0.001);
      c = active ? this.accent : o.base.map((v) => v * 0.4);
    }
    return c;
  }
  first(o) {
    return this.objects.find((q) => q.partId === o.partId) === o;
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
    const show = (g, o, color, unlit, mode) => {
      const M = o.M,
        off = o.drag || o.dir.map((x) => x * e);
      gl.bindBuffer(gl.ARRAY_BUFFER, g.p);
      gl.vertexAttribPointer(this.pos, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, g.n);
      gl.vertexAttribPointer(this.norm, 3, gl.FLOAT, false, 0, 0);
      gl.uniformMatrix3fv(
        this.loc.turn,
        false,
        [0, 1, 2].flatMap((k) => M.map((row) => row[k])),
      );
      gl.uniform3fv(
        this.loc.move,
        M.map((row, k) => row[3] + off[k]),
      );
      gl.uniform3fv(this.loc.color, color);
      gl.uniform1f(this.loc.unlit, unlit);
      gl.uniform1f(this.loc.shortest, g.edge ? (3.2 * this.extent * 0.66) / (this.zoom * Math.min(w, h)) : 0); // 1.6 pixels
      gl.drawArrays(mode, 0, g.count);
    };
    const all = [...this.objects, ...this.overlays].filter((o) => !(o.grid && below)),
      stock = (o) => e && o.stock; // rods would float beside an exploded dish
    // surfaces a hair behind their own edge lines
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(0.5, 1);
    for (const o of all) if (!o.lines && !stock(o)) show(o.g, o, this.color(o), 0, gl.TRIANGLES);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    for (const o of all) {
      if (stock(o)) continue;
      if (o.lines) show(o.g, o, this.color(o), 1, gl.LINES);
      const edges = (this.wire && o.g.wire) || o.g.edges;
      if (edges)
        show(
          edges,
          o,
          this.color(o).map((x) => x * 0.3),
          1,
          gl.LINES,
        );
    }
    this.labels();
    this.captions();
  }
  // Short captions over the assembly (dimensions, focus, floor scale), kept inside the view.
  captions() {
    const layer = this.noteLayer;
    if (!layer) return;
    const notes = this.notes || [],
      doc = layer.ownerDocument,
      { width, height } = this.canvas.getBoundingClientRect(),
      cam = this.camera(),
      scale = ((this.extent * 0.66) / this.zoom) * Math.max(1, height / width);
    while (layer.children.length > notes.length) layer.lastChild.remove();
    while (layer.children.length < notes.length) layer.append(doc.createElement('span'));
    notes.forEach((note, i) => {
      const el = layer.children[i],
        // the floor's caption stands at the visible corner nearest to the viewer
        at = note.at ? [note.at] : [-1, 1].flatMap((a) => [-1, 1].map((b) => [a * note.floor, b * note.floor, note.z])),
        spots = at
          .map((q) => cam.toView(...q))
          .map((v) => [
            (((v[0] + this.pan[0]) / ((scale * width) / height) + 1) / 2) * width,
            ((1 - (v[1] + this.pan[1]) / scale) / 2) * height,
          ])
          .filter(([x, y]) => x > 0 && y > 0 && x < width - 60 && y < height),
        [x, y] = spots.reduce((a, b) => (b[1] > a[1] ? b : a), spots[0] || [0, 0]);
      el.className = 'scene-note' + (note.floor ? ' floor' : '');
      el.textContent = note.text;
      el.hidden = !spots.length || (note.floor && Math.cos(this.pitch) < 0.05);
      el.style.left = x.toFixed(1) + 'px';
      el.style.top = y.toFixed(1) + 'px';
    });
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

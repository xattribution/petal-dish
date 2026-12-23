# Architecture

How the generator is put together and what has to stay true. For the reasons, see [DECISIONS.md](DECISIONS.md).

## From settings to a kit

```mermaid
flowchart LR
  S[Settings] --> V[validate]
  V --> P[plan: petals and rings]
  P --> D[petals and hub]
  D --> C[seam stations and joints]
  C --> F[feed and its support]
  F --> M[mount]
  M --> L[print plates]
  L --> K[kit: 3MF, STL, PDF, lists]
```

`src/build.js` runs this chain and returns one model object. Everything else reads that object: the page, the manual, the lists and the tests.

| Step | Code | What it does |
|---|---|---|
| Settings | `src/core/params.js` | One table (`PARAMS`) with every setting. `validate()` throws a `SettingError` with the field and a value that would work |
| Codes | `src/core/config.js` | A design as text (`P1.…`) and its short ID. The ID leaves out where the dish points |
| Plan | `src/dish/plan.js` | Tries petal and ring counts, estimates plates from quick outlines, packs the best ones for real |
| Petals, hub | `src/dish/petal.js`, `flange.js`, `hub.js`, `datums.js`, `stiffeners.js` | Solids. `datums.js` holds the heights and holes that parts share |
| Joints | `src/core/connections.js`, `src/dish/seams.js` | Which joint each seam has. Every joint can be set on its own |
| Feed | `src/feed/` | Optics, polarizers, holders |
| Mount | `src/mount/` | Base, yoke, worm drive, tripod, loads |
| Plates | `src/export/pack.js`, `src/core/mesh.js` | Nests parts by their outline in every 4 mm of height |
| Kit | `src/export/` | `exports.js` writes the ZIP; `guide.js` the words; `manual.js` the PDF |
| Page | `src/app/` | `app.js` is the hub; the form is described in `form-layout.js`; `engine.js` runs the chain in a worker |

`src/dish/geometry.js` is the public entry for scripts and tests. It holds no code of its own.

## The model

`build(settings)` returns `m`:

- `m.p`: the settings, complete and validated. `m.layout`: `{n, rows}`.
- `m.parts`: one entry per different part: `id`, `name`, `kind` (`panel`, `hub`, `feed`, `mount`, …), `qty`, `mesh` (as assembled), `output` (as printed, on the bed), `spec`.
- `m.instances`: where each copy sits in the dish: `part`, an angle `a`, sometimes a `matrix`.
- `m.plates`: `placements` with `copy`, `x`, `y`, `yaw`.
- `m.feed`, `m.mount`, `m.warnings`, `m.bolts`.

A mesh is `{v: [[x, y, z], …], f: [[a, b, c], …]}` in millimeters. `src/core/solid.js` wraps the Manifold kernel. WASM memory is not garbage collected, so solids are made inside `solidScope()`, which frees them at the end.

## Coordinates

- **Dish:** z along the axis, 0 at the vertex of the parabola, positive toward the focus. The reflecting face is `z = r² / 4F`.
- **Seam:** a flange has an origin `o`, a direction `e` along the seam (away from the hub), and `v` across the seam into its own petal.
- **Station** (one fastening point on a seam): X across the seam into the petal, Y toward the shell, U along the seam. `stationFrame()` in `seams.js` turns it into dish coordinates.

## How a petal prints

This decides most shapes. With n petals and h = 180°/n:

- The petal stands on one of its two seam faces, the **bed side** (`male: false`). That whole face is the first layer. Pockets in it are fine. Anything that sticks out of it is impossible.
- The other seam face, the **upper side** (`male: true`), leans. Its outward normal stands 2h away from straight up: 60° for 6 petals, 45° for 8, 22.5° for 16.
- Going outward along the upper seam climbs by sin 2h. So a lip on the rim side of a pocket in that face is a ceiling, and one on the hub side is not.
- A face prints without support when its normal points down by less than about 45° (`n.z ≥ -0.68` in the code). Short bridges between two walls are fine.
- Printers shrink differently in height and width. In this position that changes the petal's angle, and the errors add up to a gap at the rim. The setting *Petal Z scale* and the sector gauge in the fit tests correct it.

## Assembly limits

- With one ring, a dish can be built as two halves that are then pushed together square-on, because opposite seams lie in one plane.
- With two or more staggered rings, an outer petal slides in radially, at an angle h to its seams. Features that stick out across a seam must allow that slide. Parts pushed in from the back afterward have no such limit.

## Speed and memory

The dish, the feed and the mount are each kept between builds, keyed on the settings that can reach them (`src/core/memo-keys.js`, from `affects`, `when` and `only` in the settings table). Turning the dish or changing the plates does not rebuild petals.

## The page and its worker

The worker is started from text inside the page, so the single offline file works from a disk. Messages: `build`, `kit`, `pdf`, `scad`, `manifest`, `plates`, `pack`, `move`, `fit`. One build runs at a time; changes made meanwhile are folded into the next one. Undo keeps whole states as text (`src/app/history.js`), also of designs that were refused.

## Release parts

- `dist/index.html`, `app.bundle.js`, `style.css`: the hosted page. `dist/petal-6.0-offline.html`: the same in one file. `dist/BUILD.json`: checksums, read by the installer.
- `BUILD_ID` is a hash of the sources, so equal sources give an equal build.
- Service name `petal`, port 56302.

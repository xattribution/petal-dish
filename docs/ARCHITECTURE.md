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

| Step        | Code                                                                                                      | What it does                                                                                                                                                                              |
| ----------- | --------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Settings    | `src/core/params.js`                                                                                      | One table (`PARAMS`) with every setting. `validate()` throws a `SettingError` with the field and, where there is one, a value that would work. Help texts are in `src/app/form-layout.js` |
| Codes       | `src/core/config.js`                                                                                      | A design as text (`P1.…`) and its short ID. The ID leaves out the aim: azimuth, elevation, polarization and feed angle (`AIM`)                                                            |
| Plan        | `src/dish/plan.js`                                                                                        | Tries petal and ring counts, estimates plates from quick outlines, packs the best ones for real                                                                                           |
| Petals, hub | `src/dish/petal.js`, `flange.js`, `seam-screw.js`, `hub-clamp.js`, `hub.js`, `datums.js`, `stiffeners.js` | Solids. `datums.js` holds the heights and holes that parts share                                                                                                                          |
| Joints      | `src/core/connections.js`, `src/dish/seams.js`                                                            | Which joint each seam has. Every joint can be set on its own                                                                                                                              |
| Feed        | `src/feed/`                                                                                               | Optics and polarizers; the legs that carry it (`rim-leg.js`), the crown they meet in (`crown.js`), the mast (`mast.js`). Sizes the page needs without the kernel are in `leg-size.js`     |
| Mount       | `src/mount/`                                                                                              | Base, yoke, worm drive, tripod, loads                                                                                                                                                     |
| Plates      | `src/export/pack.js`, `footprint.js`, `fill-plates.js`                                                    | Nests equal parts by their outline in every 4 mm of height, then lays out everything but the petals once more by outline where that saves a plate                                         |
| Kit         | `src/export/`                                                                                             | `exports.js` writes the ZIP; `guide.js` the words; `manual.js` the PDF                                                                                                                    |
| Page        | `src/app/`                                                                                                | `app.js` is the hub; the form is described in `form-layout.js`; `engine.js` runs the chain in a worker                                                                                    |

`src/dish/geometry.js` is the public entry for scripts and tests. It holds no code of its own.

## The model

`build(settings)` returns `m`:

- `m.p`: the settings, complete and validated. `m.layout`: `{n, rows}`: petals per ring and rings.
- `m.parts`: one entry per different part: `id`, `name`, `kind` (`panel`, `hub`, `screw`, `feed`, `mount`), `qty`, `mesh` (as assembled), `output` (as printed, with the breakaway wall), `print` (the same without it), `spec`. A feed's leg prints bent and is drawn seated, so its `output` is not its `mesh` turned over.
- A petal's `spec.flanges[]` says where its joints are: `frame` `{o, e, v}`, `start`, `end`, `stations` (mm along `e`), `levels` (z), `male`, `family` (`radial` or `ring`), `joint`, `bolt`.
- `m.instances`: one entry per copy: `part` (the object, not its id), an angle `a` in radians about z, sometimes a `matrix` that is applied before it. Mount parts are in the mount's own frame. `scenePoint()` in `src/core/scene.js` gives the final place of a point of any part.
- `m.tools`: the same for parts that are no part of the dish, such as the key of the printed screws. The page shows one while it is selected; nothing else reads them.
- `m.plates`: `placements` with `part`, `copy`, `x`, `y`, and `yaw` in degrees.
- `m.seams`: `{screws, bolts: {3, 4}}`. `m.bolts`: bought screws in the dish itself. `m.feed`, `m.mount`, `m.warnings`.

A mesh is `{v: [[x, y, z], …], f: [[a, b, c], …]}` in millimeters. `src/core/solid.js` wraps the Manifold kernel. WASM memory is not garbage collected, so solids are made inside `solidScope()`, which frees them at the end.

## Coordinates

- **Dish:** z along the axis, 0 at the vertex of the parabola, positive toward the focus. The reflecting face is `z = r² / 4F`.
- **Seam:** a flange has an origin `o`, a direction `e` along the seam, and `v` across the seam into its own petal. A **radial** seam runs from the hub to the rim, and `e` points away from the hub. A **ring** seam lies between two rings, and `e` runs around the dish.
- **Station** (one fastening point on a seam): X across the seam into the petal, Y toward the shell, U along the seam. `stationFrame()` in `seams.js` turns it into dish coordinates.

## How a petal prints

This decides most shapes. With n petals and h = 180°/n:

- The petal stands on one of its two radial seam faces, the **bed side** (`male: false`). That whole face is the first layer. A pocket in it is fine if its ceiling spans at most 10 mm one way or is sloped. Anything that sticks out of it is impossible.
- The other radial seam face, the **upper side** (`male: true`), leans. Its outward normal stands 2h away from straight up: 60° for 6 petals, 45° for 8, 22.5° for 16.
- A _ceiling_ is a face that points down in print. It prints without support when it leans at most about 45° from vertical. `flange.js` aims for a normal with `n.z ≥ -0.68`. `check-printability.py` flags faces below -0.717, but lets small ones pass down to 61° from vertical, and flat bridges up to 10 mm between two walls and specks up to 3 mm.
- **Undercuts in the upper face.** Going outward along the seam climbs by sin 2h. The underside of a lip that is parallel to the face has `n.z = -cos 2h`: -0.50 for 6 petals, -0.71 for 8 (the limit), -0.81 for 10, -0.92 for 16. On the hub side of a pocket a sloped lip prints for every count, and it grows out of the wall. On the rim side it starts in mid-air at its free edge. The pocket's own rim-side end has `n.z = -sin 2h` (-0.87 for 6, -0.71 for 8) and has to be sloped as well.
- **Ring seams** stand almost upright: along the seam the climb is cos(h ± h/2), 0.83 to 0.98 for 8 petals. The upper end of a pocket there is a ceiling and needs a slope or a roof. On a ring seam `male: true` is the outer edge of the inner ring and `male: false` the inner edge of the outer ring; neither lies on the bed.
- Printers shrink differently in height and width. In this position that changes the petal's angle, and the errors add up to a gap at the rim. The setting _Petal Z scale_ and the sector gauge in the fit tests correct it.

## Assembly limits

- With one ring, the last two seams close by pushing two finished halves straight together, because opposite seams lie in one plane. So a joint may stick out across the seam.
- With two or more staggered rings, an outer petal slides in radially, at an angle h to its seams. A joint that sticks out across a seam must allow that slide. Parts pushed in from the back afterward have no such limit.

## Speed and memory

The dish, the feed and the mount are each kept between builds, keyed on the settings that can reach them (`src/core/memo-keys.js`, from `affects`, `when` and `only` in the settings table). Turning the dish, moving parts between plates or changing the gap on a plate does not rebuild petals. Changing the size of the printer does, because the split into petals depends on it.

## Adding or changing a joint between petals

| Part of the job          | Files                                                                                                                                                                                                         |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Setting and codes        | `src/core/params.js` (`seamJoint`), `connections.js` (allowed values), `config.js` (`PRINT_KEYS` if it has loose parts, `BASE` for new settings), `interface.js` if parts stop mating                         |
| Shape in the petal       | `src/dish/flange.js` (which side a station is on), `seam-screw.js` (the printed screw and both sides of its station), `petal.js` (`ribKeepOut`)                                                               |
| Where the stations are   | `seamStations()` in `seam-screw.js`, for screws and bolts alike                                                                                                                                               |
| Fitting on the dish      | `fitSeams()` in `src/dish/seams.js`: pairs the two halves of every station, counts what holds them (`m.seams`), places the screws                                                                             |
| Test print, lists, words | `src/dish/coupons.js`, `hardware.js`; in `src/export/`: `fastening.js` (names), `guide.js` (`seamFit`, `assembly`), `exports.js` (fit test, manifest), `print-settings.js`, `filament.js`, `hardware-list.js` |
| Page                     | in `src/app/`: `form-layout.js` (`SEAM_JOINTS`), `icons.js`, `design-facts.js`, `part-colors.js`                                                                                                              |
| Tests                    | `seam-screw`, `connections`, `seam-bolts`, `structure`, `rings`, `integration`, `params`, `kit`, `memo`; `scripts/golden.mjs`, `fuzz.mjs`, `check-ui.cjs`                                                     |

`seamJoint`: 0 bolts, 5 printed screws. 1 to 4 stood for snap clips, bolts or clips, levers and wedge keys. Old codes contain them: `OLD_SEAMS` in `config.js` turns them into 5. Never give those numbers to anything else.

The hub: `src/dish/hub-clamp.js` (plate, cap and the petals' noses) with `hubClamp` 1, `hub.js` with 0. A clamped hub decides a few settings for itself; `settled()` in `params.js` does that once, at the start of `build()`.

## The page and its worker

The worker is started from text inside the page, so the single offline file works from a disk. Messages: `build`, `kit`, `pdf`, `scad`, `manifest`, `plates`, `pack`, `move`, `fit`. One build runs at a time; changes made meanwhile are folded into the next one. Undo keeps whole states as text (`src/app/history.js`), also of designs that were refused.

## Release parts

- `dist/index.html`, `app.bundle.js`, `style.css`: the hosted page. `dist/petal-6.0-offline.html`: the same in one file. `dist/BUILD.json`: checksums, read by the installer.
- `BUILD_ID` is a hash of the sources, so equal sources give an equal build.
- Service name `petal`, port 56302.

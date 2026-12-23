# Working on this project

Read this first, whoever or whatever you are. It says what the project is, how to change it without breaking it, and where the reasoning behind it is written down.

| Question | Where |
|---|---|
| What is it, how do I run it? | [README.md](README.md) |
| How is the code put together, and what must stay true? | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) |
| Why is it built this way, and what was tried and dropped? | [docs/DECISIONS.md](docs/DECISIONS.md) |
| What happened lately, what is half done, what is next? | [docs/WORKLOG.md](docs/WORKLOG.md), newest entry first |
| What is planned? | [docs/ROADMAP.md](docs/ROADMAP.md) |
| What was checked, and how? | [docs/VALIDATION.md](docs/VALIDATION.md) |

## The project in one paragraph

Makani Specter is a parabolic dish antenna printed in pieces on an ordinary 3D printer. The generator is called PETAL. It is a browser app without a server: the person sets a size, a printer and a few choices, and it builds every part as a closed solid, packs the parts onto print plates and exports a kit (3MF, STL, PDF manual, shopping list, fit tests). Plain JavaScript modules, the Manifold geometry kernel (WASM) in a web worker, no framework.

## Before you change anything

1. Read the newest entry of `docs/WORKLOG.md`. It names the branch in use, what is unfinished and what not to touch.
2. `git log --oneline -15` and `git status`. Other people and agents work here too.
3. Search `docs/DECISIONS.md` for the thing you want to change. If it was tried before, the reason it failed is there.

## Commands

```bash
npm ci
npm test                       # every file in tests/, side by side; about 8 minutes on 4 cores
node scripts/test.mjs rings    # one file, or several names
npm run build                  # dist/ from src/
npm run test:ui                # builds, then drives the offline page in jsdom; about 4 minutes
node scripts/check-ui.cjs joints share   # only some sections of that
npm run format:check
npm run fuzz                   # random valid designs
npm run docs                   # the default guides in docs/DEFAULT-*.md
npm run golden -- save         # before a refactoring; `npm run golden` afterward lists every part that changed
```

More checks: `npm run test:pdf` (manual), `test:hosting` (installer; downloads Caddy once) and `test:feed-envelope` (feed parts) need Python with numpy, trimesh and manifold3d. `test:scad` (SCAD snapshot) needs OpenSCAD. `test:collector` (the collector's rays) needs only Node.

To see how a shape prints, write the parts in their print position and scan them for overhangs:

```bash
node scripts/export-parts.mjs '{"diameter": 500, "bedX": 325, "bedY": 320}'   # to tmp/print
python3 scripts/check-printability.py tmp/print/petal-*.stl
node scripts/air.mjs '{"diameter": 500}' petal-1       # strands that begin in mid-air, which the first check cannot see
```

## Rules that are easy to break

- **This repository is public.** No names, contact details, places, or anything about who a dish is for. No keys or tokens.
- **`dist/` is generated and committed.** The Linux installer and the Docker image serve it as it is in the repository. After changing `src/`, run `npm run build` and commit `dist/` and `src/core/version.js` with it. Never edit `dist/` by hand.
- **Codes are forever.** A design code (`P1.…`) must load as the same design in every later version. In `src/core/config.js` no value in `BASE` and nothing in `DICT` may change. A new setting enters `BASE` with the value that reproduces the designs made before it existed.
- **Settings live in one table**, `PARAMS` in `src/core/params.js`: default, range, unit, when it applies and which meshes it can reach (`affects`). A wrong `affects` serves a stale mesh. `tests/memo.test.mjs` builds every setting warm and cold to catch that.
- **Petals print standing on one seam flange.** Nothing may stick out of that face, and no face may lean more than about 45° without support. Check new shapes as shown above. The geometry is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#how-a-petal-prints).
- **Parts that mate have a revision.** Raise `INTERFACE_REVISION` in `src/core/interface.js` when old and new petals, hubs or joints no longer fit each other, and say so in the release text.
- **Calculated is not measured.** Nothing of the current revision has been printed or load-tested. Texts say "calculated". Never write that something holds, fits or works unless a person printed it, and record what they found in `docs/DECISIONS.md`.
- **Generated or huge files:** do not print `dist/app.bundle.js`, `dist/*.html` or any `src/**/*-meshes.js` to a terminal.
- **README.md:** the line that links Self-hosting and the heading "Status and limits" after it are left alone until [pull request 18](https://github.com/xattribution/petal-dish/pull/18) (PETAL Locate, a separate tool) is merged, so that it merges cleanly.

## How the owner wants it

These come from real feedback. They outrank general advice.

- **Less hardware is better.** Fewer bought parts, fewer kinds of parts, nothing fiddly. A joint has to pull parts together, not hope they fit.
- **Clean and obvious in the hand.** The owner printed the snap clips and called them and the toggle levers janky. They are gone. Do not bring them back, and read D-14 before you invent another joint.
- **No hex sockets in printed parts.** "In plastic Allen is terrible": it rounds. What a hand turns gets an ordinary knob (D-19).
- **"Don't make it weird."** It has to come out of a real printer and make sense in the hand. Prefer the shape everybody knows, run `node scripts/air.mjs` on new shapes, and look at the slicer's preview, not only at the solid (D-20).
- **Every petal of a ring is the same part**, and nothing is drilled through the reflecting face.
- **Show, do not tell.** The page has no explaining paragraphs. Help sits behind an (i). Results are drawings and numbers.
- **Look:** selected things are filled solidly. Colors are CSS variables. No stripe along the left edge of a row or card, no gold or amber, no tinted half-selected states, no product name as a page heading, no wall of chips or cards. It must work on a folding phone, closed and open.
- **American spelling**, plain words, no exclamation marks.

## How work is done here

1. **Decide with evidence.** For anything mechanical, build the solid, check how it prints, and calculate the load, before writing the feature. Note the options you rejected.
2. **Write the test that fails first** when you fix a bug. Never skip or weaken a test to get green.
3. **Change one thing per commit**, with a message that says what is different for the person using it.
4. **Verify in the real page** (`dist/petal-6.0-offline.html` in a browser), not only in tests.
5. **Deliver.** Commit to the branch named in the newest work log entry and push it. The owner merges pull requests, nobody else. Never force-push.
6. **Leave a trail.** Before you stop, add an entry to `docs/WORKLOG.md`, and to `docs/DECISIONS.md` if you decided something. Say what you did not check.

If you have access to the owner's CrewBridge knowledge base, the project's home there is the note **Makani Specter _Index**. The files in this repository are the source; the notes there summarize them and say who is working on what.

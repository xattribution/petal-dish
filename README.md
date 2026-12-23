# Makani Specter

A parabolic dish you print in pieces on an ordinary 3D printer. Enter the size and your printer's build volume; the app splits the dish into petals that fit the bed and exports the whole kit: print plates, single parts, an illustrated assembly manual and a shopping list. It designs the feed support, the aiming mount and the polarizer for left-hand and right-hand signals along with it.

It runs in the browser. There is no account and nothing is uploaded. The generator inside is called PETAL, which is why files, codes and the repository carry that name.

![A 500 mm dish with a turning polarizer disc and the geared mount](docs/snapshots/hero.png)

## Get started

Pick one of four ways to run it.

### 1. Open the offline app (no install)

Download **[`dist/petal-6.0-offline.html`](dist/petal-6.0-offline.html)** and open it in a browser. It is a single file with everything built in, and it works without a network connection.

### 2. Self-host on Linux (one command)

```bash
curl -fL https://raw.githubusercontent.com/xattribution/petal-dish/main/scripts/install-linux.sh -o /tmp/petal-install.sh \
  && sudo bash /tmp/petal-install.sh --port 56302 --ref main
```

Then open `http://SERVER-IP:56302`. The installer sets up a small verified web server and a boot-persistent `petal` service.

| Option | Meaning |
|---|---|
| `--port N` | Listen on port N (default 56302) |
| `--ref REF` | Install a branch, tag or full commit SHA (default `main`) |
| `--localhost` | Bind to 127.0.0.1 only, e.g. behind your own reverse proxy |

To update, re-run the same command. For status, logs and rollback, see [docs/SELF-HOSTING.md](docs/SELF-HOSTING.md).

### 3. Docker

```bash
git clone https://github.com/xattribution/petal-dish.git && cd petal-dish
docker compose up -d --build
```

Then open `http://SERVER-IP:56302`. Compose builds an nginx image from the committed `dist/` and publishes port 56302. This serves the static build only. It does not run the verified Linux installer.

To update, run this one line from anywhere. It pulls the latest build, rebuilds the image, restarts the container and removes the old image. Change `~/petal-dish` if you cloned somewhere else.

```bash
git -C ~/petal-dish pull --ff-only && docker compose -f ~/petal-dish/compose.yaml up -d --build && docker image prune -f
```

If Docker needs `sudo` on your server, use this form instead:

```bash
sudo git -C ~/petal-dish pull --ff-only && sudo docker compose -f ~/petal-dish/compose.yaml up -d --build && sudo docker image prune -f
```

Each build loads its script and styles under new URLs, so a normal reload shows the update.

### 4. Run from source

```bash
git clone https://github.com/xattribution/petal-dish.git && cd petal-dish
npm ci
npm run build                      # rebuilds dist/app.bundle.js and the offline file
python3 -m http.server 56317 -d dist  # then open http://localhost:56317
```

## Your first dish

![The app on the Feed step: settings on the left, the dish in the middle, parts on the right](docs/snapshots/app.png)

1. **Start from** a design: *Makani Specter, 500 mm* has the turning polarizer and the geared mount, *Dish only* is a bare 400 mm dish, and a third one stands on three legs. Pick your printer.
2. Walk down the five steps: **Dish**, **Joints**, **Feed**, **Mount**, **Printing**. Every change rebuilds the model. A number that does not work says why under its field and offers the nearest one that does.
3. **Download print kit.** The ZIP holds the plates as 3MF and STL, every part as STL in its print orientation, `ASSEMBLY.pdf`, `SHOPPING-LIST.csv` and the fit tests.
4. **Print the fit tests first**, then one petal, then the rest. They take little plastic and tell you whether the screws and the gear fit before you spend days on the dish.

| Printing: the plates, how long they take and how much they weigh | On a phone |
|---|---|
| ![Plates of the 500 mm kit with their times and weights](docs/snapshots/plates.png) | <img src="docs/snapshots/phone.png" alt="The Mount step on a phone" width="260"> |

## Left-hand, right-hand and linear signals

A satellite signal can be linear, or circular and turning left (LH) or right (RH). A simple feed hears only one straight direction: it loses half of a circular signal and cannot tell the two hands apart. **Turning the round main dish changes nothing**, since it is the same from every side. Something between the dish and the receiver has to turn, and there are three parts for that:

| Part | For | How to set it |
|---|---|---|
| **Polarizer disc** (Feed layout *Turning disc*) | Any small linear feed, such as a flat-front LNB | A second small reflector with copper strips in front of the dish. Turn it to LH, LIN or RH; it clicks every 45° |
| **Polarizer cartridge** | A feed with a round, open, straight throat | A plastic slab in a sleeve that slides into the throat. Turn it to LH, LIN or RH |
| **Feed collar** | Linear signals at an angle | Loosen, turn the feed on the degree scale, tighten |

If you do not know the hand, try both marks. The right one is more than 10 dB stronger. If the feed is already made for circular signals, you need none of these. [How it works, sizes and limits](docs/POLARIZATION.md).

## The mount

![The Mount step with the side view of the geared drive](docs/snapshots/mount.png)

One knob raises and lowers the dish from 0° to 90°, 5° per turn, against printed stops. It is a worm and a gear, so the dish cannot turn it back: nothing is squeezed, there are no rubber pads, and it stays where you leave it. A second hand knob frees the azimuth. The base bolts down, stands on three legs of your own tube, or is left out for a stand you already have.

The app shows how much of the gear's strength the weight and the wind use for your dish. Those are calculated, not measured. [Mount details](docs/SIMPLE-MOUNT.md). Mounts saved with the older friction clamp still load as they were.

## Sharing a design

The code at the top right, such as `Z14B-MA59` in the picture above, stands for every setting that shapes the parts, every joint choice and every moved part. Two people who see the same code print the same parts. Where the dish points and which signal it is set for do not change it, because the parts stay the same. Click it to copy a link or a code, load one, or save designs by name in this browser. The address bar always holds the current link, so a reload keeps your work. Undo and redo cover every change.

The manual prints the code on each page, and `parameters.json` in the kit holds it. A code from an older version still loads. Its parts may differ from the ones printed then, and the app says so.

## Options at a glance

| Choice | Options |
|---|---|
| **Dish** | 260 to 1200 mm, f/D as you need it, 1 to 8 rings of petals, or the largest dish that fits a number of plates |
| **Petal seams** | [Printed screws](docs/JOINTS.md), nothing to buy · M3 or M4 bolts. Behind the reflecting face, and each joint can be set on its own |
| **Petals to hub** | [Clamped](docs/JOINTS.md#the-clamped-hub) by the four mount bolts · or one screw for each petal, into an insert or through |
| **Stiffening** | A band behind the rim ([Wall, Hook or Frame](docs/PRINTING-LARGE-PETALS.md#rim-band-and-underside-ribs)) · ribs · a center ring |
| **Rim support** | A [breakaway wall](docs/PRINTING-LARGE-PETALS.md#breakaway-rim-support) that holds the tall rim still while it prints |
| **Feed** | None · prime focus · Cassegrain (experimental) · [Gregorian collector](docs/FEED-OPTICS.md#gregorian-collector) · turning polarizer disc. On [printed legs that hook over the rim](docs/FEED-OPTICS.md#legs-crown-and-cap): no holes in the petals |
| **Mount** | None · printed base · tripod sockets · bolted to your stand. Geared drive or friction clamp; arm on the right, the left or both sides |
| **Printing** | Presets for the Prusa CORE One L and Bambu Lab H2D and H2C, common volumes or your own · ASA, PETG, PCTG or PLA for weights · parts nested on plates and moved by hand where you want them |

| Exploded | From behind | Collector on a tripod |
|---|---|---|
| ![Every part of the 500 mm kit, pulled apart](docs/snapshots/exploded.png) | ![The 500 mm dish from behind with ribs, hub and mount](docs/snapshots/rear.png) | ![A 400 mm dish with the collector bowl on three legs](docs/snapshots/collector.png) |

In the 3D view, drag to orbit, use the middle button or Shift to pan, and scroll to zoom. On a touchscreen, two fingers pan and pinch. Click a part to see its size, weight and file. On the plates, drag a part to another plate.

## Documentation

- [Printing a kit](docs/PRINTING.md): order, settings for each material. [Printing large petals](docs/PRINTING-LARGE-PETALS.md): warping and the rim support
- [Receiving circular and linear signals](docs/POLARIZATION.md)
- [Assembly notes](docs/DEFAULT-ASSEMBLY.md) for the default dish. Your kit has a version for your settings
- [Test article procedure](docs/TEST_ARTICLE.md): what to print and measure first
- [Reflective surface](docs/REFLECTOR.md): foil tape and conductive coatings
- [Feed layouts and the legs that carry them](docs/FEED-OPTICS.md)
- [What holds the dish together](docs/JOINTS.md) · [Aiming mount](docs/SIMPLE-MOUNT.md)
- [Roadmap](docs/ROADMAP.md) · [Design review](docs/DESIGN-REVIEW.md)
- For people and AI agents who work on the code: [AGENTS.md](AGENTS.md) · [Architecture](docs/ARCHITECTURE.md) · [Decisions](docs/DECISIONS.md) · [Work log](docs/WORKLOG.md)
- [Engineering limits](docs/ENGINEERING.md) · [Validation record](docs/VALIDATION.md)
- [Self-hosting](docs/SELF-HOSTING.md)

## Status and limits

This is an **engineering prototype**. Every strength, gain and polarization figure is calculated, and nothing here is a load, weather or RF rating. Petals of an earlier revision were printed and assembled with bolts; its snap clips did not hold. Nothing of revision 14 has been printed yet: not the printed screws, the clamped hub, the legs over the rim, the geared drive, the polarizers, the feed collar, the collector or the tripod. Printed plastic needs a conductive finish and a proper RF feed before it works as an antenna. Parts of interface revision 14 do not mate with older kits, so export and print the whole kit after changing settings. PETG is fine for indoor fit tests. Use ASA outdoors, printed in an enclosure.

## Develop

```bash
npm ci
npm test              # every test file, side by side
npm run test:ui       # builds, then drives the offline app in jsdom
npm run test:scad     # snapshot renders vs. JS geometry (needs OpenSCAD)
npm run test:pdf      # manual PDF fixtures (needs Python)
npm run test:hosting  # real Caddy check of the installer config (downloads Caddy once)
npm run golden        # compares every part with the shapes saved by `npm run golden -- save`
npm run fuzz          # builds random valid designs
npm run build         # dist/app.bundle.js, the offline file, BUILD.json
```

The sources live in `src/`; `dist/` holds only build output.

| Folder | What is in it |
|---|---|
| `src/core/` | Settings with their limits and rules, codes, joints, the solid kernel, meshes. No DOM, no part shapes |
| `src/dish/` | Petals, hub, seams, rim, ribs |
| `src/feed/` | Optics, polarizers, legs, crown and mast |
| `src/mount/` | Base, yoke, geared drive, tripod, load figures |
| `src/export/` | Plates, 3MF and ZIP, manual, lists, print times |
| `src/build.js` | Puts a whole kit together from one set of settings |
| `src/app/` | The page, the 3D view and the worker that runs everything above off the page |

The mount's blanks are OpenSCAD sources in `cad/`. After editing them, run `python3 scripts/pack-mount.py` (needs OpenSCAD and `trimesh`). `npm run docs` regenerates the default guides in `docs/`, and `node scripts/render-app.mjs` the pictures on this page (needs Playwright).

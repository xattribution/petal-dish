// The 3D view and the controls around it.
import { Viewer } from './viewer.js';
import { $ } from './dom.js';
import { plateRowsFor, plateNote } from './design-facts.js';
//   viewed()         another view is shown
//   picked(id)       a part was clicked ('' for the background)
//   dropped(drop)    a part was dragged onto a plate; resolves to why it cannot stay there, or ''
export function createStage({ narrow, flash, blocked, viewed, picked, dropped }) {
  let viewer = null,
    glError = '',
    model = null,
    frame = null,
    byPerson = false, // the view on screen was picked by the person, so leaving a tab does not change it
    before = null;
  const views = document.querySelector('.views'),
    placeViews = () => (narrow.matches ? $('home').parentElement.prepend(views) : $('redo').after(views));
  placeViews();
  narrow.addEventListener('change', placeViews);
  try {
    viewer = new Viewer($('canvas'));
  } catch (e) {
    glError = e.message;
  }
  const press = (button, on) => button.setAttribute('aria-pressed', String(on));
  const mode = () => document.querySelector('[data-view][aria-pressed=true]').dataset.view;
  function view(name, person = false) {
    byPerson = person;
    for (const b of document.querySelectorAll('[data-view]')) press(b, b.dataset.view === name);
    $('explosion-control').hidden = name !== 'exploded';
    // on a small window the bar scrolls sideways
    if (name === 'exploded') $('explosion-control').scrollIntoView?.({ inline: 'nearest', block: 'nearest' });
    document.querySelector('.looks').hidden = name === 'layout';
    for (const id of ['show-size', 'show-signal']) $(id).hidden = name !== 'assembled';
    aimBar();
    viewed();
    if (!viewer || viewer.mode === name) return;
    viewer.mode = name;
    viewer.reset();
    viewer.rebuild();
    frame = null;
  }
  const aimBar = () => ($('aim').hidden = !model?.mount || mode() !== 'assembled');
  for (const b of document.querySelectorAll('[data-view]')) b.onclick = () => view(b.dataset.view, true);
  for (const b of document.querySelectorAll('[data-look]')) b.onclick = () => viewer?.look(b.dataset.look);
  const toggle = (id, set) =>
    ($(id).onclick = () => {
      const on = $(id).getAttribute('aria-pressed') !== 'true';
      press($(id), on);
      if (viewer) set(on);
    });
  toggle('show-size', (on) => {
    viewer.dimensions = on;
    viewer.rebuildOverlays();
  });
  toggle('show-signal', (on) => {
    viewer.focus = on;
    viewer.rebuildOverlays();
  });
  toggle('show-edges', (on) => {
    viewer.wire = on;
    viewer.rebuild();
  });
  toggle('pan', (on) => (viewer.navigation = on ? 'pan' : 'orbit'));
  $('home').onclick = () => viewer?.reset();
  $('explosion').oninput = () => {
    if (!viewer) return;
    viewer.explode = Number($('explosion').value);
    viewer.requestDraw();
  };
  if (viewer) {
    viewer.labelLayer = $('plate-labels');
    viewer.noteLayer = $('scene-notes');
    let notes = [];
    viewer.plateNote = (i) => notes[i];
    viewer.onNewModel = () => (notes = plateRowsFor(model).map(plateNote));
    viewer.onPickPart = (id) => picked(id);
    viewer.canDrag = () => !blocked();
    viewer.onDragRefused = () => flash(blocked());
    viewer.onDropPart = async (drop) => {
      const text = blocked() || (await dropped(drop));
      if (text) {
        viewer.settle();
        flash(text);
      }
    };
  }
  // The camera refits when the mount or feed comes or goes, or the scene grows or shrinks by more than 15%.
  function refit() {
    viewer.frameScene();
    const f = { mode: viewer.mode, mount: Boolean(model.mount), feed: Boolean(model.feed), extent: viewer.extent };
    if (
      frame?.mode === f.mode &&
      (frame.mount !== f.mount || frame.feed !== f.feed || Math.abs(f.extent / frame.extent - 1) > 0.15)
    )
      viewer.fit();
    frame = f;
  }
  return {
    glError,
    view,
    show(m) {
      model = m;
      aimBar();
      if (!viewer) return;
      viewer.jointSelection = null;
      viewer.onNewModel();
      viewer.setModel(m);
      refit();
    },
    aim: (elevation, azimuth) => viewer?.aim(elevation, azimuth),
    select(id) {
      if (!viewer) return;
      const tool = [viewer.selected, id].some((x) => model?.tools.some((t) => t.part.id === x));
      viewer.selected = id;
      viewer.jointSelection = null;
      // a tool is only there while it is selected
      if (tool) viewer.rebuild();
      viewer.draw();
    },
    showJoint(j) {
      if (!viewer) return;
      view('assembled');
      viewer.jointSelection = j.parts || [{ part: j.part || 'hub', angle: j.angle || 0 }];
      viewer.draw();
    },
    // The Printing tab is about the plates, so it shows them, and gives the view back afterward.
    forTab(id, previous) {
      if (id === previous) return;
      if (id === 'printing') {
        before = mode();
        view('layout');
      } else if (previous === 'printing' && before && !byPerson) view(before);
    },
    enable() {},
  };
}

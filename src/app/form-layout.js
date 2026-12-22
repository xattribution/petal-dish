// What the design form shows, in the order the work is done. Ranges, units, labels and the rule for whether a setting
// applies come from PARAMS (core/params.js); this file only arranges them and says things in words.
//   tab:    {id, title, groups}
//   group:  {title, closed (folded away), fields, show(p)}
//   field:  a setting's name, or an object:
//     key        the setting
//     as         'switch', 'segments', 'cards' or 'select'; numbers get a number box, with a slider when `slider` (its step)
//     options    [value, text] pairs; for cards {value or set, name, icon}. `set` holds several settings at once
//     name, tip  the label if not the table's, and what the (i) says
//     stock      the size of bought rod or tube: entered in mm or inches
//     show(p)    hides the setting although it applies
//   slot:   an empty place the page fills: results, buttons
import { seamIcon, feedIcon, baseIcon, driveIcon } from './icons.js';
const M = (...sizes) => sizes.map((s) => [s, 'M' + s]);
const HEADS = [
  [0, 'Recessed'],
  [1, 'Flat'],
];
// The ways to join a seam, by the value of seamJoint.
export const SEAM_JOINTS = ['Bolts', 'Snap clips', 'Bolts + clips', 'Seam levers', 'Wedge keys'];
const twoReflectors = (p) => p.feedMode === 2 || p.feedMode === 3;
export const TABS = [
  {
    id: 'dish',
    title: 'Dish',
    groups: [
      { title: 'Start from', fields: [{ slot: 'start-from' }] },
      {
        title: 'Your printer',
        tip: 'The print volume decides how the dish is split. Your last printer is remembered on this device. The H2D and H2C use their one-nozzle volume, because every part prints in one material.',
        fields: [{ slot: 'printer' }, { triple: ['bedX', 'bedY', 'bedZ'], names: ['Width', 'Depth', 'Height'] }],
      },
      {
        title: 'Size',
        fields: [
          { key: 'diameter', slider: 10, name: 'Diameter' },
          {
            key: 'fd',
            slider: 0.01,
            name: 'Focal ratio',
            tip: 'Focal length divided by diameter. A smaller number is a deeper dish. 0.35 to 0.45 suits most feeds.',
          },
          { slot: 'size-facts' },
          { slot: 'largest-dish' },
        ],
      },
      {
        title: 'Signal',
        fields: [
          {
            key: 'frequencyGHz',
            step: 0.1,
            placeholder: 'optional',
            tip: 'Gives the beam width, gain and how true the surface must be, and sizes a second reflector. It never moves the focus of the dish.',
          },
          { slot: 'signal-facts' },
        ],
      },
      {
        title: 'Stiffness and edges',
        closed: true,
        fields: [
          {
            key: 'thickness',
            slider: 0.1,
            tip: 'Measured square to the surface. The flanges stiffen every seam. Thicker helps the long petals of a large dish more than it helps against warping.',
          },
          {
            key: 'rimBand',
            as: 'select',
            options: [
              [0, 'None'],
              [1, 'Wall'],
              [2, 'Hook'],
              [3, 'Frame'],
            ],
            tip: 'A wall behind the rim. It holds the tall edge still while it prints, and the bands join into one frame around the dish. The hook and the frame turn its foot toward the hub.',
          },
          { key: 'rimDepth', step: 1 },
          {
            key: 'rimLip',
            step: 0.5,
            tip: 'How far the wall stands above the face at the rim. It covers the outer 3 mm, where the feed puts little energy.',
          },
          {
            key: 'ribs',
            as: 'select',
            options: [
              [0, 'None'],
              [1, 'Diamond grid'],
              [2, 'Center ring'],
              [3, 'Grid and ring'],
            ],
            tip: 'Low ribs with 45° sides, so they print without supports. They stop short of the seam hardware and the rod sockets.',
          },
          { key: 'ribHeight', step: 0.5 },
          { key: 'ribPitch', step: 5 },
          { key: 'ringHeight', step: 0.5 },
          {
            key: 'hubFlat',
            as: 'segments',
            options: [
              [1, 'Flat'],
              [0, 'Curved'],
            ],
            tip: 'Flat prints cleanly but stands above the curve near the center, by about 3 mm on a 400 mm dish. Curved follows the dish.',
          },
          {
            key: 'rearStyle',
            as: 'segments',
            name: 'Back of the shell',
            options: [
              [0, 'Smooth'],
              [1, 'Faceted'],
            ],
            tip: 'Facets add a little material under the shell. The reflecting face is the same.',
          },
          { key: 'facetSize', step: 1 },
        ],
      },
      {
        title: 'How it is split',
        closed: true,
        fields: [
          {
            key: 'sectors',
            as: 'select',
            options: [[0, 'Automatic'], ...[6, 8, 10, 12, 14, 16].map((n) => [n, String(n)])],
          },
          {
            key: 'rows',
            as: 'select',
            options: [[0, 'Automatic'], ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => [n, String(n)])],
          },
          {
            key: 'segmentGoal',
            as: 'segments',
            name: 'Automatic aims for',
            options: [
              [1, 'Balance'],
              [0, 'Largest petals'],
            ],
            tip: 'Balance packs the real petals of every split that fits and weighs plates against pieces: twice the pieces have to halve the plates. Largest petals gives the fewest pieces and seams.',
          },
          { key: 'staggerRings', as: 'switch', name: 'Offset the rings by half a petal', show: (p) => p.rows !== 1 },
          { key: 'margin', step: 1 },
          { key: 'gap', step: 0.1 },
          {
            key: 'resolution',
            as: 'select',
            name: 'Surface detail',
            options: [
              [2, 'Fine, 2 mm'],
              [5, 'Balanced, 5 mm'],
              [10, 'Draft, 10 mm'],
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'joints',
    title: 'Joints',
    groups: [
      {
        title: 'Petal to petal',
        fields: [
          {
            key: 'seamJoint',
            as: 'cards',
            options: SEAM_JOINTS.map((name, value) => ({
              value,
              name,
              icon: seamIcon(value),
              title: [
                'M3 or M4 bolts and nuts clamp both flanges.',
                'Printed clips snap over both flanges. No hardware.',
                'Every station takes a bolt or a clip.',
                'Cam levers through the seam holes. No tools; their springs print in TPU.',
                'A printed key through both flanges, drawn tight by a printed wedge. No tools.',
              ][value],
            })),
          },
          { slot: 'seam-overrides' },
          { key: 'seamBolt', as: 'segments', options: M(3, 4) },
          { slot: 'seam-facts' },
          { print: 'clip', name: 'Print the clips' },
          { print: 'lever', name: 'Print the levers and springs' },
          { print: 'wedge', name: 'Print the keys and wedges' },
        ],
      },
      {
        title: 'Petal to hub',
        fields: [
          {
            key: 'rootThrough',
            as: 'segments',
            name: 'Fastening',
            options: [
              [0, 'Inserts'],
              [1, 'Through bolts'],
            ],
            tip: 'Heat-set inserts keep the reflecting face closed. Through bolts sit in seats on the front.',
          },
          { key: 'rootBolt', as: 'segments', name: 'Screw size', options: M(3, 4, 5) },
          {
            key: 'rootSeat',
            as: 'segments',
            name: 'Bolt heads',
            options: HEADS,
            tip: 'Recessed heads and washers sit below the reflecting face. Flat ones stand on it.',
          },
        ],
      },
      {
        title: 'Hub to mount',
        fields: [
          {
            key: 'mountThrough',
            as: 'segments',
            name: 'Fastening',
            options: [
              [0, 'Inserts'],
              [1, 'Through bolts'],
            ],
            tip: 'Four screws on a 60 mm circle around the 30 mm opening. Through bolts take washers and nuts in the hub front.',
          },
          { key: 'mountBolt', as: 'segments', name: 'Screw size', options: M(3, 4, 5) },
          { key: 'mountSeat', as: 'segments', name: 'Nuts', options: HEADS },
        ],
      },
      {
        title: 'Fits',
        closed: true,
        fields: [
          {
            key: 'insertDiameter',
            step: 0.1,
            tip: 'For short M4 inserts. The M3 and M5 holes move by the same amount from 4.2 and 6.4 mm. Match your supplier’s size.',
          },
          {
            key: 'hubFloat',
            step: 0.05,
            tip: 'Extra room at the hub’s edges and root holes. The petals line up on their seams first, then the root screws clamp them. 0.2 to 0.3 mm takes up typical print error.',
          },
          {
            key: 'clipMaterial',
            as: 'select',
            options: [
              [0, 'PETG, for fit trials'],
              [1, 'ASA, outdoors'],
              [2, 'Other'],
            ],
          },
          {
            key: 'clipAllowableStrain',
            step: 0.1,
            name: 'Clip strain budget',
            tip: 'Your limit, not a material rating. Test repeated bending at working temperature. Elongation at break is not an allowable strain.',
          },
          { key: 'clipDetent', step: 0.1 },
          { key: 'clipFit', step: 0.05 },
        ],
      },
      { title: 'One joint at a time', fields: [{ slot: 'joint-overview' }] },
    ],
  },
  {
    id: 'feed',
    title: 'Feed',
    groups: [
      {
        title: 'Layout',
        fields: [
          {
            key: 'feedMode',
            as: 'cards',
            options: [
              { value: 0, name: 'None', icon: feedIcon(0) },
              {
                value: 1,
                name: 'At the focus',
                icon: feedIcon(1),
                title: 'Rods carry the feed at the focus, looking down into the dish.',
              },
              {
                value: 4,
                name: 'Turning disc',
                icon: feedIcon(4),
                title: 'A flat striped reflector you turn by hand for left-hand, linear or right-hand signals.',
              },
              {
                value: 3,
                name: 'Collector bowl',
                icon: feedIcon(3),
                title: 'A small bowl folds the focus down to a receiver on a mast.',
              },
              {
                value: 2,
                name: 'Behind the hub',
                icon: feedIcon(2),
                title: 'Cassegrain: a second reflector sends the signal through the hub opening. Experimental.',
              },
            ],
          },
          { print: 'feed', name: 'Print the feed parts' },
        ],
      },
      {
        title: 'What does the satellite send?',
        tip: 'The hand is named as the satellite sends it. Not sure? Try both marks: the right one is far stronger.',
        show: (p) => p.feedMode > 0,
        fields: [
          {
            key: 'polarization',
            as: 'segments',
            bare: true,
            name: 'Polarization',
            options: [
              [0, 'Linear'],
              [1, 'Left-hand'],
              [2, 'Right-hand'],
            ],
          },
          {
            key: 'feedSkew',
            slider: 1,
            name: 'Tilt',
            tip: 'The angle of the signal where you stand: 0 is level, 90 is vertical. Positive turns clockwise as you look at the satellite.',
            show: (p) => p.polarization === 0,
          },
          {
            key: 'polarizer',
            as: 'switch',
            name: 'Print a polarizer for the feed’s throat',
            tip: 'A plastic insert for a feed with a straight round throat. Turned 45° one way it takes left-hand circular, the other way right-hand, and straight it lets linear through.',
            show: (p) => p.feedMode === 1 || p.feedMode === 3,
          },
          { slot: 'polarization-facts' },
        ],
      },
      {
        title: 'Your feed',
        show: (p) => p.feedMode > 0,
        fields: [
          { key: 'feedOuter', step: 0.5, name: 'Outside diameter' },
          { key: 'feedPayload', step: 10, name: 'Weight', tip: 'The feed or receiver with its connector and cable.' },
          {
            key: 'feedCollar',
            as: 'switch',
            name: 'Clamp collar with a degree scale',
            tip: 'A split collar that holds the feed and lets you turn it by 90° either way and lock it.',
          },
          {
            key: 'throatDiameter',
            step: 0.1,
            name: 'Throat diameter',
            tip: 'The bore of the round waveguide the polarizer slides into.',
            show: (p) => p.polarizer === 1,
          },
          {
            key: 'collectorAngle',
            step: 0.5,
            name: 'Beam half-angle',
            tip: 'Half the width of the feed’s beam at its −10 dB edge. The bowl is made so its rim falls there.',
          },
          { key: 'collectorDiameter', step: 0.5, name: 'Cup diameter' },
          {
            key: 'phaseOffset',
            step: 0.5,
            name: 'Feed length',
            tip: 'At the focus: from the underside of the carrier down to the open mouth of the feed. On the mast: from the rim of the cup up to the mouth. It sets the rod length. 5 mm off costs about 0.15 dB at 12 GHz, 12 mm about 0.9 dB.',
            reversed: (p) => p.feedMode === 1, // the model counts it upward from the carrier
            units: [
              'phaseUnits',
              [
                [0, 'mm'],
                [1, 'λ'],
              ],
            ],
          },
        ],
      },
      {
        title: 'What to expect',
        show: (p) => p.feedMode > 0,
        fields: [{ slot: 'feed-facts' }],
      },
      {
        title: 'Second reflector',
        closed: true,
        show: twoReflectors,
        fields: [
          {
            key: 'autoSecondary',
            as: 'segments',
            name: 'Size',
            options: [
              [1, 'Automatic'],
              [0, 'Enter'],
            ],
          },
          { key: 'secondaryWaves', step: 0.5, name: 'Diameter' },
          { key: 'bowlDiameter', step: 1 },
          { key: 'secondaryPosition', step: 0.01, name: 'Vertex as a share of the focus' },
          { key: 'backFocus', step: 1, name: 'Feed focus behind the dish' },
        ],
      },
      {
        title: 'Rods and fits',
        closed: true,
        show: (p) => p.feedMode > 0,
        fields: [
          {
            key: 'feedLegs',
            as: 'segments',
            name: 'Rods',
            options: [
              [0, 'Automatic'],
              [3, '3'],
              [4, '4'],
            ],
            tip: 'Every rod lands on a petal of its own, so 10 and 14 petals cannot carry evenly spaced rods.',
          },
          {
            key: 'rodDiameter',
            stock: true,
            automatic: 'Choose the rod for me',
            tip: 'Aluminum rod. The automatic choice is the thinnest common size that keeps the feed still enough at your frequency.',
          },
          { key: 'rodClearance', step: 0.05, tip: 'Added to the rod’s diameter in the petal and carrier bores.' },
          { key: 'mastDiameter', stock: true, tip: 'The tube from the hub to the feed. The cable runs inside it.' },
          {
            key: 'plasticEr',
            step: 0.05,
            name: 'Plastic permittivity',
            tip: 'About 2.6 for ASA, 2.75 for PETG and PLA. It sets how long the cartridge is, or how thick the disc is.',
            show: (p) => p.polarizer === 1 || p.feedMode === 4,
          },
        ],
      },
    ],
  },
  {
    id: 'mount',
    title: 'Mount',
    groups: [
      {
        title: 'Stands on',
        fields: [
          {
            as: 'cards',
            name: 'Stands on',
            id: 'mount-cards',
            keys: ['mountMode', 'mountBase'],
            options: [
              { set: { mountMode: 0 }, name: 'No mount', icon: baseIcon('none') },
              { set: { mountMode: 1, mountBase: 1 }, name: 'Printed base', icon: baseIcon(1) },
              { set: { mountMode: 1, mountBase: 2 }, name: 'Three legs', icon: baseIcon(2) },
              { set: { mountMode: 1, mountBase: 0 }, name: 'Your stand', icon: baseIcon(0) },
            ],
          },
          {
            key: 'legDiameter',
            stock: true,
            tip: 'Dowel, tube or conduit. Each socket grips about 2.5 diameters and takes one cross bolt.',
          },
          { key: 'legSplay', slider: 1, tip: 'How far each leg leans out. Wider is steadier.' },
          { slot: 'stand-facts' },
          { print: 'mount', name: 'Print the mount parts' },
        ],
      },
      {
        title: 'Elevation',
        show: (p) => p.mountMode > 0,
        fields: [
          {
            key: 'mountDrive',
            as: 'cards',
            options: [
              {
                value: 1,
                name: 'Turn a knob',
                icon: driveIcon(true),
                title: 'A worm and gear, 0 to 90°. It stays where you leave it.',
              },
              {
                value: 0,
                name: 'Friction clamp',
                icon: driveIcon(false),
                title: 'Set by hand and held by a wing nut.',
              },
            ],
          },
          { slot: 'elevation-facts' },
          {
            key: 'mountSides',
            as: 'segments',
            name: 'Arm',
            options: [
              [1, 'Left'],
              [0, 'Right'],
              [2, 'Both'],
            ],
            tip: 'Seen from behind the dish. Both sides adds a second arm, so nothing twists sideways.',
          },
          {
            key: 'mountArcLock',
            as: 'switch',
            name: 'Second lock in an arc slot',
          },
        ],
      },
      {
        title: 'Azimuth',
        show: (p) => p.mountMode > 0 && p.mountBase > 0,
        fields: [
          {
            key: 'azimuthKnob',
            as: 'switch',
            name: 'Hand knob on top',
            tip: 'The center bolt points up and takes a printed knob, so no tool is needed. Without it a socket screw goes in from above.',
          },
        ],
      },
      {
        title: 'Fasteners',
        closed: true,
        show: (p) => p.mountMode > 0,
        fields: [
          { key: 'clampBolt', as: 'segments', name: 'Pivot and azimuth bolts', options: M(6, 8, 10) },
          { key: 'jointBolt', as: 'segments', name: 'Plate screws', options: M(3, 4, 5) },
          {
            key: 'standBolt',
            as: 'segments',
            name: 'Stand screws',
            options: M(4, 5, 6),
            show: (p) => p.mountBase !== 2,
          },
          {
            key: 'legBolt',
            as: 'select',
            name: 'Leg bolts',
            options: [[0, 'Automatic'], ...M(3, 4, 5, 6)],
          },
          {
            key: 'headSeat',
            as: 'segments',
            name: 'Pivot bolt heads',
            options: [
              [0, 'Held'],
              [1, 'Loose'],
            ],
            tip: 'Held heads sit in a hex pocket, so one hand tightens the nut.',
          },
          {
            key: 'nutSeat',
            as: 'segments',
            name: 'Azimuth nut',
            options: [
              [0, 'Held'],
              [1, 'Loose'],
            ],
            show: (p) => p.mountBase > 0,
          },
          {
            key: 'standSeat',
            as: 'segments',
            name: 'Stand screw heads',
            options: HEADS,
            show: (p) => p.mountBase === 0,
          },
        ],
      },
    ],
  },
  {
    id: 'printing',
    title: 'Printing',
    groups: [
      {
        title: 'Filament',
        fields: [
          {
            key: 'filament',
            as: 'segments',
            bare: true,
            options: [
              [0, 'ASA'],
              [1, 'PETG'],
              [2, 'PCTG'],
              [3, 'PLA'],
            ],
            tip: 'For the dish, the feed support and the mount. ASA stands sun and heat best. PLA goes soft in a hot car. Clips, levers and wedge keys may need another plastic. A plate never mixes plastics.',
          },
          { slot: 'print-facts' },
        ],
      },
      {
        title: 'Plates',
        fields: [
          { key: 'packPlates', as: 'switch', name: 'Pack parts onto shared plates' },
          {
            key: 'plateGap',
            step: 1,
            tip: 'Kept at every height. A brim of half this width stays clear of its neighbor. Tall ASA petals hold better with an 8 to 10 mm brim, so 16 to 20 mm suits them.',
            show: (p) => p.packPlates > 0,
          },
          { slot: 'plate-list' },
          { slot: 'copy-editor' },
        ],
      },
      {
        title: 'Rim support',
        fields: [
          {
            key: 'rimSupport',
            as: 'switch',
            name: 'Breakaway wall at the rim',
            tip: 'Holds the tall rim edge still while it prints. Small tines join it to the rim; twist it off afterward. It is not part of the dish.',
          },
        ],
      },
      {
        title: 'Support shape',
        closed: true,
        show: (p) => p.rimSupport > 0,
        fields: [
          {
            key: 'supportStyle',
            as: 'segments',
            name: 'Style',
            options: [
              [0, 'Wall'],
              [1, 'Lip rib'],
            ],
            tip: 'The wall holds the rim better. The lip rib runs only along the front edge and uses far less material, but steadies it less.',
          },
          { key: 'supportWall', step: 0.1, name: 'Thickness' },
          { key: 'supportGap', step: 0.05, name: 'Gap to the rim' },
          { key: 'supportLean', step: 1, name: 'Lean' },
          { key: 'supportRibs', step: 1, name: 'Ribs' },
          {
            key: 'tineWidth',
            step: 0.1,
            tip: 'At least one line wide: 0.8 to 1.2 mm with a 0.6 mm nozzle. Wider holds harder and leaves bigger nubs.',
          },
          { key: 'tineHeight', step: 0.1 },
          { key: 'tinePitch', step: 0.5 },
        ],
      },
      {
        title: 'Correct for your printer',
        closed: true,
        fields: [
          {
            key: 'zScale',
            step: 0.05,
            tip: 'If your printer shrinks height more than width, the ring of petals opens a gap at the rim. Print the sector gauge from the kit, measure it, and enter the value its sheet gives.',
          },
        ],
      },
    ],
  },
];
// Settings the page shows elsewhere: the aim is set on the 3D view.
export const STAGE_FIELDS = ['elevation', 'azimuth'];

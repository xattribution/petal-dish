"""Render the simple mount's documentation images with OpenSCAD (uses xvfb-run when present, for headless use).
Usage: python3 scripts/render-mount.py [outdir]     (default docs/)
Writes simple-mount.png (assembly with the dish), simple-mount-clamps.png (elevation clamp and arc lock),
simple-mount-both.png (the elevation clamp on both sides),
simple-mount-print.png (all parts in print orientation), simple-mount-joints.png (the bolted joints, exploded) and
simple-mount-tripod.png (the tripod base from the app's generator with its default 20 mm legs, from below).
mount-drive.png and mount-drive-parts.png (the geared mount, all from the app's generator) are drawn first; pass
--drive after the directory to draw only those two.
mount-holding.png (the dish's weight against the clamp's hold, with matplotlib) takes its numbers from the app as well;
pass --holding to draw only that one.
"""
import sys, json, pathlib, shutil, subprocess, tempfile

ROOT = pathlib.Path(__file__).resolve().parents[1]
SCAD = ROOT / 'cad/simple-mount.scad'
ARGS = [a for a in sys.argv[1:] if not a.startswith('--')]
OUT = pathlib.Path(ARGS[0]) if ARGS else ROOT / 'docs'

def render(name, camera, defs=(), size=(1400, 1100), src=SCAD):
    """camera: eye x,y,z, center x,y,z"""
    args = (['xvfb-run', '-a'] if shutil.which('xvfb-run') else []) + ['openscad', '-o', str(OUT / name), f'--imgsize={size[0]},{size[1]}',
            '--colorscheme=Tomorrow', '--projection=p', f'--camera={camera}']
    for d in defs: args += ['-D', d]
    subprocess.run(args + [str(src)], check=True, capture_output=True)
    print('rendered', OUT / name, flush=True)

PRINT_LAYOUT = f'''include <{SCAD}>
translate([-300, 0, 0]) color("slategray") multmatrix(M_base) base();
translate([-150, 0, 0]) color("steelblue") multmatrix(M_yoke) yoke();
translate([-10, -20, 0]) color("cornflowerblue") multmatrix(M_upright) upright();
translate([135, 0, 0]) color("orange") multmatrix(M_cradle) cradle();
translate([230, 10, 0]) color("gold") multmatrix(M_cheek) cheek();
'''

EXPLODED = f'''include <{SCAD}>
color("slategray") translate([0,0,-45]) base();
color("steelblue") yoke();
for (s=up_screws) translate([s[0], s[1], yoke_z - 35]) capscrew(up_screw_len);
color("cornflowerblue") translate([0,0,40]) upright();
translate([-45, 0, Z_el + 40]) rotate([el,0,0]) {{
  color("orange") translate([0, 45, 0]) cradle();
  for (z=ch_screws) translate([ch_x, L + 80, z]) rotate([90,0,0]) capscrew(ch_screw_len);
  color("gold") cheek();
}}
'''

COLORS = {'base': 'slategray', 'yoke': 'steelblue', 'upright': 'cornflowerblue', 'cradle': 'lightsteelblue', 'cheek': 'orangered',
          'housing': 'dimgray', 'worm': 'orangered', 'azimuth-knob': 'orangered', 'dish': 'whitesmoke'}

def drive_images():
    # Every instance of a 500 mm dish on the geared mount, in place, as one STL per kind of part.
    # Raw triangles: the export's welding is for printable parts, not for parts that touch in an assembly.
    js = '''import('./src/build.js').then(async ({build})=>{const fs=await import('node:fs'),{scenePoint}=await import('./src/core/scene.js'),g={};
const m=build({diameter:500,bedX:300,bedY:300,bedZ:330,mountMode:1,elevation:40,feedMode:0});
for(const i of m.instances){const k=i.part.kind==='mount'?i.part.id.slice(6):'dish',v=i.part.mesh.v.map(q=>scenePoint(m,i,q));(g[k]??=[]).push(...i.part.mesh.f.map(t=>t.map(x=>v[x])))}
for(const k in g){const b=Buffer.alloc(84+50*g[k].length);b.writeUInt32LE(g[k].length,80);g[k].forEach((t,n)=>t.flat().forEach((x,j)=>b.writeFloatLE(x,96+50*n+4*j)));fs.writeFileSync(process.argv[1]+'/'+k+'.stl',b)}})'''
    with tempfile.TemporaryDirectory() as d:
        subprocess.run(['node', '-e', js, d], cwd=ROOT, check=True)
        show = lambda names, move={}: ''.join(f'translate({move.get(n, [0, 0, 0])}) color("{COLORS[n]}") import("{d}/{n}.stl");\n' for n in names)
        t = pathlib.Path(d) / 'drive.scad'
        t.write_text(show(COLORS))
        render('mount-drive.png', '-540,-740,410,10,85,125', src=t)
        t.write_text(show([n for n in COLORS if n not in ('dish', 'base')], {'housing': [0, -60, 0], 'worm': [0, -60, 75], 'azimuth-knob': [0, 0, 22]}))
        render('mount-drive-parts.png', '-265,-480,330,14,-42,118', src=t)

def holding_chart():
    # Weight about the elevation axis for a 100 g prime feed on a 300 mm bed, and the friction estimate the app uses.
    js = '''Promise.all([import('./src/build.js'),import('./src/mount/loads.js')]).then(([{build},{HOLD}])=>{
const at=(diameter)=>build({diameter,bedX:300,bedY:300,bedZ:330,feedMode:1,feedPayload:100,rodDiameter:6.35,mountMode:1,mountDrive:0,packPlates:0}).mount.loads.gravity;
console.log(JSON.stringify({hold:HOLD.friction*HOLD.preload[8]*HOLD.radius/1000,friction:HOLD.friction,weight:[400,500,600,700,800,900,1000,1100,1200].map(d=>[d,at(d)])}))})'''
    data = json.loads(subprocess.run(['node', '-e', js], cwd=ROOT, check=True, capture_output=True, text=True).stdout)
    clamp = data['hold']
    arc = data['friction'] * 2 / (0.2 * 0.006) * 0.028  # M6 at 2 N·m with a nut factor of 0.2, 28 mm from the axis
    lines = [('One clamp', clamp, '#eb6834'), ('Both sides', 2 * clamp, '#1baf7a'),
             ('One clamp + arc lock', clamp + arc, '#4a3aa7'), ('Both sides + arc lock', 2 * clamp + arc, '#e87ba4')]
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    plt.rcParams.update({'font.family': ['Inter', 'DejaVu Sans'], 'font.size': 10})
    paper, ink, soft = '#fcfcfb', '#0b0b0b', '#52514e'
    fig = plt.figure(figsize=(8.6, 4.6), dpi=160, facecolor=paper)
    ax = fig.add_axes((0.0625, 0.165, 0.7, 0.735), facecolor=paper)
    x = range(len(data['weight']))
    ax.bar(x, [w for _, w in data['weight']], width=0.56, color='#2a78d6', zorder=2)
    for i, (_, w) in zip(x, data['weight']):
        ax.annotate(f'{w:.1f}', (i, w), (0, 4), textcoords='offset points', ha='center', color=ink, zorder=5,
                    bbox={'facecolor': paper, 'edgecolor': 'none', 'pad': 0.4})
    for name, hold, color in lines:
        ax.axhline(hold / 2, color=color, linewidth=2, zorder=3)
        ax.annotate(f'{name}, {hold / 2:.1f}', (1, hold / 2), (5, 0), xycoords=('axes fraction', 'data'),
                    textcoords='offset points', va='center', color=ink)
    ax.set_xticks(list(x), [f'{d} mm' for d, _ in data['weight']])
    ax.set_ylim(0, 14)
    ax.set_yticks(range(0, 15, 2))
    ax.grid(axis='y', color='#e6e5e2', linewidth=0.8)
    ax.set_axisbelow(True)
    ax.tick_params(length=0, colors=soft)
    for side in ax.spines.values(): side.set_visible(False)
    ax.set_ylabel('N·m about the elevation axis', color=soft)
    ax.set_title('Dish weight torque (bars) against usable clamp hold (lines)', loc='left', fontsize=12, color=ink, pad=10)
    fig.text(0.01, 0.02, 'Bars: the printed dish, its 6.35 mm aluminum rods and a 100 g feed, at the elevation where they pull hardest. '
             '300 mm bed. Calculated.\nLines: half the estimated friction hold. Hand-tight M8 wing nut, PETG or ASA on itself; '
             'arc lock M6 snug with a wrench.', fontsize=8, color=soft, va='bottom', linespacing=1.3)
    fig.savefig(OUT / 'mount-holding.png')
    print('rendered', OUT / 'mount-holding.png', [(d, round(w, 2)) for d, w in data['weight']], [round(h / 2, 2) for _, h, _ in lines], flush=True)

if __name__ == '__main__':
    OUT.mkdir(exist_ok=True)
    if '--holding' in sys.argv: sys.exit(holding_chart())
    drive_images()
    if '--drive' in sys.argv: sys.exit()
    holding_chart()
    render('simple-mount.png', '520,-330,330,10,60,60', ['el=20', 'arc_lock=true'])
    render('simple-mount-clamps.png', '330,-220,210,30,10,75', ['el=20', 'show_dish=false', 'arc_lock=true'])
    render('simple-mount-both.png', '300,-330,250,0,20,75', ['el=20', 'show_dish=false', 'sides="both"'])
    with tempfile.TemporaryDirectory() as d:
        # Tripod base: the app adds the leg sockets in JavaScript, so export its model-frame mesh and three leg stubs.
        js = f"""import('./src/dish/geometry.js').then(async g=>{{const fs=await import('node:fs'),{{binarySTL}}=await import('./src/core/mesh.js'),{{apply}}=await import('./src/core/scene.js'),{{solidScope,cylinder}}=await import('./src/core/solid.js');
const m=g.build({{mountMode:1,mountBase:2}}),b=m.parts.find(p=>p.id==='mount-base'),t=m.mount.tripod;
fs.writeFileSync('{d}/base.stl',Buffer.from(binarySTL({{v:b.mesh.v.map(q=>apply(b.mesh.toModel,q)),f:b.mesh.f}})));
solidScope(()=>{{let s=null;for(const l of t.legs){{const c=cylinder(l.boreEnd,l.boreEnd.map((v,k)=>v+l.axis[k]*(t.engagement+90)),t.d/2,48);s=s?s.union(c):c;}}fs.writeFileSync('{d}/legs.stl',Buffer.from(binarySTL(s.mesh())));}});}});"""
        subprocess.run(['node', '-e', js], cwd=ROOT, check=True)
        t = pathlib.Path(d) / 'tripod.scad'
        t.write_text(f'color("slategray") import("{d}/base.stl");\ncolor("silver") import("{d}/legs.stl");\n')
        render('simple-mount-tripod.png', '400,-440,-150,0,0,-55', [], (1300, 1000), t)
        p = pathlib.Path(d) / 'layout.scad'
        p.write_text(PRINT_LAYOUT); render('simple-mount-print.png', '-45,-640,560,-45,10,0', ['part="none"', 'arc_lock=true'], (1600, 800), p)
        p.write_text(EXPLODED); render('simple-mount-joints.png', '-430,-420,300,20,40,60', ['part="none"', 'el=20', 'arc_lock=true'], (1400, 1100), p)

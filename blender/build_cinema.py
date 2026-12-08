import bpy, bmesh, os, math, traceback
from mathutils import Matrix, Vector

OUT = os.path.join(os.path.expanduser("~"), "Documents", "LumenCinema")
os.makedirs(OUT, exist_ok=True)
LOG = os.path.join(OUT, "log.txt")
def log(*a):
    with open(LOG, "a", encoding="utf-8") as f:
        f.write(" ".join(str(x) for x in a) + "\n")
with open(LOG, "w", encoding="utf-8") as f:
    f.write("start blender " + bpy.app.version_string + "\n")

# Seat maps of all 7 halls (rows, columns, aisles) follow the real booking seat charts.
# Metre sizes (seat pitch, row depth, riser height, room size, screens other than hall 4) are estimates.
PITCH, ROWD, RISE = 0.58, 1.15, 0.40
HALLS = {
    1: dict(pitch=7.64, door=(-1, 4), wheel=(5, 8), rows="ABCDKLMN=1-4@0 5-12@36.47 13-16@103.53;E=13-16@103.53;FGHIJ=3-4@15.29 5-12@36.47 13-16@103.53"),
    2: dict(pitch=7.64, door=(1, 4), wheel=(3, 6), rows="ABCDKLM=1-2@0 3-10@21.18 11-13@88.24;E=1-2@0;FGHIJ=1-2@0 3-10@21.18"),
    3: dict(pitch=7.41, door=(-1, 4), wheel=(8, 11), rows="ABCDKLM=1-3@0 4-11@28.82 12-13@96.06;E=12-13@96.06;FGHIJ=4-11@28.82 12-13@96.06"),
    4: dict(pitch=7.64, door=(1, 4), wheel=(17, 22), sw=21.7, sh=9.1, rows="ABCDKLM=1-8@0 9-22@67.06 23-30@180;E=1-8@0;FGHIJ=1-8@0 9-22@67.06 23-28@180"),
    5: dict(pitch=7.64, door=(-1, 1), wheel=(3, 6), rows="ABCDEFGHI=3-10@21.18 11-12@88.24;J=1-2@0 3-10@21.18 11-12@88.24"),
    6: dict(pitch=7.64, door=(1, 1), wheel=(7, 10), rows="ABCDEFGHI=1-2@0 3-10@21.18;J=1-2@0 3-10@21.18 11-12@88.65"),
    7: dict(pitch=7.64, door=(1, 2), wheel=(9, 12), rows="ABCDEFGHIJK=1-2@0 3-12@21.18;LMNO=1-2@0 3-12@21.18 13-14@103.53"),
}

def parse(h):
    rows = {}
    for part in h["rows"].split(";"):
        letters, segs = part.split("=")
        for L in letters:
            rows[L] = segs
    order = sorted(rows)
    seats = []
    for r, L in enumerate(order):
        for seg in rows[L].split(" "):
            rng, left = seg.split("@")
            a, b = rng.split("-")
            for c in range(int(a), int(b) + 1):
                seats.append((r, c, (float(left) / h["pitch"] + (c - int(a))) * PITCH))
    xs = [s[2] for s in seats]
    cx = (min(xs) + max(xs)) / 2
    seats = [(r, c, x - cx) for r, c, x in seats]
    d = {}
    d["ROWS"] = len(order)
    span = max(xs) - min(xs) + 0.5
    d["SW"] = h.get("sw") or span * 1.12
    d["SH"] = h.get("sh") or d["SW"] / 2.39
    d["SBOT"] = 1.3 if h.get("sw") else 1.1
    d["Z0"] = max(4.5, d["SW"] * 0.37)
    d["RW"] = max(span + 3.2, d["SW"] + 1.9)
    d["RD"] = d["Z0"] + (d["ROWS"] - 1) * ROWD + 3.8
    d["RH"] = max(d["SBOT"] + d["SH"] + 1.4, (d["ROWS"] - 1) * RISE + 3.2)
    best = max(rows.values(), key=lambda s: len(s.split(" ")))
    segs = []
    for seg in best.split(" "):
        rng, left = seg.split("@")
        a, b = rng.split("-")
        x0 = float(left) / h["pitch"] * PITCH - cx
        segs.append((x0, x0 + (int(b) - int(a)) * PITCH))
    d["aisles"] = [(segs[i][1] + segs[i + 1][0]) / 2 for i in range(len(segs) - 1)]
    return seats, d

def M(loc, rx=0.0, scale=(1, 1, 1)):
    return Matrix.Translation(Vector(loc)) @ Matrix.Rotation(rx, 4, 'X') @ Matrix.Diagonal(Vector((scale[0], scale[1], scale[2], 1.0)))

def material(name, color, rough=0.8, metal=0.0, emit=0.0):
    m = bpy.data.materials.new(name)
    try:
        m.use_nodes = True
    except Exception:
        pass
    b = None
    if m.node_tree:
        for n in m.node_tree.nodes:
            if n.type == 'BSDF_PRINCIPLED':
                b = n
    col = (color[0], color[1], color[2], 1.0)
    if b:
        b.inputs["Base Color"].default_value = col
        b.inputs["Roughness"].default_value = rough
        b.inputs["Metallic"].default_value = metal
        if emit > 0:
            for key in ("Emission Color", "Emission"):
                if key in b.inputs:
                    b.inputs[key].default_value = col
                    break
            if "Emission Strength" in b.inputs:
                b.inputs["Emission Strength"].default_value = emit
    m.diffuse_color = col
    return m

def cube(bm, size, loc, rx=0.0):
    bmesh.ops.create_cube(bm, size=1.0, matrix=M(loc, rx, size), calc_uvs=True)
def cyl(bm, r, d, loc):
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=16, radius1=r, radius2=r, depth=d, matrix=M(loc), calc_uvs=True)

CUR = {"coll": None, "center": Vector((0, -8, 3))}
def quad_in(bm, pts):
    a, b, c = Vector(pts[0]), Vector(pts[1]), Vector(pts[2])
    n = (b - a).cross(c - b)
    cen = (Vector(pts[0]) + Vector(pts[1]) + Vector(pts[2]) + Vector(pts[3])) / 4
    if n.dot(CUR["center"] - cen) < 0:
        pts = list(reversed(pts))
    vs = [bm.verts.new(p) for p in pts]
    f = bm.faces.new(vs)
    uv = bm.loops.layers.uv.verify()
    for l, u in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
        l[uv].uv = u

def make(name, bm, mat, bevel=0.0, segs=2, smooth=True):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    if smooth:
        for p in me.polygons:
            p.use_smooth = True
    ob = bpy.data.objects.new(name, me)
    CUR["coll"].objects.link(ob)
    me.materials.append(mat)
    if bevel > 0:
        md = ob.modifiers.new("Bevel", 'BEVEL')
        md.width = bevel
        md.segments = segs
        md.limit_method = 'ANGLE'
        try:
            wn = ob.modifiers.new("WN", 'WEIGHTED_NORMAL')
            wn.keep_sharp = False
        except Exception:
            pass
    return ob

def bake_mods(obs):
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    for ob in obs:
        if len(ob.modifiers) == 0:
            continue
        try:
            me2 = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
            ob.modifiers.clear()
            ob.data = me2
        except Exception:
            log("bake_mods fail", ob.name, traceback.format_exc())

def export(path, obs):
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=True)
    log("exported", os.path.basename(path), os.path.getsize(path))

def new_coll(name):
    c = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(c)
    CUR["coll"] = c
    return c
def exclude(name, flag):
    try:
        bpy.context.view_layer.layer_collection.children[name].exclude = flag
    except Exception:
        log("exclude fail", name)

def build_hall(hid, mats, seat_f, seat_h):
    h = HALLS[hid]
    seats, d = parse(h)
    ROWS, SW, SH, SBOT, Z0, RW, RH, RD = d["ROWS"], d["SW"], d["SH"], d["SBOT"], d["Z0"], d["RW"], d["RH"], d["RD"]
    YF, YB = 0.6, -(RD - 0.6)
    CL = RH - (ROWS - 1) * RISE
    name = "Hall%d" % hid
    new_coll(name)
    CUR["center"] = Vector((0.0, -RD / 2, RH * 0.45))
    def floor_at(z):
        r = int(round((z - Z0 - 0.05) / ROWD))
        return max(0, min(ROWS - 1, r)) * RISE
    hall = []
    bm = bmesh.new()
    quad_in(bm, [(-RW / 2, YB, 0), (RW / 2, YB, 0), (RW / 2, YF, 0), (-RW / 2, YF, 0)])
    for r in range(1, ROWS):
        cube(bm, (RW - 0.2, ROWD, r * RISE), (0, -(Z0 + r * ROWD + 0.05), r * RISE / 2))
    y_land = -(Z0 + (ROWS - 1) * ROWD + 0.65)
    cube(bm, (RW - 0.2, y_land - YB, (ROWS - 1) * RISE), (0, (y_land + YB) / 2, (ROWS - 1) * RISE / 2))
    hall.append(make("Floor", bm, mats["carpet"], 0, 1, False))

    bm = bmesh.new()
    quad_in(bm, [(-RW / 2, YF, 0), (-RW / 2, YB, 0), (-RW / 2, YB, RH), (-RW / 2, YF, RH)])
    quad_in(bm, [(RW / 2, YF, 0), (RW / 2, YB, 0), (RW / 2, YB, RH), (RW / 2, YF, RH)])
    quad_in(bm, [(-RW / 2, YB, 0), (RW / 2, YB, 0), (RW / 2, YB, RH), (-RW / 2, YB, RH)])
    quad_in(bm, [(-RW / 2, YF, 0), (RW / 2, YF, 0), (RW / 2, YF, RH), (-RW / 2, YF, RH)])
    quad_in(bm, [(-RW / 2, YB, RH), (RW / 2, YB, RH), (RW / 2, YF, RH), (-RW / 2, YF, RH)])
    hall.append(make("Walls", bm, mats["wall"], 0, 1, False))

    ph = max(1.2, min(3.3, CL - 1.7))
    bma, bmb = bmesh.new(), bmesh.new()
    k = 0
    pz = 3.0
    while pz < RD - 2.5:
        for sd in (-1, 1):
            cube(bma if k % 2 == 0 else bmb, (0.1, 1.9, ph), (sd * (RW / 2 - 0.07), -pz, floor_at(pz) + 0.8 + ph / 2))
        pz += 2.15
        k += 1
    hall.append(make("PanelsA", bma, mats["pa"], 0.02, 2))
    hall.append(make("PanelsB", bmb, mats["pb"], 0.02, 2))

    bm = bmesh.new()
    z = 3.5
    while z < RD - 2.5:
        for sd in (-1, 1):
            cube(bm, (0.06, 0.14, 0.5), (sd * (RW / 2 - 0.16), -z, floor_at(z) + 0.8 + ph + 0.45))
        z += 4.3
    for x in (-RW * 0.3, 0.0, RW * 0.3):
        z = 4.0
        while z < RD - 2.0:
            cyl(bm, 0.18, 0.04, (x, -z, RH - 0.03))
            z += 5.0
    hall.append(make("Lamps", bm, mats["lamp"], 0, 1, False))

    bm = bmesh.new()
    for r in range(0, ROWS):
        for ax in d["aisles"]:
            cube(bm, (0.5, 0.04, 0.025), (ax, -(Z0 + r * ROWD - 0.52), r * RISE + 0.015))
    hall.append(make("StepLights", bm, mats["step"], 0, 1, False))

    bm = bmesh.new()
    zc = SBOT + SH / 2
    w2, h2 = (SW + 0.8) / 2, (SH + 0.8) / 2
    quad_in(bm, [(-w2, 0.06, zc - h2), (w2, 0.06, zc - h2), (w2, 0.06, zc + h2), (-w2, 0.06, zc + h2)])
    cube(bm, (SW + 1.5, 2.0, 0.6), (0, -0.45, 0.3))
    sd, dr = h["door"]
    cube(bm, (0.12, 1.7, 2.3), (sd * (RW / 2 - 0.08), -(Z0 + dr * ROWD), dr * RISE + 1.15))
    hall.append(make("ScreenFrame", bm, mats["black"], 0, 1, False))

    bm = bmesh.new()
    x0, x1 = SW / 2 + 0.42, RW / 2 - 0.05
    n = max(6, int((x1 - x0) / 0.065))
    for sd2 in (-1, 1):
        for i in range(n):
            xa = x0 + (x1 - x0) * i / n
            xb = x0 + (x1 - x0) * (i + 1) / n
            ya = 0.3 + 0.1 * math.sin(i * 1.4)
            yb = 0.3 + 0.1 * math.sin((i + 1) * 1.4)
            quad_in(bm, [(sd2 * xa, ya, 0), (sd2 * xb, yb, 0), (sd2 * xb, yb, RH - 0.2), (sd2 * xa, ya, RH - 0.2)])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0005)
    hall.append(make("Curtains", bm, mats["curtain"], 0, 1, True))

    bm = bmesh.new()
    z = 5.0
    while z < RD - 2.0:
        for sd2 in (-1, 1):
            cube(bm, (0.36, 0.46, 0.6), (sd2 * (RW / 2 - 0.25), -z, floor_at(z) + min(5.7, CL - 0.45)))
        z += 5.0
    hall.append(make("Speakers", bm, mats["spk"], 0.02, 2))

    bake_mods(hall)
    export(os.path.join(OUT, "hall%d.glb" % hid), hall)

    scene = bpy.context.scene
    wa, wb = h["wheel"]
    cnt = 0
    for r, c, x in seats:
        if r == 0 and wa <= c <= wb:
            continue
        for src in (seat_f, seat_h):
            o = bpy.data.objects.new("p", src.data)
            o.location = (x, -(Z0 + r * ROWD), r * RISE)
            CUR["coll"].objects.link(o)
        cnt += 1
    def light(kind, loc, energy, color, rot=(0, 0, 0), size=None):
        ld = bpy.data.lights.new("L", kind)
        ld.energy = energy
        ld.color = color
        if size:
            ld.shape = 'RECTANGLE'
            ld.size = size[0]
            ld.size_y = size[1]
        lo = bpy.data.objects.new("L", ld)
        lo.location = loc
        lo.rotation_euler = rot
        CUR["coll"].objects.link(lo)
    light('AREA', (0, -0.6, zc), 23.0 * SW * SH, (0.6, 0.72, 1.0), (-math.pi / 2, 0, 0), (SW, SH))
    for x in (-RW * 0.3, RW * 0.3):
        for f in (0.25, 0.5, 0.75):
            light('POINT', (x, -RD * f, RH - 1.0), 450 * (RH / 11.8) ** 2, (1.0, 0.82, 0.62))
    cd = bpy.data.cameras.new("Cam%d" % hid)
    cd.lens = 18
    cam = bpy.data.objects.new("Cam%d" % hid, cd)
    CUR["coll"].objects.link(cam)
    loc = (RW / 2 - 1.6, YB + 1.6, RH - 1.0)
    cam.location = loc
    cam.rotation_euler = (Vector((0.0, -Z0 * 0.8, 2.0)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    scene.camera = cam
    scene.render.filepath = os.path.join(OUT, "preview_hall%d.png" % hid)
    bpy.ops.render.render(write_still=True)
    log("hall", hid, "seats", len(seats), "placed", cnt, "SW %.1f SH %.1f RW %.1f RD %.1f RH %.1f" % (SW, SH, RW, RD, RH))
    exclude(name, True)

def main():
    for t in bpy.data.texts:
        try:
            with open(os.path.join(OUT, "build_cinema.py"), "w", encoding="utf-8") as f:
                f.write(t.as_string())
        except Exception:
            pass
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    mats = dict(
        fabric=material("Fabric", (0.42, 0.03, 0.06), 0.92),
        shell=material("Shell", (0.012, 0.012, 0.016), 0.42, 0.1),
        carpet=material("Carpet", (0.04, 0.03, 0.055), 1.0),
        wall=material("Wall", (0.022, 0.02, 0.03), 1.0),
        pa=material("PanelA", (0.085, 0.03, 0.055), 0.95),
        pb=material("PanelB", (0.04, 0.036, 0.055), 0.95),
        lamp=material("Lamp", (1.0, 0.72, 0.42), 0.5, 0.0, 4.0),
        step=material("StepLamp", (1.0, 0.55, 0.15), 0.5, 0.0, 3.0),
        black=material("Black", (0.003, 0.003, 0.004), 0.9),
        curtain=material("Curtain", (0.2, 0.012, 0.03), 1.0),
        spk=material("Speaker", (0.01, 0.01, 0.012), 0.6),
    )
    new_coll("SeatModel")
    bm = bmesh.new()
    cube(bm, (0.50, 0.48, 0.13), (0, 0.03, 0.47), 0.06)
    cube(bm, (0.25, 0.11, 0.66), (0, -0.27, 0.86), 0.19)
    cube(bm, (0.125, 0.13, 0.66), (-0.1925, -0.262, 0.86), 0.19)
    cube(bm, (0.125, 0.13, 0.66), (0.1925, -0.262, 0.86), 0.19)
    cube(bm, (0.40, 0.10, 0.17), (0, -0.345, 1.215), 0.19)
    seat_f = make("SeatFabric", bm, mats["fabric"], 0.035, 3)
    bm = bmesh.new()
    for sx in (-0.287, 0.287):
        cube(bm, (0.075, 0.44, 0.05), (sx, -0.01, 0.64))
        cube(bm, (0.05, 0.34, 0.58), (sx, -0.06, 0.31))
        cyl(bm, 0.042, 0.035, (sx, 0.17, 0.668))
    cube(bm, (0.42, 0.36, 0.34), (0, -0.04, 0.21))
    cube(bm, (0.50, 0.03, 0.66), (0, -0.335, 0.84), 0.19)
    seat_h = make("SeatHard", bm, mats["shell"], 0.008, 2)
    bake_mods([seat_f, seat_h])
    export(os.path.join(OUT, "seat.glb"), [seat_f, seat_h])
    seat_f.hide_render = True
    seat_h.hide_render = True

    scene = bpy.context.scene
    for eng in ('BLENDER_EEVEE_NEXT', 'BLENDER_EEVEE'):
        try:
            scene.render.engine = eng
            break
        except Exception:
            pass
    if scene.world is None:
        scene.world = bpy.data.worlds.new("W")
    try:
        scene.world.color = (0.0, 0.0, 0.0)
    except Exception:
        pass
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 720
    scene.render.image_settings.file_format = 'PNG'
    for hid in sorted(HALLS):
        try:
            build_hall(hid, mats, seat_f, seat_h)
        except Exception:
            log("hall fail", hid, traceback.format_exc())
    exclude("Hall4", False)
    try:
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, "cinema.blend"))
        log("saved blend")
    except Exception:
        log("save fail", traceback.format_exc())

try:
    main()
    log("DONE")
except Exception:
    log("FATAL", traceback.format_exc())

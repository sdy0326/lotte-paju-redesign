# Seat model v2 for the Paju Unjeong cinema redesign project.
# Curved backrest with side bolsters and lumbar bulge, crowned seat cushion with a rounded front,
# separate headrest pillow, hard back shell. Run inside Blender; writes seat.glb + preview_seat_v2.png.
import bpy, bmesh, os, math, shutil, traceback
from mathutils import Matrix, Vector

OUT = os.path.join(os.path.expanduser("~"), "Documents", "LumenCinema")
LOG = os.path.join(OUT, "log_seat_v2.txt")
def log(*a):
    with open(LOG, "a", encoding="utf-8") as f:
        f.write(" ".join(str(x) for x in a) + "\n")
with open(LOG, "w", encoding="utf-8") as f:
    f.write("start blender " + bpy.app.version_string + "\n")

PITCH, ROWD, RISE = 0.58, 1.15, 0.40

def M(loc, rx=0.0):
    return Matrix.Translation(Vector(loc)) @ Matrix.Rotation(rx, 4, 'X')

def gridbox(size, segs, deform=None):
    """Box whose faces are grids (segs per axis), so it can be bent. Seat faces +Y."""
    bm = bmesh.new()
    nx, ny, nz = segs
    vmap = {}
    def v(i, j, k):
        key = (i, j, k)
        if key not in vmap:
            vmap[key] = bm.verts.new(((i / nx - 0.5) * size[0], (j / ny - 0.5) * size[1], (k / nz - 0.5) * size[2]))
        return vmap[key]
    for i in range(nx):
        for j in range(ny):
            bm.faces.new((v(i, j, 0), v(i, j + 1, 0), v(i + 1, j + 1, 0), v(i + 1, j, 0)))
            bm.faces.new((v(i, j, nz), v(i + 1, j, nz), v(i + 1, j + 1, nz), v(i, j + 1, nz)))
    for i in range(nx):
        for k in range(nz):
            bm.faces.new((v(i, 0, k), v(i + 1, 0, k), v(i + 1, 0, k + 1), v(i, 0, k + 1)))
            bm.faces.new((v(i, ny, k), v(i, ny, k + 1), v(i + 1, ny, k + 1), v(i + 1, ny, k)))
    for j in range(ny):
        for k in range(nz):
            bm.faces.new((v(0, j, k), v(0, j, k + 1), v(0, j + 1, k + 1), v(0, j + 1, k)))
            bm.faces.new((v(nx, j, k), v(nx, j + 1, k), v(nx, j + 1, k + 1), v(nx, j, k + 1)))
    if deform:
        for vert in bm.verts:
            deform(vert.co)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return bm

def add(bm_all, bm_part, matrix):
    bm_part.transform(matrix)
    tmp = bpy.data.meshes.new("tmp")
    bm_part.to_mesh(tmp)
    bm_part.free()
    bm_all.from_mesh(tmp)
    bpy.data.meshes.remove(tmp)

def smooth01(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)

# ---- shapes (local coordinates, before the part is placed) ----
def back_shape(co):
    hw, hh = 0.25, 0.34
    front = co.y > 0
    u = co.x / hw
    co.x *= 1.0 - 0.10 * smooth01((co.z - 0.05) / (hh - 0.05))      # narrower toward the top
    co.y += 0.05 * u * u                                             # side bolsters wrap forward
    if front:
        co.y += 0.022 * math.exp(-((co.z + 0.12) / 0.14) ** 2) * (1 - 0.5 * u * u)   # lumbar
        if 0.2 < abs(u) < 0.5:
            co.y -= 0.014                                            # two vertical channels

def cushion_shape(co):
    hw, hd = 0.25, 0.25
    u, w = co.x / hw, co.y / hd
    if co.z > 0:
        co.z += 0.022 * (1 - u * u) * (1 - w * w)                    # crowned top
    if co.y > 0.10:
        co.z -= 0.035 * ((co.y - 0.10) / 0.15) ** 2                  # front edge rolls down

def head_shape(co):
    u, t = co.x / 0.18, co.z / 0.095
    co.y += 0.03 * u * u
    if co.y > 0:
        co.y += 0.012 * (1 - min(1.0, t * t))

def material(name, color, rough, metal=0.0):
    m = bpy.data.materials.new(name)
    try:
        m.use_nodes = True
    except Exception:
        pass
    if m.node_tree:
        for n in m.node_tree.nodes:
            if n.type == 'BSDF_PRINCIPLED':
                n.inputs["Base Color"].default_value = (color[0], color[1], color[2], 1.0)
                n.inputs["Roughness"].default_value = rough
                n.inputs["Metallic"].default_value = metal
    m.diffuse_color = (color[0], color[1], color[2], 1.0)
    return m

def make(coll, name, bm, mat, bevel, segs):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    ob = bpy.data.objects.new(name, me)
    coll.objects.link(ob)
    me.materials.append(mat)
    md = ob.modifiers.new("Bevel", 'BEVEL')
    md.width = bevel
    md.segments = segs
    md.limit_method = 'ANGLE'
    md.angle_limit = math.radians(40)
    try:
        wn = ob.modifiers.new("WN", 'WEIGHTED_NORMAL')
        wn.keep_sharp = False
    except Exception:
        pass
    return ob

def bake(obs):
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    for ob in obs:
        me2 = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
        ob.modifiers.clear()
        ob.data = me2

def tris(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)

def main():
    # Work in the current scene (switching scenes from a console script crashed Blender).
    # Only runs in a new, unsaved file so nothing of the user's gets removed.
    if bpy.data.filepath:
        log("ABORT: run this in a new (unsaved) Blender file, not in", bpy.data.filepath)
        return
    sc = bpy.context.scene
    for o in list(sc.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    coll = sc.collection
    fabric = material("Fabric", (0.42, 0.03, 0.06), 0.92)
    shell = material("Shell", (0.012, 0.012, 0.016), 0.42, 0.1)

    # fabric: seat cushion, backrest, headrest
    bm = bmesh.new()
    add(bm, gridbox((0.50, 0.50, 0.14), (5, 5, 1), cushion_shape), M((0, 0.04, 0.47), 0.06))
    add(bm, gridbox((0.50, 0.11, 0.68), (6, 1, 8), back_shape), M((0, -0.265, 0.86), 0.19))
    add(bm, gridbox((0.36, 0.10, 0.19), (4, 1, 2), head_shape), M((0, -0.298, 1.20), 0.19))
    seat_f = make(coll, "SeatFabric", bm, fabric, 0.04, 3)

    # hard parts: arms with cup holders, side panels, base, back shell
    bm = bmesh.new()
    for sx in (-0.287, 0.287):
        add(bm, gridbox((0.075, 0.44, 0.05), (1, 1, 1)), M((sx, -0.01, 0.64)))
        add(bm, gridbox((0.05, 0.34, 0.58), (1, 1, 1)), M((sx, -0.06, 0.31)))
        bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=16, radius1=0.042, radius2=0.042,
                              depth=0.035, matrix=Matrix.Translation(Vector((sx, 0.17, 0.668))))
    add(bm, gridbox((0.42, 0.36, 0.34), (1, 1, 1)), M((0, -0.04, 0.21)))
    add(bm, gridbox((0.50, 0.03, 0.74), (1, 1, 1)), M((0, -0.343, 0.88), 0.19))
    seat_h = make(coll, "SeatHard", bm, shell, 0.008, 2)

    log("built, baking modifiers")
    bake([seat_f, seat_h])
    log("tris fabric", tris(seat_f), "hard", tris(seat_h), "total", tris(seat_f) + tris(seat_h))

    # export (keep the old model as seat_v1.glb)
    path = os.path.join(OUT, "seat.glb")
    old = os.path.join(OUT, "seat_v1.glb")
    if os.path.exists(path) and not os.path.exists(old):
        shutil.copyfile(path, old)
    log("export start")
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    seat_f.select_set(True)
    seat_h.select_set(True)
    bpy.context.view_layer.objects.active = seat_f
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=True)
    log("exported seat.glb", os.path.getsize(path))

    # preview: three rows on steps
    try:
        carpet = material("Carpet", (0.04, 0.03, 0.055), 1.0)
        for r in range(3):
            bmf = gridbox((5.0, ROWD, 0.05 + r * RISE), (1, 1, 1))
            mef = bpy.data.meshes.new("step")
            bmf.to_mesh(mef)
            bmf.free()
            mef.materials.append(carpet)
            fo = bpy.data.objects.new("step", mef)
            fo.location = (0, -r * ROWD, (r * RISE - 0.05) / 2)
            coll.objects.link(fo)
            for c in range(-3, 4):
                for src in (seat_f, seat_h):
                    o = bpy.data.objects.new("p", src.data)
                    o.location = (c * PITCH, -r * ROWD, r * RISE)
                    coll.objects.link(o)
        seat_f.hide_render = True
        seat_h.hide_render = True
        def light(kind, loc, energy, color, size=None, target=None):
            ld = bpy.data.lights.new("L", kind)
            ld.energy = energy
            ld.color = color
            if size:
                ld.size = size
            lo = bpy.data.objects.new("L", ld)
            lo.location = loc
            if target:
                lo.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
            coll.objects.link(lo)
        light('AREA', (1.5, 2.2, 3.6), 900, (1.0, 0.93, 0.85), 3.0, (0, -1.2, 0.8))
        light('AREA', (-2.5, 0.5, 2.6), 260, (0.75, 0.82, 1.0), 2.0, (0, -1.2, 0.8))
        light('POINT', (0, -3.4, 2.6), 120, (1.0, 0.8, 0.6))
        cam = bpy.data.cameras.new("Cam")
        cam.lens = 35
        co = bpy.data.objects.new("Cam", cam)
        co.location = (1.55, 1.75, 1.75)
        co.rotation_euler = (Vector((-0.15, -1.25, 0.85)) - Vector(co.location)).to_track_quat('-Z', 'Y').to_euler()
        coll.objects.link(co)
        sc.camera = co
        for eng in ('BLENDER_EEVEE_NEXT', 'BLENDER_EEVEE'):
            try:
                sc.render.engine = eng
                break
            except Exception:
                pass
        try:
            sc.world = bpy.data.worlds.new("W2")
            sc.world.color = (0.0, 0.0, 0.0)
        except Exception:
            pass
        sc.render.resolution_x = 1280
        sc.render.resolution_y = 720
        sc.render.image_settings.file_format = 'PNG'
        sc.render.filepath = os.path.join(OUT, "preview_seat_v2.png")
        log("render start")
        bpy.ops.render.render(write_still=True)
        log("rendered preview_seat_v2.png")
    except Exception:
        log("preview fail", traceback.format_exc())

try:
    main()
    log("DONE")
except Exception:
    log("FAIL", traceback.format_exc())

# Renders one picture per hall for the website: the view from a middle seat toward a lit screen.
# Reuses the hall builder in build_cinema.py (without re-exporting hall GLBs) and the v2 seat (seat.glb).
# Run inside a NEW, unsaved Blender file. Writes Documents/LumenCinema/kv/hall1.jpg ... hall7.jpg.
import bpy, os, math, traceback
from mathutils import Vector

OUT = os.path.join(os.path.expanduser("~"), "Documents", "LumenCinema")
KV = os.path.join(OUT, "kv")
os.makedirs(KV, exist_ok=True)
LOGF = os.path.join(OUT, "log_kv.txt")
def klog(*a):
    with open(LOGF, "a", encoding="utf-8") as f:
        f.write(" ".join(str(x) for x in a) + "\n")
with open(LOGF, "w", encoding="utf-8") as f:
    f.write("start\n")

def load_builder():
    src = open(os.path.join(OUT, "build_cinema.py"), encoding="utf-8").read()
    src = src[:src.index("\ntry:\n    main()")]
    src = src.replace('LOG = os.path.join(OUT, "log.txt")', 'LOG = os.path.join(OUT, "log_kv_builder.txt")')
    src = src.replace('export(os.path.join(OUT, "hall%d.glb" % hid), hall)', 'pass')
    src = src.replace('    bpy.ops.render.render(write_still=True)\n', '    pass\n')
    ns = {"__name__": "builder"}
    exec(compile(src, "build_cinema.py", "exec"), ns)
    return ns

def screen_material():
    m = bpy.data.materials.new("ScreenGlow")
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Strength"].default_value = 1.0
    try:
        tc = nt.nodes.new("ShaderNodeTexCoord")
        sep = nt.nodes.new("ShaderNodeSeparateXYZ")
        ramp = nt.nodes.new("ShaderNodeValToRGB")
        ramp.color_ramp.elements[0].color = (0.05, 0.07, 0.12, 1)
        ramp.color_ramp.elements[1].color = (0.32, 0.42, 0.60, 1)
        nt.links.new(tc.outputs["Generated"], sep.inputs[0])
        nt.links.new(sep.outputs["Z"], ramp.inputs["Fac"])
        nt.links.new(ramp.outputs["Color"], em.inputs["Color"])
    except Exception:
        em.inputs["Color"].default_value = (0.5, 0.6, 0.78, 1)
        klog("screen gradient fallback", traceback.format_exc())
    nt.links.new(em.outputs["Emission"], out.inputs["Surface"])
    return m

def main():
    if bpy.data.filepath:
        klog("ABORT: run in a new unsaved Blender file, not", bpy.data.filepath)
        return
    B = load_builder()
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for c in list(bpy.data.collections):
        bpy.data.collections.remove(c)
    mt = B["material"]
    mats = dict(
        fabric=mt("Fabric", (0.42, 0.03, 0.06), 0.92),
        shell=mt("Shell", (0.012, 0.012, 0.016), 0.42, 0.1),
        carpet=mt("Carpet", (0.04, 0.03, 0.055), 1.0),
        wall=mt("Wall", (0.022, 0.02, 0.03), 1.0),
        pa=mt("PanelA", (0.085, 0.03, 0.055), 0.95),
        pb=mt("PanelB", (0.04, 0.036, 0.055), 0.95),
        lamp=mt("Lamp", (1.0, 0.72, 0.42), 0.5, 0.0, 4.0),
        step=mt("StepLamp", (1.0, 0.55, 0.15), 0.5, 0.0, 3.0),
        black=mt("Black", (0.003, 0.003, 0.004), 0.9),
        curtain=mt("Curtain", (0.2, 0.012, 0.03), 1.0),
        spk=mt("Speaker", (0.01, 0.01, 0.012), 0.6),
    )
    # v2 seat from seat.glb
    bpy.ops.import_scene.gltf(filepath=os.path.join(OUT, "seat.glb"))
    seat_f = seat_h = None
    for o in bpy.context.selected_objects:
        if o.type != 'MESH':
            continue
        if "Fabric" in o.name:
            seat_f = o
        elif "Hard" in o.name:
            seat_h = o
    if not seat_f or not seat_h:
        klog("ABORT: seat.glb meshes not found", [o.name for o in bpy.context.selected_objects])
        return
    for o in (seat_f, seat_h):
        o.hide_render = True
        o.hide_viewport = True
    klog("seat imported", seat_f.name, seat_h.name)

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
    scene.render.resolution_x = 960
    scene.render.resolution_y = 1200
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'JPEG'
    scene.render.image_settings.quality = 86
    glow = screen_material()

    for hid in sorted(B["HALLS"]):
        try:
            B["build_hall"](hid, mats, seat_f, seat_h)
            name = "Hall%d" % hid
            B["exclude"](name, False)
            coll = bpy.data.collections[name]
            h = B["HALLS"][hid]
            seats, d = B["parse"](h)
            ROWS, SW, SH, SBOT, Z0 = d["ROWS"], d["SW"], d["SH"], d["SBOT"], d["Z0"]
            ROWD, RISE = B["ROWD"], B["RISE"]
            zc = SBOT + SH / 2
            # lit screen surface just in front of the black frame
            me = bpy.data.meshes.new("Screen%d" % hid)
            me.from_pydata([(-SW / 2, 0.0, zc - SH / 2), (SW / 2, 0.0, zc - SH / 2), (SW / 2, 0.0, zc + SH / 2), (-SW / 2, 0.0, zc + SH / 2)], [], [(0, 1, 2, 3)])
            me.materials.append(glow)
            scr = bpy.data.objects.new("Screen%d" % hid, me)
            coll.objects.link(scr)
            # house lights half down, as just before the film starts
            for o in coll.objects:
                if o.type == 'LIGHT' and o.data.type == 'POINT':
                    o.data.energy *= 0.45
            # middle seat, about 60% back
            r = min(ROWS - 1, int(round(ROWS * 0.6)))
            row = [s for s in seats if s[0] == r]
            x = min(row, key=lambda s: abs(s[2]))[2]
            eye = Vector((x, -(Z0 + r * ROWD) + 0.02, r * RISE + 1.22))
            cd = bpy.data.cameras.new("KV%d" % hid)
            cd.lens = 17
            cam = bpy.data.objects.new("KV%d" % hid, cd)
            coll.objects.link(cam)
            cam.location = eye
            target = Vector((0.0, 0.0, zc - SH * 0.12))
            cam.rotation_euler = (target - eye).to_track_quat('-Z', 'Y').to_euler()
            scene.camera = cam
            scene.render.filepath = os.path.join(KV, "hall%d.jpg" % hid)
            bpy.ops.render.render(write_still=True)
            klog("rendered hall", hid, "row", r, "x %.2f" % x)
            B["exclude"](name, True)
        except Exception:
            klog("hall fail", hid, traceback.format_exc())

try:
    main()
    klog("DONE")
except Exception:
    klog("FAIL", traceback.format_exc())

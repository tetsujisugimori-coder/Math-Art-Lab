"""Headless Blender 4.5 experiment using the same sampled centerline as the portal."""

import argparse
import json
import math
import sys
import time
from pathlib import Path

import bpy
from mathutils import Vector

parser = argparse.ArgumentParser()
parser.add_argument("--coordinates", required=True)
parser.add_argument("--output", required=True)
parser.add_argument("--cases", nargs="+", required=True)
parser.add_argument("--setup-only", action="store_true")
args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
payload = json.loads(Path(args.coordinates).read_text(encoding="utf-8"))
output = Path(args.output).resolve()
output.mkdir(parents=True, exist_ok=True)

materials = {
    "gold": ((.82, .37, .076), 1.0, .23, 0.0, 0.0),
    "silver": ((.72, .79, .84), 1.0, .24, 0.0, 0.0),
    "copper": ((.7, .24, .12), 1.0, .24, 0.0, 0.0),
    "glass": ((.55, .8, .93), 0.0, .1, 1.0, 0.0),
    "paper": ((.68, .48, .23), 0.0, .88, 0.0, 0.0),
    "emission": ((1.0, .37, .06), 0.0, .29, 0.0, 4.0),
    "pearl": ((.85, .77, .69), .25, .27, 0.0, 0.0),
    "ceramic": ((.13, .35, .29), 0.0, .23, 0.0, 0.0),
    "crystal": ((.58, .74, 1.0), 0.0, .045, 1.0, 0.0),
    "wood": ((.38, .18, .062), 0.0, .46, 0.0, 0.0),
    "ink": ((.015, .012, .02), 0.0, .74, 0.0, 0.0),
    "liquid": ((.91, .48, .12), 0.0, .065, .92, 0.0),
}

def material(name):
    color, metal, roughness, transmission, emission = materials[name]
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    bsdf = nodes.get("Principled BSDF")
    for key, value in {
        "Base Color":(*color, 1), "Metallic":metal, "Roughness":roughness,
        "Transmission Weight":transmission, "Emission Color":(*color, 1),
        "Emission Strength":emission,
    }.items():
        bsdf.inputs[key].default_value = value
    if name == "paper":
        fibers = nodes.new("ShaderNodeTexNoise")
        fibers.inputs["Scale"].default_value = 111
        bump = nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = .38
        bump.inputs["Distance"].default_value = .016
        mat.node_tree.links.new(fibers.outputs["Fac"], bump.inputs["Height"])
        mat.node_tree.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    if name in ("pearl","ceramic"):
        bsdf.inputs["Coat Weight"].default_value = .68
        bsdf.inputs["Coat Roughness"].default_value = .19
    if name == "crystal":
        bsdf.inputs["IOR"].default_value = 1.63
    if name == "liquid":
        bsdf.inputs["IOR"].default_value = 1.33
    if name == "wood":
        rings = nodes.new("ShaderNodeTexWave")
        rings.wave_type = "BANDS"
        rings.inputs["Scale"].default_value = 9
        rings.inputs["Distortion"].default_value = 7
        ramp = nodes.new("ShaderNodeValToRGB")
        ramp.color_ramp.elements[0].color = (.08,.019,.006,1)
        ramp.color_ramp.elements[1].color = (.53,.24,.045,1)
        mat.node_tree.links.new(rings.outputs["Fac"], ramp.inputs["Fac"])
        mat.node_tree.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    return mat


def make_curve(points, mat):
    curve = bpy.data.curves.new("Sampled unit circle", "CURVE")
    curve.dimensions = "3D"
    spline = curve.splines.new("POLY")
    centerline = points[:-1]
    spline.points.add(len(centerline) - 1)
    for point, (x, y) in zip(spline.points, centerline):
        point.co = (x, y, 0, 1)
    spline.use_cyclic_u = True
    obj = bpy.data.objects.new("x(t)=cos(t), y(t)=sin(t)", curve)
    bpy.context.collection.objects.link(obj)
    tree = bpy.data.node_groups.new("Sampled Curve → Mesh", "GeometryNodeTree")
    tree.interface.new_socket(name="Geometry", in_out="INPUT", socket_type="NodeSocketGeometry")
    tree.interface.new_socket(name="Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")
    group_in = tree.nodes.new("NodeGroupInput")
    profile = tree.nodes.new("GeometryNodeCurvePrimitiveCircle")
    profile.inputs["Radius"].default_value = .033
    profile.inputs["Resolution"].default_value = 24
    tube = tree.nodes.new("GeometryNodeCurveToMesh")
    coat = tree.nodes.new("GeometryNodeSetMaterial")
    coat.inputs["Material"].default_value = mat
    smooth = tree.nodes.new("GeometryNodeSetShadeSmooth")
    group_out = tree.nodes.new("NodeGroupOutput")
    for node, position in zip([group_in, profile, tube, coat, smooth, group_out],
                              [(-500,150),(-500,-50),(-230,150),(0,150),(200,150),(410,150)]):
        node.location = position
    for source, key, target, port in [
        (group_in,"Geometry",tube,"Curve"), (profile,"Curve",tube,"Profile Curve"),
        (tube,"Mesh",coat,"Geometry"), (coat,"Geometry",smooth,"Geometry"),
        (smooth,"Geometry",group_out,"Geometry"),
    ]:
        tree.links.new(source.outputs[key],target.inputs[port])
    modifier = obj.modifiers.new("Reversible centerline tube","NODES")
    modifier.node_group = tree
    obj["domain"] = "0 <= t < 2π, cyclic closure"
    obj["segments"] = len(centerline)
    return obj


def aim(obj, point):
    obj.rotation_euler = (Vector(point) - obj.location).to_track_quat("-Z","Y").to_euler()


def light(name, where, power, size, color, size_y=None):
    data = bpy.data.lights.new(name,"AREA")
    data.energy, data.color = power, color
    data.shape = "RECTANGLE" if size_y else "DISK"
    data.size = size
    if size_y:
        data.size_y = size_y
    obj = bpy.data.objects.new(name,data)
    bpy.context.collection.objects.link(obj)
    obj.location = where
    aim(obj, (0,0,0))


def as_mesh(obj):
    bpy.ops.object.convert(target="MESH")
    mesh = bpy.context.object
    if not mesh.data.uv_layers:
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.uv.smart_project()
        bpy.ops.object.mode_set(mode="OBJECT")
    return mesh


def apply_addon(name, obj):
    module = "brushstroke_tools" if name == "brushstroke" else "ucupaint"
    bpy.ops.preferences.addon_enable(module="bl_ext.user_default." + module)
    bpy.context.view_layer.objects.active = obj
    base = as_mesh(obj)
    if name == "brushstroke":
        bpy.context.scene.BSBST_settings.curve_mode = "CURVE"
        before = len(bpy.data.objects)
        result = bpy.ops.brushstroke_tools.new_brushstrokes(method="SURFACE_FILL")
        if result != {"FINISHED"} or len(bpy.data.objects) <= before:
            raise RuntimeError("No Brushstroke layer created")
    else:
        result = bpy.ops.wm.y_quick_ypaint_node_setup(tree_name="Ring color layers", switch_to_material_view=False)
        if result != {"FINISHED"}:
            raise RuntimeError("Ucupaint nodes were not created")
        result = bpy.ops.wm.y_new_layer(name="Emerald glaze", type="COLOR", solid_color=(.015,.48,.32))
        if result != {"FINISHED"}:
            raise RuntimeError("Ucupaint layer was not created")
    return base


def grease_pencil(points):
    grease = bpy.data.grease_pencils_v3.new("Unit-circle stroke") if hasattr(bpy.data,"grease_pencils_v3") else bpy.data.grease_pencils.new("Unit-circle stroke")
    layer = grease.layers.new("Exact sample stroke", set_active=True)
    drawing = layer.frames.new(1).drawing
    drawing.add_strokes([len(points)])
    for point, (x,y) in zip(drawing.strokes[0].points, points):
        point.position = (x,y,0)
        point.radius = .013
        point.opacity = 1
    obj = bpy.data.objects.new("Grease Pencil unit circle",grease)
    bpy.context.collection.objects.link(obj)
    mat = bpy.data.materials.new("Warm ink")
    bpy.data.materials.create_gpencil_data(mat)
    mat.grease_pencil.color = (.94,.55,.2,1)
    obj.data.materials.append(mat)
    return obj


def setup(case):
    bpy.ops.wm.read_homefile(use_empty=True, use_factory_startup=True, load_ui=False)
    scene = bpy.context.scene
    engine, name = case.split("-", 1)
    scene.render.engine = "CYCLES" if engine == "cycles" else "BLENDER_EEVEE_NEXT"
    if engine == "cycles":
        scene.cycles.device = "CPU"
        scene.cycles.samples = 16
        scene.cycles.use_denoising = True
        scene.cycles.seed = payload["SEED"]
    else:
        scene.eevee.taa_render_samples = 32
    scene.render.threads_mode = "FIXED"
    scene.render.threads = 8
    scene.render.resolution_x = scene.render.resolution_y = payload["SIZE"]
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.filepath = str(output / (case + ".png"))
    scene.view_settings.view_transform = "AgX"
    scene.world = bpy.data.worlds.new("Controlled studio world")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes.get("Background").inputs["Color"].default_value = (.16,.20,.27,1)
    scene.world.node_tree.nodes.get("Background").inputs["Strength"].default_value = .24
    # A perpendicular camera leaves the projected centerline a circle.
    cam_data = bpy.data.cameras.new("Orthographic reference")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = payload["SIZE"] / payload["SCALE"]
    camera = bpy.data.objects.new("Camera",cam_data)
    camera.location = (0,0,5)
    aim(camera,(0,0,0))
    bpy.context.collection.objects.link(camera)
    scene.camera = camera
    points = payload["geometry"]["circle"]["points"]
    mat_id = "emission" if name in ("fog","streaks","emission") else name if name in materials else "gold"
    obj = grease_pencil(points) if name == "grease" else make_curve(points, material(mat_id))
    bpy.ops.mesh.primitive_plane_add(size=200, location=(0,0,-.12))
    floor = bpy.data.materials.new("Charcoal slate")
    floor.diffuse_color = (.028,.037,.055,1)
    bpy.context.object.data.materials.append(floor)
    light("Warm strip",(-1.5,1.2,2.6),360,2.1,(1,.75,.46),.42)
    light("Cool strip",(1.5,-.2,1.7),220,2.4,(.52,.76,1),.34)
    light("Diffuse fill",(.1,-1.3,3.2),110,2.4,(1,.94,.83))
    if name == "ink":
        floor.diffuse_color = (.74,.67,.48,1)
    if name == "dof":
        cam_data.dof.use_dof = True
        cam_data.dof.focus_distance = 4.63
        cam_data.dof.aperture_fstop = .5
    if name == "freestyle":
        scene.render.use_freestyle = True
        lines = bpy.context.view_layer.freestyle_settings.linesets
        line = lines[0] if len(lines) else lines.new("Ring outer rim")
        if line.linestyle is None:
            line.linestyle = bpy.data.linestyles.new('Ring ink')
        line.linestyle.color = (.015,.008,.003)
        line.linestyle.thickness = 1.0
    if name in ("spot","volume","rim","ambient"):
        for obj_light in [candidate for candidate in scene.objects if candidate.type == "LIGHT"]:
            bpy.data.objects.remove(obj_light, do_unlink=True)
        if name == "ambient":
            scene.world.node_tree.nodes.get("Background").inputs["Strength"].default_value = .68
            light("Broad daylight",(-2,1,4),470,4.5,(.89,.92,1))
        elif name == "rim":
            light("Low rear light",(0,2.7,.62),410,2.5,(1,.48,.19),.19)
            light("Neutral fill",(1,-2,3),80,2.3,(.75,.84,1))
        else:
            lamp = bpy.data.lights.new("Single spot","SPOT")
            lamp.energy = 750
            lamp.spot_size = math.radians(48)
            lamp.spot_blend = .45
            spot = bpy.data.objects.new("Single spot",lamp)
            bpy.context.collection.objects.link(spot)
            spot.location = (-1.5,1.4,2.5)
            aim(spot,(0,0,0))
            if name == "volume":
                bpy.ops.mesh.primitive_cube_add(size=3.7,location=(0,0,1.5))
                haze = bpy.data.materials.new("Air scattering")
                haze.use_nodes = True
                nodes = haze.node_tree.nodes
                nodes.remove(nodes.get("Principled BSDF"))
                scat = nodes.new("ShaderNodeVolumeScatter")
                scat.inputs["Density"].default_value = .085
                scat.inputs["Anisotropy"].default_value = .15
                haze.node_tree.links.new(scat.outputs["Volume"],nodes.get("Material Output").inputs["Volume"])
                bpy.context.object.data.materials.append(haze)
    if name in ("fog","streaks"):
        scene.use_nodes = True
        tree = scene.node_tree
        tree.nodes.clear()
        layers = tree.nodes.new("CompositorNodeRLayers")
        glare = tree.nodes.new("CompositorNodeGlare")
        glare.glare_type = "FOG_GLOW" if name == "fog" else "STREAKS"
        composite = tree.nodes.new("CompositorNodeComposite")
        for node,pos in [(layers,(0,0)),(glare,(260,0)),(composite,(500,0))]:
            node.location=pos
        tree.links.new(layers.outputs["Image"],glare.inputs["Image"])
        tree.links.new(glare.outputs["Image"],composite.inputs["Image"])
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    if name in ("brushstroke","ucupaint"):
        apply_addon(name,obj)
    return scene


for case in args.cases:
    scene = setup(case)
    editable = case in {"cycles-gold","cycles-fog","cycles-streaks","cycles-brushstroke","cycles-ucupaint"}
    if editable:
        # Keep private local paths out of the editable artifact.
        render_path = scene.render.filepath
        scene.render.filepath = '//' + case + '.png'
        for screen in bpy.data.screens:
            for area in screen.areas:
                for space in area.spaces:
                    if space.type == 'FILE_BROWSER' and space.params:
                        space.params.directory = b'//'
        bpy.ops.wm.save_as_mainfile(filepath=str(output / (case + '.blend')), relative_remap=False)
        scene.render.filepath = render_path
    if args.setup_only:
        continue
    start = time.perf_counter()
    bpy.ops.render.render(write_still=True)
    record = {"case":case, "version":bpy.app.version_string, "engine":scene.render.engine,
              "seconds":round(time.perf_counter()-start,4), "pixels":payload["SIZE"],
              "editable":editable, "png_bytes":(output / (case + ".png")).stat().st_size}
    with (output / "timings.jsonl").open("a",encoding="utf-8") as log:
        log.write(json.dumps(record) + "\n")
    print(json.dumps(record),flush=True)

"""Build, render, resume, encode and read back the studio's two Blender shots."""
import argparse
import json
from math import cos, pi, sin, tau
from pathlib import Path
import sys
from time import perf_counter

import bpy
from mathutils import Vector


def aim(obj, point):
    obj.rotation_euler = (Vector(point) - obj.location).to_track_quat('-Z', 'Y').to_euler()


def material(name, color, roughness, metallic=0, transmission=0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get('Principled BSDF')
    for socket, value in {'Base Color': (*color, 1), 'Metallic': metallic,
                          'Roughness': roughness, 'Transmission Weight': transmission,
                          'IOR': 1.46}.items():
        shader.inputs[socket].default_value = value
    return mat, shader


def relief(mat, shader, scale, strength):
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    noise = nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = scale
    bump = nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = strength
    bump.inputs['Distance'].default_value = .026
    links.new(noise.outputs['Fac'], bump.inputs['Height'])
    links.new(bump.outputs['Normal'], shader.inputs['Normal'])


def line(name, points, radius, mat, growth=False):
    curve = bpy.data.curves.new(name, 'CURVE')
    curve.dimensions = '3D'
    spline = curve.splines.new('POLY')
    spline.points.add(len(points) - 1)
    for target, pt in zip(spline.points, points):
        target.co = (*pt, 1)
    obj = bpy.data.objects.new(name, curve)
    bpy.context.collection.objects.link(obj)
    group = bpy.data.node_groups.new(name + ' | tubing', 'GeometryNodeTree')
    group.interface.new_socket(name='Geometry', in_out='INPUT', socket_type='NodeSocketGeometry')
    group.interface.new_socket(name='Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
    end = group.interface.new_socket(name='Growth', in_out='INPUT', socket_type='NodeSocketFloat')
    end.default_value, end.min_value, end.max_value = 1, 0, 1
    entry = group.nodes.new('NodeGroupInput')
    exit_node = group.nodes.new('NodeGroupOutput')
    trim = group.nodes.new('GeometryNodeTrimCurve')
    profile = group.nodes.new('GeometryNodeCurvePrimitiveCircle')
    profile.inputs['Resolution'].default_value = 12
    profile.inputs['Radius'].default_value = radius
    mesh = group.nodes.new('GeometryNodeCurveToMesh')
    mesh.inputs['Fill Caps'].default_value = True
    surface = group.nodes.new('GeometryNodeSetMaterial')
    surface.inputs['Material'].default_value = mat
    for node, x, y in [(entry, -520, 80), (trim, -300, 80), (profile, -300, -150),
                       (mesh, -60, 80), (surface, 160, 80), (exit_node, 390, 80)]:
        node.location = x, y
    for a, ao, b, bi in [(entry, 'Geometry', trim, 'Curve'), (entry, 'Growth', trim, 'End'),
                          (trim, 'Curve', mesh, 'Curve'), (profile, 'Curve', mesh, 'Profile Curve'),
                          (mesh, 'Mesh', surface, 'Geometry'), (surface, 'Geometry', exit_node, 'Geometry')]:
        group.links.new(a.outputs[ao], b.inputs[bi])
    mod = obj.modifiers.new('Editable curve profile and reveal', 'NODES')
    mod.node_group = group
    if growth:
        for frame, value in [(1, .045), (12, .15), (68, 1), (160, 1)]:
            mod[end.identifier] = value
            mod.keyframe_insert(data_path=f'["{end.identifier}"]', frame=frame)
    return obj


def area(name, loc, power, color, size, target=(0, 0, 1)):
    data = bpy.data.lights.new(name, 'AREA')
    data.energy, data.color, data.shape, data.size = power, color, 'DISK', size
    light = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(light)
    light.location = loc
    aim(light, target)
    return light


def build(out, sweep_background=False):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.name = 'Aureole | rose curve in gold and glass'
    scene.world = bpy.data.worlds.new('Charcoal studio')
    scene.world.use_nodes = True
    scene.world.node_tree.nodes['Background'].inputs[0].default_value = (.075, .105, .14, 1)
    scene.world.node_tree.nodes['Background'].inputs[1].default_value = .28
    gold, gold_shader = material('Brushed gold', (.83, .43, .12), .21, 1)
    relief(gold, gold_shader, 125, .19)
    glass, _ = material('Aquamarine glass', (.27, .82, .77), .14, transmission=1)
    stone, stone_shader = material('Midnight green basalt', (.018, .035, .033), .36, .14)
    relief(stone, stone_shader, 18, .3)
    floor, _ = material('Warm black cyclorama', (.014, .021, .02), .45)
    samples = [tau * i / 720 for i in range(721)]
    line('Rose | r = cos(3t)', [(1.68 * cos(3*t)*cos(t), .21*sin(3*t),
                                 1.96 + 1.68*cos(3*t)*sin(t)) for t in samples], .055, gold, True)
    line('Circular glass frame', [(1.94*cos(t), .22, 1.96 + 1.94*sin(t)) for t in samples], .063, glass)
    line('Circular gold inlay', [(2.065*cos(t), .31, 1.96 + 2.065*sin(t)) for t in samples], .017, gold)
    for i in range(3):
        t = i * tau / 3
        bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12,
                                           radius=.107, location=(1.67*cos(t), -.025, 1.96 + 1.67*sin(t)))
        bpy.context.object.name = f'Glass cabochon {i + 1}'
        bpy.context.object.data.materials.append(glass)
        for poly in bpy.context.object.data.polygons:
            poly.use_smooth = True
    bpy.ops.mesh.primitive_cylinder_add(vertices=128, radius=1.45, depth=.26, location=(0, .18, -.13))
    pedestal = bpy.context.object
    pedestal.scale.y = .72
    pedestal.data.materials.append(stone)
    bevel = pedestal.modifiers.new('Soft stone edge', 'BEVEL')
    bevel.width, bevel.segments = .045, 3
    pedestal.modifiers.new('Surface normals', 'WEIGHTED_NORMAL')
    if sweep_background:
        section = [(-35, -.264)] + [(2 + 4*sin(pi*i/48), 3.736 - 4*cos(pi*i/48)) for i in range(25)] + [(6, 22)]
        vertices = [(x,y,z) for y,z in section for x in (-28,28)]
        faces = [(i,i+1,i+3,i+2) for i in range(0,len(vertices)-2,2)]
        sweep = bpy.data.meshes.new('Seamless sweep geometry')
        sweep.from_pydata(vertices,[],faces)
        backdrop = bpy.data.objects.new('Curved cyclorama',sweep)
        bpy.context.collection.objects.link(backdrop)
        sweep.materials.append(floor)
        for poly in sweep.polygons:
            poly.use_smooth = True
    else:
        bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, -.264))
        bpy.context.object.data.materials.append(floor)
    area('Warm key', (-3.6, -4, 6.2), 1150, (1, .72, .45), 4)
    rim = area('Moving cyan rim', (3.8, 2, 4.7), 1200, (.40, .87, 1), 3)
    area('White reflection card', (2.2, -3.1, 1.6), 390, (.89, .98, 1), 2.5)
    area('Gold floor bounce', (0, .6, .6), 85, (1, .55, .24), 1, (0, 0, 3))
    bpy.ops.object.camera_add()
    camera = bpy.context.object
    scene.camera = camera
    camera.data.lens = 47 if sweep_background else 50
    camera.data.dof.use_dof = True
    camera.data.dof.focus_distance = 9.9
    camera.data.dof.aperture_fstop = 7.1
    for frame, loc, energy, roughness in [(1, (-.6, -11.2, 3.7), 940, .24),
                                         (80, (.25, -10.9, 3.5), 1200, .21),
                                         (81, (4.95, -9.65, 3.2), 620, .34),
                                         (160, (-3.65, -10, 4.1), 1730, .16)]:
        camera.location = loc
        aim(camera, (0, 0, 1.92))
        camera.keyframe_insert('location', frame=frame)
        camera.keyframe_insert('rotation_euler', frame=frame)
        rim.data.energy = energy
        rim.data.keyframe_insert('energy', frame=frame)
        gold_shader.inputs['Roughness'].default_value = roughness
        gold_shader.inputs['Roughness'].keyframe_insert('default_value', frame=frame)
    scene.timeline_markers.new('01 | Growth', frame=1)
    scene.timeline_markers.new('02 | Reflection', frame=81)
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 6
    scene.cycles.use_denoising = True
    scene.render.threads_mode = 'FIXED'
    scene.render.threads = 8
    scene.render.resolution_x, scene.render.resolution_y = 640, 400
    scene.render.resolution_percentage = 100
    scene.render.fps = 16
    scene.render.image_settings.file_format = 'PNG'
    scene.frame_end = 160
    scene.render.filepath = '//frames/'
    scene.frame_set(72)
    bpy.ops.wm.save_as_mainfile(filepath=str(out / 'aureole.blend'))


def record(out, filename, row):
    with (out / filename).open('a', encoding='utf-8') as stream:
        stream.write(json.dumps(row, ensure_ascii=False) + '\n')


def setup_device(engine):
    scene = bpy.context.scene
    if engine == 'EEVEE':
        scene.render.engine = 'BLENDER_EEVEE_NEXT'
        scene.eevee.taa_render_samples = 16
        return []
    if engine == 'CPU':
        scene.cycles.device = 'CPU'
        return []
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = engine
    prefs.refresh_devices()
    found = []
    for device in prefs.devices:
        device.use = device.type == engine
        if device.use:
            found.append(device.name)
    if not found:
        raise RuntimeError(f'No {engine} render device')
    scene.cycles.device = 'GPU'
    return found


def render(out, args):
    scene = bpy.context.scene
    devices = setup_device(args.engine)
    scene.render.use_persistent_data = args.persistent_data
    folder = out / ('frames' if args.mode == 'render' else 'bench')
    folder.mkdir(exist_ok=True)
    for index in range(args.start, args.end + 1):
        tag = f'{index:04}' if args.mode == 'render' else f'{args.engine}-{index:04}'
        target = folder / f'{tag}.png'
        if target.exists():
            continue
        partial = folder / f'{tag}.pending.png'
        scene.frame_set(index if args.mode == 'render' else 72)
        scene.render.filepath = str(partial)
        begin = perf_counter()
        try:
            bpy.ops.render.render(write_still=True)
            partial.replace(target)
        except Exception as exc:
            record(out, 'render-failures.jsonl', {'engine': args.engine, 'index': index, 'error': str(exc)})
            raise
        record(out, f'{args.mode}-{args.engine}.jsonl', {'frame': scene.frame_current, 'index': index,
               'engine': args.engine, 'devices': devices, 'seconds': perf_counter() - begin,
               'bytes': target.stat().st_size, 'width': 640, 'height': 400, 'blender': bpy.app.version_string})


def encode(out):
    for name, first in [('aureole-growth', 1), ('aureole-reflection', 81)]:
        paths = [out / 'frames' / f'{i:04}.png' for i in range(first, first + 80)]
        if not all(path.is_file() for path in paths):
            raise RuntimeError(f'Missing frames for {name}')
        scene = bpy.data.scenes.new(name)
        scene.sequence_editor_create()
        strips = scene.sequence_editor.strips
        for frame, path in enumerate(paths, 1):
            strips.new_image(path.stem, str(path), channel=1, frame_start=frame)
        scene.frame_start, scene.frame_end = 1, 80
        scene.render.resolution_x, scene.render.resolution_y = 640, 400
        scene.render.resolution_percentage = 100
        scene.render.fps = 16
        scene.render.image_settings.file_format = 'FFMPEG'
        scene.render.ffmpeg.constant_rate_factor = 'HIGH'
        scene.render.use_file_extension = False
        scene.view_settings.view_transform = 'Standard'
        for extension, container, codec in [('mp4', 'MPEG4', 'H264'), ('webm', 'WEBM', 'WEBM')]:
            scene.render.ffmpeg.format = container
            scene.render.ffmpeg.codec = codec
            scene.render.filepath = str(out / f'{name}.{extension}')
            if not Path(scene.render.filepath).exists():
                bpy.ops.render.render(animation=True, scene=scene.name)


parser = argparse.ArgumentParser()
parser.add_argument('mode', choices=['build', 'render', 'bench', 'encode', 'readback'])
parser.add_argument('output', type=Path)
parser.add_argument('--engine', choices=['CPU', 'CUDA', 'OPTIX', 'EEVEE'], default='CPU')
parser.add_argument('--start', type=int, default=1)
parser.add_argument('--end', type=int, default=160)
parser.add_argument('--sweep-background', action='store_true')
parser.add_argument('--persistent-data', action='store_true')
options = parser.parse_args(sys.argv[sys.argv.index('--') + 1:])
output = options.output.resolve()
output.mkdir(parents=True, exist_ok=True)
if options.mode == 'build':
    build(output, options.sweep_background)
elif options.mode in ('render', 'bench'):
    render(output, options)
elif options.mode == 'encode':
    encode(output)
else:
    scene = bpy.context.scene
    rose = bpy.data.objects['Rose | r = cos(3t)']
    vertices = []
    for frame in [1, 72, 160]:
        scene.frame_set(frame)
        obj = rose.evaluated_get(bpy.context.evaluated_depsgraph_get())
        mesh = obj.to_mesh()
        vertices.append(len(mesh.vertices))
        obj.to_mesh_clear()
    assert 0 < vertices[0] < vertices[1] == vertices[2]
    assert len(rose.data.splines[0].points) == 721 and scene.frame_end == 160
    record(output, 'blend-readback.jsonl', {'frames': [1, 72, 160], 'vertices': vertices,
           'points': 721, 'camera': scene.camera.name, 'path': scene.render.filepath,
           'dimensions': [640, 400], 'blender': bpy.app.version_string})

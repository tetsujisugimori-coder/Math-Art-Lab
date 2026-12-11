"""Build independent paper treatments from frozen Math-Art-Lab point samples."""

import argparse
from collections import Counter
from datetime import datetime
from hashlib import sha256
import json
from math import isfinite
from pathlib import Path
import re
import sys
from time import perf_counter

import bpy
from mathutils import Matrix, Vector
from mathutils.geometry import tessellate_polygon


UNIT = .01
WIDTH, HEIGHT = 760, 470
CREASE = 406
VARIANTS = {
    'cut': {'spacing': .008, 'thickness': .008, 'edge': False, 'fold': False},
    'stack': {'spacing': .035, 'thickness': .026, 'edge': True, 'fold': False},
    'relief': {'spacing': .052, 'thickness': .047, 'edge': True, 'fold': False},
    'fold': {'spacing': .040, 'thickness': .036, 'edge': True, 'fold': True},
}
SUBJECT_HEIGHT = {
    'wave': {'mainWave': .17, 'middleWave': .17, 'foamCrown': .26, 'foamFingers': .26, 'foamRibs': .26,
             'nearBoat': .20, 'foreground': .16, 'foregroundDetails': .16, 'spray': .16, 'spume': .16},
    'fuji': {'mountain': .16, 'mountainLight': .16, 'mountainShade': .16, 'ridges': .16,
             'snow': .19, 'snowVeins': .19, 'forest': .13, 'trees': .13},
    'frog': {'farLimbs': .08, 'body': .12, 'nearLimbs': .14, 'eye': .17},
}


def dump(path, payload):
    with path.open('x', encoding='utf-8') as file:
        json.dump(payload, file, ensure_ascii=False, indent=2)
        file.write('\n')


def rgb(tag):
    if tag.startswith('#'):
        components = [int(tag[i:i + 2], 16) for i in (1, 3, 5)]
    else:
        components = [int(value) for value in re.findall(r'\d+', tag)]
        if len(components) != 3:
            raise ValueError('Unsupported source colour: ' + tag)
    srgb = [channel / 255 for channel in components]
    return (*[n / 12.92 if n <= .04045 else ((n + .055) / 1.055) ** 2.4 for n in srgb], 1)


def material(tag, treatment):
    key = treatment + ' ' + tag
    existing = bpy.data.materials.get(key)
    if existing:
        return existing
    result = bpy.data.materials.new(key)
    base = rgb(tag)
    if treatment == 'edge':
        base = tuple(.82 * value + .13 for value in base[:3]) + (1,)
    result.diffuse_color = base
    result.use_nodes = True
    nodes, links = result.node_tree.nodes, result.node_tree.links
    shader = nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = base
    shader.inputs['Roughness'].default_value = .86
    shader.inputs['Specular IOR Level'].default_value = .19
    if treatment == 'face':
        coord = nodes.new('ShaderNodeTexCoord')
        stretch = nodes.new('ShaderNodeVectorMath')
        stretch.operation = 'MULTIPLY'
        stretch.inputs[1].default_value = (1.8, .55, 1.0)
        grain = nodes.new('ShaderNodeTexNoise')
        grain.inputs['Scale'].default_value = 66
        grain.inputs['Detail'].default_value = 2
        bump = nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value = .22
        bump.inputs['Distance'].default_value = .012
        links.new(coord.outputs['Object'], stretch.inputs[0])
        links.new(stretch.outputs['Vector'], grain.inputs['Vector'])
        links.new(grain.outputs['Fac'], bump.inputs['Height'])
        links.new(bump.outputs['Normal'], shader.inputs['Normal'])
    return result


def equal_xy(a, b):
    return abs(a[0] - b[0]) + abs(a[1] - b[1]) < 1e-7


def clean(points):
    result = []
    for point in points:
        if not result or not equal_xy(result[-1], point):
            result.append(point)
    if len(result) > 1 and equal_xy(result[0], result[-1]):
        result.pop()
    return result


def clip(points, axis, edge, sign):
    if not points:
        return []
    clipped = []
    for start, end in zip([points[-1], *points[:-1]], points):
        start_in = sign * (start[axis] - edge) >= 0
        end_in = sign * (end[axis] - edge) >= 0
        if start_in != end_in:
            t = (edge - start[axis]) / (end[axis] - start[axis])
            point = [start[i] + t * (end[i] - start[i]) for i in (0, 1)]
            point[axis] = edge
            clipped.append(point)
        if end_in:
            clipped.append(end)
    return clean(clipped)


def clip_segment(start, end):
    dx, dy = (end[i] - start[i] for i in (0, 1))
    low, high = 0, 1
    for slope, inset in [(-dx, start[0]), (dx, WIDTH - start[0]), (-dy, start[1]), (dy, HEIGHT - start[1])]:
        if slope == 0:
            if inset < 0:
                return None
        elif slope < 0:
            low = max(low, inset / slope)
        else:
            high = min(high, inset / slope)
    if low >= high:
        return None
    return [[start[0] + dx * t, start[1] + dy * t] for t in [low, high]]


def convert(point, height, fold):
    x, y = point
    crease_lift = max(0, x - CREASE) * UNIT * .32 if fold else 0
    return ((x - WIDTH / 2) * UNIT, (HEIGHT / 2 - y) * UNIT, height + crease_lift)


def surfaces(points, height, thickness, fold):
    border = clean(points)
    for axis, edge, sign in [(0, 0, 1), (0, WIDTH, -1), (1, 0, 1), (1, HEIGHT, -1)]:
        border = clip(border, axis, edge, sign)
    segments = [clip(border, 0, CREASE, -1), clip(border, 0, CREASE, 1)] if fold else [border]
    vertices, faces, face_slots = [], [], []
    for section in segments:
        if len(section) < 3:
            continue
        front = [Vector(convert(point, height, fold)) for point in section]
        twice_area = sum(a.x * b.y - b.x * a.y for a, b in zip(front, front[1:] + front[:1]))
        if abs(twice_area) < 1e-9:
            continue
        if twice_area < 0:
            front.reverse()
            section.reverse()
        flat = [Vector((p.x, p.y, 0)) for p in front]
        triangles = list(tessellate_polygon([flat]))
        if not triangles:
            continue
        n, offset = len(front), len(vertices)
        vertices.extend(front)
        vertices.extend(Vector((p.x, p.y, p.z - thickness)) for p in front)
        faces.extend(tuple(offset + i for i in tri) for tri in triangles)
        faces.extend(tuple(offset + n + i for i in reversed(tri)) for tri in triangles)
        face_slots.extend([0] * len(triangles) + [1] * len(triangles))
        for index, here in enumerate(section):
            next_index = (index + 1) % n
            following = section[next_index]
            if fold and abs(here[0] - CREASE) < 1e-7 and abs(following[0] - CREASE) < 1e-7:
                continue
            faces.append(tuple(offset + i for i in (next_index, index, index + n, next_index + n)))
            face_slots.append(1)
    return vertices, faces, face_slots


def face_object(name, shape, height, thickness, treatment, collection):
    vertices, faces, slots = surfaces(shape['points'], height, thickness, treatment['fold'])
    if not faces:
        return None
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.materials.append(material(shape['fill'], 'face'))
    mesh.materials.append(material(shape['fill'], 'edge' if treatment['edge'] else 'face'))
    for polygon, slot in zip(mesh.polygons, slots):
        polygon.material_index = slot
    mesh.validate()
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    collection.objects.link(obj)
    return obj


def stroke_object(name, shape, height, fold, collection):
    path = clean(shape['points'])
    if len(path) < 2:
        return None
    segments = []
    last = path[1:] + ([path[0]] if shape['closed'] else [])
    for a, b in zip(path, last):
        pair = clip_segment(a, b)
        if pair is None:
            continue
        if segments and equal_xy(segments[-1][-1], pair[0]):
            segments[-1].append(pair[1])
        else:
            segments.append(pair)
    if not segments:
        return None
    ink = bpy.data.curves.new(name, 'CURVE')
    ink.dimensions = '3D'
    ink.bevel_depth = max(.004, shape['width'] * UNIT / 2)
    ink.bevel_resolution = 1
    ink.use_fill_caps = True
    ink.materials.append(material(shape['stroke'], 'ink'))
    for points in segments:
        divided = [points[0]]
        for a, b in zip(points, points[1:]):
            if fold and (a[0] - CREASE) * (b[0] - CREASE) < 0:
                t = (CREASE - a[0]) / (b[0] - a[0])
                divided.append([CREASE, a[1] + t * (b[1] - a[1])])
            divided.append(b)
        closed = len(divided) > 2 and equal_xy(divided[0], divided[-1])
        if closed:
            divided.pop()
        spline = ink.splines.new('POLY')
        spline.points.add(len(divided) - 1)
        for point, xy in zip(spline.points, divided):
            point.co = (*convert(xy, height, fold), 1)
        spline.use_cyclic_u = closed
    obj = bpy.data.objects.new(name, ink)
    collection.objects.link(obj)
    return obj


def collection(name, scene, parent=None):
    group = bpy.data.collections.new(name)
    (parent or scene.collection).children.link(group)
    return group


def register_geometry(scene, data):
    families, statistics = {}, {}
    for name, treatment in VARIANTS.items():
        group = collection(name, scene)
        families[name] = group
        objects = Counter()
        for index, layer in enumerate(data['layers']):
            part = collection(f'{index:02d} {layer["label"]}', scene, parent=group)
            part['source-method'] = layer['method']
            part['source-layer'] = layer['id']
            base = index * treatment['spacing']
            if name == 'relief':
                base += SUBJECT_HEIGHT[data['work']].get(layer['id'], 0)
            for shape in layer['shapes']:
                key = f'{layer["id"]}:{shape["index"]}'
                z = base + shape['index'] * .00033
                editable = []
                if shape['fill'] != 'none':
                    obj = face_object(key + ' paper', shape, z, .094 if index == 0 else treatment['thickness'], treatment, part)
                    if obj:
                        editable.append(obj)
                        objects['cut-surfaces'] += 1
                    else:
                        objects['clipped-fills'] += 1
                if shape['stroke'] != 'none':
                    obj = stroke_object(key + ' ink', shape, z + .012, treatment['fold'], part)
                    if obj:
                        editable.append(obj)
                        objects['ink-curves'] += 1
                    else:
                        objects['clipped-lines'] += 1
                for obj in editable:
                    obj['source-id'] = key
                    obj['source-layer'] = layer['id']
                    obj['formula'] = shape.get('source', '')
                    obj['treatment'] = name
        statistics[name] = dict(objects)
    return families, statistics


def activate(families, name):
    for kind, group in families.items():
        group.hide_viewport = kind != name
        group.hide_render = kind != name


def point_at(obj, location, target=(0, 0, .29)):
    obj.location = location
    forward = (Vector(target) - obj.location).normalized()
    right = forward.cross(Vector((0, 1, 0))).normalized()
    up = right.cross(forward)
    obj.rotation_euler = Matrix((right, up, -forward)).transposed().to_euler()


def camera(scene, name, kind, location):
    props = bpy.data.cameras.new(name)
    props.type = kind
    props.ortho_scale = 8.9
    props.lens = 38
    obj = bpy.data.objects.new(name, props)
    scene.collection.objects.link(obj)
    point_at(obj, location)
    return obj


def area(scene, name, location, power, size, colour):
    props = bpy.data.lights.new(name, 'AREA')
    props.energy, props.shape, props.size, props.color = power, 'DISK', size, colour
    obj = bpy.data.objects.new(name, props)
    scene.collection.objects.link(obj)
    point_at(obj, location)
    return obj


def configure(scene, resolution=(608, 376), samples=8):
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 4
    scene.render.threads_mode = 'FIXED'
    scene.render.threads = 4
    scene.render.resolution_x, scene.render.resolution_y = resolution
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGB'
    scene.view_settings.view_transform = 'AgX'


def render(scene, filename):
    scene.render.filepath = str(filename)
    start = perf_counter()
    bpy.ops.render.render(write_still=bool(filename))
    return round(perf_counter() - start, 4)


def make_backdrop(scene):
    deck = collection('Display backdrop · no export', scene)
    mat = material('#263338', 'ink')
    vertices = [(-18., -18., -.22), (18., -18., -.22), (18., 18., -.22), (-18., 18., -.22)]
    mesh = bpy.data.meshes.new('Backdrop')
    mesh.from_pydata(vertices, [], [(0, 1, 2, 3)])
    mesh.materials.append(mat)
    obj = bpy.data.objects.new('Slate backdrop', mesh)
    deck.objects.link(obj)


def build_model(directory):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    source = (directory / 'geometry.json').read_bytes()
    data = json.loads(source)
    if data['schema'] != 'mathematical-paper/1' or (data['width'], data['height']) != (WIDTH, HEIGHT):
        raise ValueError('Unsupported source geometry contract')
    if any(not isfinite(value) for layer in data['layers'] for shape in layer['shapes']
           for coordinate in shape['points'] for value in coordinate):
        raise ValueError('Nonfinite source coordinate')
    for file in ['paper.blend', 'paper.glb', 'cut.png', 'stack.png', 'relief.png', 'fold.png', 'front.png', 'measurements.json']:
        if (directory / file).exists():
            raise FileExistsError(directory / file)
    scene = bpy.context.scene
    scene.name = data['title'] + ' | Paper'
    scene.unit_settings.system = 'METRIC'
    scene['Source HEAD'] = data['source']['head']
    scene['Source tree'] = data['source']['tree']
    scene['Geometry SHA-256'] = sha256(source).hexdigest()
    scene['Editable treatments'] = 'Toggle viewport and render for one of cut/stack/relief/fold.'
    scene['Coordinate transform'] = 'x=(u-380)*.01, y=(235-v)*.01; fold z=max(0,u-406)*.0032'
    bpy.data.texts.new('Formula point samples.json').write(source.decode('utf-8'))
    bpy.data.texts.new('Paper construction.json').write(json.dumps(VARIANTS, indent=2))
    families, statistics = register_geometry(scene, data)
    make_backdrop(scene)
    scene.world = bpy.data.worlds.new('Cool fill')
    scene.world.use_nodes = True
    ambient = scene.world.node_tree.nodes.get('Background')
    ambient.inputs['Color'].default_value = (.51, .60, .67, 1)
    ambient.inputs['Strength'].default_value = .33
    front = camera(scene, 'Front · fixed orthographic', 'ORTHO', (0, 0, 14))
    orbit = camera(scene, 'Paper · oblique camera', 'PERSP', (2.8, -2.2, 11.8))
    area(scene, 'Key · warm', (-4.9, 3.6, 4.9), 1100, 2.4, (1, .85, .68))
    area(scene, 'Fill · cool', (4.6, -2.4, 6.8), 215, 6.0, (.71, .84, 1))
    configure(scene)
    activate(families, 'fold')
    scene.camera = orbit
    scene.render.filepath = '//paper-'
    scene.render.fps = 12
    scene.frame_end = 36
    bpy.ops.wm.save_as_mainfile(filepath=str(directory / 'paper.blend'), compress=True)
    for obj in families['fold'].all_objects:
        obj.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(directory / 'paper.glb'), export_format='GLB', use_selection=True,
                              export_extras=True, export_cameras=False, export_lights=False, export_animations=False)
    timings = {}
    for name in ('cut', 'stack', 'relief', 'fold', 'front'):
        activate(families, name if name != 'front' else 'relief')
        scene.camera = front if name == 'front' else orbit
        timings[name] = render(scene, directory / (name + '.png'))
    report = {'version': bpy.app.version_string, 'device': 'Cycles CPU', 'threads': 4, 'samples': 8,
              'dimensions': [608, 376], 'time': datetime.now().astimezone().isoformat(), 'geometry': data['counts'],
              'treatments': VARIANTS, 'objects': statistics, 'renderSeconds': timings, 'glb': 'fold',
              'glbMaterial': 'base colour and roughness; procedural bump is specific to Blend'}
    dump(directory / 'measurements.json', report)
    print(json.dumps(report, ensure_ascii=False), flush=True)


def animate(directory):
    directory.mkdir()
    scene = bpy.context.scene
    if not scene.get('Geometry SHA-256') or not scene.camera:
        raise ValueError('Load a paper Blend before animation.')
    configure(scene, (384, 238), samples=3)
    scene.render.fps = 12
    scene.frame_start, scene.frame_end = 1, 36
    for frame, location in [(1, (0.25, -.35, 11.8)), (12, (.75, -.7, 11.9)), (24, (2.25, -1.6, 11.8)),
                            (36, (3.2, -2.15, 11.5))]:
        point_at(scene.camera, location)
        scene.camera.keyframe_insert(data_path='location', frame=frame)
        scene.camera.keyframe_insert(data_path='rotation_euler', frame=frame)
    scene.render.filepath = str(directory / 'frame-')
    start = perf_counter()
    bpy.ops.render.render(animation=True)
    dump(directory / 'measurements.json', {'device': 'Cycles CPU', 'frames': 36, 'fps': 12, 'samples': 3,
         'duration': 3, 'dimensions': [384, 238], 'seconds': round(perf_counter() - start, 4),
         'time': datetime.now().astimezone().isoformat(), 'formulaAnimation': False})


def probe(directory):
    scene = bpy.context.scene
    if not scene.get('Geometry SHA-256'):
        raise ValueError('Load a paper Blend before CPU/GPU comparison.')
    directory.mkdir()
    configure(scene, (256, 160), samples=4)
    result = {'version': bpy.app.version_string, 'dimensions': [256, 160], 'samples': 4,
              'time': datetime.now().astimezone().isoformat(), 'cpuSeconds': render(scene, directory / 'cpu.png')}
    prefs = bpy.context.preferences.addons['cycles'].preferences
    try:
        prefs.compute_device_type = 'CUDA'
        prefs.refresh_devices()
        devices = [item for item in prefs.devices if item.type == 'CUDA']
        result['devices'] = [device.name for device in devices]
        if not devices:
            result['gpu'] = 'NOT_TESTED: CUDA device not enumerated'
        else:
            for device in prefs.devices:
                device.use = device.type == 'CUDA'
            scene.cycles.device = 'GPU'
            result['gpuSeconds'] = render(scene, directory / 'gpu.png')
            result['gpu'] = 'PASS'
    except (TypeError, RuntimeError) as error:
        result['gpu'] = 'FAIL'
        result['error'] = str(error)
    dump(directory / 'measurements.json', result)


def lights(directory):
    """Keep the saved fold and camera fixed and move only the key light."""
    for kind in ('wave', 'fuji', 'frog'):
        work = directory / kind
        to = work / 'light-right.png'
        if to.exists() or (work / 'light-measurements.json').exists():
            raise FileExistsError(to)
        bpy.ops.wm.open_mainfile(filepath=str(work / 'paper.blend'), load_ui=False, use_scripts=False)
        scene = bpy.context.scene
        key = bpy.data.objects['Key · warm']
        original = tuple(key.location)
        point_at(key, (-original[0], original[1], original[2]))
        dump(work / 'light-measurements.json', {'time': datetime.now().astimezone().isoformat(),
             'geometrySha256': scene['Geometry SHA-256'], 'camera': scene.camera.name,
             'geometryVariant': 'fold', 'original': original, 'new': list(key.location),
             'seconds': render(scene, to)})


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('mode', choices=['stills', 'animate', 'probe', 'lights'])
    parser.add_argument('directory', type=lambda value: Path(value).resolve())
    parser.add_argument('--work', choices=['wave', 'fuji', 'frog'])
    args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:])
    if args.mode == 'stills':
        for kind in [args.work] if args.work else ['wave', 'fuji', 'frog']:
            build_model(args.directory / kind)
    elif args.mode == 'animate':
        animate(args.directory)
    elif args.mode == 'lights':
        lights(args.directory)
    else:
        probe(args.directory)

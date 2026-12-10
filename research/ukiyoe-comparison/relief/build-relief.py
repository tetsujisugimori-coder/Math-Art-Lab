import argparse
from datetime import datetime
from hashlib import sha256
import json
from pathlib import Path
import re
import sys
from time import perf_counter

import bpy
from mathutils import Matrix, Vector
from mathutils.geometry import tessellate_polygon


UNIT = 0.01
LAYER_SPACING = 0.034
PAPER_THICKNESS = 0.085
RELIEF_THICKNESS = 0.027
FRAME_RATE = 12
FRAME_COUNT = 36


def rgb(value):
    if value.startswith('#'):
        channels = [int(value[i:i + 2], 16) for i in (1, 3, 5)]
    else:
        channels = [int(token) for token in re.findall(r'\d+', value)]
    if len(channels) != 3 or any(not 0 <= channel <= 255 for channel in channels):
        raise ValueError(f'Invalid RGB colour {value!r}')
    linear = []
    for channel in channels:
        channel /= 255
        linear.append(channel / 12.92 if channel <= 0.04045 else ((channel + 0.055) / 1.055) ** 2.4)
    return (*linear, 1.0)


def material(value, textured):
    name = f'{"Paper" if textured else "Ink"} {value}'
    cached = bpy.data.materials.get(name)
    if cached:
        return cached
    result = bpy.data.materials.new(name)
    result.diffuse_color = rgb(value)
    result.use_nodes = True
    nodes = result.node_tree.nodes
    links = result.node_tree.links
    base = nodes.get('Principled BSDF')
    base.inputs['Base Color'].default_value = result.diffuse_color
    base.inputs['Roughness'].default_value = 0.83
    base.inputs['Specular IOR Level'].default_value = 0.19
    if textured:
        coordinates = nodes.new('ShaderNodeTexCoord')
        fiber = nodes.new('ShaderNodeTexNoise')
        fiber.inputs['Scale'].default_value = 24
        fiber.inputs['Detail'].default_value = 2
        bump = nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value = 0.19
        bump.inputs['Distance'].default_value = 0.012
        links.new(coordinates.outputs['Object'], fiber.inputs['Vector'])
        links.new(fiber.outputs['Fac'], bump.inputs['Height'])
        links.new(bump.outputs['Normal'], base.inputs['Normal'])
    return result


def unique_adjacent(points):
    result = []
    for point in points:
        if not result or abs(point[0] - result[-1][0]) + abs(point[1] - result[-1][1]) > 1e-6:
            result.append(point)
    if len(result) > 1 and abs(result[0][0] - result[-1][0]) + abs(result[0][1] - result[-1][1]) <= 1e-6:
        result.pop()
    return result


def polygon_clip(points, width, height):
    output = points
    for axis, edge, sign in [(0, 0, 1), (0, width, -1), (1, 0, 1), (1, height, -1)]:
        if not output:
            break
        clipped = []
        for previous, point in zip([output[-1], *output[:-1]], output):
            in_point = sign * (point[axis] - edge) >= 0
            in_previous = sign * (previous[axis] - edge) >= 0
            if in_point != in_previous:
                t = (edge - previous[axis]) / (point[axis] - previous[axis])
                intersection = [previous[i] + (point[i] - previous[i]) * t for i in range(2)]
                intersection[axis] = edge
                clipped.append(intersection)
            if in_point:
                clipped.append(point)
        output = clipped
    return unique_adjacent(output)


def line_clip(start, end, width, height):
    dx, dy = (end[axis] - start[axis] for axis in range(2))
    low, high = 0, 1
    for motion, distance in [(-dx, start[0]), (dx, width - start[0]), (-dy, start[1]), (dy, height - start[1])]:
        if motion == 0:
            if distance < 0:
                return None
            continue
        cut = distance / motion
        if motion < 0:
            low = max(low, cut)
        else:
            high = min(high, cut)
    if low >= high:
        return None
    return [[start[0] + dx * t, start[1] + dy * t] for t in [low, high]]


def to_xyz(point, z, width, height):
    return Vector(((point[0] - width / 2) * UNIT, (height / 2 - point[1]) * UNIT, z))


def fill_mesh(name, points, z, thickness, colour, width, height, collection):
    border = [to_xyz(point, z, width, height) for point in polygon_clip(points, width, height)]
    if len(border) < 3:
        return False
    signed_area = sum(a.x * b.y - b.x * a.y for a, b in zip(border, border[1:] + border[:1]))
    if abs(signed_area) < 1e-10:
        return False
    if signed_area < 0:
        border.reverse()
    triangles = tessellate_polygon([border])
    if not triangles:
        return False
    faces = [tuple(triangle) for triangle in triangles]
    count = len(border)
    faces += [tuple(i + count for i in reversed(face)) for face in faces.copy()]
    for i in range(count):
        following = (i + 1) % count
        faces.append((following, i, i + count, following + count))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(border + [Vector((p.x, p.y, p.z - thickness)) for p in border], [], faces)
    mesh.validate()
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(material(colour, textured=True))
    collection.objects.link(obj)
    return True


def stroke_curve(name, points, closed, z, thickness, colour, width, height, collection):
    border = unique_adjacent(points)
    if len(border) < 2:
        return False
    segments = []
    for start, end in zip(border, border[1:] + border[:1] if closed else border[1:]):
        segment = line_clip(start, end, width, height)
        if segment is None:
            continue
        if segments and segments[-1][-1] == segment[0]:
            segments[-1].append(segment[1])
        else:
            segments.append(segment)
    if not segments:
        return False
    curve = bpy.data.curves.new(name, 'CURVE')
    curve.dimensions = '3D'
    curve.bevel_depth = thickness * UNIT / 2
    curve.bevel_resolution = 1
    curve.use_fill_caps = True
    for segment in segments:
        cyclic = len(segment) > 2 and segment[0] == segment[-1]
        if cyclic:
            segment = segment[:-1]
        spline = curve.splines.new('POLY')
        spline.points.add(len(segment) - 1)
        for point, coordinate in zip(spline.points, segment):
            point.co = (*to_xyz(coordinate, z, width, height), 1)
        spline.use_cyclic_u = cyclic
    obj = bpy.data.objects.new(name, curve)
    obj.data.materials.append(material(colour, textured=False))
    collection.objects.link(obj)
    return True


def point_at(obj, location, target=(0, 0, 0.18)):
    obj.location = location
    forward = (Vector(target) - obj.location).normalized()
    right = forward.cross(Vector((0, 1, 0))).normalized()
    up = right.cross(forward)
    obj.rotation_euler = Matrix((right, up, -forward)).transposed().to_euler()


def camera(name, kind, location):
    data = bpy.data.cameras.new(name)
    data.type = kind
    data.ortho_scale = 8.1
    data.lens = 40
    obj = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(obj)
    point_at(obj, location)
    return obj


def area_light(name, location, power, size, colour):
    data = bpy.data.lights.new(name, 'AREA')
    data.energy, data.shape, data.size, data.color = power, 'DISK', size, colour
    obj = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(obj)
    point_at(obj, location)
    return obj


def configure_render(scene, dimensions, samples):
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.render.threads_mode = 'FIXED'
    scene.render.threads = 4
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 4
    scene.render.resolution_x, scene.render.resolution_y = dimensions
    scene.render.resolution_percentage = 100
    scene.render.fps = FRAME_RATE
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGB'
    scene.view_settings.view_transform = 'AgX'


def attach_sources(scene, payload, data):
    text = bpy.data.texts.new('Original formula sample data')
    text.write(payload.decode('utf-8'))
    scene['Math-Art-Lab source HEAD'] = data['source']['head']
    scene['Math-Art-Lab source tree'] = data['source']['tree']
    scene['Sample time / level'] = f"{data['settings']['time']} / {data['settings']['level']}"
    scene['Formula sample SHA-256'] = sha256(payload).hexdigest()
    scene['Model'] = 'Fixed XY paper relief. Ordered layers in Z. No fluid simulation.'


def build_scene(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    payload = path.read_bytes()
    data = json.loads(payload)
    scene = bpy.context.scene
    attach_sources(scene, payload, data)
    width, height = data['width'], data['height']
    created = 0
    for layer_index, layer in enumerate(data['layers']):
        collection = bpy.data.collections.new(f'{layer_index:02d} {layer["id"]}')
        scene.collection.children.link(collection)
        collection['Source algorithm'] = layer['method']
        z = layer_index * LAYER_SPACING
        for index, shape in enumerate(layer['shapes']):
            name = f'{layer["id"]} {index:02d}'
            depth = z + 0.0006 * index
            if shape['fill'] != 'none':
                thickness = PAPER_THICKNESS if layer_index == 0 else RELIEF_THICKNESS
                created += fill_mesh(name + ' · colour', shape['points'], depth, thickness, shape['fill'], width, height, collection)
            if shape['stroke'] != 'none':
                created += stroke_curve(name + ' · line', shape['points'], shape['closed'], depth + .004, shape['width'], shape['stroke'], width, height, collection)
    print(json.dumps({'formula_layers': len(data['layers']), 'curve_mesh_objects': created}), flush=True)

    floor = bpy.data.collections.new('Backdrop')
    scene.collection.children.link(floor)
    fill_mesh('Slate backdrop', [[0, 0], [40 * width, 0], [40 * width, 40 * height], [0, 40 * height]],
              -0.16, 0.025, '#273942', 40 * width, 40 * height, floor)
    scene.world = bpy.data.worlds.new('Dim daylight')
    scene.world.use_nodes = True
    ambient = scene.world.node_tree.nodes.get('Background')
    ambient.inputs['Color'].default_value = (0.48, 0.57, 0.69, 1)
    ambient.inputs['Strength'].default_value = 0.29
    front = camera('Orthographic · front', 'ORTHO', (0, 0, 13.5))
    orbit = camera('Perspective · orbit', 'PERSP', (0, 0, 10.8))
    for frame, position in [(1, (0, 0, 10.8)), (12, (0.72, -0.7, 10.7)), (24, (2.2, -1.65, 10.5)), (36, (3.3, -2.35, 10.2))]:
        point_at(orbit, position)
        orbit.keyframe_insert(data_path='location', frame=frame)
        orbit.keyframe_insert(data_path='rotation_euler', frame=frame)
    area_light('Key · raking left', (-4.6, 3.1, 4.5), 840, 3.2, (1, 0.81, 0.63))
    area_light('Fill · cool right', (3.6, -1.6, 6.0), 225, 5.5, (0.67, 0.85, 1))
    scene.frame_start, scene.frame_end = 1, FRAME_COUNT
    scene.camera = orbit
    scene.frame_set(1)
    configure_render(scene, (608, 376), 12)
    return front, orbit


def stills(args):
    output = args.output
    output.mkdir()
    front, orbit = build_scene(args.geometry)
    scene = bpy.context.scene
    scene.render.filepath = '//frames/wave-'
    bpy.ops.wm.save_as_mainfile(filepath=str(output / 'wave-relief.blend'), compress=True)
    measured = []
    key = bpy.data.objects['Key · raking left']
    for name, selected_camera, frame, alternate in [
        ('wave-front', front, 1, False),
        ('wave-oblique', orbit, FRAME_COUNT, False),
        ('wave-oblique-light-right', orbit, FRAME_COUNT, True),
    ]:
        if alternate:
            point_at(key, (4.6, 3.1, 4.5))
        scene.frame_set(frame)
        scene.camera = selected_camera
        scene.render.filepath = str(output / (name + '.png'))
        start = perf_counter()
        bpy.ops.render.render(write_still=True)
        measured.append({'name': name, 'elapsed_seconds': perf_counter() - start, 'camera': selected_camera.name, 'frame': frame, 'key_position': list(key.location)})
    (output / 'still-measurements.json').write_text(json.dumps({'device': 'Cycles CPU', 'threads': 4, 'samples': 12, 'measured_at': datetime.now().astimezone().isoformat(), 'stills': measured}, indent=2), encoding='utf-8')


def animation(args):
    output = args.output
    output.mkdir()
    scene = bpy.context.scene
    if not scene.get('Formula sample SHA-256'):
        raise SystemExit('Load wave-relief.blend before rendering the animation')
    configure_render(scene, (456, 282), 4)
    scene.render.filepath = str(output / 'wave-')
    start = perf_counter()
    bpy.ops.render.render(animation=True)
    settings = {'device': 'Cycles CPU', 'threads': 4, 'samples': 4, 'fps': FRAME_RATE, 'duration_seconds': FRAME_COUNT / FRAME_RATE,
                'frames': FRAME_COUNT, 'elapsed_seconds': perf_counter() - start, 'measured_at': datetime.now().astimezone().isoformat()}
    (output / 'animation-measurements.json').write_text(json.dumps(settings, indent=2), encoding='utf-8')


parser = argparse.ArgumentParser()
parser.add_argument('mode', choices=['stills', 'animation'])
parser.add_argument('output', type=lambda value: Path(value).resolve())
parser.add_argument('--geometry', type=Path)
args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:])
if args.mode == 'stills':
    if not args.geometry:
        parser.error('stills requires --geometry')
    stills(args)
else:
    animation(args)

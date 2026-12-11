"""Reopen editable Blends and import the independent delivery GLBs."""

from datetime import datetime
from hashlib import sha256
import json
from pathlib import Path
import sys

import bpy


def inventory(data):
    return {
        f'{layer["id"]}:{shape["index"]}'
        for layer in data['layers']
        for shape in layer['shapes']
    }


def validate_model(directory):
    source = (directory / 'geometry.json').read_bytes()
    data = json.loads(source)
    expected_ids = inventory(data)
    bpy.ops.wm.open_mainfile(filepath=str(directory / 'paper.blend'), load_ui=False, use_scripts=False)
    scene = bpy.context.scene
    assert scene['Source HEAD'] == data['source']['head']
    assert scene['Source tree'] == data['source']['tree']
    assert scene['Geometry SHA-256'] == sha256(source).hexdigest()
    assert json.loads(bpy.data.texts['Formula point samples.json'].as_string()) == data
    variants = {}
    for kind in ['cut', 'stack', 'relief', 'fold']:
        group = scene.collection.children[kind]
        ids = {child['source-id'] for child in group.all_objects}
        assert ids == expected_ids
        types = {child.type for child in group.all_objects}
        assert 'MESH' in types
        variants[kind] = {'parts': len(ids), 'sceneObjects': len(group.all_objects), 'editableTypes': sorted(types)}
    assert len([obj for obj in scene.objects if obj.type == 'LIGHT']) == 2
    assert len([obj for obj in scene.objects if obj.type == 'CAMERA']) == 2
    materials = len(bpy.data.materials)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(directory / 'paper.glb'))
    imported = [node for node in bpy.context.scene.objects if node.type == 'MESH']
    assert {node['source-id'] for node in imported if 'source-id' in node} == expected_ids
    assert all(node['treatment'] == 'fold' for node in imported)
    return {'blendVariants': variants, 'blendMaterials': materials, 'importedMeshes': len(imported),
            'importedSourcePaths': len(expected_ids)}


root, report = [Path(value).resolve() for value in sys.argv[sys.argv.index('--') + 1:]]
summary = {work: validate_model(root / work) for work in ('wave', 'fuji', 'frog')}
with report.open('x', encoding='utf-8') as file:
    json.dump({'blender': bpy.app.version_string, 'time': datetime.now().astimezone().isoformat(),
               'models': summary}, file, ensure_ascii=False, indent=2)
    file.write('\n')
print(json.dumps(summary, ensure_ascii=False))

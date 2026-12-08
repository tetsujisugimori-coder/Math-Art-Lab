"""Read back the saved Blender study without rendering or writing it."""
import bpy
import json
import math

curve = next(obj for obj in bpy.context.scene.objects if obj.type == "CURVE")
spline = curve.data.splines[0]
assert spline.use_cyclic_u and len(spline.points) == 720
error = max(abs(math.hypot(point.co.x, point.co.y)-1) for point in spline.points)
assert error < 7e-8
assert bpy.context.scene.render.filepath.startswith("//")
modifier = curve.modifiers[0]
assert any(node.bl_idname == "GeometryNodeCurveToMesh" for node in modifier.node_group.nodes)
evaluated = curve.evaluated_get(bpy.context.evaluated_depsgraph_get())
mesh = evaluated.to_mesh()
assert len(mesh.vertices) == 720 * 24
print(json.dumps({"file":bpy.path.basename(bpy.data.filepath),"points":len(spline.points),
                  "radiusError":error,"evaluatedVertices":len(mesh.vertices),"status":"PASS"}))

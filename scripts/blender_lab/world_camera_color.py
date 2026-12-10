"""Trusted Blender recipe: separate camera background from world lighting."""
import bpy
from mathutils import Vector
import sys
from pathlib import Path

out = Path(sys.argv[sys.argv.index("--") + 1])
s = bpy.context.scene
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32)
obj = bpy.context.object
obj.name = "Matte test sphere"
material = bpy.data.materials.new("Neutral matte")
material.use_nodes = True
bsdf = material.node_tree.nodes.get("Principled BSDF")
bsdf.inputs["Base Color"].default_value = (.48, .48, .48, 1)
bsdf.inputs["Roughness"].default_value = 1
bsdf.inputs["Specular IOR Level"].default_value = 0
obj.data.materials.append(material)
for poly in obj.data.polygons:
    poly.use_smooth = True
bpy.ops.object.camera_add(location=(0, -6, 0))
camera = bpy.context.object
camera.rotation_euler = (Vector((0, 0, 0)) - camera.location).to_track_quat("-Z", "Y").to_euler()
camera.data.type = "ORTHO"
camera.data.ortho_scale = 3.35
s.camera = camera

s.render.engine = "CYCLES"
s.cycles.device = "CPU"
s.cycles.samples = 24
s.cycles.seed = 42
s.cycles.use_adaptive_sampling = False
s.cycles.use_denoising = False
s.view_settings.view_transform = "Standard"
s.render.resolution_x = s.render.resolution_y = 320
s.render.resolution_percentage = 100
s.render.image_settings.file_format = "PNG"
s.render.image_settings.color_mode = "RGB"
s.render.film_transparent = False
s.render.threads_mode = "FIXED"
s.render.threads = 2

s.world = bpy.data.worlds.new("Camera bg separate from lighting")
s.world.use_nodes = True
tree = s.world.node_tree
tree.nodes.clear()
def node(kind, loc, label):
    n = tree.nodes.new(kind)
    n.location = loc
    n.label = label
    return n
out_node = node("ShaderNodeOutputWorld", (360, 30), "World Output")
ambient = node("ShaderNodeBackground", (-230, 20), "Neutral scene lighting")
ambient.inputs["Color"].default_value = (.28, .28, .28, 1)
camera_bg = node("ShaderNodeBackground", (-230, -135), "Camera-only background color")
camera_bg.inputs["Color"].default_value = (.025, .055, .80, 1)
ray = node("ShaderNodeLightPath", (-500, 230), "Is Camera Ray")
mix = node("ShaderNodeMixShader", (105, 30), "Ray-dependent background")
link = tree.links.new
link(ray.outputs["Is Camera Ray"], mix.inputs[0])
link(ambient.outputs[0], mix.inputs[1])
link(camera_bg.outputs[0], mix.inputs[2])
link(mix.outputs[0], out_node.inputs["Surface"])

def render(name):
    s.render.filepath = str(out / (name + ".png"))
    bpy.ops.render.render(write_still=True)

render("blue")
camera_bg.inputs["Color"].default_value = (.80, .12, .030, 1)
render("orange")
camera_bg.inputs["Color"].default_value = (.025, .055, .80, 1)
s.render.filepath = "//blue.png"
s.render.image_settings.color_mode = "RGB"
bpy.ops.wm.save_as_mainfile(filepath=str(out / "camera-background.blend"))

# Contrast condition: send the same blue background into every ray.
link(camera_bg.outputs[0], out_node.inputs["Surface"])
render("control")

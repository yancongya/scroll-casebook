"""Build a reusable shader asset; test it by appending to a separate factory scene."""
import bpy
from pathlib import Path
import json
import sys

NAME = "SCB | Toon Threshold v1"
args = sys.argv[sys.argv.index("--") + 1:]
mode, folder = args[0], Path(args[1])
asset = folder / "SCB-Toon-Threshold.blend"

def sock(tree, name, direction, kind, default=None, tip=""):
    s=tree.interface.new_socket(name=name, in_out=direction, socket_type=kind)
    if default is not None:
        s.default_value=default
    if kind=="NodeSocketFloat" and direction=="INPUT":
        s.min_value=0;s.max_value=1
    s.description=tip
    return s

def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    g=bpy.data.node_groups.new(NAME,"ShaderNodeTree")
    g.use_fake_user=True
    g.asset_mark()
    g.asset_data.description="Canvas-independent two-tone shading. Feed a grayscale map for skin and a constant mask for eyes. Share the threshold input."
    for tag in ("Toon","NPR","Shader"):
        g.asset_data.tags.new(tag)
    sock(g,"Mask","INPUT","NodeSocketFloat",.5,"0–1. Feed a Non-Color grayscale map or constant gray.")
    sock(g,"Threshold","INPUT","NodeSocketFloat",.5,"Share this value across materials. Mask above threshold is shadow.")
    sock(g,"Lit Color","INPUT","NodeSocketColor",(.9,.65,.48,1))
    sock(g,"Shadow Color","INPUT","NodeSocketColor",(.30,.10,.19,1))
    sock(g,"Surface","OUTPUT","NodeSocketShader")
    sock(g,"Shadow Mask","OUTPUT","NodeSocketFloat",tip="1 in shadow; useful for upstream compositing.")
    i=g.nodes.new("NodeGroupInput");i.location=(-400,20)
    gt=g.nodes.new("ShaderNodeMath");gt.operation="GREATER_THAN";gt.location=(-190,80);gt.label="Mask > Threshold"
    mix=g.nodes.new("ShaderNodeMixRGB");mix.location=(15,80)
    emit=g.nodes.new("ShaderNodeEmission");emit.location=(235,80)
    o=g.nodes.new("NodeGroupOutput");o.location=(430,70)
    link=g.links.new
    link(i.outputs["Mask"],gt.inputs[0]);link(i.outputs["Threshold"],gt.inputs[1])
    link(gt.outputs[0],mix.inputs[0]);link(i.outputs["Lit Color"],mix.inputs[1]);link(i.outputs["Shadow Color"],mix.inputs[2])
    link(mix.outputs[0],emit.inputs["Color"])
    link(emit.outputs[0],o.inputs["Surface"]);link(gt.outputs[0],o.inputs["Shadow Mask"])
    text=bpy.data.texts.new("READ ME · Toon Threshold")
    text.write("Use File > Append > SCB-Toon-Threshold.blend > NodeTree > SCB | Toon Threshold v1.\n"
               "In the Shader Editor add that group, then connect Surface to Material Output.\n"
               "Mask: Non-Color grayscale texture or constant. Threshold: share the same controller across materials.\n"
               "Example: face receives a grayscale mask; eye whites receive 0.58. Raise Threshold from 0.22 to 0.78.\n"
               "This is an unlit two-color shader, not an SDF generator or a physically lit node.\n")
    bpy.ops.wm.save_as_mainfile(filepath=str(asset))

def test():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    assert bpy.data.node_groups.get(NAME) is None
    with bpy.data.libraries.load(str(asset),link=False) as (src,dst):
        assert NAME in src.node_groups
        dst.node_groups=[NAME]
    g=dst.node_groups[0]
    assert g is not None and g.library is None and g.asset_data is not None
    assert not any(im.source=="FILE" for im in bpy.data.images)
    s=bpy.context.scene
    s.render.engine="CYCLES";s.cycles.device="CPU";s.cycles.samples=12
    s.cycles.seed=17;s.cycles.use_denoising=False
    s.view_settings.view_transform="Standard"
    s.render.resolution_x=300;s.render.resolution_y=300;s.render.resolution_percentage=100
    s.render.image_settings.file_format="PNG";s.render.image_settings.color_mode="RGB"
    s.render.threads_mode="FIXED";s.render.threads=2
    if s.world is None:s.world=bpy.data.worlds.new("Test")
    s.world.color=(.045,.045,.045)
    bpy.ops.object.camera_add(location=(0,0,5))
    s.camera=bpy.context.object;s.camera.data.type="ORTHO";s.camera.data.ortho_scale=3
    bpy.ops.object.light_add(type="SUN",rotation=(0,1,0))
    lamp=bpy.context.object;lamp.data.energy=5

    # Test skin and eye as unrelated materials on new geometry, without the demo .blend.
    shared=bpy.data.node_groups.new("Harness | shared value","ShaderNodeTree")
    sock(shared,"Threshold","OUTPUT","NodeSocketFloat")
    slider=shared.nodes.new("ShaderNodeValue")
    end=shared.nodes.new("NodeGroupOutput")
    shared.links.new(slider.outputs[0],end.inputs[0])
    def patch(name,y,w,h,mask):
        bpy.ops.mesh.primitive_plane_add(size=2,location=(0,y,0))
        obj=bpy.context.object;obj.name=name;obj.scale=(w,h,1)
        mat=bpy.data.materials.new(name);mat.use_nodes=True;obj.data.materials.append(mat)
        t=mat.node_tree;t.nodes.clear()
        n=t.nodes.new("ShaderNodeGroup");n.node_tree=g
        value=t.nodes.new("ShaderNodeGroup");value.node_tree=shared
        t.links.new(value.outputs["Threshold"],n.inputs["Threshold"])
        if mask is None:
            coord=t.nodes.new("ShaderNodeTexCoord")
            sep=t.nodes.new("ShaderNodeSeparateXYZ")
            t.links.new(coord.outputs["UV"],sep.inputs[0])
            t.links.new(sep.outputs["X"],n.inputs["Mask"])
        else:
            n.inputs["Mask"].default_value=mask
        o=t.nodes.new("ShaderNodeOutputMaterial")
        t.links.new(n.outputs["Surface"],o.inputs["Surface"])
    patch("Skin independent material",.52,1.1,.36,None)
    patch("Eye independent material",-.52,.57,.26,.58)
    def render(value,label):
        slider.outputs[0].default_value=value
        s.render.filepath=str(folder/(label+".png"))
        bpy.ops.render.render(write_still=True)
    for value,label in ((.22,"a"),(.5,"b"),(.78,"c")):render(value,label)
    lamp.rotation_euler=(.7,-1.3,2.0);render(.5,"lamp")
    (folder/"append.json").write_text(json.dumps({"append_asset":1,"source":"factory-empty-scene / append"}))

if mode=="build":build()
elif mode=="test":test()
else: raise ValueError("unexpected mode")

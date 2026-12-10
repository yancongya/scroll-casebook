"""Build an independent assembly model; includes no carrier or source rig."""
from pathlib import Path
import sys, bpy, math
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
C=bpy.data.collections.new('Receiver | two-joint inspection arm')
bpy.context.scene.collection.children.link(C)
def mat(n,rgb,metal=.2):
 m=bpy.data.materials.new(n);m.diffuse_color=(*rgb,1)
 m.use_nodes=True
 p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(*rgb,1);p.inputs['Metallic'].default_value=metal
 return m
blue=mat('Receiver | navy powder coat',(.055,.12,.24),.5)
steel=mat('Receiver | brushed steel',(.36,.45,.54),.64)
amber=mat('Receiver | safety amber',(.89,.38,.08),.24)
dark=mat('Receiver | gasket',(.027,.041,.06))
def own(o):
 for c in list(o.users_collection): c.objects.unlink(o)
 C.objects.link(o)
def empty(n,p,parent=None):
 o=bpy.data.objects.new(n,None);C.objects.link(o);o.parent=parent;o.location=p
 o.empty_display_type='ARROWS';o.empty_display_size=.19;return o
def mesh(n,loc,dims,parent,material, bevel=.045):
 bpy.ops.mesh.primitive_cube_add(size=1)
 o=bpy.context.object;o.name=n;own(o);o.parent=parent;o.location=loc
 for v in o.data.vertices:
  for i in range(3):v.co[i]*=dims[i]
 o.data.materials.append(material)
 b=o.modifiers.new('Machined edge','BEVEL');b.width=bevel;b.segments=3
 return o
def puck(n,p,r,depth,parent,material):
 bpy.ops.mesh.primitive_cylinder_add(vertices=48,radius=r,depth=depth)
 o=bpy.context.object;o.name=n;own(o);o.parent=parent;o.location=p;o.data.materials.append(material)
 b=o.modifiers.new('Rim','BEVEL');b.width=.022;b.segments=3
 return o
root=empty('Receiver_Root',(.17,.03,.09))
root.rotation_euler.z=math.radians(9)
a=empty('Joint_A',(.27,-1.31,0),root)
b=empty('Joint_B',(-.16,1.72,.12),a)
s=empty('Socket_Base',(-.23,-1.88,.78),root)
t=empty('Socket_Tip',(.11,1.16,.72),b)
long_tip=empty('Socket_Tip_Extended',(.11,1.45,.72),b)
mesh('Fixed pedestal',(.18,-1.51,-.12),(1.26,.91,.42),root,blue)
mesh('Fixed mounting stack',(-.23,-1.88,.28),(.43,.57,.65),root,dark)
mesh('Primary housing',(0,.73,.04),(.57,1.61,.37),a,blue)
mesh('Primary spine',(.12,.72,.22),(.19,1.32,.12),a,steel)
mesh('Distal housing',(.08,.51,.02),(.50,1.38,.36),b,blue)
mesh('Distal spine',(.10,.55,.21),(.15,1.07,.10),b,steel)
mesh('Distal mounting stack',(.11,1.16,.35),(.40,.44,.61),b,dark)
for label,o in [('A',a),('B',b)]:
 puck('Joint '+label+' · housing',(0,0,0),.39,.38,o,steel)
 puck('Joint '+label+' · collar',(0,0,.25),.26,.11,o,blue)
 puck('Joint '+label+' · witness',(0,0,.321),.124,.035,o,amber)
mesh('Offset bracket body',(.11,1.31,.54),(.34,.53,.21),b,steel)
puck('Offset bracket outer flange',(0,0,-.095),.19,.12,long_tip,amber)
for label,o in [('base',s),('tip',t)]:
 puck(label+' · flange',(0,0,-.095),.21,.11,o,amber)
 for x in (-.117,.117):
  puck(label+' · screw',(x,0,-.025),.028,.035,o,steel)
bpy.ops.wm.save_as_mainfile(filepath=str(Path(sys.argv[sys.argv.index('--')+1]).resolve()))

"""Known P6 asset adapter. Inputs are data; no script from the project is run."""
import bpy, sys, json, math
from pathlib import Path
from mathutils import Vector, Quaternion
from statistics import median

phase, work_s = sys.argv[sys.argv.index('--')+1:]
work=Path(work_s)
plan=json.loads((work/'plan.json').read_text())
roles=plan['roles']
A,B,M0,M1=[roles[k] for k in ['base_joint','distal_joint','fixed_mount','moving_mount']]
def is_under(o,p):
 while o.parent is not None:
  o=o.parent
  if o==p:return True
 return False
def local_input_check():
 a,b,m0,m1=[bpy.data.objects.get(n) for n in (A,B,M0,M1)]
 if not all((a,b,m0,m1)) or not all(o.type=='EMPTY' for o in (a,b,m0,m1)):raise ValueError('角色必须映射到存在的四个 Empty')
 if not is_under(b,a) or not is_under(m1,b) or is_under(m0,a) or m0.parent is None:
  raise ValueError('关节与挂点层级不匹配：B 属于 A，末端挂点属于 B；固定挂点不能属于 A')
 if any(o.library for o in (a,b,m0,m1)):
  raise ValueError('目标角色须为本地可编辑对象，不接受外链')
 return a,b,m0,m1
def obj(n):return bpy.data.objects[n]
def evaluated(n):return obj(n).evaluated_get(bpy.context.evaluated_depsgraph_get())
def jsonout(p,d):p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n')
def no_external():
 return (not any(d.library for d in bpy.data.user_map())
  and not any(i.source in {'FILE','MOVIE','SEQUENCE','TILED'} and not i.packed_file and i.users for i in bpy.data.images)
  and not any(x.filepath and not x.packed_file and x.users for x in bpy.data.sounds)
  and not any(x.filepath and x.users for x in bpy.data.cache_files))
def setup():
 bpy.ops.wm.open_mainfile(filepath=str(work/'target.blend'),use_scripts=False)
 if not no_external():raise ValueError('目标工程包含未打包外部依赖')
 a,b,m0,m1=local_input_check()
 required=['P6_Assembly','P6_Rig','P6_Centerline',*(f'Cover.{i:02d}' for i in range(1,21))]
 if bpy.data.collections.get('P6_Carrier') or any(bpy.data.objects.get(n) for n in required):
  raise ValueError('目标已有 P6 组件或重名对象；为防改错对象停止迁移')
 with bpy.data.libraries.load(str(work/'asset.blend'),link=False) as (src,dst):
  if 'P6_Carrier' not in src.collections:raise ValueError('未找到 P6_Carrier')
  dst.collections=['P6_Carrier']
 carrier=dst.collections[0]
 if carrier.asset_data is None:raise ValueError('组件未标记为可追加资产')
 bpy.context.scene.collection.children.link(carrier)
 rig=obj('P6_Rig')
 bpy.context.view_layer.update()
 for mount,pos_name,tan_name in [(m0,'CTRL_Start','CTRL_Tangent_Start'),(m1,'CTRL_End','CTRL_Tangent_End')]:
  p=rig.pose.bones[pos_name];q=rig.pose.bones[tan_name]
  loc=p.constraints.new('COPY_LOCATION');loc.name='Transfer · receiver socket position';loc.target=mount
  # Preserve the appending rig's neutral frame in the receiver socket frame.
  guide=bpy.data.objects.new('Transfer_Tangent_'+pos_name.removeprefix('CTRL_'),None)
  carrier.objects.link(guide);guide.parent=mount
  guide.empty_display_size=.12
  # Sockets' local Y is the intended cable tangent. Keep guide transform local
  # to model so the receiver's moving joints rotate it with the socket.
  guide.rotation_mode='QUATERNION'
  guide.rotation_quaternion=Quaternion()
  rot=q.constraints.new('COPY_ROTATION');rot.name='Transfer · receiver socket tangent';rot.target=guide
 for n in required:
  if obj(n).name not in carrier.all_objects:raise ValueError('组件成员不完整或发生命名冲突')
 if not no_external():raise ValueError('追加后的场景包含未打包依赖')
 bpy.context.scene['transfer_profile']='p6-bbone-carrier-v2'
 bpy.context.scene['transfer_roles']=json.dumps(roles,ensure_ascii=False)
 pose(plan['poses_deg']['neutral'])
 bpy.context.preferences.filepaths.save_version=0
 bpy.ops.wm.save_as_mainfile(filepath=str(work/'candidate.blend'))
def mesh(n):
 o=evaluated(n);m=o.to_mesh()
 try:return [o.matrix_world@v.co for v in m.vertices]
 finally:o.to_mesh_clear()
def pose(deg):
 a,b=obj(A),obj(B)
 for o,angle in zip((a,b),deg):
  o.rotation_mode='XYZ';o.rotation_euler.z=math.radians(angle)
 bpy.context.view_layer.update()
def measure(deg):
 pose(deg)
 p=mesh('P6_Centerline')
 s=[0.]; seg=[]
 for x,y in zip(p,p[1:]):
  di=(y-x).length
  if di>1e-9:
   seg.append((x,(y-x)/di,di,s[-1]));s.append(s[-1]+di)
 if not seg:raise ValueError('中心线没有有效长度')
 def project(v):
  best=None
  for x,dir_,length,offset in seg:
   t=max(0.,min(length,(v-x).dot(dir_)))
   d=(v-x-t*dir_).length
   if best is None or d<best[0]:best=(d,offset+t,dir_)
  return best
 arc=[]; distortion=0.; tangent=1.; max_gap=0.
 for i in range(1,21):
  name=f'Cover.{i:02d}';v=mesh(name);rest=[p.co for p in obj(name).data.vertices]
  if len(v)!=len(rest) or len(v)<3:raise ValueError('护片求值拓扑与模板不符')
  d,a,t=project(v[2]);arc.append(a);max_gap=max(max_gap,d)
  tangent=min(tangent,abs((v[0]-v[1]).normalized().dot(t)))
  for j in range(len(v)):
   distortion=max(distortion,max((abs((v[j]-v[k]).length-(rest[j]-rest[k]).length) for k in range(j)),default=0.))
 pitch=[b-a for a,b in zip(arc,arc[1:])]
 w0=evaluated(M0).matrix_world.translation;w1=evaluated(M1).matrix_world.translation
 chord=(p[-1]-p[0]).normalized()
 return {'angles_deg':deg,'span_bu':(w1-w0).length,'start_world':list(w0),'end_world':list(w1),
  'start_error_bu':(p[0]-w0).length,'end_error_bu':(p[-1]-w1).length,
  'path_length_bu':s[-1],'pitch_min_bu':min(pitch),'pitch_max_bu':max(pitch),
  'pitch_max_deviation':max(abs(i/.20-1) for i in pitch),'rigid_pairwise_error_bu':distortion,
  'cover_to_path_bu':max_gap,'tangent_dot_min':tangent,
  'lateral_bow_bu':max((v-p[0]).cross(chord).length for v in p)}
def verify():
 assert not (work/'asset.blend').exists() and not (work/'target.blend').exists()
 bpy.ops.wm.open_mainfile(filepath=str(work/'candidate.blend'),use_scripts=False)
 local_input_check()
 r={n:measure(v) for n,v in plan['poses_deg'].items()};steps=plan['interpolation_steps']
 for n,angles in plan['poses_deg'].items():
  if n=='neutral':continue
  neutral=plan['poses_deg']['neutral']
  for i in range(1,steps):
   r[f'{n}.step{i}']=measure([x+(y-x)*i/steps for x,y in zip(neutral,angles)])
 rows=list(r.values()); start=r['neutral']['end_world']
 tests={
 'reopened_without_source_or_external_links':no_external(),
 'fixed_and_moving_mount_true':max(max(p['start_error_bu'],p['end_error_bu']) for p in rows)<=1e-5
    and max((Vector(p['end_world'])-Vector(start)).length for p in rows)>.1
    and max((Vector(p['start_world'])-Vector(r['neutral']['start_world'])).length for p in rows)<1e-6,
 'arc_length_within_asset_envelope':all(3.4<=p['path_length_bu']<4.4 for p in rows),
 'pitch_matches_nominal_and_cover_cap':all(p['pitch_min_bu']>0 and p['pitch_max_bu']<.22 and p['pitch_max_deviation']<=.15 for p in rows),
 'rigid_links_follow_evaluated_path':all(p['rigid_pairwise_error_bu']<1e-5 and p['cover_to_path_bu']<1e-4 and p['tangent_dot_min']>.999 for p in rows),
 'bends_visible_on_both_sides':all(r[k]['lateral_bow_bu']>.08 for k in ('bend_left','bend_right')) and
   (r['bend_left']['end_world'][0]-start[0])*(r['bend_right']['end_world'][0]-start[0])<0
 }
 jsonout(work/'measurements.json',{'passed':all(tests.values()),'checks':tests,'samples':r,
    'blender':bpy.app.version_string,'limitations':'Planar Z-axis fixture; samples only. No claim of collision-free travel, physical load, or arbitrary rig compatibility.'})
def preview():
 bpy.ops.wm.open_mainfile(filepath=str(work/'candidate.blend'),use_scripts=False)
 scene=bpy.context.scene
 scene.render.engine='CYCLES';scene.cycles.device='CPU';scene.cycles.samples=24;scene.cycles.use_denoising=True
 scene.render.resolution_x=720;scene.render.resolution_y=640;scene.render.resolution_percentage=100
 scene.render.image_settings.file_format='PNG'
 scene.world=bpy.data.worlds.new('Preview lab')
 scene.world.use_nodes=True;scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.42,.50,.62,1)
 scene.world.node_tree.nodes['Background'].inputs[1].default_value=.36
 bpy.ops.object.camera_add(location=(5.9,-1.2,8.5))
 camera=bpy.context.object;camera.rotation_euler=(Vector((.1,0,.1))-camera.location).to_track_quat('-Z','Y').to_euler()
 camera.data.type='ORTHO';camera.data.ortho_scale=5.75;scene.camera=camera
 for position,power,diameter in [((2,-2,5),650,4.4),((-3,-1,3),435,3.1),((1,4,3),730,3.9)]:
  bpy.ops.object.light_add(type='AREA',location=position)
  o=bpy.context.object;o.rotation_euler=(-Vector(position)).to_track_quat('-Z','Y').to_euler()
  o.data.energy=power;o.data.shape='DISK';o.data.size=diameter
 bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.39))
 plane=bpy.context.object
 m=bpy.data.materials.new('Temporary matte backdrop');m.use_nodes=True
 m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(.17,.22,.29,1)
 plane.data.materials.append(m)
 for name in ('neutral','boundary_left','boundary_right'):
  pose(plan['poses_deg'][name]);scene.render.filepath=str(work/(name+'.png'));bpy.ops.render.render(write_still=True)
if phase=='build':setup()
elif phase=='verify':verify()
elif phase=='preview':preview()
else:raise ValueError('unexpected phase')

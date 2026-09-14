"""Export individually named source parts as batched geometry for exploded views.

Run against source Startup.blend, not the merged atlas. No mesh fracture or
synthetic anatomy: every part retains a source object name and original position.
The normal detailed GLB and editable Human_Atlas.blend are not changed.
"""
import ast, bpy, json, os, numpy as np
from collections import defaultdict
ROOT=os.path.dirname(os.path.abspath(__file__))
DEST=os.path.abspath(os.path.join(ROOT,'../web/anatomy/assets'))
tree=ast.parse(open(os.path.join(ROOT,'build_atlas.py'),encoding='utf8').read())
classify_node=next(n for n in tree.body if isinstance(n,ast.FunctionDef) and n.name=='classify')
exec(compile(ast.Module(body=[classify_node],type_ignores=[]),'classification','exec'))
original=list(bpy.data.objects)
selected=[(o,classify(o)) for o in original if classify(o)]
scene=bpy.data.scenes.new('Source parts export');bpy.context.window.scene=scene
copies=[]
for o,info in selected:
    cp=o.copy();cp.data=o.data.copy();cp.animation_data_clear()
    world=o.matrix_world.copy();cp.parent=None;cp.matrix_world=world
    cp.hide_viewport=False;cp.hide_render=False
    for mod in list(cp.modifiers):
        if mod.type in {'SUBSURF','MULTIRES','SOLIDIFY','MASK','ARMATURE','SHRINKWRAP'}:cp.modifiers.remove(mod)
    if cp.type=='CURVE':
        cp.data.resolution_u=4;cp.data.bevel_resolution=1
        if cp.data.bevel_object:
            cp.data.bevel_mode='ROUND';cp.data.bevel_object=None
            if cp.data.bevel_depth==0:cp.data.bevel_depth=.001
    elif len(cp.data.polygons)>300:
        mod=cp.modifiers.new('Exploded view LOD','DECIMATE');mod.ratio=.32
    scene.collection.objects.link(cp);cp.hide_set(False)
    copies.append((cp,info,o.name))
print('SOURCE PARTS',len(copies),flush=True)
bpy.context.view_layer.update();deps=bpy.context.evaluated_depsgraph_get()
groups=defaultdict(lambda:{'p':[],'n':[],'i':[],'parts':[],'vertices':0})
skipped=[]
for ordinal,(cp,info,name) in enumerate(copies):
    mesh=bpy.data.meshes.new_from_object(cp.evaluated_get(deps),depsgraph=deps)
    mesh.transform(cp.matrix_world);mesh.validate();mesh.update();mesh.calc_loop_triangles()
    if not len(mesh.loop_triangles):skipped.append(name);continue
    p=np.empty(len(mesh.vertices)*3,dtype='<f4');mesh.vertices.foreach_get('co',p);p=p.reshape(-1,3)
    n=np.empty(len(mesh.vertices)*3,dtype='<f4');mesh.vertices.foreach_get('normal',n);n=n.reshape(-1,3)
    # Blender Z-up -> Three.js Y-up, matching the existing GLB exporter.
    p=p[:,[0,2,1]].copy();p[:,2]*=-1
    n=n[:,[0,2,1]].copy();n[:,2]*=-1
    ix=np.empty(len(mesh.loop_triangles)*3,dtype='<u4');mesh.loop_triangles.foreach_get('vertices',ix)
    g=groups[info[0]];start=g['vertices'];g['vertices']+=len(p)
    center=(p.min(axis=0)+p.max(axis=0))/2
    g['parts'].append({'name':name,'group':info[1],'start':start,'count':len(p),'center':center.tolist(),'bounds':[p.min(axis=0).tolist(),p.max(axis=0).tolist()]})
    g['p'].append(p);g['n'].append(n);g['i'].append(ix+start)
    bpy.data.meshes.remove(mesh)
    if ordinal%250==0:print('EXPORTED',ordinal,name,flush=True)
manifest={'version':1,'source':'Z-Anatomy','sourceObjects':len(selected),'partCount':sum(len(g['parts']) for g in groups.values()),'skipped':skipped,'groups':[]}
offset=0
with open(os.path.join(DEST,'anatomical-parts.bin'),'wb') as f:
    for system,g in groups.items():
        record={'system':system,'parts':g['parts']}
        for key,dtype in [('p','<f4'),('n','<f4'),('i','<u4')]:
            array=np.concatenate(g[key]).astype(dtype).ravel();f.write(array.tobytes())
            record[key]={'offset':offset,'count':len(array)};offset+=array.nbytes
        manifest['groups'].append(record)
manifest['bytes']=offset
with open(os.path.join(DEST,'anatomical-parts.json'),'w',encoding='utf8') as f:json.dump(manifest,f,ensure_ascii=False,separators=(',',':'))
print('DONE',manifest['partCount'],'parts',offset,'bytes',flush=True)

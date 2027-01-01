import bpy, math, os, sys, random
from mathutils import Vector
from math import radians
from collections import Counter

OUT=os.path.dirname(os.path.abspath(__file__))
bpy.ops.wm.read_factory_settings(use_empty=True)
verts=[]; faces=[]; cols=[]
def rgb(hexval):
    s=hexval.lstrip('#')
    def lin(c):
        x=int(c,16)/255
        return x/12.92 if x<=0.04045 else ((x+.055)/1.055)**2.4
    return tuple(lin(s[i:i+2]) for i in (0,2,4))+(1,)
def mesh(v,f,c):
    n=len(verts); verts.extend(v)
    faces.extend(tuple(n+i for i in p) for p in f)
    cols.extend([rgb(c)]*len(f))
def box(x,y,z,w,d,h,c,rx=0,ry=0,rz=0):
    v=[Vector((a*w/2,b*d/2,k*h/2)) for a,b,k in [(-1,-1,-1),(1,-1,-1),(1,1,-1),(-1,1,-1),(-1,-1,1),(1,-1,1),(1,1,1),(-1,1,1)]]
    from mathutils import Euler
    R=Euler((rx,ry,rz)).to_matrix()
    v=[tuple(R@p+Vector((x,y,z))) for p in v]
    mesh(v,[(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],c)
def beam(a,b,thick,c,depth=None):
    a,b=Vector(a),Vector(b); v=b-a; p=(a+b)/2
    q=Vector((0,0,1)).rotation_difference(v.normalized()).to_euler()
    box(*p,thick,depth or thick,v.length,c,*q)
def roof(x,y,z,w,d,rise,c):
    v=[(x-w/2,y-d/2,z),(x+w/2,y-d/2,z),(x+w/2,y+d/2,z),(x-w/2,y+d/2,z),(x-w/2,y,z+rise),(x+w/2,y,z+rise)]
    mesh(v,[(3,2,1,0),(0,4,3),(1,2,5),(0,1,5,4),(4,5,2,3)],c)
def text(s,x,y,z,size,c,maxwidth=3.1):
    font=bpy.data.curves.new('SignFont','FONT')
    font.body=s; font.align_x='CENTER';font.align_y='CENTER';font.size=size
    font.resolution_u=3
    fp='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
    if os.path.exists(fp):font.font=bpy.data.fonts.load(fp,check_existing=True)
    obj=bpy.data.objects.new('Temporary sign',font);bpy.context.collection.objects.link(obj)
    obj.rotation_euler=(math.pi/2,0,0);obj.location=(x,y,z)
    bpy.context.view_layer.update()
    if obj.dimensions.x>maxwidth: obj.scale*=maxwidth/obj.dimensions.x
    bpy.context.view_layer.update()
    dg=bpy.context.evaluated_depsgraph_get(); ev=obj.evaluated_get(dg); m=ev.to_mesh()
    m.calc_loop_triangles()
    vv=[tuple(obj.matrix_world@v.co) for v in m.vertices]; ff=[tuple(t.vertices) for t in m.loop_triangles]
    mesh(vv,ff,c);ev.to_mesh_clear();bpy.data.objects.remove(obj,do_unlink=True)

# Approximate metre-scale modular shop house. Front is -Y (glTF +Z).
ochre='#D6A65D'; amber='#E6BF7D'; deep='#B9854E'; cream='#F3D79E'; trim='#FFF0C9'; teal='#346F69'; teal_l='#548C7F'; green='#285B55'; ink='#31434A'; shade='#72675C'; dark='#50423C'; glass='#4C696D'; terracotta='#A9513E'; tile='#C56D52'; concrete='#A89C86'; red='#AF4138'
# Ground and single main shell; center footprint at 0
box(0,-.02,.11,3.92,5.32,.22,concrete)
box(0,.12,3.83,3.62,4.82,7.24,ochre)
# Side wall on the right, two strip levels
box(1.815,.15,3.85,.035,4.76,7.20,deep)
for z in [2.65,5.0,7.35]:
    box(0,.12,z,3.80,4.96,.14,cream)
# Front columns and bands
for x in [-1.69,1.69]:
    box(x,-2.34,3.76,.22,.21,7.00,cream)
for z in [2.72,5.06,7.30]:
    box(0,-2.40,z,3.60,.25,.18,trim)
# Ground store inset, entrance, grill and display shutters
box(0,-2.425,1.19,3.15,.08,2.06,dark)
box(-.68,-2.49,1.25,1.56,.055,1.94,glass)
for x in [-1.43,-.68,.08]:
    box(x,-2.54,1.25,.065,.08,1.97,teal)
for z in [.32,1.42,2.22]:
    box(-.68,-2.54,z,1.58,.08,.06,teal)
# Subtle colored pane panels, reflection strips
box(-.68,-2.55,.80,1.42,.045,.86,'#688783')
box(-.68,-2.57,.35,1.44,.04,.18,green)
box(-1.17,-2.575,1.74,.08,.015,.72,'#9AADA0',ry=radians(-14))
box(.90,-2.48,1.29,1.43,.055,1.91,teal)
for z in [.43,.70,.97,1.24,1.51,1.78,2.05]:
    box(.90,-2.53,z,1.37,.045,.029,green)
box(.13,-2.57,1.15,.09,.05,.19,cream)
box(0,-2.63,.20,3.30,.53,.10,shade)
# Sign & striped fabric look
box(0,-2.55,2.33,3.23,.15,.60,red)
box(0,-2.636,2.33,3.05,.027,.47,'#F2CC84')
box(0,-2.654,2.33,2.96,.018,.40,red)
text('PHỞ BÒ',0,-2.675,2.34,.35,trim)
# Slim awning with sloping roof and valance stripes
box(0,-2.91,1.99,3.36,.86,.09,red,rx=radians(12))
for i in range(8):
    xx=-1.47+i*.42
    box(xx,-2.915,2.044,.21,.845,.025,cream,rx=radians(12))
    box(xx,-3.348,1.89,.21,.04,.16,cream)
box(0,-3.32,1.90,3.35,.06,.19,red)
# Apply valance strips in front
for i in range(8):
    box(-1.47+i*.42,-3.356,1.90,.21,.016,.18,cream)

# Upper floor windows with shutters and balconies. Gold trim, teal doors.
for z in [3.83,6.11]:
    for x in [-.88,.88]:
        box(x,-2.41,z,.99,.10,1.63,cream)
        box(x,-2.47,z,.83,.07,1.46,green)
        box(x,-2.515,z+.25,.63,.06,.83,glass)
        for k in [-1,1]:
            xx=x+k*.32
            box(xx,-2.55,z,.30,.07,1.39,teal_l)
            for zz in [z-.50,z-.27,z-.04,z+.19,z+.42]:
                box(xx,-2.592,zz,.25,.02,.025,green)
        box(x,-2.58,z-.74,1.01,.16,.10,trim)
    # balcony base and railing with distinct vertical geometry
    bz=z-.91
    box(0,-2.69,bz,3.27,.79,.19,cream)
    box(0,-2.70,bz-.115,3.05,.62,.065,deep)
    for xx in [-1.55,-.78,0,.78,1.55]:
        box(xx,-3.05,bz+.45,.06,.065,.85,teal)
    for xx in [i*.25 for i in range(-6,7) if i not in (0,)]:
        box(xx,-3.05,bz+.43,.025,.04,.70,green)
    box(0,-3.05,bz+.85,3.18,.085,.075,teal)
    box(0,-3.05,bz+.2,3.18,.058,.035,green)
    for k in [-1,1]:
        box(k*1.55,-2.75,bz+.85,.07,.67,.07,teal)
        box(k*1.55,-2.75,bz+.21,.04,.67,.035,green)
        box(k*1.55,-2.49,bz+.43,.045,.045,.70,green)
# A laundry set over upper balcony front rail, with individual muted fabrics
for xx,ww,hh,c in [(-1.14,.38,.40,'#CCD4C8'),(-.69,.36,.50,'#4B6F91'),(-.25,.31,.38,'#DB8F64')]:
    box(xx,-3.09,6.07,ww,.038,hh,c,rx=radians(3))
# Side ventilation inset and window
for yy,z in [(.30,4.52),(.30,6.49)]:
    box(1.86,yy,z,.10,.85,.48,cream)
    box(1.923,yy,z,.05,.75,.36,green)
    for dz in [-.11,0,.11]:
        box(1.96,yy,z+dz,.03,.69,.028,teal)
# Rooftop slab, parapets around a tiny service room and tile roof
box(0,.10,7.53,3.86,5.04,.22,cream)
for x in [-1.82,1.82]:
    box(x,.10,7.76,.15,4.80,.40,ochre);box(x,.10,7.99,.23,4.86,.07,trim)
for y in [-2.30,2.50]:
    box(0,y,7.76,3.50,.15,.40,ochre);box(0,y,7.99,3.73,.23,.07,trim)
box(.52,1.21,8.22,2.02,2.26,1.18,amber)
roof(.52,1.21,8.84,2.24,2.57,.48,terracotta)
# roof tile ridges
for yy in [-.94,-.72,-.50,-.28,-.06,.16,.38,.60,.82,1.04]:
    y=1.21+yy
    zz=8.84+.48*(1-abs(yy)/1.285)+.022
    box(.52,y,zz,2.27,.065,.055,tile,rx=(radians(20) if yy<0 else radians(-20)))
box(.52,1.21,9.34,2.31,.09,.08,terracotta)
# AC box and drain pipe on side, with vent bars
box(1.94,-1.32,4.05,.28,.76,.48,'#CEC5B0')
for dz in [-.13,-.06,.01,.08,.15]:
    box(2.09,-1.32,4.05+dz,.018,.62,.025,shade)
box(1.94,-2.20,3.66,.058,.065,6.62,shade)
# Painted plaster patch geometry as varied rectangles in facade only side.
random.seed(9)
for i in range(12):
    yy=random.uniform(-1.9,1.9); zz=random.choice([.47,2.95,5.35])+random.uniform(-.11,.15)
    box(1.839,yy,zz,.005,random.uniform(.12,.42),random.uniform(.08,.18),'#C49259')
# Bench and small potted plant on ground by store, in same footprint
box(-1.35,-2.80,.47,.68,.32,.10,teal_l)
for x in [-1.60,-1.10]:box(x,-2.80,.28,.075,.22,.32,green)
# Mesh paint via per-corner vertex color; one material, no textures
m=bpy.data.meshes.new('SaigonHouseGeometry');m.from_pydata(verts,[],faces);m.update()
vc=m.color_attributes.new(name='Color',type='BYTE_COLOR',domain='CORNER')
for p,c in zip(m.polygons,cols):
    for idx in p.loop_indices:vc.data[idx].color=c
mat=bpy.data.materials.new('SaigonPaint');mat.use_nodes=True
bs=mat.node_tree.nodes.get('Principled BSDF')
vcol=mat.node_tree.nodes.new('ShaderNodeVertexColor');vcol.layer_name='Color'
mat.node_tree.links.new(vcol.outputs['Color'],bs.inputs['Base Color'])
bs.inputs['Roughness'].default_value=.92
obj=bpy.data.objects.new('SAN_PHUI_SaigonHouse_01',m);bpy.context.collection.objects.link(obj);obj.data.materials.append(mat)
obj['units']='metres';obj['front']='glTF +Z';obj['category']='environment'
bpy.context.view_layer.objects.active=obj;obj.select_set(True)
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT,'SAN_PHUI_SaigonHouse_01.glb'),export_format='GLB',use_selection=True,export_texcoords=False,export_normals=True,export_materials='EXPORT')
m.calc_loop_triangles(); print('STATS vertices=',len(m.vertices),'triangles=',len(m.loop_triangles),'materials=',len(obj.data.materials),flush=True)

# Preview rendering, not part of GLB
scene=bpy.context.scene
scene.render.engine='CYCLES'; scene.cycles.samples=32; scene.cycles.use_denoising=False
scene.render.resolution_x=900;scene.render.resolution_y=1000;scene.render.resolution_percentage=100
scene.world=bpy.data.worlds.new('StudioWorld');scene.world.use_nodes=True
scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.58,.66,.78,1)
scene.world.node_tree.nodes['Background'].inputs[1].default_value=.4
scene.view_settings.view_transform='AgX'
def area(name,location,power,size,target):
    l=bpy.data.lights.new(name,'AREA');l.energy=power;l.shape='DISK';l.size=size
    o=bpy.data.objects.new(name,l);scene.collection.objects.link(o);o.location=location
    o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
area('Key',(-6,-8,13),2200,8,(0,0,4))
area('Fill',(7,-2,9),1250,7,(0,0,4));area('Rim',(1,7,11),1700,6,(0,0,4))
bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.015));floor=bpy.context.object;floor.name='Preview floor'
fmat=bpy.data.materials.new('PreviewFloor');fmat.diffuse_color=(.38,.43,.46,1);floor.data.materials.append(fmat)
cam_data=bpy.data.cameras.new('PreviewCamera');cam=bpy.data.objects.new('PreviewCamera',cam_data);scene.collection.objects.link(cam);scene.camera=cam;cam_data.type='ORTHO';cam_data.ortho_scale=12.2
def view(name,loc,goal):
    cam.location=loc;cam.rotation_euler=(Vector(goal)-cam.location).to_track_quat('-Z','Y').to_euler()
    scene.render.filepath=os.path.join(OUT,name)
    bpy.ops.render.render(write_still=True)
view('SAN_PHUI_SaigonHouse_01_Preview.png',(13,-19,11),(0,-.25,4.6))

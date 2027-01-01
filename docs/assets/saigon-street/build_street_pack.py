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

# Original procedural street kit. Metres, -Y is the front in Blender; +Z after GLB export.
cream='#F1DFC0'; trim='#FFF0CD'; ink='#303C40'; wood='#835B43'; teal='#286E67'; sea='#82ACA0'
brick='#B75842'; dark='#3D514F'; steel='#818E8C'; concrete='#B7ABA0'; glass='#3D6063'
green='#52794C'; lilac='#8D8799'; peach='#CF906D'; blue='#577C9E'

def frustum(x,y,z,rb,rt,h,c,n=10):
    a=[2*math.pi*i/n for i in range(n)]
    v=[(x+r*math.cos(t),y+r*math.sin(t),z+q) for r,q in [(rb,-h/2),(rt,h/2)] for t in a]
    f=[tuple(range(n-1,-1,-1)),tuple(range(n,n*2))]
    f += [(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]
    mesh(v,f,c)

def ring(x,y,z,R,r,depth,c,n=12,axis='z'):
    # Hollow cylinder; no visible cap across the tyre or cup rim.
    def p(rad,theta,t):
        u=rad*math.cos(theta);v=rad*math.sin(theta)
        return (x+u,y+t,z+v) if axis=='y' else (x+u,y+v,z+t)
    v=[p(rad,2*math.pi*i/n,t) for t,rad in [(-depth/2,R),(-depth/2,r),(depth/2,R),(depth/2,r)] for i in range(n)]
    f=[]
    for i in range(n):
        j=(i+1)%n
        f.extend([(i,j,n+j,n+i),(i,2*n+i,2*n+j,j),(n+i,n+j,3*n+j,3*n+i),(2*n+i,3*n+i,3*n+j,2*n+j)])
    mesh(v,f,c)

def leaf(a,b,w,c):
    a,b=Vector(a),Vector(b); mid=(a+b)/2+Vector((0,0,w*.2))
    d=(b-a).cross(Vector((0,0,1))).normalized()*w/2
    v=[tuple(a),tuple(mid+d),tuple(b),tuple(mid-d),tuple(mid+Vector((0,0,.035)))]
    mesh(v,[(0,1,4),(1,2,4),(2,3,4),(3,0,4),(3,2,1,0)],c)

def plant(x,y,z=0,s=1):
    frustum(x,y,z+.20*s,.23*s,.33*s,.4*s,brick,9)
    frustum(x,y,z+.388*s,.295*s,.295*s,.025*s,'#635643',9)
    for i in range(6):
        a=i*math.pi/3+.2; h=(.65 if i%2 else .82)*s
        q=(x+math.cos(a)*.37*s,y+math.sin(a)*.36*s,z+.4*s+h)
        a0=(x,y,z+.38*s); stem=(x+math.cos(a)*.11*s,y+math.sin(a)*.11*s,z+.62*s)
        beam(a0,stem,.035*s,green);leaf(stem,q,.35*s,['#517B4E','#69965D','#3C7350'][i%3])

def window(x,y,z,w,h,walltrim=trim,shutters=False):
    box(x,y,z,w+.20,.10,h+.20,walltrim)
    box(x,y-.07,z,w,.07,h,dark)
    box(x,y-.12,z,w-.10,.028,h-.12,glass)
    for xx in [x-w/2+.06,x,x+w/2-.06]: box(xx,y-.155,z,.055,.04,h,teal)
    for zz in [z-h/2+.06,z+.10,z+h/2-.06]: box(x,y-.165,zz,w,.04,.045,teal)
    box(x-w*.22,y-.145,z+h*.24,w*.10,.012,h*.34,'#779C95',ry=radians(-18))
    box(x,y-.10,z-h/2-.12,w+.28,.24,.10,walltrim)
    if shutters:
        for sign in [-1,1]:
            sx=x+sign*(w/2+.22)
            box(sx,y-.08,z,.39,.085,h,sea,rz=radians(8*sign))
            for j in range(5):box(sx,y-.14,z-h*.36+j*h*.18,.33,.035,.032,teal)

def awning(x,y,z,w,depth,colors):
    # Curved fabric profile, continuous lit top rather than stacked slabs.
    steps=[(0,.20),(.28,.18),(.60,.08),(1,-.08)]
    n=10
    for i in range(n):
        a=x-w/2+i*w/n;b=a+w/n
        v=[(u,y-t*depth,z+h) for t,h in steps for u in (a,b)]
        f=[(k,k+2,k+3,k+1) for k in range(0,6,2)]
        mesh(v,f,colors[i%len(colors)])
        # short rounded scallop valance; flat colored geometry facing street.
        m=(a+b)/2;z0=z-.08
        mesh([(a,y-depth,z0),(b,y-depth,z0),(b,y-depth,z0-.10),(m,y-depth,z0-.17),(a,y-depth,z0-.10)],[(0,1,2,3,4)],colors[i%len(colors)])
    beam((x-w/2,y-depth,z-.07),(x+w/2,y-depth,z-.07),.045,dark)
    for off in [-w*.42,w*.42]:beam((x+off,y,z-.30),(x+off,y-depth,z-.09),.045,dark)

def stool(x,y,c):
    frustum(x,y,.42,.21,.22,.07,c,10)
    for sx in [-1,1]:
        for sy in [-1,1]:
            beam((x+sx*.12,y+sy*.12,.38),(x+sx*.17,y+sy*.17,.055),.052,c)
    for sx in [-1,1]:beam((x+sx*.15,y-.15,.19),(x+sx*.15,y+.15,.19),.025,c)

def make_model(name):
    global verts,faces,cols
    m=bpy.data.meshes.new(name+'Geometry');m.from_pydata(verts,[],faces);m.update()
    vc=m.color_attributes.new(name='Color',type='BYTE_COLOR',domain='CORNER')
    for p,c in zip(m.polygons,cols):
        for i in p.loop_indices:vc.data[i].color=c
    mat=bpy.data.materials.new(name+'Paint');mat.use_nodes=True
    bs=mat.node_tree.nodes.get('Principled BSDF');bs.inputs['Roughness'].default_value=.91
    vcol=mat.node_tree.nodes.new('ShaderNodeVertexColor');vcol.layer_name='Color';mat.node_tree.links.new(vcol.outputs['Color'],bs.inputs['Base Color'])
    obj=bpy.data.objects.new(name,m);bpy.context.collection.objects.link(obj);obj.data.materials.append(mat)
    obj['units']='metres';obj['front']='glTF +Z';obj['category']='environment'
    bpy.ops.object.select_all(action='DESELECT');obj.select_set(True);bpy.context.view_layer.objects.active=obj
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT,name+'.glb'),export_format='GLB',use_selection=True,export_texcoords=False,export_normals=True,export_materials='EXPORT')
    m.calc_loop_triangles();print(f'STATS {name} vertices={len(m.vertices)} triangles={len(m.loop_triangles)} materials={len(obj.data.materials)}',flush=True)
    verts=[];faces=[];cols=[]
    return obj

# 02: Two-floor cafe. Different silhouette from the narrow Pho house; balcony occupies only one bay.
# The ground shop recedes behind its awning instead of being a solid front wall.
box(0,-.30,.10,5.22,5.64,.20,concrete)
box(0,1.9,1.52,4.92,.28,2.68,'#92AFA0')
for side in [-1,1]:box(side*2.32,.0,1.52,.34,4.42,2.68,'#93B6A2')
box(0,.05,4.15,4.95,4.46,2.88,'#B6C9AB')
box(0,.05,2.92,5.13,4.60,.20,cream)
box(0,.05,5.64,5.14,4.62,.22,cream)
# Side wall colour, narrow raised accent panels
box(2.48,.24,4.20,.025,3.85,2.60,'#A7BDA2')
for x in [-2.37,2.37]: box(x,-2.20,4.24,.16,.13,2.54,cream)
# Fully inset ground cafe opening with window bay on left and service counter on right
box(-1.18,-2.02,1.39,1.76,.095,2.30,teal)
box(-1.18,-2.09,1.56,1.56,.035,1.65,glass)
for x in [-1.95,-1.18,-.40]:box(x,-2.14,1.56,.055,.07,1.70,cream)
for z in [.74,1.50,2.36]:box(-1.18,-2.15,z,1.60,.07,.055,cream)
box(-1.18,-2.13,.44,1.64,.05,.48,sea)
# Interior dark counter and shelf; no heavy transparent materials
box(.90,-1.42,.68,1.81,.69,1.10,wood)
box(.90,-1.42,1.25,2.00,.82,.13,cream)
for z in [1.54,2.02]:
    box(1.10,-.24,z,1.45,.32,.09,wood)
    for i in range(4): frustum(.56+i*.34,-.28,z+.145,.07,.10,.21,['#CEDDC8','#DDD0A8','#C58B55','#9AB7AE'][i],8)
# Brass/wood shop sign, letter forms cut from geometry
box(0,-2.30,2.68,4.82,.20,.54,wood)
box(0,-2.413,2.68,4.58,.025,.42,'#E2BF79')
box(0,-2.43,2.68,4.49,.017,.35,wood)
text('CÀ PHÊ',-.53,-2.45,2.68,.30,trim,2.7)
text('TRÀ ĐÁ',1.46,-2.45,2.69,.185,'#EAD6AE',1.25)
awning(0,-2.36,2.31,4.80,1.02,[teal,cream])
# Upper floor, two differently-sized windows and a balcony over the left
window(-1.08,-2.24,4.24,1.17,1.55,cream,True)
window(1.18,-2.24,4.22,1.37,1.04,cream,False)
# Wall-backed arched lintel band on right (faceted but curved profile)
for i in range(8):
    a=math.pi*i/8;b=math.pi*(i+1)/8
    cx=1.18;cz=4.74;R=.77
    beam((cx+R*math.cos(a),-2.34,cz+R*.33*math.sin(a)),(cx+R*math.cos(b),-2.34,cz+R*.33*math.sin(b)),.075,cream)
# Balcony has low parapet and rail, plant/laundry, asymmetric width
box(-1.1,-2.56,3.26,2.48,.78,.18,cream)
for x in [-2.26,-1.65,-1.08,-.49,.06]:box(x,-2.90,3.73,.055,.055,.80,teal)
for x in [-2.08,-1.86,-1.45,-1.23,-.86,-.67,-.29]:box(x,-2.90,3.73,.027,.032,.62,teal)
box(-1.10,-2.90,4.11,2.45,.08,.08,teal)
box(-1.10,-2.90,3.45,2.45,.05,.07,teal)
plant(-1.95,-2.63,3.38,.62)
box(-.53,-2.94,3.85,.34,.05,.47,'#DB936E',rx=radians(4))
# Flat rooftop / partial slanted terracotta canopy and characteristic water tank
for x in [-2.43,2.43]:box(x,0,5.87,.15,4.20,.34,'#C6CEB6')
for y in [-2.18,2.18]:box(0,y,5.87,4.77,.15,.34,'#C6CEB6')
box(-1.04,1.18,5.99,2.35,1.71,.12,cream)
roof(-1.04,1.18,6.06,2.56,1.91,.43,brick)
for i in range(7):
    yy=-.84+i*.28
    zz=6.06+.43*(1-abs(yy)/.955)+.02
    box(-1.04,1.18+yy,zz,2.58,.055,.045,'#C97455')
box(1.12,1.2,6.02,.70,.67,.18,steel)
frustum(1.12,1.2,6.50,.44,.44,.82,'#A0B3B7',12)
frustum(1.12,1.2,6.94,.44,.30,.10,steel,12)
for z in [6.25,6.72]:frustum(1.12,1.2,z,.452,.452,.045,steel,12)
# Cafe life: a low round plastic table, stool trio, two iced drinks and potted greenery
frustum(-1.10,-3.32,.63,.51,.50,.095,'#D7A94F',12)
frustum(-1.10,-3.32,.31,.18,.12,.54,'#9B7443',8)
frustum(-1.10,-3.32,.07,.32,.29,.10,'#D7A94F',10)
for x,y,c in [(-1.87,-3.40,brick),(-.35,-3.55,teal),(-1.12,-4.01,blue)]:stool(x,y,c)
for x,y in [(-1.25,-3.26),(-.92,-3.42)]:
    frustum(x,y,.79,.075,.092,.21,'#A28B62',8)
    frustum(x,y,.895,.091,.091,.025,'#D3CAA9',8)
    beam((x+.02,y,.89),(x+.10,y,.99),.018,cream)
plant(2.02,-2.93,0,1.05)
# Add tiled apron to ground via slim accent inlays, no overlapping cobblestone polygons.
for x in [-1.8,-.6,.6,1.8]:box(x,-2.64,.204,.028,.60,.012,'#9E9183')
cafe=make_model('SAN_PHUI_SaigonCafe_02')

# 03: Mechanic. Wide lower service bay, raised rear room, blue corrugated shade and real wheel silhouettes.
box(0,-.22,.09,5.34,5.35,.18,'#A6A6A1')
box(0,2.0,1.48,4.9,.26,2.6,'#D3B68A')
for side in [-1,1]:box(side*2.32,.03,1.48,.35,4.41,2.60,'#E2C69C')
# Upper room is set back and not as tall as the restaurant building
box(0,.62,3.84,4.90,3.28,2.04,'#E4C9A1')
box(0,.62,4.95,5.13,3.50,.22,cream)
box(0,.62,2.92,5.09,3.55,.19,cream)
for x in [-2.34,2.34]:box(x,.62,5.14,.18,3.10,.3,peach)
for y in [-1.02,2.27]:box(0,y,5.14,4.72,.18,.30,peach)
window(-1.07,-1.08,3.89,1.14,1.23,cream,True)
window(1.15,-1.08,3.88,1.33,1.03,cream,False)
# Exposed AC compressor, side ventilation and pipe
box(1.99,-1.19,3.12,.62,.22,.40,'#C4C6BB')
for z in [2.99,3.08,3.17,3.26]:box(1.99,-1.32,z,.50,.018,.025,steel)
box(2.40,-.95,3.8,.055,.05,2.18,steel)
# Store opening, partial roll shutter and corner posts
for x in [-2.32,2.32]:box(x,-2.20,1.42,.22,.16,2.5,cream)
box(-1.38,-2.23,1.36,1.3,.09,2.5,'#9DA5A4')
for i in range(12):box(-1.38,-2.292,.24+i*.20,1.24,.03,.038,'#66767C')
box(.70,-2.19,2.25,2.45,.14,.50,steel)
for j in range(3):box(.70,-2.28,2.08+j*.16,2.44,.025,.034,'#526971')
# Distinct sloped corrugated sheet canopy and horizontal rolled front edge
box(0,-2.62,2.82,5.16,1.13,.08,blue,rx=radians(12))
for i in range(22):
    x=-2.56+i*.245
    box(x,-2.63,2.873,.065,1.14,.045,'#7492A7',rx=radians(12))
beam((-2.59,-3.20,2.70),(2.59,-3.20,2.70),.07,'#4F6576')
for x in [-2.3,2.3]:beam((x,-2.24,2.14),(x,-3.20,2.70),.06,steel)
# Rich cobalt sign with ivory Vietnamese lettering and red accent
box(0,-2.29,3.24,4.92,.20,.65,blue)
box(0,-2.405,3.24,4.72,.025,.52,'#E6D5A9')
box(0,-2.425,3.24,4.60,.018,.42,'#355C7D')
text('SỬA XE',-.46,-2.450,3.245,.34,trim,2.65)
text('VÁ LỐP',1.45,-2.450,3.245,.19,'#F6D480',1.26)
# Interior: tool bench and red tool drawers, shelf with real tiny containers
box(1.32,-.55,.48,1.23,.55,.83,brick)
box(1.32,-.55,.94,1.4,.66,.11,dark)
for z in [.33,.60]:box(1.32,-.85,z,.84,.05,.055,steel)
box(1.32,-.20,1.45,1.28,.13,.87,'#987E5E')
for x in [.96,1.30,1.65]:
    beam((x,-.29,1.22),(x+.10,-.29,1.63),.042,steel)
# Rack of upright tyres and stacked rims, kept inside shop footprint
for x,y,z in [(-.35,-1.77,.32),(.24,-1.60,.32),(.82,-1.78,.32)]:
    ring(x,y,z,.31,.18,.16,ink,12,'y')
    ring(x,y-.092,z,.18,.14,.032,steel,12,'y')
for z in [.29,.49,.69]:
    ring(1.86,-2.75,z,.36,.23,.18,ink,12)
for x in [1.49,1.83]:
    box(x,-3.03,.10,.09,.12,.20,'#C1B9A5')
# Mini wheel repair stand, air compressor with round tank, moving parts depicted but not animated
frustum(-.46,-2.88,.31,.20,.20,.53,brick,10)
frustum(-.46,-2.88,.614,.2,.11,.08,brick,10)
box(-.46,-2.88,.72,.24,.18,.17,ink)
for x in [-.68,-.24]: ring(x,-2.88,.13,.11,.04,.08,ink,8,'y')
beam((-.46,-2.88,.78),(-.46,-2.44,.83),.035,dark)
# Signboard tyre pictogram beside shutter, small plastic stool and drain lines
ring(-2.13,-2.42,1.76,.20,.12,.06,ink,12,'y')
stool(-1.83,-2.93,blue)
for x in [-1.80,-.60,.60,1.80]:box(x,-2.55,.185,.024,.6,.012,'#8B918F')
# Roof equipment: blue water tank and worn parapet accents
box(1.46,1.24,5.17,.75,.75,.16,steel)
frustum(1.46,1.24,5.58,.39,.40,.70,'#5A91B0',10)
frustum(1.46,1.24,5.95,.4,.28,.11,blue,10)
for z in [5.35,5.75]:frustum(1.46,1.24,z,.41,.41,.045,blue,10)
for i in range(7):
    y=-.6+i*.37
    box(2.48,y,3.16+(i%3)*.12,.008,.20,.12,'#CCAB87')
repair=make_model('SAN_PHUI_SaigonMechanic_03')

# Studio scene only (not exported). Render actual GLB-ready meshes, matching scale and palette.
scene=bpy.context.scene
scene.render.engine='CYCLES';scene.cycles.samples=24;scene.cycles.use_denoising=False
scene.render.resolution_x=1480;scene.render.resolution_y=1040;scene.render.resolution_percentage=100
scene.world=bpy.data.worlds.new('StudioWorld');scene.world.use_nodes=True
scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.58,.66,.78,1)
scene.world.node_tree.nodes['Background'].inputs[1].default_value=.42
scene.view_settings.view_transform='AgX'
def area(name,location,power,size,target):
    l=bpy.data.lights.new(name,'AREA');l.energy=power;l.shape='DISK';l.size=size
    o=bpy.data.objects.new(name,l);scene.collection.objects.link(o);o.location=location
    o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
area('Key',(-8,-11,15),2600,9,(0,0,3))
area('Fill',(11,-5,10),1600,10,(0,0,3))
area('Rim',(3,9,13),2100,8,(0,0,3))
bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.018))
floor=bpy.context.object;floor.name='Studio floor'
fmat=bpy.data.materials.new('StudioFloor');fmat.diffuse_color=(.35,.42,.45,1);floor.data.materials.append(fmat)
cam_data=bpy.data.cameras.new('PreviewCamera');cam=bpy.data.objects.new('PreviewCamera',cam_data);scene.collection.objects.link(cam);scene.camera=cam;cam_data.type='ORTHO'
def view(name,loc,goal,scale):
    cam_data.ortho_scale=scale;cam.location=loc;cam.rotation_euler=(Vector(goal)-cam.location).to_track_quat('-Z','Y').to_euler()
    scene.render.filepath=os.path.join(OUT,name)
    bpy.ops.render.render(write_still=True)
# Preserve 1:1 model dimensions and make a family portrait with a small gap.
cafe.location.x=-3.25;repair.location.x=3.25
view('SAN_PHUI_StreetPack_Preview.png',(11,-23,12),(0,-.2,3),15.8)
# Detail views for review at the same studio exposure.
if '--family-only' in sys.argv: sys.exit(0)
scene.render.resolution_x=950;scene.render.resolution_y=950
repair.hide_render=True;cafe.location.x=0
view('SAN_PHUI_SaigonCafe_02_Preview.png',(11,-19,10),(0,-.4,3.1),10.6)
repair.hide_render=False;cafe.hide_render=True;repair.location.x=0
view('SAN_PHUI_SaigonMechanic_03_Preview.png',(11,-19,9),(0,-.3,2.7),10.0)

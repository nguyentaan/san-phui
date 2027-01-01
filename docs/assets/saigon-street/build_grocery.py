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

# 04: one-storey family grocery with a pitched tiled roof, colourful stock and an open shopfront.
ochre='#E8BB77'; moss='#647C64'; red='#B44F3B'; pale='#F9E5B3'
box(0,-.2,.09,5.0,5.1,.18,concrete)
box(0,1.95,1.58,4.64,.28,2.80,ochre)
for side in [-1,1]:
    box(side*2.19,.0,1.58,.26,4.0,2.8,ochre)
    box(side*2.19,-2.10,1.54,.28,.28,2.70,cream)
box(0,0,3.02,4.84,4.28,.18,cream)
roof(0,.03,3.10,5.04,4.52,.95,red)
for sign in [-1,1]:
    for j in range(5):
        t=(j+.5)/5;y=sign*2.26*t+.03;z=3.10+.95*(1-t)+.02
        box(0,y,z,5.06,.055,.07,'#CC7850',rx=radians(sign*-23))
beam((-2.54,.03,4.08),(2.54,.03,4.08),.10,'#9E4B36')
# Open shopfront with half shutter, display shelves, market crates and an old striped shade.
box(-1.55,-2.14,1.50,1.18,.10,2.48,moss)
for j in range(11):box(-1.55,-2.206,.34+j*.212,1.10,.03,.045,'#405E51')
box(.67,-1.52,.60,2.50,.74,1.0,wood)
box(.67,-1.52,1.16,2.62,.82,.12,cream)
for z in [1.40,1.86,2.31]:
    box(.69,-.38,z,2.53,.34,.07,wood)
    for i in range(7):
        c=['#F0BD47','#A6533E','#86A887','#E5D7B6','#647C9A'][i%5]
        box(-.43+i*.35,-.42,z+.145,.22,.20,.23,c)
box(0,-2.26,2.76,4.65,.18,.52,moss)
box(0,-2.365,2.76,4.43,.025,.39,'#2C5446')
text('TẠP HÓA',-.48,-2.392,2.76,.34,pale,2.8)
text('CÔ BA',1.56,-2.392,2.76,.20,'#F6CF86',1.2)
awning(0,-2.27,2.28,4.70,.95,['#B75842',pale])
# beverage cartons, sacks, produce crates and a ceramic pot
for k in range(3):
    box(-1.79,-2.65,.20+k*.27,.57,.49,.24,['#839F60','#E4B75B','#D78550'][k])
    box(-1.79,-2.91,.20+k*.27,.48,.015,.10,cream)
for x,c in [(1.02,'#9E553E'),(1.7,'#527D7A')]:
    box(x,-2.83,.17,.58,.58,.32,c)
    for u in [-.17,.17]:
        for v in [-.16,.16]:frustum(x+u,-2.83+v,.35,.105,.075,.18,'#E2A247',6)
plant(2.10,-2.80,0,.82)
stool(.15,-3.03,'#B65341')
make_model('SAN_PHUI_SaigonGrocery_04')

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

scene.render.resolution_x=1050;scene.render.resolution_y=950
view("SAN_PHUI_SaigonGrocery_04_Preview.png",(9,-15,8),(0,-.3,1.9),8.5)

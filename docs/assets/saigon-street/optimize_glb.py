"""Pack a Blender-exported glTF vertex-color stream into standard normalized uint8 RGB.
No decoder extensions, textures, or runtime dependencies are required."""
import struct, json, sys, pathlib, array, math

def optimize(path):
    path=pathlib.Path(path)
    raw=path.read_bytes()
    magic,version,length=struct.unpack_from('<4sII',raw,0)
    assert magic==b'glTF' and version==2 and length==len(raw)
    n,k=struct.unpack_from('<I4s',raw,12)
    assert k==b'JSON'
    model=json.loads(raw[20:20+n])
    offset=20+n; bn,bk=struct.unpack_from('<I4s',raw,offset)
    assert bk==b'BIN\0'
    buff=raw[offset+8:offset+8+bn]
    color_ids={p['attributes']['COLOR_0'] for m in model['meshes'] for p in m['primitives'] if 'COLOR_0' in p['attributes']}
    byview={model['accessors'][i]['bufferView']:i for i in color_ids if model['accessors'][i]['componentType']==5126}
    output=bytearray()
    for i,v in enumerate(model['bufferViews']):
        src=buff[v.get('byteOffset',0):v.get('byteOffset',0)+v['byteLength']]
        if i in byview:
            a=model['accessors'][byview[i]]; width={'VEC3':3,'VEC4':4}[a['type']]
            assert not a.get('byteOffset') and not v.get('byteStride')
            floats=struct.unpack('<'+'f'*(len(src)//4),src)
            # Vertex attributes must use 4-byte strides, so use RGBA for RGB.
            packed=bytearray()
            for n in range(0,len(floats),width):
                packed.extend(round(min(1,max(0,x))*255) for x in floats[n:n+width])
                if width==3:packed.append(255)
            assert len(packed)==a['count']*4
            src=bytes(packed); a['componentType']=5121;a['normalized']=True;a['type']='VEC4'
        while len(output)%4:output.append(0)
        v['byteOffset']=len(output);v['byteLength']=len(src);output.extend(src)
    while len(output)%4:output.append(0)
    model['buffers'][0]['byteLength']=len(output)
    doc=json.dumps(model,separators=(',',':')).encode();doc+=b' '*((-len(doc))%4)
    result=struct.pack('<4sII',b'glTF',2,12+8+len(doc)+8+len(output))+struct.pack('<I4s',len(doc),b'JSON')+doc+struct.pack('<I4s',len(output),b'BIN\0')+output
    path.write_bytes(result)
    print(f'{len(raw):,} → {len(result):,} bytes; standard glTF normalized vertex colors')
if __name__=='__main__':optimize(sys.argv[1])

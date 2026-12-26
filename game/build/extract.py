import json,struct,numpy as np,cv2,os
D='/home/claude/dl/cc/'
g=json.load(open(D+'CarConcept.gltf'));buf=open(D+'CarConcept.data.bin','rb').read()
ao=cv2.imread(D+'Occlusion.webp')[:,:,2]
def acc(i):
    a=g['accessors'][i];bv=g['bufferViews'][a['bufferView']]
    n={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']];t={5123:np.uint16,5126:np.float32,5125:np.uint32}[a['componentType']]
    o=bv.get('byteOffset',0)+a.get('byteOffset',0);st=bv.get('byteStride',0);sz=n*np.dtype(t).itemsize
    if st and st!=sz:
        r=np.frombuffer(buf,np.uint8,(a['count']-1)*st+sz,o);ix=np.arange(a['count'])[:,None]*st+np.arange(sz);return np.frombuffer(r[ix].tobytes(),t).reshape(-1,n)
    return np.frombuffer(buf,t,a['count']*n,o).reshape(-1,n)
def mat(n):
    if 'matrix' in n:return np.array(n['matrix']).reshape(4,4).T
    M=np.eye(4)
    if 'rotation' in n:
        x,y,z,w=n['rotation'];M[:3,:3]=[[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]]
    if 'scale' in n:M[:3,:3]=M[:3,:3]*np.array(n['scale'])
    if 'translation' in n:M[:3,3]=n['translation']
    return M
G={}
def grp(m,name,wheel):
    nm=g['materials'][m].get('name','')
    if wheel:
        return {'Rim2':'rim2','Rim1':'rim1','Brake':'pad','Disc':'disc','Tireside':'tire','Tiretread':'tread'}[nm]
    if nm.startswith('Paint 1'):return 'p1'
    if nm.startswith('Paint 2'):return 'p2'
    return {'Glass':'glass','Headlight':'head','Brakelight':'tail','Signallight':'sig','Mirror':'mirror','Interior 3 Carmine':'int3','Dashboard':'dash'}.get(nm,'misc')
SK=('BodyWindshieldWipers','License Plate','InteriorSteeringEmblem')
def add(k,P,N,U,C,I):
    G.setdefault(k,[]).append((P,N,U,C,I))
ST=False
def walk(i,M,wheel):
    global ST
    n=g['nodes'][i];nm=n.get('name','') or ''
    if nm.startswith('Wheel') and nm[5:] in('FrontL','FrontR','RearL','RearR'):
        print(nm,(M@mat(n))[:3,3])
        if nm!='WheelFrontL':return
        M=np.eye(4);wheel=True
    else:M=M@mat(n)
    if nm=='InteriorSteeringCylinder':
        print('STEER',M[:3,3],M[:3,:3]);ST=True;piv=M.copy()
    if 'mesh' in n and nm not in SK:
        for p in g['meshes'][n['mesh']]['primitives']:
            A=p['attributes'];P=acc(A['POSITION'])@M[:3,:3].T+M[:3,3];N=acc(A['NORMAL'])@np.linalg.inv(M[:3,:3])
            N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-9
            U=acc(A['TEXCOORD_0']) if 'TEXCOORD_0' in A else np.zeros((len(P),2));m=g['materials'][p['material']]
            pb=m.get('pbrMetallicRoughness',{});c=np.array(pb.get('baseColorFactor',[1,1,1,1]))[:3];r=pb.get('roughnessFactor',1)
            o=np.ones(len(P))
            if 'TEXCOORD_1' in A:
                uv=acc(A['TEXCOORD_1']);o=ao[(uv[:,1]%1*(ao.shape[0]-1)).astype(int),(uv[:,0]%1*(ao.shape[1]-1)).astype(int)]/255
            C=np.concatenate([np.sqrt(np.clip(c,0,1))[None].repeat(len(P),0)*(0.25+0.75*o[:,None]),np.full((len(P),1),r)],1)
            I=acc(p['indices']).reshape(-1,3)
            if np.linalg.det(M[:3,:3])<0:I=I[:,::-1]
            f=lambda v:np.stack([v[:,0],v[:,2],-v[:,1]],1)
            add('steer' if ST else grp(p['material'],nm,wheel),f(P),f(N),U,C,I)
    for c in n.get('children',[]):walk(c,M,wheel)
    if nm=='InteriorSteeringCylinder':ST=False
# undo root y-up conversion: use native z-up
r=g['scenes'][0]['nodes'][0]
R=np.linalg.inv(mat(g['nodes'][r]))
walk(r,R,False)
os.makedirs('/tmp/g',exist_ok=True);man={}
for k,L in G.items():
    P=[];N=[];U=[];C=[];I=[];o=0
    for p,n,u,c,i in L:P.append(p);N.append(n);U.append(u);C.append(c);I.append(i.astype(np.uint32)+o);o+=len(p)
    P,N,U,C,I=map(np.concatenate,(P,N,U,C,I));man[k]=[len(P),len(I)]
    np.concatenate([P,N,U,C],1).astype(np.float32).tofile(f'/tmp/g/{k}.v');I.astype(np.uint32).tofile(f'/tmp/g/{k}.i')
    print(k,len(P),len(I),P.min(0).round(2),P.max(0).round(2))
json.dump(man,open('/tmp/g/man.json','w'))

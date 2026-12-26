import fs from 'fs';import {MeshoptSimplifier as S} from 'meshoptimizer';await S.ready;
const man=JSON.parse(fs.readFileSync('/tmp/g/man.json')),head={},chunks=[];let off=0;
const put=b=>{const a=Buffer.from(b.buffer,b.byteOffset,b.byteLength);const o=off;chunks.push(a);off+=a.length;const p=(4-off%4)%4;chunks.push(Buffer.alloc(p));off+=p;return o};
const cl=(v,m)=>Math.max(-m,Math.min(m,Math.round(v)));
function pack(name,V,I,uv,col){ // compact verts
 const map=new Map(),ix=new Uint32Array(I.length),src=[];
 I.forEach((v,i)=>{let k=map.get(v);if(k===undefined){k=src.length;map.set(v,k);src.push(v)}ix[i]=k});
 const n=src.length,P=new Int16Array(n*3),N=new Int8Array(n*3),U=uv?new Float32Array(n*2):0,C=col?new Uint8Array(n*4):0;
 src.forEach((s,k)=>{const o=s*12;for(let j=0;j<3;j++){P[k*3+j]=cl(V[o+j]/3*32767,32767);N[k*3+j]=cl(V[o+3+j]*127,127)}
  if(U){U[k*2]=V[o+6];U[k*2+1]=V[o+7]}if(C)for(let j=0;j<4;j++)C[k*4+j]=cl(V[o+8+j]*255,255)});
 head[name]={n,i:ix.length,p:put(P),N:put(N),u:U?put(U):-1,c:C?put(C):-1,w:n<65536?16:32,x:put(n<65536?Uint16Array.from(ix):ix)};
 console.log(name,n,ix.length/3);
}
const low={p1:.12,p2:.12,misc:.05,rim1:.12,rim2:.2,tire:1,tread:1,head:1,tail:1,sig:1,glass:.12,mirror:.3,pad:.08};
for(const k in man){const f=fs.readFileSync(`/tmp/g/${k}.v`),V=new Float32Array(f.buffer.slice(f.byteOffset,f.byteOffset+f.length));const g=fs.readFileSync(`/tmp/g/${k}.i`),I=new Uint32Array(g.buffer.slice(g.byteOffset,g.byteOffset+g.length));
 const uv=['tire','tread','disc','dash'].includes(k),col=k=='misc'||k=='steer';
 pack(k,V,I,uv,col);
 if(low[k]){let L=I;if(low[k]<1){// weld by position
   const n=V.length/12,P=new Float32Array(n*3),m=new Map(),rm=new Uint32Array(n);for(let i=0;i<n;i++){P.set(V.subarray(i*12,i*12+3),i*3);const q=[0,1,2].map(j=>Math.round(V[i*12+j]*2000)).join()+'|'+[3,4,5].map(j=>Math.round(V[i*12+j]*1.5)).join();if(!m.has(q))m.set(q,i);rm[i]=m.get(q)}
   const W=I.map(v=>rm[v]);L=S.simplify(W,P,3,Math.floor(I.length*low[k]/3)*3,.02,['Prune'])[0]}
  pack(k+'_lo',V,L,uv,col)}
}
const h=Buffer.from(JSON.stringify(head));const p=(4-h.length%4)%4;const len=Buffer.alloc(4);len.writeUInt32LE(h.length+p);
fs.writeFileSync('assets/car.bin',Buffer.concat([len,h,Buffer.from(' '.repeat(p)),...chunks]));console.log(fs.statSync('assets/car.bin').size);

import * as T from 'three';
import {fitSize,luminance} from './textureTools.js';

export const WHEEL_NAMES=['wheelFrontL','wheelFrontR','wheelRearL','wheelRearR'];
export function materialsOf(root){
 const list=[];root?.traverse(o=>{if(o.isMesh)for(const m of [].concat(o.material))if(!list.includes(m))list.push(m);});return list;
}
export function wheelDefaults(root,axis,front=1){
 root.updateMatrixWorld(true);
 const box=new T.Box3().setFromObject(root),size=box.getSize(new T.Vector3()),side=axis==='x'?'z':'x',samples=Array.from({length:4},()=>[]),point=new T.Vector3();
 if(Math.min(size[axis],size[side],size.y)<1e-6)throw Error('Modelo sem dimensões suficientes.');
 root.traverse(o=>{if(!o.isMesh)return;const p=o.geometry.attributes.position;for(let i=0;i<p.count;i++){
  point.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld);
  const a=(point[axis]-box.min[axis])/size[axis],s=(point[side]-box.min[side])/size[side],y=(point.y-box.min.y)/size.y;
  if(y>.12||s>.30&&s<.70||a>.43&&a<.57)continue;
  const longitudinalFront=(a>.5)===(front===1),positiveLeft=axis==='z'?front===1:front!==1,left=(s>.5)===positiveLeft;
  samples[(longitudinalFront?0:2)+(left?0:1)].push([a,s>.5?1-s:s]);
 }});
 const quant=(v,q)=>v[Math.floor((v.length-1)*q)];
 return WHEEL_NAMES.map((_,i)=>{
  const group=samples[i],along=group.map(p=>p[0]).sort((a,b)=>a-b),edge=group.map(p=>p[1]).sort((a,b)=>a-b);
  const center=group.length>=12?quant(along,.5):((i<2)===(front===1)? .78:.22);
  const half=group.length>=12?Math.max(center-quant(along,.10),quant(along,.90)-center):.06;
  const radius=Math.round(T.MathUtils.clamp(half*1.65,.075,.13)*200)/2;
  const depth=group.length>=12?Math.round(T.MathUtils.clamp(quant(edge,.95)+.08,.20,.35)*100):28;
  return {along:Math.round(center*100),height:Math.round(Math.min(45,radius*size[axis]/size.y)),radius,depth,pivot:Math.round(100-depth*.55)};
 });
}
function geometryFor(g,indices){
 const out=new T.BufferGeometry(),remap=new Map(),vertices=[],index=[];
 for(const v of indices){if(!remap.has(v)){remap.set(v,vertices.length);vertices.push(v);}index.push(remap.get(v));}
 for(const [name,a] of Object.entries(g.attributes)){
  const data=new Float32Array(vertices.length*a.itemSize);
  for(let i=0;i<vertices.length;i++)for(let j=0;j<a.itemSize;j++)data[i*a.itemSize+j]=a.getComponent(vertices[i],j);
  out.setAttribute(name,new T.BufferAttribute(data,a.itemSize));
 }
 out.setIndex(index);out.computeBoundingBox();out.computeBoundingSphere();return out;
}
// Partition original triangles; never duplicate or invent a tire. Selection is geometric, not semantic.
export function splitWheels(source,axis,front,regions){
 source.updateMatrixWorld(true);
 const box=new T.Box3().setFromObject(source),size=box.getSize(new T.Vector3()),side=axis==='x'?'z':'x';
 if(Math.min(size[axis],size[side],size.y)<1e-6)throw Error('Dimensões inválidas para separar rodas.');
 const root=new T.Group(),body=new T.Group(),owned=[],counts=[0,0,0,0,0];body.name='carBody';root.add(body);
 const wheels=regions.map((r,i)=>{
  // For +Z front, left is +X; for +X front, left is -Z.
  const positive=(i%2===0)===(axis==='z'?front===1:front!==1);
  const center=new T.Vector3();center[axis]=box.min[axis]+size[axis]*r.along/100;center.y=box.min.y+size.y*r.height/100;
  center[side]=positive?box.min[side]+size[side]*r.pivot/100:box.max[side]-size[side]*r.pivot/100;
  const steer=new T.Group(),spin=new T.Group();steer.name=WHEEL_NAMES[i];spin.name=WHEEL_NAMES[i]+'_spin';
  steer.position.copy(center);steer.userData={wheel:true,front:i<2};spin.userData={wheelSpin:true,axis:side};steer.add(spin);root.add(steer);
  return {center,positive,r,steer,spin};
 });
 try{
 source.traverse(o=>{
  if(!o.isMesh)return;
  const g=o.geometry.clone();try{
   g.applyMatrix4(o.matrixWorld);
   const reflected=o.matrixWorld.determinant()<0,p=g.attributes.position,idx=g.index,groups=g.groups.length?g.groups:[{start:0,count:idx?.count??p.count,materialIndex:0}];
   for(const group of groups){
    const bins=Array.from({length:5},()=>[]);
    for(let n=group.start;n+2<group.start+group.count;n+=3){
     const a=idx?idx.getX(n):n,b=idx?idx.getX(n+1):n+1,c=idx?idx.getX(n+2):n+2;
     const x=(p.getX(a)+p.getX(b)+p.getX(c))/3,y=(p.getY(a)+p.getY(b)+p.getY(c))/3,z=(p.getZ(a)+p.getZ(b)+p.getZ(c))/3;
     const v=axis==='x'?x:z,s=side==='x'?x:z;let best=4,dist=Infinity;
     for(let i=0;i<4;i++){const w=wheels[i],r=w.r,rad=size[axis]*r.radius/100;
      const edge=w.positive?box.max[side]-s:s-box.min[side];
      const d=((v-w.center[axis])**2+(y-w.center.y)**2)/(rad*rad);
      if(edge<=size[side]*r.depth/100&&d<=1&&d<dist){best=i;dist=d;}
     }
     // A reflected transform reverses winding when baked into vertices.
     bins[best].push(a,...(reflected?[c,b]:[b,c]));counts[best]++;
    }
    for(let i=0;i<5;i++)if(bins[i].length){
     const geo=geometryFor(g,bins[i]);owned.push(geo);
     if(i<4)geo.translate(...wheels[i].center.clone().negate().toArray());
     const mat=Array.isArray(o.material)?o.material[group.materialIndex]:o.material;
     const mesh=new T.Mesh(geo,mat);mesh.name=i===4?'body_surface':WHEEL_NAMES[i]+'_surface';
     (i===4?body:wheels[i].spin).add(mesh);
    }
   }
  }finally{g.dispose();}
 });
 if(counts.some(n=>!n))throw Error('Uma das rodas ou a carroceria ficou vazia. Ajuste eixo, centro, raio e profundidade.');
 return {root,body,counts,dispose:()=>owned.forEach(g=>g.dispose())};
 }catch(e){owned.forEach(g=>g.dispose());throw e;}
}

export function setWheelPose(root,spin,steer){
 root?.traverse(o=>{
  if(o.userData.wheel)o.rotation.y=o.userData.front?steer:0;
  if(o.userData.wheelSpin){o.rotation.set(0,0,0);o.rotation[o.userData.axis==='z'?'z':'x']=spin;}
 });
}

export async function readImage(file){
 const url=URL.createObjectURL(file);
 try{const image=new Image();image.src=url;await image.decode();if(!image.width||!image.height||Math.max(image.width,image.height)>4096)throw Error('Imagem inválida ou maior que 4096 px.');return image;}
 finally{URL.revokeObjectURL(url);}
}
function canvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c;}
export function imageCanvas(image,w=image.width,h=image.height){const c=canvas(w,h);c.getContext('2d').drawImage(image,0,0,w,h);return c;}
// White mask = paint; black = preserve. Retain original alpha and local luminance detail.
export function recolorPixels(data,mask,hex,reference=.5){
 const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)),ref=Math.max(.04,Math.min(.96,reference??.5));
 for(let i=0;i<data.length;i+=4){
  const weight=(mask[i]*.2126+mask[i+1]*.7152+mask[i+2]*.0722)/255*mask[i+3]/255;
  if(!weight)continue;
  const shade=luminance(data[i],data[i+1],data[i+2]);
  for(let j=0;j<3;j++){const color=shade<ref?rgb[j]*shade/ref:rgb[j]+(255-rgb[j])*(shade-ref)/(1-ref)*.55;data[i+j]=data[i+j]*(1-weight)+color*weight;}
 }
 return data;
}
// Final paint is baked in strips, yielding to the browser instead of blocking
// the main thread for a large 4K RGBA buffer. Preview uses a separate low-res canvas.
export async function recolor(image,mask,hex,{limit=2048,reference=.5}={}){
 const [w,h]=fitSize(image.width,image.height,limit),c=canvas(w,h),ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0,w,h);
 const strip=canvas(w,Math.min(96,h)),mc=strip.getContext('2d',{willReadFrequently:true});
 for(let y=0;y<h;y+=strip.height){
  const rows=Math.min(strip.height,h-y);
  mc.clearRect(0,0,w,strip.height);
  mc.drawImage(mask,0,y/h*mask.height,mask.width,rows/h*mask.height,0,0,w,rows);
  const pixels=ctx.getImageData(0,y,w,rows),m=mc.getImageData(0,0,w,rows);
  recolorPixels(pixels.data,m.data,hex,reference);ctx.putImageData(pixels,0,y);
  await new Promise(resolve=>setTimeout(resolve,0));
 }
 return c;
}
export async function editSurface(root,body,sourceMaterial,options){
 const {replacement,mask,color,whole,roughness,metalness,limit=2048,reference=.5,targetName=null}=options;
 if(!replacement&&!color&&roughness==null&&metalness==null&&!targetName)return ()=>{};
 if(!sourceMaterial)throw Error('Selecione um material.');
 if(color&&!whole&&!mask)throw Error('Para pintura seletiva, desenhe ou importe a máscara.');
 const m=sourceMaterial.clone();if(targetName)m.name=targetName;let tex;
 try{
  const image=replacement||sourceMaterial.map?.image;
  if(replacement||color&&image){
   if(color&&!whole&&!image)throw Error('Pintura com máscara requer textura base.');
   let final=image;
   if(color){let paintMask=mask;if(whole){paintMask=canvas(1,1);const ctx=paintMask.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,1,1);}final=await recolor(image,paintMask,color,{limit,reference});}
   if(!color&&replacement){const [w,h]=fitSize(image.width,image.height,limit);if(w!==image.width||h!==image.height)final=imageCanvas(image,w,h);}
   tex=sourceMaterial.map?.clone()||new T.Texture();
   tex.source=new T.Source(final);tex.colorSpace=T.SRGBColorSpace;tex.flipY=sourceMaterial.map?.flipY??false;tex.needsUpdate=true;m.map=tex;
   // Preserve the existing material factor, including on unpainted atlas pixels.
  }else if(color){if(!whole)throw Error('Material sem textura: confirme pintura integral do material.');m.color.set(color);}
  if(roughness!=null&&'roughness' in m)m.roughness=roughness;
  if(metalness!=null&&'metalness' in m)m.metalness=metalness;
  m.needsUpdate=true;
  let changes=0;(body||root).traverse(o=>{if(!o.isMesh)return;const replace=mat=>{if(mat!==sourceMaterial)return mat;changes++;return m;};o.material=Array.isArray(o.material)?o.material.map(replace):replace(o.material);});
  if(!changes)throw Error('Material não está presente na carroceria selecionada.');
  return ()=>{m.dispose();tex?.dispose();};
 }catch(e){m.dispose();tex?.dispose();throw e;}
}

import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

function parseContainer(bytes){
 if(bytes.byteLength<20)throw Error('Arquivo GLB inválido.');const v=new DataView(bytes);
 if(v.getUint32(0,true)!==0x46546c67||v.getUint32(4,true)!==2||v.getUint32(8,true)!==bytes.byteLength||v.getUint32(12,true)>bytes.byteLength-20||v.getUint32(16,true)!==0x4e4f534a)throw Error('Selecione um GLB versão 2 válido.');
 const json=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,v.getUint32(12,true))));
 if([...(json.buffers||[]),...(json.images||[])].some(x=>x.uri&&!x.uri.startsWith('data:')))throw Error('Exporte o GLB com todos os recursos embutidos.');
 if((json.skins||[]).length||(json.animations||[]).length||(json.meshes||[]).some(m=>m.primitives.some(p=>p.targets?.length)))throw Error('Esta versão trabalha com GLB estático, sem animação, skin ou morph.');
 if((json.extensionsRequired||[]).some(x=>['KHR_draco_mesh_compression','KHR_texture_basisu'].includes(x)))throw Error('Exporte do Meshy em GLB sem Draco/KTX2. Esses codecs ainda não estão incluídos.');
 return json;
}
export function stats(obj){let triangles=0,vertices=0,meshes=0;const mats=new Set(),textures=new Set();if(obj)obj.traverse(o=>{if(o.isMesh){meshes++;const g=o.geometry;vertices+=g.attributes.position?.count||0;triangles+=Math.floor((g.index?.count??g.attributes.position?.count??0)/3);for(const m of(Array.isArray(o.material)?o.material:[o.material])){if(!m)continue;mats.add(m);for(const v of Object.values(m))if(v?.isTexture)textures.add(v);}}});let maxTexture=0;for(const t of textures){const im=t.image;maxTexture=Math.max(maxTexture,im?.width||0,im?.height||0);}return {triangles,vertices,meshes,materials:mats.size,textures:textures.size,maxTexture};}
export async function loadGLB(blob){const bytes=await blob.arrayBuffer();parseContainer(bytes);const loader=new GLTFLoader();loader.setMeshoptDecoder(MeshoptDecoder);const result=await loader.parseAsync(bytes,'');if(!stats(result.scene).triangles)throw Error('O arquivo não contém malha triangular.');return result.scene;}
export function disposeModel(obj,{textures=true}={}){if(!obj)return;const gs=new Set(),ms=new Set(),ts=new Set();obj.traverse(o=>{if(o.isMesh){gs.add(o.geometry);for(const m of(Array.isArray(o.material)?o.material:[o.material])){ms.add(m);if(textures)for(const v of Object.values(m))if(v?.isTexture)ts.add(v);}}});gs.forEach(g=>g.dispose());ms.forEach(m=>m.dispose());ts.forEach(t=>t.dispose());}
function read(a){const arr=new Float32Array(a.count*a.itemSize);for(let i=0;i<a.count;i++)for(let j=0;j<a.itemSize;j++)arr[i*a.itemSize+j]=a.getComponent(i,j);return arr;}
function simplifyGeo(source,ratio,error,lock){
 let g=source.clone();if(!g.index){const old=g;g=mergeVertices(g,1e-6);old.dispose();}
 if(!g.index){g.dispose();return source.clone();}
 const index=Uint32Array.from(g.index.array),pos=read(g.attributes.position),n=g.attributes.position.count;
 // Keep UV/UV2, normals, tangents and vertex colors at collapsed vertices; optimize material groups separately.
 const weighted=[['normal',.5],['uv',1.5],['uv1',1],['uv2',1],['color',.8],['tangent',.25]].filter(([key])=>g.attributes[key]);
 const weights=weighted.flatMap(([key,w])=>Array(g.attributes[key].itemSize).fill(w)),stride=weights.length,attrs=new Float32Array(n*stride);
 if(stride)for(let i=0;i<n;i++){let j=i*stride;for(const [key] of weighted){const a=g.attributes[key];for(let k=0;k<a.itemSize;k++)attrs[j++]=a.getComponent(i,k);}}
 const groups=g.groups.length?g.groups:[{start:0,count:index.length,materialIndex:0}],newGroups=[],out=[];
 for(const gr of groups){const part=index.slice(gr.start,gr.start+gr.count),target=Math.max(3,Math.floor(part.length*ratio/3)*3);let reduced=part;
 if(target<part.length&&part.length>=6){try{const flags=lock?['LockBorder']:[];[reduced]=stride?MeshoptSimplifier.simplifyWithAttributes(part,pos,3,attrs,stride,weights,null,target,error,flags):MeshoptSimplifier.simplify(part,pos,3,target,error,flags);}catch(e){console.warn('Primitiva preservada:',e);}}
 if(!reduced.length)reduced=part;newGroups.push({start:out.length,count:reduced.length,materialIndex:gr.materialIndex});for(const idx of reduced)out.push(idx);}
 const map=new Map(),oldIndices=[],remapped=new Uint32Array(out.length);for(let i=0;i<out.length;i++){const idx=out[i];if(!map.has(idx)){map.set(idx,oldIndices.length);oldIndices.push(idx);}remapped[i]=map.get(idx);}
 const next=new T.BufferGeometry();for(const [key,a] of Object.entries(g.attributes)){const arr=new Float32Array(oldIndices.length*a.itemSize);for(let i=0;i<oldIndices.length;i++)for(let j=0;j<a.itemSize;j++)arr[i*a.itemSize+j]=a.getComponent(oldIndices[i],j);next.setAttribute(key,new T.BufferAttribute(arr,a.itemSize));}
 next.setIndex(new T.BufferAttribute(oldIndices.length<=65535?Uint16Array.from(remapped):remapped,1));if(g.groups.length)for(const gr of newGroups)next.addGroup(gr.start,gr.count,gr.materialIndex);if(!next.attributes.normal)next.computeVertexNormals();next.computeBoundingBox();next.computeBoundingSphere();g.dispose();return next;
}
function resizeTexture(t,max,map){
 if(map.has(t))return map.get(t);const im=t.image,w=im?.width,h=im?.height;if(!max||!w||!h||Math.max(w,h)<=max){map.set(t,t);return t;}
 const k=max/Math.max(w,h),c=document.createElement('canvas');c.width=Math.max(1,Math.round(w*k));c.height=Math.max(1,Math.round(h*k));const ctx=c.getContext('2d');ctx.imageSmoothingQuality='high';ctx.drawImage(im,0,0,c.width,c.height);
 const cp=t.clone();cp.source=new T.Source(c);cp.needsUpdate=true;map.set(t,cp);return cp;
}
const tick=()=>new Promise(r=>setTimeout(r,0));
export async function optimizeGLB(original,settings,progress){
 await MeshoptSimplifier.ready;if(!MeshoptSimplifier.supported)throw Error('Simplificação WebAssembly indisponível neste aparelho.');
 const matMap=new Map(),geoMap=new Map(),texMap=new Map(),root=original.clone(true),meshes=[];
 root.traverse(o=>{if(o.isMesh)meshes.push(o);});const ratio=settings.ratio/100,error={high:.006,medium:.025,low:.10}[settings.quality]||.006,max=settings.textureSize;
 let completed=0;
 try{
 for(const o of meshes){const old=o.geometry;if(!geoMap.has(old))geoMap.set(old,ratio<1?simplifyGeo(old,ratio,error,settings.quality==='high'):old.clone());o.geometry=geoMap.get(old);
 const convert=m=>{if(matMap.has(m))return matMap.get(m);const cp=m.clone();for(const k of Object.keys(cp))if(cp[k]?.isTexture)cp[k]=resizeTexture(cp[k],max,texMap);cp.needsUpdate=true;matMap.set(m,cp);return cp;};
 o.material=Array.isArray(o.material)?o.material.map(convert):convert(o.material);progress?.((++completed/Math.max(1,meshes.length))*.72);await tick();}
 const bin=await new GLTFExporter().parseAsync(root,{binary:true,trs:true,onlyVisible:false,maxTextureSize:Infinity});progress?.(.95);return new Blob([bin],{type:'model/gltf-binary'});
 }finally{for(const g of geoMap.values())g.dispose();for(const m of matMap.values())m.dispose();for(const [old,t] of texMap)if(old!==t)t.dispose();}
}

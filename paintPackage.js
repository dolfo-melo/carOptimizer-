import {zipSync,strToU8} from 'three/addons/libs/fflate.module.js';
export const PAINT_TARGET='caroptimizer_paint_target';
export function paintManifest(glb,maskSize,reference,color){
 const bytes=new Uint8Array(glb),view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),len=view.getUint32(12,true);
 const json=JSON.parse(new TextDecoder().decode(bytes.subarray(20,20+len)));
 const mat=(json.materials||[]).filter(m=>m.name===PAINT_TARGET);
 if(mat.length!==1||!mat[0].pbrMetallicRoughness?.baseColorTexture)throw Error('O GLB não contém um único material de pintura com textura base.');
 const info=mat[0].pbrMetallicRoughness.baseColorTexture,transform=info.extensions?.KHR_texture_transform||{},sampler=json.samplers?.[json.textures?.[info.index]?.sampler]||{};
 return {schema:'caroptimizer.paint-mask.v1',model:'vehicle-base.glb',mask:'paint-mask.png',material:PAINT_TARGET,uv:{channel:transform.texCoord??info.texCoord??0,offset:transform.offset||[0,0],scale:transform.scale||[1,1],rotation:transform.rotation||0,wrapS:sampler.wrapS??10497,wrapT:sampler.wrapT??10497,origin:'top-left',flipY:false},maskSize,maskChannel:'red',maskColorSpace:'linear-data',white:'paint',black:'preserve',referenceLuminance:reference,suggestedColor:color||null,notes:'Apply mask only to the named material using the base color texture UV transform. Base model has no baked selected paint; runtime recolor must be implemented by the game.'};
}
export async function makePaintPackage(glb,mask,manifest){
 const data={'vehicle-base.glb':new Uint8Array(await glb.arrayBuffer()),'paint-mask.png':new Uint8Array(await mask.arrayBuffer()),'paint.json':strToU8(JSON.stringify(manifest,null,2))};
 return new Blob([zipSync(data,{level:0})],{type:'application/zip'});
}

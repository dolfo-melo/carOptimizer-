import test from 'node:test';
import assert from 'node:assert/strict';
import {localProtection,effectiveMask,grayscaleMask,sampleMask} from '../textureTools.js';
import {PAINT_TARGET,paintManifest,makePaintPackage} from '../paintPackage.js';
import {unzipSync,strFromU8} from 'three/addons/libs/fflate.module.js';
import {editSurface} from '../vehiclePrep.js';
import * as T from 'three';
test('headlight selection stays local and cannot jump to another lens',()=>{
 const w=9,h=3,data=new Uint8ClampedArray(w*h*4);
 for(let i=0;i<w*h;i++){const x=i%w,v=x<=2||x>=6?240:5;data.set([v,v,v,255],i*4);}
 const mask=localProtection(data,w,h,1/w,.5,10,30);
 assert.equal(mask[(w+1)*4+3],255);assert.equal(mask[(w+7)*4+3],0);
 const small=localProtection(data,w,h,1/w,.5,.5,30);assert.equal(small[(w+2)*4+3],0);
});
test('protection survives adaptive tolerance changes and whole-material paint',()=>{
 const atlas=new Uint8ClampedArray([200,0,0,255,200,0,0,255,130,20,20,255]);
 const protection=new Uint8ClampedArray([0,0,0,0,255,255,255,255,255,255,255,128]);
 for(const tolerance of [10,80]){
  const mask=sampleMask(atlas,[200,0,0],tolerance),combined=effectiveMask(mask,protection);
  assert.equal(combined[3],255);assert.equal(combined[7],0);assert.ok(combined[11]<=127);
 }
 const result=grayscaleMask(effectiveMask(new Uint8ClampedArray(atlas.length),protection,true));
 assert.deepEqual([...result],[255,255,255,255,0,0,0,255,127,127,127,255]);
});
function mockGLB(json){
 const encoded=new TextEncoder().encode(JSON.stringify(json));const b=new Uint8Array(20+encoded.length);const v=new DataView(b.buffer);v.setUint32(0,0x46546c67,true);v.setUint32(4,2,true);v.setUint32(8,b.length,true);v.setUint32(12,encoded.length,true);v.setUint32(16,0x4e4f534a,true);b.set(encoded,20);return b;
}
test('portable bundle maps mask to exact material and exported UV transform',async()=>{
 const glb=mockGLB({materials:[{name:PAINT_TARGET,pbrMetallicRoughness:{baseColorTexture:{index:0,texCoord:0,extensions:{KHR_texture_transform:{texCoord:1,offset:[.1,.2],scale:[.8,.7],rotation:.3}}}}}],textures:[{sampler:0}],samplers:[{wrapS:33071,wrapT:33648}]});
 const manifest=paintManifest(glb,[384,192],.6,'#dc2626');assert.equal(manifest.material,PAINT_TARGET);assert.deepEqual(manifest.uv,{channel:1,offset:[.1,.2],scale:[.8,.7],rotation:.3,wrapS:33071,wrapT:33648,origin:'top-left',flipY:false});assert.equal(manifest.maskChannel,'red');
 const zip=await makePaintPackage(new Blob([glb]),new Blob([new Uint8Array([1,2,3])]),manifest),files=unzipSync(new Uint8Array(await zip.arrayBuffer()));
 assert.deepEqual(files['vehicle-base.glb'],glb);assert.deepEqual([...files['paint-mask.png']],[1,2,3]);assert.deepEqual(JSON.parse(strFromU8(files['paint.json'])),manifest);
 assert.throws(()=>paintManifest(mockGLB({materials:[]}),[384,192],.6,null),/material/);
});
test('neutral package target names only the body material without mutating the original',async()=>{
 const mat=new T.MeshStandardMaterial({color:0x923456}),body=new T.Group(),root=new T.Group(),b=new T.Mesh(new T.BoxGeometry(),mat),wheel=new T.Mesh(new T.BoxGeometry(),mat);
 body.add(b);root.add(body,wheel);
 const clean=await editSurface(root,body,mat,{targetName:PAINT_TARGET});assert.equal(b.material.name,PAINT_TARGET);assert.equal(b.material.color.getHex(),mat.color.getHex());assert.notEqual(b.material,mat);assert.equal(wheel.material,mat);assert.equal(mat.name,'');clean();
});

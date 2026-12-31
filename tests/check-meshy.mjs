// Optional local input checks; no user GLBs are committed.
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'meshoptimizer';
import {splitWheels,wheelDefaults} from '../vehiclePrep.js';
import {stats,optimizeGLB} from '../assetOptimizer.js';
import * as T from 'three';
globalThis.FileReader=class{readAsArrayBuffer(b){b.arrayBuffer().then(v=>{this.result=v;this.onloadend?.();});}};
for(const file of process.argv.slice(2)){
 const b=await fs.readFile(file),length=b.readUInt32LE(12),json=JSON.parse(b.subarray(20,20+length)),binary=b.subarray(20+length);
 // Remove image references for the Node geometry-only test; UVs and binary mesh data stay intact.
 delete json.images;delete json.textures;delete json.samplers;delete json.materials;
 for(const m of json.meshes)for(const p of m.primitives)delete p.material;
 let j=Buffer.from(JSON.stringify(json));j=Buffer.concat([j,Buffer.alloc((4-j.length%4)%4,32)]);
 const header=Buffer.alloc(20);header.writeUInt32LE(0x46546c67,0);header.writeUInt32LE(2,4);header.writeUInt32LE(20+j.length+binary.length,8);header.writeUInt32LE(j.length,12);header.writeUInt32LE(0x4e4f534a,16);
 const data=Buffer.concat([header,j,binary]);const loader=new GLTFLoader();loader.setMeshoptDecoder(MeshoptDecoder);
 const {scene}=await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'');
 const sz=new T.Box3().setFromObject(scene).getSize(new T.Vector3()),axis=sz.x>=sz.z?'x':'z',split=splitWheels(scene,axis,1,wheelDefaults(scene,axis));
 const before=stats(scene),after=stats(split.root);assert.equal(before.triangles,after.triangles);
 const sourceUV=new Set();scene.traverse(o=>{if(o.isMesh){const a=o.geometry.attributes.uv;for(let i=0;i<a.count;i++)sourceUV.add(a.getX(i)+':'+a.getY(i));}});
 split.root.traverse(o=>{if(o.isMesh){const a=o.geometry.attributes.uv;for(let i=0;i<a.count;i++)assert.ok(sourceUV.has(a.getX(i)+':'+a.getY(i)));}});
 const blob=await optimizeGLB(split.root,{ratio:70,quality:'high',textureSize:0});
 const second=await loader.parseAsync(await blob.arrayBuffer(),'');
 console.log(file,axis,before.triangles,split.counts,'optimized:',stats(second.scene).triangles,'UV preserved before simplification');split.dispose();
}

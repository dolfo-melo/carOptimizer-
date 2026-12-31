import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {splitWheels,wheelDefaults,setWheelPose,WHEEL_NAMES,editSurface,materialsOf,recolorPixels} from '../vehiclePrep.js';
import {optimizeGLB,stats} from '../assetOptimizer.js';
globalThis.FileReader=class{readAsArrayBuffer(b){b.arrayBuffer().then(v=>{this.result=v;this.onloadend?.();});}};
function car(){
 const root=new T.Group(),mat=new T.MeshStandardMaterial({color:0x995533});
 const body=new T.Mesh(new T.BoxGeometry(1.5,.6,3.8),mat);body.position.y=.72;root.add(body);
 for(const x of [-.82,.82])for(const z of [-1.05,1.05]){const tire=new T.Mesh(new T.CylinderGeometry(.42,.42,.25,16),mat);tire.rotation.z=Math.PI/2;tire.position.set(x,.42,z);root.add(tire);}
 root.updateMatrixWorld(true);
 // Merge surfaces into one indexed mesh as in Meshy.
 const positions=[],normals=[],uvs=[],indices=[];
 root.traverse(o=>{if(!o.isMesh)return;const g=o.geometry.clone().applyMatrix4(o.matrixWorld),offset=positions.length/3;positions.push(...g.attributes.position.array);normals.push(...g.attributes.normal.array);uvs.push(...g.attributes.uv.array);indices.push(...Array.from(g.index.array,i=>i+offset));});
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));g.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));g.setIndex(indices);
 const fused=new T.Mesh(g,mat);return fused;
}
test('partitions triangle indices and preserves UVs, pivots and source material',async()=>{
 const source=car(),regions=wheelDefaults(source,'z');
 for(const r of regions){r.along=r.along>50?78:22;r.height=32;r.radius=15;r.depth=32;}
 const originalPositions=Array.from(source.geometry.attributes.position.array);
 const split=splitWheels(source,'z',1,regions);
 assert.equal(stats(split.root).triangles,stats(source).triangles);
 assert.equal(split.counts.length,5);assert.ok(split.counts.every(n=>n>0));
 const uvSet=new Set();const uv=source.geometry.attributes.uv;for(let i=0;i<uv.count;i++)uvSet.add(uv.getX(i)+':'+uv.getY(i));
 split.root.traverse(o=>{if(o.isMesh){const a=o.geometry.attributes.uv;for(let i=0;i<a.count;i++)assert.ok(uvSet.has(a.getX(i)+':'+a.getY(i)));}});
 setWheelPose(split.root,1,.25);for(const [i,name] of WHEEL_NAMES.entries()){assert.equal(split.root.getObjectByName(name).rotation.y,i<2?.25:0);assert.equal(split.root.getObjectByName(name+'_spin').rotation.x,1);}
 setWheelPose(split.root,0,0);
 const material=materialsOf(source)[0],clean=await editSurface(split.root,split.body,material,{whole:true,color:'#dc2626'});assert.equal(material.color.getHex(),0x995533);
 split.body.traverse(o=>{if(o.isMesh)assert.equal(o.material.color.getHex(),0xdc2626);});
 split.root.getObjectByName('wheelFrontL').traverse(o=>{if(o.isMesh)assert.equal(o.material,material);});
 assert.deepEqual(Array.from(source.geometry.attributes.position.array),originalPositions);
 clean();split.dispose();
});
test('GLB export preserves four neutral wheel hierarchy nodes and 125% scale',async()=>{
 const source=car(),split=splitWheels(source,'z',1,wheelDefaults(source,'z')),wrapper=new T.Group();
 wrapper.name='vehicle';wrapper.scale.setScalar(1.25);wrapper.add(split.root);
 const blob=await optimizeGLB(wrapper,{ratio:100,quality:'high',textureSize:0});
 const buf=await blob.arrayBuffer(),size=new DataView(buf).getUint32(12,true),j=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,20,size)));
 const nodes=Object.fromEntries(j.nodes.map(n=>[n.name,n]));assert.deepEqual(nodes.vehicle.scale,[1.25,1.25,1.25]);for(const name of WHEEL_NAMES){assert.ok(nodes[name]);assert.ok(nodes[name+'_spin']);assert.equal(nodes[name].rotation,undefined);}
 assert.ok(j.meshes.every(m=>m.primitives.every(p=>p.attributes.TEXCOORD_0!==undefined)));
 split.dispose();
});
test('rejects empty wheel selection and unmasked paint',async()=>{
 const source=car(),regions=wheelDefaults(source,'z');regions[0]={along:50,height:95,radius:2,depth:5,pivot:80};
 assert.throws(()=>splitWheels(source,'z',1,regions),/vazia/);
 await assert.rejects(()=>editSurface(source,null,source.material,{color:'#dc2626'}),/máscara/);
});

test('atlas mask changes only painted pixels and preserves alpha',()=>{
 const pixels=new Uint8ClampedArray([128,128,128,77,100,200,30,255,50,60,70,99]);
 const mask=new Uint8ClampedArray([255,255,255,255,0,0,0,255,255,255,255,0]);
 recolorPixels(pixels,mask,'#dc2626');
 assert.ok(pixels[0]>pixels[1]);assert.equal(pixels[3],77);
 assert.deepEqual([...pixels.slice(4)],[100,200,30,255,50,60,70,99]);
});

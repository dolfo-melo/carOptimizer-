import test from 'node:test';
import assert from 'node:assert/strict';
import {fitSize,maskReference,sampleMask,uvPlan} from '../textureTools.js';
import {recolorPixels} from '../vehiclePrep.js';
test('texture budget preserves aspect ratio and never upscales',()=>{
 assert.deepEqual(fitSize(4096,2048,1024),[1024,512]);
 assert.deepEqual(fitSize(512,1024,384),[192,384]);
 assert.deepEqual(fitSize(128,256,512),[128,256]);
 assert.deepEqual(fitSize(4096,2048,0),[4096,2048]);
});
test('color sample selects similar paint, excludes dark glass and preserves source alpha',()=>{
 const data=new Uint8ClampedArray([203,23,24,255,185,31,30,255,20,23,24,255,203,23,24,0]);
 const mask=sampleMask(data,[203,23,24],32);
 assert.deepEqual([mask[3],mask[7],mask[11],mask[15]],[255,255,0,0]);
 assert.ok(maskReference(data,mask)>0);
 const copy=new Uint8ClampedArray(data);recolorPixels(copy,mask,'#0284c7',maskReference(data,mask));
 assert.ok(copy[2]>copy[0]);assert.deepEqual([...copy.slice(8)],[...data.slice(8)]);
});
test('white and dark paint convert to the selected hue instead of staying white or black',()=>{
 for(const shade of [15,235]){
  const data=new Uint8ClampedArray([shade,shade,shade,255]),mask=new Uint8ClampedArray([255,255,255,255]);
  recolorPixels(data,mask,'#dc2626',shade/255);
  assert.deepEqual([...data],[220,38,38,255]);
 }
});
test('UV sampling uses a global triangle budget across all material groups',()=>{
 const groups=Array.from({length:42},(_,i)=>({start:i*10000*3,count:10000*3}));
 const plans=uvPlan(groups,2500);let n=0;
 for(const p of plans)for(let i=p.first;i<p.count;i+=p.step)n++;
 assert.ok(n>2400&&n<=2500,n);
});
test('many tiny groups do not exceed UV triangle budget',()=>{
 const groups=Array.from({length:12000},()=>({start:0,count:3}));
 const n=uvPlan(groups,2500).reduce((n,p)=>n+(p.first<p.count?1:0),0);
 assert.ok(n<=2500);
});

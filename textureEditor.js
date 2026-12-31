import * as T from 'three';
import {PAINT_SWATCHES} from './game/vehiclesData.ts';
import {readImage,materialsOf} from './vehiclePrep.js';
import {fitSize,luminance,sampleMask,maskReference,uvPlan} from './textureTools.js';

const $=id=>document.getElementById(id);
const canvas=()=>document.createElement('canvas');
export function createTextureEditor({status,onPick,onPreview}){
 const preview=$('texturePreview'),ctx=preview.getContext('2d'),details=$('textureDetails');
 const base=canvas(),mask=canvas(),overlay=canvas(),uvLayer=canvas();
 const baseCtx=base.getContext('2d',{willReadFrequently:true}),maskCtx=mask.getContext('2d',{willReadFrequently:true}),octx=overlay.getContext('2d'),uvCtx=uvLayer.getContext('2d');
 let root=null,materials=[],replacement=null,color=null,sample=null,hasMask=false,basePixels=null,uvReady=false,baseReady=false,frame=0,sampleFrame=0,drawing=false,last=null,generation=0;
 const current=()=>materials[Number($('materialPick').value)];
 const sourceImage=()=>replacement||current()?.map?.image;
 const say=m=>$('paintFeedback').textContent=m;
 const requestDraw=()=>{if(details.open&&!frame)frame=requestAnimationFrame(()=>{frame=0;try{draw();}catch(e){say('Não foi possível exibir textura: '+e.message);}});};
 function ensureBase(){
  if(baseReady)return;
  baseCtx.clearRect(0,0,base.width,base.height);
  const im=sourceImage();if(im)baseCtx.drawImage(im,0,0,base.width,base.height);
  baseReady=true;basePixels=null;
 }
 function pixels(){ensureBase();return basePixels||(basePixels=baseCtx.getImageData(0,0,base.width,base.height));}
 function resetLayers({keepSample=false}={}){
  const im=sourceImage(),limit=matchMedia('(max-width:900px), (pointer:coarse)').matches?384:512;
  const [w,h]=im?fitSize(im.width,im.height,limit):[limit,limit];
  for(const c of [preview,base,mask,overlay,uvLayer]){c.width=w;c.height=h;}
  baseReady=uvReady=false;basePixels=null;hasMask=false;drawing=false;last=null;if(!keepSample)sample=null;
  $('textureResolution').textContent=im?im.width+' × '+im.height+' px · prévia '+w+' × '+h:'Material sem textura base';
  $('sampleValue').textContent='Toque na pintura';$('sampleSwatch').style.background='transparent';requestDraw();
 }
 function clearMask(){maskCtx.clearRect(0,0,mask.width,mask.height);sample=null;hasMask=false;$('sampleValue').textContent='Toque na pintura';$('sampleSwatch').style.background='transparent';requestDraw();say('Seleção limpa.');}
 function makeUV(){
  if(uvReady)return;
  uvReady=true;const mat=current(),map=mat?.map,groups=[],channel=map?.channel||0;
  root?.traverse(o=>{if(!o.isMesh)return;const g=o.geometry,uv=g.getAttribute(channel?'uv'+channel:'uv');if(!uv)return;
   for(const group of g.groups.length?g.groups:[{start:0,count:g.index?.count??uv.count,materialIndex:0}]){
    if((Array.isArray(o.material)?o.material[group.materialIndex]:o.material)===mat)groups.push({...group,uv,index:g.index});
   }
  });
  uvCtx.clearRect(0,0,uvLayer.width,uvLayer.height);uvCtx.strokeStyle='rgba(70,255,235,.65)';uvCtx.lineWidth=.65;uvCtx.beginPath();
  const v=new T.Vector2();map?.updateMatrix();
  for(const g of uvPlan(groups,2500))for(let j=g.first;j<g.count;j+=g.step){
   for(let k=0;k<3;k++){const i=g.start+j*3+k,idx=g.index?g.index.getX(i):i;v.set(g.uv.getX(idx),g.uv.getY(idx));if(map)map.transformUv(v);
    if(k===0)uvCtx.moveTo(v.x*uvLayer.width,v.y*uvLayer.height);else uvCtx.lineTo(v.x*uvLayer.width,v.y*uvLayer.height);
   }uvCtx.closePath();
  }
  uvCtx.stroke();
 }
 function draw(){
  if(!details.open)return;ensureBase();ctx.clearRect(0,0,preview.width,preview.height);ctx.fillStyle='#444';ctx.fillRect(0,0,preview.width,preview.height);ctx.drawImage(base,0,0);
  if(hasMask||$('wholeMaterial').checked){
   octx.clearRect(0,0,overlay.width,overlay.height);octx.globalCompositeOperation='source-over';
   if($('wholeMaterial').checked){octx.fillStyle='white';octx.fillRect(0,0,overlay.width,overlay.height);}else octx.drawImage(mask,0,0);
   octx.globalCompositeOperation='source-in';octx.fillStyle=$('showMask').checked?'#ff6b61':color||'#ff6b61';octx.fillRect(0,0,overlay.width,overlay.height);octx.globalCompositeOperation='source-over';
   ctx.globalAlpha=$('showMask').checked?.55:.70;ctx.drawImage(overlay,0,0);ctx.globalAlpha=1;
  }
  if($('showUV').checked){makeUV();ctx.drawImage(uvLayer,0,0);}
 }
 function applySample(){
  if(!sample||!sourceImage())return;
  const out=maskCtx.createImageData(mask.width,mask.height);sampleMask(pixels().data,sample,Number($('tolerance').value),out.data);maskCtx.putImageData(out,0,0);hasMask=true;requestDraw();
 }
 function sampleAt(x,y){
  if(!sourceImage()){say('Selecione um material com textura.');return false;}
  try{
   const im=pixels(),i=(Math.max(0,Math.min(im.height-1,Math.floor(y*im.height)))*im.width+Math.max(0,Math.min(im.width-1,Math.floor(x*im.width))))*4;
   if(im.data[i+3]<15){say('Toque numa área opaca da carroceria.');return false;}
   if(sampleFrame){cancelAnimationFrame(sampleFrame);sampleFrame=0;}sample=[im.data[i],im.data[i+1],im.data[i+2]];$('sampleSwatch').style.background='rgb('+sample.join(',')+')';$('sampleValue').textContent='#'+sample.map(v=>v.toString(16).padStart(2,'0')).join('').toUpperCase();
   $('wholeMaterial').checked=false;$('textureMode').value='sample';applySample();say('Seleção por cor pronta. Ajuste a tolerância ou use o pincel para corrigir.');return true;
  }catch(e){say('Não foi possível ler a textura: '+e.message);return false;}
 }
 function point(e){const r=preview.getBoundingClientRect();return {x:Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),y:Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))};}
 function stroke(e){
  if(!drawing)return;const p=point(e),a=last||p,w=mask.width,h=mask.height,rad=Number($('brushSize').value)*Math.max(w,h)/100;
  maskCtx.globalCompositeOperation=$('textureMode').value==='erase'?'destination-out':'source-over';maskCtx.strokeStyle=maskCtx.fillStyle='white';maskCtx.lineWidth=rad*2;maskCtx.lineCap='round';
  maskCtx.beginPath();maskCtx.moveTo(a.x*w,a.y*h);maskCtx.lineTo(p.x*w,p.y*h);maskCtx.stroke();maskCtx.beginPath();maskCtx.arc(p.x*w,p.y*h,rad,0,Math.PI*2);maskCtx.fill();maskCtx.globalCompositeOperation='source-over';
  last=p;hasMask=true;requestDraw();
 }
 preview.onpointerdown=e=>{
  if(!root||!sourceImage()||$('materialPanel').disabled)return;
  if(sampleFrame){cancelAnimationFrame(sampleFrame);sampleFrame=0;applySample();}
  if($('textureMode').value==='sample'){const p=point(e);sampleAt(p.x,p.y);return;}
  $('wholeMaterial').checked=false;drawing=true;last=null;preview.setPointerCapture(e.pointerId);stroke(e);
 };
 preview.onpointermove=stroke;preview.onpointerup=preview.onpointercancel=()=>{drawing=false;last=null;};
 $('tolerance').oninput=()=>{$('toleranceOut').textContent=$('tolerance').value;if(sample&&!sampleFrame)sampleFrame=requestAnimationFrame(()=>{sampleFrame=0;try{applySample();}catch(e){say(e.message);}});};
 $('showUV').onchange=$('showMask').onchange=$('wholeMaterial').onchange=requestDraw;
 details.ontoggle=()=>{if(details.open)requestDraw();else if(frame){cancelAnimationFrame(frame);frame=0;}};
 $('clearMask').onclick=clearMask;
 $('pickOnCar').onclick=()=>{if(!current()?.map||!sourceImage()){say('Conta-gotas 3D requer uma textura UV existente. Use o mapa abaixo.');return;}onPick(current());};
 function pickUV(mat,uv){
  if(mat!==current()||!uv){say('Toque na superfície do material selecionado.');return false;}
  const v=uv.clone();mat.map?.updateMatrix();mat.map?.transformUv(v);const ok=sampleAt(v.x,v.y);
  if(ok){details.open=true;details.scrollIntoView({behavior:'smooth',block:'start'});}return ok;
 }
 function clearPaint(){color=null;$('paintName').textContent='Sem pintura';for(const el of $('palette').children)el.setAttribute('aria-pressed','false');requestDraw();}
 $('clearPaint').onclick=clearPaint;
 for(const sw of PAINT_SWATCHES){
  const b=document.createElement('button');b.type='button';b.className='swatch';b.style.background=sw.hex;b.title=sw.name;b.setAttribute('aria-label',sw.name);b.setAttribute('aria-pressed','false');
  b.onclick=()=>{color=sw.hex;$('paintName').textContent=sw.name;for(const el of $('palette').children)el.setAttribute('aria-pressed',String(el===b));requestDraw();say(hasMask||$('wholeMaterial').checked?'Cor escolhida. Confira na prévia 3D.':'Agora toque na pintura original na textura ou no carro.');};$('palette').append(b);
 }
 function resetMaterial(){
  generation++;if(sampleFrame){cancelAnimationFrame(sampleFrame);sampleFrame=0;}replacement=null;$('textureName').textContent='Original';clearPaint();$('wholeMaterial').checked=false;$('roughness').value='';$('metalness').value='';$('showUV').checked=false;
  $('textureMode').value='sample';$('tolerance').value=32;$('toleranceOut').textContent='32';
  resetLayers();say('Escolha a cor nova e toque na pintura original.');
 }
 $('materialPick').onchange=resetMaterial;
 $('textureFile').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;const ticket=++generation;try{const im=await readImage(f);if(ticket!==generation)return;replacement=im;resetLayers();$('textureName').textContent=f.name;say('Textura selecionada. Confira ou escolha a nova cor.');}catch(e){if(ticket===generation)say(e.message);}};
 $('restoreTexture').onclick=()=>{generation++;if(sampleFrame){cancelAnimationFrame(sampleFrame);sampleFrame=0;}replacement=null;$('textureName').textContent='Original';resetLayers();};
 $('maskFile').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;const ticket=++generation;try{
  const im=await readImage(f);if(ticket!==generation)return;maskCtx.clearRect(0,0,mask.width,mask.height);maskCtx.drawImage(im,0,0,mask.width,mask.height);
  const img=maskCtx.getImageData(0,0,mask.width,mask.height),d=img.data;
  for(let i=0;i<d.length;i+=4){d[i+3]*=luminance(d[i],d[i+1],d[i+2]);d[i]=d[i+1]=d[i+2]=255;}maskCtx.putImageData(img,0,0);
  sample=null;hasMask=true;$('sampleSwatch').style.background='transparent';$('sampleValue').textContent='Máscara importada';$('wholeMaterial').checked=false;requestDraw();say('Máscara importada.');
 }catch(e){if(ticket===generation)say(e.message);}};
 function reset(model){
  root=model;materials=materialsOf(root);
  $('materialPick').replaceChildren(...materials.map((m,i)=>new Option((m.name||'Material '+(i+1))+(m.map?' · textura':''),i)));
  const preferred=materials.findIndex(m=>/body|paint|carroceria/i.test(m.name));if(preferred>=0)$('materialPick').value=preferred;
  $('editResolution').value=matchMedia('(max-width:900px), (pointer:coarse)').matches?'1024':'2048';resetMaterial();
 }
 function options(limit=Number($('editResolution').value)){
  if(sampleFrame){cancelAnimationFrame(sampleFrame);sampleFrame=0;applySample();}
  const value=id=>{const el=$(id);if(!el.checkValidity())throw Error('Acabamento deve estar entre 0 e 1.');return el.value===''?null:Number(el.value);};
  const whole=$('wholeMaterial').checked;let reference=sample?luminance(...sample):.5;
  if(color&&!whole&&sourceImage()&&hasMask){const measured=maskReference(pixels().data,maskCtx.getImageData(0,0,mask.width,mask.height).data);if(measured==null)throw Error('Seleção vazia. Toque na pintura ou desenhe a máscara.');reference=measured;}
  if(color&&whole&&sourceImage()){const d=pixels().data;let sum=0,n=0;for(let i=0;i<d.length;i+=4)if(d[i+3]){sum+=luminance(d[i],d[i+1],d[i+2]);n++;}if(n)reference=sum/n;}
  let selectedMask=null;if(hasMask){selectedMask=canvas();selectedMask.width=mask.width;selectedMask.height=mask.height;selectedMask.getContext('2d').drawImage(mask,0,0);}
  return {replacement,mask:selectedMask,color,whole,roughness:value('roughness'),metalness:value('metalness'),limit,reference};
 }
 $('previewPaint').onclick=async()=>{try{await onPreview(current(),options(512));}catch(e){say(e.message);status(e.message,'error');}};
 return {reset,current,options,pickUV};
}

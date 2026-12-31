import * as T from 'three';
import {createPaintHistory} from './paintHistory.js';
import {PAINT_SWATCHES} from './game/vehiclesData.ts';
import {readImage,materialsOf} from './vehiclePrep.js';
import {fitSize,luminance,sampleMask,maskReference,uvPlan,localProtection,effectiveMask,grayscaleMask} from './textureTools.js';

const $=id=>document.getElementById(id);
const canvas=()=>document.createElement('canvas');
export function createTextureEditor({status,onPick,onPreview,onSave,onPackage,onRevertExport}){
 const preview=$('texturePreview'),ctx=preview.getContext('2d'),details=$('textureDetails');
 const base=canvas(),mask=canvas(),protection=canvas(),overlay=canvas(),uvLayer=canvas();
 const baseCtx=base.getContext('2d',{willReadFrequently:true}),maskCtx=mask.getContext('2d',{willReadFrequently:true}),protectCtx=protection.getContext('2d',{willReadFrequently:true}),octx=overlay.getContext('2d'),uvCtx=uvLayer.getContext('2d');
 let root=null,materials=[],replacement=null,replacementFile=null,color=null,sample=null,hasMask=false,hasProtection=false,basePixels=null,uvReady=false,baseReady=false,frame=0,sampleFrame=0,drawing=false,last=null,generation=0;
 const current=()=>materials[Number($('materialPick').value)];
 const sourceImage=()=>replacement||current()?.map?.image;
 const say=m=>$('paintFeedback').textContent=m;
 const history=createPaintHistory(6);let lastTolerance=32,toleranceGesture=false;
 function updateHistory(){ $('undoPaint').disabled=!history.canUndo;$('redoPaint').disabled=!history.canRedo; }
 function flushSample(){if(sampleFrame){cancelAnimationFrame(sampleFrame);sampleFrame=0;applySample();}}
 function snapshot(tolerance=Number($('tolerance').value)){
  return {color,sample:sample?.slice()||null,whole:$('wholeMaterial').checked,tolerance,hasMask,hasProtection,mask:hasMask?maskCtx.getImageData(0,0,mask.width,mask.height):null,protection:hasProtection?protectCtx.getImageData(0,0,protection.width,protection.height):null};
 }
 function remember(tolerance){history.record(snapshot(tolerance));updateHistory();}
 function restore(s){
  if(!s)return; if(sampleFrame){cancelAnimationFrame(sampleFrame);sampleFrame=0;}
  color=s.color;sample=s.sample;hasMask=s.hasMask;hasProtection=s.hasProtection;maskCtx.clearRect(0,0,mask.width,mask.height);protectCtx.clearRect(0,0,protection.width,protection.height);
  if(s.mask)maskCtx.putImageData(s.mask,0,0);if(s.protection)protectCtx.putImageData(s.protection,0,0);
  $('wholeMaterial').checked=s.whole;$('tolerance').value=s.tolerance;$('toleranceOut').textContent=s.tolerance;lastTolerance=s.tolerance;toleranceGesture=false;
  const sw=PAINT_SWATCHES.find(v=>v.hex===color);$('paintName').textContent=sw?.name||'Sem pintura';for(const el of $('palette').children)el.setAttribute('aria-pressed',String(!!sw&&el.title===sw.name));
  $('sampleSwatch').style.background=sample?'rgb('+sample.join(',')+')':'transparent';$('sampleValue').textContent=sample?'#'+sample.map(v=>v.toString(16).padStart(2,'0')).join('').toUpperCase():hasMask?'Seleção restaurada':'Toque na pintura';
  requestDraw();updateHistory();
 }
 $('undoPaint').onclick=()=>{flushSample();restore(history.undo(snapshot()));say('Última alteração desfeita. Abra a prévia 3D para conferir.');};
 $('redoPaint').onclick=()=>{flushSample();restore(history.redo(snapshot()));say('Alteração refeita. Abra a prévia 3D para conferir.');};

 const requestDraw=()=>{if(details.open&&!frame)frame=requestAnimationFrame(()=>{frame=0;try{draw();}catch(e){say('Não foi possível exibir textura: '+e.message);}});};
 function ensureBase(){
  if(baseReady)return;
  baseCtx.clearRect(0,0,base.width,base.height);
  const im=sourceImage();if(im)baseCtx.drawImage(im,0,0,base.width,base.height);
  baseReady=true;basePixels=null;
 }
 function pixels(){ensureBase();return basePixels||(basePixels=baseCtx.getImageData(0,0,base.width,base.height));}
 function resetLayers({keepSample=false}={}){
  history.clear();updateHistory();toleranceGesture=false;lastTolerance=Number($('tolerance').value);
  const im=sourceImage(),limit=matchMedia('(max-width:900px), (pointer:coarse)').matches?384:512;
  const [w,h]=im?fitSize(im.width,im.height,limit):[limit,limit];
  for(const c of [preview,base,mask,protection,overlay,uvLayer]){c.width=w;c.height=h;}
  baseReady=uvReady=false;basePixels=null;hasMask=false;hasProtection=false;drawing=false;last=null;if(!keepSample)sample=null;
  $('textureResolution').textContent=im?im.width+' × '+im.height+' px · prévia '+w+' × '+h:'Material sem textura base';
  $('sampleValue').textContent='Toque na pintura';$('sampleSwatch').style.background='transparent';requestDraw();
 }
 function clearMask(){flushSample();remember();maskCtx.clearRect(0,0,mask.width,mask.height);sample=null;hasMask=false;$('sampleValue').textContent='Toque na pintura';$('sampleSwatch').style.background='transparent';requestDraw();say('Seleção limpa.');}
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
  if((color||$('showMask').checked)&&(hasMask||$('wholeMaterial').checked)){
   octx.clearRect(0,0,overlay.width,overlay.height);octx.globalCompositeOperation='source-over';
   if($('wholeMaterial').checked){octx.fillStyle='white';octx.fillRect(0,0,overlay.width,overlay.height);}else octx.drawImage(mask,0,0);
   if(hasProtection){octx.globalCompositeOperation='destination-out';octx.drawImage(protection,0,0);}
   octx.globalCompositeOperation='source-in';octx.fillStyle=$('showMask').checked?'#ff6b61':color||'#ff6b61';octx.fillRect(0,0,overlay.width,overlay.height);octx.globalCompositeOperation='source-over';
   ctx.globalAlpha=$('showMask').checked?.55:.70;ctx.drawImage(overlay,0,0);ctx.globalAlpha=1;
  }
  if(hasProtection&&$('showMask').checked){
   octx.clearRect(0,0,overlay.width,overlay.height);octx.drawImage(protection,0,0);octx.globalCompositeOperation='source-in';octx.fillStyle='#00e0ff';octx.fillRect(0,0,overlay.width,overlay.height);octx.globalCompositeOperation='source-over';ctx.globalAlpha=.6;ctx.drawImage(overlay,0,0);ctx.globalAlpha=1;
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
   flushSample();remember();sample=[im.data[i],im.data[i+1],im.data[i+2]];$('sampleSwatch').style.background='rgb('+sample.join(',')+')';$('sampleValue').textContent='#'+sample.map(v=>v.toString(16).padStart(2,'0')).join('').toUpperCase();
   $('wholeMaterial').checked=false;$('textureMode').value='sample';applySample();say('Seleção por cor pronta. Ajuste a tolerância ou use o pincel para corrigir.');return true;
  }catch(e){say('Não foi possível ler a textura: '+e.message);return false;}
 }
 function point(e){const r=preview.getBoundingClientRect();return {x:Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),y:Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))};}
 function protectAt(x,y){
  if(!sourceImage())return false;
  try{flushSample();remember();const im=pixels(),rad=T.MathUtils.clamp(Number($('protectRadius').value)||8,2,35)*Math.max(im.width,im.height)/100;
   if($('protectMode').value==='circle'){protectCtx.fillStyle='white';protectCtx.beginPath();protectCtx.arc(x*im.width,y*im.height,rad,0,Math.PI*2);protectCtx.fill();}
   else{const patch=protectCtx.createImageData(im.width,im.height);patch.data.set(localProtection(im.data,im.width,im.height,x,y,rad,Number($('protectTolerance').value)||35));
   const temp=canvas();temp.width=im.width;temp.height=im.height;temp.getContext('2d').putImageData(patch,0,0);protectCtx.drawImage(temp,0,0);}hasProtection=true;$('showMask').checked=true;requestDraw();say('Detalhe protegido: a pintura não altera esta região. Repita nos outros faróis/lanternas.');return true;
  }catch(e){say(e.message);return false;}
 }
 function stroke(e){
  if(!drawing)return;const p=point(e),a=last||p,w=mask.width,h=mask.height,rad=Number($('brushSize').value)*Math.max(w,h)/100,mode=$('textureMode').value;
  const isProtect=mode==='protectBrush'||mode==='unprotect',c=isProtect?protectCtx:maskCtx;
  c.globalCompositeOperation=mode==='erase'||mode==='unprotect'?'destination-out':'source-over';c.strokeStyle=c.fillStyle='white';c.lineWidth=rad*2;c.lineCap='round';
  c.beginPath();c.moveTo(a.x*w,a.y*h);c.lineTo(p.x*w,p.y*h);c.stroke();c.beginPath();c.arc(p.x*w,p.y*h,rad,0,Math.PI*2);c.fill();c.globalCompositeOperation='source-over';
  last=p;if(isProtect){hasProtection=true;$('showMask').checked=true;}else hasMask=true;requestDraw();
 }
 preview.onpointerdown=e=>{
  if(!root||!sourceImage()||$('materialPanel').disabled)return;
  if(sampleFrame){cancelAnimationFrame(sampleFrame);sampleFrame=0;applySample();}
  if($('textureMode').value==='sample'){const p=point(e);sampleAt(p.x,p.y);return;}
  if($('textureMode').value==='protectSample'){const p=point(e);protectAt(p.x,p.y);return;}
  remember();if(!['protectBrush','unprotect'].includes($('textureMode').value))$('wholeMaterial').checked=false;drawing=true;last=null;preview.setPointerCapture(e.pointerId);stroke(e);
 };
 preview.onpointermove=stroke;preview.onpointerup=preview.onpointercancel=()=>{drawing=false;last=null;};
 $('tolerance').oninput=()=>{if(!toleranceGesture){remember(lastTolerance);toleranceGesture=true;}lastTolerance=Number($('tolerance').value);$('toleranceOut').textContent=$('tolerance').value;if(sample&&!sampleFrame)sampleFrame=requestAnimationFrame(()=>{sampleFrame=0;try{applySample();}catch(e){say(e.message);}});};
 $('tolerance').onchange=()=>{flushSample();toleranceGesture=false;};
 $('showUV').onchange=$('showMask').onchange=requestDraw;
 $('wholeMaterial').onchange=()=>{flushSample();const s=snapshot();s.whole=!s.whole;history.record(s);updateHistory();requestDraw();};
 details.ontoggle=()=>{if(details.open)requestDraw();else if(frame){cancelAnimationFrame(frame);frame=0;}};
 $('clearMask').onclick=clearMask;
 $('clearProtection').onclick=()=>{flushSample();remember();protectCtx.clearRect(0,0,protection.width,protection.height);hasProtection=false;requestDraw();say('Proteção removida.');};
 $('pickOnCar').onclick=()=>{if(!current()?.map||!sourceImage()){say('Conta-gotas 3D requer uma textura UV existente. Use o mapa abaixo.');return;}onPick(current(),'sample');};
 $('protectOnCar').onclick=()=>{if(!current()?.map||!sourceImage()){say('Selecione um material com textura UV.');return;}onPick(current(),'protect');};
 function pickUV(mat,uv,action='sample'){
  if(mat!==current()||!uv){say('Toque na superfície do material selecionado.');return false;}
  const v=uv.clone();mat.map?.updateMatrix();mat.map?.transformUv(v);const ok=action==='protect'?protectAt(v.x,v.y):sampleAt(v.x,v.y);
  if(ok){details.open=true;details.scrollIntoView({behavior:'smooth',block:'start'});}return ok;
 }
 function clearPaint(){color=null;$('paintName').textContent='Sem pintura';for(const el of $('palette').children)el.setAttribute('aria-pressed','false');requestDraw();}
 function revertColor(){flushSample();if(color!==null){remember();clearPaint();}}
 $('clearPaint').onclick=async()=>{revertColor();try{await onPreview(current(),options(512));say('Pintura revertida na prévia. Máscara e proteção mantidas. O GLB salvo não mudou.');}catch(e){say(e.message);}};
 $('revertPaintGLB').onclick=async()=>{if(!root||$('materialPanel').disabled)return;if(!confirm('Gerar uma nova cópia otimizada sem a cor aplicada? A cópia otimizada anterior será substituída; o GLB original e a máscara serão mantidos.'))return;revertColor();await onRevertExport();};

 for(const sw of PAINT_SWATCHES){
  const b=document.createElement('button');b.type='button';b.className='swatch';b.style.background=sw.hex;b.title=sw.name;b.setAttribute('aria-label',sw.name);b.setAttribute('aria-pressed','false');
  b.onclick=()=>{if(color!==sw.hex){flushSample();remember();}color=sw.hex;$('paintName').textContent=sw.name;for(const el of $('palette').children)el.setAttribute('aria-pressed',String(el===b));requestDraw();say(hasMask||$('wholeMaterial').checked?'Cor escolhida. Confira na prévia 3D.':'Agora toque na pintura original na textura ou no carro.');};$('palette').append(b);
 }
 function resetMaterial(){
  generation++;if(sampleFrame){cancelAnimationFrame(sampleFrame);sampleFrame=0;}replacement=null;replacementFile=null;$('textureName').textContent='Original';clearPaint();$('wholeMaterial').checked=false;$('roughness').value='';$('metalness').value='';$('showUV').checked=false;
  $('textureMode').value='sample';$('tolerance').value=32;$('toleranceOut').textContent='32';
  $('protectRadius').value=8;$('protectTolerance').value=35;$('protectMode').value='local';resetLayers();say('Escolha a cor nova e toque na pintura original.');
 }
 $('materialPick').onchange=resetMaterial;
 $('textureFile').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;const ticket=++generation;try{const im=await readImage(f);if(ticket!==generation)return;replacement=im;replacementFile=f;resetLayers();$('textureName').textContent=f.name;say('Textura selecionada. Confira ou escolha a nova cor.');}catch(e){if(ticket===generation)say(e.message);}};
 $('restoreTexture').onclick=()=>{generation++;if(sampleFrame){cancelAnimationFrame(sampleFrame);sampleFrame=0;}replacement=null;replacementFile=null;$('textureName').textContent='Original';resetLayers();};
 $('maskFile').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;const ticket=++generation;try{
  const im=await readImage(f);if(ticket!==generation)return;flushSample();remember();maskCtx.clearRect(0,0,mask.width,mask.height);maskCtx.drawImage(im,0,0,mask.width,mask.height);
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
 function combined(){
  const selected=canvas();selected.width=mask.width;selected.height=mask.height;
  const c=selected.getContext('2d'),a=maskCtx.getImageData(0,0,mask.width,mask.height),p=protectCtx.getImageData(0,0,mask.width,mask.height),img=c.createImageData(mask.width,mask.height);
  img.data.set(effectiveMask(a.data,p.data,$('wholeMaterial').checked));c.putImageData(img,0,0);return {canvas:selected,data:img.data};
 }
 function options(limit=Number($('editResolution').value)){
  if(sampleFrame){cancelAnimationFrame(sampleFrame);sampleFrame=0;applySample();}
  const value=id=>{const el=$(id);if(!el.checkValidity())throw Error('Acabamento deve estar entre 0 e 1.');return el.value===''?null:Number(el.value);};
  const whole=$('wholeMaterial').checked;let reference=sample?luminance(...sample):.5,selectedMask=null;
  if(sourceImage()&&(hasMask||whole)){
   const selected=combined(),measured=maskReference(pixels().data,selected.data);
   if(measured==null&&color)throw Error('Seleção vazia. Toque na pintura ou desenhe a máscara.');
   if(measured!=null){reference=measured;selectedMask=selected.canvas;}
  }
  return {replacement,mask:selectedMask,color,whole:whole&&!sourceImage(),roughness:value('roughness'),metalness:value('metalness'),limit,reference};
 }
 const png=c=>new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error('Não foi possível criar PNG.')),'image/png'));
 async function draft(){
  if(sampleFrame){cancelAnimationFrame(sampleFrame);sampleFrame=0;applySample();}
  return {version:1,materialIndex:Number($('materialPick').value),mask:hasMask?await png(mask):null,protection:hasProtection?await png(protection):null,replacementFile,color,sample,tolerance:Number($('tolerance').value),whole:$('wholeMaterial').checked,roughness:$('roughness').value,metalness:$('metalness').value,resolution:$('editResolution').value,protectRadius:$('protectRadius').value,protectTolerance:$('protectTolerance').value,protectMode:$('protectMode').value};
 }
 async function restoreDraft(d){
  if(!d||d.version!==1||!materials[d.materialIndex])return false;
  $('materialPick').value=d.materialIndex;resetMaterial();
  if(d.replacementFile){replacement=await readImage(d.replacementFile);replacementFile=d.replacementFile;$('textureName').textContent=d.replacementFile.name||'Textura salva';resetLayers();}
  if(d.mask){const im=await readImage(d.mask);maskCtx.drawImage(im,0,0,mask.width,mask.height);hasMask=true;}
  if(d.protection){const im=await readImage(d.protection);protectCtx.drawImage(im,0,0,protection.width,protection.height);hasProtection=true;}
  if(d.color){const sw=PAINT_SWATCHES.find(s=>s.hex===d.color);if(sw){color=d.color;$('paintName').textContent=sw.name;for(const el of $('palette').children)el.setAttribute('aria-pressed',String(el.title===sw.name));}}
  sample=Array.isArray(d.sample)?d.sample:null;
  if(sample){$('sampleSwatch').style.background='rgb('+sample.join(',')+')';$('sampleValue').textContent='#'+sample.map(v=>v.toString(16).padStart(2,'0')).join('').toUpperCase();}
  $('tolerance').value=d.tolerance??32;$('toleranceOut').textContent=$('tolerance').value;lastTolerance=Number($('tolerance').value);$('wholeMaterial').checked=!!d.whole;$('roughness').value=d.roughness??'';$('metalness').value=d.metalness??'';$('editResolution').value=d.resolution??'1024';$('protectRadius').value=d.protectRadius??8;$('protectTolerance').value=d.protectTolerance??35;$('protectMode').value=d.protectMode??'local';
  requestDraw();say('Máscara e proteção recuperadas da biblioteca.');return true;
 }
 async function portableMask(){
  if(!sourceImage()||(!hasMask&&!$('wholeMaterial').checked))throw Error('Selecione a carroceria na textura antes de exportar.');
  const opts=options(),selected=combined();if(maskReference(pixels().data,selected.data)==null)throw Error('A máscara está vazia.');
  const c=canvas();c.width=mask.width;c.height=mask.height;const ctx=c.getContext('2d'),im=ctx.createImageData(c.width,c.height);im.data.set(grayscaleMask(selected.data));ctx.putImageData(im,0,0);
  return {blob:await png(c),width:c.width,height:c.height,reference:opts.reference,color:opts.color};
 }
 $('savePaintMask').onclick=async()=>{try{await onSave();}catch(e){say(e.message);}};
 $('preparePaintPackage').onclick=async()=>{try{await onPackage();}catch(e){say(e.message);}};
 $('previewPaint').onclick=async()=>{try{await onPreview(current(),options(512));}catch(e){say(e.message);status(e.message,'error');}};
 return {reset,current,options,pickUV,draft,restoreDraft,portableMask};
}

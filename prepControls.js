import * as T from 'three';
import {WHEEL_NAMES,wheelDefaults,materialsOf,readImage,splitWheels,editSurface} from './vehiclePrep.js';
import {PAINT_SWATCHES} from './game/vehiclesData.ts';

export function createPrepControls({status,onPose}){
 const $=id=>document.getElementById(id),fields=['along','height','radius','depth','pivot'];
 const names=['Dianteira esquerda','Dianteira direita','Traseira esquerda','Traseira direita'];
 let root=null,materials=[],regions=[],replacement=null,mask=null,color=null,hasMask=false,drawing=false;
 const preview=$('texturePreview'),ctx=preview.getContext('2d');
 for(const [i,name] of names.entries())$('wheelPick').add(new Option(name,i));
 for(const sw of PAINT_SWATCHES){
  const b=document.createElement('button');b.type='button';b.className='swatch';b.style.background=sw.hex;b.title=sw.name;b.setAttribute('aria-label',sw.name);b.setAttribute('aria-pressed','false');
  b.onclick=()=>{color=sw.hex;$('paintName').textContent=sw.name;for(const el of $('palette').children)el.setAttribute('aria-pressed',String(el===b));};$('palette').append(b);
 }
 function current(){return materials[Number($('materialPick').value)];}
 function sourceImage(){return replacement||current()?.map?.image;}
 function resetMask(){
  const im=sourceImage(),ratio=im?im.width/im.height:1;preview.width=Math.max(1,Math.round(512*Math.min(1,ratio)));preview.height=Math.max(1,Math.round(512*Math.min(1,1/ratio)));
  mask=document.createElement('canvas');mask.width=preview.width;mask.height=preview.height;const m=mask.getContext('2d');m.fillStyle='black';m.fillRect(0,0,mask.width,mask.height);hasMask=false;draw();
 }
 function draw(){
  ctx.clearRect(0,0,preview.width,preview.height);ctx.fillStyle='#444';ctx.fillRect(0,0,preview.width,preview.height);const im=sourceImage();if(im)ctx.drawImage(im,0,0,preview.width,preview.height);
  if(mask&&hasMask){const overlay=document.createElement('canvas');overlay.width=mask.width;overlay.height=mask.height;const c=overlay.getContext('2d'),d=mask.getContext('2d').getImageData(0,0,mask.width,mask.height);for(let i=0;i<d.data.length;i+=4){const a=d.data[i]*.55;d.data[i]=255;d.data[i+1]=80;d.data[i+2]=70;d.data[i+3]=a;}c.putImageData(d,0,0);ctx.drawImage(overlay,0,0);}
  if($('showUV').checked&&root){ctx.strokeStyle='rgba(80,245,240,.45)';ctx.lineWidth=.45;ctx.beginPath();root.traverse(o=>{
   if(!o.isMesh)return;const g=o.geometry,uv=g.getAttribute(current()?.map?.channel?'uv'+current().map.channel:'uv');if(!uv)return;const groups=g.groups.length?g.groups:[{start:0,count:g.index?.count??uv.count,materialIndex:0}];
   for(const group of groups){if((Array.isArray(o.material)?o.material[group.materialIndex]:o.material)!==current())continue;const count=group.count,step=Math.max(3,Math.ceil(count/45000/3)*3);for(let i=group.start;i+2<group.start+count;i+=step){for(let j=0;j<3;j++){const k=g.index?g.index.getX(i+j):i+j;const u=uv.getX(k),v=uv.getY(k);const x=u*preview.width,y=(current()?.map?.flipY?1-v:v)*preview.height;j?ctx.lineTo(x,y):ctx.moveTo(x,y);}ctx.closePath();}}
  });ctx.stroke();}
 }
 function paint(e){
  if(!drawing||!mask||!sourceImage()||$('wholeMaterial').checked)return;
  const r=preview.getBoundingClientRect(),m=mask.getContext('2d');m.fillStyle=$('eraseMask').checked?'black':'white';m.beginPath();m.arc((e.clientX-r.left)/r.width*mask.width,(e.clientY-r.top)/r.height*mask.height,Number($('brushSize').value)*mask.width/100,0,Math.PI*2);m.fill();hasMask=true;draw();
 }
 preview.onpointerdown=e=>{if(!root||!sourceImage()||$('materialPanel').disabled)return;drawing=true;preview.setPointerCapture(e.pointerId);paint(e);};preview.onpointermove=paint;preview.onpointerup=preview.onpointercancel=()=>{drawing=false;};
 $('showUV').onchange=draw;$('clearMask').onclick=resetMask;
 $('textureFile').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;const model=root,mat=current();try{const image=await readImage(f);if(root!==model||current()!==mat)return;replacement=image;resetMask();$('textureName').textContent=f.name;status('Textura selecionada. Otimize a cópia para aplicar.');}catch(e){status(e.message,'error');}};
 $('restoreTexture').onclick=()=>{replacement=null;$('textureName').textContent='Original';resetMask();};
 $('maskFile').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;const model=root,mat=current();try{const im=await readImage(f);if(root!==model||current()!==mat)return;mask.getContext('2d').drawImage(im,0,0,mask.width,mask.height);hasMask=true;draw();}catch(e){status(e.message,'error');}};
 function clearPaint(){color=null;$('paintName').textContent='Sem pintura';for(const el of $('palette').children)el.setAttribute('aria-pressed','false');}
 $('clearPaint').onclick=clearPaint;
 function resetMaterial(){replacement=null;$('textureName').textContent='Original';clearPaint();$('wholeMaterial').checked=false;$('roughness').value='';$('metalness').value='';resetMask();}
 $('materialPick').onchange=resetMaterial;
 function syncWheel(){const r=regions[Number($('wheelPick').value)];if(!r)return;for(const k of fields)$('wheel_'+k).value=r[k];}
 function resetRegions(){if(root){regions=wheelDefaults(root,$('longAxis').value,Number($('frontSign').value));syncWheel();}}
 $('wheelPick').onchange=syncWheel;$('longAxis').onchange=resetRegions;$('frontSign').onchange=resetRegions;$('resetWheels').onclick=resetRegions;
 for(const k of fields)$('wheel_'+k).oninput=()=>{const r=regions[Number($('wheelPick').value)];if(r)r[k]=Number($('wheel_'+k).value);};
 const pose=()=>onPose(Number($('wheelSpin').value)*Math.PI/180,Number($('wheelSteer').value)*Math.PI/180);
 $('wheelSpin').oninput=$('wheelSteer').oninput=pose;$('resetPose').onclick=()=>{$('wheelSpin').value=0;$('wheelSteer').value=0;pose();};
 $('scale125').onclick=()=>{$('modelScale').value=125;};
 function reset(model,settings){
  root=model;materials=materialsOf(root);$('materialPick').replaceChildren(...materials.map((m,i)=>new Option((m.name||'Material '+(i+1))+(m.map?' · textura':''),i)));
  resetMaterial();$('splitWheels').checked=Boolean(settings?.split);$('modelScale').value=settings?.scale??100;
  if(root){const {x,z}=new T.Box3().setFromObject(root).getSize(new T.Vector3());$('longAxis').value=settings?.axis||(x>=z?'x':'z');$('frontSign').value=settings?.front??1;resetRegions();if(settings?.regions?.length===4){regions=settings.regions.map(r=>({...r}));syncWheel();}}
  $('wheelSpin').value=$('wheelSteer').value=0;$('wheelReport').textContent='Ajuste os recortes e gere uma cópia para conferir.';
 }
 function settings(){const scale=Number($('modelScale').value);if(!Number.isFinite(scale)||scale<25||scale>300)throw Error('Escala deve estar entre 25% e 300%.');return {scale,split:$('splitWheels').checked,axis:$('longAxis').value,front:Number($('frontSign').value),regions:regions.map(r=>({...r}))};}
 function prepare(original,s){
  for(const r of s.regions)for(const k of fields)if(s.split&&(!Number.isFinite(r[k])||r[k]<Number($('wheel_'+k).min)||r[k]>Number($('wheel_'+k).max)))throw Error('Verifique os ajustes das rodas.');
  const split=s.split?splitWheels(original,s.axis,s.front,s.regions):null;
  const working=split?.root||original.clone(true);
  let clean=()=>{};
  try{
   const value=id=>{const el=$(id);if(!el.checkValidity())throw Error('Acabamento deve estar entre 0 e 1.');return el.value===''?null:Number(el.value);};
   clean=editSurface(working,split?.body,current(),{replacement,mask:hasMask?mask:null,color,whole:$('wholeMaterial').checked,roughness:value('roughness'),metalness:value('metalness')});
   const wrapper=new T.Group();wrapper.name='vehicle';wrapper.scale.setScalar(s.scale/100);wrapper.add(working);
   if(split)$('wheelReport').textContent='Triângulos selecionados: '+names.map((n,i)=>n+': '+split.counts[i].toLocaleString('pt-BR')).join(' · ')+'. Confira o teste de rotação.';
   return {root:wrapper,dispose:()=>{clean();split?.dispose();}};
  }catch(e){clean();split?.dispose();throw e;}
 }
 function enable(has,busy,hasOpt){$('wheelPanel').disabled=$('materialPanel').disabled=$('scalePanel').disabled=!has||busy;$('posePanel').disabled=!hasOpt||busy;}
 return {reset,settings,prepare,enable,pose};
}

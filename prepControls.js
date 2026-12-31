import * as T from 'three';
import {wheelDefaults,splitWheels,editSurface} from './vehiclePrep.js';
import {createTextureEditor} from './textureEditor.js';

export function createPrepControls({status,onPose,onPick,onPreview,onSave,onPackage,onRevertExport}){
 const $=id=>document.getElementById(id),fields=['along','height','radius','depth','pivot'];
 const names=['Dianteira esquerda','Dianteira direita','Traseira esquerda','Traseira direita'];
 let root=null,regions=[];
 const texture=createTextureEditor({status,onPick,onPreview,onSave,onPackage,onRevertExport});
 for(const [i,name] of names.entries())$('wheelPick').add(new Option(name,i));
 function syncWheel(){const r=regions[Number($('wheelPick').value)];if(!r)return;for(const k of fields)$('wheel_'+k).value=r[k];}
 function resetRegions(){if(root){regions=wheelDefaults(root,$('longAxis').value,Number($('frontSign').value));syncWheel();}}
 $('wheelPick').onchange=syncWheel;$('longAxis').onchange=resetRegions;$('frontSign').onchange=resetRegions;$('resetWheels').onclick=resetRegions;
 for(const k of fields)$('wheel_'+k).oninput=()=>{const r=regions[Number($('wheelPick').value)];if(r)r[k]=Number($('wheel_'+k).value);};
 const pose=()=>onPose(Number($('wheelSpin').value)*Math.PI/180,Number($('wheelSteer').value)*Math.PI/180);
 $('wheelSpin').oninput=$('wheelSteer').oninput=pose;$('resetPose').onclick=()=>{$('wheelSpin').value=0;$('wheelSteer').value=0;pose();};
 $('scale125').onclick=()=>{$('modelScale').value=125;};
 function reset(model,settings){
  root=model;texture.reset(model);$('splitWheels').checked=Boolean(settings?.split);$('modelScale').value=settings?.scale??100;
  if(root){const {x,z}=new T.Box3().setFromObject(root).getSize(new T.Vector3());$('longAxis').value=settings?.axis||(x>=z?'x':'z');$('frontSign').value=settings?.front??1;resetRegions();if(settings?.regions?.length===4){regions=settings.regions.map(r=>({...r}));syncWheel();}}
  $('wheelSpin').value=$('wheelSteer').value=0;$('wheelReport').textContent='Ajuste os recortes e gere uma cópia para conferir.';
 }
 function settings(){const scale=Number($('modelScale').value);if(!Number.isFinite(scale)||scale<25||scale>300)throw Error('Escala deve estar entre 25% e 300%.');return {scale,split:$('splitWheels').checked,axis:$('longAxis').value,front:Number($('frontSign').value),regions:regions.map(r=>({...r}))};}
 async function prepare(original,s,{unpainted=false,targetName=null}={}){
  for(const r of s.regions)for(const k of fields)if(s.split&&(!Number.isFinite(r[k])||r[k]<Number($('wheel_'+k).min)||r[k]>Number($('wheel_'+k).max)))throw Error('Verifique os ajustes das rodas.');
  const split=s.split?splitWheels(original,s.axis,s.front,s.regions):null;
  const working=split?.root||original.clone(true);
  let clean=()=>{};
  try{
   const opts=texture.options(s.textureSize?Math.min(s.textureSize,Number($('editResolution').value)||s.textureSize):undefined);
   clean=await editSurface(working,split?.body,texture.current(),unpainted?{...opts,color:null,mask:null,whole:false,targetName}:opts);
   const wrapper=new T.Group();wrapper.name='vehicle';wrapper.scale.setScalar(s.scale/100);wrapper.add(working);
   if(split)$('wheelReport').textContent='Triângulos selecionados: '+names.map((n,i)=>n+': '+split.counts[i].toLocaleString('pt-BR')).join(' · ')+'. Confira o teste de rotação.';
   return {root:wrapper,dispose:()=>{clean();split?.dispose();}};
  }catch(e){clean();split?.dispose();throw e;}
 }
 function enable(has,busy,hasOpt){$('wheelPanel').disabled=$('materialPanel').disabled=$('scalePanel').disabled=!has||busy;$('posePanel').disabled=!hasOpt||busy;}
 return {reset,settings,prepare,enable,pose,pickUV:texture.pickUV,draft:texture.draft,restoreDraft:texture.restoreDraft,portableMask:texture.portableMask};
}

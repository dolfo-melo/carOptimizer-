import { zipSync } from 'three/addons/libs/fflate.module.js';

// Browser downloads must be initiated by a real user gesture. Keep actual links
// alive while the selected asset is available; never navigate away from the lab.
export function createExportControls(doc=document){
 const el=id=>doc.getElementById(id);
 const links={original:el('downloadOriginal'),optimized:el('downloadOpt'),zip:el('downloadZip')};
 const prepare=el('prepareZip'),share=el('shareExport'),save=el('saveExport'),info=el('exportInfo'),feedback=el('exportFeedback');
 const entries={original:null,optimized:null,zip:null};let active=null,busy=false,preparing=false,generation=0;
 const clean=name=>String(name||'veiculo.glb').split(/[\\/]/).pop().replace(/[<>:"|?*\x00-\x1f]/g,'_').trim()||'veiculo.glb';
 const glbName=name=>clean(name).replace(/\.glb$/i,'')+'.glb';
 const format=n=>n>=1048576?(n/1048576).toFixed(2).replace('.',',')+' MB':(n/1024).toFixed(1).replace('.',',')+' KB';
 const say=(message,error=false)=>{feedback.textContent=message;feedback.classList.toggle('export-error',error);};
 const make=(blob,name,type)=>({blob,name,type,url:URL.createObjectURL(new Blob([blob],{type}))});
 function assign(key,blob,name,type='application/octet-stream'){
  const old=entries[key];if(old?.blob===blob&&old?.name===name)return;
  // Allow an already requested download time to finish even if the user changes models.
  if(old)setTimeout(()=>URL.revokeObjectURL(old.url),120000);
  entries[key]=blob instanceof Blob&&blob.size>0?make(blob,name,type):null;
 }
 function renderLink(key){const a=links[key],entry=entries[key];if(entry&&!busy){a.href=entry.url;a.download=entry.name;a.removeAttribute('aria-disabled');a.removeAttribute('tabindex');}else{a.removeAttribute('href');a.removeAttribute('download');a.setAttribute('aria-disabled','true');a.setAttribute('tabindex','-1');}}
 function render(){
  Object.keys(links).forEach(renderLink);
  prepare.disabled=busy||preparing||!active;prepare.textContent=preparing?'Preparando ZIP…':entries.zip?'Gerar ZIP novamente':'Preparar ZIP de backup';
  links.zip.classList.toggle('hidden',!entries.zip);
  share.classList.toggle('hidden',typeof navigator.share!=='function');
  save.classList.toggle('hidden',typeof globalThis.showSaveFilePicker!=='function');
  share.disabled=save.disabled=busy||!active;
  info.textContent=active?(entries.optimized?'Otimizado disponível: ':'Original disponível: ')+active.name+' · '+format(active.blob.size):'Importe um GLB para habilitar a exportação.';
 }
 function update(record,onBusy){
  busy=Boolean(onBusy);const name=glbName(record?.filename),optimizedName=name.replace(/\.glb$/i,'-otimizado.glb');
  assign('original',record?.original,name);assign('optimized',record?.optimized,optimizedName);
  const next=entries.optimized||entries.original;
  if(next!==active){active=next;generation++;preparing=false;assign('zip',null,'');say('');}
  render();
 }
 for(const [key,a] of Object.entries(links))a.addEventListener('click',event=>{
  if(busy||!entries[key]){event.preventDefault();return;}
  say('Download solicitado: '+entries[key].name+'. Confira o menu Downloads do navegador ou a pasta Download do celular. O site não consegue confirmar onde o Android salvou.');
 });
 prepare.addEventListener('click',async()=>{
  if(!active||busy||preparing)return;
  const source=active,token=++generation;preparing=true;render();say('Empacotando o GLB sem alterar seus dados…');
  try{
   const bytes=new Uint8Array(await source.blob.arrayBuffer());
   const zip=zipSync({[source.name]:bytes},{level:0});
   if(token!==generation)return;
   assign('zip',new Blob([zip],{type:'application/zip'}),source.name.replace(/\.glb$/i,'.zip'),'application/zip');
   say('ZIP pronto. Toque em Baixar ZIP e extraia o GLB no gerenciador de arquivos.');
  }catch(e){if(token===generation)say('Não foi possível preparar o ZIP: '+e.message,true);}
  finally{if(token===generation){preparing=false;render();}}
 });
 function asFile(entry,type=entry.type){return new File([entry.blob],entry.name,{type});}
 function shareable(file){try{return typeof navigator.canShare!=='function'||navigator.canShare({files:[file]});}catch{return false;}}
 share.addEventListener('click',async()=>{
  if(!active||busy)return;
  const candidates=[asFile(active,'model/gltf-binary'),asFile(active),...(entries.zip?[asFile(entries.zip)]:[])];
  const file=candidates.find(shareable);
  if(!file){say('Este navegador não aceita compartilhar esse GLB. Prepare um ZIP e tente novamente, ou use Baixar GLB.',true);return;}
  try{await navigator.share({files:[file],title:file.name});say('Arquivo entregue ao compartilhamento. Confira o aplicativo ou pasta escolhida.');}
  catch(e){if(e.name==='AbortError')say('Compartilhamento cancelado.');else say('O compartilhamento não foi concluído. Tente baixar o ZIP ou abrir o site no Chrome.',true);}
 });
 save.addEventListener('click',async()=>{
  if(!active||busy)return;const entry=active;
  try{
   const handle=await globalThis.showSaveFilePicker({suggestedName:entry.name,types:[{description:'Modelo 3D GLB',accept:{'application/octet-stream':['.glb']}}]});
   const writer=await handle.createWritable();try{await writer.write(entry.blob);await writer.close();}catch(e){try{await writer.abort();}catch{}throw e;}
   say('Arquivo salvo no local escolhido: '+handle.name+'.');
  }catch(e){if(e.name==='AbortError')say('Salvamento cancelado.');else say('Não foi possível salvar pelo seletor. Use o download direto ou ZIP.',true);}
 });
 render();return {update};
}

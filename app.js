import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { VEHICLES,MANUFACTURERS,createDefaultConfig } from './game/vehiclesData.ts';
import { buildCarMesh,disposeCarRig } from './game/carMesh.ts';
import { loadGLB,stats,disposeModel,optimizeGLB } from './assetOptimizer.js';
import {openLibrary,dbAll,dbWrite,dbDelete} from './storage.js';
import {createExportControls} from './exportControls.js';
import {createPrepControls} from './prepControls.js';
import {setWheelPose,editSurface} from './vehiclePrep.js';
import {PAINT_TARGET,paintManifest,makePaintPackage} from './paintPackage.js';

const $=id=>document.getElementById(id),fmt=n=>Number(n).toLocaleString('pt-BR');
const size=n=>n==null?'—':n>=1048576?(n/1048576).toFixed(2).replace('.',',')+' MB':(n/1024).toFixed(1).replace('.',',')+' KB';
const status=(m,type='')=>{$('status').textContent=m;$('status').className='status '+type;};
const makeId=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
const exportControls=createExportControls();
const modelName=v=>v?.name||'Veículo',brand=v=>v?.brandName||'';
function inspirationOf(v){if(!v?.inspiration)return '';const manufacturer=v.custom?'':MANUFACTURERS.find(m=>m.id===v.brand)?.inspiredBy;return [manufacturer&&manufacturer!=='Independentes'?manufacturer:'',v.inspiration].filter(Boolean).join(' ');}
const searchKey=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR');
let db,assets=[],customVehicles=[],vehicle=null,record=null,rig=null,original=null,optimized=null,mode='game',filter='all',busy=false,align=0,dbWarning='';
let renderer;
try{renderer=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});}catch(e){status('Seu navegador precisa oferecer WebGL 2 para visualizar os modelos.','error');throw e;}
const mobileView=matchMedia('(max-width:900px), (pointer:coarse)');renderer.setPixelRatio(Math.min(devicePixelRatio,mobileView.matches?1.15:1.6));renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.0;renderer.autoClear=false;renderer.setClearColor(0x121c26);
$('viewport').insertBefore(renderer.domElement,$('viewport').firstChild);
const pmrem=new T.PMREMGenerator(renderer),room=new RoomEnvironment(),env=pmrem.fromScene(room,.045);room.dispose();pmrem.dispose();
const camera=new T.PerspectiveCamera(40,1,.03,400),controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.maxPolarAngle=Math.PI*.49;controls.minDistance=1.4;controls.maxDistance=30;controls.target.set(0,.65,0);camera.position.set(4,3,-6);controls.update();
function makeStage(){
 const scene=new T.Scene();scene.background=new T.Color(0x101b25);scene.environment=env.texture;scene.environmentIntensity=.58;
 scene.add(new T.HemisphereLight(0xdfefff,0x56616b,1.35));for(const [color,int,pos] of [[0xf8f5ec,2.2,[4,5,5]],[0xaecfff,1.45,[-4,3,-5]],[0xffffff,.7,[4,3,-5]]]){const l=new T.DirectionalLight(color,int);l.position.set(...pos);scene.add(l);}
 const plane=new T.Mesh(new T.CircleGeometry(3.1,64),new T.MeshStandardMaterial({color:0x2b3943,roughness:.9,metalness:.02}));plane.rotation.x=-Math.PI/2;plane.position.y=-.012;scene.add(plane);
 const ring=new T.Mesh(new T.RingGeometry(3.01,3.035,80),new T.MeshBasicMaterial({color:0x75b8b8,side:T.DoubleSide,transparent:true,opacity:.58}));ring.rotation.x=-Math.PI/2;ring.position.y=-.009;scene.add(ring);
 const grid=new T.GridHelper(22,35,0x334957,0x1f303a);grid.position.y=-.03;scene.add(grid);
 const root=new T.Group();scene.add(root);return {scene,root,model:null};
}
const stages={game:makeStage(),original:makeStage(),optimized:makeStage()};
let previewCleanup=null,pickingMaterial=null,pickAction='sample',paintPreview=false;
const paintUrls={};
for(const id of ['downloadPaintMask','downloadPaintPackage'])$(id).addEventListener('click',e=>{if(busy||!paintUrls[id])e.preventDefault();});
const prep=createPrepControls({status,onPick:beginPick,onPreview:previewPaint,onSave:savePaintMask,onPackage:preparePaintPackage,onRevertExport:()=> $('optimize').click(),onPose:(spin,steer)=>{if(optimized){if(mode!=='optimized'&&(mode!=='compare'||!comparisonKeys().includes('optimized')))setMode('optimized');setWheelPose(stages.optimized.model,spin,steer);}}});
function bounds(obj){obj.updateMatrixWorld(true);const box=new T.Box3().setFromObject(obj);if(box.isEmpty())return null;return {box,center:box.getCenter(new T.Vector3()),size:box.getSize(new T.Vector3())};}
function setStage(key,obj,baseBounds=null){const stage=stages[key];if(key==='original'){previewCleanup?.();previewCleanup=null;paintPreview=false;$('backPaint').classList.add('hidden');}stage.root.clear();stage.model=null;if(!obj)return;const own=baseBounds||bounds(obj);if(!own)return;const k=4/Math.max(own.size.x,own.size.y,own.size.z,.001),inner=new T.Group(),model=obj.clone(true);
 inner.add(model);inner.position.set(-own.center.x,-own.box.min.y,-own.center.z);const wrap=new T.Group();wrap.add(inner);wrap.scale.setScalar(k);if(key!=='game')wrap.rotation.y=align*Math.PI/2;stage.root.add(wrap);stage.model=wrap;
}
function refreshStages(){setStage('game',rig?.root);const ref=original?bounds(original):null;setStage('original',original,ref);setStage('optimized',optimized,ref);}
let viewportW=1,viewportH=1,compareVertical=false;
function comparisonKeys(){const k=$('compareKind').value;if(k==='original-optimized')return ['original','optimized'];if(k==='game-optimized')return ['game','optimized'];return ['game','original'];}
function viewKeys(){return mode==='compare'?comparisonKeys():[mode];}
function stageName(k){return {game:'Jogo atual · jogador',original:paintPreview?'Prévia da pintura · não salva':'Meshy original',optimized:'GLB otimizado'}[k];}
function updateViewLabels(){const wrap=$('viewLabels');wrap.replaceChildren(...viewKeys().map(k=>{const span=document.createElement('span');span.className='label-view';span.textContent=stageName(k)+(stages[k].model?'':' · sem modelo');return span;}));$('placeholder').classList.toggle('hidden',mode==='compare'||Boolean(stages[mode].model));}
function resize(){const r=$('viewport').getBoundingClientRect();if(!r.width||!r.height)return;viewportW=Math.floor(r.width);viewportH=Math.floor(r.height);compareVertical=matchMedia('(max-width:900px)').matches;renderer.setSize(viewportW,viewportH,false);}
new ResizeObserver(resize).observe($('viewport'));resize();
function renderPane(key,x,y,w,h){if(w<=0||h<=0)return;camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setViewport(x,y,w,h);renderer.setScissor(x,y,w,h);renderer.clear();renderer.render(stages[key].scene,camera);}
let viewportVisible=true,lastRender=0;
if('IntersectionObserver' in window)new IntersectionObserver(([entry])=>{viewportVisible=entry.isIntersecting;}).observe($('viewport'));
renderer.setAnimationLoop(time=>{if(!viewportVisible||document.hidden||busy||mobileView.matches&&time-lastRender<30)return;lastRender=time;controls.update();renderer.setScissorTest(true);if(mode==='compare'){const [a,b]=comparisonKeys();if(compareVertical){const h=Math.floor(viewportH/2);renderPane(a,0,h,viewportW,viewportH-h);renderPane(b,0,0,viewportW,h);}else{const w=Math.floor(viewportW/2);renderPane(a,0,0,w,viewportH);renderPane(b,w,0,viewportW-w,viewportH);}}else renderPane(mode,0,0,viewportW,viewportH);renderer.setScissorTest(false);});
function fit(view='default'){const aspect=mode==='compare'?(compareVertical?viewportW/(viewportH/2):(viewportW/2)/viewportH):viewportW/viewportH;const dist=6.9*Math.max(1,.83/Math.max(aspect,.2));const off={default:[-.9,.48,-1.25],front:[.65,.37,1.25],rear:[-.65,.37,-1.25],side:[1,.12,.0]}[view];controls.target.set(0,.72,0);camera.position.copy(controls.target).addScaledVector(new T.Vector3(...off).normalize(),dist);controls.update();}
$('front').onclick=()=>fit('front');$('rear').onclick=()=>fit('rear');$('sideView').onclick=()=>fit('side');$('fit').onclick=()=>fit();$('spin').onclick=()=>{controls.autoRotate=!controls.autoRotate;controls.autoRotateSpeed=1.0;$('spin').textContent=controls.autoRotate?'Parar':'Girar';};$('align').onclick=()=>{align=(align+1)%4;for(const k of ['original','optimized'])if(stages[k].model)stages[k].model.rotation.y=align*Math.PI/2;status('Alinhamento da prévia: '+align*90+'°. O arquivo não foi alterado.');};
function setMode(next,frame=true){if(next!=='original')cancelPick();if(next==='original'&&!original||next==='optimized'&&!optimized||next==='compare'&&!original||next==='game'&&!rig&&original)next=original?'original':'game';mode=next;for(const [k,id] of Object.entries({game:'viewGame',original:'viewOriginal',optimized:'viewOptimized',compare:'viewCompare'}))$(id).classList.toggle('active',mode===k);$('viewport').classList.toggle('split',mode==='compare');$('comparisonRow').classList.toggle('hidden',mode!=='compare');updateViewLabels();resize();if(frame)requestAnimationFrame(()=>{resize();fit();});}
$('viewGame').onclick=()=>setMode('game');$('viewOriginal').onclick=()=>{if(paintPreview)setStage('original',original,bounds(original));setMode('original');};$('viewOptimized').onclick=()=>setMode('optimized');$('viewCompare').onclick=()=>{if(optimized)$('compareKind').value='original-optimized';else if(rig)$('compareKind').value='game-original';setMode('compare');};$('compareKind').onchange=()=>{updateViewLabels();fit();};
function cancelPick(){pickingMaterial=null;if(!paintPreview)$('backPaint').classList.add('hidden');$('viewport').classList.remove('pick-active');$('viewHint').textContent='Arraste para girar · pinça para zoom';}
function beginPick(mat,action='sample'){
 if(!original||busy)return;setStage('original',original,bounds(original));setMode('original');pickingMaterial=mat;pickAction=action;controls.autoRotate=false;$('spin').textContent='Girar';
 $('viewport').classList.add('pick-active');$('backPaint').classList.remove('hidden');$('viewHint').textContent=action==='protect'?'Toque no farol ou lanterna a proteger':'Toque na carroceria para selecionar a cor';$('viewport').scrollIntoView({behavior:'smooth',block:'center'});
 status(action==='protect'?'Toque em uma lente. Arraste para girar o carro.':'Conta-gotas ativo. Toque na carroceria; arraste para girar o carro.');
}
$('backPaint').onclick=()=>{cancelPick();$('textureDetails').open=true;$('textureDetails').scrollIntoView({behavior:'smooth',block:'start'});};
let press=null;
renderer.domElement.addEventListener('pointerdown',e=>{press={x:e.clientX,y:e.clientY,id:e.pointerId};});
renderer.domElement.addEventListener('pointercancel',()=>{press=null;});
renderer.domElement.addEventListener('pointerup',e=>{
 if(!pickingMaterial||busy||mode!=='original'||!press||press.id!==e.pointerId||Math.hypot(e.clientX-press.x,e.clientY-press.y)>8){press=null;return;}press=null;
 const model=stages.original.model;if(!model)return;const rect=renderer.domElement.getBoundingClientRect(),ray=new T.Raycaster();
 camera.aspect=rect.width/rect.height;camera.updateProjectionMatrix();camera.updateMatrixWorld();model.updateMatrixWorld(true);
 ray.setFromCamera(new T.Vector2((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1),camera);
 const hit=ray.intersectObject(model,true).find(h=>h.object.isMesh);
 if(!hit)return;
 const mat=Array.isArray(hit.object.material)?hit.object.material[hit.face?.materialIndex||0]:hit.object.material;
 const channel=mat?.map?.channel||0,uv=channel===0?hit.uv:channel===1?hit.uv1:null;
 if(mat!==pickingMaterial||!uv){status('Toque na carroceria do material selecionado (UV0 ou UV1).','error');return;}
 if(prep.pickUV(mat,uv,pickAction)){const message=pickAction==='protect'?'Detalhe protegido. Confira a região ciano e repita para as demais lentes.':'Cor original selecionada. Confira a máscara e escolha a pintura.';cancelPick();status(message,'success');}
});
async function previewPaint(mat,options){
 if(!original||busy)return;cancelPick();setBusy(true);
 try{setStage('original',original,bounds(original));const edited=!!(options.color||options.replacement||options.roughness!=null||options.metalness!=null);if(edited){previewCleanup=await editSurface(stages.original.model,null,mat,options);paintPreview=true;}$('backPaint').classList.remove('hidden');setMode('original');$('viewport').scrollIntoView({behavior:'smooth',block:'center'});status(edited?'Prévia rápida da pintura. A cópia exportada terá a resolução escolhida. Nenhum arquivo foi modificado.':'Pintura original restaurada na prévia. A cópia otimizada permanece intacta.','success');}
 catch(e){setStage('original',original,bounds(original));updateViewLabels();throw e;}finally{setBusy(false);}
}
function clearPaintDownloads(){
 for(const id of ['downloadPaintMask','downloadPaintPackage']){const old=paintUrls[id];if(old)setTimeout(()=>URL.revokeObjectURL(old),120000);delete paintUrls[id];const link=$(id);link.classList.add('hidden');link.removeAttribute('href');link.removeAttribute('download');link.setAttribute('aria-disabled','true');}
 $('paintExportStatus').textContent='';
}
function paintLink(id,blob,name){
 const old=paintUrls[id];if(old)setTimeout(()=>URL.revokeObjectURL(old),120000);
 const url=URL.createObjectURL(blob);paintUrls[id]=url;const a=$(id);a.href=url;a.download=name;a.classList.remove('hidden');a.removeAttribute('aria-disabled');
}
function paintFilename(){return (record?.filename||'vehicle.glb').replace(/\.glb$/i,'').replace(/[^a-zA-Z0-9_-]/g,'_')||'vehicle';}
async function savePaintMask(){
 if(busy||!record||!original)return;setBusy(true);
 try{const data=await prep.portableMask(),paintDraft=await prep.draft();await saveAsset({...record,paintDraft});clearPaintDownloads();paintLink('downloadPaintMask',data.blob,paintFilename()+'-paint-mask.png');$('paintExportStatus').textContent='Máscara pronta para baixar. '+(db?'Seleção, proteção e cor salvas nesta versão.':'Seleção disponível nesta sessão; baixe o PNG.');}
 finally{setBusy(false);}
}
async function preparePaintPackage(){
 if(busy||!record||!original)return;setBusy(true);let prepared=null;
 $('progress').classList.remove('hidden');$('progressFill').style.width='5%';
 $('paintExportStatus').textContent='Gerando GLB-base sem fixar a pintura…';
 try{const data=await prep.portableMask(),paintDraft=await prep.draft(),settings={ratio:Number($('ratio').value),quality:$('quality').value,textureSize:Number($('textureSize').value),...prep.settings()};
  await new Promise(r=>setTimeout(r,30));prepared=await prep.prepare(original,settings,{unpainted:true,targetName:PAINT_TARGET});
  const glb=await optimizeGLB(prepared.root,settings,n=>{$('progressFill').style.width=Math.round(n*100)+'%';});
  const manifest=paintManifest(await glb.arrayBuffer(),[data.width,data.height],data.reference,data.color),zip=await makePaintPackage(glb,data.blob,manifest);
  await saveAsset({...record,paintDraft});paintLink('downloadPaintMask',data.blob,paintFilename()+'-paint-mask.png');paintLink('downloadPaintPackage',zip,paintFilename()+'-paint-kit.zip');
  $('paintExportStatus').textContent='Pacote pronto: vehicle-base.glb, paint-mask.png e paint.json. A cópia otimizada anterior permanece intacta.';status('Pacote de pintura para o jogo pronto para baixar.','success');
 }catch(e){$('paintExportStatus').textContent=e.message;throw e;}finally{prepared?.dispose();$('progress').classList.add('hidden');setBusy(false);}
}
function allVehicles(){return [...VEHICLES,...customVehicles];}
function forVehicle(id){return assets.filter(a=>a.vehicleId===id).sort((a,b)=>b.createdAt-a.createdAt);}
function setBusy(on){busy=on;for(const id of ['downloadPaintMask','downloadPaintPackage'])if(paintUrls[id])$(id).setAttribute('aria-disabled',String(busy));refreshControls();}
function refreshControls(){const has=Boolean(record&&original),opt=Boolean(record?.optimized&&optimized);for(const id of ['ratio','quality','textureSize','optimize','renameAsset','deleteAsset'])$(id).disabled=busy||!has;exportControls.update(record,busy);prep.enable(has,busy,opt);$('viewGame').disabled=busy||!rig;$('viewOriginal').disabled=busy||!has;$('viewOptimized').disabled=busy||!opt;$('viewCompare').disabled=busy||!has||(!rig&&!opt);$('align').disabled=busy||!has;$('assetSelect').disabled=busy||!forVehicle(vehicle?.id).length;$('fileInput').disabled=busy||!vehicle;$('importLabel').classList.toggle('disabled',busy||!vehicle);$('quickImport').classList.toggle('disabled',busy||!vehicle);$('vehicleSelect').disabled=busy;$('newVehicle').disabled=busy;for(const o of $('compareKind').options){o.disabled=(o.value==='game-original'&&!rig)||(o.value==='original-optimized'&&!opt)||(o.value==='game-optimized'&&(!rig||!opt));}if($('compareKind').selectedOptions[0]?.disabled){const choice=[...$('compareKind').options].find(o=>!o.disabled);if(choice)$('compareKind').value=choice.value;}}
function renderCatalog(){const list=$('catalog'),q=searchKey($('search').value.trim());const rows=allVehicles();$('catalogCount').textContent=rows.length+' · '+new Set(assets.map(a=>a.vehicleId)).size+' com GLB';$('localState').textContent=db?(assets.length+' '+(assets.length===1?'GLB salvo':'GLBs salvos')+' neste aparelho'):'Biblioteca em sessão';const filtered=rows.filter(v=>{const count=forVehicle(v.id).length;return (!q||q.split(/\s+/).every(term=>searchKey([v.name,v.brandName,inspirationOf(v),v.year].join(' ')).includes(term)))&&(filter==='all'||(filter==='has'?count>0:count===0));});list.replaceChildren();if(!filtered.length){const none=document.createElement('div');none.className='empty';none.textContent='Nenhum veículo encontrado.';list.append(none);}
 for(const v of filtered){const a=forVehicle(v.id),b=document.createElement('button');b.className='car-item'+(v.id===vehicle?.id?' active':'');b.disabled=busy;const block=document.createElement('div'),name=document.createElement('span'),sub=document.createElement('small'),tag=document.createElement('span');name.className='car-name';name.textContent=v.name;sub.textContent=v.brandName;const ref=document.createElement('small');ref.className='catalog-inspiration';ref.textContent=inspirationOf(v)?'Inspirado em '+inspirationOf(v)+(v.year?' '+v.year:''):(v.year?String(v.year):'Sem referência');block.append(name,sub,ref);tag.className='badge'+(a.length?' has':'');tag.textContent=a.length?(a.length+' GLB'):'Sem GLB';b.append(block,tag);b.onclick=()=>selectVehicle(v.id);list.append(b);}
 const sel=$('vehicleSelect');sel.replaceChildren();for(const v of rows){const o=document.createElement('option');o.value=v.id;o.textContent=v.name+(inspirationOf(v)?' — '+inspirationOf(v):' · '+v.brandName)+(v.year?' '+v.year:'')+(forVehicle(v.id).length?' · '+forVehicle(v.id).length+' GLB':'');sel.append(o);}if(vehicle)sel.value=vehicle.id;
}
$('search').oninput=renderCatalog;$('filters').onclick=e=>{const f=e.target.dataset.filter;if(!f)return;filter=f;for(const b of $('filters').querySelectorAll('button'))b.classList.toggle('active',b.dataset.filter===filter);renderCatalog();};$('vehicleSelect').onchange=()=>selectVehicle($('vehicleSelect').value);
function renderAssets(){const sel=$('assetSelect'),a=forVehicle(vehicle?.id);sel.replaceChildren();if(!a.length){const o=document.createElement('option');o.textContent='Nenhum modelo importado';sel.append(o);}else{for(const v of a){const o=document.createElement('option');o.value=v.id;o.textContent=v.label+(v.optimized?' · otimizado':'');sel.append(o);}if(record)sel.value=record.id;}
 $('assetInfo').classList.toggle('hidden',!record);if(record){$('assetFile').textContent=record.filename;$('assetDate').textContent=new Date(record.createdAt).toLocaleString('pt-BR');$('assetSizes').textContent='Original: '+size(record.original.size)+(record.optimized?' · Otimizado: '+size(record.optimized.size):'');if(record.settings){$('ratio').value=record.settings.ratio;$('quality').value=record.settings.quality;$('textureSize').value=record.settings.textureSize;}else{$('ratio').value=70;$('quality').value='high';$('textureSize').value='0';}$('ratioOut').textContent=$('ratio').value+'%';}refreshControls();}
function renderMetrics(){const game=rig?stats(rig.root):null,o=original?stats(original):null,p=optimized?stats(optimized):null;const rows=[['Triângulos','triangles'],['Vértices','vertices'],['Malhas','meshes'],['Materiais','materials'],['Texturas','textures'],['Textura máx.','maxTexture'],['Arquivo GLB','fileSize']];const t=$('metrics');t.replaceChildren();for(const [label,key] of rows){const row=document.createElement('tr'),a=document.createElement('td');a.textContent=label;row.append(a);const values=key==='fileSize'?[null,record?.original?.size,record?.optimized?.size]:[game?.[key],o?.[key],p?.[key]];for(let i=0;i<3;i++){const cell=document.createElement('td'),v=values[i];cell.textContent=v==null?'—':key==='fileSize'?size(v):key==='maxTexture'?(v?fmt(v)+' px':'—'):fmt(v);if(i===2)cell.className='opt';row.append(cell);}t.append(row);}
 if(o&&p){const r=100*(1-p.triangles/o.triangles);$('reduction').textContent=(r>0?'-':r<0?'+':'')+Math.abs(r).toFixed(1).replace('.',',')+'% triângulos';}else $('reduction').textContent='—';
}
function clearImports(){clearPaintDownloads();cancelPick();setStage('original',null);setStage('optimized',null);disposeModel(original);disposeModel(optimized);original=null;optimized=null;prep.reset(null);}
async function loadRecord(a,{preferCompare=false}={}){clearImports();record=a||null;align=0;if(!record){renderAssets();renderMetrics();setMode('game');return;}
 original=await loadGLB(record.original);prep.reset(original,record.settings);if(record.paintDraft)try{await prep.restoreDraft(record.paintDraft);}catch(e){status('Não foi possível recuperar a máscara: '+e.message,'error');}if(record.optimized){try{optimized=await loadGLB(record.optimized);}catch(e){status('O original abriu, mas a cópia otimizada não pôde ser visualizada: '+e.message,'error');}}
 refreshStages();renderAssets();renderMetrics();if(preferCompare&&rig){$('compareKind').value='game-original';setMode('compare');}else if(optimized){$('compareKind').value='original-optimized';setMode('compare');}else setMode('original');
}
async function selectVehicle(id){if(busy)return;setBusy(true);try{vehicle=allVehicles().find(v=>v.id===id)||allVehicles()[0];record=null;clearImports();setStage('game',null);if(rig){disposeCarRig(rig);rig=null;}
 if(!vehicle.custom){rig=buildCarMesh(vehicle,createDefaultConfig(vehicle),null,{isTraffic:false});rig.root.name=vehicle.id;}
 setStage('game',rig?.root);$('vehicleName').textContent=brand(vehicle)+' '+modelName(vehicle);$('vehicleInspiration').textContent=inspirationOf(vehicle)?'Inspirado em '+inspirationOf(vehicle)+(vehicle.year?' '+vehicle.year:''):'Referência real não informada';$('vehicleInfo').textContent=[vehicle.year,vehicle.category,vehicle.drivetrain].filter(Boolean).join(' · ')||(vehicle.custom?'Veículo adicionado localmente':'');$('vehicleBadge').textContent=vehicle.custom?'CATÁLOGO LOCAL':'COSTA DE ARAMAR';try{localStorage.setItem('caroptimizer-active-vehicle',vehicle.id);}catch{}
 const a=forVehicle(vehicle.id)[0];if(a)await loadRecord(a,{preferCompare:true});else{renderAssets();renderMetrics();setMode('game');status('Selecione um GLB do Meshy para adicionar uma versão deste veículo.');}renderCatalog();if(a)status('Versão carregada da biblioteca local. Compare com o jogo ou otimize uma cópia.','success');
 }catch(e){status('Não foi possível carregar: '+e.message,'error');}finally{setBusy(false);renderCatalog();}}
$('assetSelect').onchange=async()=>{if(busy)return;const a=assets.find(x=>x.id===$('assetSelect').value);if(!a)return;setBusy(true);try{await loadRecord(a,{preferCompare:true});status('Versão '+a.label+' selecionada.','success');}catch(e){status(e.message,'error');}finally{setBusy(false);}};
async function saveAsset(a){if(db)await dbWrite(db,'assets',a);const i=assets.findIndex(x=>x.id===a.id);if(i>=0)assets[i]=a;else assets.push(a);record=a;}
$('fileInput').onchange=async e=>{const file=e.target.files?.[0];e.target.value='';if(!file||busy||!vehicle)return;setBusy(true);status('Importando GLB. Arquivos grandes podem levar alguns segundos…');let loaded=null;try{
 if(!file.name.toLowerCase().endsWith('.glb'))throw Error('Selecione um arquivo .glb.');loaded=await loadGLB(file);const ordinal=forVehicle(vehicle.id).length+1,a={id:makeId(),vehicleId:vehicle.id,label:'Meshy '+ordinal+' · '+file.name.replace(/\.glb$/i,''),filename:file.name,createdAt:Date.now(),original:file,optimized:null,originalStats:stats(loaded),optimizedStats:null,settings:null};await saveAsset(a);clearImports();original=loaded;loaded=null;prep.reset(original);align=0;refreshStages();renderAssets();renderCatalog();renderMetrics();if(rig){$('compareKind').value='game-original';setMode('compare');}else setMode('original');status('GLB importado'+(db?' e guardado na biblioteca local (não na pasta Downloads).':' nesta sessão; armazenamento persistente indisponível.')+' O original permanece intacto.','success');
 }catch(e){if(loaded)disposeModel(loaded);status('Importação não concluída: '+e.message,'error');}finally{setBusy(false);renderCatalog();}};
$('ratio').oninput=()=>{$('ratioOut').textContent=$('ratio').value+'%';};
$('optimize').onclick=async()=>{if(busy||!original||!record)return;let settings;try{settings={ratio:Number($('ratio').value),quality:$('quality').value,textureSize:Number($('textureSize').value),...prep.settings()};}catch(e){status(e.message,'error');return;}setBusy(true);$('progress').classList.remove('hidden');$('progressFill').style.width='5%';status('Criando cópia otimizada a partir do GLB original…');let next=null,prepared=null;
 try{await new Promise(r=>setTimeout(r,40));prepared=await prep.prepare(original,settings);const blob=await optimizeGLB(prepared.root,settings,n=>{$('progressFill').style.width=Math.round(n*100)+'%';});next=await loadGLB(blob);const after=stats(next),before=stats(original),a={...record,optimized:blob,optimizedStats:after,settings,paintDraft:await prep.draft(),updatedAt:Date.now()};await saveAsset(a);setStage('optimized',null);disposeModel(optimized);optimized=next;next=null;$('wheelSpin').value=$('wheelSteer').value=0;refreshStages();renderMetrics();renderAssets();$('compareKind').value='original-optimized';setMode('compare');const pct=(1-after.triangles/before.triangles)*100;status(fmt(before.triangles)+' → '+fmt(after.triangles)+' triângulos ('+pct.toFixed(1).replace('.',',')+'% de redução). '+(after.triangles>before.triangles*settings.ratio/100*1.05?'A preservação da forma limitou a meta. ':'')+'Cópia pronta. Use Baixar GLB otimizado na seção Exportação para salvar fora da biblioteca local.','success');}
 catch(e){if(next)disposeModel(next);status('Otimização não concluída: '+e.message,'error');}finally{prepared?.dispose();setBusy(false);$('progress').classList.add('hidden');}};
$('renameAsset').onclick=async()=>{if(!record||busy)return;const label=prompt('Nome desta versão',record.label);if(!label?.trim())return;setBusy(true);try{await saveAsset({...record,label:label.trim().slice(0,120)});renderAssets();status('Versão renomeada.','success');}catch(e){status(e.message,'error');}finally{setBusy(false);}};
$('deleteAsset').onclick=async()=>{if(!record||busy)return;if(!confirm('Remover esta versão e sua cópia otimizada da biblioteca local? Os outros modelos não serão alterados.'))return;setBusy(true);try{if(db)await dbDelete(db,'assets',record.id);assets=assets.filter(a=>a.id!==record.id);await loadRecord(forVehicle(vehicle.id)[0],{preferCompare:true});renderCatalog();status('Versão removida.','success');}catch(e){status(e.message,'error');}finally{setBusy(false);renderCatalog();}};
$('newVehicle').onclick=()=>$('newDialog').showModal();$('cancelNew').onclick=()=>$('newDialog').close();
$('vehicleForm').onsubmit=async e=>{e.preventDefault();if(busy)return;const name=$('customName').value.trim(),brandName=$('customBrand').value.trim();if(!name||!brandName)return;const v={id:'custom-'+makeId(),name,brandName,year:Number($('customYear').value)||null,inspiration:$('customInspiration').value.trim(),custom:true};setBusy(true);try{if(db)await dbWrite(db,'vehicles',v);customVehicles.push(v);$('newDialog').close();$('vehicleForm').reset();}catch(e){status('Não foi possível adicionar: '+e.message,'error');return;}finally{setBusy(false);}await selectVehicle(v.id);};
async function init(){try{db=await openLibrary();assets=await dbAll(db,'assets');customVehicles=await dbAll(db,'vehicles');}catch(e){dbWarning=' Biblioteca persistente indisponível: '+e.message;db=null;}
 if(matchMedia('(max-width:900px)').matches)$('catalogDetails').open=false;
 let id;try{id=localStorage.getItem('caroptimizer-active-vehicle');}catch{}await selectVehicle(id||VEHICLES[0].id);if(dbWarning)status(dbWarning+' Os arquivos ficam somente nesta sessão; baixe-os antes de sair.','error');}
init();

import * as T from 'three';
import {createReferenceLab} from './referenceLab.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
const $ = id=>document.getElementById(id);
const status=(s,type='')=>{$('status').textContent=s;$('status').className='status '+type;};
const num=id=>Number($(id).value), bool=id=>$(id).checked, fmt=n=>n.toLocaleString('pt-BR');
const scene=new T.Scene(), root=new T.Group();scene.add(root);
const camera=new T.PerspectiveCamera(40,1,.01,4000);
let renderer;try{renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'});}catch(e){status('Este navegador não oferece WebGL 2. Abra o arquivo no Chrome atualizado de um aparelho compatível.','error');throw e;}
renderer.setPixelRatio(Math.min(devicePixelRatio,1.7)); renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.91; const pmrem = new T.PMREMGenerator(renderer);const room = new RoomEnvironment();const studioEnv = pmrem.fromScene(room, .045);scene.environment=studioEnv.texture;scene.environmentIntensity=.48;room.dispose();pmrem.dispose(); 
$('viewport').insertBefore(renderer.domElement,$('viewport').firstChild);
const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true; controls.maxPolarAngle=Math.PI*.49; controls.minDistance=.05; controls.maxDistance=2000;
scene.add(new T.HemisphereLight(0xe0e6ef,0x222833,1.12));
function light(c,i,p){const l=new T.DirectionalLight(c,i);l.position.set(...p);scene.add(l);}
light(0xf4f2ec,2.4,[4,6,5]);light(0x77baff,1.85,[-4,3,-5]);light(0xffb36f,.85,[4,4,-3]);
const grid=new T.GridHelper(26,50,0x3c5763,0x17252d);grid.position.y=-.016;scene.add(grid);
const disk=new T.Mesh(new T.CircleGeometry(3.05,80),new T.MeshStandardMaterial({color:0x1b2027,roughness:.84,metalness:.05}));disk.rotation.x=-Math.PI/2;disk.position.y=-.008;scene.add(disk);
const ring=new T.Mesh(new T.RingGeometry(2.96,3.00,80),new T.MeshBasicMaterial({color:0x51bddc,transparent:true,opacity:.9,side:T.DoubleSide}));ring.rotation.x=-Math.PI/2;ring.position.y=-.003;scene.add(ring);
const ring2=new T.Mesh(new T.RingGeometry(2.77,2.79,80),new T.MeshBasicMaterial({color:0xe0a83b,transparent:true,opacity:.9,side:T.DoubleSide}));ring2.rotation.x=-Math.PI/2;ring2.position.y=-.002;scene.add(ring2);
const shCanvas=document.createElement("canvas");shCanvas.width=shCanvas.height=128;const shCtx=shCanvas.getContext("2d");const grd=shCtx.createRadialGradient(64,64,7,64,64,64);grd.addColorStop(0,"rgba(0,0,0,.85)");grd.addColorStop(.55,"rgba(0,0,0,.66)");grd.addColorStop(1,"rgba(0,0,0,0)");shCtx.fillStyle=grd;shCtx.fillRect(0,0,128,128);const shTex=new T.CanvasTexture(shCanvas);const shadow=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:shTex,transparent:true,depthWrite:false}));shadow.rotation.x=-Math.PI/2;shadow.position.y=.001;scene.add(shadow);
new ResizeObserver(()=>{const r=$('viewport').getBoundingClientRect();renderer.setSize(r.width,r.height,false);camera.aspect=r.width/r.height;camera.updateProjectionMatrix();}).observe($('viewport'));
let referenceLab;renderer.setAnimationLoop((t)=>{controls.update();renderer.render(scene,camera);referenceLab?.frame(t,renderer);});
let mode='gen',type='hatch',gen=null,source=null,optModel=null,active=null,showWire=false,importName='modelo',busy=false,kit=null,lastImport=null,tunedModel=null,genTexture=null;
const std=(color,roughness=.6,metalness=.05,extra={})=>new T.MeshStandardMaterial({color,roughness,metalness,flatShading:true,...extra});
function mesh(parent,name,geo,mat,x=0,y=0,z=0){const m=new T.Mesh(geo,mat);m.name=name;m.position.set(x,y,z);parent.add(m);return m;}
function box(parent,name,w,h,l,mat,x,y,z){return mesh(parent,name,new T.BoxGeometry(w,h,l),mat,x,y,z);}
function cyl(parent,name,r1,r2,h,n,mat,x,y,z,axis='x'){const m=mesh(parent,name,new T.CylinderGeometry(r1,r2,h,n,1,false),mat,x,y,z);if(axis==='x')m.rotation.z=Math.PI/2;if(axis==='z')m.rotation.x=Math.PI/2;return m;}
function poly(parent,name,points,faces,mat){const pos=[];for(const f of faces){for(let j=1;j<f.length-1;j++)for(const i of [f[0],f[j],f[j+1]])pos.push(...points[i]);}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.computeVertexNormals();g.computeBoundingBox();const b=g.boundingBox,sz=b.getSize(new T.Vector3()),norm=g.attributes.normal,uv=[];for(let i=0;i<g.attributes.position.count;i++){const a=pos[i*3],y=pos[i*3+1],z=pos[i*3+2],nx=Math.abs(norm.getX(i)),ny=Math.abs(norm.getY(i)),nz=Math.abs(norm.getZ(i));if(ny>=nx&&ny>=nz)uv.push((a-b.min.x)/(sz.x||1),(z-b.min.z)/(sz.z||1));else if(nx>=nz)uv.push((z-b.min.z)/(sz.z||1),(y-b.min.y)/(sz.y||1));else uv.push((a-b.min.x)/(sz.x||1),(y-b.min.y)/(sz.y||1));}g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));const m=mesh(parent,name,g,mat);return m;}
function wedge(parent,name,levels,mat){const p=[],f=[];for(const [z,w,y0,y1] of levels){const bevel=Math.min(w*.11,.085),ch=Math.min((y1-y0)*.2,.055);p.push([-w/2+bevel,y0,z],[-w/2,y0+ch,z],[-w/2,y1-ch,z],[-w/2+bevel,y1,z],[w/2-bevel,y1,z],[w/2,y1-ch,z],[w/2,y0+ch,z],[w/2-bevel,y0,z]);}for(let a=0;a<levels.length-1;a++)for(let j=0;j<8;j++)f.push([a*8+j,a*8+(j+1)%8,(a+1)*8+(j+1)%8,(a+1)*8+j].reverse());f.push(Array.from({length:8},(_,j)=>j));f.push(Array.from({length:8},(_,j)=>(levels.length-1)*8+7-j)); // surfaces are double-sided for robustness
return poly(parent,name,p,f,mat);}
function quad(parent,name,pts,mat){return poly(parent,name,pts,[[0,1,2,3]],mat);}
function panelMat(color,roughness,metalness){return std(color,roughness,metalness,{side:T.DoubleSide});}
function generate(){
 const cfg={l:num('length'),w:num('width'),h:num('height'),r:num('wheel')/2,ride:num('ride'),seg:num('segments')};
 const {l,w,h,r,ride,seg}=cfg;const sport=type==='sport',sedan=type==='sedan';
 const name={hatch:'Fiamma Vitta · conceito',sedan:'Fiamma Praemia · conceito',sport:'Fiamma Furia · conceito'}[type];
 const g=new T.Group();g.name=name.split(' ·')[0].replace(' ','_');
 const finish=$('finish').value, rough=finish==='matte'?.85:finish==='gloss'?.23:.42;
 const paint=panelMat($('paint').value,rough,finish==='metal'?.25:.08), dark=panelMat(0x121922,.87,0),rubber=std(0x15191c,.95),trim=panelMat(0x292e33,.72,.08), glass=panelMat($('glass').value,.21,.15), accent=panelMat($('accent').value,.42,.18),rim=std($('rim').value,.38,.5),chrome=std(0x9faab0,.25,.7),red=panelMat(0x971d24,.35,.05),light=panelMat(0xe2f0e6,.3,.05),amber=panelMat(0xec9a27,.5,.05);
 if(genTexture){paint.map=genTexture;paint.color.set(0xffffff);}red.emissive.set(0xe41e2a);red.emissiveIntensity=.35;light.emissive.set(0xb9d9f4);light.emissiveIntensity=.3; 
 const floor=ride+r*.28, belt=sport?h*.64:h*.55, hood=belt-.04, front=l*.48, tail=-l*.48, axle=l*(sport?.31:.30), wt=w*.5;
 // A lofted central shell, plus tailored faceted side skirts and wheel-arch strips.
 wedge(g,'carroceria',[[tail,w*.88,floor+.06,belt-.09],[-l*.38,w*.98,floor,belt],[-l*.15,w*.97,floor,belt],[l*.18,w*.98,floor,belt],[l*.38,w*.99,floor,hood-.03],[front,w*.85,floor+.045,hood-.12]],paint);
 // Cover the lower shell near each wheel with black recessed arch and protruding wheels.
 for(const s of [-1,1]){
  const x=s*(wt+.018);
  for(const z of [-axle,axle]){
   const a=mesh(g,'caixa_de_roda',new T.CircleGeometry(r*1.12,seg),dark,x,r,z);a.rotation.y=s*Math.PI/2;
   const arch=mesh(g,'contorno_paralama',new T.RingGeometry(r*1.04,r*1.19,seg,1,0,Math.PI),paint,x+s*.005,r,z);arch.rotation.y=s*Math.PI/2;
  }
  box(g,'friso_lateral',.026,.052,l*.35,trim,x,belt-.15,0);
  box(g,'macaneta',.038,.045,.14,trim,x,belt-.055,-l*.07);
 }
 // Faceted greenhouse: glass surfaces lie between painted pillars and roof panel.
 const rearBase=sedan?-l*.24:sport?-l*.22:-l*.43,frontBase=sport?l*.20:l*.25;
 const rearRoof=sedan?-l*.15:sport?-l*.10:-l*.36,frontRoof=sport?l*.075:l*.08;
 const roof=h,wb=w*.84,wr=w*(sport?.64:.73);
 const p=[[-wb/2,belt,rearBase],[wb/2,belt,rearBase],[-wb/2,belt,frontBase],[wb/2,belt,frontBase],[-wr/2,roof,rearRoof],[wr/2,roof,rearRoof],[-wr/2,roof,frontRoof],[wr/2,roof,frontRoof]];
 poly(g,'vidros_cabine',p,[[0,1,5,4],[2,6,7,3],[0,4,6,2],[1,3,7,5]],glass);
 poly(g,'teto',p,[[4,5,7,6]],paint);
 function pillar(a,b,n){const va=new T.Vector3(...a),vb=new T.Vector3(...b),d=vb.clone().sub(va),m=box(g,n,.065,d.length(),.07,paint,...va.clone().add(vb).multiplyScalar(.5).toArray());m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize());}
 for(const [a,b] of [[0,4],[1,5],[2,6],[3,7]])pillar(p[a],p[b],'coluna');
 for(const s of [-1,1]){
 const za=rearBase+(frontBase-rearBase)*.50,zb=rearRoof+(frontRoof-rearRoof)*.51;pillar([s*wb/2,belt,za],[s*wr/2,roof,zb],'coluna_B');
 box(g,'retrovisor_haste',.16,.06,.075,trim,s*w*.47,belt+.07,frontBase-.04);
 box(g,'retrovisor',.17,.105,.19,paint,s*w*.55,belt+.09,frontBase-.04);
 }
 // End fascia and distinct lamps, split front/rear bumper.
 box(g,'parachoque_frontal',w*.92,.13,.12,trim,0,floor+.07,front+.018);box(g,'parachoque_traseiro',w*.94,.14,.13,trim,0,floor+.06,tail-.015);
 box(g,'grade',w*.32,.09,.035,dark,0,hood-.16,front+.012);
 for(const s of [-1,1]){
 box(g,'farol',w*.22,.10,.045,light,s*w*.29,hood-.15,front+.026);
 box(g,'farol_detalhe',w*.055,.07,.05,amber,s*w*.40,hood-.15,front+.027);
 box(g,'lanterna',w*.22,.115,.045,red,s*w*.31,belt-.13,tail-.025);
 box(g,'pisca_traseiro',w*.09,.04,.048,amber,s*w*.35,belt-.13,tail-.028);
 }
 box(g,'placa',w*.22,.095,.023,accent,0,floor+.16,tail-.075);
 // Independent, named wheel assemblies and detailed rim faces.
 for(const [s,side] of [[-1,'L'],[1,'R']])for(const [z,end] of [[axle,'F'],[-axle,'R']]){
 const wheel=new T.Group();wheel.name='wheel_'+end+side;wheel.position.set(s*(wt-.032),r,z);g.add(wheel);
 const thick=w*.17;const wheelGeo=new T.LatheGeometry([new T.Vector2(r*.83,-thick/2),new T.Vector2(r*.98,-thick*.39),new T.Vector2(r,0),new T.Vector2(r*.98,thick*.39),new T.Vector2(r*.83,thick/2),new T.Vector2(r*.60,thick/2),new T.Vector2(r*.60,-thick/2),new T.Vector2(r*.83,-thick/2)],seg);const tire=mesh(wheel,'pneu',wheelGeo,rubber);tire.rotation.z=Math.PI/2;
 const face=s*(thick/2+.004);cyl(wheel,'roda_fundo',r*.73,r*.73,.018,seg,trim,face,0,0);
 cyl(wheel,'cubo',r*.22,r*.22,.039,Math.max(8,seg),rim,face+s*.014,0,0);
 const spokes=$('rimStyle').value==='sport'?5:$('rimStyle').value==='mesh'?10:8;
 for(let k=0;k<spokes;k++){const a=k*Math.PI*2/spokes,sp=box(wheel,'raio',.028,r*.65,r*(spokes===5?.095:.075),rim,face+s*.02,Math.cos(a)*r*.43,Math.sin(a)*r*.43);sp.rotation.x=a;}
 const lip=mesh(wheel,'aro',new T.RingGeometry(r*.67,r*.78,seg),rim,face+s*.022,0,0);lip.rotation.y=s*Math.PI/2;lip.material=panelMat($('rim').value,.38,.5);
 }
 if(bool('stripe')){const sw=w*.20;box(g,'faixa_capo',sw,.006,l*.19,accent,0,hood+.006,l*.295);box(g,'faixa_teto',sw,.008,frontRoof-rearRoof,accent,0,roof+.005,(frontRoof+rearRoof)/2);if(sedan||sport)box(g,'faixa_traseira',sw,.006,l*.13,accent,0,belt+.009,-l*.32);}
 addKit(g,{l,w,h,bottom:0,spoiler:bool('spoiler'),skirt:bool('bodykit'),dual:bool('dual'),single:true,roofY:sedan||sport?belt:h*.95,spoilerZ:sedan||sport?-l*.39:-l*.40,ride:floor,accent,dark,chrome,sport});
 if(bool('neon')){const neon=std(0xc939eb,.6,0,{emissive:0xe14cff,emissiveIntensity:2.5});for(const s of [-1,1])box(g,'neon_visual',.036,.025,l*.46,neon,s*w*.38,ride*.58,0);}
 return g;
}
function addKit(g,c){
 const {l,w,h,bottom=0,spoiler,skirt,dual,single,roofY=h*.92,spoilerZ=-l*.41,ride=h*.13,accent=std(0x40444b),dark=std(0x20232a),chrome=std(0xb8c1c4,.25,.7)}=c;
 const p=new T.Group();p.name='kit_tunagem';g.add(p);
 if(spoiler){const y=bottom+roofY;for(const s of [-1,1])box(p,'suporte_aerofolio',w*.046,h*.12,l*.035,dark,s*w*.29,y+h*.06,spoilerZ);box(p,'aerofolio',w*.94,h*.045,l*.09,accent,0,y+h*.13,spoilerZ);for(const s of [-1,1])box(p,'endplate',w*.035,h*.09,l*.12,dark,s*w*.47,y+h*.13,spoilerZ);}
 if(skirt){for(const s of [-1,1])box(p,'saia_lateral',w*.065,h*.067,l*.49,accent,s*w*.495,bottom+ride+.015,0);box(p,'splitter',w*.95,h*.035,l*.09,dark,0,bottom+ride,l*.46);}
 if(dual||single){for(const s of dual?[-1,1]:[1]){cyl(p,'ponteira',w*.039,w*.039,l*.065,12,chrome,s*w*.30,bottom+ride,-l*.49,'z');cyl(p,'boca_escape',w*.026,w*.026,.009,12,dark,s*w*.30,bottom+ride,-l*.523,'z');}}
 return p;
}
function release(obj){if(!obj)return;const geos=new Set(),mats=new Set();obj.traverse(o=>{if(o.isMesh){geos.add(o.geometry);for(const m of (Array.isArray(o.material)?o.material:[o.material]))mats.add(m);}});geos.forEach(g=>g.dispose());mats.forEach(m=>m.dispose());}
function stats(obj){let tri=0,vertices=0;const mats=new Set(),tex=new Set();if(obj)obj.traverse(o=>{if(o.isMesh){const g=o.geometry;vertices+=g.attributes.position?.count||0;tri+=Math.floor((g.index?.count??g.attributes.position?.count??0)/3);for(const m of(Array.isArray(o.material)?o.material:[o.material])){mats.add(m);for(const v of Object.values(m))if(v?.isTexture)tex.add(v);}}});return {tri,vertices,mats:mats.size,tex:tex.size};}
function report(){const s=stats(active);$('tri').textContent=fmt(s.tri);$('verts').textContent=fmt(s.vertices);$('mats').textContent=fmt(s.mats);if(mode==='imp'&&source){const orig=stats(source).tri;$('statLabel').textContent='Redução';$('extra').textContent=orig?Math.round((1-s.tri/orig)*100)+'%':'—';}else{$('statLabel').textContent='Texturas';$('extra').textContent=fmt(s.tex);}}
function setWire(){if(active)active.traverse(o=>{if(o.isMesh)for(const m of(Array.isArray(o.material)?o.material:[o.material])){m.wireframe=showWire;m.needsUpdate=true;}});$('wire').textContent=showWire?'Sólido':'Malha';}
function show(obj,frame=false){root.clear();active=obj;if(obj)root.add(obj);setWire();report();if(frame)fit();}
function fit(angle='perspective'){if(!active)return;active.updateMatrixWorld(true);const b=new T.Box3().setFromObject(active),s=b.getSize(new T.Vector3()),c=b.getCenter(new T.Vector3());if(b.isEmpty())return;const radius=Math.max(s.length()/2,.01);controls.target.copy(c);const off=angle==='front'?new T.Vector3(.72,.34,1.25):angle==='rear'?new T.Vector3(-.82,.44,-1.25):angle==='side'?new T.Vector3(1,.05,.0):new T.Vector3(-1.05,.6,-1.25);off.normalize();camera.position.copy(c).addScaledVector(off,radius/(Math.tan(T.MathUtils.degToRad(camera.fov/2)))* (mode==='ref'&&active.name?(camera.aspect<1?.95/camera.aspect:.84):(camera.aspect<1?1.07/camera.aspect:.94)));camera.near=Math.max(radius/1000,.00001);camera.far=radius*1000;camera.updateProjectionMatrix();controls.maxDistance=radius*30;controls.minDistance=radius*.15;controls.update();grid.scale.setScalar(Math.max(s.x,s.z)/4);grid.position.set(c.x,b.min.y-.016,c.z);disk.position.set(c.x,b.min.y-.008,c.z);ring.position.set(c.x,b.min.y-.003,c.z);disk.scale.setScalar(Math.max(s.x,s.z)/4);ring.scale.copy(disk.scale);ring2.scale.copy(disk.scale);ring2.position.set(c.x,b.min.y-.002,c.z);shadow.position.set(c.x,b.min.y+.001,c.z);shadow.scale.set(s.x*1.65,s.z*1.24,1);}
function genUpdate(frame=false){const old=gen;gen=generate();if(mode==='gen')show(gen,frame);if(old)release(old);$('modelName').textContent=gen.name.replace('_',' ')+' · conceito';$('viewLabel').textContent='GERADOR PROCEDURAL';for(const [id,suffix,dec] of [['length',' m',2],['width',' m',2],['height',' m',2],['ride',' m',2],['wheel',' m',2],['segments',' lados',0]])$(id+'Out').textContent=num(id).toFixed(dec).replace('.',',')+suffix;}
const presets={hatch:[3.75,1.60,1.42,'#174eac'],sedan:[4.35,1.68,1.44,'#681a27'],sport:[4.50,1.96,1.16,'#147a75']};
function preset(t,reset=false){type=t;for(const b of $('types').querySelectorAll('button'))b.classList.toggle('active',b.dataset.type===t);const [l,w,h,p]=presets[t];$('length').value=l;$('width').value=w;$('height').value=h;$('paint').value=p;if(reset){$('accent').value=t==='sport'?'#e8ce27':'#dadde8';$('rim').value=t==='sport'?'#d6b137':'#aab2c0';$('glass').value='#172632';$('finish').value='metal';$('ride').value=t==='sport'?.10:.17;$('wheel').value=t==='sport'?.64:.58;$('segments').value=t==='sport'?16:12;$('rimStyle').value=t==='sport'?'sport':'classic';for(const id of ['spoiler','bodykit','dual','stripe'])$(id).checked=t==='sport';$('neon').checked=false;}genUpdate(true);}
$('types').onclick=e=>{if(e.target.dataset.type)preset(e.target.dataset.type,true);};
$('genPanel').addEventListener('input',e=>{if(e.target.matches('input,select')&&e.target.type!=='file')genUpdate(false);});
$('resetGen').onclick=()=>{if(genTexture){genTexture.dispose();genTexture=null;}$('genTextureName').textContent='Opcional · PNG/JPG';$('removeTexture').disabled=true;preset(type,true);};
$('genTexture').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;try{const bitmap=await createImageBitmap(f);const max=2048,scale=Math.min(1,max/Math.max(bitmap.width,bitmap.height)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(bitmap.width*scale));c.height=Math.max(1,Math.round(bitmap.height*scale));c.getContext('2d').drawImage(bitmap,0,0,c.width,c.height);bitmap.close();if(genTexture)genTexture.dispose();genTexture=new T.CanvasTexture(c);genTexture.colorSpace=T.SRGBColorSpace;genTexture.anisotropy=4;$('genTextureName').textContent=f.name+' · '+c.width+' × '+c.height;$('removeTexture').disabled=false;genUpdate(false);status('Textura aplicada à pintura. Confira o mapeamento.','success');}catch(e){status('Não foi possível abrir a textura: '+e.message,'error');}};
$('removeTexture').onclick=()=>{if(genTexture)genTexture.dispose();genTexture=null;$('genTextureName').textContent='Opcional · PNG/JPG';$('removeTexture').disabled=true;genUpdate(false);status('Textura removida.');};
$('front').onclick=()=>fit('front');$('rear').onclick=()=>fit('rear');$('sideView').onclick=()=>fit('side');$('spin').onclick=()=>{controls.autoRotate=!controls.autoRotate;controls.autoRotateSpeed=1.15;$('spin').textContent=controls.autoRotate?'Parar':'Girar';};$('frame').onclick=()=>fit();$('wire').onclick=()=>{showWire=!showWire;setWire();};
function selectMode(next){if(busy)return;if(mode==='ref'&&next!=='ref')referenceLab.leave();mode=next;$('refTab').classList.toggle('active',mode==='ref');$('refPanel').classList.toggle('hidden',mode!=='ref');$('refEditor').classList.toggle('hidden',mode!=='ref');$('refQuick').classList.toggle('hidden',mode!=='ref');$('genTab').classList.toggle('active',mode==='gen');$('impTab').classList.toggle('active',mode==='imp');$('genPanel').classList.toggle('hidden',mode!=='gen');$('impPanel').classList.toggle('hidden',mode!=='imp');if(mode==='gen'){show(gen,true);$('viewLabel').textContent='GERADOR PROCEDURAL';$('modelName').textContent=gen.name.replace('_',' ')+' · conceito';status('Altere os parâmetros e exporte seu veículo em GLB.');}else if(mode==='ref'){referenceLab.enter();}else{show(lastImport||source,true);$('viewLabel').textContent='OTIMIZAÇÃO GLB';$('modelName').textContent=source?importName:'Importe seu GLB';status(source?'Modelo carregado. Configure a redução ou aplique um kit.':'Selecione um modelo GLB estático para começar.');}}
referenceLab=createReferenceLab({show,status});$('refTab').onclick=()=>selectMode('ref');$('genTab').onclick=()=>selectMode('gen');$('impTab').onclick=()=>selectMode('imp');
function parseGLB(bytes){if(bytes.byteLength<20)throw Error('Arquivo GLB inválido.');const v=new DataView(bytes);if(v.getUint32(0,true)!==0x46546c67||v.getUint32(4,true)!==2||v.getUint32(12,true)>bytes.byteLength-20||v.getUint32(16,true)!==0x4e4f534a)throw Error('Selecione um GLB versão 2.');const json=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,v.getUint32(12,true))));if([...(json.buffers||[]),...(json.images||[])].some(x=>x.uri&&!x.uri.startsWith('data:')))throw Error('O GLB precisa conter todas as texturas e buffers internamente.');if((json.skins||[]).length||(json.animations||[]).length||(json.meshes||[]).some(m=>m.primitives.some(p=>p.targets?.length)))throw Error('Este MVP aceita modelos estáticos, sem animação, skin ou morph.');if((json.extensionsRequired||[]).some(x=>['KHR_draco_mesh_compression','KHR_texture_basisu'].includes(x)))throw Error('GLB com Draco ou KTX2 não suportado nesta versão.');return json;}
function busySet(on){busy=on;for(const id of ['fileInput','genTab','refTab','impTab','refExport','opt','original','optimized','applyKit','exportImp','exportGen'])$(id).disabled=on;if(!on){for(const id of ['opt','original','applyKit','exportImp'])$(id).disabled=!source;$('optimized').disabled=!optModel;}}
async function importFile(file){if(!file||busy)return;busySet(true);status('Lendo '+file.name+'…');try{const bytes=await file.arrayBuffer();parseGLB(bytes);const loader=new GLTFLoader();loader.setMeshoptDecoder(MeshoptDecoder);const gltf=await loader.parseAsync(bytes,'');const m=gltf.scene;if(!stats(m).tri)throw Error('O arquivo não possui malha triangular.');if(m.children.length===0)throw Error('Cena vazia.');release(source);release(optModel);release(tunedModel);tunedModel=null;source=m;optModel=null;kit=null;lastImport=m;source.name='modelo_importado';importName=file.name;$('modelName').textContent=importName;$('fileName').textContent=file.name+' · '+(file.size/1024/1024).toFixed(2)+' MB';show(source,true);status('Modelo original: '+fmt(stats(source).tri)+' triângulos. Pronto para otimização.','success');}catch(e){status(e.message||String(e),'error');}finally{busySet(false);}}
$('fileInput').onchange=e=>{importFile(e.target.files[0]);e.target.value='';};
$('drop').ondragover=e=>{e.preventDefault();e.currentTarget.style.borderColor='#aaf068';};$('drop').ondragleave=e=>{e.currentTarget.style.borderColor='';};$('drop').ondrop=e=>{e.preventDefault();e.currentTarget.style.borderColor='';importFile(e.dataTransfer.files[0]);};$('ratio').oninput=()=>{$('ratioOut').textContent=num('ratio')+'%';};
function cloneObject(obj){const g=obj.clone(true);g.traverse(o=>{if(o.isMesh){o.geometry=o.geometry.clone();o.material=Array.isArray(o.material)?o.material.map(m=>m.clone()):o.material.clone();}});return g;}
function readAttr(a){const v=new Float32Array(a.count*a.itemSize);for(let i=0;i<a.count;i++)for(let j=0;j<a.itemSize;j++)v[i*a.itemSize+j]=a.getComponent(i,j);return v;}
function simplifyGeo(input,ratio,error){
 let g=input.clone();if(!g.index){const old=g;g=mergeVertices(g,1e-5);old.dispose();}
 if(!g.index){g.dispose();return input.clone();}
 // Work per material group; meshoptimizer uses original indexed vertices and UV/normal weights.
 const idx=Uint32Array.from(g.index.array),pos=readAttr(g.attributes.position),normal=g.attributes.normal,uv=g.attributes.uv;const n=g.attributes.position.count,weights=[];if(normal)weights.push(.25,.25,.25);if(uv)weights.push(1,1);
 const stride=weights.length,attrs=new Float32Array(n*stride);
 if(stride)for(let i=0;i<n;i++){let j=i*stride;if(normal){attrs[j++]=normal.getX(i);attrs[j++]=normal.getY(i);attrs[j++]=normal.getZ(i);}if(uv){attrs[j++]=uv.getX(i);attrs[j]=uv.getY(i);}}
 const groups=g.groups.length?g.groups:[{start:0,count:idx.length,materialIndex:0}],out=[],newGroups=[];
 for(const gr of groups){const part=idx.slice(gr.start,gr.start+gr.count);const target=Math.max(3,Math.floor(part.length*ratio/3)*3);let reduced=part;
 if(target<part.length){try{[reduced]=stride?MeshoptSimplifier.simplifyWithAttributes(part,pos,3,attrs,stride,weights,null,target,error,[]):MeshoptSimplifier.simplify(part,pos,3,target,error,[]);}catch(e){console.warn('Preserving primitive due to simplifier error',e);}}
 if(!reduced.length)reduced=part;newGroups.push({start:out.length,count:reduced.length,materialIndex:gr.materialIndex});for(const i of reduced)out.push(i);
 }
 const remap=new Map(),oldIndices=[],newIdx=new Uint32Array(out.length);for(let i=0;i<out.length;i++){const v=out[i];if(!remap.has(v)){remap.set(v,oldIndices.length);oldIndices.push(v);}newIdx[i]=remap.get(v);}
 const result=new T.BufferGeometry();for(const [name,attr] of Object.entries(g.attributes)){const data=new Float32Array(oldIndices.length*attr.itemSize);for(let i=0;i<oldIndices.length;i++)for(let j=0;j<attr.itemSize;j++)data[i*attr.itemSize+j]=attr.getComponent(oldIndices[i],j);result.setAttribute(name,new T.BufferAttribute(data,attr.itemSize));}
 result.setIndex(new T.BufferAttribute(oldIndices.length<=65535?Uint16Array.from(newIdx):newIdx,1));if(g.groups.length)for(const gr of newGroups)result.addGroup(gr.start,gr.count,gr.materialIndex);if(!result.attributes.normal)result.computeVertexNormals();result.computeBoundingBox();result.computeBoundingSphere();g.dispose();return result;
}
function resizedTexture(tex,max,cache){if(cache.has(tex))return cache.get(tex);const im=tex.image,w=im?.width||im?.videoWidth,h=im?.height||im?.videoHeight;if(!max||!w||!h||Math.max(w,h)<=max){cache.set(tex,tex);return tex;}const ratio=max/Math.max(w,h),c=document.createElement('canvas');c.width=Math.max(1,Math.round(w*ratio));c.height=Math.max(1,Math.round(h*ratio));const ctx=c.getContext('2d');ctx.imageSmoothingQuality='high';ctx.drawImage(im,0,0,c.width,c.height);const cp=tex.clone();cp.image=c;cp.needsUpdate=true;cache.set(tex,cp);return cp;}
async function optimize(){if(!source||busy)return;busySet(true);status('Reduzindo malhas e redimensionando texturas…');try{await new Promise(r=>setTimeout(r,70));await MeshoptSimplifier.ready;if(!MeshoptSimplifier.supported)throw Error('Este navegador não suporta o simplificador WebAssembly.');const next=cloneObject(source),ratio=num('ratio')/100,err=num('quality'),max=num('textureSize'),cache=new Map(),meshes=[];next.traverse(o=>{if(o.isMesh)meshes.push(o);});for(const o of meshes){let geo=o.geometry;if(ratio<1){o.geometry=simplifyGeo(geo,ratio,err);geo.dispose();}
 if(bool('flat')){const prev=o.geometry;o.geometry=prev.index?prev.toNonIndexed():prev.clone();o.geometry.deleteAttribute('normal');o.geometry.deleteAttribute('tangent');o.geometry.computeVertexNormals();prev.dispose();}
 for(const m of(Array.isArray(o.material)?o.material:[o.material])){for(const key of Object.keys(m)){if(m[key]?.isTexture)m[key]=resizedTexture(m[key],max,cache);}m.flatShading=bool('flat');m.needsUpdate=true;}await new Promise(r=>setTimeout(r,0));}
 if(optModel)release(optModel);optModel=next;lastImport=next;kit=null;show(next,false);const before=stats(source).tri,after=stats(next).tri;status(fmt(before)+' → '+fmt(after)+' triângulos ('+((1-after/before)*100).toFixed(1).replace('.',',')+'% de redução).'+(after>before*ratio*1.05?' A preservação dos detalhes limitou a meta.':'')+' Confira o resultado antes de exportar.','success');}catch(e){status(e.message||String(e),'error');}finally{busySet(false);}}
$('opt').onclick=optimize;$('original').onclick=()=>{if(source){lastImport=source;kit=null;show(source,false);status('Exibindo modelo original.');}};$('optimized').onclick=()=>{if(optModel){lastImport=optModel;kit=null;show(optModel,false);status('Exibindo modelo otimizado.');}};
$('applyKit').onclick=()=>{if(!lastImport||busy)return;if(lastImport!==tunedModel){if(tunedModel)release(tunedModel);tunedModel=cloneObject(lastImport);lastImport=tunedModel;show(tunedModel,false);}const base=lastImport;const old=base.getObjectByName('kit_overlay');if(old){old.removeFromParent();release(old);}base.updateMatrixWorld(true);const b=new T.Box3().setFromObject(base),sz=b.getSize(new T.Vector3()),center=b.getCenter(new T.Vector3()),axis=$('axis').value,rot={'+z':0,'-z':Math.PI,'+x':Math.PI/2,'-x':-Math.PI/2}[axis];const overlay=new T.Group();overlay.name='kit_overlay';overlay.position.set(center.x,b.min.y,center.z);overlay.rotation.y=rot;
 // overlay coordinates expressed in world frame; base may have its own world transform.
 root.add(overlay);base.attach(overlay);const xaxis=axis.endsWith('x'),w=xaxis?sz.z:sz.x,l=xaxis?sz.x:sz.z;
 addKit(overlay,{l,w,h:sz.y,spoiler:bool('impSpoiler'),skirt:bool('impKit'),dual:bool('impDual'),ride:sz.y*.13,roofY:sz.y*.86});report();setWire();status('Kit aplicado ao modelo atual. Confira o alinhamento das peças; escolha outro eixo se necessário.','success');};
async function exportGLB(){if(!active||busy||referenceLab?.isBench())return;busySet(true);status('Gerando arquivo GLB…');const wasWire=showWire;try{showWire=false;setWire();const bin=await new GLTFExporter().parseAsync(active,{binary:true,onlyVisible:true,maxTextureSize:Infinity});const url=URL.createObjectURL(new Blob([bin],{type:'model/gltf-binary'})),a=document.createElement('a');const name=mode==='gen'?gen.name.toLowerCase():mode==='ref'?referenceLab.filename():importName.replace(/\.glb$/i,'')+'-vehicle-lab';a.href=url;a.download=name+'.glb';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);status('GLB exportado: '+(bin.byteLength/1024).toFixed(0)+' KB · '+fmt(stats(active).tri)+' triângulos.','success');}catch(e){status('Não foi possível exportar: '+(e.message||e),'error');}finally{showWire=wasWire;setWire();busySet(false);}}
$('exportGen').onclick=exportGLB;$('exportImp').onclick=exportGLB;$('refExport').onclick=exportGLB;
preset('hatch',true);status('Altere a carroceria, os materiais e o kit de tunagem. Exporte o GLB quando estiver pronto.');

const DB_NAME='caroptimizer-assets',DB_VERSION=1;
export async function openLibrary(){
 if(!('indexedDB'in globalThis))throw Error('Este navegador não oferece biblioteca local.');
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open(DB_NAME,DB_VERSION);req.onupgradeneeded=()=>{const db=req.result;if(!db.objectStoreNames.contains('assets')){const a=db.createObjectStore('assets',{keyPath:'id'});a.createIndex('vehicleId','vehicleId',{unique:false});}if(!db.objectStoreNames.contains('vehicles'))db.createObjectStore('vehicles',{keyPath:'id'});};
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error||Error('Não foi possível abrir a biblioteca.'));req.onblocked=()=>reject(Error('Feche outra aba antiga do carOptimizer e tente de novo.'));
 });
}
export function dbAll(db,store){return new Promise((res,rej)=>{const tx=db.transaction(store,'readonly'),r=tx.objectStore(store).getAll();r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});}
export function dbWrite(db,store,value){return new Promise((res,rej)=>{const tx=db.transaction(store,'readwrite');tx.objectStore(store).put(value);tx.oncomplete=()=>res();tx.onerror=()=>rej(tx.error||Error('Não foi possível salvar o arquivo.'));tx.onabort=()=>rej(tx.error||Error('Salvamento interrompido.'));});}
export function dbDelete(db,store,id){return new Promise((res,rej)=>{const tx=db.transaction(store,'readwrite');tx.objectStore(store).delete(id);tx.oncomplete=()=>res();tx.onerror=()=>rej(tx.error);tx.onabort=()=>rej(tx.error);});}

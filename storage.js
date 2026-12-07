let database;
function open(){
  database ??= new Promise((resolve,reject)=>{
    const request=indexedDB.open('showcase-gallery',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('works',{keyPath:'id'});
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
  }).catch(error=>{database=null;throw error;});
  return database;
}
async function transact(mode,operation){
  const db=await open();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('works',mode);
    const request=operation(tx.objectStore('works'));
    tx.oncomplete=()=>resolve(request.result);
    tx.onabort=()=>reject(tx.error||request.error);
    tx.onerror=()=>reject(tx.error||request.error);
  });
}
export async function records(){
  const rows=await transact('readonly',s=>s.getAll());
  return rows.sort((a,b)=>b.updated-a.updated);
}
export const store=value=>transact('readwrite',s=>s.put(value));
export const remove=id=>transact('readwrite',s=>s.delete(id));

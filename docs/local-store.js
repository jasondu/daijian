// One store per project. All conditional writes are checked and committed inside
// one IDB transaction, including when two tabs try to create the same paid job.
let opening
function database() {
  if (!opening) {
    opening = new Promise((resolve,reject)=>{
      const request = indexedDB.open('daijian-closet',1)
      request.onupgradeneeded = ()=>request.result.createObjectStore('objects')
      request.onerror = ()=>reject(request.error)
      request.onsuccess = ()=>{
        const db=request.result
        db.onversionchange=()=>{ db.close(); opening=undefined }
        db.onclose=()=>{ opening=undefined }
        resolve(db)
      }
    }).catch(error=>{opening=undefined;throw error})
  }
  return opening
}

async function transact(mode,operation) {
  const db=await database()
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('objects',mode)
    let result
    tx.oncomplete=()=>resolve(result)
    tx.onabort=()=>reject(tx.error||new Error('本机存储不可用，请检查剩余空间。'))
    operation(tx.objectStore('objects'),value=>{result=value})
  })
}

const getRecord=key=>transact('readonly',(store,done)=>{
  const lookup=store.get(key)
  lookup.onsuccess=()=>done(lookup.result)
})
const info=({etag,size,httpMetadata,customMetadata})=>({etag,size,httpMetadata,customMetadata})
export const localStore={
  async head(key){
    const record=await getRecord(key)
    return record?info(record):null
  },
  async get(key){
    const record=await getRecord(key)
    if(!record)return null
    const body=record.bytes
    return {...info(record),body,arrayBuffer:async()=>body,json:async()=>JSON.parse(new TextDecoder().decode(body))}
  },
  async put(key,value,{onlyIf,httpMetadata,customMetadata}={}){
    // Store ArrayBuffers, including PNGs, for compatibility with mobile Safari.
    const bytes=value instanceof ArrayBuffer?value:value instanceof Blob?await value.arrayBuffer():new TextEncoder().encode(value).buffer
    const record={bytes,size:bytes.byteLength,etag:crypto.randomUUID(),httpMetadata,customMetadata}
    return transact('readwrite',(store,done)=>{
      function write(){store.put(record,key);done(info(record))}
      if(!onlyIf)return write()
      const lookup=store.get(key)
      lookup.onsuccess=()=>{
        if((onlyIf.etagDoesNotMatch==='*'&&lookup.result)||
           (onlyIf.etagMatches&&onlyIf.etagMatches!==lookup.result?.etag))return done(null)
        write()
      }
    })
  },
  async list({prefix}){
    return transact('readonly',(store,done)=>{
      const matches=store.getAllKeys(IDBKeyRange.bound(prefix,prefix+'\uffff'))
      matches.onsuccess=()=>done({objects:matches.result.map(key=>({key})),truncated:false})
    })
  },
  async delete(key){
    return transact('readwrite',store=>store.delete(key))
  }
}

import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {handleJewels} from '../docs/lib/jewels.js'
import {sha} from '../docs/lib/masters.js'

const user='signed-in-user'
const root='studio/closet/v1/'+await sha(new TextEncoder().encode(user))+'/'
const id=crypto.randomUUID(),saveId=crypto.randomUUID()
const origin='https://studio.example',endpoint=origin+'/api/jewels'
const tile=readFileSync('docs/assets/studio/item-7.png')
const cut=new Blob([tile],{type:'image/png'})
const job={state:'ready',id,name:'方钻',slot:7,phase:'split',saved:2}
const fields={id,name:'方钻',slot:7,x:2274.75,y:595,w:90,h:167,angle:-2.5,fit:'ai',saveId,cut}
async function setup(){
 const objects=new Map()
 let serial=0
 const fail=new Set()
 const bucket={
  async put(path,data,opt={}){
   const prev=objects.get(path)
   if((opt.onlyIf?.etagMatches&&opt.onlyIf.etagMatches!==prev?.etag)||
     (opt.onlyIf?.etagDoesNotMatch==='*'&&prev))return null
   if(path.includes('/tiles/')){
    assert.ok(data instanceof ArrayBuffer)
    assert.equal(opt.customMetadata,undefined)
    if(fail.has('upload'))throw Error('upload')
   }
   if(fail.has('finish')&&path.endsWith('task.json'))throw Error('lock')
   if(fail.has('index')&&path.endsWith('catalog-v2.json'))throw Error('index')
   const body=new Blob([data])
   const r={key:path,size:body.size,etag:'v'+(++serial),customMetadata:opt.customMetadata,
    arrayBuffer:()=>body.arrayBuffer(),json:async()=>JSON.parse(await body.text()),get body(){return body.stream()}}
   objects.set(path,r)
   if(fail.has('lost-reply')&&path.endsWith('catalog-v2.json'))throw Error('reply lost')
   return r
  },
  async get(path){
   if(fail.has('corrupt')&&path.includes('/tiles/'))return {...objects.get(path),arrayBuffer:async()=>new Uint8Array(tile.length).buffer}
   return objects.get(path)
  },
  async head(path){return objects.get(path)},
  async list({prefix}){
   return {objects:[...objects.values()].filter(o=>o.key.startsWith(prefix)).map(({key})=>({key})),truncated:false}
  },
  async delete(path){
   if(fail.has('cleanup')&&path.includes('/draft/'))throw Error('cleanup')
   objects.delete(path)
  }
 }
 const call=(op,params={},q='')=>{
  const f=new FormData()
  if(op)for(const [k,v] of Object.entries({...fields,op,...params}))f.set(k,v)
  return handleJewels(new Request(endpoint+q,{method:op?'POST':'GET',body:op?f:undefined,
   headers:{Origin:origin,'X-Hamido':'jewels'}}),{bucket,user,request:()=>{throw Error('Unexpected paid request')}})
 }
 await bucket.put(root+'task.json',JSON.stringify(job))
 for(const k of ['shadow','metal'])await bucket.put(root+'draft/'+id+'/'+k,tile)
 return {call,fail,bucket,objects,read:async()=>await (await call()).json()}
}

for(const stage of ['cleanup','finish','lost-reply']){
 test('Committed save survives '+stage+' failure, retry returns same record',async()=>{
  const {call,read,fail}=await setup()
  fail.add(stage)
  const saved=await call('save')
  assert.equal(saved.status,200)
  const item=(await saved.json()).item
  assert.deepEqual((await read()).items,[item])
  assert.equal((await read()).job,null)
  assert.deepEqual(await (await call('save')).json(),{item})
  assert.equal((await read()).items.length,1)
  assert.deepEqual(Buffer.from(await (await call(null,{},'?image='+id)).arrayBuffer()),tile)
 })
}
for(const stage of ['upload','corrupt','index']){
 test('A real '+stage+' error retains both original AI layers for a free retry',async()=>{
  const {call,read,fail}=await setup()
  fail.add(stage)
  const saved=await call('save')
  assert.equal(saved.status,503)
  assert.equal((await saved.json()).retrySave,true)
  assert.equal((await read()).job.state,'ready')
  assert.equal((await read()).items.length,0)
  for(const k of ['shadow','metal'])assert.equal((await call(null,{},'?image='+id+'&layer='+k)).status,200)
  fail.clear()
  assert.equal((await call('save')).status,200)
  assert.equal((await read()).items.length,1)
  assert.equal((await read()).job,null)
 })
}
test('Legacy saved PNG and a leftover job are recovered as one item, preserving the original until a new save succeeds',async()=>{
 const {bucket,read,call,fail}=await setup()
 const old={id,slot:7,fit:true,name:'旧版钻戒',x:2250,y:598,w:90,h:167,angle:0,created:123}
 await bucket.put(root+'items/'+id+'.png',tile,{customMetadata:{detail:encodeURIComponent(JSON.stringify(old))}})
 const data=await read()
 assert.equal(data.recovered,id);assert.equal(data.job,null);assert.deepEqual(data.items,[old])
 fail.add('index')
 assert.equal((await call('save')).status,503)
 assert.deepEqual((await read()).items,[old])
 fail.clear()
 assert.equal((await call('save')).status,200)
 assert.equal((await read()).items.length,1)
 assert.equal((await read()).items[0].name,fields.name)
 assert.equal((await call('delete')).status,200)
 assert.deepEqual((await read()).items,[])
})

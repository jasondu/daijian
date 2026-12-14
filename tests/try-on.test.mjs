import {test} from 'node:test'
import assert from 'node:assert/strict'
import {handleTryOn} from '../docs/lib/try-on.js'
const file=type=>new Blob([new Uint8Array(type==='png'?[137,80,78,71]:[255,216,255]),new Uint8Array(150)],{type:'image/'+type});
function create(mode='hand',ids='0,7'){
 const fd=new FormData()
 for(const [k,v] of Object.entries({mode,ids,op:'create',target:file('jpeg'),reference:file(mode==='mask'?'png':'jpeg')}))fd.set(k,v)
 return fd
}
function send(fd,request,user='owner',secret='test-only'){
 const req=new Request('https://example.org/api/try-on',{method:'POST',body:fd,headers:{'x-hamido':'studio',Origin:'https://example.org'}})
 return handleTryOn(req,{user,secret,request})
}
for (const mode of ['mask','hand'])test('Kie request '+mode,async()=>{
 let n=0
 const response=await send(create(mode),async (url,opt)=>{
   n++
   assert.equal(opt.headers.Authorization,'Bearer test-only')
   if(url.endsWith('file-stream-upload')){
     assert.ok(opt.body.get('file').size)
     return Response.json({code:200,data:{downloadUrl:'https://cdn.example.org/test/'+n}})
   }
   const {model,input}=JSON.parse(opt.body)
   assert.equal(model,'nano-banana-3')
   assert.equal(input.image_input.length,mode==='mask'?1:2)
   assert.equal(input.aspect_ratio,'auto')
   assert.equal(input.mask_url,mode==='mask'?'https://cdn.example.org/test/2':undefined)
   assert.equal(input.image_input[0],'https://cdn.example.org/test/1')
   assert.ok(input.prompt.includes('cushion-cut solitaire'))
   return Response.json({code:200,data:{taskId:'test-001'}})
 })
 assert.equal(response.status,200);assert.equal((await response.json()).task,'test-001')
 assert.equal(n,3)
})
test('reject before reaching provider',async()=>{
 const unexpected=()=>{throw Error('called')}
 assert.equal((await send(create('hand','0,0'),unexpected)).status,400)
 assert.equal((await send(create('hand','bad'),unexpected)).status,400)
 assert.equal((await send(create(),unexpected,null)).status,401)
 assert.equal((await send(create(),unexpected,'owner','')).status,400)
 assert.equal((await send(create(),async()=>Response.json({code:401}))).status,401)
})
for(const state of ['waiting','generating','fail','success'])test('check '+state,async()=>{
 const fd=new FormData();fd.set('op','status');fd.set('task','test-001')
 const r=await send(fd,async url=>{
   assert.ok(url.endsWith('recordInfo?taskId=test-001'))
   return Response.json({code:200,data:{state,resultJson:JSON.stringify({resultUrls:['https://cdn.example.org/image.png']})}})
 })
 const result=await r.json();assert.equal(result.state,state==='waiting'?'queued':state)
 if(state==='success')assert.equal(result.url,'https://cdn.example.org/image.png')
})

import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {Miniflare,Response} from 'miniflare'
import {models,recognize} from '../docs/lib/jewel-models.js'
import {detect,cutLocal,cutGenerated,fitLocal,place} from '../docs/jewel-image.js'
const origin='https://studio.example',url=origin+'/api/jewels'
const entry=`import {handleJewels} from './docs/lib/jewels.js'
export default {fetch(request,env){return handleJewels(request,{user:request.headers.get('test-user'),bucket:env.BUCKET})}}`
const id='b690c7de-02eb-4191-a456-3226d1567203'
const img=(n,type)=>new Blob([readFileSync('docs/assets/studio/'+n)],{type})
const ref=img('stack-3104.jpg','image/jpeg'),hand=img('hand.webp','image/webp')
const cut=img('item-7.png','image/png')
const bytes=new Uint8Array(2048),dv=new DataView(bytes.buffer)
for(const [pos,val] of [[0,0x89504e47],[4,0x0d0a1a0a],[12,0x49484452],[16,3104],[20,1337],[2040,0x49454e44]])dv.setUint32(pos,val)
bytes[25]=6
const mask=new Blob([bytes],{type:'image/png'})
dv.setUint32(16,4096);dv.setUint32(20,1764)

test('DeepSeek scans handle empty images, provider errors and invalid responses without extra requests',async()=>{
 for(const [body,status,expected] of [
  [{output_text:'{"objects":[]}',status:'completed'},200,200],
  [{code:402,msg:'no credits'},200,402],
  [{error:{type:'rate_limit_error'}},200,429],
  [{error:{type:'authentication_error'}},200,401],
  [{},403,401],
  [{error:{type:'service_error',message:'test-credential'}},200,502],
  [{status:'incomplete',output_text:'{"objects":[]}'},200,502],
  [{output:[{type:'reasoning',summary:[{text:'{"objects":[]}'}]}]},200,502],
  [{output_text:'malformed'},200,502],
  [null,0,502],
 ]){
  let calls=0
  const scan=recognize(async()=>{
   calls++
   if(!status)throw new TypeError('test-credential')
   return Response.json(body,{status})
  },'test-credential',ref)
  if(expected===200)assert.deepEqual(await scan,[])
  else await assert.rejects(scan,e=>e.status===expected&&!e.message.includes('test-credential'))
  assert.equal(calls,1)
 }
})

test('Private jewelry collection, vision, paid job locks, reload and two-layer import',async t=>{
 let requests=0,scans=0,uploads=0,failSubmit=false
 const errors=[]
 const mf=new Miniflare({
  compatibilityDate:'2026-05-15',compatibilityFlags:['nodejs_compat'],r2Buckets:['BUCKET'],
  modules:[{type:'ESModule',path:'jewels-test.js',contents:entry},
    ...['jewels','jewel-models','layer-plan','masters','try-on'].map(n=>({type:'ESModule',path:'docs/lib/'+n+'.js'}))],
  outboundService:async req=>{
   try{
    const endpoint=new URL(req.url)
    if(endpoint.hostname==='cdn.example'){
     assert.equal(req.headers.has('Authorization'),false)
     assert.ok(['/metal','/shadow'].includes(endpoint.pathname))
     return new Response(bytes)
    }
    assert.equal(req.headers.get('authorization'),'Bearer test-credential')
    if(endpoint.hostname==='kieai.redpandaai.co'){
     uploads++
     const f=await req.formData()
     const file=f.get('file')
     return Response.json({code:200,data:{downloadUrl:'https://cdn.example/'+file.size}})
    }
    assert.equal(endpoint.hostname,'api.kie.ai')
    if(endpoint.pathname==='/openai/v1/responses'){
     scans++
     const data=await req.json();assert.equal(data.stream,false)
     assert.equal(data.model,'deepseek-v4-1-flash')
     assert.equal(data.reasoning.effort,'none')
     assert.equal(data.text.format.type,'json_object')
     assert.equal(data.input[0].role,'user')
     const [prompt,image]=data.input[0].content
     assert.equal(prompt.type,'input_text')
     assert.match(prompt.text,/JSON/)
     assert.equal(image.type,'input_image')
     assert.ok(image.image_url==='data:image/jpeg;base64,'+Buffer.from(await ref.arrayBuffer()).toString('base64'))
     const objects=[{type:'ring',box:[120,55,290,150],name:'钻戒'},{type:'bracelet',box:[600,400,960,730],name:'链条'},
       {type:'other',box:[100,50,500,800]},{type:'ring',box:[-1,55,290,150]},{type:'bracelet',box:[290,55,120,150]}]
     return Response.json({status:'completed',output:[
       {type:'reasoning',summary:[{type:'summary_text',text:'{"objects":[]}'}]},
       {type:'message',role:'assistant',content:[{type:'output_text',text:JSON.stringify({objects})}]}
     ]})
    }
    if(endpoint.pathname.endsWith('createTask')){
     const data=await req.json();requests++
     assert.equal(data.input.resolution,'4K')
     if(data.model===models.fit){
      assert.equal(data.input.mask_url,'https://cdn.example/'+mask.size)
      assert.deepEqual(data.input.image_input,[hand,ref].map(x=>'https://cdn.example/'+x.size))
      assert.match(data.input.prompt,/index finger/)
     }else{
      assert.equal(data.model,models.split);assert.equal(data.input.layer_prompts.length,3)
      assert.equal(data.input.image_url,'https://cdn.example/fit')
     }
     if(failSubmit)return new Response('lost',{status:502})
     return Response.json({code:200,data:{taskId:data.model===models.fit?'fit':'split'}})
    }
    const type=endpoint.searchParams.get('taskId')
    const resultUrls=(type==='fit'?['fit']:['unused','shadow','metal']).map(n=>'https://cdn.example/'+n)
    return Response.json({code:200,data:{model:models[type],state:'success',resultJson:JSON.stringify({resultUrls})}})
   }catch(e){errors.push(e.message);return new Response('mock failure',{status:500})}
  }
 })
 t.after(()=>mf.dispose())
 async function send(op,params={},user='a',site=origin){
  const f=new FormData()
  if(op)for(const [k,v] of Object.entries({op,id,name:'星光',slot:9,key:'test-credential',...params}))f.set(k,v)
  const req=new Request(url,{method:op?'POST':'GET',headers:{origin:site,'test-user':user,'x-hamido':'jewels'},body:op?f:undefined})
  const r=await mf.dispatchFetch(url,{method:req.method,headers:Object.fromEntries(req.headers),body:op?new Uint8Array(await req.arrayBuffer()):undefined})
  const raw=await r.text()
  assert.deepEqual(errors,[]);assert.doesNotMatch(raw,/test-credential|cdn.example/)
  return {status:r.status,...JSON.parse(raw)}
 }
 const pic=(user,layer='')=>mf.dispatchFetch(url+'?image='+id+layer,{headers:{'test-user':user}})
 const meta={x:2210,y:448,w:70,h:169,angle:12,cut}
 assert.equal((await send(null,{},'')).status,401)
 assert.equal((await send('save',meta,'a','https://elsewhere.example')).status,403)
 assert.equal((await send('save',{...meta,cut:ref})).status,400)
 assert.equal((await send('save',{...meta,key:''})).status,200)
 assert.equal((await send()).items[0].name,'星光')
 assert.equal((await send(null,{},'b')).items.length,0)
 assert.equal((await pic('b')).status,404)
 assert.equal((await pic('a')).status,200)
 await send('save',{...meta,name:'银戒',angle:-60})
 assert.equal((await send()).items[0].angle,-60)
 await send('delete')
 assert.equal((await send()).items.length,0)
 const scan=await send('scan',{reference:ref})
 assert.deepEqual(scan.objects,[
  {type:'ring',name:'钻戒',x:.055,y:.12,w:.095,h:.17},
  {type:'bracelet',name:'链条',x:.4,y:.6,w:.33,h:.36}
 ])
 assert.equal(scans,1);assert.equal(uploads,0);assert.equal(requests,0)
 assert.equal(models.fit,'nano-banana-3')
 const start={hand,reference:ref,mask}
 assert.equal((await send('start',{...start,slot:8})).status,400)
 await Promise.all([send('start',start),send('start',start)])
 assert.equal(requests,1)
 assert.equal((await send()).job.phase,'fit')
 assert.equal((await send('poll')).job.phase,'split')
 assert.equal((await send('start',start)).job.phase,'split')
 assert.equal((await send('poll')).job.saved,1)
 assert.equal((await send()).job.saved,1)
 assert.equal((await send('poll')).job.state,'ready')
 assert.equal((await pic('b','&layer=metal')).status,404)
 assert.equal((await pic('a','&layer=shadow')).status,200)
 assert.equal(requests,2)
 await send('save',{...meta,fit:'ai'})
 assert.equal((await send()).job,null)
 assert.equal((await pic('a','&layer=metal')).status,404)
 assert.equal((await send()).items[0].fit,true)
 assert.equal((await send('start',start)).status,409)
 assert.equal(requests,2)
 await send('delete')
 failSubmit=true
 assert.equal((await send('start',start)).status,502)
 assert.equal((await send('start',start)).job.state,'uncertain')
 assert.equal(requests,3)
 assert.equal((await send('recover',{task:'fit'})).job.state,'pending')
 await send('discard')
 assert.equal((await send()).job,null)
})

let native
try{native=createRequire(import.meta.url)('@napi-rs/canvas')}catch{}
test('multiple objects, clean cutout, alpha import, wrong finger rejection', {skip:!native},async()=>{
 const {createCanvas}=native
 globalThis.document={createElement:()=>createCanvas(1,1)}
 const source=createCanvas(450,240),g=source.getContext('2d')
 g.fillStyle='#fff';g.fillRect(0,0,450,240)
 g.strokeStyle='#c68d48';g.lineWidth=11
 for(const x of [115,335]){g.beginPath();g.arc(x,120,63,0,Math.PI*2);g.stroke()}
 const {boxes,clean}=detect(source)
 assert.equal(boxes.length,2)
 const tile=cutLocal(source,boxes[1],clean)
 assert.ok(tile.width<145&&tile.width>130)
 assert.equal(tile.getContext('2d').getImageData(60,60,1,1).data[3],0)
 const a={...fitLocal(tile,5),tile}
 const canvas=createCanvas(4096,1764),ctx=canvas.getContext('2d')
 ctx.scale(4096/3104,1764/1337);place(ctx,a)
 const item=await cutGenerated({slot:5},async()=>canvas)
 assert.ok(item.w<210&&item.h>150)
 await assert.rejects(()=>cutGenerated({slot:0},async()=>canvas),/位置/)
})

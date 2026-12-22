import test from 'node:test'
import assert from 'node:assert/strict'
import {advance,progress,root,removeLayers} from '../docs/necklace/layers.js'
import {URL_CREATE,URL_QUERY} from '../docs/lib/try-on.js'
import {placement,validArea,alphaBounds} from '../docs/necklace/placement.js'
import {models,recognize} from '../docs/lib/jewel-models.js'
function mock(){
 const data=new Map(),calls=[],read=[]
 const store={
  get:async k=>data.get(k),head:async k=>data.has(k),delete:async k=>data.delete(k),
  async put(k,v,{onlyIf}={}){
   if(onlyIf&&(onlyIf.etagMatches?data.get(k)?.etag!==onlyIf.etagMatches:data.has(k)))return null
   const rec={etag:crypto.randomUUID(),json:async()=>JSON.parse(v)}
   data.set(k,rec);return rec
  }
 }
 const ok=data=>Response.json({code:200,data})
 const png=new Uint8Array(1200),view=new DataView(png.buffer)
 for(const [p,n] of [[0,0x89504e47],[4,0x0d0a1a0a],[12,0x49484452],[16,4096],[20,4096],[1192,0x49454e44]])view.setUint32(p,n)
 png[25]=6
 const remote=async(url,opts)=>{
  if(url.endsWith('file-stream-upload'))return ok({downloadUrl:'https://cdn.test/'+(opts.body.get('file').type==='image/png'?'mask':'ref')})
  if(url===URL_CREATE){
   calls.push(JSON.parse(opts.body))
   return ok({taskId:calls.length===1?'fit':'split'})
  }
  if(url.startsWith(URL_QUERY)){
   const phase=url.slice(URL_QUERY.length)
   return ok({state:'success',model:models[phase],resultJson:{resultUrls:(phase==='fit'?['fit']:['base','shadow','metal']).map(k=>'https://cdn.test/'+k)}})
  }
  assert.equal(opts.headers,undefined)
  return new Response(png)
 }
 const step=(opts={})=>advance(store,remote,'mock-only',{checkLayer:async(_,key)=>read.push(key),...opts})
 const start={mask:new Blob(['mask'],{type:'image/png'}),area:placement(),target:new Blob(['target']),reference:new Blob(['ref']),name:'gold',description:'gold necklace'}
 return {step,start,store,calls,read,png}
}
test('fit once, split once, resume transparent layer downloads and delete all parts',async()=>{
 const {step,start,store,calls,read}=mock()
 const {id}=await step({start})
 await step()
 assert.deepEqual(calls.map(a=>a.model),['nano-banana-3','nano-banana-3-layer-decomposition'])
 assert.equal(calls[0].input.image_input.length,2)
 assert.equal(calls[0].input.mask_url,'https://cdn.test/mask')
 assert.deepEqual((await progress(store)).area,start.area)
 assert.equal(calls[1].input.image_url,'https://cdn.test/fit')
 assert.equal(calls[1].input.layer_prompts.length,3)
 assert.ok(calls.every(a=>a.input.resolution==='4K'))
 await step()
 await assert.rejects(step({checkLayer:()=>{throw Error('bad alpha')}}),/bad alpha/)
 assert.equal((await progress(store)).saved,1)
 await step()
 assert.equal((await step()).state,'ready')
 assert.equal(calls.length,2)
 assert.deepEqual(read,['base','shadow','metal'])
 assert.equal((await progress(store)).state,'idle')
 assert.ok(await store.head(root+id+'/meta'))
 await removeLayers(store,id)
 for(const name of ['base','shadow','metal','meta'])assert.equal(await store.head(root+id+'/'+name),false)
})
test('competing starts cannot create duplicate paid fit jobs, opaque layers never publish',async()=>{
 const {step,start,store,calls,png}=mock()
 await Promise.allSettled([step({start}),step({start})])
 assert.equal(calls.length,1)
 const {id}=await step()
 await step()
 png[25]=2
 await assert.rejects(step(),/透明/)
 assert.equal(await store.head(root+id+'/meta'),false)
 await step({discard:true})
 assert.equal(await store.head(root+id+'/base'),false)
})
test('missing mask or invalid area cannot start a paid job',async()=>{
 const {step,start,calls}=mock()
 await assert.rejects(step({start:{...start,mask:null}}),/区域/)
 await assert.rejects(step({start:{...start,area:{...start.area,x:2}}}),/区域/)
 assert.equal(calls.length,0)
})
test('necklace and hand scans use separate categories and filter malformed boxes',async()=>{
 const prompts=[]
 const api=async(url,options)=>{
  const data=JSON.parse(options.body)
  assert.equal(data.model,'deepseek-v4-1-flash')
  prompts.push(data.input[0].content[0].text)
  const objects=[
   {type:'necklace',box:[120,50,300,420],name:'金链'},
   {type:'necklace',box:[0,0,8,1200]},
   {type:'necklace',box:[305,535,965,998],name:'珍珠'},
   {type:'ring',box:[50,30,110,90]},
   {type:'bracelet',box:[250,130,510,190]}
  ]
  return Response.json({output_text:JSON.stringify({objects})})
 }
 const file=new Blob(['sample'])
 const chains=await recognize(api,'test',file,'necklace')
 assert.deepEqual(chains.map(v=>v.name),['金链','珍珠'])
 assert.deepEqual([chains[0].x,chains[0].y,chains[0].w,chains[0].h],[.05,.12,.37,.18])
 assert.deepEqual((await recognize(api,'test',file)).map(v=>v.type),['ring','bracelet'])
 assert.match(prompts[0],/necklaces/);assert.match(prompts[1],/finger ring/)
})
test('mask follows placement, rejects wrong location, opaque or empty results',()=>{
 const area=placement({x:.28,y:.36,w:.44,h:.32})
 assert.ok(validArea(area));assert.ok(area.y<.36&&area.x<.28)
 assert.throws(()=>placement({x:0,y:0,w:1,h:1}),/调整/)
 const d=new Uint8Array(100*100*4)
 assert.throws(()=>alphaBounds(d,100,100,'metal',area),/为空/)
 for(let x=30;x<=70;x++)d[((60-Math.abs(50-x))*100+x)*4+3]=255
 assert.ok(alphaBounds(d,100,100,'metal',area).w>.39)
 assert.throws(()=>alphaBounds(d,100,100,'metal',{x:.1,y:0,w:.8,h:.25}),/偏离/)
 assert.throws(()=>alphaBounds(d.fill(255),100,100,'shadow',area),/不透明/)
})

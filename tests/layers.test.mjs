import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Miniflare,Response} from 'miniflare'
import {plan,model} from '../docs/lib/layer-plan.js'
const origin='https://studio.example', endpoint=origin+'/api/layers'
const groups=Object.keys(plan)
const ref=n=>readFileSync('docs/assets/studio/'+(plan[n].source==='hand'?'hand.webp':'stack-3104.jpg'))
const entry=`
import {handleLayers} from './docs/lib/layers.js'
export default {
  async fetch(req,env) {return handleLayers(req,{user:req.headers.get('test-user'),bucket:env.BUCKET})}
}`
const png=new Uint8Array(2048)
const view=new DataView(png.buffer)
for(const [offset,value] of [[0,0x89504e47],[4,0x0d0a1a0a],[12,0x49484452],[16,4096],[20,1764],[2040,0x49454e44]])view.setUint32(offset,value)
png[25]=6

test('Workers smoke test · private layer manifests, Kie contract, checkpoints and activation',async t=>{
 let job=0,redirect=false,opaque=false,ambiguous=false,badCount=false
 const created={},downloaded=[],errors=[]
 const mf=new Miniflare({
  compatibilityDate:'2026-05-15',compatibilityFlags:['nodejs_compat'],r2Buckets:['BUCKET'],
  modules:[{type:'ESModule',path:'layers-test.js',contents:entry},
    ...['layers','masters','try-on','layer-plan'].map(n=>({type:'ESModule',path:'docs/lib/'+n+'.js'}))],
  outboundService:async req=>{
   try{
    const url=new URL(req.url)
    if(url.hostname==='cdn.example'){
      assert.equal(req.headers.has('Authorization'),false)
      if(redirect)return Response.redirect('https://other.example/asset',307)
      downloaded.push(url.pathname)
      const copy=png.slice()
      if(opaque)copy[25]=2
      return new Response(copy)
    }
    assert.equal(req.headers.get('Authorization'),'Bearer private-test-key')
    if(url.hostname==='kieai.redpandaai.co'){
     const f=await req.formData()
     assert.ok([ref('base').length,ref('wrist').length].includes(f.get('file').size))
     return Response.json({code:200,data:{downloadUrl:'https://cdn.example/source.jpg'}})
    }
    assert.equal(url.hostname,'api.kie.ai')
    if(url.pathname.endsWith('/createTask')){
     const data=await req.json()
     assert.equal(data.model,model)
     const n=groups.find(n=>plan[n].prompts[0]===data.input.layer_prompts[0])
     assert.deepEqual(data.input,{resolution:'4K',image_url:'https://cdn.example/source.jpg',layer_prompts:plan[n].prompts})
     assert.ok(plan[n].prompts.every(s=>s.length<=500))
     const taskId='job-'+(++job)
     created[taskId]=n
     if(ambiguous)return new Response('lost',{status:502})
     return Response.json({code:200,data:{taskId}})
    }
    const name=created[url.searchParams.get('taskId')]
    assert.ok(name)
    const resultUrls=plan[name].keys.map((k,i)=>'https://cdn.example/'+name+'/'+i+'.png')
    if(badCount)resultUrls.pop()
    return Response.json({code:200,data:{model,state:'success',resultJson:JSON.stringify({resultUrls})}})
   }catch(e){errors.push(e.message);return new Response('test failed',{status:500})}
  }
 })
 t.after(()=>mf.dispose())
 async function send(op,name='base',args={},user='owner'){
  const form=new FormData()
  if(op){
   form.set('op',op);form.set('name',name);form.set('key','private-test-key')
   if(op==='start')form.set('source',new Blob([ref(name)]),'ref.jpg')
   for(const [k,v] of Object.entries(args))form.set(k,v)
  }
  const req=new Request(endpoint,{headers:{Origin:origin,'test-user':user,'X-Hamido':'layers'},method:op?'POST':'GET',body:op?form:undefined})
  const r=await mf.dispatchFetch(endpoint,{method:req.method,headers:Object.fromEntries(req.headers),body:op?new Uint8Array(await req.arrayBuffer()):undefined})
  const text=await r.text()
  assert.deepEqual(errors,[])
  assert.doesNotMatch(text,/private-test-key|cdn.example|job-/)
  return {status:r.status,...JSON.parse(text)}
 }
 assert.equal((await send(null,'base',{},'')).status,401)
 assert.equal((await send('start','base',{source:new Blob(['untrusted'])})).status,400)
 assert.equal((await send('activate')).status,409)
 assert.equal((await send()).active,false)
 await Promise.all([send('start'),send('start')])
 assert.equal(job,1)
 redirect=true
 assert.equal((await send('poll')).status,502)
 assert.equal((await send()).groups.base.saved,0)
 redirect=false
 for(const n of groups){
  assert.equal((await send('start',n)).state,'pending')
  for(let i=1;i<=plan[n].keys.filter(Boolean).length;i++){
   const step=await send('poll',n)
   assert.equal(step.saved,i)
   assert.equal((await send()).groups[n].saved,i)
  }
  assert.equal((await send('start',n)).state,'ready')
 }
 assert.equal(job,3);assert.equal(downloaded.length,13)
 assert.ok(!downloaded.includes('/rings/0.png')&&!downloaded.includes('/wrist/0.png'))
 const state=await send(),version=groups.map(n=>state.groups[n].revision).join('.')
 assert.equal((await send('activate','base',{version:'bad'})).status,409)
 assert.equal((await send('activate','base',{version})).active,true)
 assert.equal((await send()).active,true)
 assert.equal((await send('start','base',{retry:state.groups.base.revision})).status,409)
 const readImg=user=>mf.dispatchFetch(endpoint+'?image=hand&v='+state.groups.base.revision,{headers:{'test-user':user}})
 assert.equal((await readImg('other')).status,409)
 assert.equal((await readImg('owner')).status,200)
 assert.equal((await send('local')).active,false)
 opaque=true
 await send('start','rings',{retry:state.groups.rings.revision})
 assert.equal((await send('poll','rings')).state,'invalid')
 opaque=false;badCount=true
 await send('start','base',{retry:state.groups.base.revision})
 assert.equal((await send('poll')).state,'invalid')
 badCount=false;ambiguous=true
 assert.equal((await send('start','wrist',{retry:state.groups.wrist.revision})).status,502)
 assert.equal((await send('start','wrist')).state,'uncertain')
 assert.equal(job,6)
 assert.equal((await send('recover','wrist',{task:'job-6'})).state,'pending')
 assert.equal((await send('poll','wrist')).saved,1)
 assert.equal(job,6)
})

import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {handleMasters} from '../docs/lib/masters.js'

const origin='https://studio.example'
const endpoint=origin+'/api/masters'
const key='test-credential'
const model='nano-banana-3-upscale'
function png(width=4096,height=1765) {
  const bytes=new Uint8Array(2048)
  const view=new DataView(bytes.buffer)
  for (const [i,val] of [[0,0x89504e47],[4,0x0d0a1a0a],[12,0x49484452],[16,width],[20,height],[2040,0x49454e44]]) view.setUint32(i,val)
  return new Response(bytes)
}
function setup({result=png,onCreate}={}) {
  const data=new Map(),calls=[]
  let seq=0
  const bucket={
    async put(path,value,{onlyIf}={}) {
      const previous=data.get(path)
      if (onlyIf?.etagDoesNotMatch==='*'&&previous) return null
      if (onlyIf?.etagMatches&&onlyIf.etagMatches!==previous?.etag) return null
      const etag=String(++seq)
      data.set(path,{etag,value})
      return {etag}
    },
    async get(path) {
      const e=data.get(path)
      if (!e) return null
      return {etag:e.etag,json:async()=>JSON.parse(e.value),body:e.value,size:e.value.size}
    }
  }
  const request=async (url,options)=>{
    calls.push(url)
    if (url==='https://test.example/result.png') {
      assert.equal(options.headers,undefined)
      return result()
    }
    assert.equal(options.headers.Authorization,'Bearer '+key)
    if (url.endsWith('/file-stream-upload')) {
      assert.match(options.body.get('fileName'),/\.(jpg|webp)$/)
      return Response.json({code:200,data:{downloadUrl:'https://test.example/img.jpg'}})
    }
    if (url.endsWith('/createTask')) {
      assert.deepEqual(JSON.parse(options.body),{model,input:{image_url:'https://test.example/img.jpg',output_format:'png',resolution:'4K'}})
      if (onCreate) return onCreate()
      return Response.json({code:200,data:{taskId:'job-test'}})
    }
    assert.ok(url.endsWith('recordInfo?taskId=job-test'))
    return Response.json({code:200,data:{model,state:'success',resultJson:JSON.stringify({resultUrls:['https://test.example/result.png']})}})
  }
  const ctx={user:'owner',bucket,request}
  const get=(query='',user='owner')=>handleMasters(new Request(endpoint+query),{...ctx,user})
  async function send(op='start',name='hand',extra={}) {
    const form=new FormData()
    for (const [k,v] of Object.entries({name,op,key,...extra})) form.set(k,v)
    if(op==='start'&&!extra.source) form.set('source',new Blob([readFileSync('docs/assets/studio/'+(name==='hand'?'hand.webp':'stack-3104.jpg'))]))
    return handleMasters(new Request(endpoint,{method:'POST',body:form,headers:{'X-Hamido':'4k',Origin:origin}}),ctx)
  }
  return {bucket,ctx,data,calls,get,send}
}
test('4K jobs are independent, accessible only to the owner and recoverable after reload',async()=>{
  const {get,send,calls,data}=setup()
  assert.equal((await get('',null)).status,401)
  for (const name of ['hand','stack']) {
    assert.equal((await (await get()).json())[name].state,'idle')
    assert.equal((await (await send('start',name)).json()).state,'pending')
    assert.equal((await (await get()).json())[name].state,'pending')
    assert.equal((await get('?image='+name)).status,404)
    assert.deepEqual(await (await send('poll',name)).json(),{state:'ready',width:4096,height:1765})
    assert.equal((await get('?image='+name)).headers.get('content-type'),'image/png')
    assert.equal((await get('?image='+name,'someone')).status,404)
    assert.equal((await (await send('start',name)).json()).state,'ready')
  }
  assert.equal(calls.length,8)
  assert.ok(!JSON.stringify([...data]).includes(key))
  assert.ok(!JSON.stringify([...data]).includes('https:'))
})
test('two simultaneous clicks create one paid task',async()=>{
  const {send,calls}=setup()
  await Promise.all([send(),send()])
  assert.equal(calls.filter(x=>x.endsWith('/createTask')).length,1)
})
test('no arbitrary file, foreign origin, or missing credential',async()=>{
  const {send,calls,ctx}=setup()
  assert.equal((await send('start','hand',{key:''})).status,400)
  assert.equal((await send('start','hand',{source:new Blob(['test'])})).status,400)
  assert.equal((await handleMasters(new Request(endpoint,{method:'POST',headers:{Origin:'https://elsewhere.example','X-Hamido':'4k'}}),ctx)).status,403)
  assert.equal(calls.length,0)
})
test('ambiguous timeouts do not cause a second charge, task ID resumes',async()=>{
  const {send,calls}=setup({onCreate:()=>{throw Error('disconnect')}})
  assert.equal((await send()).status,502)
  assert.equal((await (await send()).json()).state,'uncertain')
  assert.equal(calls.length,2)
  assert.equal((await (await send('recover','hand',{task:'job-test'})).json()).state,'pending')
  assert.equal((await (await send('poll')).json()).state,'ready')
})
for (const [width,height] of [[840,362],[4096,4096]]) test('reject wrong size '+width+' x '+height,async()=>{
  const {send,get}=setup({result:()=>png(width,height)})
  await send()
  assert.equal((await (await send('poll')).json()).state,'invalid')
  assert.equal((await get('?image=hand')).status,404)
})
test('broken image may be fetched again at no additional charge',async()=>{
  const {send,calls}=setup({result:()=>new Response('error')})
  await send()
  assert.equal((await send('poll')).status,502)
  assert.equal((await (await send()).json()).state,'pending')
  assert.equal(calls.filter(x=>x.endsWith('/createTask')).length,1)
})

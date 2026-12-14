// Run the actual worker fetch implementation. Only the remote Kie hosts are simulated.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Miniflare,Response} from 'miniflare'

const entry = `
import {handleMasters} from './docs/lib/masters.js'
export default {
  async fetch(req,env) {
    return handleMasters(req,{user:'worker-test',bucket:env.BUCKET})
  }
}`
const origin='https://studio.example'
const endpoint=origin+'/api/masters'
const png = new Uint8Array(2048)
const view = new DataView(png.buffer)
for (const [offset,value] of [[0,0x89504e47],[4,0x0d0a1a0a],[12,0x49484452],[16,4096],[20,1765],[2040,0x49454e44]]) view.setUint32(offset,value)

test('Workers fetch supports the full 4K flow, with no key on downloads or redirects', async t=>{
  const urls=[]
  const errors=[]
  let redirect=false
  const mf=new Miniflare({
    compatibilityDate:'2026-05-15',compatibilityFlags:['nodejs_compat'],
    r2Buckets:['BUCKET'],
    modules:[
      {type:'ESModule',path:'worker-test.js',contents:entry},
      {type:'ESModule',path:'docs/lib/masters.js'},
      {type:'ESModule',path:'docs/lib/try-on.js'}
    ],
    outboundService:async req=>{
      const url=new URL(req.url)
      urls.push(url.pathname)
      try {
        if (url.hostname==='cdn.example') {
          assert.equal(req.headers.has('Authorization'),false)
          return new Response(png, {headers:{'Content-Type':'image/png'}})
        }
        assert.equal(req.headers.get('Authorization'),'Bearer local-test-key')
        if (url.hostname==='kieai.redpandaai.co') {
          if (redirect) return Response.redirect('https://other.example/do-not-follow',307)
          const form=await req.formData()
          assert.equal(form.get('file').size,readFileSync('docs/assets/studio/hand.webp').length)
          return Response.json({code:200,data:{downloadUrl:'https://cdn.example/ref.jpg'}})
        }
        assert.equal(url.hostname,'api.kie.ai')
        if (url.pathname.endsWith('/createTask')) {
          const job=await req.json()
          assert.equal(job.model,'nano-banana-3-upscale')
          assert.equal(job.input.resolution,'4K')
          return Response.json({code:200,data:{taskId:'worker-test-id'}})
        }
        assert.equal(url.searchParams.get('taskId'),'worker-test-id')
        return Response.json({code:200,data:{state:'success',resultJson:JSON.stringify({resultUrls:['https://cdn.example/image.png']})}})
      }catch(e){errors.push(e.message);return new Response('mock error',{status:500})}
    }
  })
  t.after(()=>mf.dispose())
  async function send(op,name='hand') {
    const body=new FormData()
    body.set('key','local-test-key')
    body.set('op',op)
    body.set('name',name)
    if(op==='start')body.set('source',new Blob([readFileSync('docs/assets/studio/'+(name==='hand'?'hand.webp':'stack-3104.jpg'))]),name+'.jpg')
    const req=new Request(endpoint,{method:'POST',headers:{Origin:origin,'X-Hamido':'4k'},body})
    const response=await mf.dispatchFetch(endpoint,{method:'POST',headers:Object.fromEntries(req.headers),body:new Uint8Array(await req.arrayBuffer())})
    const data=await response.json()
    assert.deepEqual(errors,[])
    return {status:response.status,...data}
  }
  assert.deepEqual(await send('start'),{status:200,state:'pending'})
  assert.deepEqual(await send('poll'),{status:200,state:'ready',width:4096,height:1765})
  const image=await mf.dispatchFetch(endpoint+'?image=hand')
  assert.equal(image.status,200)
  assert.equal((await image.arrayBuffer()).byteLength,png.length)
  redirect=true
  const denied=await send('start','stack')
  assert.equal(denied.status,502)
  assert.deepEqual(urls,['/api/file-stream-upload','/api/v1/jobs/createTask','/api/v1/jobs/recordInfo','/image.png','/api/file-stream-upload'])
})

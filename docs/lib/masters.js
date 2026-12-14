import {provider, upload, Problem, URL_CREATE, URL_QUERY, secureURI, reply} from './try-on.js'

const model = 'nano-banana-3-upscale'
const originals = {
  hand: 'c3db7c67580c1aa0243e7568e057dcac678a3c1708091a549875ede8b63406f6',
  stack: '36e77e9fb3e2ae7d35bdc6876d3fbe703012ec9170744735852772b0e495c35d'
}
async function sha(bytes) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  return Array.from(digest, x => x.toString(16).padStart(2,'0')).join('')
}

function publicState(job) {
  const {state, width, height} = job
  if (state === 'starting' && Date.now() - job.since > 125000) return {state:'uncertain'}
  return {state, width, height}
}
async function getJob(bucket, path) {
  const existing = await bucket.get(path)
  return {job: existing ? await existing.json() : {state:'idle'}, etag:existing?.etag}
}
async function replace(bucket, path, job, etag) {
  const result = await bucket.put(path, JSON.stringify(job), {
    onlyIf:etag ? {etagMatches:etag} : {etagDoesNotMatch:'*'}
  })
  if (!result) throw new Problem('任务状态已更新，请刷新查看进度。',409)
  return result.etag
}
const maxSize = 35*1024*1024
async function fetchImage(request,url,allowJpeg=false) {
  if (!secureURI(url)) throw new Problem('未收到图片地址，请继续查询。',502)
  const result = await request(url,{redirect:'manual',signal:AbortSignal.timeout(55000)})
  if (!result.ok || !result.body || Number(result.headers.get('content-length')) > maxSize)
    throw new Problem('原图下载失败或过大，请继续查询。',502)
  const reader = result.body.getReader()
  const parts = []
  let size = 0
  while (true) {
    const {value,done} = await reader.read()
    if (done) break
    size += value.length
    if (size > maxSize) {
      await reader.cancel()
      throw new Problem('原图超过 35 MB，暂时无法载入。',422)
    }
    parts.push(value)
  }
  const png = new Blob(parts,{type:'image/png'})
  if (allowJpeg && png.size>1024) {
    const view=new DataView(await png.slice(0,262144).arrayBuffer())
    if (view.getUint16(0)===0xffd8) {
      for (let p=2;p+9<view.byteLength && view.getUint8(p)===255;) {
        const marker=view.getUint8(p+1)
        if (marker===255) { p++; continue }
        if ([192,193,194].includes(marker)) return {
          png:png.slice(0,png.size,'image/jpeg'),width:view.getUint16(p+7),height:view.getUint16(p+5)
        }
        const size=view.getUint16(p+2)
        if (size<2 || marker===218) break
        p+=2+size
      }
    }
  }
  const data = new DataView(await png.slice(0,24).arrayBuffer())
  const end = new DataView(await png.slice(-12).arrayBuffer())
  if (png.size<1024 || data.getUint32(0)!==0x89504e47 || data.getUint32(4)!==0x0d0a1a0a ||
      data.getUint32(12)!==0x49484452 || end.getUint32(4)!==0x49454e44)
    throw new Problem('未收到完整 PNG 原图，请继续查询。',502)
  return {png,width:data.getUint32(16),height:data.getUint32(20)}
}

export async function handleMasters(req,{user,bucket,request=fetch}) {
  if (!user) return reply({error:'请先登录站点。'},401)
  if (!bucket) return reply({error:'素材存储暂时不可用。'},503)
  const url = new URL(req.url)
  const root = 'studio/4k/v1/'+await sha(new TextEncoder().encode(user))+'/'
  let stage='读取任务记录'
  try {
    if (req.method==='GET') {
      const asset = url.searchParams.get('image')
      if (asset===null) {
        const entries = await Promise.all(Object.keys(originals).map(async name => {
          const {job} = await getJob(bucket, root+name+'.json')
          return [name,publicState(job)]
        }))
        return reply(Object.fromEntries(entries))
      }
      if (!Object.hasOwn(originals,asset)) return reply({error:'图片不存在。'},404)
      const {job} = await getJob(bucket,root+asset+'.json')
      if (job.state!=='ready') return reply({error:'图片尚未就绪。'},404)
      const obj = await bucket.get(root+asset+'.png')
      if (!obj) return reply({error:'图片尚未就绪。'},404)
      return new Response(obj.body,{headers:{
        'Content-Type':'image/png','Content-Length':String(obj.size),
        'Cache-Control':'private, max-age=3600','X-Content-Type-Options':'nosniff',
        'Content-Disposition':'inline; filename="DAIJIAN-'+asset+'-4K.png"'
      }})
    }
    if (req.method!=='POST' || req.headers.get('x-hamido')!=='4k' || req.headers.get('origin')!==url.origin)
      return reply({error:'请在站内生成。'},403)
    if (Number(req.headers.get('content-length')||0)>560000) return reply({error:'参考图过大。'},413)
    stage='读取提交内容'
    const form = await req.formData()
    const name = String(form.get('name')), op = form.get('op')
    if (!Object.hasOwn(originals,name) || !['start','poll','recover'].includes(op))
      return reply({error:'无效的素材请求。'},400)
    const key = String(form.get('key')||'').trim()
    if (!/^[!-~]{8,300}$/.test(key)) return reply({error:'请填写有效的 Kie API Key。'},400)
    const path = root+name+'.json'
    stage='读取任务记录'
    const {job,etag} = await getJob(bucket,path)
    if (job.state==='ready') return reply(publicState(job))
    if (op==='start' && ['idle','failed','uncertain'].includes(publicState(job).state)) {
      if (publicState(job).state==='uncertain' && form.get('retry')!=='checked')
        return reply(publicState(job))
      const file = form.get('source')
      if (!(file instanceof Blob) || file.size>500000 || await sha(await file.arrayBuffer())!==originals[name])
        return reply({error:'参考图不匹配，请刷新后重试。'},400)
      stage='上传参考图'
      const image_url = await upload(request,key,new Blob([file],{type:name==='hand'?'image/webp':'image/jpeg'}))
      // A conditional write wins the right to submit a paid job, even across tabs.
      stage='登记提交状态'
      const lock = await replace(bucket,path,{state:'starting',since:Date.now()},etag)
      stage='提交生成任务'
      let task
      try {
        const input = {image_url,resolution:'4K',output_format:'png'}
        task = (await provider(request,key,URL_CREATE,{model,input})).taskId
        if (!/^[\w-]{1,150}$/.test(task||'')) throw new Problem('请到 Kie 确认本次任务是否已提交。',502)
      } catch (error) {
        const rejected = error instanceof Problem && [401,402,429].includes(error.status)
        await replace(bucket,path,{state:rejected?'failed':'uncertain'},lock)
        throw error
      }
      stage='保存任务编号'
      await replace(bucket,path,{state:'pending',task},lock)
      return reply({state:'pending'})
    }
    if (op==='recover' && publicState(job).state==='uncertain') {
      const task = String(form.get('task')||'').trim()
      if (!/^[\w-]{1,150}$/.test(task)) return reply({error:'请输入对应的 Kie 任务编号。'},400)
      const info = await provider(request,key,URL_QUERY+encodeURIComponent(task))
      if (info.model!==model) return reply({error:'任务模型不匹配。'},400)
      await replace(bucket,path,{state:'pending',task},etag)
      return reply({state:'pending'})
    }
    if (job.state!=='pending' || op!=='poll') return reply(publicState(job))
    const info = await provider(request,key,URL_QUERY+encodeURIComponent(job.task))
    if (info.model && info.model!==model) throw new Problem('返回的任务与预期模型不符。',422)
    if (info.state==='fail') {
      await replace(bucket,path,{state:'failed'},etag)
      return reply({state:'failed'})
    }
    if (info.state!=='success') return reply({state:info.state==='generating'?'generating':'pending'})
    stage='解析生成结果'
    const decoded = typeof info.resultJson==='string'?JSON.parse(info.resultJson):info.resultJson
    stage='下载 4K 原图'
    const {png,width,height} = await fetchImage(request,decoded?.resultUrls?.[0])
    if (width<3840 || width>7680 || !height || Math.abs(width/height/(3104/1337)-1)>.018) {
      const state = {state:'invalid',width,height}
      await replace(bucket,path,state,etag)
      return reply(state)
    }
    stage='保存 4K 原图'
    await bucket.put(root+name+'.png',png,{httpMetadata:{contentType:'image/png'}})
    const ready = {state:'ready',width,height}
    await replace(bucket,path,ready,etag)
    return reply(ready)
  } catch (error) {
    if (error instanceof Problem) return reply({error:error.message},error.status)
    return reply({error:stage+'失败。请刷新查看进度，已提交的任务可继续查询。'},502)
  }
}

export {sha, originals, getJob, publicState, replace, fetchImage}

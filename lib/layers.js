import {provider, upload, Problem, URL_CREATE, URL_QUERY, reply} from './try-on.js'
import {sha, originals, getJob, publicState, replace, fetchImage} from './masters.js'
import {model, plan} from './layer-plan.js'

const names=Object.keys(plan)
const status=job=>({
  state:publicState(job).state, saved:job.saved||0, revision:job.revision||'',
  reason:job.reason, width:job.width, height:job.height
})
const validTask=id=>typeof id==='string' && /^[\w-]{1,150}$/.test(id)
const version=jobs=>names.map(n=>jobs[n].revision).join('.')
const ready=jobs=>names.every(n=>jobs[n].state==='ready')
async function readAll(bucket,root) {
  const entries=await Promise.all(names.map(async n=>[n,status((await getJob(bucket,root+n+'.json')).job)]))
  return Object.fromEntries(entries)
}

export async function handleLayers(req,{user,bucket,request=fetch}) {
  if (!user) return reply({error:'请先用 ChatGPT 账号登录本站。'},401)
  if (!bucket) return reply({error:'图层存储暂不可用。'},503)
  const url=new URL(req.url)
  const root='studio/layers/v1/'+await sha(new TextEncoder().encode(user))+'/'
  let stage='读取图层记录'
  try {
    if (req.method==='GET') {
      const key=url.searchParams.get('image')
      if (key===null) {
        const [groups,{job}]=await Promise.all([readAll(bucket,root),getJob(bucket,root+'active.json')])
        return reply({groups,active:ready(groups)&&job.version===version(groups)})
      }
      const group=names.find(n=>plan[n].keys.includes(key))
      if (!group) return reply({error:'未知图层。'},404)
      const {job}=await getJob(bucket,root+group+'.json')
      if (job.state!=='ready'||job.revision!==url.searchParams.get('v')) return reply({error:'该组尚未就绪或已更新。'},409)
      const obj=await bucket.get(root+job.revision+'/'+key)
      if (!obj) return reply({error:'未找到图层。'},404)
      return new Response(obj.body,{headers:{
        'Content-Type':obj.httpMetadata?.contentType||'image/png','Content-Length':String(obj.size),
        'Cache-Control':'private, max-age=86400, immutable','X-Content-Type-Options':'nosniff'
      }})
    }
    if (req.method!=='POST'||req.headers.get('x-hamido')!=='layers'||req.headers.get('origin')!==url.origin)
      return reply({error:'请在站内操作。'},403)
    if (Number(req.headers.get('content-length'))>550000) return reply({error:'文件过大。'},413)
    stage='解析请求'
    const form=await req.formData()
    const op=form.get('op')
    if (op==='activate'||op==='local') {
      const groups=await readAll(bucket,root)
      if (op==='activate' && (!ready(groups)||version(groups)!==form.get('version')))
        return reply({error:'图层尚未就绪或版本已变，请重新预览。'},409)
      await bucket.put(root+'active.json',JSON.stringify({version:op==='activate'?version(groups):''}))
      return reply({active:op==='activate'})
    }
    const name=String(form.get('name'))
    if (!Object.hasOwn(plan,name)||!['start','recover','poll'].includes(op)) return reply({error:'无效的图层请求。'},400)
    const key=String(form.get('key')||'').trim()
    if (!/^[!-~]{8,300}$/.test(key)) return reply({error:'请填写有效的 Kie API Key。'},400)
    const path=root+name+'.json'
    const {job,etag}=await getJob(bucket,path)
    const group=plan[name], state=publicState(job).state
    const save=async patch=>{
      const next={...job,...patch}
      await replace(bucket,path,next,etag)
      return reply(status(next))
    }
    if (op==='recover' && state==='uncertain') {
      const task=String(form.get('task')||'').trim()
      if (!validTask(task)) return reply({error:'请输入正确的 Kie 任务编号。'},400)
      const info=await provider(request,key,URL_QUERY+encodeURIComponent(task))
      if (info.model!==model) return reply({error:'该任务并非 Nano Banana 3 拆层任务。'},400)
      return save({state:'pending',task})
    }
    if (op==='start') {
      if (!['idle','failed','uncertain','invalid','ready'].includes(state)) return reply(status(job))
      // Never bill a stale tab for a second generation. A replacement needs
      // the exact old revision and a separate explicit choice in the UI.
      if (state!=='idle' && (form.get('retry')!==job.revision||!job.revision)) return reply(status(job))
      if (state==='ready' && (await getJob(bucket,root+'active.json')).job.version?.split('.').includes(job.revision))
        return reply({error:'请先切换到本地预览再替换已启用的图层。'},409)
      const source=form.get('source')
      if (!(source instanceof Blob)||source.size>500000||await sha(await source.arrayBuffer())!==originals[group.source])
        return reply({error:'参考图不符，请刷新重试。'},400)
      stage='上传参考图至 Kie'
      const image_url=await upload(request,key,new Blob([source],{type:group.source==='hand'?'image/webp':'image/jpeg'}))
      stage='登记提交状态'
      const fresh={revision:crypto.randomUUID(),since:Date.now(),saved:0}
      const lock=await replace(bucket,path,{...fresh,state:'starting'},etag)
      stage='提交拆层任务'
      let task
      try {
        const input={image_url,resolution:'4K',layer_prompts:group.prompts}
        task=(await provider(request,key,URL_CREATE,{model,input})).taskId
        if (!validTask(task)) throw new Problem('未返回任务编号，请到 Kie 核对本次提交。',502)
      } catch(error) {
        const rejected=error instanceof Problem&&[401,402,429].includes(error.status)
        // A rejected regeneration must not destroy a usable preview.
        await replace(bucket,path,rejected&&state==='ready'?job:{...fresh,state:rejected?'failed':'uncertain'},lock)
        throw error
      }
      stage='保存任务编号'
      const next={...fresh,state:'pending',task}
      await replace(bucket,path,next,lock)
      return reply(status(next))
    }
    if (op!=='poll'||!['pending','saving'].includes(state)) return reply(status(job))
    stage='查询拆层进度'
    const data=await provider(request,key,URL_QUERY+encodeURIComponent(job.task))
    if (data.model && data.model!==model) throw new Problem('模型不符，已停止。',422)
    if (data.state==='fail') return save({state:'failed'})
    if (data.state!=='success') return reply(status(job))
    stage='解析 Kie 结果'
    const result=typeof data.resultJson==='string'?JSON.parse(data.resultJson):data.resultJson
    const urls=result?.resultUrls
    const invalid=reason=>save({state:'invalid',reason})
    if (!Array.isArray(urls)||urls.length!==group.keys.length) return invalid('Kie 返回的层数不符')
    // Stream one result at a time, skipping the unused backgrounds. A refresh
    // resumes from the last saved layer, without resubmitting the generation.
    const keys=group.keys.filter(Boolean), layer=keys[job.saved]
    stage='下载第 '+(job.saved+1)+' 层'
    const {png,width,height}=await fetchImage(request,urls[group.keys.indexOf(layer)],layer==='background')
    if (width<3840||width>7680||height<1||Math.abs(width/height/(3104/1337)-1)>.03 ||
        (job.width&&(job.width!==width||job.height!==height))) return invalid('画幅异常或组内尺寸不同')
    if (layer!=='background') {
      const color=new Uint8Array(await png.slice(25,26).arrayBuffer())[0]
      if (![3,4,6].includes(color)) return invalid('元素图层缺少透明通道')
    }
    stage='保存第 '+(job.saved+1)+' 层'
    await bucket.put(root+job.revision+'/'+layer,png,{httpMetadata:{contentType:png.type}})
    const saved=job.saved+1
    return save({saved,width,height,state:saved===keys.length?'ready':'saving'})
  } catch(error) {
    if (error instanceof Problem) return reply({error:error.message},error.status)
    return reply({error:stage+'失败，请刷新查看进度。已有任务可继续查询。'},502)
  }
}

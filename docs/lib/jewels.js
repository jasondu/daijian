import {provider,upload,Problem,URL_CREATE,URL_QUERY,secureURI,reply,fileOK} from './try-on.js'
import {sha,originals,replace,getJob,fetchImage,publicState} from './masters.js'
import {recognize,spots,models,wearInput,splitInput} from './jewel-models.js'

const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(v)
const validTask=v=>typeof v==='string'&&/^[\w-]{1,150}$/.test(v)
const check=(test,msg,status=400)=>{if(!test)throw new Problem(msg,status)}
const expose=j=>j.state==='idle'?null:{id:j.id,phase:j.phase,state:publicState(j).state,slot:j.slot,name:j.name,saved:j.saved||0}
const image=async(bucket,path)=>{
  const item=await bucket.get(path)
  check(item,'图片不存在，请重新打开试戴页。',404)
  return new Response(item.body,{headers:{'Content-Type':'image/png','Content-Length':String(item.size),
    'X-Content-Type-Options':'nosniff','Cache-Control':'private, no-store'}})
}
const title=(v,slot)=>String(v||'').replace(/[\x00-\x1f\x7f]/g,'').trim().slice(0,8)||(slot<4?'我的腕饰':'我的戒指')
async function pngBytes(file){
  check(await fileOK(file,true),'请选择完整的 PNG 图层。')
  const bytes=await file.arrayBuffer()
  const view=new DataView(bytes)
  check(view.getUint32(4)===0x0d0a1a0a&&view.getUint32(12)===0x49484452&&[3,4,6].includes(view.getUint8(25)),'PNG 需要透明通道。')
  const w=view.getUint32(16),h=view.getUint32(20)
  check(w>=2&&h>=2&&w<=3072&&h<=3072&&w*h<=4800000,'图层大小超出范围。')
  check(view.getUint32(bytes.byteLength-8)===0x49454e44,'PNG 数据不完整，请再次点保存。')
  return bytes
}

// A pointer in the per-user catalog is the commit point. Until it is durable,
// the previous version and the paid draft remain intact. No File objects or
// encoded item JSON have to pass through the storage metadata interface.
const catalogKey=root=>root+'catalog-v2.json'
const tileKey=(root,id,revision)=>root+'tiles/'+id+'/'+revision+'.png'
const oldKey=(root,id)=>root+'items/'+id+'.png'
const report=(stage,e)=>console.warn('closet-save',stage,
  e instanceof TypeError?'type':e instanceof RangeError?'range':e instanceof Problem?'conditional':'storage')
async function catalog(bucket,root){
 const {job,etag}=await getJob(bucket,catalogKey(root))
 return {entries:job.entries||{},etag}
}
async function commit(bucket,root,id,entry){
 for(let attempt=0;attempt<3;attempt++){
  const {entries,etag}=await catalog(bucket,root)
  const previous=entries[id]
  if(entry)entries[id]=entry
  else if(previous)delete entries[id]
  else return
  try{
   await replace(bucket,catalogKey(root),{entries},etag)
   return previous
  }catch(e){
   // The write may have succeeded even if its acknowledgement was lost.
   const persisted=(await catalog(bucket,root)).entries[id]
   if(entry?persisted?.revision===entry.revision&&persisted.item.created===entry.item.created:!persisted)return previous
   if(!(e instanceof Problem&&e.status===409)||attempt===2)throw e
  }
 }
}
async function bestEffort(stage,fn){
 try{await fn()}catch(e){report(stage,e)}
}
async function clearDraft(bucket,root,job,etag){
 await replace(bucket,root+'task.json',{state:'idle'},etag)
 for(const name of ['shadow','metal']){
  await bestEffort('remove-'+name,()=>bucket.delete(root+'draft/'+job.id+'/'+name))
 }
}
async function library(bucket,root,entries){
 const items=Object.values(entries).map(r=>r.item)
 let cursor
 do{
  const page=await bucket.list({prefix:root+'items/',include:['customMetadata'],cursor})
  for(const o of page.objects){
   const id=o.key.slice((root+'items/').length,-4)
   if(!uuid(id)||entries[id])continue
   const raw=o.customMetadata?.detail??(await bucket.head(o.key))?.customMetadata?.detail
   if(!raw)continue
   try{
    const item=JSON.parse(decodeURIComponent(raw))
    if(item.id===id)items.push(item)
   }catch(e){report('legacy-record',e)}
  }
  cursor=page.truncated?page.cursor:undefined
 }while(cursor)
 return items.sort((a,b)=>b.created-a.created)
}

export async function handleJewels(req,{user,bucket,secret='',request=fetch}){
 if(!user)return reply({error:'请先登录以保存你的手饰。'},401)
 if(!bucket)return reply({error:'手饰存储暂时不可用。'},503)
 const url=new URL(req.url)
 const root='studio/closet/v1/'+await sha(new TextEncoder().encode(user))+'/'
 const path=root+'task.json'
 let step='读取饰品'
 try{
  if(req.method==='GET'){
   const id=url.searchParams.get('image')
   if(id!==null){
    check(uuid(id),'无效的图片编号。')
    const layer=url.searchParams.get('layer')
    if(!layer){
      const entry=(await catalog(bucket,root)).entries[id]
      return await image(bucket,entry?tileKey(root,id,entry.revision):oldKey(root,id))
    }
    const {job}=await getJob(bucket,path)
    check(job.id===id&&job.state==='ready'&&['shadow','metal'].includes(layer),'图层未就绪。',404)
    return await image(bucket,root+'draft/'+id+'/'+layer)
   }
   const [{job},{entries}]=await Promise.all([getJob(bucket,path),catalog(bucket,root)])
   const items=await library(bucket,root,entries)
   // A legacy save could leave a ready job behind after writing the PNG.
   const saved=job.state==='ready'&&items.some(i=>i.fit&&i.id===job.id)
   return reply({items,job:saved?null:expose(job),recovered:saved?job.id:null,configured:!!secret})
  }
  check(req.method==='POST'&&req.headers.get('origin')===url.origin&&req.headers.get('x-hamido')==='jewels','请从本站操作。',403)
  check(Number(req.headers.get('content-length')||0)<8500000,'照片过大。',413)
  const form=await req.formData(),op=form.get('op'),id=form.get('id')
  const slot=Number(form.get('slot')),name=title(form.get('name'),slot)
  if(op!=='scan')check(uuid(id),'无效的饰品编号。')
  if(['save','start'].includes(op))check(form.has('slot')&&Object.hasOwn(spots,slot),'请选择佩戴位置。')
  let {job,etag}=await getJob(bucket,path)
  if(op==='delete'){
   if(job.state==='ready'&&job.id===id)await clearDraft(bucket,root,job,etag)
   await bucket.delete(oldKey(root,id))
   const previous=await commit(bucket,root,id,null)
   if(previous)await bestEffort('delete-tile',()=>bucket.delete(tileKey(root,id,previous.revision)))
   return reply({ok:true})
  }
  if(op==='discard'){
   if(job.id===id)await clearDraft(bucket,root,job,etag)
   return reply({ok:true})
  }
  if(op==='save'){
   step='读取手饰图层'
   const bytes=await pngBytes(form.get('cut')),fit=form.get('fit')==='ai'
   const [x,y,w,h,angle]=['x','y','w','h','angle'].map(k=>form.has(k)?Number(form.get(k)):NaN)
   check(x>=0&&x<=3104&&y>=0&&y<=1337&&w>=2&&h>=2&&w<=1650&&h<=1650&&Math.abs(angle)<=360,'请调整佩戴位置和大小。')
   const requested=form.get('saveId')
   const saveId=uuid(requested)?requested:crypto.randomUUID()
   const existing=(await catalog(bucket,root)).entries[id]
   if(existing?.saveId===saveId)return reply({item:existing.item})
   const item={id,name,slot,x,y,w,h,angle,fit,created:Date.now()}
   const revision=crypto.randomUUID(),key=tileKey(root,id,revision)
   let previous
   try{
    step='写入手饰图层'
    try{
     await bucket.put(key,bytes,{httpMetadata:{contentType:'image/png'}})
    }catch(e){
     if((await bucket.head(key))?.size!==bytes.byteLength)throw e
    }
    step='核对手饰图层'
    const checkFile=await bucket.get(key)
    if(!checkFile||checkFile.size!==bytes.byteLength||await sha(await checkFile.arrayBuffer())!==await sha(bytes))
      throw new Error('write check failed')
    step='写入手饰列表'
    previous=await commit(bucket,root,id,{item,revision,saveId})
   }catch(e){
    // Never remove a possibly committed object while the catalog is offline.
    await bestEffort('uncommitted-tile',async()=>{
     if((await catalog(bucket,root)).entries[id]?.revision!==revision)await bucket.delete(key)
    })
    throw e
   }
   // A cleanup error can no longer turn a committed save into a failure.
   if(job.state==='ready'&&job.id===id)await bestEffort('finish-job',()=>clearDraft(bucket,root,job,etag))
   if(previous)await bestEffort('old-tile',()=>bucket.delete(tileKey(root,id,previous.revision)))
   else await bestEffort('old-record',()=>bucket.delete(oldKey(root,id)))
   return reply({item})
  }
  const key=secret||String(form.get('key')||'').trim()
  check(/^[!-~]{8,300}$/.test(key),'请先填写有效的 Kie API Key。')
  const ref=form.get('reference')
  if(op==='scan'){
   step='识别饰品'
   check(await fileOK(ref,false),'请选择有效照片。')
   return reply({objects:await recognize(request,key,ref)})
  }
  const put=async next=>{await replace(bucket,path,next,etag);return reply({job:expose(next)})}
  const submit=async(phase,input,previous)=>{
   const next={...previous,phase,state:'starting',since:Date.now(),saved:0}
   const lock=await replace(bucket,path,next,etag)
   try{
    step='提交'+(phase==='fit'?'佩戴':'拆层')+'任务'
    const {taskId}=await provider(request,key,URL_CREATE,{model:models[phase],input})
    check(validTask(taskId),'没有收到任务号，请核对 Kie 记录。',502)
    const started={...next,state:'pending',task:taskId}
    await replace(bucket,path,started,lock)
    return reply({job:expose(started)})
   }catch(e){
    const rejected=e instanceof Problem&&[401,402,429].includes(e.status)
    await replace(bucket,path,rejected?(phase==='fit'?{state:'idle'}:job):{...next,state:'uncertain'},lock)
    throw e
   }
  }
  if(op==='start'){
   const {entries}=await catalog(bucket,root)
   check(!entries[id]&&!await bucket.head(oldKey(root,id)),'这件手饰已入库，请刷新查看。',409)
   if(job.state==='ready'&&(entries[job.id]?.item.fit||await bucket.head(oldKey(root,job.id)))){
    await clearDraft(bucket,root,job,etag)
    const current=await getJob(bucket,path)
    job=current.job
    etag=current.etag
   }
   if(job.state!=='idle'){
    check(job.id===id,'还有一件饰品正在处理，请先继续或移除。',409)
    return reply({job:expose(job)})
   }
   const hand=form.get('hand'),mask=form.get('mask')
   check(await fileOK(ref,false)&&hand instanceof Blob&&hand.type==='image/webp'&&hand.size<500000&&await fileOK(mask,true),'素材未准备好，请重新选择照片。')
   check(await sha(await hand.arrayBuffer())===originals.hand,'手模已更新，请重新加载。')
   const size=new DataView(await mask.slice(0,24).arrayBuffer())
   check(size.getUint32(16)===3104&&size.getUint32(20)===1337,'蒙版尺寸异常。')
   step='上传佩戴素材'
   const uploaded=await Promise.all([hand,ref,mask].map(file=>upload(request,key,file)))
   return await submit('fit',wearInput(slot,...uploaded),{id,slot,name})
  }
  check(job.id===id,'任务记录已更新，请重新打开。',409)
  if(op==='recover'&&publicState(job).state==='uncertain'){
   const task=String(form.get('task')||'').trim()
   check(validTask(task),'请填写正确的 Kie 任务号。')
   const info=await provider(request,key,URL_QUERY+encodeURIComponent(task))
   check(info.model===models[job.phase],'请检查任务类型。')
   return await put({...job,state:'pending',task})
  }
  check(op==='poll','操作无效。')
  if(!['pending','saving'].includes(job.state))return reply({job:expose(job)})
  step='查询任务'
  const info=await provider(request,key,URL_QUERY+encodeURIComponent(job.task))
  check(!info.model||info.model===models[job.phase],'模型不匹配。',422)
  if(info.state==='fail')return await put({...job,state:'failed'})
  if(info.state!=='success')return reply({job:expose(job)})
  const urls=(typeof info.resultJson==='string'?JSON.parse(info.resultJson):info.resultJson)?.resultUrls
  check(Array.isArray(urls)&&secureURI(urls[0]),'还没有收到完整结果，请继续查询。',502)
  if(job.phase==='fit')return await submit('split',splitInput(job.slot,urls[0]),{id,slot:job.slot,name:job.name})
  if(urls.length!==3)return await put({...job,state:'invalid'})
  const layer=job.saved?'metal':'shadow'
  step='保存透明图层'
  const {png,width,height}=await fetchImage(request,urls[job.saved+1])
  const color=new Uint8Array(await png.slice(25,26).arrayBuffer())[0]
  if(width<3840||width>7680||Math.abs(width/height/(3104/1337)-1)>.032||
     ![3,4,6].includes(color)||(job.width&&(width!==job.width||height!==job.height)))return await put({...job,state:'invalid'})
  await bucket.put(root+'draft/'+id+'/'+layer,png,{httpMetadata:{contentType:'image/png'}})
  return await put({...job,state:job.saved?'ready':'saving',saved:job.saved+1,width,height})
 }catch(error){
  if(error instanceof Problem)return reply({error:error.message},error.status)
  if(['读取手饰图层','写入手饰图层','核对手饰图层','写入手饰列表'].includes(step)){
   report(step,error)
   return reply({error:step+'暂未完成。请直接重试保存，无需重新生成。',retrySave:true},503)
  }
  return reply({error:step+'失败。请检查连接后继续，已提交的任务可恢复。'},502)
 }
}

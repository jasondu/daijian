import {provider,upload,URL_CREATE,URL_QUERY,Problem,secureURI} from '../lib/try-on.js'
import {models} from '../lib/jewel-models.js'
import {getJob,replace,fetchImage,publicState} from '../lib/masters.js'

import {validArea} from './placement.js'

export const path='neck-layer/current'
export const root='neck-layer/items/'
const valid=id=>typeof id==='string'&&/^[\w-]{1,150}$/.test(id)
export function fitInput(target,ref,description,mask){
 return {image_input:[target,ref],mask_url:mask,aspect_ratio:'auto',resolution:'4K',output_format:'png',
 prompt:'Edit only within the WHITE mask area of the FIRST square portrait. Keep all unmasked pixels unchanged. Fit exactly ONE '+description+' on the neck. Use image 2 only as a design and placement reference. Match the visible necklace including exact metal, clasp visibility, stones, links, pendant, drop length and proportions. Drape around the sides of the neck behind hair and over collarbones, with realistic soft contact shadows. Keep the portrait, skin texture, lighting, identity, background and framing unchanged. Do not copy the reference background, lettering or other jewelry.'}
}
export function splitInput(image_url){
 return {image_url,resolution:'4K',layer_prompts:[
 'Full original square portrait without the necklace or its cast shadow. Reconstruct only the covered skin or clothes. Keep every other pixel, pose, hair, neckline, light and framing fixed.',
 'Only the soft contact and cast shadow from the necklace and pendant, translucent dark pixels in exact original position on a full-frame transparent canvas. No skin, hair, clothing, scene shadows or jewelry.',
 'Only the visible necklace, chain, stones and pendant with all reflections. Precise original location and scale on a full-frame transparent canvas. Leave gaps in links, negative space, and areas hidden by neck or hair transparent. No shadow, skin, hair, face, clothing or background. Do not recenter or redraw.'
 ]}
}
export async function progress(store){
 const {job}=await getJob(store,path)
 return {...job,state:publicState(job).state}
}
export async function advance(store,remote,key,{start,recover,discard,checkLayer}={}){
 const {job,etag}=await getJob(store,path)
 const state=publicState(job).state
 async function write(next,tag=etag){await replace(store,path,next,tag);return next}
 if(discard){
  if(state==='starting')throw Error('正在提交，请稍后再试。')
  await write({state:'idle'})
  if(job.id&&!await store.head(root+job.id+'/meta'))await removeLayers(store,job.id)
  return {state:'idle'}
 }
 if(!/^[!-~]{8,300}$/.test(key))throw Error('请输入有效的 Kie API Key。')
 const query=id=>provider(remote,key,URL_QUERY+encodeURIComponent(id))
 async function submit(phase,input,info){
  const lock={...info,phase,state:'starting',since:Date.now()}
  const tag=await replace(store,path,lock,etag)
  try{
   const {taskId}=await provider(remote,key,URL_CREATE,{model:models[phase],input})
   if(!valid(taskId))throw Error('未收到任务编号，请核对 Kie 记录。')
   return await write({...lock,task:taskId,state:'pending'},tag)
  }catch(e){
   const rejected=e instanceof Problem&&[401,402,429].includes(e.status)
   await write(rejected?job:{...lock,state:'uncertain'},tag)
   throw e
  }
 }
 if(state==='idle'){
  if(!start)throw Error('请重新选择项链。')
  if(!validArea(start.area)||!(start.mask instanceof Blob)||start.mask.type!=='image/png')throw Error('请重新确认项链佩戴区域。')
  const [target,ref,mask]=await Promise.all([start.target,start.reference,start.mask].map(f=>upload(remote,key,f)))
  return submit('fit',fitInput(target,ref,start.description,mask),{area:start.area,id:crypto.randomUUID(),name:start.name,personal:start.personal})
 }
 if(state==='starting')throw Error('任务已在提交，请稍后继续查询。')
 if(state==='uncertain'){
  if(!valid(recover))throw Error('请核对 Kie 记录，填写已提交的任务号。')
  if((await query(recover)).model!==models[job.phase])throw Error('任务类型不匹配。')
  return write({...job,state:'pending',task:recover})
 }
 if(state==='failed')throw Error('任务生成失败。请先清除失败记录。')
 const info=await query(job.task)
 if(info.model&&info.model!==models[job.phase])throw Error('模型不匹配。')
 if(info.state==='fail')return write({...job,state:'failed'})
 if(info.state!=='success')return job
 const urls=(typeof info.resultJson==='string'?JSON.parse(info.resultJson):info.resultJson)?.resultUrls
 if(!Array.isArray(urls)||!secureURI(urls[0]))throw Error('未收到完整结果，请继续查询。')
 if(job.phase==='fit')return submit('split',splitInput(urls[0]),{id:job.id,area:job.area,name:job.name,personal:job.personal,fit:job.task})
 if(urls.length!==3||!urls.every(secureURI))throw Error('拆层结果不完整，需底图、阴影和项链三张图。')
 const prefix=root+job.id+'/'
 const keys=['base','shadow','metal']
 const n=job.saved||0
 const {png,width,height}=await fetchImage(remote,urls[n],n===0)
 if(width<3840||width>4608||width!==height||(job.width&&job.width!==width))throw Error('图层尺寸不匹配，请核对 4K 结果。')
 if(n&&![3,4,6].includes(new Uint8Array(await png.slice(25,26).arrayBuffer())[0]))throw Error('项链或阴影缺少透明通道。')
 await checkLayer(png,keys[n],job.area)
 await store.put(prefix+keys[n],png)
 if(n<2)return write({...job,state:'saving',width,saved:n+1})
 await store.put(prefix+'meta',JSON.stringify({name:job.name,width,personal:job.personal}))
 await write({state:'idle'})
 return {...job,state:'ready'}
}
export async function removeLayers(store,id){
 for(const part of ['meta','base','metal','shadow'])await store.delete(root+id+'/'+part)
}

import {photoPicker} from '../jewel-picker.js?v=neck2'
import {recognize} from '../lib/jewel-models.js?v=neck2'
import {crop,decode,cutLocal,blob,clamp} from '../jewel-image.js'
import {stroke,bounds} from './composition.js'
import {remote} from '../services.js'
import {localStore} from '../local-store.js'

const $=id=>document.getElementById(id)
export function initUpload({tip,begin,join}){
 let cut,scanning=false,version=0
 const source=$('source'),upload=$('upload'),sheet=$('scanSheet')
 const picker=photoPicker(source,$('choices'),$('method'),r=>{
  $('name').value=r.name||''
  preview()
 },'项链')
 function preview(){
  const g=$('sample').getContext('2d');g.clearRect(0,0,600,210)
  try{
   cut=cutLocal(picker.image,picker.box,+$('cut').value)
   const s=Math.min(580/cut.width,200/cut.height)
   g.drawImage(cut,(600-cut.width*s)/2,(210-cut.height*s)/2,cut.width*s,cut.height*s)
   $('warning').textContent=''
  }catch(err){cut=null;$('warning').textContent=err.message}
  $('join').disabled=!cut
 }
 source.addEventListener('lostpointercapture',preview)
 $('resetCrop').onclick=()=>picker.reset()
 $('cut').onchange=preview
 $('add').onclick=()=>$('file').click()
 $('file').onchange=async e=>{
  const f=e.target.files[0];e.target.value=''
  if(!f)return
  try{
   const image=crop(await decode(f),undefined,2600)
   version++;$('cut').value=23
   upload.showModal();picker.load(image);upload.scrollTop=0
  }catch(err){tip(err.message)}
 }
 upload.onclose=()=>{picker.clear();cut=null;version++}
 new ResizeObserver(()=>picker.draw()).observe(source)
 $('scan').onclick=()=>{$('scanState').textContent='';sheet.showModal()}
 sheet.onclose=()=>{$('scanToken').value=''}
 $('confirmScan').onclick=async()=>{
  const key=$('scanToken').value.trim(),which=version
  if(scanning)return
  if(!/^[!-~]{8,300}$/.test(key))return $('scanState').textContent='请输入有效的 Kie API Key。'
  $('scanToken').value='';scanning=$('confirmScan').disabled=$('scan').disabled=true
  $('scanState').textContent='正在识别项链…'
  try{
   const file=await blob(crop(picker.image,undefined,1550,true),'image/jpeg')
   const list=await recognize(remote,key,file,'necklace')
   if(which!==version||!upload.open)return
   if(!list.length)throw Error('未找到项链，请手动框选。')
   picker.scan(list);if(sheet.open)sheet.close();upload.scrollTop=0
  }catch(err){
   if(which===version)$(sheet.open?'scanState':'warning').textContent=err.message
  }finally{scanning=$('confirmScan').disabled=$('scan').disabled=false}
 }
 const name=()=>$('name').value.trim()||'我的项链'
 $('aiAdd').onclick=()=>{
  const ref={image:crop(picker.image,picker.box,1900,true),name:name()}
  upload.close();begin(ref)
 }
 $('join').onclick=async()=>{
  const piece=cut,title=name(),key='necklaces/'+crypto.randomUUID()
  if(!piece)return
  $('join').disabled=true
  try{
   await localStore.put(key,await blob(piece),{customMetadata:{name:title}})
   join(title,piece,key);upload.close();tip('已保存至本机，可在调整位置中擦除杂边')
  }catch{$('warning').textContent='保存失败，请检查浏览器空间后重试。'}
  finally{$('join').disabled=false}
 }
}

// Stroke locations stay relative to the source, so the same correction works on the original 4K layer.
export function initBrush(save){
 const c=$('brush'),g=c.getContext('2d'),sheet=$('cleanSheet')
 let item,lines,active
 function redraw(){
  g.clearRect(0,0,c.width,c.height)
  g.drawImage(item.image,0,0,c.width,c.height)
  for(const line of lines)stroke(g,line)
  $('undo').disabled=!lines.length
  $('cleanState').textContent=''
 }
 function point(e){
  const r=c.getBoundingClientRect()
  return [clamp((e.clientX-r.left)/r.width),clamp((e.clientY-r.top)/r.height)]
 }
 c.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0)return
  c.setPointerCapture(e.pointerId)
  active={points:point(e),width:+$('radius').value/c.getBoundingClientRect().width}
  lines.push(active);stroke(g,active);$('undo').disabled=false
 }
 c.onpointermove=e=>{
  if(!active||!e.isPrimary||!c.hasPointerCapture(e.pointerId))return
  active.points.push(...point(e))
  stroke(g,{...active,points:active.points.slice(-4)})
 }
 c.onlostpointercapture=()=>{active=null}
 $('undo').onclick=()=>{lines.pop();redraw()}
 $('cleanReset').onclick=()=>{lines=[];redraw()}
 $('cleanSave').onclick=async()=>{
  try{
   bounds(c)
   $('cleanSave').disabled=true
   await save(item,lines);sheet.close()
  }catch(e){$('cleanState').textContent=e.message}
  finally{$('cleanSave').disabled=false}
 }
 sheet.onclose=()=>{item=active=null;lines=[];c.width=c.height=1}
 return a=>{
  item=a;lines=[...(a.lines||[])]
  c.width=a.image.width;c.height=a.image.height
  redraw();sheet.showModal()
 }
}

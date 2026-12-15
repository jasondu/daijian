import {drawChain} from './chain.js'
import {canvas,decode,crop,cutLocal,blob,clamp} from '../jewel-image.js'
import {localStore} from '../local-store.js'
import {service} from '../services.js'
const $=id=>document.getElementById(id)
const model=new Image(),photo=$('photo'),g=photo.getContext('2d')
const size=1254,layer=canvas(size,size),ctx=layer.getContext('2d')
const entries=[],worn=new Set()
let base=model,current,stack=false,zoom=false,timer
function tip(msg){
 $('tip').textContent=msg;$('tip').classList.add('on')
 clearTimeout(timer);timer=setTimeout(()=>$('tip').classList.remove('on'),2500)
}
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close())
function background(){
 const w=base.width,h=base.height,s=Math.min(w,h)
 g.fillStyle='#f4e6d3';g.fillRect(0,0,size,size)
 g.drawImage(base,(w-s)/2,(h-s)/2,s,s,0,0,size,size)
}
function render(){
 if(!base.width)return
 background()
 for(const item of worn){
  ctx.clearRect(0,0,size,size);drawChain(ctx,item)
  g.save();g.shadowColor='#3e170997';g.shadowOffsetY=6;g.shadowOffsetX=2;g.shadowBlur=6
  g.drawImage(layer,0,0);g.restore()
 }
 if(document.body.classList.contains('night')){
  g.fillStyle='#39153655';g.fillRect(0,0,size,size)
 }
}
function sync(){
 for(const a of entries)a.btn.setAttribute('aria-pressed',worn.has(a))
 $('single').setAttribute('aria-pressed',!stack);$('multi').setAttribute('aria-pressed',stack)
 $('length').value=current?.length??50
 for(const key of ['adjust','length','clear','save'])$(key).disabled=!current
 $('clear').textContent=worn.size?'全部摘下 · '+worn.size:'全部摘下'
 $('erase').hidden=!current?.key
 render()
}
function choose(item){
 if(!stack)worn.clear()
 worn.add(item);current=item;sync()
}
function drop(item){
 worn.delete(item);current=[...worn].at(-1);sync()
}
function add(name,style,length,image,key){
 const defaults={x:0,y:0,angle:0,scale:100,length}
 const btn=document.createElement('button'),item={name,style,image,key,defaults,btn,...defaults}
 entries.push(item)
 const tile=document.createElement('span');tile.className='tile'
 const thumb=canvas(620,540),c=thumb.getContext('2d')
 if(image){
  const s=Math.min(590/image.width,500/image.height)
  c.drawImage(image,(620-image.width*s)/2,(540-image.height*s)/2,image.width*s,image.height*s)
 }else{
  c.translate(-317,-435);drawChain(c,item,true)
 }
 tile.append(thumb);btn.append(tile,name)
 btn.onclick=()=>worn.has(item)?drop(item):choose(item)
 if(key)$('add').after(btn);else $('rail').append(btn)
 return item
}
$('multi').onclick=()=>{stack=true;sync()}
$('single').onclick=()=>{stack=false;current?choose(current):sync()}
$('clear').onclick=()=>{worn.clear();current=null;sync()}
$('length').oninput=e=>{current.length=+e.target.value;render()}
$('tone').onclick=()=>{document.body.classList.toggle('night');render()}
$('zoomIn').onclick=()=>{
 zoom=!zoom;photo.style.transform=zoom?'scale(1.65)':'none';photo.style.transformOrigin='50% 60%'
 $('zoomIn').ariaLabel=zoom?'缩小查看':'放大查看'
}
let start
photo.onpointerdown=e=>{
 if(!current||!e.isPrimary)return
 photo.setPointerCapture(e.pointerId)
 start={x:e.clientX,y:e.clientY,a:current.x,b:current.y}
}
photo.onpointermove=e=>{
 if(!start||!current||!photo.hasPointerCapture(e.pointerId))return
 const r=photo.getBoundingClientRect(),f=size/Math.max(r.width,r.height)
 current.x=clamp(start.a+(e.clientX-start.x)*f,-450,450)
 current.y=clamp(start.b+(e.clientY-start.y)*f,-720,600);render()
}
const knobs=['x','y','scale','angle']
function controls(){
 knobs.forEach(k=>$(k).value=current[k])
 $('chosen').value=entries.indexOf(current);sync()
}
knobs.forEach(k=>$(k).oninput=e=>{current[k]=+e.target.value;render()})
$('adjust').onclick=()=>{
 $('chosen').replaceChildren(...[...worn].map(a=>new Option(a.name,entries.indexOf(a))))
 controls();$('edit').showModal()
}
$('chosen').onchange=e=>{current=entries[e.target.value];controls()}
$('reset').onclick=()=>{Object.assign(current,current.defaults);controls()}
$('remove').onclick=()=>{$('edit').close();drop(current)}
$('erase').onclick=async()=>{
 const item=current
 if(!item.key||!confirm('从本机删除这条项链？'))return
 try{await localStore.delete(item.key)}catch{alert('本机删除失败');return}
 item.btn.remove();entries.splice(entries.indexOf(item),1);$('edit').close();drop(item)
}
$('portrait').onclick=()=>$('person').click()
$('person').onchange=async e=>{
 const f=e.target.files[0];e.target.value=''
 if(!f)return
 try{
  base=crop(await decode(f),undefined,2200,true);$('restore').hidden=false
  render();tip('拖动项链对准颈部，点调整位置微调大小')
 }catch(err){tip(err.message)}
}
$('restore').onclick=()=>{base=model;$('restore').hidden=true;render()}
let source,box,cut,anchor
const surface=$('source')
$('add').onclick=()=>$('file').click()
$('file').onchange=async e=>{
 const f=e.target.files[0];e.target.value=''
 if(!f)return
 try{
  source=crop(await decode(f),undefined,1600)
  surface.width=source.width;surface.height=source.height
  $('cut').value=28;$('resetCrop').click();$('upload').showModal()
 }catch(err){tip(err.message)}
}
function outline(){
 const c=surface.getContext('2d'),w=surface.width,h=surface.height
 c.clearRect(0,0,w,h);c.drawImage(source,0,0)
 c.fillStyle='#190f0a77';c.beginPath();c.rect(0,0,w,h);c.rect(box.x*w,box.y*h,box.w*w,box.h*h);c.fill('evenodd')
 c.strokeStyle='#fff';c.lineWidth=w/150;c.strokeRect(box.x*w,box.y*h,box.w*w,box.h*h)
}
function preview(){
 outline();const c=$('sample').getContext('2d');c.clearRect(0,0,600,210)
 try{
  cut=cutLocal(source,box,+$('cut').value)
  const s=Math.min(580/cut.width,200/cut.height)
  c.drawImage(cut,(600-cut.width*s)/2,(210-cut.height*s)/2,cut.width*s,cut.height*s)
  $('warning').textContent=''
 }catch(err){cut=null;$('warning').textContent=err.message}
 $('join').disabled=!cut
}
$('resetCrop').onclick=()=>{box={x:0,y:0,w:1,h:1};preview()}
$('cut').onchange=preview
function xy(e){const r=surface.getBoundingClientRect();return [clamp((e.clientX-r.left)/r.width),clamp((e.clientY-r.top)/r.height)]}
surface.onpointerdown=e=>{anchor=xy(e);surface.setPointerCapture(e.pointerId)}
surface.onpointermove=e=>{
 if(!surface.hasPointerCapture(e.pointerId))return
 const [x,y]=xy(e),[a,b]=anchor
 if(Math.abs(a-x)<.03||Math.abs(b-y)<.03)return
 box={x:Math.min(a,x),y:Math.min(b,y),w:Math.abs(a-x),h:Math.abs(b-y)};outline()
}
surface.onpointerup=surface.onpointercancel=preview
$('join').onclick=async()=>{
 $('join').disabled=true
 const key='necklaces/'+crypto.randomUUID(),piece=cut
 try{
  await localStore.put(key,await blob(piece))
  const item=add('我的项链',null,50,piece,key)
  choose(item);$('upload').close();$('rail').scrollLeft=0;tip('已保存至本机，可拖动调整')
 }catch{$('warning').textContent='保存失败，请检查浏览器空间后重试。'}
 finally{$('join').disabled=false}
}
function result(url){
 $('output').src=url;$('download').href=url
 $('download').textContent=url.startsWith('blob:')?'保存图片':'打开高清原图'
 if(url.startsWith('blob:'))$('download').download='daijian-necklace.png'
 else $('download').removeAttribute('download')
 $('result').showModal()
}
$('result').onclose=()=>{if($('output').src.startsWith('blob:'))URL.revokeObjectURL($('output').src)}
$('save').onclick=async()=>{try{result(URL.createObjectURL(await blob(photo)))}catch(e){tip(e.message)}}
let task='',busy=false
try{task=localStorage.getItem('daijian.neck.task')||''}catch{}
function setTask(value){
 task=value
 try{localStorage.setItem('daijian.neck.task',task)}catch{}
 updateTask()
}
function updateTask(){
 $('ai').textContent=task?'继续查询试戴图':'✧　AI 试戴 · 4K'
 $('forget').hidden=!task;$('forget').disabled=busy
 $('submit').disabled=busy
 $('submit').textContent=busy?'处理中…':task?'继续查询':'确认生成'
 $('consent').textContent=task?'输入原 Kie 密钥继续查询，不会重新提交。':'将当前颈部照片和搭配预览发送到 Kie.ai，使用 Nano Banana 3 生成 4K 试戴图，消耗账户额度。请只使用有权上传的照片。密钥仅用于本次操作。'
}
$('ai').onclick=()=>{
 if(!task&&!current)return tip('请先选择一条项链')
 if(!task&&worn.size>9)return tip('AI 单次最多支持 9 条项链')
 if(!busy)$('state').textContent=''
 updateTask();$('generate').showModal()
}
$('forget').onclick=()=>{
 if(confirm('清除本机任务编号？已提交的生成不会取消。')){setTask('');$('generate').close()}
}
async function request(data,key){
 data.set('mode','necklace');data.set('key',key)
 const response=await service('/api/try-on',{method:'POST',headers:{'x-hamido':'studio'},body:data})
 const res=await response.json()
 if(!response.ok)throw Error(res.error)
 return res
}
$('submit').onclick=async()=>{
 const key=$('token').value.trim()
 if(!key)return $('state').textContent='请输入 Kie API Key'
 if(busy)return
 $('token').value='';busy=true;updateTask()
 try{
  if(!task){
   $('state').textContent='正在准备照片…'
   const data=new FormData()
   data.set('op','create');data.set('ids',String(worn.size))
   const ref=blob(photo,'image/jpeg')
   background();const target=blob(photo,'image/jpeg');render()
   data.set('reference',await ref,'necklaces.jpg');data.set('target',await target,'portrait.jpg')
   $('state').textContent='正在上传并提交…'
   setTask((await request(data,key)).task)
  }
  for(let i=0;i<60;i++){
   $('state').textContent='生成中，可关闭后继续查询。'
   const data=new FormData();data.set('op','status');data.set('task',task)
   const res=await request(data,key)
   if(res.state==='fail'){setTask('');throw Error(res.error)}
   if(res.state==='success'){
    if(!$('generate').open)return
    setTask('');$('generate').close();result(res.url);return
   }
   await new Promise(r=>setTimeout(r,4000))
   if(!$('generate').open)return
  }
  $('state').textContent='仍在生成，请稍后继续查询。'
 }catch(err){$('state').textContent=err.message}
 finally{busy=false;updateTask()}
}
$('generate').onclose=()=>{$('token').value=''}
updateTask()
model.src='model.webp'
try{await model.decode()}catch{tip('模特图片未加载，请重试或更换照片')}
const first=add('月光珍珠','gold',58)
add('细珠颈链','pearl',9)
add('祖母绿','jade',77)
add('银色星钻','diamond',42)
choose(first)
try{
 const {objects}=await localStore.list({prefix:'necklaces/'})
 for(const {key} of objects){
  const saved=await localStore.get(key)
  if(saved)add('我的项链',null,50,await decode(new Blob([saved.body],{type:'image/png'})),key)
 }
 sync()
}catch{tip('未能读取本机项链，请检查存储权限')}

import {drawChain} from './chain.js'
import {canvas,decode,crop,cutLocal,blob,clamp} from '../jewel-image.js'
import {localStore} from '../local-store.js'
import {remote,service} from '../services.js?v=neck-layers'
import {advance,progress,root,removeLayers} from './layers.js'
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
function paint(item){
 if(item.layerId){
  g.save()
  g.translate(627+item.x,485+item.y)
  g.rotate(item.angle*Math.PI/180)
  g.scale(item.scale/100,item.scale/100)
  g.translate(-627,-485+(item.length-50)*3)
  if(item.shade)g.drawImage(item.shadow,0,0)
  g.drawImage(item.metal,0,0);g.restore()
  return
 }
 ctx.clearRect(0,0,size,size);drawChain(ctx,item)
 g.save();g.shadowColor='#3e170997';g.shadowOffsetY=6;g.shadowOffsetX=2;g.shadowBlur=6
 g.drawImage(layer,0,0);g.restore()
}
function render(){
 if(!base.width)return
 background()
 for(const item of worn)paint(item)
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
 $('chosen').value=entries.indexOf(current)
 $('layerTools').hidden=!current.layerId
 $('shade').textContent=current.shade?'隐藏阴影':'显示阴影'
 sync()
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
 try{if(item.layerId)await removeLayers(localStore,item.layerId);else await localStore.delete(item.key)}catch{alert('本机删除失败');return}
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
let busy=false,active=null,reference=null
const descriptions={gold:'fine yellow gold chain with one round ivory pearl pendant',pearl:'short strand of small ivory pearls',jade:'yellow gold chain with a round emerald pendant',diamond:'white gold necklace with a single diamond solitaire'}
async function checkLayer(file,part){
 const im=await decode(file)
 if(part==='base')return
 const c=canvas(256,256),p=c.getContext('2d')
 p.drawImage(im,0,0,256,256)
 const d=p.getImageData(0,0,256,256).data
 let clear=0,ink=0
 for(let i=3;i<d.length;i+=4){if(d[i]<6)clear++;if(d[i]>12)ink++}
 if(clear<32768||ink<10)throw Error('图层为空或背景不透明，请检查 Kie 结果。')
}
async function readLayer(id,part,limit=size){
 const record=await localStore.get(root+id+'/'+part)
 if(!record)throw Error('未找到本机图层。')
 const im=await decode(new Blob([record.body]))
 return crop(im,undefined,limit)
}
async function install(id){
 const found=entries.find(a=>a.layerId===id)
 if(found)return found
 const info=await (await localStore.get(root+id+'/meta')).json()
 const metal=await readLayer(id,'metal'),shadow=await readLayer(id,'shadow')
 const item=add('AI · '+info.name,null,50,metal,root+id)
 Object.assign(item,{layerId:id,metal,shadow,shade:true,personal:info.personal})
 item.btn.title='Nano Banana 3 · 4K 分层'
 return item
}
async function updateTask(){
 const job=await progress(localStore)
 active=job.state==='idle'?null:job
 const phase=job.phase==='fit'?'佩戴':'拆层'
 $('ai').textContent=active?'继续 · '+phase:'✧　AI 多图层试戴 · 4K'
 $('forget').hidden=!active;$('forget').disabled=busy
 $('recover').hidden=job.state!=='uncertain'
 $('submit').disabled=busy||job.state==='failed'
 $('submit').textContent=busy?'处理中…':active?'继续任务':'确认生成并拆层'
 $('consent').textContent=active?
  (job.state==='failed'?'生成失败，请核对 Kie 记录。':job.state==='uncertain'?'提交结果未知，请填写 Kie 中对应的'+phase+'任务号，避免重复扣费。':'正在处理'+job.name+'。继续查询已提交的任务，佩戴完成后会自动提交拆层。'):
  '将当前颈部照片和'+(reference?'框选的项链图':'所选单条项链参考图')+'发送到 Kie。Nano Banana 3 先生成 4K 佩戴图，再拆成底图、阴影和项链。两次调用分别计费，三层保存在本机。'
}
async function begin(ref=null){
 if(!busy)reference=ref
 try{await updateTask()}catch{return tip('无法读取本机任务，请检查浏览器存储权限')}
 if(!active&&!reference&&!current)return tip('请先选择一条项链')
 if(!busy)$('state').textContent=''
 $('generate').showModal()
}
$('ai').onclick=()=>begin()
$('aiAdd').onclick=()=>{
 const ref=crop(source,box,1600,true)
 $('upload').close();begin(ref)
}
$('forget').onclick=async()=>{
 if(!confirm('清除本机进度和未完成的图层？已提交的任务不会取消。'))return
 try{await advance(localStore,remote,'',{discard:true});$('generate').close();await updateTask()}
 catch(e){$('state').textContent=e.message}
}
async function prepare(){
 const focus=current
 const name=reference?'我的项链':focus.name.replace(/^AI · /,'')
 const description=reference?'necklace matching the cropped product':descriptions[focus.style]||'necklace matching the reference'
 background()
 const target=blob(photo,'image/jpeg')
 if(!reference)paint(focus)
 const ref=blob(reference||photo,'image/jpeg')
 render()
 return {name,description,personal:base!==model,target:await target,reference:await ref}
}
$('submit').onclick=async()=>{
 const key=$('token').value.trim()
 if(!key)return $('state').textContent='请输入 Kie API Key'
 if(busy)return
 busy=true;$('submit').disabled=true;$('forget').disabled=true;$('token').value=''
 try{
  $('state').textContent=active?'正在读取任务…':'正在上传颈部和项链参考图…'
  const start=active?null:await prepare()
  const recover=$('recover').value.trim()
  for(let i=0;i<160;i++){
   const job=await advance(localStore,remote,key,{start:i===0?start:null,recover,checkLayer})
   if(job.state==='ready'){
    const item=await install(job.id)
    if($('generate').open){
     $('generate').close()
     if(start&&!reference&&current)worn.delete(current)
     choose(item);$('rail').scrollLeft=0
     tip('三层已保存，可在调整位置中查看')
    }else{sync();tip('已保存至项链列表')}
    return
   }
   if(job.state==='failed')throw Error('任务失败，请核对 Kie 记录。')
   $('state').textContent=job.phase==='fit'?'1 / 3　生成 4K 佩戴图…':job.state==='saving'?'3 / 3　保存图层 '+job.saved+' / 3':'2 / 3　拆分底图、阴影和项链…'
   if(!$('generate').open)return
   if(job.state!=='saving')await new Promise(r=>setTimeout(r,4000))
   if(!$('generate').open)return
  }
  $('state').textContent='任务仍在处理，可以稍后继续。'
 }catch(err){$('state').textContent=err.message}
 finally{busy=false;await updateTask()}
}
$('generate').onclose=()=>{$('token').value='';$('recover').value=''}
$('shade').onclick=()=>{current.shade=!current.shade;controls()}
$('plate').onclick=async()=>{
 try{
  const plate=await readLayer(current.layerId,'base')
  base=plate;$('restore').hidden=false;$('edit').close();render();tip('已使用这条项链的 AI 底图')
 }catch(e){alert(e.message)}
}
$('full').onclick=async()=>{
 try{
  const id=current.layerId
  const {body}=await localStore.get(root+id+'/metal')
  result(URL.createObjectURL(new Blob([body],{type:'image/png'})))
 }catch(e){alert('读取项链图层失败')}
}
try{
 const legacy=localStorage.getItem('daijian.neck.task')
 if(legacy&&/^[\w-]{1,150}$/.test(legacy)&&(await progress(localStore)).state==='idle'){
  $('legacy').hidden=false
  $('legacy').onclick=async()=>{
   try{
    const data=new FormData()
    data.set('key',$('token').value.trim());data.set('op','status');data.set('task',legacy)
    const r=await (await service('/api/try-on',{method:'POST',headers:{'x-hamido':'studio'},body:data})).json()
    if(r.state==='success'){localStorage.removeItem('daijian.neck.task');$('legacy').hidden=true;result(r.url)}
    else $('state').textContent=r.error||'旧任务仍在生成'
   }catch(e){$('state').textContent=e.message}
  }
 }
 await updateTask()
}catch{tip('本机存储不可用')}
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
 const layers=await localStore.list({prefix:root})
 for(const {key} of layers.objects.filter(r=>r.key.endsWith('/meta'))){
  try{const restored=await install(key.slice(root.length,-5));if(!restored.personal&&current===first&&base===model)choose(restored)}catch{tip('一组本机图层无法读取')}
 }
 sync()
}catch{tip('未能读取本机项链，请检查存储权限')}

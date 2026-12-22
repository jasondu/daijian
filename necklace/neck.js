import {drawChain} from './chain.js'
import {canvas,decode,crop,blob,clamp} from '../jewel-image.js'
import {localStore} from '../local-store.js'
import {remote,service} from '../services.js?v=neck-layers'
import {advance,progress,root,removeLayers} from './layers.js?v=neck2'
import {maskFor} from './placement.js'
import {size,background,paint,areaFor,corrected,bounds,evening,exportPNG} from './composition.js'
import {initUpload,initBrush} from './upload.js'
const $=id=>document.getElementById(id)
const model=new Image(),photo=$('photo'),g=photo.getContext('2d')
const lookKey='daijian.neck.look.v1'
const entries=[],worn=new Set()
let base=model,plateId,portraitFile,current,stack=false,zoom=false,timer,hydrating=true,persistTimer
function tip(msg){
 $('tip').textContent=msg;$('tip').classList.add('on')
 clearTimeout(timer);timer=setTimeout(()=>$('tip').classList.remove('on'),2500)
}
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close())
const stable=a=>a.key||a.style
const correctionKey=a=>'neck-edits/'+stable(a)
function persist(){
 if(hydrating)return
 clearTimeout(persistTimer)
 try{
  const poses=Object.fromEntries(entries.map(a=>[stable(a),{x:a.x,y:a.y,angle:a.angle,scale:a.scale,length:a.length,shade:a.shade}]))
  localStorage.setItem(lookKey,JSON.stringify({poses,stack,worn:[...worn].map(stable),focus:current&&stable(current),night:document.body.classList.contains('night')}))
 }catch{tip('无法保存搭配，请检查本机存储空间')}
}
function applyLines(item,lines){
 item.lines=lines
 item.clean=lines.length?corrected(item.image,lines):null
 item.cleanShadow=item.shadow&&lines.length?corrected(item.shadow,lines):null
 if(item.image)thumbnail(item)
}
const clean=initBrush(async(item,lines)=>{
 const key=correctionKey(item)
 if(lines.length)await localStore.put(key,JSON.stringify(lines))
 else await localStore.delete(key)
 applyLines(item,lines);render()
})
$('clean').onclick=()=>clean(current)
function render(){
 if(!base.width)return
 background(g,base)
 const night=document.body.classList.contains('night')
 for(const item of worn)paint(g,item,night)
 if(night)evening(g)
 clearTimeout(persistTimer);persistTimer=setTimeout(persist,180)
}
window.addEventListener('pagehide',persist)
function restoreLook(){
 let look
 try{look=JSON.parse(localStorage.getItem(lookKey))}catch{}
 if(!look?.poses||!Array.isArray(look.worn))return
 const lookup=new Map(entries.map(a=>[stable(a),a]))
 for(const [id,item] of lookup){
  const pose=look.poses[id]
  if(!pose)continue
  for(const name of [...knobs,'length']){
   if(Number.isFinite(pose[name]))item[name]=clamp(pose[name],+$(name).min,+$(name).max)
  }
  if(item.layerId)item.shade=pose.shade!==false
 }
 stack=!!look.stack
 worn.clear()
 for(const id of look.worn){
  const a=lookup.get(id)
  if(a)worn.add(a)
 }
 const focus=lookup.get(look.focus)
 current=worn.has(focus)?focus:[...worn].at(-1)
 document.body.classList.toggle('night',!!look.night)
 $('tone').setAttribute('aria-label',look.night?'切换到日光':'切换到夜景')
}
function sync(){
 for(const a of entries)a.btn.setAttribute('aria-pressed',worn.has(a))
 $('single').setAttribute('aria-pressed',!stack);$('multi').setAttribute('aria-pressed',stack)
 $('length').value=current?.length??50
 for(const key of ['adjust','length','clear'])$(key).disabled=!current
 $('save').disabled=!current||exporting
 $('clear').textContent=worn.size?'全部摘下 · '+worn.size:'全部摘下'
 $('erase').hidden=!current?.key
 $('clean').hidden=!current?.image
 render()
}
function choose(item){
 if(!stack)worn.clear()
 worn.add(item);current=item;sync()
}
function drop(item){
 worn.delete(item);current=[...worn].at(-1);sync()
}
function thumbnail(item){
 const {thumb}=item,c=thumb.getContext('2d'),image=item.clean||item.image
 c.clearRect(0,0,thumb.width,thumb.height)
 if(image){
  const b=item.bounds||{x:0,y:0,w:1,h:1}
  const w=image.width*b.w,h=image.height*b.h,s=Math.min(340/w,296/h)
  c.drawImage(image,b.x*image.width,b.y*image.height,w,h,(360-w*s)/2,(312-h*s)/2,w*s,h*s)
 }else{
  c.save();c.scale(360/620,312/540);c.translate(-317,-435);drawChain(c,item,true);c.restore()
 }
}
function add(name,style,length,image,key){
 const defaults={x:0,y:0,angle:0,scale:100,length}
 const btn=document.createElement('button'),thumb=canvas(360,312)
 const item={name,style,image,key,defaults,btn,thumb,...defaults}
 entries.push(item)
 const tile=document.createElement('span');tile.className='tile'
 thumbnail(item)
 const label=document.createElement('span');label.className='name';label.textContent=name
 tile.append(thumb);btn.append(tile,label);btn.title=name
 btn.onclick=()=>worn.has(item)?drop(item):choose(item)
 if(key)$('add').after(btn);else $('rail').append(btn)
 return item
}
$('multi').onclick=()=>{stack=true;sync()}
$('single').onclick=()=>{stack=false;current?choose(current):sync()}
$('clear').onclick=()=>{worn.clear();current=null;sync()}
$('length').oninput=e=>{current.length=+e.target.value;render()}
$('tone').onclick=()=>{
 const night=document.body.classList.toggle('night')
 $('tone').setAttribute('aria-label',night?'切换到日光':'切换到夜景');render()
}
$('zoomIn').onclick=()=>{
 zoom=!zoom;photo.style.transform=zoom?'scale(1.65)':'none';photo.style.transformOrigin='50% 60%'
 $('zoomIn').setAttribute('aria-pressed',zoom)
 $('zoomIn').setAttribute('aria-label',zoom?'缩小查看':'放大查看')
}
function move(x,y){
 current.x=clamp(x,-450,450)
 current.y=clamp(y,-720,600)
 if(!$('edit').hidden){$('x').value=current.x;$('y').value=current.y}
 render()
}
let start
photo.onpointerdown=e=>{
 if(!current||!e.isPrimary||e.button!==0)return
 photo.setPointerCapture(e.pointerId)
 start={id:e.pointerId,item:current,x:e.clientX,y:e.clientY,a:current.x,b:current.y}
}
photo.onpointermove=e=>{
 if(start?.id!==e.pointerId||current!==start.item||!photo.hasPointerCapture(e.pointerId))return
 const r=photo.getBoundingClientRect(),f=size/Math.max(r.width,r.height)
 move(start.a+(e.clientX-start.x)*f,start.b+(e.clientY-start.y)*f)
}
photo.onlostpointercapture=e=>{if(start?.id===e.pointerId)start=null}
photo.onkeydown=e=>{
 const delta={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key]
 if(!current||!delta||e.altKey||e.metaKey||e.ctrlKey)return
 e.preventDefault()
 const step=e.shiftKey?10:1
 move(current.x+delta[0]*step,current.y+delta[1]*step)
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
function editing(open){
 $('selection').classList.toggle('inactive',open)
 $('edit').hidden=!open
 $('panel').scrollTop=0
 $(open?'chosen':current?'adjust':'add').focus({preventScroll:true})
}
$('adjust').onclick=()=>{
 $('chosen').replaceChildren(...[...worn].map(a=>new Option(a.name,entries.indexOf(a))))
 controls();editing(true)
}
$('done').onclick=()=>editing(false)
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!$('edit').hidden&&!document.querySelector('dialog[open]'))editing(false)
})
$('chosen').onchange=e=>{current=entries[e.target.value];controls()}
$('reset').onclick=()=>{Object.assign(current,current.defaults);controls()}
$('remove').onclick=()=>{drop(current);editing(false)}
$('erase').onclick=async()=>{
 const item=current
 if(!item.key||!confirm('从本机删除这条项链？'))return
 try{await localStore.delete(correctionKey(item));if(item.layerId)await removeLayers(localStore,item.layerId);else await localStore.delete(item.key)}catch{alert('本机删除失败');return}
 if(item.layerId&&item.layerId===plateId)$('restore').click()
 item.btn.remove();entries.splice(entries.indexOf(item),1);drop(item);editing(false)
}
$('portrait').onclick=()=>$('person').click()
$('person').onchange=async e=>{
 const f=e.target.files[0];e.target.value=''
 if(!f)return
 try{
  base=crop(await decode(f),undefined,2200,true);portraitFile=f;plateId=null;$('restore').hidden=false
  render();tip('拖动项链对准颈部，点调整位置微调大小')
 }catch(err){tip(err.message)}
}
$('restore').onclick=()=>{base=model;plateId=portraitFile=null;$('restore').hidden=true;render()}
initUpload({tip,begin,join(name,piece,key){
 const item=add(name,null,50,piece,key)
 choose(item);$('rail').scrollLeft=0;$('panel').scrollTop=0
}})
function result(url,status=''){
 $('exportStatus').textContent=status
 $('output').hidden=$('download').hidden=false
 $('output').src=url;$('download').href=url
 $('download').textContent=url.startsWith('blob:')?'保存图片':'打开高清原图'
 if(url.startsWith('blob:'))$('download').download='daijian-necklace.png'
 else $('download').removeAttribute('download')
 if(!$('result').open)$('result').showModal()
}
$('result').onclose=()=>{
 if($('output').src.startsWith('blob:'))URL.revokeObjectURL($('output').src)
 $('output').removeAttribute('src');$('download').removeAttribute('href')
}
let exporting=false
$('save').onclick=async()=>{
 if(exporting||!worn.size)return
 exporting=true;$('save').disabled=true
 $('exportStatus').textContent='正在合成 4096 × 4096 搭配图…'
 $('output').hidden=$('download').hidden=true
 $('result').showModal()
 const snapshot={base,plate:plateId,file:portraitFile,items:[...worn].map(a=>({...a})),night:document.body.classList.contains('night'),read:readOriginal}
 await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
 try{
  const file=await exportPNG(snapshot)
  if($('result').open)result(URL.createObjectURL(file),'4096 × 4096 PNG · 可长按图片保存')
 }catch(e){$('exportStatus').textContent='4K 导出失败，'+e.message}
 finally{exporting=false;$('save').disabled=!current}
}
let busy=false,active=null,reference=null
const descriptions={gold:'fine yellow gold chain with one round ivory pearl pendant',pearl:'short strand of small ivory pearls',jade:'yellow gold chain with an oval emerald pendant and diamond halo',diamond:'white gold necklace with a single diamond solitaire'}
async function checkLayer(file,part,area){
 const im=await decode(file)
 try{if(part!=='base')bounds(im,part,area)}finally{im.removeAttribute('src')}
}
async function readOriginal(id,part){
 const record=await localStore.get(root+id+'/'+part)
 if(!record)throw Error('未找到本机图层。')
 const file=new Blob([record.body])
 if(typeof createImageBitmap==='function'){
  try{return await createImageBitmap(file)}catch{}
 }
 return decode(file)
}
async function readLayer(id,part){
 const im=await readOriginal(id,part)
 try{return crop(im,undefined,size)}finally{im.close?.()}
}
async function install(id){
 const found=entries.find(a=>a.layerId===id)
 if(found)return found
 const info=await (await localStore.get(root+id+'/meta')).json()
 const metal=await readLayer(id,'metal'),shadow=await readLayer(id,'shadow')
 const box=bounds(metal)
 const item=add('AI · '+info.name,null,50,metal,root+id)
 Object.assign(item,{layerId:id,bounds:box,shadow,shade:true,personal:info.personal});thumbnail(item)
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
  '亮框为可编辑区域。将位置蒙版、当前颈部照片和'+(reference?'框选的项链图':'所选单条项链参考图')+'发送到 Kie。Nano Banana 3 先生成 4K 佩戴图，再拆成底图、阴影和项链。两次调用分别计费，三层保存在本机。'
}
async function begin(ref=null){
 if(!busy)reference=ref
 try{await updateTask()}catch{return tip('无法读取本机任务，请检查浏览器存储权限')}
 if(!active&&!reference&&!current)return tip('请先选择一条项链')
 $('area').hidden=!!active
 if(!active){
  try{
   const a=areaFor(reference?null:current),c=$('area'),p=c.getContext('2d')
   p.save();p.scale(c.width/size,c.height/size);background(p,base)
   if(!reference)paint(p,current)
   p.restore()
   p.fillStyle='#160d0999';p.beginPath();p.rect(0,0,c.width,c.height)
   p.rect(a.x*c.width,a.y*c.height,a.w*c.width,a.h*c.height);p.fill('evenodd')
   p.strokeStyle='#fff';p.lineWidth=3;p.strokeRect(a.x*c.width,a.y*c.height,a.w*c.width,a.h*c.height)
  }catch(e){return tip(e.message)}
 }
 if(!busy)$('state').textContent=''
 $('generate').showModal()
}
$('ai').onclick=()=>begin()
$('forget').onclick=async()=>{
 if(!confirm('清除本机进度和未完成的图层？已提交的任务不会取消。'))return
 try{await advance(localStore,remote,'',{discard:true});$('generate').close();await updateTask()}
 catch(e){$('state').textContent=e.message}
}
async function prepare(){
 const focus=current
 const name=reference?reference.name:focus.name.replace(/^AI · /,'')
 const description=reference?'necklace matching the cropped product':descriptions[focus.style]||'necklace matching the reference'
 const area=areaFor(reference?null:focus),targetCanvas=canvas(size,size),p=targetCanvas.getContext('2d')
 background(p,base)
 const target=await blob(targetCanvas,'image/jpeg')
 if(!reference)paint(p,focus)
 const ref=blob(reference?.image||targetCanvas,'image/jpeg')
 const mask=await blob(maskFor(area,size))
 return {name,description,area,mask,personal:base!==model,target,reference:await ref}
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
  const id=current.layerId,plate=await readLayer(id,'base')
  if(current?.layerId!==id)return
  base=plate;plateId=id;portraitFile=null;$('restore').hidden=false;editing(false);render();tip('已使用这条项链的 AI 底图')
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
const collection=new Image()
collection.src='collection.webp'
model.src='model.webp'
try{await model.decode()}catch{tip('模特图片未加载，请重试或更换照片')}
try{await collection.decode()}catch{tip('项链素材加载失败，已切换到简易预览')}
const presets=[['月光珍珠','gold',58],['细珠颈链','pearl',9],['祖母绿','jade',77],['银色星钻','diamond',42]]
for(const [n,[name,style,length]] of presets.entries()){
 let piece
 if(collection.naturalWidth){
  const half=collection.naturalWidth/2
  piece=canvas(half,half)
  piece.getContext('2d').drawImage(collection,-(n%2)*half,-Math.floor(n/2)*half)
  const box=bounds(piece)
  piece=crop(piece,box)
 }
 add(name,style,length,piece)
}
const first=entries[0]
choose(first)
try{
 const {objects}=await localStore.list({prefix:'necklaces/'})
 for(const {key} of objects){
  const saved=await localStore.get(key)
  if(saved)add(saved.customMetadata?.name||'我的项链',null,50,await decode(new Blob([saved.body],{type:'image/png'})),key)
 }
 const layers=await localStore.list({prefix:root})
 for(const {key} of layers.objects.filter(r=>r.key.endsWith('/meta'))){
  try{const restored=await install(key.slice(root.length,-5));if(!restored.personal&&current===first&&base===model)choose(restored)}catch{tip('一组本机图层无法读取')}
 }
 const fixes=await localStore.list({prefix:'neck-edits/'})
 const byId=new Map(entries.map(a=>[correctionKey(a),a]))
 for(const {key} of fixes.objects){
  const item=byId.get(key)
  if(item?.image)try{applyLines(item,await (await localStore.get(key)).json())}catch{tip('一组擦除记录无法读取')}
 }
 restoreLook()
}catch{tip('未能读取本机项链，请检查存储权限')}
finally{hydrating=false;sync()}

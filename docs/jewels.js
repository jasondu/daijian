import {service} from './services.js';
import {spots,fingers,wrists,W,H,clamp,blob,decode,crop,cutLocal,fitLocal,place,areaMask,cutGenerated} from './jewel-image.js';
import {photoPicker} from './jewel-picker.js';
import {pieces} from './pieces.js';
const $=id=>document.getElementById('j'+id);
const dialog=document.getElementById('jewel'),input=$('File'),pad=$('Hand');
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const endpoint='/api/jewels';
async function request(values){
 const init={cache:'no-store'};
 if(values){
  const data=new FormData();for(const [k,v] of Object.entries(values))data.set(k,v);
  Object.assign(init,{method:'POST',headers:{'X-Hamido':'jewels'},body:data});
 }
 const res=await service(endpoint,init),r=await res.json().catch(()=>null);
 if(!res.ok||!r){
  const err=Error(r?.error||'暂时无法读取本机手饰库。');
  err.status=res.status;err.retrySave=r?.retrySave||res.status>=500||!r;
  throw err;
 }
 return r;
}
async function fetchImage(id,layer){
 const res=await service(endpoint+'?image='+encodeURIComponent(id)+(layer?'&layer='+layer:''));
 if(!res.ok)throw Error('未能读取手饰图片，请重新打开。');
 const file=await res.blob();
 if(layer&&typeof createImageBitmap==='function'){
  try{return await createImageBitmap(file)}catch{}
 }
 return decode(file);
}
function note(text='',error=false){$('Message').textContent=text;$('Message').dataset.error=String(error)}
const typeFor=slot=>slot<4?'bracelet':'ring';
const selectSlot=type=>type==='bracelet'?3:5;
const canQuery=j=>j&&['pending','saving'].includes(j.state);
const phase=j=>j?.state==='ready'?3:j?.phase==='split'?2:1;

export function initJewels({change,base,onEdit,category,tip,firstLoad,resume:recoverOnOpen=false}){
 let mode='select',slot=5,configured=false,busy=false,pay='',records=[],job=null,session,editing=false,ready=false;
 let originalTile,piece,initial,background,view,drag,warn=false,erase=false;
 let retrySave=false,backupURL='',recoveredId=null,saving=false;
 function clearBackup(){
  if(backupURL)URL.revokeObjectURL(backupURL);
  backupURL='';$('Backup').hidden=true;$('Backup').removeAttribute('href');retrySave=false;
 }
 const picker=photoPicker($('Box'),$('Choices'),$('Method'),r=>{
  if(r.type)slot=selectSlot(r.type);
  $('Name').value=r.name||'';
  options();
 });
 function jobBadge(){
  $('Add').classList.toggle('has-job',!!job);
  $('Add').lastElementChild.textContent=job?(job.state==='ready'?'查看结果':'继续添加'):'添加手饰';
  $('Add').setAttribute('aria-label',job?'继续添加手饰':'添加手饰照片');
 }
 async function metadata(){
  const data=await request();job=data.job;recoveredId=data.recovered;configured=data.configured;jobBadge();return data;
 }
 async function restore(){
  const data=await metadata();
  const next=[];let missing=0;
  for(let i=0;i<data.items.length;i+=5){
   const batch=await Promise.all(data.items.slice(i,i+5).map(async item=>{
    try{return {...item,tile:await fetchImage(item.id)}}catch{missing++;return null}
   }));
   next.push(...batch.filter(Boolean));
  }
  records=next;ready=true;change(records,null,'load');
  if(missing)tip('部分手饰加载失败，请刷新');
 }
 let restoring=restore().catch(()=>{ready=false});
 function options(){
  const isRing=slot>=4;
  for(const b of $('Types').children)b.setAttribute('aria-pressed',String(b.dataset.jtype===typeFor(slot)));
  $('Slots').replaceChildren(...(isRing?fingers:wrists).map(i=>{
   const b=document.createElement('button');b.textContent=spots[i];b.setAttribute('aria-pressed',i===slot);
   b.onclick=()=>setSlot(i);return b;
  }));
  $('Name').placeholder=isRing?'我的戒指':'我的腕饰';
 }
 function setSlot(i){
  if(i===slot)return;slot=i;
  if(mode==='preview'&&!piece.fit)preview({...fitLocal(piece.tile,slot),tile:piece.tile,id:piece.id,fit:false},true);
  else options();
 }
 for(const b of $('Types').children)b.onclick=()=>{
  if(typeFor(slot)!==b.dataset.jtype)setSlot(selectSlot(b.dataset.jtype));
 };
 function ui(){
  const pick=mode==='select',show=mode==='preview',work=mode==='job';
  const canFit=show&&!piece?.fit;
  $('Title').textContent=pick?'添加手饰':show?(editing?'编辑手饰':'试戴效果'):work?'AI 佩戴 · 4K':'添加手饰';
  document.getElementById('localNote').hidden=!show;
  $('Select').hidden=!pick;$('Preview').hidden=!show;$('Progress').hidden=!work;
  $('Where').hidden=!pick&&!show;$('Types').hidden=$('Slots').hidden=show&&!canFit;
  $('CutLabel').hidden=editing||!canFit;
  $('Pay').hidden=!pay;$('TokenLabel').hidden=configured;
  $('Recover').hidden=!(work&&job?.state==='uncertain');
  $('Remove').hidden=!editing;
  $('Terms').textContent=pay==='scan'?'将这张照片发给 Kie，由 DeepSeek V4.1 Flash 识别手饰和位置。确认后会消耗 Kie 额度。':
   pay==='fit'?'仅将框选区域、模特裸手和蒙版发给 Kie。Nano Banana 3 将生成 1 张佩戴图并拆为 3 层，共 4 张 4K 图，消耗账户额度。':
   job?.phase==='fit'?'恢复原佩戴任务。佩戴图就绪后将继续提交已选的 3 层拆分任务。':'只查询原任务，不会再次提交生成。';
  $('Secondary').hidden=busy||mode==='upload'||(show&&!editing&&piece?.fit&&!job);
  $('Secondary').textContent=pick?(pay?'取消':'快速试戴'):work?'移除任务':editing?'取消':piece?.fit?'放弃结果':'重新框选';
  $('Action').textContent=busy?(saving?'正在保存…':pay==='scan'?'正在识别…':work?'处理中…':'请稍候…'):
   pick?(pay==='scan'?'确认识别':pay==='fit'?'确认生成':'AI 佩戴 · 4K'):
   show?(retrySave?'重试保存':editing?'保存修改':'加入并佩戴'):work?(job?.state==='ready'?'查看结果':job?.state==='uncertain'?'找回任务':job?.state==='starting'?'刷新进度':'继续查询'):'重新选图';
  $('Action').hidden=work&&['failed','invalid'].includes(job?.state);
  $('Scan').hidden=!!pay;
  for(const el of dialog.querySelectorAll('button,input'))el.disabled=busy&&el!==$('Close');
  $('Box').style.pointerEvents=busy?'none':'auto';
  jobBadge();
 }
 function open(){
  if(!dialog.open)dialog.showModal();
  dialog.scrollTop=0;
 }
 const bottom=()=>requestAnimationFrame(()=>{dialog.scrollTop=dialog.scrollHeight});
 async function run(fn){
  if(busy)return;
  busy=true;saving=fn===save;ui();
  try{await fn()}
  catch(e){
   if(mode==='job'){
    try{await metadata()}catch{}
    if(!job){mode=picker.image?'select':'upload';pay='';options()}
    else showJob();
   }
   if(saving){
    retrySave=true;
    note(e instanceof TypeError||e.retrySave?'暂未确认本机保存成功。请检查可用空间后点「重试保存」，不会重新生成。':e.message,true);
   }else note(e instanceof TypeError?'连接中断，请检查网络。已提交的任务可从「继续添加」恢复。':e.message,true);
   bottom();
  }finally{busy=false;saving=false;ui();if(!dialog.open)clearSession()}
 }
 function clearSession(){
  clearBackup();picker.clear();
  if(background)background.width=background.height=1;
  background=piece=initial=originalTile=undefined;pad.width=pad.width;
  $('Name').value=$('Token').value=$('Task').value='';editing=false;pay='';warn=false;
 }
 dialog.onclose=()=>{if(!busy)clearSession()};
 $('Close').onclick=()=>dialog.close();
 dialog.onclick=e=>{if(e.target===dialog)dialog.close()};
 $('Pick').onclick=()=>input.click();
 $('Reset').onclick=()=>{picker.reset();note()};
 $('Add').onclick=()=>{
  if(busy||job){open();if(!busy)showJob();return}
  input.click();
 };
 input.onchange=()=>{
  const file=input.files?.[0];input.value='';if(!file||busy)return;
  mode='upload';editing=false;pay='';open();note('正在读取照片…');
  run(async()=>{
   await restoring;
   if(!ready){restoring=restore().catch(()=>{ready=false});await restoring;
    if(!ready)throw Error('无法打开本机手饰库，请允许浏览器存储数据。')
   }
   if(job){showJob();return}
   const img=await decode(file);
   if(Math.min(img.naturalWidth,img.naturalHeight)<25)throw Error('图片太小，请选择更清晰的手饰照片。');
   mode='select';slot=selectSlot(category());session=crypto.randomUUID();
   $('Name').value='';ui();
   picker.load(crop(img,undefined,2600));note();
   requestAnimationFrame(()=>picker.draw());
  });
 };
 function renderPreview(){
  if(!piece||!background)return;
  const g=pad.getContext('2d'),[x,y,w,h]=pieces[slot].box;
  const scale=pad.height/(slot<4?775:430);
  const l=clamp(x+w/2-pad.width/scale/2,0,W-pad.width/scale);
  const t=clamp(y+h/2-pad.height/scale/2,0,H-pad.height/scale);
  view={l,t,scale};
  g.setTransform(scale,0,0,scale,-l*scale,-t*scale);
  g.imageSmoothingQuality='high';g.drawImage(background,0,0,W,H);
  place(g,piece);
 }
 function eraser(on){
  erase=on;
  $('Erase').setAttribute('aria-pressed',String(on));
  $('Erase').textContent=on?'完成擦除':'擦除杂边';
  $('Hint').textContent=on?'涂抹杂边，点还原可撤销':'拖动饰品，微调位置';
 }
 $('Erase').onclick=()=>eraser(!erase);
 function preview(a,retain=false){
  clearBackup();
  if(!background)background=base();
  if(!background)throw Error('正在加载手模，请稍后再试。');
  if(!retain)originalTile=a.tile;
  mode='preview';pay='';slot=a.slot;piece={...a,tile:crop(a.tile,undefined,1800)};initial={...a,tile:originalTile};
  eraser(false);
  $('Scale').value=100;$('Angle').value=0;
  $('Origin').textContent=piece.fit?'Nano Banana 3 · '+spots[slot]:'快速试戴 · '+spots[slot];
  options();ui();note();renderPreview();dialog.scrollTop=0;
 }
 function adjust(){
  if(!piece)return;
  const factor=Number($('Scale').value)/100;
  piece.w=initial.w*factor;piece.h=initial.h*factor;
  piece.angle=(initial.angle+Number($('Angle').value))%360;
  renderPreview();
 }
 $('Scale').oninput=$('Angle').oninput=adjust;
 $('Cut').oninput=()=>{
  try{
   const tile=cutLocal(picker.image,picker.box,Number($('Cut').value));
   const {w,h,angle}=fitLocal(tile,slot);
   Object.assign(initial,{w,h,angle,tile});originalTile=tile;piece.tile=crop(tile);adjust();note();
  }catch(e){note(e.message,true)}
 };
 $('Restore').onclick=()=>preview(initial);
 function rub(e){
  const rect=pad.getBoundingClientRect();
  const s=pad.width/rect.width/view.scale;
  const x=view.l+(e.clientX-rect.left)*s-piece.x,y=view.t+(e.clientY-rect.top)*s-piece.y;
  const rad=-piece.angle*Math.PI/180;
  const a=x*Math.cos(rad)-y*Math.sin(rad),b=x*Math.sin(rad)+y*Math.cos(rad);
  const g=piece.tile.getContext('2d');
  g.save();g.scale(piece.tile.width/piece.w,piece.tile.height/piece.h);
  g.translate(piece.w/2,piece.h/2);g.globalCompositeOperation='destination-out';
  g.lineWidth=18*s;g.lineCap='round';g.beginPath();g.moveTo(drag.a??a,drag.b??b);g.lineTo(a+.01,b+.01);g.stroke();g.restore();
  drag.a=a;drag.b=b;renderPreview();
 }
 pad.onpointerdown=e=>{
  if(busy||!e.isPrimary)return;
  pad.setPointerCapture(e.pointerId);
  drag={x:e.clientX,y:e.clientY,u:piece.x,v:piece.y};
  if(erase)rub(e);
 };
 pad.onpointermove=e=>{
  if(!drag||!e.isPrimary)return;
  if(erase){rub(e);return}
  const s=pad.width/pad.getBoundingClientRect().width/view.scale;
  piece.x=clamp(drag.u+(e.clientX-drag.x)*s,view.l,view.l+pad.width/view.scale);
  piece.y=clamp(drag.v+(e.clientY-drag.y)*s,view.t,view.t+pad.height/view.scale);
  renderPreview();
 };
 pad.onlostpointercapture=()=>{drag=null};
 onEdit(item=>{
  if(busy){tip('正在处理上一件手饰');return}
  editing=true;warn=false;session=item.id;
  $('Name').value=item.name;open();preview(item);
 });
 function quick(){
  const level=picker.clean||19;
  let tile;
  try{tile=cutLocal(picker.image,picker.box,level);$('Cut').value=level}
  catch{tile=cutLocal(picker.image,picker.box,0);$('Cut').value=0}
  preview({...fitLocal(tile,slot),id:session,tile,fit:false});
 }
 async function save(){
  const {id,x,y,w,h,angle,fit,tile}=piece;
  const check=crop(tile,undefined,180);
  if(!check.getContext('2d').getImageData(0,0,check.width,check.height).data.some((n,i)=>i%4===3&&n>56))throw Error('饰品已全部擦除，请点击还原。');
  const cut=await blob(crop(tile,undefined,1550));
  clearBackup();
  const pending={op:'save',cut,id,x,y,w,h,angle,slot,fit:fit?'ai':'local',name:$('Name').value,saveId:crypto.randomUUID()};
  let data;
  try{
   note('正在写入手饰库…');
   try{data=await request(pending)}
   catch(e){
    if(!e.retrySave&&!(e instanceof TypeError))throw e;
    note('正在确认这件手饰是否已保存…');
    await pause(550);
    data=await request(pending);
   }
  }catch(e){
   backupURL=URL.createObjectURL(cut);$('Backup').href=backupURL;$('Backup').hidden=false;
   throw e;
  }
  note();
  records=[{...data.item,tile},...records.filter(i=>i.id!==id)];
  if(job?.id===id)job=null;
  change(records,id,editing?'edit':'add');dialog.close();
  tip(editing?'已保存修改':'已加入手饰并佩戴');
 }
 $('Remove').onclick=()=>{
  if(!warn){warn=true;$('Remove').textContent='确认删除这件手饰';bottom();note('删除后将从你的饰品列表和当前搭配中移除。');return}
  run(async()=>{
   await request({op:'delete',id:session});
   records=records.filter(i=>i.id!==session);
   change(records,session,'delete');dialog.close();tip('已删除手饰');
  });
 };
 dialog.addEventListener('close',()=>{$('Remove').textContent='从我的手饰中删除'});
 function payment(which){pay=which;note();ui();bottom()}
 function getKey(){
  const key=$('Token').value.trim();
  if(!configured&&!/^[!-~]{8,300}$/.test(key)){$('Token').focus();throw Error('请先填写 Kie API Key。')}
  return key;
 }
 $('Scan').onclick=()=>payment('scan');
 async function scan(){
  const key=getKey();
  const reference=await blob(crop(picker.image,undefined,1550,true),'image/jpeg');
  const {objects}=await request({op:'scan',key,reference});
  if(!objects.length){pay='';throw Error('没有识别到腕饰或戒指，可手动框选。')}
  pay='';picker.scan(objects);note();ui();dialog.scrollTop=0;
 }
 function progress(i){
  [...$('Phases').children].forEach((p,j)=>p.className=j<i?'done':i===j?'now':'');
 }
 function showJob(){
  if(!job)return;
  mode='job';editing=false;pay=['pending','saving','uncertain'].includes(job.state)?'resume':'';
  const msg={ready:'图层已保存，可以继续预览。',failed:'生成失败。请移除任务并换一张照片。',invalid:'图层画幅或透明度异常，请移除任务后重新选择。',uncertain:'提交结果未知。请先核对 Kie 记录，输入对应的任务编号后找回。',starting:'正在核实提交状态，请稍后刷新。'};
  note(msg[job.state]||job.name+' · '+spots[job.slot]+'，可继续上次任务。');
  progress(phase(job));ui();
 }
 async function finish(){
  progress(3);note('正在检查饰品的位置与透明度…');
  const result=await cutGenerated(job,k=>fetchImage(job.id,k));
  $('Name').value=result.name;session=job.id;preview(result);
  if(!dialog.open)tip('手饰已生成，点「查看结果」试戴');
 }
 async function poll(key){
  const end=Date.now()+15*60*1000;
  while(canQuery(job)&&Date.now()<end){
   progress(phase(job));note(job.state==='saving'?'正在保存透明图层…':'可以关闭窗口继续搭配，完成后点「查看结果」。');
   await pause(job.state==='saving'?200:5000);
   job=(await request({op:'poll',id:job.id,key})).job;
   jobBadge();
  }
  if(job?.state==='ready')await finish();
  else showJob();
 }
 async function submit(){
  const key=getKey(),name=$('Name').value;
  mode='job';pay='';progress(0);ui();dialog.scrollTop=0;
  note('上传框选的饰品、裸手和位置蒙版…');
  const res=await fetch('../assets/studio/hand.webp');
  if(!res.ok)throw Error('请重新加载手模。');
  const reference=await blob(crop(picker.image,picker.box,1900,true),'image/jpeg');
  const mask=await blob(areaMask(slot));
  const source=await res.blob();
  const data=await request({op:'start',id:session,key,slot,name,hand:new Blob([source],{type:'image/webp'}),reference,mask});
  job=data.job;jobBadge();await poll(key);
 }
 async function resume(){
  if(job.state==='ready')return finish();
  if(job.state==='starting'){await metadata();if(job)showJob();else dialog.close();return}
  const key=getKey();
  if(job.state==='uncertain')job=(await request({op:'recover',id:job.id,key,task:$('Task').value.trim()})).job;
  pay='';ui();await poll(key);
 }
 $('Secondary').onclick=()=>{
  if(mode==='select'){if(pay)payment('');else run(quick);return}
  if(editing){dialog.close();return}
  if(job){
   if(!confirm('移除此任务及未保存的结果？已提交给 Kie 的任务仍可能计费。'))return;
   run(async()=>{await request({op:'discard',id:job.id});job=null;dialog.close()});return;
  }
  clearBackup();mode='select';note();ui();picker.draw();dialog.scrollTop=0;
 };
 $('Action').onclick=()=>{
  if(mode==='upload'){input.click();return}
  if(mode==='preview')return run(save);
  if(mode==='job')return run(resume);
  if(!pay)return payment('fit');
  run(pay==='scan'?scan:submit);
 };
 // A recovery link only loads the user's own previously paid results.
 // Opening it must never submit or resume a billable generation.
 if(recoverOnOpen){
  Promise.all([restoring,firstLoad]).then(async()=>{
   if(dialog.open||busy)return;
   if(!ready){tip('未读取到手饰库，请刷新重试');return}
   if(job){
    open();showJob();
    if(job.state==='ready'){
     await run(finish);
     if(mode==='preview')note('已找回上次生成的图层。点「加入并佩戴」即可保存，不会重新计费。');
    }
    return;
   }
   const saved=records.find(i=>i.id===recoveredId)||records.find(i=>i.fit);
   if(saved){change(records,saved.id,'add');tip('已找回最近保存的 AI 手饰')}
   else tip('暂未找到待保存的 AI 手饰');
  });
 }
 window.addEventListener('pagehide',()=>{$('Token').value=''});
}

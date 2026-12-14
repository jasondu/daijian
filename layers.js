import {pieces} from './pieces.js';
import {createWardrobe} from './wardrobe.js?v=split1';
import {api,sets,groupNames,versionOf,allReady,loadLayers} from './layer-bank.js?v=split1';

const $=id=>document.getElementById(id);
const titles={base:'裸手、手影与背景',wrist:'四件腕饰与尾戒',rings:'其余五款戒指'};
const count=n=>n==='base'?3:6;
const nanoName={background:'背景',shadow:'手影',hand:'裸手'};
const ids=pieces.map((p,i)=>i);
const label=key=>nanoName[key]||pieces[Number(key.slice(5))].title[1];
const selected=new Set(ids);
const visible={background:true,shadow:true,hand:true};
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let bank,groups,active=false,revision='',busy=false,blocked='',redraw='',unavailable=false;
const note=(msg,error=false)=>{$('feedback').textContent=msg;$('feedback').classList.toggle('error',error)};
const message=e=>e instanceof TypeError?'网络连接中断，请刷新进度。已记录的任务可以继续查询。':e.message;
const pending=n=>['pending','saving'].includes(groups[n].state);
function draw(){
 if(!bank)return;
 bank.paint([...selected].sort(),$('board'),visible);
 $('count').textContent=selected.size+' / 10';
 $('all').textContent=selected.size?'全部摘下':'全部戴上';
 for(const b of $('switches').children){
  const {key}=b.dataset;
  b.setAttribute('aria-pressed',String(key in visible?visible[key]:selected.has(Number(key.slice(5)))));
 }
}
$('expand').onclick=()=>{
 $('switches').hidden=!$('switches').hidden;
 $('expand').setAttribute('aria-expanded',String(!$('switches').hidden));
 $('expandText').textContent=$('switches').hidden?'逐层查看':'收起图层';
};
$('all').onclick=()=>{
 if(selected.size)selected.clear();
 else ids.forEach(i=>selected.add(i));
 draw();
};
function show(next){
 bank?.dispose();bank=next;
 $('board').hidden=$('review').hidden=false;
 $('photo').hidden=true;
 $('source').textContent=bank.split?'Nano Banana 3 · 4K':'本地预览 · 3104 × 1337';
 const keys=[...bank.split?Object.keys(nanoName):[],...ids.map(i=>'piece'+i)];
 $('switches').replaceChildren(...keys.map(key=>{
  const b=document.createElement('button');
  b.textContent=label(key);b.dataset.key=key;
  b.onclick=()=>{
   if(key in visible)visible[key]=!visible[key];
   else{
    const id=Number(key.slice(5));
    if(selected.has(id))selected.delete(id);else selected.add(id);
   }
   draw();
  };
  return b;
 }));
 draw();
}
async function local(){
 const hand=new Image();hand.src='../assets/studio/hand.webp';
 await Promise.all([hand.decode(),$('photo').decode()]);
 if(!bank?.split)show(createWardrobe(hand,$('photo')));
}
function row(n){
 const j=groups[n],num=sets[n].length;
 const text={idle:'待拆分',ready:'已保存 '+num+' 层',pending:'生成中',starting:'正在提交',saving:'已保存 '+j.saved+' / '+num,
             failed:'生成失败',uncertain:'待核对',invalid:'结果异常'};
 $(n).textContent=text[j.state]||'读取中';$(n).parentElement.dataset.state=j.state;
}
const unfinished=()=>groupNames.filter(n=>['idle','failed'].includes(groups[n].state));
function controls(){
 for(const id of ['token','go','bind','refresh','revert','task'])$(id).disabled=busy;
 $('replace').hidden=busy||active||!groups||!groupNames.some(n=>['ready','invalid','uncertain','failed'].includes(groups[n].state));
 $('retries').replaceChildren();
 if(!groups||unavailable){$('go').hidden=$('credentials').hidden=$('replace').hidden=$('revert').hidden=true;return}
 groupNames.forEach(row);
 const done=allReady(groups),checked=done&&revision===versionOf(groups);
 const unsure=groupNames.find(n=>groups[n].state==='uncertain');
 const waiting=groupNames.some(n=>groups[n].state==='starting');
 const todo=unfinished(),bill=todo.reduce((v,n)=>v+count(n),0);
 const pendingJobs=groupNames.some(pending);
 $('title').textContent=active?'已启用独立图层':checked?'检查拆层效果':'手饰拆层';
 $('intro').textContent=checked?'轻点「逐层查看」，可分别隐藏手、手影和背景，检查每件手饰的位置与边缘。':
 '裸手、手影和背景各一层。4 件腕饰、6 款戒指可分别摘戴，切换时保留原来的皮肤纹理。';
 $('revert').hidden=!active;
 $('recovery').hidden=!unsure;
 if(unsure)$('recoveryText').textContent=titles[unsure]+'的提交结果未知。先核对 Kie 记录，有任务编号可在下面找回。';
 $('credentials').hidden=done&&!redraw;
 $('terms').textContent=redraw?'只重做「'+titles[redraw]+'」。本组向 Kie 请求 '+count(redraw)+' 张 4K 图，重新计费。':
 bill?'将把本站参考图发给 Kie。本次提交 '+todo.length+' 组，预计返回 '+bill+' 张 4K 图（含背景），按实际返回层数计费。':
 '只查询并保存已有结果，不会重复提交生成。';
 $('go').hidden=!done&&!pendingJobs&&!bill&&!redraw;
 $('go').textContent=busy?'正在处理…':redraw?'确认重做这组 · '+count(redraw)+' 层':
 done?(active?'进入试戴':checked?'启用图层并试戴':'重新检查图层'):
 bill?(todo.length===3?'开始 4K 拆层':'继续拆层 · 提交 '+todo.length+' 组'):'继续查询并保存';
 if(waiting&&!busy)note('正在确认提交状态，请稍后刷新。');
 if(!active){
  for(const n of groupNames){
   if(!['ready','invalid','uncertain','failed'].includes(groups[n].state))continue;
   const b=document.createElement('button');b.textContent=titles[n];
   b.onclick=()=>{
    if(busy)return;
    if(groups[n].state==='uncertain'&&!confirm('请先检查 Kie 记录。确认没有提交成功的任务？'))return;
    redraw=n;$('replace').open=false;controls();
    note('请核对本次重做的组别和计费数量。刷新进度可取消。');
    $('token').focus();
   };
   $('retries').append(b);
  }
 }
 $('replace').hidden=$('replace').hidden||!!redraw;
 if(blocked&&!redraw)$('replace').open=true;
}
async function verify(){
 const id=versionOf(groups);
 if(id===revision)return;
 $('token').value='';
 const next=await loadLayers(groups,(i,group,key)=>note('检查 '+(i+1)+' / 13 · '+label(key)));
 show(next);revision=id;blocked='';
 note(active?'13 层已载入，可直接进入试戴。':'13 层已通过尺寸、透明度和位置检查，请看预览确认佩戴效果。');
}
async function refresh(check=true){
 const data=await api();

 unavailable=false;groups=data.groups;active=data.active;redraw='';blocked='';
 if(revision&&revision!==versionOf(groups)){
  bank.dispose();bank=null;revision='';await local();
 }
 controls();
 const invalid=groupNames.find(n=>groups[n].state==='invalid');
 if(invalid){blocked=invalid;note(titles[invalid]+' · '+groups[invalid].reason+'。请单独重做这组。',true)}
 else if(allReady(groups)&&check){if(revision===versionOf(groups))note('已保存全部 13 层。');else await verify()}
 else if(groupNames.some(pending))note('已提交的组可继续查询，未完成的图层会从上次进度接着保存。');
 else if(groupNames.some(n=>groups[n].state==='failed'))note('有任务失败。继续时只提交尚未完成的组。',true);
 else note('');
}
async function run(fn){
 if(busy)return;
 busy=true;controls();
 try{await fn()}
 catch(e){
  if(e.group)blocked=e.group;
  else if(!groups){
   unavailable=true;

   for(const n of groupNames)$(n).textContent='未读取';
  }
  note(message(e)+(e.group?'。未自动启用，请单独重做这组。':''),true);
 }finally{busy=false;controls()}
}
function getKey(){
 const value=$('token').value.trim();
 if(!/^[!-~]{8,300}$/.test(value)){$('token').focus();throw Error('请先填写有效的 Kie API Key。')}
 return value;
}
async function start(key,n){
 const source=n==='base'?'hand':'stack';
 $(n).textContent='上传参考图';
 const res=await fetch('../assets/studio/'+(source==='hand'?'hand.webp':'stack-3104.jpg'));
 if(!res.ok)throw Error('读取参考图失败，请刷新重试。');
 groups[n]=await api({op:'start',name:n,key,source:await res.blob(),retry:groups[n].revision});
 row(n);
}
async function poll(key){
 const until=Date.now()+15*60*1000;
 const next={};
 while(groupNames.some(pending)&&Date.now()<until){
  for(const n of groupNames){
   if(!pending(n)||next[n]>Date.now())continue;
   $(n).textContent=groups[n].state==='saving'?'保存第 '+(groups[n].saved+1)+' 层':'查询中';
   const job=await api({op:'poll',name:n,key});
   groups[n]=job;row(n);
   next[n]=Date.now()+(job.state==='saving'?0:5500);
  }
  if(groupNames.some(pending))await pause(groupNames.some(n=>groups[n].state==='saving')?160:1000);
 }
 await refresh();
 if(groupNames.some(pending))note('Kie 仍在处理，可以继续查询。');
}
async function submit(restore=false){
 if(!redraw&&!restore&&allReady(groups)){
  if(!active){
   if(!revision){await verify();return}
   await api({op:'activate',version:revision});
  }
  location.assign('../try-on/?look=full');return;
 }
 const key=getKey();
 const targets=restore?[]:redraw?[redraw]:unfinished();
 try{
  note('请保留此页面。离开后可重新填入 Key，继续未完成的任务。');
  if(restore){
   const name=groupNames.find(n=>groups[n].state==='uncertain');
   groups[name]=await api({op:'recover',name,task:$('task').value.trim(),key});
   $('task').value='';row(name);
  }
  for(const n of targets)await start(key,n);
  redraw='';
  await poll(key);
 }catch(e){
  if(!e.group)try{await refresh(false)}catch(ex){unavailable=true;throw ex}
  throw e;
 }finally{$('token').value=''}
}
$('bind').onclick=()=>run(()=>submit(true));
$('go').onclick=()=>run(()=>submit());
$('refresh').onclick=()=>run(()=>refresh());
$('revert').onclick=()=>run(async()=>{await api({op:'local'});location.assign('../try-on/?look=full')});
addEventListener('pagehide',()=>{$('token').value=''});
addEventListener('pageshow',e=>{if(e.persisted)run(()=>refresh())});
local().catch(()=>note('本地预览暂时不可用。'));
run(()=>refresh());

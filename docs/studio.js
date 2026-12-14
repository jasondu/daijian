import {service,masterURL} from './services.js';
import {initJewels} from './jewels.js?v=scan3';
import {spots,place,photoMask,crop} from './jewel-image.js';
import {pieces,frame} from './pieces.js';
import {createWardrobe,polishMask} from './wardrobe.js?v=split1';
import {api as layersAPI,loadLayers,versionOf} from './layer-bank.js?v=split1';
const $=id=>document.getElementById(id);
const items=pieces.map(({title,center:[x,y]})=>[...title,x*840/frame[0],y*362/frame[1]]);
const own=i=>custom[i-pieces.length],slotFor=i=>own(i)?.slot??i;
const isWrist=i=>slotFor(i)<4;
const stable=i=>own(i)?.id??i;
const tagged=i=>own(i)?'j'+slotFor(i):String(i);
let custom=[];
const query=new URLSearchParams(location.search);
const fullLook=items.map((_,i)=>i);
const loadImage=src=>new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=reject;im.src=src});
function canvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c}
const read=(k,f)=>{try{return JSON.parse(localStorage.getItem('daijian.'+k)??'null')??f}catch{return f}};
const save=(k,v)=>{try{localStorage.setItem('daijian.'+k,JSON.stringify(v))}catch{}};
const digits=v=>String(v).padStart(2,'0');
const initial=read('jewels',fullLook);
let picked=new Set(query.get('look')==='full'?fullLook:initial.filter(i=>Number.isInteger(i)&&items[i]));
let focus=picked.size===items.length?-1:[...picked].at(-1)??-1;
let night=read('night',false),kind='all',detail=false,zoom=1,centre=420,bank,scene,sceneKey='',lightMask,base,edition="";
let tipTimer,raf,view={s:0,x:0,y:0},pan;
const edge=canvas(23,2);
const stage=$('theatre'),preview=$('preview'),reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
function tip(msg){$('tip').textContent=msg;$('tip').classList.add('on');clearTimeout(tipTimer);tipTimer=setTimeout(()=>$('tip').classList.remove('on'),1850)}
// Estimate illumination on a small grid. Compositing it over the original
// pixels preserves the full resolution of the skin, metal and stones.
function evening(c){
 if(!lightMask){
  const m=canvas(840,362).getContext('2d');
  m.fillStyle='#fff';m.filter='blur(0.7px)';
  m.scale(840/frame[0],362/frame[1]);
  const hand=new Path2D('M0 559 Q358 623 556 622 L1290 625 C1430 623 1682 526 1925 424 C2015 370 2034 384 2130 408 L2462 464 Q2500 463 2545 490 L2709 596 Q2818 641 2905 728 C2930 759 2894 805 2830 798 Q2795 797 2744 773 L2514 660 Q2673 808 2828 1025 C2878 1091 2802 1126 2730 1061 C2756 1135 2682 1199 2591 1115 L2434 988 Q2368 913 2250 906 L2110 853 2085 869 Q2264 940 2478 1088 C2571 1157 2513 1199 2396 1178 Q2353 1172 2223 1114 L1957 1015 Q1895 1026 1814 1035 C1564 1104 1404 1109 1276 1064 C1168 1043 991 1062 807 1086 L279 1125 0 1135Z');
  m.fill(hand);
  lightMask=m.getImageData(0,0,840,362).data;
 }
 const ctx=canvas(840,362).getContext('2d'),glow=canvas(840,362).getContext('2d');
 if(!base){
  const bare=bank.paint([]);
  ctx.drawImage(bare,0,0,840,362);bare.width=bare.height=1;
  base=ctx.getImageData(0,0,840,362).data;
 }
 ctx.drawImage(c,0,0,840,362);
 const a=lightMask,p=ctx.getImageData(0,0,840,362),d=p.data,high=glow.createImageData(840,362);
 for(let j=0;j<d.length;j+=4){
  let x=(j/4)%840,y=Math.floor(j/3360),v=a[j+3]/255,l=.64+.47*Math.exp(-((x-415)**2/130000+(y-165)**2/12500)),table=y>200?1:0;
  const diff=Math.abs(d[j]-base[j])+Math.abs(d[j+1]-base[j+1])+Math.abs(d[j+2]-base[j+2]);
  if(v<1&&((x>174&&x<303&&y>156&&y<311)||(x>590&&x<721&&y>101&&y<237))) v=Math.max(v,Math.min(1,Math.max(0,(diff-22)/63)));
  let shine=Math.min(1,Math.max(0,(d[j+1]-176)/60));
  let q=Math.min(1.26,l+.4*shine);
  const r=q*v+(1-v)*(table?.23:.115),g=q*.92*v+(1-v)*(table?.138:.046),b=q*.95*v+(1-v)*(table?.128:.034);
  high.data[j]=4*v+(1-v)*9+d[j]*Math.max(0,r-1);
  high.data[j+1]=(1-v)*3+d[j+1]*Math.max(0,g-1);
  high.data[j+2]=(y<178?14:5)*v+(1-v)*4+d[j+2]*Math.max(0,b-1);
  high.data[j+3]=255;
  d[j]=255*r;d[j+1]=255*g;d[j+2]=255*b;
 }
 ctx.putImageData(p,0,0);glow.putImageData(high,0,0);
 const full=c.getContext('2d');
 full.save();full.globalCompositeOperation='multiply';
 full.drawImage(ctx.canvas,0,0,c.width,c.height);
 full.globalCompositeOperation='lighter';full.drawImage(glow.canvas,0,0,c.width,c.height);
 full.restore();
}
function layout(){
 const w=stage.clientWidth,h=stage.clientHeight;
 const pic=scene,logicalWidth=840,logicalHeight=362;
 const z=detail?(isWrist(focus)?3.3:4.15):zoom;
 let s=Math.max(w/840,Math.min(w/806,h/292)*z);
 let cx=detail?items[focus][3]:zoom===1?420:centre;
 let cy=detail?items[focus][4]:zoom===1?197:225;
 let x=w*.5-cx*s,y=h*(detail?.55:zoom===1?.614:.55)-cy*s;
 x=Math.min(0,Math.max(w-logicalWidth*s,x));
 return {pic,s,x,y,h,w,logicalWidth,logicalHeight};
}
function render(v,withHits=false){
 const {pic,s,x,y,w,h}=v;
 const ratio=Math.min(3,window.devicePixelRatio||1.5,Math.sqrt(6000000/(w*h)));
 if(preview.width!==Math.round(w*ratio)||preview.height!==Math.round(h*ratio)){preview.width=Math.round(w*ratio);preview.height=Math.round(h*ratio)}
 const g=preview.getContext('2d',{alpha:false});
 g.setTransform(ratio,0,0,ratio,0,0);g.imageSmoothingQuality='high';
 const pw=v.logicalWidth*s,ph=v.logicalHeight*s;
 g.fillStyle=night?'#231412':'#dfcdb6';g.fillRect(0,0,w,h);
 const edgeCtx=edge.getContext('2d');
 if(y>0){edgeCtx.drawImage(pic,0,0,pic.width,4,0,0,23,2);g.drawImage(edge,x,y-h,pw,h+1)}
 if(y+ph<h){edgeCtx.drawImage(pic,0,pic.height-6,pic.width,6,0,0,23,2);g.drawImage(edge,x,y+ph-1,pw,h+1)}
 g.drawImage(pic,x,y,pw,ph);
 const sky=g.createLinearGradient(0,0,0,h);
 sky.addColorStop(0,night?'#210e0de6':'#f2e7d5c9');sky.addColorStop(detail?.22:.4,night?'#210e0d00':'#eedecb00');
 sky.addColorStop(.8,night?'#23141200':'#eedecb00');sky.addColorStop(1,night?'#231412bb':'#f5ebdde0');g.fillStyle=sky;g.fillRect(0,0,w,h);
 if(withHits){
  $('hits').replaceChildren();
  if(!reduce){
   for(const i of (detail?[focus]:picked)){
    const [u,v]=own(i)?[own(i).x,own(i).y-own(i).h*.16]:pieces[i].light,spot=document.createElement('i');
    const size=Math.max(9,Math.min(29,12*s));
    spot.style.cssText='left:'+(x+u*840/frame[0]*s)+'px;top:'+(y+v*362/frame[1]*s)+'px;width:'+size+'px;height:'+size+'px;animation-delay:-'+((i*3.7)%8.1)+'s';
    $('hits').append(spot)
   }
  }
  if(detail)return;
  for(const i of picked){
   const [,,description,cx,cy]=items[i],btn=document.createElement('button');
   btn.setAttribute('aria-label','查看'+items[i][1]);btn.title=description;
   btn.style.cssText='left:'+(x+cx*s)+'px;top:'+(y+cy*s)+'px;width:'+Math.max(24,22*s)+'px;height:'+((isWrist(i)?139:39)*s)+'px';
   btn.onclick=e=>{
    if(moved)return;
    if(!e.detail){showDetail(i);return}
    const box=$('hits').getBoundingClientRect(),dx=((e.clientX-box.left)*w/box.width-x)/s,dy=((e.clientY-box.top)*h/box.height-y)/s;
    const score=n=>Math.hypot(dx-items[n][3],(dy-items[n][4])*(isWrist(n)?.14:1));
    showDetail([...picked].sort((a,b)=>score(a)-score(b))[0])
   };
   $('hits').append(btn);
  }
 }
}
function updateScene(animate=false){
 if(!bank)return;
 cancelAnimationFrame(raf);
 const set=detail?[focus]:[...picked].sort((a,b)=>a-b);
 const key=[bank.w,night,...set].join('/');
 if(key!==sceneKey){
  scene=bank.paint(set.filter(i=>!own(i)),scene);
  const g=scene.getContext('2d');
  g.save();g.scale(scene.width/frame[0],scene.height/frame[1]);
  for(const i of set)if(own(i))place(g,own(i));
  g.restore();
  if(night)evening(scene);
  sceneKey=key;
 }
 const target=layout(),from=view;
 const start=performance.now();
 const move=now=>{
   const t=Math.min(1,(now-start)/450),p=1-Math.pow(1-t,3);
   view={...target};for(const key of ['x','y','s'])view[key]=from[key]+(target[key]-from[key])*p;
   render(view,t===1);if(t<1)raf=requestAnimationFrame(move)
 };
 if(animate&&from.logicalWidth===target.logicalWidth&&!reduce){$('hits').replaceChildren();raf=requestAnimationFrame(move)}
 else{view=target;render(view,true)}
}
function makeCard([short,name],i){
 const b=document.createElement('button');b.setAttribute('aria-label',name);
 b.innerHTML='<span class="tile"></span><span></span>';
 b.lastElementChild.textContent=short;
 b.onclick=()=>{toggle(i);b.scrollIntoView({block:'nearest',inline:'nearest',behavior:reduce?'auto':'smooth'})};
 return b;
}
const cards=items.map((a,i)=>makeCard(a,i));
$('rail').append(...cards);
function putOn(i){
 for(const id of picked)if(slotFor(id)===slotFor(i))picked.delete(id);
 picked.add(i);
}
function changeCustom(list,id,reason){
 const ids=reason==='load'&&query.get('look')!=='full'&&!interacted?initial:[...picked].map(stable);
 custom=list;sceneKey='';
 items.splice(pieces.length);
 cards.splice(pieces.length).forEach(b=>b.remove());
 for(const a of list){
  const m=[Array.from(a.name).slice(0,5).join(''),a.name,spots[a.slot]+' · '+(a.fit?'Nano Banana 3 拆层':'快速试戴')+' · 我的手饰',a.x*840/frame[0],a.y*362/frame[1]];
  const b=makeCard(m,items.length);
  b.className='mine';
  const miniature=crop(a.tile,undefined,230);miniature.setAttribute('aria-hidden','true');
  b.firstElementChild.append(miniature);
  items.push(m);cards.push(b);
 }

 $('jAdd').after(...cards.slice(pieces.length));
 picked.clear();
 for(const key of ids){
  const i=items.findIndex((_,n)=>stable(n)===key);
  if(i!==-1)putOn(i);
 }
 if(reason==='load'){
  const last=[...picked].at(-1);
  if(!interacted&&last!==undefined&&own(last))setFocus(last);
  else if(!items[focus])setFocus(-1);
  sync(false,false);return;
 }
 detail=false;zoom=1;
 const active=items.findIndex((_,i)=>stable(i)===id);
 if(active>=0){
  if(reason==='add'||ids.includes(id))putOn(active);
  setFocus(active);
  if(kind!=='all')kind=isWrist(active)?'bracelet':'ring';
 }else setFocus([...picked].at(-1)??-1);
 if(query.has('look')){
  query.delete('look');const q=query.toString();history.replaceState(null,'',location.pathname+(q?'?'+q:''));
 }
 $('rail').scrollLeft=0;sync(true);
}
let interacted=false;
function setFocus(i){
 focus=i;
 if(focus>=0)centre=items[focus][3]
}
function toggle(i){
 if(picked.has(i)){picked.delete(i);if(!detail)setFocus([...picked].at(-1)??-1)}
 else{putOn(i);setFocus(i)}
 sync()
}
function sync(animate=false,persist=true){
 if(persist){
  interacted=true;
  save('jewels',[...picked].map(stable));
  save('night',night);
 }
 document.body.classList.toggle('night',night);
 document.body.classList.toggle('closeup',detail);
 document.body.classList.toggle('magnified',zoom!==1);
 $('light').setAttribute('aria-label',night?'切换到日光':'切换到夜景');
 $('zoom').setAttribute('aria-label',zoom===1?'放大查看':'恢复全景');
 $('panel').hidden=detail;$('detail').hidden=!detail;
 $('count').textContent='已佩戴 '+picked.size+' 件';
 $('focusName').textContent=focus<0?(picked.size===pieces.length?'全套叠戴':'自由叠戴'):items[focus][1];
 $('inspect').hidden=focus<0;
 $('caption').textContent=picked.size?'轻点手上的饰品查看细节':'点选下方饰品，自由叠戴';
 $('toggleAll').textContent=picked.size?'全部取下':'全部试戴';
 document.querySelectorAll('[data-kind]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.kind===kind));
 cards.forEach((b,i)=>{b.hidden=kind!=='all'&&(kind==='bracelet'?!isWrist(i):isWrist(i));b.setAttribute('aria-pressed',picked.has(i))});
 if(detail){
   $('detailTitle').textContent=items[focus][1];$('sub').textContent=items[focus][2];
   $('wear').textContent=picked.has(focus)?'从搭配中取下':'加入搭配';
   $('pager').textContent=digits(focus+1)+' / '+digits(items.length);
   $('jEdit').hidden=!own(focus);
 }
 updateScene(animate)
}
function showDetail(i){detail=true;setFocus(i);sync(true)}
function leaveDetail(){detail=false;if(!picked.has(focus))setFocus([...picked].at(-1)??-1);sync(true)}
$('inspect').onclick=()=>showDetail(focus);
$('out').onclick=leaveDetail;
$('previous').onclick=()=>showDetail((focus+items.length-1)%items.length);
$('next').onclick=()=>showDetail((focus+1)%items.length);
$('wear').onclick=()=>{toggle(focus);leaveDetail()};
$('light').onclick=()=>{night=!night;sync();tip(night?'夜景':'日光')};
$('toggleAll').onclick=()=>{
 if(picked.size)picked.clear();
 else{
  fullLook.forEach(putOn);
  for(let i=items.length-1;i>=pieces.length;i--)putOn(i);
 }
 setFocus([...picked].at(-1)??-1);
 zoom=1;sync(true);
};
document.querySelectorAll('[data-kind]').forEach(b=>b.onclick=()=>{
 kind=b.dataset.kind;$('rail').scrollLeft=0;sync();
});
$('zoom').onclick=()=>{zoom=zoom===1?2.1:1;centre=focus<0?415:items[focus][3];sync(true)};
let moved=false;
stage.addEventListener('pointerdown',e=>{
 moved=false;if(!e.isPrimary||e.target.closest('.tools'))return;
 pan={id:e.pointerId,x:e.clientX,c:centre}
});
stage.addEventListener('pointermove',e=>{
 if(!pan||pan.id!==e.pointerId)return;
 const dx=e.clientX-pan.x;
 if(Math.abs(dx)>7)moved=true;
 if(!detail&&zoom!==1&&moved){centre=Math.max(150,Math.min(690,pan.c-dx/view.s));updateScene()}
});
window.addEventListener('pointerup',e=>{
 if(!pan||e.pointerId!==pan.id)return;
 let d=e.clientX-pan.x;pan=null;
 if(detail&&Math.abs(d)>50)showDetail((focus+(d<0?1:items.length-1))%items.length)
});
stage.addEventListener('pointercancel',()=>pan=null);
document.addEventListener('keydown',e=>{if($('ai').open||!detail)return;if(e.key==='Escape')leaveDetail();if(e.key==='ArrowLeft')$('previous').click();if(e.key==='ArrowRight')$('next').click()});
new ResizeObserver(()=>{if(bank){cancelAnimationFrame(raf);view=layout();render(view,true)}}).observe(stage);
const asBlob=(c,type='image/jpeg',quality=.96)=>new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error('图片处理失败，请重试')),type,quality));
const exportSheet=$('exportSheet'),exportPhoto=$('exportPhoto'),exportLink=$('exportLink');
let exportURL='',exportNumber=0;
$('exportClose').onclick=()=>exportSheet.close();
exportSheet.onclick=e=>{if(e.target===exportSheet)exportSheet.close()};
exportSheet.onclose=()=>{
 exportNumber++;
 if(exportURL)URL.revokeObjectURL(exportURL);
 exportURL='';
 exportPhoto.removeAttribute('src');exportLink.removeAttribute('href');
 exportPhoto.hidden=exportLink.hidden=true;
};
$('save').onclick=async()=>{
 if(!scene||exportSheet.open)return;
 const id=++exportNumber,{width,height}=scene;
 $('exportInfo').textContent=width+' × '+height+'  ·  '+(night?'夜景':'日光')+'  ·  已佩戴 '+picked.size+' 件';
 $('exportStatus').textContent='正在准备高清原图…';
 exportSheet.showModal();
 try{
  const result=await asBlob(scene,'image/png');
  if(id!==exportNumber||!exportSheet.open)return;
  exportURL=URL.createObjectURL(result);
  exportPhoto.src=exportLink.href=exportURL;
  exportLink.download='DAIJIAN-'+width+'x'+height+'-'+Date.now()+'.png';
  exportLink.hidden=false;
  await exportPhoto.decode();
  if(id!==exportNumber)return;
  exportPhoto.hidden=false;
  $('exportStatus').textContent='可长按图片保存，也可以下载原图。'
 }catch{
  if(id===exportNumber)$('exportStatus').textContent=exportURL?'预览暂时不可用，可以直接下载原图。':'图片处理失败，请关闭后重试。'
 }
};
sync(false,false);
function install(next,id){
 const prev=bank;
 bank=next;edition=id;base=null;sceneKey='';
 cards.forEach((card,i)=>{
   if(own(i))return;
   const img=bank.icon(i);img.setAttribute('aria-hidden','true');
   card.querySelector('.tile').replaceChildren(img)
 });
 updateScene();
 prev?.dispose();
 $('save').disabled=false;
 $('quality').textContent=bank.split?'Nano 图层':bank.w>=3840?'4K 本地图层':'本地图层';
 $('quality').setAttribute('aria-label',$('quality').textContent+'，管理 Nano Banana 3 拆层');
}
const localImages=()=>Promise.all(['hand.webp','stack-3104.jpg'].map(n=>loadImage('../assets/studio/'+n)));
let loading=false;
async function loadEdition(){
 if(loading)return;
 loading=true;
 const label=$('quality').textContent;
 try{
  const state=await layersAPI();
  if(state.active){
   const id=versionOf(state.groups);
   if(id!==edition){
    const layers=await loadLayers(state.groups,n=>{$('quality').textContent='载入 '+(n+1)+'/13'});
    install(layers,id);
   }
   return;
  }
  if(bank?.split)install(createWardrobe(...await localImages()),'local');
  if(edition==='masters'||query.get('look')==='full')return;
  const res=await service('/api/masters',{cache:'no-store'});
  if(!res.ok)return;
  const masters=await res.json(),names=['hand','stack'];
  if(!names.every(n=>masters[n].state==='ready'))return;
  const images=await Promise.all(names.map(async n=>{
    const url=await masterURL(n);
    try{return await loadImage(url)}finally{URL.revokeObjectURL(url)}
  }));
  if(images.every((im,i)=>im.naturalWidth>=3840&&im.naturalWidth===masters[names[i]].width&&im.naturalHeight===masters[names[i]].height))
   install(createWardrobe(...images),'masters');
 }catch{
  if($('quality').textContent.startsWith('载入')){
   $('quality').textContent=bank?.split?label:'本地图层';
   tip('Nano 图层未载入，已保留当前预览')
  }
 }finally{loading=false}
}
window.addEventListener('pageshow',e=>{if(e.persisted)loadEdition()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)loadEdition()});
const firstLoad=localImages().then(images=>{
 if(!bank)install(createWardrobe(...images),'local')
}).catch(()=>{if(!bank)tip('手模加载失败，请刷新页面')}).finally(loadEdition);
initJewels({
 change:changeCustom,base:()=>bank?.paint([]),category:()=>kind,tip,firstLoad,
 resume:query.get('resume')==='1',
 onEdit(fn){$('jEdit').onclick=()=>{if(own(focus))fn(own(focus))}}
});
const ai=$('ai'),generate=$('generate'),token=$('token'),note=$('status');
let mode='hand',mine=null,pending=false,result=false,handUpload=0;
let task='';try{task=sessionStorage.getItem('daijian.task')||''}catch{}
const returnMessage='已有试戴任务，继续查询不会重复提交。';
function updateAI(){
 $('myMode').setAttribute('aria-pressed',mode==='hand');$('polishMode').setAttribute('aria-pressed',mode==='mask');
 $('picker').parentElement.hidden=mode!=='hand';
 $('inputs').hidden=result;$('rendered').hidden=!result;
 $('consent').textContent=mode==='hand'?'点击生成后，手照与搭配图会发送至 Kie.ai，并消耗你的账户额度。请只使用有权上传的照片。':'仅精修选中饰品的区域。搭配图和黑白蒙版将发送至 Kie.ai，消耗你的账户额度。';
 generate.textContent=pending?'正在生成…':result?'返回试戴':task?'继续查询':mode==='hand'?'生成试戴图':'精修搭配图';
 generate.disabled=pending;
 for(const id of ['photo','myMode','polishMode'])$(id).disabled=pending||Boolean(task);
 token.disabled=pending; $('resetTask').hidden=!task||pending||result;
}
$('personal').onclick=()=>{
 if(!picked.size&&!task&&!result){tip('请先选一件手饰');return}
 if(!bank)return;
 if(!pending&&!result){
  const ref=canvas(840,362);
  ref.getContext('2d').drawImage(scene,0,0,840,362);
  $('ref').src=ref.toDataURL('image/jpeg',.94);
  $('num').textContent='已选 '+picked.size+' 件';
  $('lastLook').textContent=[...picked].sort().map(i=>items[i][0]).join(' · ');
  note.textContent=task?returnMessage:'';
 }
 updateAI();ai.showModal();ai.scrollTop=0;
};
ai.querySelector('[data-close]').onclick=()=>ai.close();
ai.addEventListener('click',e=>{if(e.target===ai)ai.close()});
$('myMode').onclick=()=>{mode='hand';note.textContent='';updateAI()};
$('polishMode').onclick=()=>{mode='mask';note.textContent='';updateAI()};
$('photo').onchange=async e=>{
 const file=e.target.files[0];if(!file)return;
 const serial=++handUpload;
 e.target.value='';mine=null;$('original').hidden=true;
 const src=URL.createObjectURL(file);
 try{
  note.textContent='正在处理手照…';
  const img=await loadImage(src),s=Math.min(1,1800/Math.max(img.width,img.height));
  const out=canvas(Math.round(img.width*s),Math.round(img.height*s));
  const c=out.getContext('2d');c.fillStyle='#fff';c.fillRect(0,0,out.width,out.height);c.drawImage(img,0,0,out.width,out.height);
  const data=await asBlob(out,'image/jpeg',.93);
  if(serial!==handUpload)return;
  mine=data;note.textContent='';
  $('original').src=out.toDataURL('image/jpeg',.65);$('original').hidden=false;
  $('uploadLabel').textContent='轻点更换手照'
 }catch{if(serial===handUpload)note.textContent='无法读取照片，请选择 JPG、PNG 或 WebP 文件。'}
 finally{URL.revokeObjectURL(src)}
};
async function api(data){
 if(!$('tokenRow').hidden)data.set('key',token.value.trim());
 const res=await service('/api/try-on',{method:'POST',headers:{'X-Hamido':'studio'},body:data});
 if(!res.headers.get('content-type')?.includes('json'))throw Error('无法读取试戴结果，请稍后再试。');
 const body=await res.json();
 if(!res.ok)throw Error(body.error||'暂时无法处理，请稍后再试。');
 return body
}
function clearTask(){task='';try{sessionStorage.removeItem('daijian.task')}catch{}}
$('resetTask').onclick=()=>{clearTask();note.textContent='已移除查询记录，Kie 上的任务可能仍在执行。';updateAI()}
generate.onclick=async()=>{
 if(pending)return;
 if(result){result=false;ai.close();note.textContent='';updateAI();return}
 if(!task&&mode==='hand'&&!mine){note.textContent='请上传一张露出手腕与手指的照片。';return}
 if(!$('tokenRow').hidden&&token.value.trim().length<8){note.textContent='请先填写 Kie API Key。';token.focus();return}
 pending=true;updateAI();
 try{
  if(!task){
   const snapshot=[...picked].sort(),look=canvas(Math.min(2100,scene.width),Math.round(Math.min(2100,scene.width)*362/840));
   look.getContext('2d').drawImage(scene,0,0,look.width,look.height);
   const data=new FormData();
   data.set('op','create');data.set('ids',snapshot.map(tagged).join(','));data.set('mode',mode);
   data.set('target',mode==='hand'?mine:await asBlob(look),'source.jpg');
   if(mode==='hand')data.set('reference',await asBlob(look),'jewels.jpg');
   else {
    const mask=polishMask(snapshot.filter(i=>!own(i)),look.width,look.height);
    photoMask(mask,snapshot.map(own).filter(Boolean),look.width,look.height);
    data.set('reference',await asBlob(mask,'image/png'),'areas.png');
   }
   note.textContent='正在上传参考图并提交试戴任务…';
   const res=await api(data);
   task=res.task;try{sessionStorage.setItem('daijian.task',task)}catch{}
  }
  note.textContent='试戴任务已提交，正在排队…';
  for(let i=0;i<68;i++){
   await new Promise(done=>setTimeout(done,Math.min(2200+i*550,8000)));
   const data=new FormData();data.set('op','status');data.set('task',task);
   const res=await api(data);
   if(res.state==='success'){
    result=true;clearTask();$('finalPic').src=res.url;$('openResult').href=res.url;note.textContent='试戴图已生成，请及时保存。';
    if(!ai.open)tip('试戴图已生成，点「用我的手试戴」查看');
    return;
   }
   if(res.state==='fail'){clearTask();throw Error(res.error)}
   note.textContent=res.state==='generating'?'Nano Banana 3 正在生成试戴图…':'试戴任务排队中…';
  }
  note.textContent=returnMessage
 }catch(e){
  note.textContent=e instanceof TypeError?'网络暂时不可用，请稍后重试。':e.message;
  if(task)note.textContent+=' 可继续查询，无需再次生成。'
 }finally{pending=false;updateAI()}
};
service('/api/try-on').then(res=>res.ok?res.json():null).then(d=>{$('tokenRow').hidden=Boolean(d?.configured)}).catch(()=>{});

window.addEventListener('pagehide',()=>{token.value=''})

import {clamp,detect,crop} from './jewel-image.js';

export function photoPicker(canvas,choices,method,onPick,kind='手饰'){
 let im,regions=[],pick=0,grab,clean=0,badges=[];
 const g=canvas.getContext('2d');
 const draw=()=>{
  const w=canvas.width,h=canvas.height;
  const r=regions[pick];if(!im||!r)return;
  g.clearRect(0,0,w,h);g.drawImage(im,0,0,w,h);g.save();
  const scale=w/(canvas.getBoundingClientRect().width||300);
  g.beginPath();g.rect(0,0,w,h);g.rect(r.x*w,r.y*h,r.w*w,r.h*h);
  g.fillStyle='rgba(25,15,11,.44)';g.fill('evenodd');
  g.strokeStyle='#fffdf6';g.lineWidth=scale*1.6;
  g.shadowColor='#241e17';g.shadowBlur=scale*2;
  g.strokeRect(r.x*w,r.y*h,r.w*w,r.h*h);
  g.lineWidth=scale*4;g.lineCap='round';
  for(const dx of [0,1])for(const dy of [0,1]){
   const x=(r.x+dx*r.w)*w,y=(r.y+dy*r.h)*h;
   const arm=Math.min(13*scale,r.w*w*.28,r.h*h*.28);
   g.beginPath();g.moveTo(x+(dx?-arm:arm),y);g.lineTo(x,y);g.lineTo(x,y+(dy?-arm:arm));g.stroke();
  }
  badges=[];
  if(regions.length>1)regions.forEach((a,i)=>{
   const cx=clamp(a.x*w+13*scale,12*scale,w-12*scale),cy=clamp(a.y*h+13*scale,12*scale,h-12*scale);
   badges.push([cx/w,cy/h]);
   g.beginPath();g.arc(cx,cy,10*scale,0,2*Math.PI);
   g.fillStyle=i===pick?'#fff7ee':'#39271f';g.fill();
   g.fillStyle=i===pick?'#39271f':'white';g.font='bold '+(12*scale)+'px sans-serif';g.textBaseline='middle';g.textAlign='center';g.fillText(i+1,cx,cy);
  });
  g.restore();
 };
 function select(i){
  pick=i;
  for(const [j,b] of [...choices.children].entries())b.setAttribute('aria-pressed',j===i);
  draw();onPick(regions[i]);
 }
 function set(list,ai=false){
  regions=list;
  method.textContent=ai?'AI 找到 '+list.length+' 件'+kind:list.length>1?'轻点选择其中一件':'框选一件'+kind;
  choices.replaceChildren();
  if(list.length>1)list.forEach((r,i)=>{
   const btn=document.createElement('button');
   btn.textContent=(i+1)+' · '+(r.name||'饰品');
   btn.onclick=()=>select(i);choices.append(btn);
  });
  select(0);
 }
 function load(image){
  im=image;
  const thumb=crop(im,undefined,1150);
  canvas.width=thumb.width;canvas.height=thumb.height;
  const result=detect(im);clean=result.clean;
  set(result.boxes);
 }
 const pos=e=>{
  const b=canvas.getBoundingClientRect();
  return {x:clamp((e.clientX-b.left)/b.width),y:clamp((e.clientY-b.top)/b.height),u:22/b.width,v:22/b.height}
 };
 canvas.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0||!im)return;
  const {x,y,u,v}=pos(e);
  const hitNumber=badges.findIndex(([a,b],i)=>i!==pick&&Math.hypot((a-x)/u,(b-y)/v)<.65);
  if(hitNumber>=0){select(hitNumber);return}
  const r=regions[pick],ax=Math.abs(x-r.x),bx=Math.abs(x-r.x-r.w),ay=Math.abs(y-r.y),by=Math.abs(y-r.y-r.h);
  const corner=Math.min(ax,bx)<u&&Math.min(ay,by)<v;
  const inside=a=>a.x<=x&&a.x+a.w>=x&&a.y<=y&&a.y+a.h>=y;
  const hit=regions.findIndex((a,i)=>i!==pick&&inside(a));
  if(hit>=0&&!inside(r)&&!corner){select(hit);return}
  grab={...pos(e),r:{...r},mode:corner?'resize':inside(r)&&r.w*r.h<.98?'move':'new',left:ax<bx,top:ay<by};
  canvas.setPointerCapture(e.pointerId);
 };
 canvas.onpointermove=e=>{
  if(!grab||!e.isPrimary)return;
  const {x,y}=pos(e),a=regions[pick],{mode,left,top,r}=grab;
  if(!grab.moved&&Math.hypot(x-grab.x,y-grab.y)<.009)return;
  grab.moved=true;
  if(mode==='move'){
   a.x=clamp(r.x+x-grab.x,0,1-r.w);a.y=clamp(r.y+y-grab.y,0,1-r.h);
  }else{
   const x0=mode==='new'?grab.x:r.x+(left?r.w:0),y0=mode==='new'?grab.y:r.y+(top?r.h:0);
   a.w=Math.max(.015,Math.abs(x0-x));a.h=Math.max(.015,Math.abs(y0-y));
   a.x=Math.min(x0,x,1-a.w);a.y=Math.min(y0,y,1-a.h);
  }
  draw();
 };
 canvas.onlostpointercapture=()=>{grab=null};
 return {load,draw,scan:list=>set(list,true),reset(){set([{x:0,y:0,w:1,h:1}])},
  get image(){return im},get box(){return regions[pick]},get clean(){return clean},
  clear(){im=null;regions=[];canvas.width=1;canvas.height=1;grab=null}};
}

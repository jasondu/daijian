import {pieces,frame} from './pieces.js';
export const [W,H]=frame;
export const spots={0:'腕位一',1:'腕位二',2:'腕位三',3:'腕位四',4:'小指',5:'无名指',7:'中指',9:'食指'};
export const fingers=[9,7,5,4],wrists=[0,1,2,3];
export const clamp=(x,min=0,max=1)=>Math.max(min,Math.min(max,x));
export function canvas(w,h){
 const c=document.createElement('canvas');c.width=Math.max(1,Math.round(w));c.height=Math.max(1,Math.round(h));return c;
}
export const blob=(c,type='image/png')=>new Promise((done,fail)=>c.toBlob(b=>b?done(b):fail(Error('图片处理失败，请换一张照片。')),type,.95));
export async function decode(file){
 const url=URL.createObjectURL(file),im=new Image();
 try{im.src=url;await im.decode();return im}
 catch{throw Error('无法读取图片。请使用清晰的 JPG、PNG 或截图。')}
 finally{URL.revokeObjectURL(url)}
}
export function crop(im,r={x:0,y:0,w:1,h:1},limit=2000,opaque=false){
 const w=im.naturalWidth||im.width,h=im.naturalHeight||im.height;
 const s=Math.min(1,limit/Math.max(w*r.w,h*r.h));
 const out=canvas(w*r.w*s,h*r.h*s),g=out.getContext('2d');
 if(opaque){g.fillStyle='white';g.fillRect(0,0,out.width,out.height)}
 g.imageSmoothingQuality='high';
 g.drawImage(im,r.x*w,r.y*h,r.w*w,r.h*h,0,0,out.width,out.height);return out;
}
// Flat product backgrounds: estimate border color by median, then find
// connected foreground regions. Complex shots can use manual boxes or AI.
function border(bytes,w,h){
 const values=[[],[],[],[]];
 const sample=i=>values.forEach((a,k)=>a.push(bytes[i*4+k]));
 for(let x=0;x<w;x+=Math.max(1,Math.floor(w/55))){sample(x);sample((h-1)*w+x)}
 for(let y=0;y<h;y+=Math.max(1,Math.floor(h/55))){sample(y*w);sample((y+1)*w-1)}
 const med=values.map(a=>[...a].sort((a,b)=>a-b)[a.length>>1]);
 const flat=values[0].filter((_,i)=>values[3][i]<25||[0,1,2].every(k=>Math.abs(values[k][i]-med[k])<27)).length/values[0].length;
 return {med,flat};
}
const distance=(d,j,b)=>Math.max(Math.abs(d[j]-b[0]),Math.abs(d[j+1]-b[1]),Math.abs(d[j+2]-b[2]));
export function detect(im){
 const c=crop(im,undefined,320),w=c.width,h=c.height;
 const d=c.getContext('2d').getImageData(0,0,w,h).data;
 const {med,flat}=border(d,w,h);
 const full=[{x:0,y:0,w:1,h:1}];
 if(flat<.77)return {boxes:full,clean:0};
 const a=new Uint8Array(w*h);
 for(let k=0;k<a.length;k++)if(d[k*4+3]>85&&(med[3]<40||distance(d,k*4,med)>32))a[k]=1;
 const list=[];
 for(let k=0;k<a.length;k++){
  if(!a[k])continue;
  const q=[k];a[k]=0;let x=w,y=h,r=0,b=0;
  for(let i=0;i<q.length;i++){
   const u=q[i]%w,v=Math.floor(q[i]/w);
   x=Math.min(x,u);y=Math.min(y,v);r=Math.max(r,u);b=Math.max(b,v);
   for(let j=Math.max(v-2,0);j<=Math.min(h-1,v+2);j++)
    for(let l=Math.max(u-2,0);l<=Math.min(w-1,u+2);l++){
     if(a[j*w+l]){q.push(j*w+l);a[j*w+l]=0}
    }
  }
  if(q.length<w*h*.002||r-x<w*.025||b-y<h*.04)continue;
  list.push({x:Math.max(0,x-5)/w,y:Math.max(0,y-5)/h,w:(Math.min(w,r+6)-Math.max(0,x-5))/w,h:(Math.min(h,b+6)-Math.max(0,y-5))/h,size:q.length});
 }
 const ordered=list.sort((a,b)=>b.size-a.size).filter((a,i,arr)=>a.size>=arr[0].size*.09&&
   !arr.slice(0,i).some(b=>a.x>=b.x&&a.y>=b.y&&a.x+a.w<=b.x+b.w&&a.y+a.h<=b.y+b.h));
 const boxes=ordered.length&&ordered.length<=12?ordered.sort((a,b)=>Math.abs(a.y-b.y)<.07?a.x-b.x:a.y-b.y):full;
 return {boxes,clean:med[3]<40?0:23};
}
export function trim(c){
 const {width:w,height:h}=c,g=c.getContext('2d'),d=g.getImageData(0,0,w,h).data;
 let l=w,t=h,r=-1,b=-1,ink=0;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const alpha=d[(y*w+x)*4+3];
  if(alpha<24)continue;
  ink+=alpha/255;l=Math.min(l,x);t=Math.min(t,y);r=Math.max(r,x);b=Math.max(b,y);
 }
 if(r-l<1||b-t<1||ink<5)throw Error('未找到清晰的饰品，请重新框选或调低去底强度。');
 const out=canvas(r-l+1,b-t+1);
 out.getContext('2d').drawImage(c,-l,-t);
 return {out,l,t,ink};
}
// For occupied backgrounds use the color of the closest border sample
// instead of a single flat swatch. The user can refine or erase leftovers.
function borderDistance(d,w,h){
 const samples=new Map();
 const read=j=>{
  const r=d[j],g=d[j+1],b=d[j+2],k=((r>>4)<<8)|((g>>4)<<4)|(b>>4);
  if(!samples.has(k))samples.set(k,[r,g,b,0]);
  samples.get(k)[3]++;
 };
 for(let x=0;x<w;x++){read(x*4);read(((h-1)*w+x)*4)}
 for(let y=1;y<h-1;y++){read(y*w*4);read(((y+1)*w-1)*4)}
 const palette=[...samples.values()].sort((a,b)=>b[3]-a[3]).slice(0,18);
 const cache=new Int16Array(32768).fill(-1);
 return j=>{
  const k=((d[j]>>3)<<10)|((d[j+1]>>3)<<5)|(d[j+2]>>3);
  if(cache[k]===-1){
   let n=255;
   for(const color of palette)n=Math.min(n,distance(d,j,color));
   cache[k]=n;
  }
  return cache[k];
 };
}
export function cutLocal(im,box,level){
 const c=crop(im,box,1350),g=c.getContext('2d',{willReadFrequently:true});
 const w=c.width,h=c.height,a=g.getImageData(0,0,w,h),d=a.data,{med,flat}=border(d,w,h);
 if(level&&med[3]>40){
  const diff=flat>.78?j=>distance(d,j,med):borderDistance(d,w,h);
  for(let j=0;j<d.length;j+=4)d[j+3]*=clamp((diff(j)-level*.7)/Math.max(8,level*.6));
  g.putImageData(a,0,0);
 }
 return trim(c).out;
}
export function fitLocal(c,slot){
 const [x,y,w,h]=pieces[slot].box;
 const wide=c.width>1.35*c.height;
 const ratio=Math.min(c.height,c.width)/Math.max(c.height,c.width);
 const depth=slot<4?.22:.41;
 const width=h*Math.min(depth,ratio);
 return {slot,x:x+w*.5,y:y+h*.5,w:wide?h:width,h:wide?width:h,angle:(wide?90:0)+(slot<4?6:12)};
}
export function place(g,a,mask=false){
 g.save();g.translate(a.x,a.y);g.rotate(a.angle*Math.PI/180);
 if(!a.fit&&!mask){
  const k=a.slot<4?1:.55;
  g.shadowColor='rgba(60,16,1,.52)';g.shadowOffsetX=-7*k;g.shadowOffsetY=4*k;g.shadowBlur=9*k;
 }
 g.drawImage(a.tile,-a.w/2,-a.h/2,a.w,a.h);g.restore();
}
export function areaMask(slot){
 const c=canvas(W,H),g=c.getContext('2d');
 g.fillRect(0,0,W,H);g.fillStyle='white';
 const [x,y,w,h]=pieces[slot].box,dx=slot<4?52:35,dy=slot<4?40:25;
 g.fillRect(x-dx,y-dy,w+2*dx,h+2*dy);return c;
}
export function photoMask(original,selected,w,h){
 const layer=canvas(w,h),ctx=layer.getContext('2d');
 ctx.scale(w/W,h/H);
 for(const a of selected)place(ctx,a,true);
 ctx.globalCompositeOperation='source-in';ctx.fillStyle='#fff';ctx.fillRect(0,0,W,H);
 const g=original.getContext('2d');
 g.save();g.shadowColor='white';g.shadowBlur=7;g.drawImage(layer,0,0);g.restore();return original;
}
// The generated background never enters the preview. Read one photo at a
// time and keep only the translucent contact shadow + metal at native scale.
export async function cutGenerated(job,fetchLayer){
 const [x,y,w,h]=pieces[job.slot].box;
 const margin=job.slot<4?112:78;
 const l=x-margin,t=y-margin,bw=w+margin*2,bh=h+margin*2;
 let tile,sx,sy;
 for(const key of ['shadow','metal']){
  const im=await fetchLayer(key);
  try{
   const iw=im.naturalWidth||im.width,ih=im.naturalHeight||im.height;
   if(iw<3840||Math.abs(iw/ih/(W/H)-1)>.032)throw Error('图层画幅不匹配。');
   if(!tile){sx=iw/W;sy=ih/H;tile=canvas(bw*sx,bh*sy)}
   const sample=crop(im,undefined,640),sw=sample.width,sh=sample.height;
   const d=sample.getContext('2d').getImageData(0,0,sw,sh).data;
   let total=0,near=0,cx=0,cy=0;
   for(let i=0;i<d.length;i+=4){
    const a=d[i+3]/255;if(a<.08)continue;
    const u=(i/4%sw)*W/sw,v=Math.floor(i/4/sw)*H/sh;
    total+=a;cx+=a*u;cy+=a*v;
    if(u>=l&&v>=t&&u<l+bw&&v<t+bh)near+=a;
   }
   const ink=total*W*H/(sw*sh*w*h);
   if(key==='shadow'&&(!total||near/total<.9||ink>.8))continue;
   if(key==='metal'&&(!total||near/total<.95||ink<.012||ink>1.75||
     Math.abs(cx/total-(x+w/2))>w*.8||Math.abs(cy/total-(y+h/2))>h*.56))
    throw Error('AI 返回的饰品位置或透明度异常，未加入搭配。可移除任务后重新框选。');
   tile.getContext('2d').drawImage(im,-l*sx,-t*sy,sx*W,sy*H);
  }finally{im.close?.()}
 }
 const {out,l:dx,t:dy}=trim(tile);
 return {id:job.id,slot:job.slot,fit:true,name:job.name,tile:out,angle:0,w:out.width/sx,h:out.height/sy,
         x:l+(dx+out.width/2)/sx,y:t+(dy+out.height/2)/sy};
}

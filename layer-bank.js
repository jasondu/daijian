import {service} from './services.js';
import {pieces,frame} from './pieces.js';
import {layerBank} from './wardrobe.js?v=split1';

export const sets={base:['background','shadow','hand'],wrist:['piece0','piece1','piece2','piece3','piece4'],rings:['piece5','piece6','piece7','piece8','piece9']};
export const groupNames=Object.keys(sets);
export const versionOf=groups=>groupNames.map(n=>groups[n].revision).join('.');
export const allReady=groups=>groupNames.every(n=>groups[n].state==='ready');
const make=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
const [W,H]=frame;

export async function api(data){
 const init={cache:'no-store'};
 if(data){
  const form=new FormData();
  for(const [k,v] of Object.entries(data))form.set(k,v);
  Object.assign(init,{method:'POST',body:form,headers:{'X-Hamido':'layers'}});
 }
 const res=await service('/api/layers',init);
 const result=await res.json().catch(()=>null);
 if(!res.ok||!result){
  const err=Error(result?.error||'图层服务暂时不可用，请刷新查看进度。');
  err.status=res.status;
  throw err;
 }
 return result;
}

// Check actual pixels rather than trusting the filename or merely having RGBA.
// Work at a small scale and free each full-size bitmap before decoding the next.
export function checkLayer(key,source){
 const w=776,h=Math.round(H/4);
 const c=make(w,h),g=c.getContext('2d',{willReadFrequently:true});
 g.imageSmoothingQuality='high';g.drawImage(source,0,0,w,h);
 const d=g.getImageData(0,0,w,h).data;
 c.width=c.height=1;
 const index=key.startsWith('piece')?Number(key.slice(5)):null;
 const box=index===null?null:pieces[index].box;
 const alpha=(x,y)=>d[4*(Math.floor(y*h/H)*w+Math.floor(x*w/W))+3];
 let pixels=0,ink=0,inside=0,weightedX=0,weightedY=0;
 let left=W,top=H,right=0,bottom=0;
 for(let j=0;j<w*h;j++){
  const a=d[j*4+3];
  if(a<(key==='shadow'?6:40))continue;
  const x=(j%w+.5)*W/w,y=(Math.floor(j/w)+.5)*H/h;
  pixels++;ink+=a;weightedX+=x*a;weightedY+=y*a;
  if(box){
   const [l,t,bw,bh]=box;
   if(x>=l-26&&x<=l+bw+26&&y>=t-26&&y<=t+bh+26){
    inside+=a;
    left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x);bottom=Math.max(bottom,y);
   }
  }
 }
 const fraction=pixels/(w*h);
 if(key==='background'){
  if(ink/(w*h*255)<.985)throw Error('背景有缺口');
 }else if(key==='shadow'){
  if(!pixels||fraction>.35||weightedY/ink<850)throw Error('手影为空或位置异常');
 }else if(key==='hand'){
  if(fraction<.18||fraction>.54||alpha(280,850)<190||alpha(1430,822)<190||alpha(2370,540)<150||alpha(990,250)>30)
    throw Error('裸手轮廓或透明度异常');
 }else{
  const [x,y,bw,bh]=box;
  const [cx,cy]=pieces[index].center;
  const fill=ink*W*H/(255*w*h*bw*bh);
  if(!ink||inside/ink<.91||fill<.02||fill>.8||Math.abs(weightedX/ink-cx)>bw*.49||
     Math.abs(weightedY/ink-cy)>bh*.52||bottom-top<bh*.39||right-left<bw*.22)
    throw Error(pieces[index].title[1]+' 为空、位置偏移或混入其他内容');
  // Trim transparent margins only. Never paste rectangular image patches.
  return [left-24,top-24,right-left+48,bottom-top+48];
 }
}
async function decode(blob){
 if(typeof createImageBitmap==='function'){
  try{return await createImageBitmap(blob)}catch{}
 }
 const url=URL.createObjectURL(blob);
 try{const im=new Image();im.src=url;await im.decode();return im}finally{URL.revokeObjectURL(url)}
}
export async function loadLayers(groups,update=()=>{}){
 if(!allReady(groups))throw Error('还有图层未完成');
 const w=4096,h=Math.round(w*H/W),base={},tiles=[];
 let n=0;
 try{
  for(const group of groupNames){
   const meta=groups[group];
   for(const key of sets[group]){
    update(n++,group,key);
    const response=await service('/api/layers?image='+key+'&v='+encodeURIComponent(meta.revision));
    if(!response.ok)throw Error('图层读取失败，请重试。');
    const image=await decode(await response.blob());
    try{
     const iw=image.naturalWidth||image.width,ih=image.naturalHeight||image.height;
     if(iw!==meta.width||ih!==meta.height)throw Error('图层尺寸校验失败');
     let crop;
     try{crop=checkLayer(key,image)}catch(e){e.group=group;throw e}
     if(crop){
      const [x,y,bw,bh]=crop;
      const left=Math.floor(x*w/W),top=Math.floor(y*h/H);
      const tile=make(Math.ceil(bw*w/W)+1,Math.ceil(bh*h/H)+1);
      const g=tile.getContext('2d');
      g.imageSmoothingQuality='high';g.drawImage(image,-left,-top,w,h);
      tiles[Number(key.slice(5))]=[tile,left,top];
     }else{
      const c=make(w,h),g=c.getContext('2d');
      g.imageSmoothingQuality='high';g.drawImage(image,0,0,w,h);
      base[key]=c;
     }
    }finally{image.close?.()}
   }
  }
  return layerBank(w,h,base,tiles);
 }catch(error){
  for(const c of [...Object.values(base),...tiles.filter(Boolean).map(t=>t[0])])c.width=c.height=1;
  throw error;
 }
}

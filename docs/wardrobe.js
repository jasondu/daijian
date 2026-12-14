import {pieces,frame} from './pieces.js';
const [width,height]=frame;
const make=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
const release=c=>{c.width=c.height=1};

// A single paint path for all 1,024 selections. No photo swaps on "all".
export function layerBank(w,h,base,tiles){
 function paint(ids,reuse,{background=true,shadow=true,hand=true}={}){
  const out=reuse||make(w,h);
  if(out.width!==w||out.height!==h){out.width=w;out.height=h}
  const g=out.getContext('2d');
  g.clearRect(0,0,w,h);
  if(background)g.drawImage(base.background,0,0,w,h);
  if(shadow&&base.shadow)g.drawImage(base.shadow,0,0,w,h);
  if(hand&&base.hand)g.drawImage(base.hand,0,0,w,h);
  for(const i of ids)g.drawImage(...tiles[i]);
  return out;
 }
 function icon(id){
  const [tile]=tiles[id];
  const factor=Math.min(274/tile.height,224/tile.width);
  const c=make(Math.ceil(tile.width*factor),Math.ceil(tile.height*factor));
  const g=c.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(tile,0,0,c.width,c.height);
  return c;
 }
 function dispose(){
  for(const c of Object.values(base))release(c);
  for(const [c] of tiles)release(c);
 }
 return {w,h,paint,icon,dispose,split:!!base.hand};
}

// Offline preview only. Keep the user's bare photo fixed. The reference
// contributes jewelry pixels exclusively within the traced metal edges.
export function createWardrobe(hand,photo){
 const w=photo.naturalWidth||photo.width,h=photo.naturalHeight||photo.height;
 const sx=w/width,sy=h/height;
 const background=make(w,h),ctx=background.getContext('2d');
 ctx.drawImage(hand,0,0,w,h);
 if(w===width&&h===height)wristGrain(ctx,photo);
 const tiles=pieces.map(({box:[x,y,bw,bh],outline},id)=>{
  const margin=id<4?38:19;
  const l=Math.floor((x-margin)*sx),t=Math.floor((y-margin)*sy);
  const tile=make(Math.ceil((bw+2*margin)*sx),Math.ceil((bh+2*margin)*sy));
  const isolated=make(tile.width,tile.height),c=isolated.getContext('2d');
  c.setTransform(sx,0,0,sy,-l,-t);
  c.clip(new Path2D(outline),'evenodd');
  c.drawImage(photo,0,0,width,height);
  const g=tile.getContext('2d');
  const scale=(id<4?1:.48)*sx;
  g.shadowColor='rgba(57,16,3,.4)';g.shadowBlur=13*scale;
  g.shadowOffsetX=-12*scale;g.shadowOffsetY=6*scale;
  g.drawImage(isolated,0,0);
  g.shadowColor='rgba(50,12,2,.42)';g.shadowBlur=5*scale;
  g.shadowOffsetX=-3*scale;g.shadowOffsetY=3*scale;
  g.drawImage(isolated,0,0);
  release(isolated);
  return [tile,l,t];
 });
 return layerBank(w,h,{background},tiles)
}

// Restore a little high-frequency detail from the uncovered forearm. This is
// fixed for the local preview only. No color, lighting or jewelry is copied.
function wristGrain(ctx,photo){
 const sample=make(510,406),c=sample.getContext('2d',{willReadFrequently:true});
 c.drawImage(photo,-55,-638,width,height);
 const src=c.getImageData(0,0,510,406).data;
 const a=ctx.getImageData(0,610,1380,520),d=a.data;
 const mirror=(v,n)=>Math.abs(v%(n*2)-n);
 const clamp=x=>Math.max(0,Math.min(1,x));
 for(let y=0;y<520;y++){
  for(let x=0;x<1380;x++){
   const i=(y*1380+x)*4;
   const alpha=clamp((y-17)/48)*clamp((495-y-x*.052)/55)*clamp((1380-x)/350);
   const u=6+mirror(Math.floor(x+y*.12+267),497),v=6+mirror(Math.floor(y+x*.07+382),392);
   const k=4*(v*510+u)+1;
   const delta=src[k]-(src[k-16]+src[k+16]+src[k-8160]+src[k+8160]+src[k-6132]+src[k+6132]+src[k-6108]+src[k+6108])/8;
   const grain=Math.min(15,Math.max(-15,delta))*.63*alpha;
   d[i]+=grain;d[i+1]+=grain;d[i+2]+=grain;
  }
 }
 ctx.putImageData(a,0,610);
 release(sample);
}

export function polishMask(set,w,h){
 const img=make(w,h),g=img.getContext('2d');
 g.fillRect(0,0,w,h);g.scale(w/width,h/height);
 g.fillStyle=g.strokeStyle='#fff';g.lineJoin='round';g.lineWidth=18;
 for(const i of set){
  const edge=new Path2D(pieces[i].outline);
  g.fill(edge);g.stroke(edge);
 }
 return img
}

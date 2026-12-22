// Normalized portrait coordinates survive a resize or a resumed 4K job.
export const defaultArea={x:.19,y:.29,w:.62,h:.6}
export function placement(bounds){
 if(!bounds)return {...defaultArea}
 const padX=.078,padY=.082
 const x=Math.max(0,bounds.x-padX),y=Math.max(0,bounds.y-padY)
 const w=Math.min(1,bounds.x+bounds.w+padX)-x,h=Math.min(1,bounds.y+bounds.h+padY)-y
 if(w<.19||h<.18||w*h>.68)throw Error('请将项链移回颈部并调整大小。')
 return {x,y,w,h}
}
export function validArea(r){
 return r&&[r.x,r.y,r.w,r.h].every(Number.isFinite)&&r.x>=0&&r.y>=0&&
  r.w>=.18&&r.h>=.18&&r.w*r.h<=.68&&r.x+r.w<=1.0001&&r.y+r.h<=1.0001
}
export function maskFor(area,size){
 if(!validArea(area))throw Error('项链佩戴区域无效。')
 const c=document.createElement('canvas');c.width=c.height=size
 const ctx=c.getContext('2d')
 ctx.fillRect(0,0,size,size);ctx.fillStyle='#fff'
 ctx.fillRect(area.x*size,area.y*size,area.w*size,area.h*size)
 return c
}
// Reject empty, opaque, off-target or single-speck results. The shadow may be faint.
export function alphaBounds(data,width,height,part='preview',area){
 let total=0,near=0,left=width,top=height,right=-1,bottom=-1,cx=0,cy=0
 for(let i=0;i<data.length;i+=4){
  const a=data[i+3]/255
  if(a<(part==='shadow'?.02:.08))continue
  const x=i/4%width,y=Math.floor(i/4/width),u=(x+.5)/width,v=(y+.5)/height
  if(!area||u>=area.x&&u<=area.x+area.w&&v>=area.y&&v<=area.y+area.h)near+=a
  cx+=a*u;cy+=a*v;total+=a
  left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y)
 }
 if(total<1||total>width*height*.45)throw Error('图层为空或背景不透明，请检查图层。')
 const bounds={x:left/width,y:top/height,w:(right+1-left)/width,h:(bottom+1-top)/height}
 if(area){
  const metal=part==='metal'
  if(near/total<(metal?.93:.83)||total>width*height*area.w*area.h*.55||
   (metal&&(Math.abs(cx/total-area.x-area.w/2)>area.w*.38||
    Math.abs(cy/total-area.y-area.h/2)>area.h*.46||bounds.w<area.w*.17||bounds.h<area.h*.08)))
   throw Error('AI 图层偏离所选佩戴区域或含多余背景，未加入搭配。请核对 Kie 结果。')
 }
 return bounds
}

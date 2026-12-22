import {canvas,crop,decode,blob,clamp} from '../jewel-image.js'
import {drawChain} from './chain.js'
import {alphaBounds,placement} from './placement.js'

export const size=1254
const anchorX=627,anchorY=485

// A composite is always laid out in the same square coordinate system.
export function background(g,base){
 const w=base.width,h=base.height,s=Math.min(w,h)
 g.fillStyle='#f4e6d3';g.fillRect(0,0,size,size)
 g.drawImage(base,(w-s)/2,(h-s)/2,s,s,0,0,size,size)
}

export function bounds(image,part,area){
 const c=crop(image,undefined,384)
 const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height)
 return alphaBounds(pixels.data,c.width,c.height,part,area)
}

export function stroke(g,line){
 const {width,height}=g.canvas
 g.save()
 g.globalCompositeOperation='destination-out'
 g.lineCap=g.lineJoin='round'
 g.lineWidth=line.width*width
 const [x,y]=line.points
 g.beginPath();g.moveTo(x*width,y*height)
 for(let i=2;i<line.points.length;i+=2)g.lineTo(line.points[i]*width,line.points[i+1]*height)
 if(line.points.length===2)g.lineTo(x*width+.01,y*height)
 g.stroke();g.restore()
}

export function corrected(image,lines){
 if(!lines?.length)return image
 const c=crop(image,undefined,4096),g=c.getContext('2d')
 for(const line of lines)stroke(g,line)
 return c
}

// Anchor the ends at the neck and leave the pendant section at its original scale.
// The shadow and the necklace share exactly the same displacement.
function drape(g,image,item){
 const full=!!item.layerId
 const pearls=item.style==='pearl'
 const w=full?size:pearls?506:540,h=full?size:w*image.height/image.width
 const x=full?-anchorX:-w/2,y=full?-anchorY:pearls?-56:0
 const b=full?item.bounds:{y:0,h:1}
 const start=h*b.y,end=pearls?h:start+h*b.h*.66
 const target=pearls?h*(.82+item.length*.0048):item.style?215+item.length*3.25:h*b.h+(item.length-50)*3
 const delta=clamp(target-h*b.h,-(end-start)*.65,(end-start)*1.35)
 if(Math.abs(delta)<.1){g.drawImage(image,x,y,w,h);return}
 const slice=(a,z,offset,extra=0)=>{
  if(z-a<.01)return
  g.drawImage(image,0,a/h*image.height,image.width,(z-a)/h*image.height,x,y+a+offset,w,z-a+extra)
 }
 slice(0,start,0);slice(start,end,0,delta);slice(end,h,delta)
}

function draw(g,item,source,shadow,night=false){
 g.save()
 g.translate(anchorX+item.x,anchorY+item.y)
 g.rotate(item.angle*Math.PI/180)
 g.scale(item.scale/100,item.scale/100)
 if(shadow)drape(g,shadow,item)
 if(!item.layerId){
  const ratio=g.canvas.width/size
  g.shadowColor='#421a0785';g.shadowOffsetY=4*ratio;g.shadowOffsetX=2*ratio;g.shadowBlur=6*ratio
 }
 drape(g,source,item)
 if(night){
  g.shadowColor='transparent'
  g.globalCompositeOperation='screen';g.globalAlpha=.24
  drape(g,source,item)
 }
 g.restore()
}
export function paint(g,item,night=false){
 if(!item.image){drawChain(g,item);return}
 draw(g,item,item.clean||item.image,item.shade&&(item.cleanShadow||item.shadow),night)
}
export function areaFor(item){
 if(!item)return placement()
 const c=canvas(384,384),g=c.getContext('2d')
 g.scale(c.width/size,c.height/size)
 paint(g,{...item,shade:false})
 return placement(bounds(c))
}

export function evening(g){
 const wash=g.createRadialGradient(565,655,62,600,640,866)
 wash.addColorStop(0,'#ffe0bb');wash.addColorStop(.48,'#cd9b89');wash.addColorStop(1,'#634363')
 g.save();g.globalCompositeOperation='multiply';g.fillStyle=wash;g.fillRect(0,0,size,size)
 g.globalCompositeOperation='screen';g.fillStyle='#160b15';g.fillRect(0,0,size,size);g.restore()
}

// Keep only one original AI layer decoded at a time while exporting.
async function original(id,part,read,paint){
 const image=await read(id,part)
 try{paint(image)}finally{image.close?.();if(image instanceof HTMLImageElement)image.removeAttribute('src')}
}
export async function exportPNG({base,plate,file,items,night,read}){
 const c=canvas(4096,4096),g=c.getContext('2d')
 g.scale(c.width/size,c.height/size)
 g.imageSmoothingQuality='high'
 try{
  if(plate)await original(plate,'base',read,im=>background(g,im))
  else if(file)await original(null,'photo',()=>decode(file),im=>background(g,im))
  else background(g,base)
  for(const a of items){
   if(!a.layerId){paint(g,a,night);continue}
   for(const part of a.shade?['shadow','metal']:['metal']){
    await original(a.layerId,part,read,im=>{
     const clean=corrected(im,a.lines)
     if(part==='metal')draw(g,a,clean,null,night)
     else{
      g.save();g.translate(anchorX+a.x,anchorY+a.y);g.rotate(a.angle*Math.PI/180)
      g.scale(a.scale/100,a.scale/100);drape(g,clean,a);g.restore()
     }
     if(clean!==im)clean.width=clean.height=1
    })
   }
  }
  if(night)evening(g)
  return await blob(c)
 }finally{c.width=c.height=1}
}

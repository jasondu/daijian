// Coordinates are measured on the square 1254 px portrait. The endpoints
// follow the neck contour while the lowest point moves with the length dial.
export function drawChain(g,item,thumb=false){
 const {style,length,image}=item
 const gold=['#643910','#dba133','#fff9c5','#ae711c','#ffed95']
 const silver=['#4b4848','#aca8a0','#fff','#74747b','#fff']
 const metal=style==='diamond'?silver:gold
 const bead=(x,y,r,colors)=>{
  const shade=g.createRadialGradient(x-r*.35,y-r*.47,r*.06,x,y,r)
  colors.forEach((c,i)=>shade.addColorStop(i/(colors.length-1),c))
  g.fillStyle=shade;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill()
 }
 const pearl=['#fff','#fffdf2','#ebdfcf','#b49b84','#f6ead8']
 const drop=155+length*3.25
 g.save()
 g.translate(627+item.x,485+item.y)
 g.rotate(item.angle*Math.PI/180)
 g.scale(item.scale/100,item.scale/100)
 if(image){
  const height=540*image.height/image.width*(.48+length/100)
  g.drawImage(image,-270,0,540,height)
 }else{
  const point=t=>[263*Math.sin(t*1.36)/Math.sin(1.36),drop*(1-Math.pow(Math.abs(t),style==='pearl'?2.4:1.26))]
  const path=new Path2D()
  let total=0,prev,points=[]
  for(let i=-500;i<=500;i++){
   const p=point(i/500)
   if(prev)total+=Math.hypot(p[0]-prev[0],p[1]-prev[1])
   path.lineTo(...p);points.push([...p,total]);prev=p
  }
  const thick=thumb?2:1
  g.strokeStyle=metal[0];g.lineWidth=5*thick;g.stroke(path)
  const n=Math.round(total/(style==='pearl'?19:8))
  let k=0
  for(let j=0;j<=n;j++){
   while(k<1000&&points[k][2]<total*j/n)k++
   const [x,y]=points[k]
   if(style==='pearl'){bead(x,y,10.3,pearl);continue}
   const next=points[Math.min(k+1,1000)]
   g.save();g.translate(x,y);g.rotate(Math.atan2(next[1]-y,next[0]-x))
   const grad=g.createLinearGradient(-4,-3,4,3)
   metal.forEach((c,i)=>grad.addColorStop(i/4,c))
   g.strokeStyle=grad;g.lineWidth=2.7*thick
   g.beginPath();g.ellipse(0,0,5.6,(j%2?2:3.5)*thick,0,0,Math.PI*2);g.stroke();g.restore()
  }
  if(style!=='pearl'){
   g.translate(0,drop)
   bead(0,3,8,metal.slice().reverse())
   if(style==='gold')bead(0,32,24,pearl)
   else{
    const green=style==='jade',r=green?32:24
    g.translate(0,r+4)
    bead(0,0,r+4,[metal[2],metal[3],metal[1],metal[2],metal[0]])
    const facets=green?['#07463c','#149578','#cff3db','#02312e','#57c891','#076652']:['#bebcb9','#fff','#e1edf4','#958881','#fffcf8','#dbe1ef']
    for(let i=0;i<18;i++){
     g.rotate(Math.PI/9);g.fillStyle=facets[i%6];g.beginPath();g.moveTo(0,0);g.lineTo(0,-r);g.lineTo(r*.35,-r*.94);g.fill()
    }
    bead(0,0,r*.55,green?['#91f6c8','#09765e','#034230']:['#fff','#dadde3','#fff'])
   }
  }
 }
 g.restore()
}

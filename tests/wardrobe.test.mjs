import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {pieces} from '../docs/pieces.js'
import {createWardrobe,layerBank} from '../docs/wardrobe.js?v=split1'
import {checkLayer} from '../docs/layer-bank.js?v=split1'

const require=createRequire(import.meta.url)
let native
try{native=require('@napi-rs/canvas')}catch{}
// This draw trace check is independent of the optional native pixel tests.
test('all 1,024 selections draw the same base and exactly the requested items',()=>{
 const calls=[]
 const out={width:1,height:1,getContext:()=>({clearRect(){},drawImage:(src)=>calls.push(src)})}
 const b=layerBank(1,1,{background:'scene',shadow:'shadow',hand:'hand'},pieces.map((_,i)=>[i,0,0]))
 for(let mask=0;mask<1024;mask++){
  calls.length=0
  const ids=pieces.map((_,i)=>i).filter(i=>mask&(1<<i))
  b.paint(ids,out)
  assert.deepEqual(calls,['scene','shadow','hand',...ids])
 }
 calls.length=0
 b.paint([2,3],out,{background:false,shadow:false,hand:false})
 assert.deepEqual(calls,[2,3])
})

test('wrist stays pixel-identical outside the bangle, restores cleanly, cuts validate and swapped layers fail',
 {skip:!native},async()=>{
 const {createCanvas,Path2D,loadImage}=native
 globalThis.document={createElement:()=>createCanvas(1,1)}
 globalThis.Path2D=Path2D
 const images=await Promise.all(['hand','stack'].map(n=>loadImage('docs/assets/studio/'+(n==='hand'?'hand.webp':'stack-3104.jpg'))))
 const b=createWardrobe(...images)
 const c=b.paint([]),g=c.getContext('2d')
 const pixels=(...rect)=>Buffer.from(g.getImageData(...rect).data)
 const arm=[475,625,450,410],metal=[980,720,60,180]
 const before=pixels(...arm),empty=pixels(...metal)
 b.paint([3],c)
 assert.ok(before.equals(pixels(...arm)))
 assert.ok(!empty.equals(pixels(...metal)))
 b.paint([],c)
 assert.ok(empty.equals(pixels(...metal)))
 assert.throws(()=>checkLayer('piece0',c))
 for(let i=0;i<10;i++){
  b.paint([i],c,{background:false})
  assert.ok(checkLayer('piece'+i,c))
  assert.throws(()=>checkLayer('piece'+((i+1)%10),c))
 }
 b.dispose()
})

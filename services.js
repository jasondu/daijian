// GitHub Pages has no server routes. Run the shared handlers in the browser.
// FormData is passed in memory. Only explicit AI operations contact Kie.
import {localStore} from './local-store.js'
import {handleJewels} from './lib/jewels.js'
import {handleLayers} from './lib/layers.js'
import {handleMasters} from './lib/masters.js'
import {handleTryOn} from './lib/try-on.js'

const handlers = new Map([
  ['/api/jewels',handleJewels],['/api/layers',handleLayers],
  ['/api/masters',handleMasters],['/api/try-on',handleTryOn]
])

export function remote(address, options={}) {
  const url=new URL(address)
  const auth=new Headers(options.headers).has('Authorization')
  if(url.protocol!=='https:' || url.username || url.password ||
     (auth && !['https://api.kie.ai','https://kieai.redpandaai.co'].includes(url.origin))){
    throw new Error('服务地址无效。')
  }
  return fetch(url,{...options,credentials:'omit',referrerPolicy:'no-referrer',redirect:auth?'error':'follow'})
}

export async function service(path,init={}) {
  const url=new URL(path,location.origin)
  const handle=handlers.get(url.pathname)
  if(!handle||url.origin!==location.origin)throw Error('未知操作。')
  const headers=new Headers(init.headers)
  headers.set('origin',url.origin)
  const req={method:init.method||'GET',url:url.href,headers,formData:async()=>init.body}
  const result=await handle(req,{bucket:localStore,user:'this-browser',request:remote})
  return result
}

export async function masterURL(name) {
  const res=await service('/api/masters?image='+encodeURIComponent(name))
  if(!res.ok)throw Error('无法读取本机 4K 图。')
  return URL.createObjectURL(await res.blob())
}

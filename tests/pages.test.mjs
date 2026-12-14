import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { service } from '../docs/services.js'

test('All static links, JavaScript modules and assets resolve below the Pages prefix',()=>{
  const root='https://jasondu.github.io/daijian/'
  const files=readdirSync('docs',{recursive:true}).filter(p=>/\.(js|css|html)$/.test(p))
  function verify(base,ref){
    if(ref.startsWith('data:'))return
    const url=new URL(ref,base)
    assert.ok(url.href.startsWith(root),ref)
    const path=url.pathname.slice('/daijian/'.length)
    assert.ok(existsSync('docs/'+path+(path.endsWith('/')?'index.html':'')),base+' -> '+ref)
  }
  for(const file of files){
    const code=readFileSync('docs/'+file,'utf8'),base=root+file
    if(file.endsWith('.html')){
      for(const [,url] of code.matchAll(/(?:src|href)="([^"]+)"/g))verify(base,url)
      assert.match(code,/DAIJIAN/)
    }
    if(file.endsWith('.css'))for(const [,url] of code.matchAll(/url\(['"]?([^'")]+)['"]?\)/g))verify(base,url)
    if(file.endsWith('.js')){
      for(const [,url] of code.matchAll(/from ['"]([^'"]+)['"]/g))verify(base,url)
      assert.doesNotMatch(code,/fetch\(['"]\/api|node:buffer|signin-with-chatgpt/)
    }
  }
})

test('Browser dispatcher never sends local requests to the Pages host',async()=>{
  globalThis.location=new URL('https://jasondu.github.io/daijian/try-on/')
  const original=globalThis.fetch
  let requests=0
  try{
    globalThis.fetch=async()=>{requests++;throw Error('unexpected network')}
    assert.deepEqual(await (await service('/api/try-on')).json(),{configured:false})
    await assert.rejects(service('https://other.example/api/jewels'))
    assert.equal(requests,0)
  }finally{globalThis.fetch=original;delete globalThis.location}
})

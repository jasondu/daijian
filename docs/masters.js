import {service,masterURL} from './services.js';
'use strict'
const $ = id => document.getElementById(id)
const names = ['hand','stack']
let jobs = {}, busy = false
const states = {pending:'已提交',starting:'提交中…',uploading:'上传中…',generating:'生成中…',idle:'待生成',failed:'生成失败',uncertain:'待核实',invalid:'尺寸不匹配'}
const pause = ms => new Promise(resolve=>setTimeout(resolve,ms))
const updates = value => { $('feedback').textContent = value }
const readable = e => e instanceof TypeError?'网络暂时不可用，请刷新查看进度。':e.message
const downloads=new Map()
async function render() {
  for(const name of names) {
    if(jobs[name].state==='ready'&&!downloads.has(name)) {
      const url=await masterURL(name)
      downloads.set(name,url)
      $(name+'Link').href=url
    }
  }
  for (const name of names) {
    const {state, width, height} = jobs[name]
    $(name).textContent = state==='ready' ? width+' × '+height : states[state]
    $(name+'Link').hidden = state!=='ready'
    $('recover'+(name==='hand'?'Hand':'Stack')).hidden = state!=='uncertain'
  }
  const list = names.map(n=>jobs[n].state)
  const done = list.every(state=>state==='ready')
  const invalid = list.includes('invalid')
  const uncertain = list.includes('uncertain')
  const cost = list.filter(s=>s==='idle'||s==='failed').length
  $('token').disabled = busy
  $('refresh').hidden = done || busy
  $('recovery').hidden = !uncertain
  $('entry').hidden = done || invalid
  $('start').hidden = done || invalid
  $('start').disabled = busy
  $('try').hidden = !done
  $('terms').textContent = cost ? '将向 Kie.ai 提交 '+cost+' 张参考图进行 4K 超分，消耗账户额度。本站不保存密钥，日常切换饰品不扣费。' : '查询已有任务不重复扣费。本站不保存密钥。'
  $('start').textContent = busy?'正在处理…':uncertain?'核实并继续':cost?'生成 '+cost+' 张 4K 图片':'继续查询'
  if (invalid) updates('返回图片的长边不足 3840 像素或画幅有变化，已保留原试戴图。请查看 Kie 的任务结果。')
  if (done) {
    $('token').value = ''
    $('heading').textContent = '4K 试戴图已就绪'
    $('explain').textContent = '两张原图已保存到当前浏览器。打开试戴页即可查看高清细节，也可以单独下载 PNG 原图。'
    const img = $('cover')
    img.onload = ()=>{ $('resolution').textContent = '4K · '+img.naturalWidth+' × '+img.naturalHeight }
    img.onerror = ()=>{ $('resolution').textContent = '原图加载失败，请刷新' }
    img.src = $('stackLink').href
    updates('')
  }
}
async function api(body) {
  const res = await service('/api/masters', body?{method:'POST',headers:{'X-Hamido':'4k'},body,redirect:'error'}:{cache:'no-store'})
  if (!res.headers.get('Content-Type')?.includes('json')) throw Error('暂时无法读取本机记录。')
  const data = await res.json()
  if (!res.ok) throw Error(data.error || '请求未完成，请刷新查看进度。')
  return data
}
async function refresh() {
  if (busy) return
  $('start').disabled = true
  $('refresh').disabled = true
  updates('')
  try { jobs = await api(); await render() }
  catch(e) { updates(readable(e)); $('refresh').hidden = false; $('start').hidden = true }
  finally { $('refresh').disabled = false }
}
async function processImage(name,key) {
  const action = async op => {
    const body = new FormData()
    body.set('name',name)
    body.set('key',key)
    body.set('op',op)
    if (op==='start') {
      const res = await fetch('../assets/studio/'+(name==='hand'?'hand.webp':'stack-3104.jpg'))
      if (!res.ok) throw Error('未能读取参考图，请刷新重试。')
      body.set('source',await res.blob(),name+'.jpg')
      if ($('checked').checked) body.set('retry','checked')
    }
    if (op==='recover') body.set('task',$(name+'Job').value.trim())
    jobs[name] = await api(body)
    await render()
  }
  const state = jobs[name].state
  if (state==='ready') return
  if (state==='uncertain' && $(name+'Job').value.trim()) await action('recover')
  else if (['idle','failed','uncertain'].includes(state)) {
    jobs[name] = {state:'uploading'}
    await render()
    await action('start')
  }
  const begin = Date.now()
  while (['pending','starting','generating'].includes(jobs[name].state) && Date.now()-begin<600000) {
    await pause(4500)
    await action('poll')
  }
}
$('refresh').onclick = refresh
$('start').onclick = async()=>{
  if (busy) return
  const key = $('token').value.trim()
  if (!/^[!-~]{8,300}$/.test(key)) {
    updates('请填写有效的 Kie.ai API Key。')
    $('token').focus()
    return
  }
  if (names.some(n=>jobs[n].state==='uncertain' && !$(n+'Job').value.trim()) && !$('checked').checked)
    return updates('请先填写任务编号，或确认 Kie 未收到任务。')
  busy = true
  $('token').value = ''
  await render()
  updates('请保持页面打开。若中途退出，重新填写密钥可继续查询。')
  const results = await Promise.allSettled(names.map(n=>processImage(n,key)))
  busy = false
  $('checked').checked = false
  const error = results.find(r=>r.status==='rejected')
  await refresh()
  if (error) updates(readable(error.reason))
  else if (names.some(n=>jobs[n].state==='failed')) updates('有图片生成失败。再次提交只会生成缺少的图片。')
  else if (names.some(n=>jobs[n].state==='pending')) updates('任务还在处理，可继续查询。')
}
window.addEventListener('pagehide',()=>{ $('token').value='' })
refresh()

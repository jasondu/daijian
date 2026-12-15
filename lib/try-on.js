const jewels = [
 'gold rectangular link bracelet with tiny pavé details','gold link chain bracelet with two round diamond stations',
 'slender polished gold bangle with a pavé collar','white metal narrow pavé hinged bangle',
 'dainty gold and diamond pinky ring','two fine pavé bands at the base of the ring finger',
 'slim gold solitaire at the ring finger middle joint','white metal cushion-cut solitaire at the base of the middle finger',
 'slim shared-prong diamond band near the middle finger joint','gold round solitaire at the base of the index finger'
];
const URL_CREATE='https://api.kie.ai/api/v1/jobs/createTask';
const URL_QUERY='https://api.kie.ai/api/v1/jobs/recordInfo?taskId=';
const URL_UPLOAD='https://kieai.redpandaai.co/api/file-stream-upload';
const reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
class Problem extends Error {constructor(msg,status=400){super(msg);this.status=status}}
function check(condition,message){if(!condition)throw new Problem(message)}
function secureURI(value){return typeof value==='string'&&/^https:\/\/[a-z0-9.-]+\//i.test(value)}
async function provider(request,key,url,data){
 const label=url===URL_CREATE?'提交生成任务':url===URL_UPLOAD?'上传参考图':'查询生成进度';
 // Workers accepts manual or follow. Never forward credentials to a redirect.
 const opt={method:data?'POST':'GET',headers:{Authorization:'Bearer '+key},redirect:'manual',signal:AbortSignal.timeout(50000)};
 if(data instanceof FormData) opt.body=data;
 else if(data){opt.headers['Content-Type']='application/json';opt.body=JSON.stringify(data)}
 let response;
 try {response=await request(url,opt)}
 catch(error){
   const reason=error?.name==='TimeoutError'?'超时':'时未能连接 Kie';
   const action=url===URL_CREATE?'请先核实 Kie 的任务记录，避免重复提交。':url===URL_UPLOAD?'这张图尚未提交生成。':'请继续查询原任务。';
   throw new Problem(label+reason+'。'+action,502)
 }
 if(response.status>=300&&response.status<400)throw new Problem(label+'时 Kie 返回了重定向，已停止请求。',502);
 const body=await response.json().catch(()=>null);
 const code=Number(body?.code||response.status);
 if(code===401||code===403)throw new Problem('Kie 密钥无效或没有访问权限，请检查后重试。',401);
 if(code===402)throw new Problem('Kie 账户额度不足。',402);
 if(code===429)throw new Problem('请求频繁，请稍后重试。',429);
 if(!response.ok||code!==200||!body?.data||body.success===false){
  throw new Problem(label+'失败（Kie '+(Number.isFinite(code)?code:response.status)+'），请检查任务记录。',502)
 }
 return body.data
}
async function upload(request,key,file){
 const name=crypto.randomUUID()+(file.type==='image/png'?'.png':file.type==='image/webp'?'.webp':'.jpg');
 const body=new FormData();
 body.set('file',file,name);body.set('uploadPath','images/hamido-tryon');body.set('fileName',name);
 const result=await provider(request,key,URL_UPLOAD,body);
 if(!secureURI(result.downloadUrl))throw new Problem('上传结果无效，请重试。',502)
 return result.downloadUrl
}
async function fileOK(file,png){
 if(!(file instanceof Blob)||file.type!==(png?'image/png':'image/jpeg')||file.size>4500000||file.size<100)return false;
 const signature=new Uint8Array(await file.slice(0,4).arrayBuffer());
 return png ? signature[0]===137&&signature[1]===80&&signature[2]===78&&signature[3]===71 : signature[0]===255&&signature[1]===216&&signature[2]===255
}
export async function handleTryOn(req,{user,secret='',request=fetch}){
 if(!user)return reply({error:'请登录后再生成试戴图。'},401);
 if(req.method==='GET')return reply({configured:Boolean(secret)});
 if(req.method!=='POST')return reply({error:'请求类型不支持'},405);
 const origin=req.headers.get('origin');
 if((origin&&new URL(req.url).origin!==origin)||req.headers.get('x-hamido')!=='studio')return reply({error:'请从试戴页发起请求。'},403);
 try{
  check(Number(req.headers.get('content-length')||0)<10000000,'图片过大，请换一张照片。');
  const data=await req.formData();
  const key=secret||String(data.get('key')||'').trim();
  check(/^[!-~]{8,300}$/.test(key),'请输入有效的 Kie API Key。');
  if(data.get('op')==='status'){
    const id=String(data.get('task')||'');
    check(/^[\w-]{1,150}$/.test(id),'无效的任务编号。');
    const info=await provider(request,key,URL_QUERY+encodeURIComponent(id));
    check(!info.model||info.model==='nano-banana-3','任务与试戴模型不匹配。');
    if(info.state==='fail')return reply({state:'fail',error:'试戴生成失败，请检查原图是否清晰或更换照片。'});
    if(info.state!=='success')return reply({state:info.state==='generating'?'generating':'queued'});
    const result=typeof info.resultJson==='string'?JSON.parse(info.resultJson):info.resultJson;
    const url=result?.resultUrls?.[0];
    check(secureURI(url),'结果链接不可用，请稍后重新查询。');
    return reply({state:'success',url})
  }
  check(data.get('op')==='create','操作无效。');
  const mode=data.get('mode');
  const neck=mode==='necklace';
  check(neck||mode==='hand'||mode==='mask','请选择试戴模式。');
  const ids=String(data.get('ids')||'').split(',');
  check(neck ? /^[1-9]$/.test(ids.join('')) && ids.length===1 : ids.length<=10&&new Set(ids).size===ids.length&&ids.every(n=>/^(?:[0-9]|j[01234579])$/.test(n)),'请选择要试戴的饰品。');
  const target=data.get('target'),reference=data.get('reference');
  check(await fileOK(target,false)&&await fileOK(reference,mode==='mask'),neck?'请重新选择清晰的颈部与项链照片。':'请重新选择清晰的手部照片。');
  const [input,ref]=await Promise.all([upload(request,key,target),upload(request,key,reference)]);
  const prompt=neck?
    'Edit the FIRST photograph only. Transfer exactly '+ids[0]+' necklace(s) from the second reference onto the neck of the person in the first. Preserve chain pattern, pendant shape, gemstones, scale relative to neck width, layering order and drop length. Drape naturally over the collarbones, behind the neck and under hair, with realistic contact shadows and reflections. Preserve identity, skin texture, anatomy, clothing, framing, light and background. No other jewelry changes, no text or collage.':
    (mode==='hand'?
    'Create one photorealistic jewelry try-on. Edit the FIRST image only, using the second as reference for jewelry design, accurate count, scale, placement and order. Put exactly the selected pieces onto the corresponding fingers and wrist of the photographed hand. Match the photographed anatomy, depth, natural occlusion, skin contact shadows, light and reflections. The other side of each ring or bracelet goes behind the hand. Do not transfer the hand, manicure, skin, pose or background from the second image. Preserve every other aspect of the first photo, including nails, skin tone, number of fingers, gesture, camera angle, lighting and background.':
    'Retouch only the selected jewelry inside the white mask in this photograph. Restore realistic gemstone highlights, neat metal edges and contact shadows. Keep the placement, style, stone count, dimensions and color of each piece. Preserve the hand, all unmasked pixels, original lighting, pose, skin texture and framing.')+
    ' Pieces: '+ids.map(n=>n[0]==='j'?
    ('the uploaded '+(Number(n[1])<4?'bracelet':({4:'pinky ring',5:'ring finger ring',7:'middle finger ring',9:'index finger ring'})[n[1]])+' exactly as shown in the image'):
    jewels[Number(n)]).join(', ')+'. No labels, borders, added jewelry, duplicate hands or split-screen.';
  const job=await provider(request,key,URL_CREATE,{model:'nano-banana-3',input:{prompt,
    image_input:neck||mode==='hand'?[input,ref]:[input],...(mode==='mask'?{mask_url:ref}:{}),aspect_ratio:'auto',resolution:neck?'4K':'2K',output_format:'png'}});
  if(!job.taskId)throw new Problem('未收到任务编号，请在 Kie 查看任务后再重试。',502);
  return reply({task:job.taskId});
 }catch(error){
  if(error instanceof Problem)return reply({error:error.message},error.status);
  return reply({error:'暂时无法连接生成服务。若已提交，请先在 Kie 确认任务，避免重复计费。'},502);
 }
}

export { provider, upload, Problem, URL_CREATE, URL_QUERY, secureURI, reply, fileOK }

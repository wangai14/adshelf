const core=require('./core'),{chromium}=require('playwright-core');
const exec=require('node:util').promisify(require('node:child_process').execFile);
const urlFor=id=>'https://www.facebook.com/ads/library/?id='+id;
function allowed(s){
 if(typeof s!=='string'||s.length>12000||!core.isFacebookVideoUrl(s))return false;
 const u=new URL(s);
 return !u.username&&!u.password&&!u.port&&![...u.searchParams.keys()].some(k=>/^(bytestart|byteend|range)$/i.test(k))
}
function extract(t,id){
 const texts=t.trimStart().startsWith('<')?Array.from(t.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi),m=>m[1]):[t];
 return texts.filter(x=>x.includes(id)).flatMap(x=>core.extractMediaRecordsFromText(x)).filter(r=>core.recordAdArchiveIds(r).includes(id)&&(allowed(r.hdUrl)||allowed(r.sdUrl))).map(r=>({...r,source:'广告数据'}))
}
function ytRecords(data,id){
 if(data.id!==id)return [];
 return (data.entries||[data]).filter(x=>x&&(x.id===id||new RegExp('^'+id+'_\\d+$').test(x.id))).map(x=>{
  const find=q=>x.formats?.find(f=>f.format_id===q&&allowed(f.url))?.url;
  return {adArchiveId:id,hdUrl:find('hd'),sdUrl:find('sd'),source:'yt-dlp',pageName:data.uploader,title:x.title,primaryText:x.description||data.description}
 }).filter(x=>x.hdUrl||x.sdUrl);
}
async function yt(id){
 try{
  const {stdout}=await exec(process.env.YTDLP_BIN||'yt-dlp',['--ignore-config','--no-plugin-dirs','--simulate','--dump-single-json','--socket-timeout','8','--retries','0','--',urlFor(id)],{timeout:20000,maxBuffer:4000000,windowsHide:true});
  return ytRecords(JSON.parse(stdout),id)
 }catch(e){
  if(e.code==='ENOENT')throw Error('未安装 yt-dlp');
  if(e.killed)throw Error('备用解析超时');
  throw Error('备用解析未找到视频')
 }
}
async function browserRead(id,fixture){
 const browser=await chromium.launch({headless:true,chromiumSandbox:true,...(process.platform==='win32'?{channel:'chrome'}:{}),timeout:15000});
 try{
 const page=await browser.newPage({serviceWorkers:'block',acceptDownloads:false});
 const records=[],media=new Map(),tasks=[];
 await page.route('**/*',route=>{
  const req=route.request(),u=new URL(req.url());
  if(u.protocol!=='https:'||!/(^|\.)(facebook\.com|fbcdn\.net)$/.test(u.hostname)||u.port||['image','font'].includes(req.resourceType()))return route.abort();
  return fixture?fixture(route):route.continue()
 });
 page.on('response',res=>{
  if(!res.ok())return;
  const type=res.headers()['content-type']||'';
  if(type.startsWith('video/')&&allowed(res.url())){
   media.set(new URL(res.url()).pathname,res.url());return
  }
  if(!['document','xhr','fetch'].includes(res.request().resourceType())||Number(res.headers()['content-length'])>12000000||tasks.length>=80)return;
  tasks.push(res.text().then(t=>{if(t.length<=12000000)records.push(...extract(t,id))}).catch(()=>{}))
 });
 const response=await page.goto(urlFor(id),{waitUntil:'domcontentloaded',timeout:20000});
 if(!response?.ok())throw Error('Facebook 返回 '+response?.status()+'，未取得公开广告页');
 if(/\/(login|checkpoint|recover|consent)\b/.test(new URL(page.url()).pathname))throw Error('页面要求登录或确认，已停止');
 await page.waitForTimeout(fixture?300:4500);
 await Promise.race([Promise.allSettled(tasks),page.waitForTimeout(1200)]);
 const tags=await page.locator('video').evaluateAll((videos,id)=>videos.flatMap(v=>{
  for(let p=v.parentElement;p&&p!==document.body;p=p.parentElement){
   const ids=[...new Set([...(p.innerText||'').matchAll(/(?:library id|资料库编号|廣告檔案庫編號|ライブラリID)\s*[:：]?\s*(\d{5,25})/gi)].map(m=>m[1]))];
   if(!ids.length)continue;
   if(ids.length!==1||ids[0]!==id)return [];
   return [v.currentSrc,v.src,...Array.from(v.querySelectorAll('source'),s=>s.src)].filter(Boolean)
  }
  return []
 }),id);
 if(!records.length)for(const raw of new Set(tags)){
  if(!allowed(raw))continue;
  const observed=media.get(new URL(raw).pathname);
  records.push({adArchiveId:id,hdUrl:observed||raw,source:observed?'媒体响应 + 标签':'视频标签',unknown:true})
 }
 return records
 }finally{await browser.close()}
}
async function probe(url){
 if(!allowed(url))return false;
 try{
 const r=await fetch(url,{redirect:'error',headers:{Range:'bytes=0-1023'},signal:AbortSignal.timeout(6000)});
 try{
  if(![200,206].includes(r.status)||!(/^(video\/mp4|application\/octet-stream)\b/i.test(r.headers.get('content-type')||'')))return false;
  if(r.status===206&&!/^bytes 0-\d+\/\d+$/.test(r.headers.get('content-range')||''))return false;
  let prefix=Buffer.alloc(0);
  for await(const chunk of r.body){
   prefix=Buffer.concat([prefix,chunk.subarray(0,12)]);
   if(prefix.length>=12)return prefix.toString('ascii',4,8)==='ftyp'
  }
  return false
 }finally{if(!r.body?.locked)await r.body?.cancel()}
 }catch{return false}
}
async function choose(records,id,hdOnly,check=probe){
 const out=[],seen=new Set();
 for(const r of records.slice(0,20)){
  if(!core.recordAdArchiveIds(r).includes(id))continue;
  for(const [url,quality] of [[r.hdUrl,r.unknown?'待测':'HD 源'],[r.sdUrl,'SD 源']]){
   if(!allowed(url)||hdOnly&&quality!=='HD 源')continue;
   const key=new URL(url).pathname;
   if(seen.has(key))break;
   if(!await check(url))continue;
   seen.add(key);
   out.push({...r,hdUrl:url,quality});break
  }
 }
 return out
}
async function resolve(id,hdOnly=false){
 if(!/^\d{5,25}$/.test(id))throw Error('广告编号格式错误');
 let records=[],reason='';
 try{records=await yt(id)}catch(e){reason=e.message}
 let selected=await choose(records,id,hdOnly);
 if(!selected.length){
  try{
   const more=await browserRead(id);
   records.push(...more);
   selected=await choose(more,id,hdOnly)
  }catch(e){
   reason=[reason,/^(Facebook 返回|页面要求)/.test(e.message)?e.message:'浏览器读取失败'].filter(Boolean).join('；')
  }
 }
 if(!selected.length)throw Error([records.length?(hdOnly?'没有通过校验的 HD 源':'视频地址无效或已过期'):'未找到与编号对应的视频',reason].filter(Boolean).join('；'));
 return {csv:core.buildCsvManifest(selected),info:Object.fromEntries(selected.map(r=>[new URL(r.hdUrl).pathname,r.source+' · '+r.quality]))}
}
module.exports={resolve,extract,browserRead,probe,choose,ytRecords,allowed};

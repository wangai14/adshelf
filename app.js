const $=s=>document.querySelector(s), btn=(id,fn)=>$('#'+id).onclick=async()=>{try{await fn()}catch(e){note(e.message)}},note=t=>$('#msg').textContent=t;
async function api(path,data){
 const r=await fetch('/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
 if(!r.ok)throw Error((await r.text()).slice(0,150)||'服务器暂不可用');
 return r
}
function parse(t){
 let out=[],row=[],s='',q=false;
 t=t.replace(/^\uFEFF/,'')+'\n';
 for(let i=0;i<t.length;i++){
 const c=t[i];
 if(c==='"'){if(q&&t[i+1]==='"'){i++;s+='"'}else q=!q}
 else if(!q&&(c===','||c==='\n')){row.push(s.replace(/\r$/,''));s='';if(c==='\n'){if(row.length>1)out.push(row);row=[]}}
 else s+=c
 }
 if(q)throw Error('CSV 引号不完整');
 const header=out.shift();
 if(!header?.includes('广告编号')||!header.includes('Meta源地址'))throw Error('请使用 Meta HD 插件导出的文案 CSV');
 return out.map(a=>Object.fromEntries(header.map((h,i)=>[h,a[i]||''])))
}
const identify=s=>Sites.detect(s)||Sites.short(s);
function lines(){return Sites.collect($('textarea').value).out}
const taskLabel=x=>Sites.names[x.platform]+' · '+x.id;
function amount(){
 const input=lines(),counts=new Map();
 for(const x of input){
  const t=identify(x),name=t?Sites.names[t.platform]:'未识别';
  counts.set(name,(counts.get(name)||0)+1)
 }
 $('#amount').textContent=input.length+' / 50';
 const {duplicates}=Sites.collect($('textarea').value);
 $('#detected').textContent=(duplicates?'已去重 '+duplicates+' 条　':'')+[...counts].map(([k,v])=>k+' × '+v).join('　')
}
$('textarea').oninput=amount;
function getId(x){const t=identify(x);return t?t.platform==='ads'?t.id:t.url:''}
const formats={ads:'广告编号或 /ads/library/?id=…',facebook:'/reel/… 或 /watch/?v=…',instagram:'/reel/… 或 /p/…',tiktok:'/@作者/video/…',youtube:'/watch?v=… 或 /shorts/…',pinterest:'/pin/…',twitter:'/作者/status/…',vimeo:'/视频编号',bilibili:'/video/BV…',douyin:'/video/…',xiaohongshu:'/explore/…',weibo:'/用户编号/帖子编号',reddit:'/r/社区/comments/…'};
for(const [id,name] of Object.entries(Sites.names)){
 $('#platform').add(new Option(name,id));
 const line=document.createElement('div');line.innerHTML='<strong></strong><span></span>';line.firstChild.textContent=name;line.lastChild.textContent=formats[id];$('#examples').append(line)
}
btn('sites',()=>$('#catalog').showModal());btn('dismiss',()=>$('#catalog').close());
btn('paste',async()=>{$('textarea').value=await navigator.clipboard.readText();amount()});

const json=async(path,data={})=>(await api(path,data)).json();
let rows=[],visible=[],mode='all',tasks=[],busy=false,stop=false,limit=36,epoch=0;
const selected=new Set(),checking=new Set(),backlog=[];
const guarded=fn=>async()=>{try{await fn()}catch(e){note(e.message)}};
let quick=false;
function switchMode(simple){
 quick=simple;document.body.classList.toggle('quick',simple);
 $('#quick').setAttribute('aria-pressed',String(simple));$('#pro').setAttribute('aria-pressed',String(!simple));
 $('#heading').textContent=simple?'本轮结果':'素材库';
 $('h1').textContent=simple?'粘贴链接，下载视频':'一个入口，整理多平台视频';
 selected.clear();render()
}
btn('quick',()=>switchMode(true));btn('pro',()=>switchMode(false));
btn('retry',()=>run(tasks.filter(t=>t.failed).map(t=>t.id),true));
async function refresh(){
 const rev=++epoch,items=await json('list');
 if(rev!==epoch)return;
 rows=items;render()
}
async function ingest(t,target,info={},task){
 const input=[];
 for(const a of parse(t)){
  const id=a['广告编号'];if(!/^\d{5,25}$/.test(id)||target&&target!==id)continue;
  let u;try{u=new URL(a['Meta源地址'])}catch{continue}
  input.push({id,url:u.href,source:info[u.pathname]||'CSV 导入',name:a['广告主'],copy:a['主文案'],title:a['标题'],count:a['复用广告数']})
 }
 const keys=new Set();
 for(let i=0;i<input.length;i+=500)for(const k of await json('save',{rows:input.slice(i,i+500)}))keys.add(k);
 if(task)task.keys=[...keys];
 for(const k of keys)if(!checking.has(k)){checking.add(k);backlog.push(k)}
 await refresh();
 inspect();inspect();
 return keys.size
}
let probes=0;
async function inspect(){
 if(probes>=2||!backlog.length)return;
 probes++;
 try{
 while(backlog.length){
 const key=backlog.shift();let meta;
 try{meta=await json('inspect',{key})}catch{meta={unmeasured:true}}
 checking.delete(key);
 const item=rows.find(r=>r.key===key);if(!item)continue;
 Object.assign(item,meta);
 const card=document.getElementById('k'+key);
 if(card)updateMeta(card,item);
 stats();
 if(+$('#quality').value||$('#sort').selectedIndex===2)render()
 }
 }finally{probes--}
}
function queue(){
 const failed=tasks.filter(t=>t.failed).length,done=tasks.filter(t=>t.finished).length;
 $('#work').hidden=!tasks.length;
 $('#retry').hidden=!failed;$('#retry').disabled=busy;
 $('#meter').max=tasks.length||1;$('#meter').value=done;
 $('#step').textContent=done+' / '+tasks.length+' 完成 · '+failed+' 待重试';
 const q=$('#queue');q.replaceChildren();
 for(const t of tasks){
 const line=document.createElement('div');line.className='bar task'+(t.failed?' failed':'');
 const name=document.createElement('strong');name.textContent=taskLabel(identify(t.id));
 const label=document.createElement('span');label.textContent=t.status;
 line.append(name,label);
 if(t.failed){const b=document.createElement('button');b.textContent='重试';b.disabled=busy;b.onclick=guarded(()=>run([t.id],true));line.append(b)}
 q.append(line)
 }
}
async function run(ids,retry=false){
 if(busy)throw Error('请等待当前解析结束');
 if(!ids.length||ids.length>50)throw Error('请输入 1–50 条视频详情链接或 FB 广告编号');
 const hdOnly=$('#hd').checked,minQuality=+$('#minimum').value;
 if(!retry)tasks=ids.map(id=>({id,status:'等待中'}));
 const jobs=tasks.filter(t=>ids.includes(t.id));busy=true;stop=false;
 for(const t of jobs){t.finished=false;t.failed=false;t.status='等待中';t.keys=[]}
 if(quick)render();
 queue();
 $('#go').textContent='停止排队';$('#import').disabled=true;
 let pos=0,done=0;
 async function worker(){
 while(!stop&&pos<jobs.length){
 const task=jobs[pos++];task.status='解析中…';task.failed=false;queue();
 for(let attempt=0;attempt<2;attempt++){
 try{
 let url=task.id;
 if(Sites.short(url)){task.status='展开短链接…';queue();url=(await json('expand',{url})).url}
 if(Sites.detect(url).platform!=='ads'){
  task.status='获取视频并检测画质…';queue();
  const result=await json('video',{url,minQuality});task.keys=[result.key];await refresh();task.status='已就绪'
 }else{
 const result=await json('resolve',{id:task.id,hdOnly});
 const n=await ingest(result.csv,task.id,result.info,task);
 if(!n)throw Error('没有有效视频');
 task.status='已匹配 '+n+' 条'}
 break
 }catch(e){
 if(!attempt&&!stop&&/服务器忙|超时|网络|Failed to fetch|NetworkError|暂不可用/.test(e.message)){
 task.status='连接暂时中断，稍后重试…';queue();await new Promise(ok=>setTimeout(ok,1700));if(!stop)continue
 }
 task.failed=true;task.status=e.message;break
 }}
 task.finished=true;done++;queue();note('本轮进度 '+done+' / '+jobs.length)
 }}
 try{await Promise.all([worker(),worker()])}
 finally{
 for(const t of jobs.slice(pos)){t.status='已停止';t.failed=true;t.finished=true}
 busy=false;$('#go').textContent='开始解析　→';$('#go').disabled=false;$('#import').disabled=false;
 queue();note('本轮完成 '+done+' 条 · 成功 '+jobs.slice(0,done).filter(t=>!t.failed).length+' 条 · 可重试 '+jobs.filter(t=>t.failed).length+' 条')
 }
}
btn('go',async()=>{
 if(busy){stop=true;$('#go').disabled=true;return}
 const list=lines(),ids=[...new Set(list.map(getId).filter(Boolean))];
 if(list.length>50)throw Error('每批最多 50 条');
 const invalid=list.filter(s=>!getId(s)).length;
 if(invalid&&!ids.length)throw Error('链接未识别，请点「支持平台」核对详情页格式');
 if(invalid&&!confirm('跳过 '+invalid+' 条未识别链接，继续处理 '+ids.length+' 条？'))return;
 await run(ids)
});
btn('import',()=>$('[type=file]').click());
$('[type=file]').onchange=guarded(async()=>{const el=$('[type=file]'),f=el.files[0];el.value='';if(!f)return;if(f.size>1e7)throw Error('文件超过 10 MB');note('已导入 '+await ingest(await f.text())+' 个唯一视频')});
btn('help',()=>$('dialog').showModal());btn('close',()=>$('dialog').close());
function stats(){
 const values=[['唯一视频',rows.length],['关联广告',new Set(rows.filter(r=>!r.platform).flatMap(r=>Object.keys(r.ads))).size],['实测 720p+',rows.filter(r=>Math.min(r.w,r.h)>=720).length],['多广告复用',rows.filter(r=>r.count>1).length]];
 $('#stats').innerHTML=values.map(([name,n])=>'<div>'+name+'<b>'+n+'</b></div>').join('')
}
function tally(){
 $('#count').textContent='已选 '+selected.size+' / '+visible.length;
 $('#download').disabled=!selected.size||sending;
 $('.lower input').checked=visible.length>0&&visible.every(r=>selected.has(r.key))
}
function updateMeta(c,r){
 const d=Math.min(r.w,r.h),grade=d>=2160?'4K':d>=1440?'QHD':d>=1080?'FHD':d>=720?'HD':d?'SD':'';
 c.querySelector('.spec').textContent=[r.w?grade+' '+r.w+'×'+r.h:checking.has(r.key)?'检测中…':'尺寸待测',r.seconds?Math.round(r.seconds)+' 秒':'',r.bytes?(r.bytes/1e6).toFixed(1)+' MB':'',r.fps?r.fps+' fps':'',r.codec,r.audio,r.seconds&&r.bytes?(8*r.bytes/r.seconds/1e6).toFixed(2)+' Mbps':''].filter(Boolean).join(' · ');
 const a=c.querySelector('a'),v=c.querySelector('video');
 if(r.hasCover){a.hidden=false;a.href='/cover/'+r.key;a.download=r.id+'_首帧.jpg';v.poster=a.href}
}
function card(r){
 const c=document.createElement('article'),el=q=>c.querySelector(q);
 c.id='k'+r.key;
 c.innerHTML='<div class="bar"><input aria-label="选择素材" type="checkbox"><strong></strong><button class="star"></button></div><p></p><video controls playsinline preload="none"></video><div class="spec"></div><div class="expiry"></div><div class="status"></div><details><summary></summary><section></section></details><div class="bar"><button class="primary one">下载</button><a hidden>首帧</a><button class="redo">更新</button></div>';
 el('strong').textContent=r.name||'未标注广告主';el('.star').textContent=r.fav?'★ 已收藏':'☆ 收藏';
 el('.star').onclick=guarded(async()=>{await json('star',{key:r.key,fav:!r.fav});await refresh()});
 el('p').textContent=r.id+' · '+r.source+(r.sent?' · 已传输':'');
 el('input').checked=selected.has(r.key);el('input').onchange=e=>{selected[e.target.checked?'add':'delete'](r.key);tally()};
 if(r.platform&&r.expires){el('.expiry').dataset.until=r.expires;expiry(el('.expiry'))}
 const v=el('video'),status=el('.status');
 if(r.url){v.src=r.url;v.onerror=()=>status.textContent='预览失效，请点更新';v.onloadedmetadata=()=>{r.w=v.videoWidth;r.h=v.videoHeight;r.seconds=v.duration;updateMeta(c,r)}}
 else{v.removeAttribute('controls');status.textContent='历史素材 · 更新后可播放'}
 updateMeta(c,r);
 el('summary').textContent=r.platform?(r.title||'查看视频文案'):'复用 '+r.count+' 条 · 查看关联编号与文案 ('+Object.keys(r.ads).length+')';
 for(const ad of Object.values(r.ads)){
 const div=document.createElement('div');div.innerHTML='<a target="_blank" rel="noopener"></a><p></p><button>复制文案</button>';
 const a=div.querySelector('a');a.textContent=ad.id+' ↗';a.href=r.original||'https://www.facebook.com/ads/library/?id='+ad.id;
 const body=[ad.title,ad.copy].filter(Boolean).join('\n');div.querySelector('p').textContent=body||'暂无文案';
 const cp=div.querySelector('button');cp.disabled=!body;cp.onclick=guarded(async()=>{await navigator.clipboard.writeText(body);cp.textContent='已复制'});
 el('section').append(div)
 }
 el('.redo').onclick=guarded(()=>run([r.original||r.id]));
 el('.one').onclick=guarded(()=>send([r]));return c
}
function expiry(el){
 const m=Math.ceil((+el.dataset.until-Date.now())/60000);
 el.textContent=m>0?'临时缓存 · 剩余约 '+m+' 分钟':'缓存已过期 · 下载时重新获取'
}
setInterval(()=>document.querySelectorAll('[data-until]').forEach(expiry),15000);
function render(){
 const term=$('[type=search]').value.trim().toLowerCase(),sort=$('#sort').selectedIndex,min=+$('#quality').value;
 const current=new Set(tasks.flatMap(t=>t.keys||[]));
 visible=quick?rows.filter(r=>current.has(r.key)):rows.filter(r=>(!$('#platform').value||$('#platform').value===(r.platform||'ads'))&&(mode==='all'||(mode==='fav'?r.fav:mode==='sent'?r.sent:r.count>1))&&(!min||Math.min(r.w,r.h)>=min)&&(!term||JSON.stringify(r.ads).toLowerCase().includes(term))).sort((a,b)=>sort===1?b.count-a.count:sort===2?(b.w*b.h||0)-(a.w*a.h||0):b.time-a.time);
 const keys=new Set(visible.map(r=>r.key));for(const k of selected)if(!keys.has(k))selected.delete(k);
 $('em').textContent=visible.length;const g=$('#grid');g.replaceChildren();stats();
 if(!visible.length)g.innerHTML=quick?'<div class="empty">'+(busy?'正在处理本轮视频…':'本轮解析成功的视频将显示在这里')+'</div>':rows.length?'<div class="empty">没有符合条件的素材</div>':'<div class="empty"><strong>素材库还是空的</strong><p>粘贴一条视频链接，或导入 Meta HD 文案 CSV。</p></div>';
 for(const r of visible.slice(0,limit))g.append(card(r));
 if(visible.length>limit){const b=document.createElement('button');b.textContent='显示更多';b.onclick=()=>{limit+=36;render()};g.append(b)}
 tally()
}
for(const id of ['all','fav','reuse','sent'])btn(id,()=>{$('#'+mode).classList.remove('on');mode=id;$('#'+id).classList.add('on');render()});
$('#platform').onchange=$('#sort').onchange=$('#quality').onchange=$('[type=search]').oninput=()=>{limit=36;render()};
$('.lower input').onchange=e=>{for(const r of visible)selected[e.target.checked?'add':'delete'](r.key);render()};
btn('clear',async()=>{if(busy||sending)throw Error('请等待任务结束');if(confirm('将永久清空此服务器共享库中的所有广告、收藏和首帧，所有使用者都会受影响。确认清空？')){await json('clear');await refresh()}});
const chosen=()=>visible.filter(r=>selected.has(r.key));
btn('csv',()=>{
 const data=selected.size?chosen():visible;if(!data.length)throw Error('暂无记录');
 const csv=[['平台','素材编号','广告主或作者','标题','主文案','复用广告数','分辨率','时长秒','文件字节','原始链接'],...data.flatMap(r=>Object.values(r.ads).map(a=>[Sites.names[r.platform||'ads'],a.id,a.name,a.title,a.copy,r.count,r.w?r.w+'x'+r.h:'',r.seconds,r.bytes,r.original||'https://www.facebook.com/ads/library/?id='+a.id]))].map(a=>a.map(v=>'"'+String(v??'').replace(/^[\s]*[=+@-]/,"'$&").replaceAll('"','""')+'"').join(',')).join('\r\n');
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv'}));a.download='AdShelf.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
});
let sending=false;
async function send(items){
 if(sending)throw Error('已有下载正在传输');
 if(!items.length||items.length>50)throw Error('每次请选择 1–50 个视频');
 const prior=items.filter(r=>r.sent).length;
 if(prior&&!confirm('其中 '+prior+' 个视频已传输过，继续下载？'))return;
 sending=true;tally();
 try{
 const stale=[...new Set(items.filter(r=>!r.url||r.expires<=Date.now()).map(r=>r.original||r.id))];
 if(stale.length){
 if(busy)throw Error('请先完成当前任务');
 await run(stale);
 if(tasks.some(t=>t.failed))throw Error('部分素材更新失败，请重试或只选择可用素材')
 }
 const {token}=await json('prepare',{keys:items.map(r=>r.key)});
 const a=document.createElement('a');a.href='/file/'+token;a.download='';a.click();
 note('已提交下载，请在浏览器下载栏查看进度。');
 for(let i=0;i<320;i++){
 await new Promise(r=>setTimeout(r,1000));const {state,bytes,total,elapsed}=await json('progress',{token});
 if(state==='sending'&&elapsed&&bytes){
 const speed=bytes*1000/elapsed;
 note('服务器已发送 '+(bytes/1e6).toFixed(1)+' MB · '+(speed/1e6).toFixed(1)+' MB/s'+(total?' · 约 '+Math.min(99,Math.floor(bytes*100/total))+'% · 预计剩余 '+Math.max(0,Math.ceil((total-bytes)/speed))+' 秒':''))
 }
 if(state==='sent'){note('服务器已传输 '+items.length+' 个视频，请在下载栏确认保存。');await refresh();return}
 if(['failed','expired'].includes(state))throw Error('传输中断或链接已失效，请更新素材后重试')
 if(i===15&&state==='ready')throw Error('下载未开始，请检查浏览器下载设置')
 }
 note('进度查询已超时，请在浏览器下载栏确认结果')
 }finally{sending=false;tally()}
}
btn('download',()=>send(chosen()));
refresh().catch(e=>note(e.message));
function sizeText(n){
 if(n<1024)return n+' B';
 const i=Math.min(3,Math.floor(Math.log2(n)/10));
 return (n/1024**i).toFixed(i===3?2:1)+' '+['B','KiB','MiB','GiB'][i]
}
const panel=$('#space');
let updating=false;
async function spaceUpdate(scope){
 if(updating)return;
 if(scope==='idle'&&!confirm('清理当前服务的全部闲置视频缓存？所有用户都需要重新获取这些视频才能预览。素材记录和已下载文件会保留。'))return;
 updating=true;
 $('#spaceRefresh').disabled=$('#idle').disabled=$('#expired').disabled=true;
 const status=$('#spaceNote');
 if(scope)status.textContent='正在清理…';
 try{
  const s=scope?await json('purge',{scope}):await json('storage');
  $('#spaceCount').textContent=s.count+' / 50 条';
  $('#spaceUsed').textContent=sizeText(s.bytes);
  $('#spaceLimit').textContent=sizeText(s.capacity);
  $('#spaceMeter').value=s.bytes/s.capacity;
  $('#spaceDetail').textContent='占用 '+(100*s.bytes/s.capacity).toFixed(1)+'% · 使用中 '+s.locked+' · 已过期 '+s.expired+' · 处理中 '+s.pending;
  $('#dbSize').textContent=sizeText(s.database);
  $('#coverSize').textContent=sizeText(s.covers);
  $('#recordCount').textContent=s.records+' 条';
  $('#expired').disabled=!s.expired;
  $('#idle').disabled=s.count<=s.locked;
  if(s.result){
   const r=s.result;
   status.textContent='已清理 '+r.removed+' 条，释放 '+sizeText(r.freed)+(r.skipped?'，跳过 '+r.skipped+' 条使用中的视频':'')+(r.failed?'，'+r.failed+' 条清理失败，请稍后再试':'')+'。';
   if(r.removed)await refresh()
  }
 }catch(e){status.textContent=e.message}
 finally{updating=false;$('#spaceRefresh').disabled=false}
}
btn('storage',()=>{$('#spaceNote').textContent='';panel.showModal();return spaceUpdate()});
btn('spaceClose',()=>panel.close());
btn('spaceRefresh',()=>spaceUpdate());
btn('expired',()=>spaceUpdate('expired'));
btn('idle',()=>spaceUpdate('idle'));
setInterval(()=>{if(panel.open)spaceUpdate()},10000);

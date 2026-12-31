const {DatabaseSync}=require('node:sqlite');
const {createHash,randomUUID}=require('node:crypto');
const {execFile}=require('node:child_process');
const {allowed}=require('./resolver');
const db=new DatabaseSync(process.env.SHELF_DB||__dirname+'/shelf.sqlite');
db.exec('CREATE TABLE IF NOT EXISTS media(k TEXT PRIMARY KEY, updated INTEGER, data TEXT, fav INTEGER DEFAULT 0, sent INTEGER DEFAULT 0, cover BLOB)');
const put=db.prepare('INSERT INTO media(k,updated,data) VALUES(?,?,?) ON CONFLICT(k) DO UPDATE SET data=excluded.data,updated=excluded.updated');
const media=require('./media');
function storeVideo({row,jpg}){
 const k=row.key;
 const old=db.prepare('SELECT data FROM media WHERE k=?').get(k);
 const now=Date.now(), item={...row,first:old?JSON.parse(old.data).first:now,reported:1,ads:{[row.id]:{id:row.id,name:row.name,title:row.title,copy:row.copy}}};
 put.run(k,now,JSON.stringify(item));
 if(jpg?.length)db.prepare('UPDATE media SET cover=? WHERE k=?').run(jpg,k);
 return {key:k}
}
const live=new Map(),tickets=new Map();
media.protect(key=>{
 for(const t of tickets.values()){
  if((t.state==='sending'||(t.state==='ready'&&t.until>Date.now()))&&t.rows.some(r=>r.key===key))return true
 }
 return false
});
function storage(){
 const stats=db.prepare('SELECT count(*) AS records,coalesce(sum(length(cover)),0) AS covers FROM media').get();
 const {bytes}=db.prepare('SELECT page_count * page_size AS bytes FROM pragma_page_count, pragma_page_size').get();
 return {...media.storage(),...stats,database:bytes}
}
const key=url=>createHash('sha256').update(new URL(url).pathname).digest('hex');
const clip=(s,n=200)=>typeof s==='string'?s.slice(0,n):'';
function save(rows){
 if(!Array.isArray(rows)||rows.length>500)throw Error('每次写入最多 500 条');
 const changed=new Set();
 db.exec('BEGIN');
 try{
 for(const a of rows){
  if(!/^\d{5,25}$/.test(a.id)||!allowed(a.url))continue;
  const k=key(a.url),old=db.prepare('SELECT data FROM media WHERE k=?').get(k);
  const r=old?JSON.parse(old.data):{key:k,ads:{},first:Date.now()};
  const prev=r.ads[a.id]||{};
  r.ads[a.id]={id:a.id,name:clip(a.name)||prev.name,copy:clip(a.copy,16000)||prev.copy,title:clip(a.title,800)||prev.title};
  r.id=a.id;r.source=clip(a.source,70);r.reported=Math.max(r.reported||1,Math.min(1000000,parseInt(a.count)||1));
  put.run(k,Date.now(),JSON.stringify(r));live.set(k,{url:a.url,until:Date.now()+3600000});changed.add(k)
 }
 db.exec('COMMIT')
 }catch(e){db.exec('ROLLBACK');throw e}
 return [...changed]
}
function list(){
 return db.prepare('SELECT k,data,updated,fav,sent,cover IS NOT NULL AS hasCover FROM media ORDER BY updated DESC LIMIT 3000').all().map(x=>{
 const r=JSON.parse(x.data),v=live.get(x.k);
 return {...r,...r.ads[r.id],time:x.updated,fav:!!x.fav,sent:x.sent,hasCover:x.hasCover,count:Math.max(r.reported,Object.keys(r.ads).length),expires:r.platform?media.lookup(x.k)?.expires:v?.until,url:r.platform?(media.lookup(x.k)?'/preview/'+x.k:null):(v?.until>Date.now()?v.url:null)}
 })
}
function command(program,args,bytes){
 return new Promise((ok,fail)=>{
 const p=execFile(program,['-v','error','-protocol_whitelist','pipe','-f','mov','-i','pipe:0',...args],{timeout:9000,maxBuffer:3000000,encoding:'buffer',windowsHide:true},(e,out)=>e?fail(e):ok(out));
 p.stdin.on('error',()=>{});p.stdin.end(bytes)
 })
}
async function inspect(k){
 const v=live.get(k);
 if(!v||v.until<=Date.now())throw Error('请重新解析视频');
 const res=await fetch(v.url,{headers:{Range:'bytes=0-3145727'},redirect:'error',signal:AbortSignal.timeout(12000)});
 if(!res.ok){await res.body?.cancel();throw Error('视频链接已失效')}
 const chunks=[];let n=0;
 for await(const c of res.body){chunks.push(c);n+=c.length;if(n>=3145728)break}
 const buf=Buffer.concat(chunks);
 if(buf.toString('ascii',4,8)!=='ftyp')throw Error('不是有效 MP4');
 const info=JSON.parse(await command('ffprobe',['-show_entries','stream=codec_type,width,height,codec_name,avg_frame_rate:format=duration','-of','json'],buf));
 const video=info.streams.find(s=>s.codec_type==='video');
 if(!video?.width)throw Error('文件头未包含尺寸');
 const [a,b]=video.avg_frame_rate.split('/').map(Number);
 const size=Number(res.headers.get('content-range')?.split('/')[1]||(res.status===200?res.headers.get('content-length'):0));
 const duration=Number(info.format?.duration)||0;
 const meta={w:video.width,h:video.height,seconds:duration,bytes:size,fps:b?+(a/b).toFixed(2):0,codec:video.codec_name,audio:info.streams.find(s=>s.codec_type==='audio')?.codec_name};
 const jpg=await command('ffmpeg',['-frames:v','1','-vf','scale=min(1080\\,iw):-2','-q:v','3','-f','image2pipe','-c:v','mjpeg','pipe:1'],buf).catch(()=>null);
 const row=db.prepare('SELECT data FROM media WHERE k=?').get(k);
 if(!row)throw Error('记录已删除');
 db.prepare('UPDATE media SET data=?,cover=coalesce(?,cover) WHERE k=?').run(JSON.stringify({...JSON.parse(row.data),...meta}),jpg?.length?jpg:null,k);
 return {...meta,hasCover:!!jpg?.length}
}
function cover(k){return db.prepare('SELECT cover FROM media WHERE k=?').get(k)?.cover}
function act(path,body){
 if(path==='/storage')return storage();
 if(path==='/purge'){
  if(!['expired','idle'].includes(body.scope))throw Error('请选择清理范围');
  const result=media.sweep(body.scope==='idle');
  return {...storage(),result}
 }
 if(path==='/save')return save(body.rows);
 if(path==='/list')return list();
 if(path==='/inspect')return inspect(body.key);
 if(path==='/star'){db.prepare('UPDATE media SET fav=? WHERE k=?').run(body.fav?1:0,body.key);return {}}
 if(path==='/clear'){db.exec('DELETE FROM media');media.sweep(true);live.clear();tickets.clear();return {}}
 if(path==='/prepare'){
 const keys=new Set(body.keys);
 if(!keys.size||keys.size>50)throw Error('每批限 1–50 个唯一视频');
 const rows=list().filter(r=>keys.has(r.key));
 if(rows.length!==keys.size||rows.some(r=>!r.url))throw Error('所选视频需重新解析');
 const token=randomUUID();
 tickets.set(token,{total:rows.every(r=>r.bytes)?rows.reduce((s,r)=>s+r.bytes,0):0,rows:rows.map(({key,id,url,count})=>({key,id,url,count})),state:'ready',until:Date.now()+300000});
 return {token}
 }
 if(path==='/progress'){
 const t=tickets.get(body.token);
 return {state:t?.state||'expired',bytes:t?.bytes||0,total:t?.total||0,elapsed:t?.started?Date.now()-t.started:0}
 }
}
function sent(rows){for(const r of rows)db.prepare('UPDATE media SET sent=? WHERE k=?').run(Date.now(),r.key)}
setInterval(()=>{for(const m of [live,tickets])for(const [k,v] of m)if(v.until<Date.now()&&v.state!=='sending')m.delete(k)},60000).unref();
module.exports={storeVideo,act,cover,tickets,sent};

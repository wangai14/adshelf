const path=require('node:path'),os=require('node:os'),fs=require('node:fs'),crypto=require('node:crypto');
const exec=require('node:util').promisify(require('node:child_process').execFile);
const {names,detect}=require('./platforms');
const cache=new Map(),pending=new Map();
const max=250*1024*1024;
const base=fs.mkdtempSync(path.join(os.tmpdir(),'adshelf-'));
const keyFor=x=>crypto.createHash('sha256').update(x.platform+':'+x.id).digest('hex');
function remove(dir){
 if(path.dirname(dir)===base&&/^job-[\w-]+$/.test(path.basename(dir)))fs.rmSync(dir,{recursive:true,force:true,maxRetries:1})
}
function sweep(all=false){
 for(const [key,r] of cache)if(all||r.expires<Date.now()){
 try{remove(r.dir);cache.delete(key)}catch{}
 }}
setInterval(sweep,60000).unref();
process.on('exit',()=>{sweep(true);try{fs.rmdirSync(base)}catch{}});
function lookup(key){const r=cache.get(key);return r&&r.expires>Date.now()?r:null}
async function load(x,key,hd){
 sweep();
 if(cache.size+pending.size>=30||[...cache.values()].reduce((a,r)=>a+r.bytes,0)>1500*1024**2)throw Error('临时缓存已满，请稍后再试');
 const dir=fs.mkdtempSync(path.join(base,'job-'));
 const file=path.join(dir,'clip.mp4');
 try{
 const {stdout}=await exec(process.env.YTDLP_BIN||'yt-dlp',[
  '--ignore-config','--no-plugin-dirs','--no-playlist','--playlist-items','1','--max-filesize','250M',
  '--no-progress','--no-simulate','--no-cache-dir','--socket-timeout','12','--retries','1','--fragment-retries','1',
  '--match-filter','!is_live & !was_live & duration < 1801 & !has_drm',
  '--use-extractors','Facebook,FacebookReel,Instagram,TikTok,Youtube,Pinterest,Twitter,Vimeo,BiliBili,Douyin,XiaoHongShu,Weibo,Reddit',
  '-f','bv[ext=mp4][vcodec^=avc1]+ba[ext=m4a]/b[ext=mp4]/bv[ext=mp4]+ba[ext=m4a]',
  '--merge-output-format','mp4','--print','after_move:%(.{title,description,uploader,channel})j','-o','clip.%(ext)s','--',x.url
 ],{cwd:dir,windowsHide:true,timeout:125000,maxBuffer:2000000});
 if(!fs.existsSync(file))throw Error('未获得合适的 MP4，请检查视频时长、大小或是否为公开单条视频');
 const bytes=fs.statSync(file).size;
 if(!bytes||bytes>max)throw Error('视频大小超限');
 const {stdout:meta}=await exec('ffprobe',['-v','error','-protocol_whitelist','file','-f','mov','-show_entries','stream=codec_type,width,height,codec_name,avg_frame_rate:format=duration','-of','json',file],{timeout:12000,windowsHide:true});
 const info=JSON.parse(meta),v=info.streams.find(s=>s.codec_type==='video'),a=info.streams.find(s=>s.codec_type==='audio');
 if(!v?.width||!v.height||!a)throw Error('未检测到完整音视频轨道');
 if(hd&&Math.min(v.width,v.height)<720)throw Error('实际短边低于 720p');
 const data=JSON.parse(stdout.trim().split('\n').at(-1)),[n,d]=v.avg_frame_rate.split('/').map(Number);
 const jpg=await exec('ffmpeg',['-v','error','-protocol_whitelist','file,pipe','-f','mov','-i',file,'-frames:v','1','-vf','scale=min(900\\,iw):-2','-f','image2pipe','-c:v','mjpeg','pipe:1'],{encoding:'buffer',timeout:10000,maxBuffer:3000000,windowsHide:true}).then(r=>r.stdout).catch(()=>null);
 const row={key,id:x.platform+'_'+x.id,platform:x.platform,original:x.url,source:names[x.platform],title:String(data.title||'').slice(0,800),name:String(data.uploader||data.channel||names[x.platform]).slice(0,200),copy:String(data.description||'').slice(0,16000),w:v.width,h:v.height,codec:v.codec_name,audio:a.codec_name,bytes,seconds:+info.format.duration||0,fps:d?+(n/d).toFixed(2):0};
 cache.set(key,{row,jpg,dir,file,bytes,expires:Date.now()+1800000});
 return {row,jpg}
 }catch(e){
 try{remove(dir)}catch{}
 if(e.code==='ENOENT')throw Error('缺少解析或视频检测工具');
 if(e.killed)throw Error('处理超时');
 if(/^[\u4e00-\u9fff]/.test(e.message))throw e;
 if(/login|sign in|private|403|cookies/i.test(e.stderr||''))throw Error('平台要求登录或限制访问');
 throw Error('未获得公开 MP4，请检查链接、平台支持及音视频格式')
 }
}
async function acquire(url,hd){
 const x=detect(url);if(!x||x.platform==='ads')throw Error('请输入支持平台的视频详情链接');
 const key=keyFor(x),hit=lookup(key);
 if(!hit&&!pending.has(key))pending.set(key,load(x,key,hd).finally(()=>pending.delete(key)));
 const value=hit||await pending.get(key);
 if(hd&&Math.min(value.row.w,value.row.h)<720)throw Error('实际短边低于 720p');
 return value
}
function preview(k,req,res){
 const hit=lookup(k);
 if(!hit){res.writeHead(410);return res.end()}
 const range=req.headers.range,m=range?.match(/^bytes=(\d+)-(\d*)$/);
 const start=m?Number(m[1]):0,end=Math.min(m?.[2]?Number(m[2]):hit.bytes-1,hit.bytes-1);
 if(start>end||!Number.isSafeInteger(start)){res.writeHead(416);return res.end()}
 if(m)res.setHeader('Content-Range','bytes '+start+'-'+end+'/'+hit.bytes);
 res.writeHead(m?206:200,{'Content-Type':'video/mp4','Content-Length':end-start+1,'Accept-Ranges':'bytes'});
 require('node:stream').pipeline(fs.createReadStream(hit.file,{start,end}),res,()=>{})
}
module.exports={acquire,lookup,preview,sweep,keyFor};

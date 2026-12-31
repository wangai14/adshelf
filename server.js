const http=require('node:http'),fs=require('node:fs'),core=require('./core'),{chromium}=require('playwright-core'),{ZipFile}=require('yazl'),{Readable}=require('node:stream'),{pipeline}=require('node:stream/promises');
const media=require('./media');
const valid=id=>typeof id==='string'&&/^\d{5,25}$/.test(id);
const {resolve,extract,allowed}=require('./resolver');
async function video(url,signal){
 if(typeof url!=='string'||!allowed(url))throw Error('仅接受 Facebook 视频地址');
 const u=new URL(url);if(u.username||u.password||u.port||u.href.length>12000)throw Error('地址异常');
 const r=await fetch(u,{redirect:'error',signal});
 if(r.status!==200||r.headers.has("content-range")||! /^(video\/mp4|application\/octet-stream)\b/i.test(r.headers.get('content-type')||'')) {await r.body?.cancel();throw Error('视频地址已失效或限制访问，请重新获取')}
 return Readable.fromWeb(r.body)
}
function openVideo(row,signal){
 if(row.key&&row.url==='/preview/'+row.key){
  const hit=media.lookup(row.key);
  if(!hit||hit.row.id!==row.id)throw Error('缓存已过期，请更新');
  return Promise.resolve(fs.createReadStream(hit.file,{signal}))
 }
 return video(row.url,signal)
}
async function download(rows,res,trusted=false){
 if(!Array.isArray(rows)||!rows.length||rows.length>50||rows.some(r=>!valid(r?.id)&&!(trusted&&media.lookup(r?.key)?.row.id===r?.id&&/^[a-z]+_[a-zA-Z0-9_-]+$/.test(r.id))))throw Error('每批限 1–50 条');
 const ac=new AbortController(),signal=AbortSignal.any([ac.signal,AbortSignal.timeout(300000)]);
 res.on('close',()=>ac.abort());
 const name=(r,i)=>r.id+(valid(r.id)?'_reuse'+(parseInt(r.count,10)||1):'')+'_'+(i+1)+'.mp4';
 const first=await openVideo(rows[0],signal);
 res.setHeader('Content-Disposition','attachment; filename="'+(rows.length===1?name(rows[0],0):'AdShelf.zip')+'"');
 if(rows.length===1){res.setHeader('Content-Type','video/mp4');return pipeline(first,res)}
 res.setHeader('Content-Type','application/zip');
 const z=new ZipFile();z.on('error',()=>res.destroy());
 const finished=pipeline(z.outputStream,res);
 z.addReadStream(first,name(rows[0],0),{compress:false});
 first.on('error',()=>res.destroy());
 rows.slice(1).forEach((r,i)=>z.addReadStreamLazy(name(r,i+1),{compress:false},cb=>{
 Promise.resolve().then(()=>openVideo(r,signal)).then(stream=>{stream.on('error',()=>res.destroy());cb(null,stream)},()=>cb(Error('视频读取失败')))
 }));
 z.end();await finished
}
const pages={'/platforms.js':['platforms.js','text/javascript'],'/':['index.html','text/html'],'/style.css':['style.css','text/css'],'/app.js':['app.js','text/javascript']};
const lib=require('./library');
let active=0,jobs=0;
const password=process.env.SHELF_PASSWORD;
if(process.env.HOST&&!['127.0.0.1','localhost','::1'].includes(process.env.HOST)&&!password)throw Error('对外监听需设置 SHELF_PASSWORD');

const server=http.createServer(async(req,res)=>{
 if(password && req.headers.authorization!=='Basic '+Buffer.from('admin:'+password).toString('base64')){
 res.writeHead(401,{'WWW-Authenticate':'Basic realm="AdShelf"'});return res.end()}
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
 res.setHeader('Content-Security-Policy',"default-src 'self'; media-src 'self' https://*.fbcdn.net; frame-ancestors 'none'; object-src 'none'; base-uri 'none'");
 const path=req.url.split('?')[0];
 if(req.method==='GET'&&/^\/preview\/[a-f0-9]{64}$/.test(path))return media.preview(path.slice(9),req,res);
 if(req.method==='GET'&&Object.hasOwn(pages,path)){
 const [file,mime]=pages[path];res.setHeader('Content-Type',mime+'; charset=utf-8');return res.end(fs.readFileSync(__dirname+'/'+file))}
 if(req.method==='GET'&&/^\/cover\/[a-f0-9]{64}$/.test(path)){
 const jpg=lib.cover(path.slice(7));res.writeHead(jpg?200:404,{'Content-Type':'image/jpeg'});return res.end(jpg)}
 if(req.method==='GET'&&path.startsWith('/file/')){
 const t=lib.tickets.get(path.slice(6));
 if(!t||t.state!=='ready'||t.until<Date.now()){res.writeHead(410);return res.end()}
 if(jobs>=2){t.state='failed';res.writeHead(429);return res.end()}
 t.state='sending';jobs++;t.started=Date.now();t.bytes=0;
 const write=res.write.bind(res);res.write=(chunk,...args)=>{t.bytes+=chunk.length;return write(chunk,...args)};
 try{await download(t.rows,res,true);lib.sent(t.rows);t.state='sent'}
 catch{t.state='failed';if(res.headersSent)res.destroy();else{res.writeHead(422);res.end()}}
 finally{jobs--;t.rows=[];t.until=Date.now()+300000}return
 }
 if(req.method!=='POST'||!['/storage','/purge','/expand','/video','/resolve','/download','/save','/list','/star','/inspect','/clear','/prepare','/progress'].includes(path)||req.headers['content-type']!=='application/json'||req.headers['sec-fetch-site']==='cross-site'){res.writeHead(404);return res.end()}
 const heavy=["/expand","/video","/resolve","/download","/inspect"].includes(path);
 if(heavy&&active>=4){res.writeHead(429);return res.end('服务器忙，请稍后再试')}
 if(heavy)active++;
 try{
 let buf='';req.setEncoding('utf8');for await(const part of req){buf+=part;if(buf.length>12000000)throw Error('提交内容过大')}
 const body=JSON.parse(buf);
 if(path==='/expand'){
  const url=await media.expand(body.url);
  res.setHeader('Content-Type','application/json');
  res.end(JSON.stringify({url}))
 }
 else if(path==='/video'){
  const value=await media.acquire(body.url,body.minQuality||body.hdOnly===true);
  res.setHeader('Content-Type','application/json;charset=utf-8');
  res.end(JSON.stringify(lib.storeVideo(value)))
 }
 else if(path==='/download')await download(body.rows.map(({id,url,count})=>({id,url,count})),res);
 else if(path!=='/resolve'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify(await lib.act(path,body)))}
 else{if(!valid(body.id))throw Error('广告编号格式错误');res.setHeader('Content-Type','application/json;charset=utf-8');res.end(JSON.stringify(await resolve(body.id,body.hdOnly===true)))}
 }catch(e){
 if(res.headersSent)return res.destroy();
 res.removeHeader('Content-Disposition');res.writeHead(422,{'Content-Type':'text/plain;charset=utf-8'});
 res.end(/^[\u4e00-\u9fa5]|^Facebook 返回/.test(e.message)?e.message:'服务器读取失败，请检查浏览器运行环境、网络或链接有效期。')
 }finally{if(heavy)active--}
});
if(require.main===module)server.listen(Number(process.env.PORT||8920),process.env.HOST||'127.0.0.1');
module.exports={server,extract};

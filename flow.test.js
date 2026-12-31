process.env.SHELF_DB=':memory:';const {chromium}=require('playwright-core'),{execFileSync}=require('node:child_process'),assert=require('node:assert/strict'),fs=require('node:fs');
const resolver=require('./resolver'),core=require('./core');
async function run(){
 const mp4=execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=c=green:s=320x240:d=1','-c:v','mpeg4','-movflags','frag_keyframe+empty_moov','-f','mp4','pipe:1']);
 const url='https://video.xx.fbcdn.net/test.mp4';
 global.fetch=async u=>{assert.equal(String(u),url);return new Response(mp4,{headers:{'Content-Type':'video/mp4'}})};
 resolver.resolve=async id=>{
 const rows=await resolver.choose(resolver.extract(JSON.stringify({ad_archive_id:id,snapshot:{page_name:'Sample',videos:[{video_hd_url:url}]}}),id),id,true);
 return {csv:core.buildCsvManifest(rows),info:{'/test.mp4':'广告数据 · HD 源'}}
 };
 const {server}=require('./server');
 const b=await chromium.launch(process.platform==='win32'?{channel:'chrome'}:{chromiumSandbox:true});
 try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const t=await b.newPage();t.setDefaultTimeout(5000);
 await t.route('https://**/*',r=>r.abort());
 await t.goto('http://127.0.0.1:'+server.address().port);
 await t.fill('textarea','1234567890123456');await t.check('#hd');await t.click('#go');
 await t.waitForSelector('article');assert.match(await t.innerText('article'),/HD 源/);
 await t.check('.lower input');
 const [d]=await Promise.all([t.waitForEvent('download'),t.click('#download')]);
 assert.match(d.suggestedFilename(),/^1234567890123456_/);
 assert.deepEqual(fs.readFileSync(await d.path()),mp4);
 console.log('PASS: local MP4 -> mock response -> UI -> browser download (identical bytes)')
 }finally{server.close();await b.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})

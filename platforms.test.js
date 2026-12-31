process.env.SHELF_DB=':memory:';
const {detect,names}=require('./platforms'),assert=require('node:assert/strict');
const examples=['facebook.com/ads/library/?id=123456','facebook.com/reel/123456','www.instagram.com/reel/Ab_cd/','www.tiktok.com/@example/video/123456','youtu.be/abc12345678','pinterest.com/pin/123456','x.com/example/status/123456','vimeo.com/123456','www.bilibili.com/video/BV123abc','www.douyin.com/video/123456','www.xiaohongshu.com/explore/abcdefabcdefabcdefabcdef','weibo.com/123456/abc','reddit.com/r/example/comments/abcd/test'];
for(const [i,name] of Object.keys(names).entries()){
 const t=detect('https://'+examples[i]+'#ignored');
 assert.equal(t.platform,name);assert.deepEqual(detect(t.url),t)
}
for(const u of ['file:///etc/hosts','https://127.0.0.1/123456','https://vimeo.com.evil.test/123','https://vimeo.com:8080/123','https://user@vimeo.com/123','https://youtube.com/playlist?list=id','https://instagram.com/explore','https://www.facebook.com/ads/library/?q=abc'])assert.equal(detect(u),null);
assert.equal(detect('https://www.youtube.com/shorts/abc12345678?si=param').url,'https://www.youtube.com/watch?v=abc12345678');
const cp=require('node:child_process'),{promisify}=require('node:util'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright-core');
const mp4=cp.execFileSync('ffmpeg',['-loglevel','error','-f','lavfi','-i','color=c=blue:s=320x240:d=1','-f','lavfi','-i','anullsrc=d=1','-c:a','aac','-c:v','libx264','-movflags','frag_keyframe+empty_moov','-f','mp4','pipe:1']);
const silent=cp.execFileSync('ffmpeg',['-loglevel','error','-f','lavfi','-i','color=c=red:s=320x240:d=1','-an','-c:v','libx264','-movflags','frag_keyframe+empty_moov','-f','mp4','pipe:1']);
const old=cp.execFile,normal=promisify(old);
function stub(...args){return old(...args)}
stub[promisify.custom]=async(bin,args,opts)=>{
 if(bin==='ffprobe'||bin==='ffmpeg')return normal(bin,args,opts);
 assert.match(args.at(-1),/^https:\/\/(www\.instagram\.com|vimeo\.com)\//);
 fs.writeFileSync(path.join(opts.cwd,'clip.mp4'),args.at(-1).includes('instagram.com')?silent:mp4);
 return {stdout:JSON.stringify({title:'Demo',uploader:'Test'})}
};
cp.execFile=stub;
const {server}=require('./server'),media=require('./media');
cp.execFile=old;
async function test(){
 const {short,collect}=require('./platforms');
 assert.equal(short('https://v.douyin.com.evil.org/abc'),null);
 assert.equal(short('https://vm.tiktok.com/abc?x=1').url,'https://vm.tiktok.com/abc');
 assert.equal(collect('分享：https://vimeo.com/123456，看看！\nhttps://vimeo.com/123456?a=1').duplicates,1);
 const link='https://v.douyin.com/xyz/';
 const redirect=location=>async()=>new Response(null,{status:302,headers:{location}});
 assert.equal(await media.expand(link,redirect('https://www.douyin.com/video/123456?utm=abc')),'https://www.douyin.com/video/123456');
 await assert.rejects(media.expand(link,redirect('http://127.0.0.1/')),/未展开/);
 await assert.rejects(media.expand(link,redirect('https://vimeo.com/123456')),/未展开/);
 const b=await chromium.launch(process.platform==='win32'?{channel:'chrome'}:{chromiumSandbox:true});
 try{
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 const base='http://127.0.0.1:'+server.address().port,t=await b.newPage();
 t.setDefaultTimeout(12000);
 const errors=[];t.on('pageerror',e=>errors.push(e.message));
 await t.goto(base);await t.click('#sites');assert.equal(await t.locator('#examples strong').count(),13);await t.click('#dismiss');
 await t.fill('textarea','https://vimeo.com/123456\nhttps://www.instagram.com/reel/123456/\nhttps://vimeo.com/123456?utm=test');
 await t.click('#go');await t.locator('article').nth(1).waitFor();
 assert.equal(await t.locator('article').count(),2);
 assert.match(await t.innerText('#grid'),/无音轨/);
 await t.selectOption('#platform','vimeo');assert.equal(await t.locator('article').count(),1);
 assert.match(await t.innerText('.spec'),/320×240/);
 const url=await t.locator('article video').getAttribute('src');
 const range=await fetch(base+url,{headers:{range:'bytes=0-99'}});assert.equal(range.status,206);assert.equal((await range.arrayBuffer()).byteLength,100);
 await t.selectOption('#platform','');await t.check('.lower input');
 const [dl]=await Promise.all([t.waitForEvent('download'),t.click('#download')]);
 const zip=fs.readFileSync(await dl.path());assert.equal(zip.readUInt16LE(zip.length-12),2);
 for(const width of [375,1280]){
 await t.setViewportSize({width,height:840});assert.ok(await t.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth))
 }
 await t.click('#quick');
 await t.selectOption('#minimum','1080');
 await t.fill('textarea','分享视频：https://vimeo.com/123456，点击查看！');
 await t.click('#go');await t.waitForSelector('#retry:enabled');
 assert.match(await t.innerText('#queue'),/240px/);
 assert.equal(await t.locator('article').count(),0);
 await t.selectOption('#minimum','0');
 let calls=0;
 await t.route('**/video',r=>++calls===1?r.fulfill({status:429,body:'服务器忙'}):r.continue());
 await t.click('#retry');await t.waitForSelector('article');
 assert.equal(calls,2);
 assert.equal(await t.locator('article').count(),1);
 assert.ok(await t.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
 await t.click('#pro');assert.equal(await t.locator('article').count(),2);
 const lib=require('./library');
 const before=lib.act('/storage',{});
 assert.equal(before.count,2);
 assert.ok(before.bytes>0&&before.database>=before.covers&&before.covers>0);
 assert.throws(()=>lib.act('/purge',{}));
 const saved=lib.act('/list',{})[0];
 lib.act('/star',{key:saved.key,fav:true});
 const ticket=lib.act('/prepare',{keys:[saved.key]});
 const partial=lib.act('/purge',{scope:'idle'});
 assert.equal(partial.result.skipped,1);
 assert.equal(partial.count,1);
 lib.tickets.delete(ticket.token);
 assert.equal(lib.act('/purge',{scope:'expired'}).result.removed,0);
 await t.click('#storage');
 await t.waitForSelector('#idle:enabled');
 assert.match(await t.innerText('#spaceCount'),/1 \/ 50/);
 await t.setViewportSize({width:375,height:800});
 assert.ok(await t.evaluate(()=>document.querySelector('#space').scrollWidth<=document.querySelector('#space').clientWidth));
 t.once('dialog',d=>d.accept());
 await t.click('#idle');
 await t.waitForFunction(()=>document.querySelector('#spaceNote').textContent.includes('已清理 1 条'));
 const after=lib.act('/storage',{});
 assert.equal(after.bytes,0);assert.equal(after.records,2);assert.equal(after.covers,before.covers);
 assert.ok(lib.act('/list',{}).some(r=>r.key===saved.key&&r.fav&&!r.url));
 await t.click('#spaceClose');
 assert.deepEqual(errors,[]);
 console.log('PASS: 13 routes, invalid links, mixed queue, distinct IDs, filtering, FFprobe, preview range, ZIP and responsive layout')
 }finally{await b.close();server.close();media.sweep(true)}
}
test().catch(e=>{console.error(e);process.exitCode=1});

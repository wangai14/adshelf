const assert=require('node:assert/strict');
const {extract,choose,probe,browserRead,ytRecords,allowed}=require('./resolver');
const id='1234567890123456',hd='https://video.xx.fbcdn.net/hd.mp4',sd=hd.replace('hd','sd');
const json=JSON.stringify({ad_archive_id:id,snapshot:{body:{text:'文案'},videos:[{video_hd_url:hd,video_sd_url:sd}]}});
async function test(){
 const r=extract(json,id);
 assert.equal(r.length,1);
 assert.equal((await choose(r,id,false,async()=>true))[0].hdUrl,hd);
 assert.equal((await choose(r,id,false,async u=>u===sd))[0].quality,'SD 源');
 assert.equal((await choose(r,id,true,async u=>u===sd)).length,0);
 assert.equal(extract(json,'99999').length,0);
 assert.equal(allowed(hd+'?bytestart=1'),false);
 assert.equal(allowed('https://fbcdn.net.example.org/hd.mp4'),false);
 const y={id,formats:[{format_id:'hd',url:hd}]};
 assert.equal(ytRecords(y,id)[0].hdUrl,hd);
 assert.equal(ytRecords(y,'11111').length,0);
 const save=global.fetch;
 global.fetch=async()=>new Response('1234ftypisom',{headers:{'Content-Type':'video/mp4'}});
 assert.equal(await probe(hd),true);
 global.fetch=async()=>new Response('<html>error!</html>',{headers:{'Content-Type':'video/mp4'}});
 assert.equal(await probe(hd),false);global.fetch=save;
 const fixture=body=>route=>route.request().resourceType()==='document'?route.fulfill({contentType:'text/html',body}):route.fulfill({contentType:'video/mp4',body:'1234ftypisom'});
 const j=await browserRead(id,fixture('<script type="application/json">'+json+'</script>'));
 assert.equal(j[0].hdUrl,hd);
 const v=await browserRead(id,fixture('<div>Library ID: '+id+'<video src="'+hd+'"></video></div><div>Library ID: 123456<video src="'+sd+'"></video></div>'));
 assert.equal(v.length,1);assert.equal(v[0].hdUrl,hd);
 console.log('PASS: browser JSON, DOM/ID, '+v[0].source+', quality fallback, yt-dlp metadata, MP4 probe');
}
test().catch(e=>{console.error(e);process.exitCode=1})

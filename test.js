process.env.SHELF_DB=':memory:';const {server,extract}=require('./server'),assert=require('node:assert/strict');
const id='123456789',url='https://video.xx.fbcdn.net/test.mp4',fixture={ad_archive_id:id,snapshot:{videos:[{video_hd_url:url}]}};
assert.equal(extract(JSON.stringify(fixture),id)[0].hdUrl,url);
assert.equal(extract('<script type="application/json">'+JSON.stringify(fixture)+'</script>',id).length,1);
assert.equal(extract(JSON.stringify(fixture),'12345789').length,0);
const request=global.fetch;
global.fetch=async u=>{assert.equal(u.hostname,'video.xx.fbcdn.net');return new Response('fixture',{headers:{'Content-Type':'video/mp4'}})};
server.listen(0,'127.0.0.1',async()=>{
 try{
 const post=(path,body)=>request('http://127.0.0.1:'+server.address().port+'/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 assert.equal((await post('resolve',{id:'bad'})).status,422);
 assert.equal((await post('download',{rows:[{id,url:'https://example.com/test.mp4'}]})).status,422);
 assert.equal(await (await post('download',{rows:[{id,url}]})).text(),'fixture');
 const z=await post('download',{rows:[{id,url},{id,url}]});
 const bytes=Buffer.from(await z.arrayBuffer());
 assert.equal(bytes.subarray(0,2).toString(),'PK');
 assert.equal(bytes.readUInt16LE(bytes.length-12),2);
 console.log('PASS: JSON/HTML/id boundary/domain check/MP4 and ZIP fixtures')
 }finally{server.close()}
});

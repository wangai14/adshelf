process.env.SHELF_DB=':memory:';
const {act}=require('./library'), assert=require('node:assert/strict');
const url='https://video.xx.fbcdn.net/id/movie.mp4?sig=one';
const [key]=act('/save',{rows:[{url,id:'123456',copy:'A'},{url:url.replace('one','two'),id:'654321',copy:'B'}]});
assert.equal(act('/list').length,1);
act('/star',{key,fav:true});
act('/save',{rows:[{url,id:'123456'}]});
const [r]=act('/list');
assert.equal(r.fav,true);assert.equal(r.count,2);assert.equal(r.ads['654321'].copy,'B');assert.equal(r.ads['123456'].copy,'A');
assert.deepEqual(act('/save',{rows:[{id:'123456',url:'https://example.org/sample.mp4'}]}),[]);
act('/clear');assert.equal(act('/list').length,0);
console.log('PASS: unique media, two IDs, separate copies, reimport, star, URL rejection, isolated clear')

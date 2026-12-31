// One router for the browser and server. Rebuild URLs, never forward arbitrary user parameters.
(function(root){
 const names={ads:'FB 广告库',facebook:'Facebook',instagram:'Instagram',tiktok:'TikTok',youtube:'YouTube',pinterest:'Pinterest',twitter:'X / Twitter',vimeo:'Vimeo',bilibili:'哔哩哔哩',douyin:'抖音',xiaohongshu:'小红书',weibo:'微博',reddit:'Reddit'};
 function detect(s){
  const ad=id=>/^\d{5,25}$/.test(id||'')?{platform:'ads',id,url:'https://www.facebook.com/ads/library/?id='+id}:null;
  if(typeof s!=='string'||s.length>2048)return null;
  if(ad(s))return ad(s);
  let u;try{u=new URL(s)}catch{return null}
  if(!['https:','http:'].includes(u.protocol)||u.username||u.password||u.port)return null;
  const h=u.hostname.replace(/^(www|m|mobile)\./,''),p=u.pathname.replace(/\/$/,''),q=k=>u.searchParams.get(k)||'';
  function item(platform,id,url){return id.length>96?null:{platform,id,url:'https://'+url}}
  let m;
  if(h==='facebook.com'){
   if(p==='/ads/library')return ad(q('id')||q('ad_archive_id'));
   const id=p==='/watch'||p==='/video.php'?q('v'):p.match(/^\/(?:reel|(?:[\w.-]+\/)?videos)\/(\d+)$/)?.[1];
   if(/^\d+$/.test(id||''))return item('facebook',id,'www.facebook.com/watch/?v='+id)
  }
  if(h==='youtube.com'||h==='youtu.be'){
   const id=h==='youtu.be'?p.slice(1):p==='/watch'?q('v'):p.match(/^\/(?:shorts|embed)\/([\w-]+)$/)?.[1];
   if(/^[\w-]{11}$/.test(id||''))return item('youtube',id,'www.youtube.com/watch?v='+id)
  }
  if(h==='instagram.com'&&(m=p.match(/^\/(reel|p|tv)\/([\w-]+)$/)))return item('instagram',m[2],'www.instagram.com'+p+'/');
  if(h==='tiktok.com'&&(m=p.match(/^\/@[\w.-]+\/video\/(\d+)$/)))return item('tiktok',m[1],'www.tiktok.com'+p);
  if(h==='pinterest.com'&&(m=p.match(/^\/pin\/(?:[\w-]+--)?(\d+)$/)))return item('pinterest',m[1],'www.pinterest.com/pin/'+m[1]+'/');
  if(['twitter.com','x.com'].includes(h)&&(m=p.match(/^\/(?:\w+|i\/web)\/status\/(\d+)$/)))return item('twitter',m[1],'x.com'+p);
  if(h==='vimeo.com'&&(m=p.match(/^\/(\d+)$/)))return item('vimeo',m[1],h+p);
  if(h==='bilibili.com'&&(m=p.match(/^\/video\/(BV[a-zA-Z0-9]+|av\d+)$/)))return item('bilibili',m[1],'www.bilibili.com'+p);
  if(h==='douyin.com'&&(m=p.match(/^\/video\/(\d+)$/)))return item('douyin',m[1],'www.douyin.com'+p);
  if(h==='xiaohongshu.com'&&(m=p.match(/^\/(?:explore|discovery\/item)\/([a-fA-F0-9]{24})$/)))return item('xiaohongshu',m[1],'www.xiaohongshu.com/explore/'+m[1]);
  if(h==='weibo.com'&&(m=p.match(/^\/(\d+)\/([a-zA-Z0-9]+)$/)))return item('weibo',m[1]+'_'+m[2],h+p);
  if(h==='reddit.com'&&(m=p.match(/^\/r\/(\w+)\/comments\/([a-z0-9]+)(?:\/[\w-]+)?$/)))return item('reddit',m[2],'www.reddit.com/r/'+m[1]+'/comments/'+m[2]+'/');
  return null
 }
 const shortHosts=new Map([['vm.tiktok.com','tiktok'],['vt.tiktok.com','tiktok'],['v.douyin.com','douyin'],['b23.tv','bilibili'],['xhslink.com','xiaohongshu'],['pin.it','pinterest']]);
 function short(s){
  if(typeof s!=='string'||s.length>2048)return null;
  try{
   const u=new URL(s),platform=shortHosts.get(u.hostname);
   if(!platform||u.protocol!=='https:'||u.port||u.username||u.password||!/^\/(?:a\/)?[\w-]{3,96}\/?$/.test(u.pathname))return null;
   return {platform,url:u.origin+u.pathname,id:u.pathname.split('/').filter(Boolean).pop()}
  }catch{return null}
 }
 function collect(text){
  const out=[],seen=new Set();let duplicates=0;
  const sharing=/https?:\/\//i.test(text);
  for(const line of text.split(/\r?\n/)){
   const links=line.match(/https?:\/\/[^\s<>"'，。！？、；（）【】「」\u4e00-\u9fff]+/gi);
   if(sharing&&!links&&!/^\s*\d{5,25}(?:\s+\d{5,25})*\s*$/.test(line))continue;
   for(const token of links||line.trim().split(/\s+/)){
    if(!token)continue;
    const raw=token.replace(/[.,;!?)\]}]+$/,''),x=detect(raw),k=x?x.platform+':'+x.id:short(raw)?.url||raw;
    if(seen.has(k)){duplicates++;continue}
    seen.add(k);out.push(raw)
   }
  }
  return {out,duplicates}
 }
 const api={names,detect,short,collect};
 if(typeof module!=='undefined')module.exports=api;else root.Sites=api;
})(globalThis);

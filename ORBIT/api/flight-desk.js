// Fixed sources. JPL requests are serial to respect Horizons usage limits.
async function get(url,json=true){
 const r=await fetch(url,{signal:AbortSignal.timeout(6500)});
 if(!r.ok)throw Error('Source unavailable');
 return json?r.json():r.text();
}
function plain(s){
 return s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1').replace(/<[^>]*>/g,' ')
 .replace(/&#(\d+);/g,(_,n)=>String.fromCharCode(n)).replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/\s+/g,' ').trim();
}
async function reports(name,url){
 const raw=await get(url,false);
 const parts=name==='ISRO'?raw.split(/<tr\b[^>]*>/i):raw.split('<item>');
 const items=[];
 for(const part of parts.slice(1)){
   const field=k=>plain(part.match(new RegExp('<'+k+'>([\\s\\S]*?)</'+k+'>','i'))?.[1]||'');
   const title=name==='ISRO'?plain(part.match(/<a\b[^>]*>([\s\S]+?)<\/a>/i)?.[1]||''):field('title');
   const date=name==='ISRO'?plain(part.match(/class="date\d+"[^>]*>([\s\S]*?)<\/td>/)?.[1]||''):field('pubDate');
   const path=name==='ISRO'?part.match(/href="([^"]+)"/)?.[1]:field('link');
   if(!title||!path||!Number.isFinite(Date.parse(date)))continue;
   const href=new URL(path,url);
   if(href.origin!==new URL(url).origin)continue;
   if(name!=='NASA ISS'&&!/launch|telescope|mission|satellite|spacecraft|artemis|mars|rover|orbit|moon|astronaut|station|hubble|voyager|perseverance|osiris|rocket|webb|probe|ariane|sentinel|hera |dimorphos|lvm3|pslv|gaganyaan|chandrayaan|aditya|gslv|sslv/i.test(title))continue;
   const summary=name==='NASA ISS'?field('description'):null;
   items.push({name,title,date:Date.parse(date),href:href.href,summary:summary?.length>205?summary.slice(0,205).replace(/\s+\S*$/,'')+'…':summary});
   if(items.length===4)break;
 }
 return items;
}
async function range(id){
 const day=new Date().toISOString().slice(0,10);
 const tomorrow=new Date(Date.parse(day)+86400000).toISOString().slice(0,10);
 const params=new URLSearchParams({format:'json',COMMAND:String(id),CENTER:'500@399',QUANTITIES:'20',START_TIME:day,STOP_TIME:tomorrow,STEP_SIZE:'1d'});
 const data=await get('https://ssd.jpl.nasa.gov/api/horizons.api?'+params);
 const rows=data.result.split('$$SOE')[1].split('$$EOE')[0].trim().split('\n');
 const au=rows.map(s=>Number(s.trim().split(/\s+/).at(-2)));
 if(au.length!==2||!au.every(n=>n>0&&n<1000))throw Error();
 return {id,day,au};
}
module.exports=async(req,res)=>{
 const {feed}=req.query;
 try{
   let data;
   if(feed==='launch'){
     const result=await get('https://ll.thespacedevs.com/2.3.0/launches/upcoming/?limit=10&mode=list');
     data=result.results.filter(r=>Date.parse(r.net)>Date.now()).map(r=>[r.name,r.net,r.status.name,r.net_precision?.name]);
   }else if(feed==='station'){
     data=await reports('NASA ISS','https://www.nasa.gov/blogs/spacestation/feed/');
   }else if(feed==='news'){
     const sources=[['NASA','https://www.nasa.gov/feed/'],['ESA','https://www.esa.int/rssfeed/TopNews'],['ISRO','https://www.isro.gov.in/Press.html']];
     data=(await Promise.allSettled(sources.map(s=>reports(...s)))).flatMap(x=>x.value||[]).sort((a,b)=>b.date-a.date);
   }else if(feed==='fx'){
     const fx=await get('https://open.er-api.com/v6/latest/USD');
     data={rate:fx.rates.INR,date:fx.time_last_update_unix*1000};
   }else if(['-96','-159','-49','-98','-64'].includes(feed)){
     data=await range(Number(feed));
   }else if(feed==='voyager'){
     data=[];
     for(const id of [-31,-32])try{data.push(await range(id))}catch{}
   }else return res.status(400).json({});
   if(Array.isArray(data)&&!data.length)throw Error();
   res.setHeader('Cache-Control','public, s-maxage='+(['launch','station'].includes(feed)?600:feed==='news'?1800:3600));
   res.json({data,checked:Date.now()});
 }catch{res.status(503).json({})}
};

module.exports = require('../server/public-cache.cjs').cachePublic('flight-desk', module.exports);

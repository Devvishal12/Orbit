// Fixed RSS sources only. Return plain text and verified publisher links.
const feeds = [
  ['NASA · Solar Cycle 25', 'https://science.nasa.gov/blogs/solar-cycle-25/feed/'],
  ['NASA · Parker Solar Probe', 'https://science.nasa.gov/blogs/parker-solar-probe/feed/'],
  ['ScienceDaily', 'https://www.sciencedaily.com/rss/space_time/sun.xml']
];
const solar = /\b(?:the sun|our sun|sunspots?|sunlight|solar (?:wind|storms?|flares?|activity|cycle|probe|orbiter|corona|surface|eclipse|magnetic)|coronal mass ejections?|heliosphere|geomagnetic storms?)\b/i;
function plain(raw) {
  const entities = {amp:'&',quot:'"',apos:"'",lt:'<',gt:'>',nbsp:' '};
  return raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1')
    .replace(/&(#x[\da-f]+|#\d+|\w+);/gi,(full,key)=>{
      if(key[0]!=='#')return Object.hasOwn(entities,key)?entities[key]:full;
      const n=Number(key.slice(1).replace(/^x/i,'0x'));
      return n<=0x10ffff?String.fromCodePoint(n):'';
    }).replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
}
async function readFeed([source,url]){
  const response=await fetch(url,{signal:AbortSignal.timeout(6500)});
  if(!response.ok)throw Error('RSS unavailable');
  const xml=await response.text();
  const articles=[];
  for(const [,item] of xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)){
    const field=name=>plain(item.match(new RegExp('<'+name+'>([\\s\\S]*?)</'+name+'>','i'))?.[1]||'');
    const title=field('title'),link=field('link'),published=Date.parse(field('pubDate'));
    if(!title||!link.startsWith(new URL(url).origin+'/')||!Number.isFinite(published)||published>Date.now())continue;
    const text=field('description');
    if(source==='ScienceDaily'&&!solar.test(title))continue;
    if(source==='ScienceDaily · Small bodies'&&!/(asteroid|meteor|comet|3I[/]ATLAS|Bennu|Ryugu|Dimorphos)/i.test(title))continue;
    const summary=text.length>165?text.slice(0,165).replace(/\s+\S*$/,'')+'…':text;
    articles.push({source,title,link,published,summary});
  }
  return articles;
}
module.exports=async function news(req,res){
  const sources=req.query.topic==='rocks' ? [['ScienceDaily · Small bodies','https://www.sciencedaily.com/rss/space_time/asteroids,_comets_and_meteors.xml']] : feeds;
  const results=await Promise.allSettled(sources.map(readFeed));
  const unique=new Map();
  for(const result of results)for(const item of result.value||[])unique.set(item.link,item);
  const articles=[...unique.values()].sort((a,b)=>b.published-a.published).slice(0,12);
  if(!articles.length)return res.status(503).json({articles:[]});
  res.setHeader('Cache-Control','public, max-age=0, s-maxage=600, stale-while-revalidate=60');
  res.json({articles,checked:Date.now(),partial:results.some(r=>!r.value?.length)});
};

module.exports = require('../server/public-cache.cjs').cachePublic('sun-news', module.exports);

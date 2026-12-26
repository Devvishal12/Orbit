// Upstream addresses are fixed. Only international spacecraft IDs are accepted.
module.exports=async function record(req,res){
 const fetchText=async url=>{
   const response=await fetch(url,{signal:AbortSignal.timeout(7200)});
   if(!response.ok)throw Error('Source unavailable');
   return response.text();
 };
 try{
   if(req.query.crew==='iss'){
     const [missions,rides,astro]=await Promise.all(['missions','rides','astro'].map(file=>fetchText('https://planet4589.org/space/astro/tsv/'+file+'.tsv')));
     const rows=text=>text.split('\n').filter(line=>line.includes('\t')&&!line.startsWith('#')).map(line=>line.split('\t').map(v=>v.trim()));
     const station=new Set(rows(missions).filter(m=>m[10]==='ISS'&&m[6]==='-').map(m=>m[0]));
     const active=new Set(rows(astro).filter(p=>p[10]?.endsWith('*')).map(p=>p[0]));
     const crew=rows(rides).filter(r=>station.has(r[5])&&active.has(r[11])&&r[13]?.endsWith('*')).map(r=>[r[11],r[7].split(',')[0],r[4],r[6]]);
     const asOf=astro.match(/# Updated (\d{4} +\w+ +\d+)/)?.[1];
     if(!crew.length||!asOf)throw Error();
     res.setHeader('Cache-Control','public, s-maxage=3600');
     return res.json({asOf,crew});
   }
   const id=String(req.query.id||'');
   if(!/^\d{4}-\d{3}[A-Z]{1,3}$/.test(id))return res.status(400).json({});
   const html=await fetchText('https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id='+id);
   const text=html.split('<h2>Description</h2>')[1]?.split(/<\/div>|<h2>/)[0];
   if(!text||!html.includes(id))return res.status(404).json({});
   const clean=s=>s.replace(/<\/?(?:p|h\d|br)\b[^>]*>/gi,'\n').replace(/<[^>]+>/g,' ').replace(/&amp;/g,'&').replace(/&nbsp;/g,' ').replace(/&quot;/g,'"').replace(/[ \t]+/g,' ').trim();
   const facts=html.split('<h2>Facts in Brief</h2>')[1]?.split('<h2>')[0]||'';
   res.setHeader('Cache-Control','public, s-maxage=86400');
   res.json({description:clean(text),facts:clean(facts)});
 }catch{res.status(503).json({})}
};

module.exports = require('../server/public-cache.cjs').cachePublic('mission-record', module.exports);

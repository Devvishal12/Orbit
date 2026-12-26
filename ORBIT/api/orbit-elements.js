const satelliteIds = new Set(require('../earth-satellite-catalog.json').map(([id]) => String(id)));
// Cache each public orbit separately; no observer coordinates leave the browser.
module.exports=async(req,res)=>{
 const id=String(req.query.id);
 if(!satelliteIds.has(id))return res.status(400).json({});
 for(const source of ['CelesTrak','TLE API']){
   try{
     const primary=source==='CelesTrak';
     const url=primary?'https://celestrak.org/NORAD/elements/gp.php?CATNR='+id+'&FORMAT=TLE':'https://tle.ivanstanojevic.me/api/tle/'+id;
     const response=await fetch(url,{signal:AbortSignal.timeout(5500)});
     if(!response.ok)continue;
     const data=primary?(await response.text()).trim().split(/\r?\n/).slice(-2):await response.json();
     const [a,b]=primary?data:[data.line1,data.line2];
     if(!a?.startsWith('1 '+id)||!b?.startsWith('2 '+id)||a.length<69||b.length<69)continue;
     res.setHeader('Cache-Control','public, s-maxage=7200, stale-while-revalidate=600');
     return res.json({a,b,source});
   }catch{}
 }
 res.status(503).json({});
};

module.exports = require('../server/public-cache.cjs').cachePublic('orbit-elements', module.exports);

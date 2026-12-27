// Fixed-origin proxy. Never serve telemetry as an executable document.
module.exports=async function dsn(req,res){
  try {
    const response=await fetch('https://eyes.nasa.gov/dsn/data/dsn.xml',{signal:AbortSignal.timeout(6500)});
    if(!response.ok)throw Error();
    const xml=await response.text();
    if(!xml.includes('<station ')||!xml.includes('</dsn>')||xml.length>500000)throw Error();
    res.setHeader('Cache-Control','public, s-maxage=15, stale-while-revalidate=15');
    res.status(200).json({xml});
  } catch {
    res.setHeader('Cache-Control','no-store');
    res.status(503).json({error:'NASA DSN unavailable'});
  }
};

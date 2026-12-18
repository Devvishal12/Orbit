// Same NIST timestamp and midpoint estimate as the local Python server.
let endpoint='https://www.time.gov/zzz__fa85accd1701b1ac0add4769018c1496858d3eda.cgi';
let sample, pending, retryAt=0;

// time.gov periodically rotates the filename. Accept only fixed-host NIST paths.
async function refreshEndpoint(){
  const base='https://www.time.gov/';
  const read=async path=>(await fetch(base+path,{signal:AbortSignal.timeout(1500)})).text();
  const script=(await read('')).match(/src="(scripts\/zzz__[a-f0-9]{40}\.js)"/)?.[1];
  if(!script)return;
  const path=(await read(script)).match(/zzz__[a-f0-9]{40}\.cgi/)?.[0];
  if(path)endpoint=base+path;
}

async function readClock(retry=true){
  const start=performance.now();
  const response=await fetch(endpoint+'?disablecache='+Date.now(),{
    cache:'no-store',signal:AbortSignal.timeout(4000)
  });
  if(!response.ok){
    if(retry && [403,404,410].includes(response.status)){
      await refreshEndpoint();
      return readClock(false);
    }
    throw Error('NIST unavailable');
  }
  const xml=await response.text();
  const at=performance.now();
  const tag=xml.match(/<timestamp\b[^>]*>/)?.[0]||'';
  const received=Number(tag.match(/\btime2=["'](\d+)["']/)?.[1]);
  const sent=Number(tag.match(/\btime3=["'](\d+)["']/)?.[1]);
  const work=(sent-received)/1000;
  const transit=(at-start-work)/2;
  if(!(work>=0 && transit>=0 && sent>=946684800000000 && sent<253402300800000000))
    throw Error('Invalid NIST sample');
  sample={at,utcMs:sent/1000+transit,uncertaintyMs:Math.ceil(transit)};
}

module.exports=async function atomicTime(req,res){
  const start=performance.now();
  res.setHeader('Cache-Control','no-store');
  try{
    if(!sample || start-sample.at>=60000){
      if(start<retryAt)throw Error();
      pending??=readClock().catch(error=>{
        retryAt=performance.now()+10000;
        throw error;
      }).finally(()=>{pending=null});
      await pending;
    }
    const now=performance.now();
    res.json({source:'nist',utcMs:sample.utcMs+(now-sample.at),
      uncertaintyMs:sample.uncertaintyMs,serverWorkMs:now-start});
  }catch{
    res.status(503).json({error:'NIST reference unavailable'});
  }
};

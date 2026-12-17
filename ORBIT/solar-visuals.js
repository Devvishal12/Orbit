// Small orthographic sphere sprites share a texture cache across map filters.
const diameters={mercury:16,venus:23,earth:25,mars:19,jupiter:46,saturn:35,uranus:29,neptune:28};
const textures=new Map();
function surface(id){
  if(!textures.has(id))textures.set(id,new Promise((resolve,reject)=>{
    const image=new Image();
    image.onload=()=>{
      const c=document.createElement('canvas');
      c.width=512;c.height=256;
      const ctx=c.getContext('2d');
      ctx.drawImage(image,0,0,512,256);
      resolve(ctx.getImageData(0,0,512,256).data);
    };
    image.onerror=reject;
    image.src='assets/planet-textures/'+id+'.webp';
  }));
  return textures.get(id);
}
const samples=[];
for(let j=0;j<96;j++)for(let i=0;i<96;i++){
  const x=(i-47.5)/48,y=(j-47.5)/48,z=Math.sqrt(1-x*x-y*y);
  if(!Number.isFinite(z))continue;
  const u=Math.floor(512*(.5+Math.atan2(x,z)/(2*Math.PI)));
  const v=Math.floor(256*(.5+Math.asin(y)/Math.PI));
  samples.push([4*(96*j+i),4*(512*v+u),x,y,z,(1-z)**3]);
}
export function preparePlanet(dot,id){
  if(!diameters[id])return;
  dot.style.setProperty('--size',diameters[id]+'px');
  surface(id).then(tex=>{
    if(!dot.isConnected)return;
    const c=document.createElement('canvas'),ctx=c.getContext('2d');
    c.width=c.height=192;
    const pixels=ctx.createImageData(96,96),out=pixels.data;
    const disk=document.createElement('canvas');disk.width=disk.height=96;
    let previous='';
    dot.paint=([a,b,d])=>{
      const length=Math.hypot(a,b,d)||1;
      a/=length;b/=length;d/=length;
      const key=[a,b,d].map(v=>Math.round(v*55)).join();
      if(key===previous)return;
      previous=key;
      for(const [idx,uv,x,y,z,rim] of samples){
        const sun=x*a+y*b+z*d;
        const light=.18+1.02*Math.sqrt(Math.max(0,sun));
        const haze=rim*(.15+Math.max(0,sun));
        out[idx]=tex[uv]*light+60*haze;
        out[idx+1]=tex[uv+1]*light+95*haze;
        out[idx+2]=tex[uv+2]*light+140*haze;
        out[idx+3]=255;
      }
      ctx.clearRect(0,0,192,192);
      function rings(start){
        ctx.save();ctx.translate(96,96);ctx.rotate(-.38);
        for(let r=58;r<94;r++){
          if(r>81&&r<85)continue;
          ctx.beginPath();ctx.ellipse(0,0,r,r*.32,0,start,start+Math.PI);
          ctx.strokeStyle='rgba(232,207,167,'+(.36+.23*Math.sin(r*2)+.15*Math.sin(r*.38))+')';
          ctx.lineWidth=1.2;ctx.stroke();
        }
        ctx.restore();
      }
      if(id==='saturn')rings(Math.PI);
      if(id==='saturn'){
        disk.getContext('2d').putImageData(pixels,0,0);ctx.drawImage(disk,48,48);rings(0);
      }else ctx.putImageData(pixels,48,48);
    };
    dot.paint(dot.direction||[-1,-.5,.8]);
    dot.replaceChildren(c);dot.classList.add('lit-world');
  }).catch(()=>{}); // Keep the original image when texture loading fails.
}

export function lightMarker(marker,x,y,depth,width,height,zoom){
  const dot=marker.firstElementChild;
  if(!diameters[marker.dataset.track])return;
  const k=(Math.min(width,height)/2-23)*zoom*3.4/(3.4-depth);
  dot.direction=[width/2-x,height/2-y,-depth*k];
  dot.paint?.(dot.direction);
}

export function setupSky(map){
  const sky=document.createElement('canvas');
  sky.className='deep-sky';sky.setAttribute('aria-hidden','true');map.prepend(sky);
  const ctx=sky.getContext('2d');
  let seed=917;
  const random=()=>((seed=seed*16807%2147483647)/2147483647);
  new ResizeObserver(()=>{
    const w=sky.width=map.clientWidth,h=sky.height=map.clientHeight;
    seed=917;
    for(let i=0;i<w*h/290;i++){
      const x=random()*w,y=random()*h,s=random()**8;
      ctx.fillStyle=i%4?'#cedfff':'#ffdeb7';ctx.globalAlpha=.16+s*.72;
      ctx.beginPath();ctx.arc(x,y,.38+s*.85,0,7);ctx.fill();
      if(s>.93){ctx.globalAlpha=.13;ctx.fillRect(x-4,y,8,1);ctx.fillRect(x,y-4,1,8)}
    }
  }).observe(map);
  const belt=Array.from({length:880},()=>[random()*6.283,2.12+random()*1.12,(random()-.5)*.095,.5+random()]);
  return (ctx,project,scale,rotation)=>{
    ctx.fillStyle='#e9cfad';
    for(const [angle,au,z,s] of belt){
      const a=angle+rotation/(au**1.5),r=scale(au);
      const [x,y,d]=project([Math.cos(a)*r,Math.sin(a)*r,z]);
      ctx.globalAlpha=.16+s*.16;ctx.fillRect(x,y,s*(1+d*.3),s);
    }
    ctx.globalAlpha=1;
  };
}

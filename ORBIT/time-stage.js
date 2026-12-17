import {HelioVector,Ecliptic} from './vendor/astronomy.js';
export function stage({worlds,getTime}){
 const dial=document.querySelector('#dial');
 dial.insertAdjacentHTML('beforebegin',`<div class="tools view-tools"><button id="flat">Orbit map</button><button id="tilted">3D view</button><label id="pitchLabel">Tilt<input id="pitch" type="range" min="0" max="78" value="48"></label><button id="trails" aria-pressed="true">Warp</button></div>
 <canvas id="depth" width="960" height="960" aria-label="Drag to rotate the orbital model"></canvas><canvas id="warp" width="800" height="800" hidden></canvas>`);
 const $=id=>document.getElementById(id),canvas=$('depth'),ctx=canvas.getContext('2d');
 const textures=worlds.map(({name})=>{
  const image=new Image();
  image.onload=()=>render(getTime());
  image.src='assets/'+name.toLowerCase()+'.webp';
  return image;
 });
 let yaw=0,grab=0;
 function render(time){
  if(canvas.hidden)return;
  const tilt=$('pitch').valueAsNumber*Math.PI/180;
  function project(r,a,b=0){
   const x=r*Math.cos(a+yaw)*Math.cos(b),y=r*Math.sin(a+yaw)*Math.cos(b),z=r*Math.sin(b);
   const depth=y*Math.sin(tilt)+z*Math.cos(tilt),k=1450/(1450-depth);
   return [480+x*k,480-(y*Math.cos(tilt)-z*Math.sin(tilt))*k,depth,k];
  }
  ctx.clearRect(0,0,960,960);
  ctx.strokeStyle='#b6dafa42';ctx.lineWidth=2;
  const points=worlds.map(({name},i)=>{
   const r=69+i*48;
   ctx.beginPath();
   for(let j=0;j<=120;j++)ctx.lineTo(...project(r,j*Math.PI/60).slice(0,2));
   ctx.stroke();
   const v=Ecliptic(HelioVector(name,new Date(time)));
   return [...project(r,v.elon*Math.PI/180,v.elat*Math.PI/180),i];
  });
  points.push([480,480,0,1,-1]);
  for(const [x,y,,k,i] of points.sort((a,b)=>a[2]-b[2])){
   const size=i<0?35:[12,17,18,14,34,45,23,22][i]*k;
   const active=i>=0&&worlds[i].button.getAttribute('aria-pressed')==='true';
   ctx.save();ctx.translate(x,y);
   ctx.fillStyle=i<0?'#ffe391':worlds[i].dot.style.getPropertyValue('--dot');
   if(i<0){ctx.shadowBlur=54;ctx.shadowColor='#ff9414'}
   if(textures[i]?.naturalWidth)ctx.drawImage(textures[i],-size,-size,size*2,size*2);
   else{ctx.beginPath();ctx.arc(0,0,size,0,7);ctx.fill()}
   if(active){
    ctx.strokeStyle='white';ctx.beginPath();ctx.arc(0,0,size+7,0,7);ctx.stroke();
    ctx.fillStyle='white';ctx.font='24px sans-serif';ctx.textAlign='center';
    ctx.fillText(worlds[i].name,0,y<85?size+35:-size-16);
   }
   ctx.restore();
  }
 }
 function mode(depth){
  dial.hidden=depth;canvas.hidden=$('pitchLabel').hidden=!depth;
  $('flat').setAttribute('aria-pressed',!depth);$('tilted').setAttribute('aria-pressed',depth);render(getTime());
 }
 $('flat').onclick=()=>mode(false);$('tilted').onclick=()=>mode(true);
 $('pitch').oninput=()=>render(getTime());
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);grab=e.clientX};
 canvas.onpointermove=e=>{
  if(canvas.hasPointerCapture(e.pointerId)){yaw+=(e.clientX-grab)*.01;grab=e.clientX;render(getTime())}
 };
 mode(true);
 const warp=$('warp'),g=warp.getContext('2d'),motion=matchMedia('(prefers-reduced-motion: reduce)');
 const stars=Array.from({length:160},()=>[Math.random()*6.283,Math.random()*480]);
 let frame,previous=getTime();
 $('trails').onclick=()=> $('trails').setAttribute('aria-pressed',$('trails').getAttribute('aria-pressed')!=='true');
 return time=>{
  render(time);
  const delta=Math.abs(previous-time);previous=time;
  if(delta<86400000*7||motion.matches||$('trails').getAttribute('aria-pressed')!=='true'||!warp.hidden)return;
  const start=performance.now();warp.hidden=false;
  function animate(now){
   const u=(now-start)/650;
   g.clearRect(0,0,800,800);
   if(u>=1){warp.hidden=true;return}
   g.strokeStyle='rgba(186,221,255,'+.68*Math.sin(u*Math.PI)+')';
   g.beginPath();
   for(const [a,r] of stars){
    const d=r*(.3+u*u*2),x=Math.cos(a),y=Math.sin(a);
    g.moveTo(400+x*d,400+y*d);g.lineTo(400+x*d*(1+u*.32),400+y*d*(1+u*.32));
   }
   g.stroke();frame=requestAnimationFrame(animate);
  }
  cancelAnimationFrame(frame);frame=requestAnimationFrame(animate);
 };
}

const list=document.getElementById('news-list');
const statusLine=document.getElementById('news-status');
const more=document.getElementById('more-news');
const format=new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'});
const interval=10*60*1000;
let stories=[],expanded=false,busy=false,nextCheck=0,timer;

function card(story){
  const article=document.createElement('article');
  article.className='solar-panel';
  function add(tag,text){
    const node=document.createElement(tag);
    node.textContent=text;
    article.append(node);
    return node;
  }
  add('small',story.source+' · '+format.format(story.published)+' IST');
  add('h3',story.title);
  if(story.summary)add('p',story.summary);
  const link=add('a','Read story ↗');
  link.href=story.link;
  link.target='_blank';
  link.rel='noopener noreferrer';
  link.setAttribute('aria-label','Read '+story.title);
  return article;
}
function render(){
  list.replaceChildren(...stories.slice(0,expanded?12:6).map(card));
  more.hidden=stories.length<=6;
  more.textContent=expanded?'Show fewer ↑':'More stories ↓';
  more.setAttribute('aria-expanded',String(expanded));
}
more.onclick=()=>{expanded=!expanded;render()};
async function refreshNews(){
  clearTimeout(timer);
  if(document.hidden||busy)return;
  const delay=nextCheck-Date.now();
  if(delay>0){
    timer=setTimeout(refreshNews,delay);
    return;
  }
  nextCheck=Date.now()+interval;
  busy=true;
  try{
    const response=await fetch('/api/sun-news',{signal:AbortSignal.timeout(12000)});
    if(!response.ok)throw Error();
    const {articles,checked,partial}=await response.json();
    if(!articles?.length)throw Error();
    if(JSON.stringify(stories)!==JSON.stringify(articles)){
      stories=articles;
      render();
    }

    statusLine.textContent='Checked '+format.format(checked)+' IST · Updates every 10 minutes'+(partial?' · Some sources unavailable':'');
  }catch{
    nextCheck=Date.now()+60000;
    statusLine.textContent=stories.length?'Update delayed · Showing previous stories':'News temporarily unavailable. Visit the sources below.';
  }finally{
    busy=false;
    if(!document.hidden)timer=setTimeout(refreshNews,Math.max(0,nextCheck-Date.now()));
  }
}
refreshNews();
document.addEventListener('visibilitychange',refreshNews);


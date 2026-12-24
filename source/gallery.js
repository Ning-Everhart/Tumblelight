// Tumblelight • offline viewer. See LICENSE.md for noncommercial code terms.
'use strict';
const $ = id => document.getElementById(id);
const months = '一 二 三 四 五 六 七 八 九 十 十一 十二'.split(' ');
const english = 'January February March April May June July August September October November December'.split(' ');
const style = { Tumble:'冒冒失失', Drowsy:'迷迷糊糊', Peek:'小心翼翼', Quickstep:'急性子' };
const notes = [
  '一颗深酒红滚过霜色的山，棱角里藏着一小簇火。',
  '它慢悠悠地醒来。浅紫的光沿着菱面，一格一格往上爬。',
  '它从柳枝旁探出头，给纸上添了一汪很浅的海水。',
  '仔细看白光交接的地方，银灰的三角面会错开一点彩虹。',
  '深绿的长阶转过蔷薇，亮起来的那一面像刚下过雨。',
  '月亮挂在纸角。另一轮蓝白的月光，在石头里走。',
  '这颗赶着来。滑过一朵荷花，留下一抹透亮的莓红。',
  '它拐了个大弯，黄绿的光从一层层切面间透出来。',
  '一圈小三角轮流接住光，深蓝里时不时闪出一颗白星。',
  '先看青绿的外缘，再等它转过来，把那一点粉心露给你。',
  '从右边一溜滚进来，晃两下才肯站好。纸上的水纹，也沾了一点蜜糖。',
  '它还带着一点睡意。等宽面转过来，蓝和紫悄悄换了位置。'
];
// The browser decodes one native-resolution H.264 clip at a time.
// The still is only a loading / reduced-motion fallback, never a magnified frame.
const quiet = window.matchMedia('(prefers-reduced-motion: reduce)');
const duration = 13.5;
const movie = $('motion');
let current = 10, paperIndex = 0, clock = 3.5, generation = 0;
let returnToPlay = false, waiting = false, poster = true, raf = 0, deferredTime = null;
function showTime(t) {
  clock = Math.max(0, Math.min(t,duration));
  $('seek').value = clock;
  $('seek').style.setProperty('--t', (clock/duration)*100 + '%');
  $('time').textContent = clock.toFixed(1) + ' s';
}
function running() {
  return waiting || (!movie.paused && !movie.ended);
}
function report() {
  const playing = running();
  $('toggle').setAttribute('aria-label',playing?'暂停':'播放');
  $('playIcon').setAttribute('d',playing?'M4 3H8V17H4ZM12 3H16V17H12Z':'M5 3 17 10 5 17Z');
  $('picture').setAttribute('aria-label',stones[current].zh + (playing?'，暂停':'，播放'));
}
function reveal() {
  if (poster || movie.readyState<2 || movie.seeking) return;
  $('still').hidden = true;
}
function cover() {
  poster = true;
  $('still').hidden = false;
  showTime(3.5);
  report();
}
function pause() {
  waiting = false;
  movie.pause();
  cancelAnimationFrame(raf);
  if (!poster && !movie.seeking && movie.readyState>=1) showTime(movie.currentTime);
  report();
}
function seek(t) {
  poster = false;
  showTime(t);
  if (movie.readyState<1) { deferredTime = t; return; }
  deferredTime = null;
  movie.currentTime = t;
  reveal();
}
function tick() {
  if (!running() || poster) return;
  if (!movie.seeking && movie.readyState>=2) { reveal(); showTime(movie.currentTime); }
  raf = requestAnimationFrame(tick);
}
function play(from) {
  const version = generation;
  const start = from ?? (poster || movie.ended || clock >= duration-.01 ? 0 : clock);
  if (document.hidden || $('gems').hidden || $('view').open || $('permissions').open) return;
  waiting = true;
  movie.muted = true;
  if (poster || Math.abs(movie.currentTime - start) > .015) seek(start);
  report();
  movie.play().catch(error=>{
    if (generation!==version || error.name==='AbortError') return;
    waiting = false;
    if (movie.paused) cover();
  });
}
function toggle() {
  if (running()) pause(); else play();
}
movie.addEventListener('loadedmetadata',()=>{
  if (!poster && deferredTime!==null) seek(deferredTime);
});
movie.addEventListener('playing',()=>{
  if (poster || movie.paused) return;
  waiting = false;
  cancelAnimationFrame(raf);
  tick(); report();
});
movie.addEventListener('loadeddata',reveal);
movie.addEventListener('seeked',()=>{
  if (!poster) { reveal(); showTime(movie.currentTime); }
});
movie.addEventListener('pause',()=>{
  if (!movie.paused) return;
  cancelAnimationFrame(raf);
  report();
});
movie.addEventListener('ended',()=>{
  if (!movie.ended) return;
  waiting = false;
  cancelAnimationFrame(raf);
  showTime(duration); report();
});
movie.addEventListener('error',()=>{
  if (!movie.error) return;
  waiting=false;
  cover();
  $('description').textContent = '未能读取高清预览。请完整解压文件夹后再试。';
});
function choose(i, explicit=true) {
  pause(); ++generation;
  const g=stones[i];
  current=i;
  $('kicker').textContent = g.id + '　/　' + english[i].toUpperCase();
  $('zh').textContent = g.zh; $('en').textContent = g.name;
  $('description').textContent = notes[i];
  $('facets').textContent = g.facets + ' 个切面';
  $('style').textContent = style[g.style];
  $('pair').textContent = prints.find(p=>p.id === g.paper).name + ' ↗';
  $('blend').href = 'models/'+g.title+'.blend';
  $('obj').href = 'mesh/'+g.title+'.obj';
  $('json').href = 'animation/'+g.title+'.json';
  $('still').alt = months[i]+'月 · '+g.zh;
  $('still').src = 'preview/gems/'+g.id+'.webp';
  [...$('choices').children].forEach((b,k)=>b.setAttribute('aria-pressed',String(k===i)));
  cover(); deferredTime=null;
  movie.src = 'preview/motion/'+g.id+'.mp4';
  if (explicit) play(0);
  else if (!quiet.matches) {
    // Let the browser finish attaching a newly opened tab before the first roll.
    const initial = generation;
    function onVisible() {
      if (initial !== generation || !poster || quiet.matches) return;
      if (document.hidden) {
        document.addEventListener('visibilitychange', onVisible, {once:true});
        return;
      }
      requestAnimationFrame(() => {
        if (document.hidden) { onVisible(); return; }
        if (initial === generation && poster && !quiet.matches) play(0);
      });
    }
    if (document.readyState==='complete') onVisible();
    else window.addEventListener('load',onVisible,{once:true});
  }
}
stones.forEach((g,i)=>{
  const b = document.createElement('button');
  b.title = b.ariaLabel = months[i]+'月 · '+g.zh;
  b.setAttribute('aria-label',b.title);
  const thumb = document.createElement('span');
  thumb.className = 'thumb';
  const clip = document.createElement('span');
  clip.style.cssText = 'display:block;position:relative;width:100%;height:100%;clip-path:'+g.outline;
  const im = new Image();
  im.alt = ''; im.src = 'preview/gems/'+g.id+'.webp';
  ['left','top','width','height'].forEach((key,n)=>im.style[key]=g.crop[n]+'%');
  im.style.position = 'absolute';
  clip.append(im); thumb.append(clip); b.append(thumb,months[i]+'月');
  b.onclick = () => choose(i);
  $('choices').append(b);
});
function showPaper(i) {
  paperIndex = (i+prints.length)%prints.length;
  const p = prints[paperIndex];
  $('paperName').textContent = p.name;
  $('paperArt').alt = p.name+' · 无字纸样';
  $('paperArt').src = $('original').href = 'papers/'+p.file;
  if (!$('view').open) openDialog('view');
}
function openDialog(id) {
  returnToPlay = running();
  pause(); $(id).showModal();
}
for (const dialog of document.querySelectorAll('dialog')) {
  dialog.querySelector('.close').onclick = ()=>dialog.close();
  dialog.addEventListener('close',()=>{
    if (returnToPlay && !$('gems').hidden) play(clock);
    returnToPlay = false;
  });
  dialog.onclick = e=>{
    const r = dialog.getBoundingClientRect();
    if(e.target===dialog && (e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom)) dialog.close();
  };
}
prints.forEach((p,i)=>{
  const item = document.createElement('figure'), open = document.createElement('button');
  open.className = 'print'; open.onclick = ()=>showPaper(i);
  const im = new Image(); im.loading='lazy'; im.alt = '放大'+p.name; im.src='preview/prints/'+p.file;
  open.append(im);
  const caption = document.createElement('figcaption'); caption.className = 'paperline';
  const link = document.createElement('a'); link.href = 'papers/'+p.file;link.download = p.file;
  link.setAttribute('aria-label','下载'+p.name); link.textContent = '↓';
  caption.append(p.name,link); item.append(open,caption); $('papers').append(item);
});
function section(papers) {
  if ($('gems').hidden===papers) return;
  pause(); $('gems').hidden = papers; $('folio').hidden = !papers;
  $('showPapers').setAttribute('aria-pressed',String(papers));
  $('showGems').setAttribute('aria-pressed',String(!papers));
  if (!papers) cover();
  window.scrollTo(0,0);
}
$('showGems').onclick = ()=>section(false);
$('showPapers').onclick = ()=>section(true);
$('prev').onclick = ()=>showPaper(paperIndex-1);
$('next').onclick = ()=>showPaper(paperIndex+1);
$('pair').onclick = ()=>showPaper(prints.findIndex(p=>p.id===stones[current].paper));
$('rights').onclick = ()=>openDialog('permissions');
$('view').addEventListener('keydown',e=>{
  if(e.key==='ArrowLeft')showPaper(paperIndex-1);
  if(e.key==='ArrowRight')showPaper(paperIndex+1);
});
$('picture').onclick = $('toggle').onclick = toggle;
$('again').onclick = ()=>play(0);
$('seek').oninput = e=>{const t=Number(e.target.value);pause();seek(t);};
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
choose(10,false);

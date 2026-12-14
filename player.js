'use strict';
(() => {
 const $ = id => document.getElementById(id);
 const film = $('hand'), frames = $('frames'), dissolve = $('dissolve');
 const ctx = frames.getContext('2d', {alpha:false});
 const blend = dissolve.getContext('2d');
 const menu = $('menu'), details = $('spec'), viewBar = $('views'), seekBar = $('scrub');
 const thumbs = [...viewBar.querySelectorAll('button')];
 const fills = [...seekBar.querySelectorAll('b')];
 const names = ['金色腕表','裸粉指尖','轻转手腕','迎光舒展','表盘特写'];
 const stops = [0, 2, 4, 6, 8, 10];
 // A full turn already loops seamlessly. Every frame appears only once.
 const duration = stops[5], end = duration - 1/30;
 const fps = 12, frameCount = duration * fps;
 const clamp = (x,max) => Math.min(max,Math.max(0,x));
 const digits = n => String(n).padStart(2,'0');
 const read = key => {try{return localStorage.getItem('daijian.aurum.'+key)}catch{return null}};
 const save = (key,value) => {try{localStorage.setItem('daijian.aurum.'+key, String(value))}catch{}};
 const chapters = names.map((name,index) => {
   const button = document.createElement('button');
   button.dataset.view = index;
   button.append(thumbs[index].firstElementChild.cloneNode(),document.createElement('span'),document.createTextNode(name));
   button.children[1].textContent = digits(index+1);
   $('chapters').append(button);
   return button;
 });

 let rate=Number(read('speed')), playing=true, active=-1, phase=0, previous=-1;
 let lastTick=performance.now(), lastAdvance=lastTick, scrubbing=false;
 let useFrames=false, lastFrame=-1, pendingSeek=null, fraction=-1;
 let fadeAnimation, fadeTimer, noticeTimer;
 const atlas=new Map();
 const timeAt=p=>clamp(p,end);
 const segment=t=>t<stops[1]?0:t<stops[2]?1:t<stops[3]?2:t<stops[4]?3:4;
 const piecewise=(t,i=segment(t))=>i+clamp((t-stops[i])/(stops[i+1]-stops[i]),1);
 function paintTrack(t) {
   const index=segment(t);
   if(index!==active){
     active=index;
     $('current').textContent=digits(index+1);
     for(const button of [...thumbs,...chapters]){
       if(+button.dataset.view===index) button.setAttribute('aria-current','true');
       else button.removeAttribute('aria-current');
     }
     viewBar.style.setProperty('--view',index);
     seekBar.setAttribute('aria-valuetext',names[index]+'，第'+(index+1)+'个镜头');
   }
   const f=piecewise(t,index);
   if(fraction===f) return;
   fraction=f;
   fills.forEach((el,i)=>{el.style.transform='scaleX('+clamp(f-i,1)+')'});
   seekBar.setAttribute('aria-valuenow',Math.round(f*20));
 }
 function setSpeed(speed) {
   rate=[.75,1,1.25].includes(speed)?speed:1;
   film.defaultPlaybackRate=rate;
   film.playbackRate=rate;
   document.querySelectorAll('[data-rate]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.rate===rate));
 }
 function notify(msg) {
   clearTimeout(noticeTimer);
   $('notice').textContent=msg;
   $('notice').classList.add('visible');
   noticeTimer=setTimeout(()=>$('notice').classList.remove('visible'),1450);
 }
 // These sheets are sampled from the rendered loop. Only fetch them when
 // inline video is blocked, unavailable, or unable to progress.
 function getAtlas(n) {
   n=(n+duration)%duration;
   if(!atlas.has(n)){
     const image=new Image();
     image.src='assets/motion/'+digits(n)+'.webp?v=film1';
     image.onerror=()=>{atlas.delete(n);};
     atlas.set(n,image);
   }
   return atlas.get(n);
 }
 function drawFrame(t) {
   const f=clamp(Math.floor(t*fps),frameCount-1), n=Math.floor(f/fps);
   if(f===lastFrame) return;
   const img=getAtlas(n);
   getAtlas(n+1);
   getAtlas(n-1);
   if(!img.complete || !img.naturalWidth) return;
   const slot=f%fps, {width:w,height:h}=frames;
   ctx.drawImage(img,(slot%4)*w,Math.floor(slot/4)*h,w,h,0,0,w,h);
   frames.hidden=false;
   lastFrame=f;
   for(const key of atlas.keys()) if(Math.min(Math.abs(n-key),duration-Math.abs(n-key))>2) atlas.delete(key);
 }
 function switchToFrames(){
   if(useFrames||!playing||document.hidden||scrubbing) return;
   useFrames=true;
   lastTick=performance.now();
   drawFrame(timeAt(phase));
 }
 function tryPlay(){
   if(!playing||document.hidden||scrubbing||film.error) return;
   lastAdvance=performance.now();
   film.muted=true;
   const promise=film.play();
   if(promise)promise.catch(e=>{if(e.name!=='AbortError') switchToFrames()});
 }
 function update(now) {
   if(!document.hidden && playing && !scrubbing){
     if(useFrames){
       phase=(phase+Math.min(0.12,(now-lastTick)/1000)*rate)%duration;
     } else {
       const t=film.currentTime;
       if(t!==previous && film.readyState>=2){
         phase=t%duration;
         previous=t;
         lastAdvance=now;
       } else if(now-lastAdvance>1400) switchToFrames();
     }
   }
   lastTick=now;
   const t=timeAt(phase);
   if(useFrames) drawFrame(t);
   paintTrack(t);
   requestAnimationFrame(update);
 }
 function toggle(){
   playing=!playing;
   $('pause').classList.toggle('paused',!playing);
   $('pause').setAttribute('aria-label',playing?'暂停播放':'继续播放');
   if(playing)tryPlay();
   else film.pause();
 }
 function showFade(){
   clearTimeout(fadeTimer);
   fadeAnimation?.cancel();
   dissolve.style.opacity='0';
   if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
   if(useFrames?frames.hidden:film.readyState<2)return;
   try{
     blend.drawImage(useFrames?frames:film,0,0,dissolve.width,dissolve.height);
     dissolve.style.opacity='1';
     fadeTimer=setTimeout(finishFade,240);
   } catch{}
 }
 function finishFade(){
   if(dissolve.style.opacity!=='1')return;
   clearTimeout(fadeTimer);
   dissolve.style.opacity='0';
   fadeAnimation=dissolve.animate([{opacity:1,filter:'blur(0)'},{opacity:0,filter:'blur(7px)'}],{duration:145,easing:'ease-out'});
 }
 function seek(t,smooth=false){
   if(smooth) showFade();
   phase=clamp(t,end);
   pendingSeek=phase;
   paintTrack(phase);
   if(useFrames){
     drawFrame(phase);
     if(smooth)tryPlay();
     finishFade();
   } else {
     lastAdvance=performance.now();
     if(film.readyState>=1){
       film.currentTime=phase;
       pendingSeek=null;
     }
     if(smooth && film.paused)tryPlay();
   }
 }
 function selectIndex(i) {
   i=(i+5)%5;
   seek(stops[i],true);
 }
 function relative(amount){selectIndex(active+amount)}
 // Keep the decoder alive during slow starts. Hide the preview only after
 // playback actually starts, including a gesture after blocked autoplay.
 film.addEventListener('playing',()=>{
   if(!useFrames||scrubbing||!playing||document.hidden)return;
   if(Math.abs(film.currentTime-phase)>.12)film.currentTime=phase;
   previous=-1;
   lastAdvance=performance.now();
   pendingSeek=null;
   useFrames=false;
   frames.hidden=true;
   lastFrame=-1;
   atlas.clear();
 });
 film.addEventListener('loadedmetadata',()=>{
   if(pendingSeek!==null&&!useFrames){film.currentTime=pendingSeek;pendingSeek=null}
 });
 film.addEventListener('seeked',finishFade);
 film.addEventListener('error',switchToFrames);
 document.addEventListener('visibilitychange',()=>{
   lastTick=performance.now();
   if(document.hidden)film.pause();else tryPlay();
 });
 window.addEventListener('pageshow',tryPlay);
 $('pause').addEventListener('click',toggle);
 function setFromPointer(e) {
   const box=seekBar.getBoundingClientRect();
   const f=clamp((e.clientX-box.left)/box.width*5,5);
   const index=Math.min(4,Math.floor(f));
   seek(stops[index]+(f-index)*(stops[index+1]-stops[index]));
 }
 seekBar.addEventListener('pointerdown',e=>{
   if(e.button!==0||!e.isPrimary)return;
   scrubbing=true;film.pause();
   seekBar.setPointerCapture(e.pointerId);
   setFromPointer(e);
 });
 seekBar.addEventListener('pointermove',e=>{if(scrubbing&&e.isPrimary)setFromPointer(e)});
 function endScrub(e){
   if(!scrubbing||!e.isPrimary)return;
   if(e.type==='pointerup')setFromPointer(e);
   scrubbing=false;
   tryPlay();
 }
 for(const type of ['pointerup','pointercancel','lostpointercapture'])seekBar.addEventListener(type,endScrub);
 seekBar.addEventListener('keydown',e=>{
   if(!['ArrowLeft','ArrowRight','ArrowDown','ArrowUp','Home','End'].includes(e.key))return;
   e.preventDefault();e.stopPropagation();
   seek(e.key==='Home'?0:e.key==='End'?end:timeAt(phase)+(['ArrowDown','ArrowLeft'].includes(e.key)?-.3:.3));
 });
 for(const button of [...thumbs,...chapters]){
   button.addEventListener('click',()=>{
     selectIndex(Number(button.dataset.view));
     if(menu.open)hideSheet(menu);
   });
 }
 function openSheet(el) {
   if(el.open)return;
   el.classList.remove('leaving');
   el.showModal();el.scrollTop=0;
 }
 function hideSheet(el){
   if(!el.open||el.classList.contains('leaving'))return;
   el.classList.add('leaving');
   const finish=()=>{
     if(!el.classList.contains('leaving'))return;
     el.close();el.classList.remove('leaving');
   };
   const anim=el.getAnimations().find(a=>a.animationName==='leave');
   if(anim)anim.finished.then(finish,finish);else finish();
 }
 $('details').onclick=()=>openSheet(details);
 $('openMenu').onclick=()=>openSheet(menu);
 for(const sheet of [menu,details]){
   sheet.querySelector('[data-close]').addEventListener('click',()=>hideSheet(sheet));
   sheet.addEventListener('click',e=>{if(e.target===sheet)hideSheet(sheet)});
   sheet.addEventListener('cancel',e=>{e.preventDefault();hideSheet(sheet)});
   let y=null;
   sheet.addEventListener('touchstart',e=>{y=sheet.scrollTop===0?e.touches[0].clientY:null},{passive:true});
   sheet.addEventListener('touchend',e=>{
     if(y!==null&&e.changedTouches[0].clientY-y>55&&sheet.scrollTop<=0)hideSheet(sheet);
     y=null;
   },{passive:true});
 }
 $('speeds').onclick=e=>{
   if(e.target.dataset.rate){setSpeed(+e.target.dataset.rate);save('speed',rate)}
 };
 let favorite=read('saved')==='true';
 function heart(){
   $('favorite').setAttribute('aria-pressed',favorite);
   $('favorite').setAttribute('aria-label',favorite?'取消收藏':'收藏套装');
 }
 $('favorite').onclick=()=>{
   favorite=!favorite; save('saved',favorite);heart();
   $('favorite').classList.remove('pulse');
   requestAnimationFrame(()=>$('favorite').classList.add('pulse'));
   notify(favorite?'已收藏 Aurum Nude':'已取消收藏');
 };
 const look=$('look');
 let down=null,blockClick=false;
 look.addEventListener('pointerdown',e=>{
   blockClick=false;
   if(!e.isPrimary||e.button!==0||e.target.closest('header,#playback,.action'))return;
   down={x:e.clientX,y:e.clientY,id:e.pointerId,view:active};
 });
 look.addEventListener('pointercancel',()=>down=null);
 window.addEventListener('pointerup',e=>{
   if(!down||e.pointerId!==down.id)return;
   let x=e.clientX-down.x,y=e.clientY-down.y;
   if(Math.abs(x)>38&&Math.abs(x)>Math.abs(y)*1.25){
     selectIndex(down.view+(x<0?1:-1));blockClick=true;
   } else if(y< -52&&-y>Math.abs(x)*1.25){
     openSheet(details);blockClick=true;
   }
   down=null;
 });
 look.addEventListener('click',e=>{if(blockClick&&e.detail!==0){e.preventDefault();e.stopPropagation();blockClick=false}},true);
 document.addEventListener('keydown',e=>{
   if(menu.open||details.open||e.altKey||e.ctrlKey||e.metaKey)return;
   if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();relative(e.key==='ArrowRight'?1:-1)}
   if(e.code==='Space'&&!e.target.closest('button')){e.preventDefault();toggle()}
 });
 setSpeed(rate);
 heart();
 paintTrack(0);
 if(film.error) switchToFrames();else tryPlay();
 requestAnimationFrame(update);
})();

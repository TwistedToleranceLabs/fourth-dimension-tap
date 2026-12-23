'use strict';
const one=(selector,root=document)=>root.querySelector(selector);
const all=(selector,root=document)=>Array.from(root.querySelectorAll(selector));
const menu=one('header .menu'),navigation=one('#navigation');
menu.onclick=()=>{menu.setAttribute('aria-expanded','true');navigation.showModal();navigation.scrollTop=0};
navigation.onclose=()=>menu.setAttribute('aria-expanded','false');
navigation.addEventListener('click',e=>{if(e.target.closest('a'))navigation.close()});
addEventListener('pagehide',()=>{if(navigation.open)navigation.close()});
all('[data-open]').forEach(button=>button.addEventListener('click',()=>{
  const modal=document.getElementById(button.dataset.open);
  modal.showModal();
  modal.scrollTop=0;
}));
all('dialog').forEach(modal=>modal.addEventListener('click',event=>{
  if(event.target!==modal)return;
  const box=modal.getBoundingClientRect();
  if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom) modal.close();
}));
function openWork(){
  const element=document.getElementById(location.hash.slice(1));
  if(element?.matches('details')) element.open=true;
}
openWork();
addEventListener('hashchange',openWork);
const cover=one('.cover');
if(cover){
  const slides=all('.slide'),tabs=all('.tabs button');
  let selected=0, start;
  function select(index,focus=false){
    selected=(index+slides.length)%slides.length;
    slides.forEach((slide,i)=>{
      const active=i===selected;
      slide.inert=!active;
      slide.classList.toggle('current',active);
      tabs[i].setAttribute('aria-pressed',String(active));
      if(active){
        const tpl=one('template',slide);
        if(tpl)tpl.replaceWith(tpl.content.cloneNode(true));
        one('img',slide).loading='eager';
      }
    });
    if(focus)tabs[selected].focus({preventScroll:true});
  }
  tabs.forEach((tab,i)=>tab.onclick=()=>select(i));
  one('.tabs').onkeydown=e=>{
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      e.preventDefault();select(selected+(e.key==='ArrowLeft'?-1:1),true)
    }
  };
  cover.addEventListener('touchstart',e=>{start=e.touches[0]}, {passive:true});
  cover.addEventListener('touchend',e=>{
    if(!start||e.target.closest('a,button'))return;
    const dx=e.changedTouches[0].clientX-start.clientX,dy=e.changedTouches[0].clientY-start.clientY;
    if(Math.abs(dx)>55&&Math.abs(dx)>1.7*Math.abs(dy))select(selected+(dx>0?-1:1));
    start=null;
  },{passive:true});
  // Both the four-bar solo and editable score use a locally synthesized tap sound.
  const button=one('.beat'),listen=one('#listen'),tempo=one('#tempo'),notice=one('#scoreMessage');
  let context,performanceNode,frame,action=0;
  const pattern='HT.TH.TT',names={H:'Heel',T:'Toe','.':'Rest'};
  const beats=[...pattern].map((tone,index)=>{
    const beat=document.createElement('button');
    function set(value){
      beat.dataset.tone=value;beat.setAttribute('aria-label','Beat '+(index+1)+', '+names[value]);
      beat.innerHTML='<i aria-hidden="true"></i>'+names[value];
    }
    set(tone);
    beat.onclick=()=>{
      stop();
      const next={H:'T',T:'.','.':'H'}[beat.dataset.tone];
      set(next);
      if(next!=='.')play('sample',next);
    };
    beat.reset=()=>set(tone);
    one('.notation').append(beat);
    return beat;
  });
  function stop(){
    action++;
    if(performanceNode){performanceNode.onended=null;performanceNode.stop();performanceNode.disconnect();performanceNode=null}
    cancelAnimationFrame(frame);
    beats.forEach(beat=>beat.classList.remove('hit'));
    button.setAttribute('aria-label','Play rhythm');button.setAttribute('aria-pressed','false');one('b',button).textContent='Play rhythm';
    listen.textContent='Play eight counts';listen.setAttribute('aria-pressed','false');
    notice.textContent='';
  }
  function compose(ctx,hits,step){
    const hz=ctx.sampleRate;
    const track=ctx.createBuffer(1,Math.ceil(hz*(step*hits.length+.35)),hz);
    const buffer=track.getChannelData(0);
    function strike(at,type,velocity){
      const low=type==='H', scrape=type==='s';
      const base=low?118:228, tone=(low?1340:2260)*(.94+Math.random()*.1);
      const offset=Math.round(at*step*hz);
      let last=0;
      for(let i=0;i<hz*.24;i++){
        const t=i/hz, x=2*Math.PI*t;
        const n=Math.random()*2-1;
        const click=(n-last)*Math.exp(-t*(scrape?83:340))*(scrape?.26:.42);
        last=n;
        const wood=(Math.sin(base*x)+.4*Math.sin(2.28*base*x))*Math.exp(-t*36)*(low?.55:.18);
        const metal=(Math.sin(tone*x)+.7*Math.sin(1.72*tone*x)+.32*Math.sin(.62*tone*x))*Math.exp(-t*109)*.23;
        const value=(wood+metal+click)*velocity*.6*Math.min(1,i/8);
        for(const [delay,amp] of reflections)buffer[offset+i+delay]+=value*amp;
      }
    }
    const reflections=[[0,1],[.021,.15],[.057,.10],[.09,.046]].map(([s,a])=>[Math.round(s*hz),a]);
    [...hits].forEach((hit,i)=>{if(hit!=='.')strike(i,hit,hit==='s'?.43:i%6===0?1:.84)});
    return track;
  }
  async function play(mode,sample){
    stop();
    const request=action;
    const step=mode==='score'?60/Number(tempo.value):60/108/6;
    const solo=['H...T.H..sT.H...T.H.T.sT','H..TH...sTT.H..T..H...T.','H.sTT.H...T.H..TH.sTT.H.','T.T.H.T.T.H.sTT.H.T...sT','H'];
    const hits=mode==='score'?beats.map(b=>b.dataset.tone).join(''):sample||solo.join('');
    try{
      context??=new (window.AudioContext||window.webkitAudioContext)();
      await context.resume();
      if(request!==action)return;
      const phrase=context.createBufferSource();
      phrase.buffer=compose(context,hits,step);
      phrase.connect(context.destination);performanceNode=phrase;
      phrase.onended=()=>{if(performanceNode===phrase)stop()};
      const begun=context.currentTime;
      phrase.start(begun);
      if(mode==='solo'){
        button.setAttribute('aria-label','Stop rhythm');button.setAttribute('aria-pressed','true');one('b',button).textContent='Stop rhythm';
      }else if(mode==='score'){
        listen.textContent='Stop';listen.setAttribute('aria-pressed','true');
        function highlight(){
          let current=Math.floor((context.currentTime-begun)/step);
          beats.forEach((beat,i)=>beat.classList.toggle('hit',current===i));
          if(current<8)frame=requestAnimationFrame(highlight);
        }
        highlight();
      }
    }catch{stop();if(mode==='solo')one('b',button).textContent='Audio unavailable';else notice.textContent='We couldn’t play the sound. Try again or check your browser’s audio settings.'}
  }
  button.onclick=()=>button.getAttribute('aria-pressed')==='true'?stop():play('solo');
  button.setAttribute('aria-label','Play rhythm');
  listen.onclick=()=>listen.getAttribute('aria-pressed')==='true'?stop():play('score');
  tempo.oninput=()=>{stop();one('output').textContent=tempo.value+' BPM'};
  one('#resetScore').onclick=()=>{
    stop();beats.forEach(beat=>beat.reset());tempo.value='108';one('output').textContent='108 BPM';
  };
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
  all('[data-open],header .menu').forEach(btn=>btn.addEventListener('click',stop));
  addEventListener('pagehide',stop);
}
if(one('.filters')){
  const day=one('#day'),level=one('#level'),teacher=one('#teacher');
  function filter(){
    let count=0;
    for(const section of all('.day')){
      let matches=0;
      for(const row of all('article',section)){
        row.hidden=!!((day.value&&section.dataset.day!==day.value)||!row.dataset.level.includes(level.value)||(teacher.value&&row.dataset.member!==teacher.value));
        if(!row.hidden)matches++;
      }
      count+=matches;section.hidden=!matches;
    }
    one('#count').textContent=count?count+(count===1?' class':' classes'):'No classes match those filters. Try another day or level, or reset the filters to see all classes.';
  }
  one('.filters').addEventListener('change',filter);
  one('#reset').onclick=()=>{day.value=level.value=teacher.value='';filter()};
  addEventListener('pageshow',filter);
}
const form=one('#contact');
if(form){
  const {topic,venue,date,person,email,message}=form.elements;
  const status=one('#status'),draft=one('#draft');
  const query=new URLSearchParams(location.search).get('topic');
  if(Array.from(topic.options).some(o=>o.value===query))topic.value=query;
  function type(){date.disabled=venue.disabled=one('#event').hidden=!['booking','class'].includes(topic.value)}
  type();topic.onchange=type;
  date.min=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York'}).format(new Date());
  form.oninput=()=>{status.textContent='';draft.hidden=true;message.setCustomValidity('');person.setCustomValidity('')};
  function build(){
    for(const required of [person,message])required.setCustomValidity(required.value.trim()?'':'Please complete this field.');
    if(!form.reportValidity())return;
    const subject=topic.selectedOptions[0].text;
    const lines=[message.value.trim(),''];
    if(!one('#event').hidden){
      if(date.value)lines.push('Date: '+date.value);
      if(venue.value.trim())lines.push('Venue: '+venue.value.trim());
    }
    lines.push('',person.value.trim(),email.value.trim());
    const body=lines.join('\r\n');
    draft.value='To: '+form.action.slice(7)+'\nSubject: '+subject+'\n\n'+body;
    return form.action+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body);
  }
  form.onsubmit=e=>{
    e.preventDefault();
    const url=build();if(!url)return;
    status.textContent='Send the draft from your email app. If it didn’t open, use “Copy message” and paste it into a new email.';
    location.href=url;
  };
  one('#copy').onclick=async()=>{
    if(!build())return;
    try{await navigator.clipboard.writeText(draft.value);status.textContent='Message copied. Paste it into a new email to fourthdimensiontapco@gmail.com.'}
    catch{draft.hidden=false;draft.select();status.textContent='Copy the text below and paste it into a new email.'}
  };
}
// Use a different photograph for each chapter in the full menu.
const navPhoto=one('#navigation figure img');
const photographs=['portico-800','backs-1100','ensemble-1100','shoes-lineup-1100','heels-1100','cast-white-elephant-640'];
const captions=['A dancer at the museum entrance','The company takes a bow','Dancers onstage','A line of tap shoes','A toe stand','The White Elephant cast'];
let navRequest=0;
all('#navigation nav a').forEach((a,i)=>{
  async function preview(){
    if(!matchMedia('(min-width:801px)').matches)return;
    const serial=++navRequest;
    const img=new Image();
    img.src='images/'+photographs[i]+'.webp';
    try{await img.decode()}catch{return}
    if(serial!==navRequest)return;
    navPhoto.src=img.src;
    navPhoto.alt=captions[i];
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
      navPhoto.animate([{opacity:.58,transform:'scale(1.015)'},{opacity:1,transform:'scale(1)'}],{duration:420,easing:'ease-out'});
    }
  }
  a.addEventListener('focus',preview);
  a.addEventListener('mouseenter',preview);
});

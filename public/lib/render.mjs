import {scene,fitText} from './model.mjs';
export function renderSlide(slide,theme){
 const canvas=document.createElement('div');canvas.className='slide-canvas';
 scene(slide,theme).forEach((raw,i)=>{const n=raw.kind==='text'?fitText(raw):raw;const el=document.createElement(n.kind==='image'?'img':'div');el.className='slide-node';Object.assign(el.style,{left:n.x+'px',top:n.y+'px',width:(n.w||0)+'px',height:(n.h||0)+'px'});
 if(n.kind==='image'){el.src=n.src;el.alt='';el.classList.add('slide-bg');}
 else if(n.kind==='rect'){el.style.background=n.fill;el.style.opacity=n.opacity;}
 else if(n.kind==='text'){el.classList.add('slide-text');el.textContent=n.text;Object.assign(el.style,{fontSize:n.size+'px',fontWeight:n.bold?'700':'400',color:n.color});el.style.setProperty('--delay',Math.min(i*.025,.6)+'s');}
 else {if(n.x===n.x2)Object.assign(el.style,{width:'0',height:(n.y2-n.y)+'px',borderLeft:'2px solid '+n.color});else Object.assign(el.style,{width:(n.x2-n.x)+'px',height:'0',borderTop:'2px solid '+n.color});if(n.arrow){const a=document.createElement('span');a.textContent='›';Object.assign(a.style,{position:'absolute',right:'-4px',top:'-18px',fontSize:'30px',color:n.color});el.append(a);}}
 canvas.append(el);});return canvas;
}
export function mountSlide(container,slide,theme,present=false){container.replaceChildren(renderSlide(slide,theme));const scale=()=>{const c=container.firstElementChild;if(!c)return;const s=present?Math.min(innerWidth/1280,(innerHeight-95)/720):container.clientWidth/1280;c.style.transform=present?`translate(-50%,-50%) scale(${s})`:`scale(${s})`;};scale();return scale;}

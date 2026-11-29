export const THEMES = {
  forest: { name:'Forest editorial', accent:'#ECA24C', secondary:'#86ABAA', tertiary:'#B8503C', panel:'#154E46', ink:'#182927', paper:'#F5F0E7' },
  midnight: { name:'Midnight blue', accent:'#A8B9FF', secondary:'#70C5CD', tertiary:'#6275C6', panel:'#182A50', ink:'#18243C', paper:'#F0F3FC' },
  plum: { name:'Plum & sandstone', accent:'#F0C17F', secondary:'#BCA4D1', tertiary:'#AD5F7F', panel:'#452C4C', ink:'#36253B', paper:'#FAF1E8' }
};
export const LAYOUTS = ['hero','editorial','network','cards','split','flow','roadmap','metrics','quote','quiz','goals','closing'];
export const uid = () => globalThis.crypto.randomUUID();
export function makeSlide(input={}) {
 return {id:uid(),layout:'cards',title:'Untitled slide',subtitle:'',eyebrow:'',blocks:[],takeaway:'',sources:[],notes:'',background:'/assets/campus.png',overlay:0.62,fontScale:1, ...input};
}
export function normalizeDeck(raw) {
 if (!raw || !Array.isArray(raw.slides) || !raw.slides.length || raw.slides.length>60) throw new Error('A deck needs 1–60 slides.');
 const str=(x,max=500)=>String(x??'').slice(0,max);
 const slides=raw.slides.map((s,i)=>{
  if(!s || typeof s!=='object' || !String(s.title??'').trim()) throw new Error(`Slide ${i+1} needs a title.`);
  const img=String(s.background||'/assets/campus.png');
  return makeSlide({id:/^[\w-]{1,80}$/.test(s.id||'')?s.id:uid(),layout:LAYOUTS.includes(s.layout)?s.layout:'cards',title:str(s.title,180),subtitle:str(s.subtitle,500),eyebrow:str(s.eyebrow,80),takeaway:str(s.takeaway,260),sources:(Array.isArray(s.sources)?s.sources:[]).slice(0,12).map(x=>str(x,600)),notes:str(s.notes,12000),background:/^\/(assets|uploads)\/[\w.-]+$/.test(img)?img:'/assets/campus.png',overlay:Math.max(.15,Math.min(.92,Number.isFinite(+s.overlay)?+s.overlay:.62)),fontScale:Math.max(.75,Math.min(1.15,+s.fontScale||1)),blocks:(Array.isArray(s.blocks)?s.blocks:[]).slice(0,s.layout==='goals'?17:6).map(b=>({title:str(b?.title,100),body:str(b?.body,700),...(b?.answer?{answer:str(b.answer,160)}:{})}))});
 });
 return {id:/^[\w-]{1,80}$/.test(raw.id||'')?raw.id:uid(),title:str(raw.title||slides[0].title,160),theme:THEMES[raw.theme]?raw.theme:'forest',motion:['none','fade','rise'].includes(raw.motion)?raw.motion:'rise',slides,updatedAt:new Date().toISOString()};
}
// One geometry model is shared by the browser, portable HTML and PPTX export.
export function scene(slide, theme='forest') {
 const t=THEMES[theme]||THEMES.forest,n=[],scale=slide.fontScale||1;
 const rect=(x,y,w,h,fill,opacity=1)=>n.push({kind:'rect',x,y,w,h,fill,opacity});
 const txt=(text,x,y,w,h,size=24,color='#FFFFFF',bold=false,role='')=>n.push({kind:'text',text:String(text||''),x,y,w,h,size:size*scale,color,bold,role});
 const line=(x,y,x2,y2,color='#D1D8D6',arrow=false)=>n.push({kind:'line',x,y,x2,y2,color,arrow});
 const block=(b,x,y,w,h,fill=t.paper,ink=t.ink,accent=t.accent,index=0)=>{
  rect(x,y,w,h,fill);rect(x,y,5,h,accent);
  txt(String(index+1).padStart(2,'0'),x+24,y+17,w-48,22,14,ink,true);
  txt(b.title,x+24,y+48,w-48,Math.min(78,h*.30),h>220?30:24,ink,true);
  txt(b.body,x+24,y+Math.min(136,h*.56),w-48,Math.max(25,h-Math.min(136,h*.56)-20),22,ink);
 };
 n.push({kind:'image',src:slide.background,x:0,y:0,w:1280,h:720});rect(0,0,1280,720,'#071B1B',slide.overlay??.62);
 const bs=slide.blocks||[];
 if(slide.layout==='hero'||slide.layout==='closing'){
  rect(0,0,870,720,t.panel,.52);rect(60,170,6,340,t.accent);
  txt(slide.eyebrow,92,130,1000,35,17,t.accent,true);
  txt(slide.title,92,205,1000,230,66,'#FFFFFF',true,'title');
  txt(slide.subtitle,94,455,900,95,29);
  if(slide.takeaway)txt(slide.takeaway,94,605,1070,45,24,t.accent,true);
 }else if(slide.layout==='editorial'){
  rect(72,54,42,3,t.accent);txt(slide.eyebrow,72,40,900,28,14,t.accent,true);
  txt(slide.title,72,105,710,112,54,'#FFFFFF',true,'title');
  txt(slide.subtitle,74,236,650,65,23,'#EDF2EE');
  const items=bs.slice(0,3),ys=[365,444,523];
  items.forEach((b,i)=>{const y=ys[i];txt(String(i+1).padStart(2,'0'),74,y,34,30,15,t.accent,true);rect(119,y,2,42,t.accent,.78);txt(b.title,142,y-2,176,36,24,'#FFFFFF',true);txt(b.body,332,y-1,390,46,22,'#EDF2EE');if(i<items.length-1)rect(142,y+55,580,1,'#C7D1D8',.38);});
 }else if(slide.layout==='network'){
  rect(72,54,42,3,t.accent);txt(slide.eyebrow,72,40,900,28,14,t.accent,true);
  txt(slide.title,72,104,760,100,54,'#FFFFFF',true,'title');
  txt(slide.subtitle,74,221,700,64,23,'#EDF2EE');
  const items=bs.slice(0,2),xs=[78,402],w=300;
  line(84,386,714,386,'#A8B9FF');
  items.forEach((b,i)=>{const x=xs[i];rect(x,378,16,16,i===0?t.accent:t.secondary);txt(String(i+1).padStart(2,'0'),x,414,54,28,15,i===0?t.accent:t.secondary,true);txt(b.title,x,454,w,48,33,'#FFFFFF',true);txt(b.body,x,511,w,78,22,'#EDF2EE');});
 }else if(slide.layout==='roadmap'){
  rect(72,53,42,3,t.accent);txt(slide.eyebrow,72,39,1100,32,14,t.accent,true);
  txt(slide.title,72,94,900,106,54,'#FFFFFF',true,'title');
  txt(slide.subtitle,74,213,780,64,23,'#EDF2EE');
  const items=bs.slice(0,5),ys=[354,418,482,546];
  if(items.length>1)rect(94,365,2,192,'#B6C7D5',.72);
  items.forEach((b,i)=>{const y=ys[i],accent=[t.accent,t.secondary,t.tertiary][i%3];rect(87,y+3,16,16,accent);txt(String(i+1).padStart(2,'0'),120,y-1,34,30,15,accent,true);txt(b.title,164,y-4,130,38,27,'#FFFFFF',true);txt(b.body,315,y-2,260,46,22,'#EDF2EE');if(i<items.length-1)rect(164,y+53,411,1,'#C7D1D8',.35);});
 }else{
  rect(54,53,46,4,t.accent);txt(slide.eyebrow,114,39,1100,32,16,t.accent,true);
  txt(slide.title,54,94,1172,110,43,'#FFFFFF',true,'title');
  txt(slide.subtitle,54,215,1172,67,23,'#EDF2EE');
  const y=312,h=291;
  if(slide.layout==='split'||slide.layout==='quote'){
   const first=bs[0]||{title:'Add your key idea',body:''};
   rect(54,y,482,h,t.panel);rect(54,y,5,h,t.accent);
   txt(first.title,82,y+26,426,136,35,'#FFFFFF',true);txt(first.body,82,y+177,426,92,22,'#F3F5EF');
   const right=bs.slice(1,5),rh=(h-(right.length-1)*12)/Math.max(1,right.length);
   right.forEach((b,i)=>{let yy=y+i*(rh+12);rect(561,yy,665,rh,t.paper);rect(561,yy,5,rh,[t.accent,t.secondary,t.tertiary][i%3]);txt(b.title,585,yy+14,615,right.length>2?28:48,24,t.ink,true);txt(b.body,585,yy+(right.length>2?47:67),615,Math.max(20,rh-(right.length>2?57:77)),20,t.ink);});
  }else if(slide.layout==='flow'||slide.layout==='roadmap'){
   const items=bs.slice(0,5),gap=30,w=(1172-gap*(items.length-1))/Math.max(1,items.length);
   items.forEach((b,i)=>{let x=54+i*(w+gap);block(b,x,y,w,h,[t.accent,t.secondary,t.tertiary,t.panel,t.paper][i],i===3?'#FFFFFF':t.ink,[t.accent,t.secondary,t.tertiary][i%3],i);if(i<items.length-1)line(x+w+4,y+h/2,x+w+gap-4,y+h/2,'#FFFFFF',true);});
  }else if(slide.layout==='quiz'){
   bs.slice(0,3).forEach((b,i)=>{let yy=298+i*105;rect(54,yy,1172,94,t.paper);rect(54,yy,54,94,[t.accent,t.secondary,t.tertiary][i]);txt(String(i+1),72,yy+24,30,39,27,t.ink,true);txt(b.title,130,yy+10,1064,34,24,t.ink,true);txt(b.body,130,yy+51,1064,33,20,t.ink);});
  }else if(slide.layout==='goals'){
   const w=225,hh=76;bs.slice(0,17).forEach((b,i)=>{const x=54+(i%5)*237,yy=290+Math.floor(i/5)*83;rect(x,yy,w,hh,[t.panel,t.accent,t.secondary,t.tertiary,t.paper][i%5]);txt(`${i+1}. ${b.title}`,x+14,yy+12,w-28,hh-24,20,i%5===0||i%5===3?'#FFFFFF':t.ink,true);});
  }else{
   const items=bs.slice(0,6),cols=items.length>3?3:Math.max(1,items.length),rows=Math.ceil(items.length/cols)||1,gap=22,w=(1172-gap*(cols-1))/cols,rh=(h-gap*(rows-1))/rows;
   items.forEach((b,i)=>{let x=54+(i%cols)*(w+gap),yy=y+Math.floor(i/cols)*(rh+gap);if(slide.layout==='metrics'){
    rect(x,yy,w,rh,t.paper);txt(b.title,x+28,yy+26,w-56,rh*.45,72,[t.accent,t.secondary,t.tertiary][i%3],true);txt(b.body,x+28,yy+rh*.58,w-56,rh*.33,24,t.ink);
   }else block(b,x,yy,w,rh,t.paper,t.ink,[t.accent,t.secondary,t.tertiary][i%3],i);});
  }
  if(slide.takeaway){rect(54,619,38,3,t.accent);txt(slide.takeaway,54,632,slide.layout==='roadmap'?700:1172,30,20,t.accent,true);}
 }
 if(slide.sources?.length)txt(slide.sources.join(' · '),54,691,1172,20,12,'#E0E8E4');
 return n;
}
export function fitText(node) {
 const charWidth=(c,size)=>size*(/[MW@%]/.test(c)?.86:/[ilI.,'! :;]/.test(c)?.28:/[A-Z]/.test(c)?.64:.51);
 function wrap(size){const result=[];for(const paragraph of node.text.split('\n')){let l='';for(const word of paragraph.split(/\s+/)){let next=l?l+' '+word:word;let width=[...next].reduce((a,c)=>a+charWidth(c,size),0);if(width>node.w&&l){result.push(l);l=word;}else l=next;}result.push(l);}return result;}
 let size=node.size,lines=wrap(size);const min=Math.min(size,node.role==='title'?28:14);
 while(lines.length*size*1.2>node.h&&size>min){size-=1;lines=wrap(size);}
 return {...node,size,text:lines.join('\n'),overflow:lines.length*size*1.2>node.h+1};
}
export function issues(deck) {
 const out=[];deck.slides.forEach((s,i)=>{if(!s.title.trim())out.push(`Slide ${i+1}: missing title`);if(!s.background)out.push(`Slide ${i+1}: no background`);if(!['hero','closing'].includes(s.layout)&&!s.blocks.length)out.push(`Slide ${i+1}: add some content`);for(const n of scene(s,deck.theme))if(n.kind==='text'&&fitText(n).overflow)out.push(`Slide ${i+1}: shorten “${n.text.slice(0,40)}…”`);});return [...new Set(out)];
}
export function outlineToDeck(text,title='Untitled deck',theme='forest') {
 if(!text.trim())throw new Error('Paste an outline or import a source first.');
 let parts=text.trim().split(/\n\s*---+\s*\n|\n(?=#{1,2}\s)/).filter(x=>x.trim());
 if(parts.length===1){const lines=text.split('\n').map(x=>x.trim()).filter(Boolean);parts=[];for(let i=0;i<lines.length;i+=5)parts.push(lines.slice(i,i+5).join('\n'));}
 const slides=parts.slice(0,60).map((part,i)=>{const lines=part.split('\n').map(x=>x.replace(/^#+\s*|^[-*•]\s*/,'').trim()).filter(Boolean),heading=lines.shift()||`Slide ${i+1}`,hero=i===0&&lines.length<3;return makeSlide({title:heading,layout:hero?'hero':'cards',subtitle:hero?lines.join(' '):'',blocks:hero?[]:lines.map(l=>{const k=l.indexOf(':');return k>0?{title:l.slice(0,k),body:l.slice(k+1).trim()}:{title:l,body:''};}),notes:part});});
 return normalizeDeck({title:title||slides[0].title,theme,slides});
}

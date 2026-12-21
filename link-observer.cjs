// Read only computed visibility and DOM location; never follow external links.
exports.observe=()=>{
 const all=document.querySelectorAll('a[href]'),links=[];
 for(const a of Array.from(all).slice(0,2000)){
  const hiddenReasons=[];let current=a,depth=0;
  while(current&&depth++<30){
   const s=getComputedStyle(current);
   if(current.hidden)hiddenReasons.push('hidden 属性');
   if(s.display==='none')hiddenReasons.push('display:none');
   if(['hidden','collapse'].includes(s.visibility))hiddenReasons.push('visibility:hidden');
   if(Number(s.opacity)===0)hiddenReasons.push('透明度为零');
   current=current.parentElement;
  }
  const style=getComputedStyle(a),rect=a.getBoundingClientRect();
  if(parseFloat(style.fontSize)<=1)hiddenReasons.push('极小字体');
  if(rect.width>0&&rect.right < -1000)hiddenReasons.push('移出可视区域');
  const path=[];current=a;depth=0;
  while(current&&depth++<6){
   if(current.id){path.unshift(current.tagName.toLowerCase()+'#'+CSS.escape(current.id));break}
   const siblings=current.parentElement?Array.from(current.parentElement.children).filter(x=>x.tagName===current.tagName):[];
   path.unshift(current.tagName.toLowerCase()+(siblings.length>1?':nth-of-type('+(siblings.indexOf(current)+1)+')':''));current=current.parentElement;
  }
  links.push({url:a.href,text:(a.textContent?.trim()||a.querySelector('img')?.alt||a.getAttribute('aria-label')||'').trim().slice(0,200),hiddenReasons:[...new Set(hiddenReasons)],inNavigation:!!a.closest('nav,[role="navigation"],[role="menu"],[role="menubar"]'),selector:path.join(' > '),snippet:a.outerHTML.slice(0,600),source:'动态 DOM 与计算样式'});
 }
 return {links,truncated:all.length>2000};
};

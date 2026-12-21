// Bounded readiness shared by DOM collection and visual evidence. No arbitrary clicks.
const visual=require('./visual-capture.cjs'),linkObserver=require('./link-observer.cjs');
const defaults={readiness:'dom',waitSelector:'',waitMs:1000,stableMs:600,scrollSteps:4,scrollWaitMs:300,blockMedia:true};
function options(input={}){
 const o={...defaults,...input};
 for(const [k,lo,hi] of [['waitMs',0,5000],['stableMs',200,2000],['scrollSteps',0,15],['scrollWaitMs',100,1000]])if(!Number.isInteger(o[k])||o[k]<lo||o[k]>hi)throw Error('动态参数无效：'+k);
 if(!['dom','network'].includes(o.readiness)||typeof o.waitSelector!=='string'||o.waitSelector.length>300||typeof o.blockMedia!=='boolean')throw Error('动态等待配置无效');
 return o;
}
async function collect(page,url,timeout,input={},screenshotPath=null){
 const o=options(input),start=Date.now(),deadline=start+Math.max(100,timeout*1000),left=()=>Math.max(1,deadline-Date.now());
 const observedRequests=[],consoleErrors=[],requestFailures=[],pending=new Set();let lastNetwork=Date.now(),dropped=0;const criticalFailures=[];
 const critical=(target,type)=>type==='script'||(['document','fetch','xhr'].includes(type)&&new URL(target).origin===new URL(url).origin);
 const relevant=r=>!['websocket','eventsource','media'].includes(r.resourceType());
 const onRequest=r=>{if(relevant(r))pending.add(r)};
 const onDone=r=>{pending.delete(r);lastNetwork=Date.now()};
 const onResponse=r=>{if(r.status()>=400&&critical(r.url(),r.request().resourceType())&&criticalFailures.length<20)criticalFailures.push({url:r.url().slice(0,2048),status:r.status(),resourceType:r.request().resourceType()});if(observedRequests.length<80)observedRequests.push({url:r.url().slice(0,2048),method:r.request().method(),resourceType:r.request().resourceType(),status:r.status()});else dropped++};
 const onError=e=>{if(consoleErrors.length<20)consoleErrors.push(e.message.slice(0,300))};
 const onFailed=r=>{onDone(r);if(critical(r.url(),r.resourceType())&&criticalFailures.length<20)criticalFailures.push({url:r.url().slice(0,2048),error:r.failure()?.errorText||'请求失败',resourceType:r.resourceType()});if(requestFailures.length<20)requestFailures.push({url:r.url().slice(0,2048),resourceType:r.resourceType(),error:r.failure()?.errorText?.slice(0,200)||'请求失败'})};
 page.on('request',onRequest);page.on('requestfinished',onDone);page.on('requestfailed',onFailed);page.on('response',onResponse);page.on('pageerror',onError);
 let response,selectorReady=!o.waitSelector,domStable=false,networkSettled=false,scrolls=0,scrollComplete=o.scrollSteps===0;const warnings=[];
 const pause=ms=>page.waitForTimeout(Math.min(ms,left()));
 async function stable(){
  while(Date.now()<deadline){
   const state=await page.evaluate(()=>({quiet:Date.now()-(window.__sitewatchMutation?.last||Date.now()),ready:document.readyState!=='loading'}));
   domStable=state.ready&&state.quiet>=o.stableMs;networkSettled=pending.size===0&&Date.now()-lastNetwork>=500;
   if(domStable&&(o.readiness==='dom'||networkSettled))return true;
   await pause(100);
  }
  return false;
 }
 try{
  await page.addInitScript(()=>{const track={last:Date.now()};Object.defineProperty(window,'__sitewatchMutation',{value:track,configurable:true});new MutationObserver(()=>{track.last=Date.now()}).observe(document,{subtree:true,childList:true,characterData:true,attributes:true})});
  response=await page.goto(url,{waitUntil:'domcontentloaded',timeout:left()});
  if(o.waitSelector){try{await page.locator(o.waitSelector).first().waitFor({state:'visible',timeout:left()});selectorReady=true}catch(e){warnings.push('指定元素未就绪：'+o.waitSelector)}}
  if(Date.now()<deadline&&o.waitMs)await pause(o.waitMs);
  if(selectorReady&&Date.now()<deadline)await stable();
  if(selectorReady&&domStable){
   for(let i=0;i<o.scrollSteps&&Date.now()<deadline;i++){
    const position=await page.evaluate(()=>{const root=document.scrollingElement||document.documentElement;const before=root.scrollTop;window.scrollBy(0,Math.max(400,innerHeight*.8));return {before,after:root.scrollTop,bottom:root.scrollTop+innerHeight>=root.scrollHeight-2,height:root.scrollHeight}});
    scrolls++;await pause(o.scrollWaitMs);
    const height=await page.evaluate(()=>(document.scrollingElement||document.documentElement).scrollHeight);
    if(position.bottom&&height===position.height){scrollComplete=true;break}
   }
   if(o.scrollSteps){await page.evaluate(()=>window.scrollTo(0,0));if(Date.now()<deadline)await stable()}
  }
  networkSettled=pending.size===0&&Date.now()-lastNetwork>=500;
  const complete=criticalFailures.length===0&&selectorReady&&domStable&&(o.readiness==='dom'||networkSettled)&&(!o.scrollSteps||scrollComplete)&&Date.now()<deadline;
  if(criticalFailures.length)warnings.push('脚本或本站接口请求失败，动态内容可能缺失');
  if(!domStable)warnings.push('DOM 在预算内未达到稳定窗口');
  if(o.readiness==='network'&&!networkSettled)warnings.push('相关网络请求在预算内未稳定');
  if(o.scrollSteps&&!scrollComplete)warnings.push('达到滚动次数或时间上限，懒加载内容可能未完全覆盖');
  let screenshotError,screenshotTime;
  if(screenshotPath){
   try{if(!complete)throw Error('动态页面未完整就绪，未生成可确认视觉基线');const captured=await visual.capture(page,screenshotPath,left());if(!captured.fontsReady)warnings.push('字体加载未完成，截图保留当前显示效果');screenshotTime=new Date().toISOString()}catch(e){screenshotError=e.message.slice(0,300)}
  }
  const linkSnapshot=await page.evaluate(linkObserver.observe);
  const body=await page.content();if(Buffer.byteLength(body)>1000000)throw Error('渲染 DOM 超过 1MB');
  return {...(linkSnapshot?{linkObservations:linkSnapshot.links,linkObservationsTruncated:linkSnapshot.truncated}:{}),status:response?.status()||0,url:page.url(),body,bytes:Buffer.byteLength(body),contentType:'text/html; charset=utf-8',observedRequests,consoleErrors,requestFailures,networkSettled,renderComplete:complete,renderDiagnostics:{strategy:o.readiness,selector:o.waitSelector,selectorReady,domStable,networkSettled,pendingRequests:pending.size,scrolls,scrollComplete,durationMs:Date.now()-start,warnings,criticalFailures,requestsTruncated:dropped>0},...(screenshotPath?{screenshotPath:screenshotTime?screenshotPath:null,screenshotTime,screenshotError}:{})};
 }finally{
  page.off('request',onRequest);page.off('requestfinished',onDone);page.off('requestfailed',onFailed);page.off('response',onResponse);page.off('pageerror',onError);
 }
}
module.exports={options,collect};

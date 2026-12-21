// Chromium viewport capture with bounded font readiness; no indefinite font wait.
const fs=require('fs/promises');
exports.capture=async(page,path,timeout)=>{
 const end=Date.now()+Math.max(1,timeout);
 const bounded=async(fn)=>{let id;try{return await Promise.race([fn(),new Promise((_,reject)=>{id=setTimeout(()=>reject(Error('截图超过剩余时间预算')),Math.max(1,end-Date.now()))})])}finally{clearTimeout(id)}};
 const fontsReady=await bounded(()=>page.evaluate(async()=>{if(!document.fonts||document.fonts.status==='loaded')return true;let id;try{return await Promise.race([document.fonts.ready.then(()=>true),new Promise(resolve=>{id=setTimeout(()=>resolve(false),1000)})])}finally{clearTimeout(id)}}));
 const session=await bounded(()=>page.context().newCDPSession(page));
 try{
  const result=await bounded(()=>session.send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,fromSurface:true}));
  await fs.writeFile(path,Buffer.from(result.data,'base64'));return {fontsReady};
 }finally{await session.detach().catch(()=>{})}
};

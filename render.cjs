// One browser/context per job, fresh page per URL. Never attach to user Chrome.
const helpers=require('./browser-context.cjs'),dynamic=require('./dynamic-page.cjs');
async function main(){
 let browser,context;try{
  if(process.argv.includes('--diagnose')){browser=await helpers.launch(helpers.playwright());process.stdout.write(JSON.stringify({ok:true,version:browser.version(),message:'隔离浏览器启动正常'}));return}
  if(process.argv.includes('--server')){
   const lines=require('readline').createInterface({input:process.stdin,crlfDelay:Infinity});let initialized=false;
   for await(const line of lines){
    try{
     const request=JSON.parse(line);
     if(!initialized){browser=await helpers.launch(helpers.playwright());context=await helpers.context(browser,request.url,request.profile||{},request.options||{});initialized=true;process.stdout.write(JSON.stringify({ready:true})+'\n');continue}
     const page=await context.newPage();page.on('dialog',d=>d.dismiss().catch(()=>{}));
     try{const result=await dynamic.collect(page,request.url,request.timeout,request.options,request.screenshotPath);process.stdout.write(JSON.stringify({result})+'\n')}finally{await page.close()}
    }catch(e){process.stdout.write(JSON.stringify({error:e.message.slice(-1500)})+'\n');if(!initialized)break}
   }
  }else{
   const input=helpers.profile(),profile=input.profile||input,options=input.options||{};browser=await helpers.launch(helpers.playwright());context=await helpers.context(browser,process.argv[2],profile,options);const page=await context.newPage();page.on('dialog',d=>d.dismiss().catch(()=>{}));process.stdout.write(JSON.stringify(await dynamic.collect(page,process.argv[2],Number(process.argv[3]),options,input.screenshotPath)));
  }
 }finally{await browser?.close()}
}
main().catch(e=>{process.stderr.write(e.message.slice(-2500));process.exitCode=1});

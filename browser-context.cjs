// Shared isolated collection context. Session headers never apply to another origin.
const fs=require('fs');
exports.playwright=()=>{try{return require('playwright')}catch{return require(process.env.SITEWATCH_PLAYWRIGHT || 'playwright')}};
exports.profile=()=>process.argv.includes('--profile-stdin')?JSON.parse(fs.readFileSync(0,'utf8')||'{}'):{};
exports.launch=async pw=>{const executablePath=process.env.SITEWATCH_CHROME||(process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':undefined);return pw.chromium.launch({headless:true,timeout:10000,...(executablePath&&fs.existsSync(executablePath)?{executablePath}:{})})};
exports.context=async(browser,url,profile,options={})=>{
 const expected=new URL(url).origin;
 if(profile.origin&&new URL(profile.origin).origin!==expected)throw Error('会话配置站点源不匹配');
 const context=await browser.newContext({viewport:{width:1440,height:1000},deviceScaleFactor:1,acceptDownloads:false,serviceWorkers:'block',ignoreHTTPSErrors:false});
 const headers=Object.fromEntries(Object.entries(profile.headers||{}).filter(([key])=>key.toLowerCase()!=='cookie').map(([key,value])=>[key.toLowerCase(),value]));
 const rawCookie=Object.entries(profile.headers||{}).find(([key])=>key.toLowerCase()==='cookie')?.[1];
 if(rawCookie){const cookies=rawCookie.split(';').map(part=>{const i=part.indexOf('=');return i>0?{name:part.slice(0,i).trim(),value:part.slice(i+1).trim(),url:expected+'/'}:null}).filter(Boolean);await context.addCookies(cookies)}
 await context.route('**/*',async route=>{
  const request=route.request();let parsed;try{parsed=new URL(request.url())}catch{return route.abort()}
  if(options.blockMedia!==false&&request.resourceType?.()==='media')return route.abort();
  if(!['http:','https:','data:','blob:'].includes(parsed.protocol))return route.abort();
  if(profile.allowedHosts&&['http:','https:'].includes(parsed.protocol)&&!profile.allowedHosts.includes(parsed.hostname))return route.abort();
  if(request.isNavigationRequest()&&request.frame()===request.frame().page().mainFrame()&&parsed.origin!==expected)return route.abort();
  if(profile.origin&&parsed.hostname===new URL(url).hostname&&parsed.origin!==expected)return route.abort();
  if(parsed.origin===expected&&Object.keys(headers).length){
   // continue(headers) reuses custom headers across redirects. Fetch one hop only,
   // then let the browser follow Location as a fresh request under this policy.
   try{const response=await route.fetch({headers:{...request.headers(),...headers},maxRedirects:0,timeout:10000});return route.fulfill({response})}catch{return route.abort()}
  }
  return route.continue();
 });
 return context;
};

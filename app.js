'use strict';
let currentUser=null;
let JOBS=[],jobPoll;
let S=null,routeInfo={},pageNum=1,searchTimer,pollTimer,overviewFocus=null,monitorListFocus=null;
const $=s=>document.querySelector(s),$$=s=>Array.from(document.querySelectorAll(s));
const TYPES=['HTTP','PING','DNS','篡改','挂马','敏感词','暗链','仿冒钓鱼','证书'];
const LEVELS=['信息','低危','中危','高危'];
const NAV=[['工作台',[['overview','overview','监测概览'],['analysis','analysis','资产分析']]],['资产与监测',[['assets','assets','网站资产'],['tasks','clock','任务监测中心'],['ipv6','globe','IPv6 专项监测'],['jobs','jobs','执行作业中心'],['parameters','sliders','任务参数配置'],['records','file','监测记录']]],['漏洞管理',[['vulnerabilities','shield','Web 漏洞检测']]],['事件运营',[['events','flag','网站事件'],['rules','layers','事件研判规则'],['words','text','敏感词管理']]],['通知与交付',[['policies','bell','消息通知策略'],['notificationChannels','sliders','通知渠道'],['inbox','mail','消息记录'],['templates','file','消息通知模板'],['contacts','people','联系人组'],['reports','file','临时报告管理'],['plans','calendar','周期报告管理'],['downloads','download','报告下载中心'],['exports','jobs','导出历史记录']]],['管理',[['quotas','gauge','网站授权与配额'],['settings','sliders','系统与审计']]]];
// Interface symbols use a consistent 24px line grid.
const ICONS={
 plane:'<path d="M3 10.5 21 3l-6.5 18-3.2-8-8.3-2.5ZM11.3 13 21 3"/>',
 chat:'<path d="M20 11a7.5 7.5 0 0 1-7.5 7.5H8L4 21v-5a7.5 7.5 0 0 1 6-12.5h2.5A7.5 7.5 0 0 1 20 11ZM8 11h.01m4 0h.01m4 0h.01"/>',
 phone:'<rect x="6" y="3" width="12" height="18" rx="2"/><path d="M10 17h4"/>',
 overview:'<rect x="3" y="3" width="7" height="7" rx="1.4"/><rect x="14" y="3" width="7" height="7" rx="1.4"/><rect x="3" y="14" width="7" height="7" rx="1.4"/><rect x="14" y="14" width="7" height="7" rx="1.4"/>',
 analysis:'<path d="M4 4v16h16M8 15v2m4-5v5m4-9v9m4-13v13"/>',
 assets:'<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8m-4-4v4M3 8h18"/>',
 globe:'<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
 pulse:'<path d="M2 12h5l3-7 4 14 3-7h5"/>',
 jobs:'<path d="M4 7h15l-3-3m4 13H5l3 3M19 7l-3 3M5 17l3-3"/>',
 sliders:'<path d="M4 6h5m4 0h7M4 12h9m4 0h3M4 18h2m4 0h10"/><circle cx="11" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="8" cy="18" r="2"/>',
 file:'<path d="M13 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10l-7-7Z"/><path d="M13 3v7h7M8 14h8m-8 3h5"/>',
 shield:'<path d="M12 22s8-4 8-11V6l-8-3-8 3v5c0 7 8 11 8 11Z"/><path d="m9 12 2 2 4-4"/>',
 risk:'<path d="M10.3 4.9 3.1 18a1.4 1.4 0 0 0 1.2 2h15.4a1.4 1.4 0 0 0 1.2-2L13.7 4.9a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4m0 3.5h.01"/>',
 flag:'<path d="M5 21V4c4-4 10 4 14 0v10c-4 4-10-4-14 0"/>',
 layers:'<path d="m3 9 9-5 9 5-9 5-9-5Zm0 5 9 5 9-5"/>',
 text:'<path d="M4 7V5h16v2m-8-2v14m-3 0h6"/>',
 lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
 eye:'<path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.5"/>',
 eyeOff:'<path d="m3 3 18 18M10.5 6.1c.5-.1 1-.1 1.5-.1 6 0 9.5 6 9.5 6a14 14 0 0 1-2.5 3M6.4 7.8A17 17 0 0 0 2.5 12s3.5 6 9.5 6a10 10 0 0 0 3.8-.7"/>',
 bell:'<path d="M18 9a6 6 0 0 0-12 0c0 6-2 6-2 8h16c0-2-2-2-2-8Zm-8 11a2 2 0 0 0 4 0"/>',
 people:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v2m2-15a3 3 0 0 1 0 6m5 9v-2a5 5 0 0 0-4-5"/>',
 calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m-13 5h2m4 0h2"/>',
 download:'<path d="M12 3v12m-4-4 4 4 4-4M4 16v4h16v-4"/>',
 gauge:'<path d="M5 19a9 9 0 1 1 14 0H5Zm7-4 4-4"/>',
 mail:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/>',
 building:'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 7h1m4 0h1m-6 4h1m4 0h1m-5 10v-5h4v5"/>',
 database:'<ellipse cx="12" cy="5.5" rx="8" ry="3"/><path d="M4 5.5v13c0 4 16 4 16 0v-13M4 12c0 4 16 4 16 0"/>',
 link:'<path d="m10 13 4-4m-6 6-1 1a3.5 3.5 0 0 1-5-5l4-4a3.5 3.5 0 0 1 5 0m2 10a3.5 3.5 0 0 0 5 0l4-4a3.5 3.5 0 0 0-5-5l-1 1" transform="translate(1 0) scale(.92 1)"/>',
 bug:'<rect x="7" y="7" width="10" height="14" rx="5"/><path d="m8 4 2 3m6-3-2 3M3 9l4 2m10 0 4-2M3 15h4m10 0h4M4 21l4-2m8 0 4 2m-8-8v8"/>',
 target:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
 award:'<circle cx="12" cy="9" r="5"/><path d="m8 12-2 9 6-3 6 3-2-9"/>',
 offline:'<circle cx="12" cy="12" r="9"/><path d="M8 12h8"/>',
 check:'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
 dismiss:'<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6m0-6-6 6"/>',
 arrow:'<path d="M5 12h14m-5-5 5 5-5 5"/>',
 chevron:'<path d="m6 9 6 6 6-6"/>',
 refresh:'<path d="M20 4v5h-5M4 20v-5h5M4 10a8 8 0 0 1 14-4l2 3M4 15l2 3a8 8 0 0 0 14-4"/>'
};
const uiIcon=name=>`<svg class="ui-icon" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONS[name]}</svg>`;
const LABELS=Object.fromEntries(NAV.flatMap(g=>g[1].map(x=>[x[0],x[2]])));
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const js=v=>esc(JSON.stringify(v));
// Asset/configuration identifiers also work over LAN HTTP.
const id=p=>{
 const bytes=new Uint8Array(16);
 globalThis.crypto.getRandomValues(bytes);
 return p+'-'+Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
};
const fmt=v=>v?new Date(v).toLocaleString('zh-CN',{hour12:false}):'—';
// Organization navigation is a local workspace filter, not an authorization boundary.
let selectedOrg=localStorage.getItem('sitewatch-org')||'',orgOpen=false;
function orgAssets(){return S.assets.filter(a=>!selectedOrg||(a.org||'默认组织')===selectedOrg)}
function inOrg(row){return !selectedOrg||orgAssets().some(a=>String(a.id)===String(row.assetId))}
function orgTasks(){return S.tasks.filter(inOrg)}
function orgEvents(){return S.events.filter(inOrg)}
function orgRecords(){return S.records.filter(inOrg)}
function orgReports(){return S.reports.filter(r=>!selectedOrg||r.config?.org===selectedOrg||(r.snapshot?.assets?.length&&r.snapshot.assets.every(a=>(a.org||'默认组织')===selectedOrg)))}
function organizationNames(){return [...new Set([...(S.organizations||[]),...S.assets.map(a=>a.org||'默认组织')])].sort((a,b)=>a.localeCompare(b,'zh-CN'))}
function updateOrgSelector(){let el=$('.workspace');if(!el)return;el.outerHTML=`<div class="workspace"><button class="org-toggle" aria-expanded="${orgOpen}" aria-controls="orgPicker" onclick="toggleOrgPicker()"><span class="org-symbol">${uiIcon('building')}</span><span>${esc(selectedOrg||'全部机构')}<small>机构工作空间</small></span><b>${uiIcon('chevron')}</b></button><div id="orgPicker" class="org-picker" ${orgOpen?'':'hidden'}><input id="orgSearch" type="search" aria-label="查找机构" placeholder="输入机构名称查找" oninput="filterOrganizations(this.value)"><div id="orgResults">${orgOptions('')}</div><button class="org-create" onclick="createOrganization()">＋ 新建机构</button></div></div>`}
function orgOptions(q){let names=organizationNames().filter(n=>n.toLowerCase().includes(q.toLowerCase()));return (!q?`<button class="org-option ${!selectedOrg?'chosen':''}" onclick="chooseOrg('')">全部机构 <span>${S.assets.filter(a=>!a.archived).length}</span></button>`:'')+names.map(n=>`<button class="org-option ${selectedOrg===n?'chosen':''}" onclick="chooseOrg(${esc(JSON.stringify(n))})">${esc(n)}<span>${S.assets.filter(a=>(a.org||'默认组织')===n&&!a.archived).length}</span></button>`).join('')+(names.length?'':'<div class="org-empty">未找到匹配的机构</div>')}
function toggleOrgPicker(){orgOpen=!orgOpen;updateOrgSelector();if(orgOpen)$('#orgSearch').focus()}
function filterOrganizations(q){$('#orgResults').innerHTML=orgOptions(q)}
function chooseOrg(name){selectedOrg=name;localStorage.setItem('sitewatch-org',name);orgOpen=false;closeModal();pageNum=1;routeInfo.params={};if(['asset','event'].includes(routeInfo.page))route('overview');else if(location.hash.includes('?'))route(routeInfo.page);else render()}
function createOrganization(){openModal('新建机构',field('name','机构名称 *','','text','required maxlength="100"')+notice('机构用于资产分组。管理员可在「网站授权与配额」按机构筛选并批量分配网站。')+formActions(),async f=>{let name=f.get('name').trim();if(!name)throw Error('请输入机构名称');if(organizationNames().includes(name))throw Error('该机构已存在');await saveEditor('新建机构：'+name,()=>{S.organizations=S.organizations||[];S.organizations.push(name)});chooseOrg(name)})}
function localDay(d){let n=new Date(d);return new Date(n-n.getTimezoneOffset()*60000).toISOString().slice(0,10)}
function dashSet(update){
 const params={...routeInfo.params,...update},query=new URLSearchParams(params).toString();
 if(location.hash==='#overview'+(query?'?'+query:''))return;
 const focus=document.activeElement;
 overviewFocus=focus?.matches('input, button')?{id:focus.id,key:focus.dataset.dashFocus}:null;
 route('overview',params);
}
function dashRange(p){
 const date=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value+'T12:00:00'))?value:'';
 const end=date(p.end)||localDay(new Date());
 const days=[1,7,30,180].includes(Number(p.period))?Number(p.period):7;
 const base=new Date(end+'T12:00:00');
 base.setDate(base.getDate()-(days-1));
 const start=date(p.start);
 return {start:start&&start<=end?start:localDay(base),end};
}
function dashFilter(rows,range){return rows.filter(r=>{let date=r.createdAt||r.time;if(!date)return false;let day=localDay(date);return day>=range.start&&day<=range.end})}
function dashDates(p){return `<div class="dash-dates"><div class="segments">${[['1','今日'],['7','近七天'],['30','近一月'],['180','近半年']].map(([n,t])=>`<button class="${!p.start&&!p.end&&(p.period||'7')===n?'selected':''}" data-dash-focus="period-${n}" aria-pressed="${!p.start&&!p.end&&(p.period||'7')===n}" onclick="dashSet({period:'${n}',start:'',end:''})">${t}</button>`).join('')}</div><div class="date-pair"><input type="date" id="dashStart" aria-label="概览开始日期" value="${esc(p.start||'')}" onchange="changeDashDate()"><span>→</span><input type="date" id="dashEnd" aria-label="概览结束日期" value="${esc(p.end||'')}" onchange="changeDashDate()"></div></div>`}
function changeDashDate(){let start=$('#dashStart').value,end=$('#dashEnd').value;if(start&&start>(end||localDay(new Date()))){toast('开始日期不能晚于结束日期（默认今天）');return}dashSet({start,end})}
const MONITOR_ICONS={HTTP:'globe',PING:'pulse',DNS:'database',篡改:'file',挂马:'bug',敏感词:'text',暗链:'link',仿冒钓鱼:'target',证书:'award'};
const MONITOR_LABELS={HTTP:'HTTP 可用性',PING:'PING 可用性',DNS:'DNS 解析',篡改:'页面篡改',证书:'证书监测'};
function dashEmpty(title,sub='新的检测结果将自动汇总到这里',icon='pulse'){
 return `<div class="dash-empty"><span class="empty-orbit">${uiIcon(icon)}</span><b>${esc(title)}</b><small>${esc(sub)}</small></div>`;
}
function dashSegments(label,key,options,current){
 return `<div class="segments" role="group" aria-label="${label}">${options.map(([value,text])=>`<button class="${current===value?'selected':''}" aria-pressed="${current===value}" data-dash-focus="${key}-${value}" onclick="dashSet({${key}:'${value}'})">${text}</button>`).join('')}</div>`;
}
function guardBanner(first,hours){
 return `<section class="guard-banner" aria-labelledby="guard-title">
  <div class="guard-copy"><h2 id="guard-title">监测历时</h2>
   ${first!==null?`<div class="guard-elapsed"><span class="guard-unit"><b>${String(Math.floor(hours/24)).padStart(2,'0')}</b><span>天</span></span><span class="guard-unit"><b>${String(hours%24).padStart(2,'0')}</b><span>小时</span></span></div><p>从首条真实监测记录开始计算</p>`:'<div class="guard-elapsed guard-wait">等待首次监测</div><p>首条监测记录生成后开始计时</p>'}
  </div>
  <div class="guard-visual" aria-hidden="true"><div class="guard-grid"></div><div class="guard-orbit orbit-outer"></div><div class="guard-orbit orbit-inner"></div><div class="guard-sweep"></div><span class="guard-node node-one"></span><span class="guard-node node-two"></span><span class="guard-node node-three"></span><div class="guard-emblem">${uiIcon('shield')}</div></div>
 </section>`;
}
function overviewView(p={}){
 const assets=orgAssets().filter(a=>!a.archived),allRecords=orgRecords();
 const summary=monitorWebsiteSummary(assets,allRecords);
 const {counts:{online,offline},riskSites}=summary;
 const riskCount=assets.filter(site=>riskSites.has(String(site.id))).length;
 const showingAnalytics=p.panel==='analytics'||(!p.panel&&['period','start','end','demo','mode','latency'].some(key=>p[key]));
 let first=null;
 for(const record of allRecords){
  const timestamp=Date.parse(record.time);
  if(record.source!=='演示'&&Number.isFinite(timestamp)&&(first===null||timestamp<first))first=timestamp;
 }
 const hours=first===null?0:Math.max(0,Math.floor((Date.now()-first)/3600000));
 const onlineRate=assets.length?`${(100*online/assets.length).toLocaleString('zh-CN',{maximumFractionDigits:1})}%`:'—';
 const statusCards=[
  ['网站总数',assets.length,'assets',"monitorListSet({panel:'sites',health:''})",'base','当前机构可见的未归档网站'],
  ['在线网站',online,'pulse',"monitorListSet({panel:'sites',health:'online'})",'online',assets.length?`占全部网站 ${onlineRate}`:'暂无网站'],
  ['离线网站',offline,'offline',"monitorListSet({panel:'sites',health:'offline'})",'offline','最近一次入口 HTTP 无响应'],
  ['风险网站',riskCount,'risk',"monitorListSet({panel:'sites',health:'risk'})",'risk','存在未完成的本机检测事件']
 ];
 return `<div class="dashboard dash-polished overview-console">
  <div class="dash-page-title">
   <div><h1>监测概览</h1><p>${esc(selectedOrg||'全部机构')}<i></i>网站运行与安全事件</p></div>
   <div class="overview-actions">
    <button type="button" class="btn" onclick="route('records')">${uiIcon('file')}监测记录</button>
    <button type="button" class="btn primary" onclick="route('tasks')">${uiIcon('pulse')}任务监测中心</button>
   </div>
  </div>
  <section class="health-overview" aria-label="网站状态">
   <div class="health-grid">${statusCards.map(([label,value,icon,action,tone,hint])=>`<button type="button" class="health-card tone-${tone}${value?' has-value':''}" onclick="${esc(action)}"><span class="health-kicker"><span class="health-icon">${uiIcon(icon)}</span><span class="health-label">${label}</span></span><span class="health-arrow">${uiIcon('arrow')}</span><strong>${value.toLocaleString()}</strong><span class="health-hint">${hint}</span></button>`).join('')}</div>
   ${guardBanner(first,hours)}
  </section>
  <div class="monitor-overview-tabs" role="group" aria-label="概览内容">
   <button type="button" id="overview-sites" aria-pressed="${!showingAnalytics}" onclick="monitorListSet({panel:'sites'})">${uiIcon('assets')}网站列表</button>
   <button type="button" id="overview-analytics" aria-pressed="${showingAnalytics}" onclick="monitorListSet({panel:'analytics'})">${uiIcon('analysis')}趋势与事件</button>
  </div>
  ${quotaNotice()}
  ${showingAnalytics?overviewAnalytics(p,assets,allRecords):monitorWebsiteList(p,assets,summary)}
 </div>`;
}
function overviewAnalytics(p,assets,allRecords){
 const range=dashRange(p),records=dashFilter(allRecords,range);
 const events=dashFilter(orgEvents().filter(e=>p.demo==='1'||e.source==='本机检测'),range);
 const judged=events.filter(e=>e.judgment!=='未研判'),valid=events.filter(e=>e.judgment==='有效'),invalid=events.filter(e=>e.judgment==='无效');
 const eventFilters=p.demo==='1'?{}:{source:'本机检测'};
 const eventAction=params=>`route('events',${JSON.stringify({...params,...range,...eventFilters})})`;
 const mode=['records','judged','valid'].includes(p.mode)?p.mode:'records';
 const distributionRows=({records,judged,valid})[mode];
 const distribution=TYPES.map(type=>({type,count:distributionRows.filter(row=>row.type===type).length})).sort((a,b)=>b.count-a.count);
 const maxCount=distribution[0]?.count||1;
 const distAction=type=>mode==='records'?`route('records',${JSON.stringify({type,...range})})`:eventAction({type,judgment:mode==='valid'?'有效':'已研判'});
 const latencyType=p.latency==='PING'?'PING':'HTTP',groups=new Map();
 records.filter(r=>r.type===latencyType&&r.result==='正常'&&Number.isFinite(r.evidence?.durationMs)).forEach(r=>{
  const id=String(r.assetId),group=groups.get(id)||{id,total:0,count:0};
  group.total+=r.evidence.durationMs;
  group.count++;
  groups.set(id,group);
 });
 const ranks=Array.from(groups.values()).map(g=>({...g,avg:Math.round(g.total/g.count)})).sort((a,b)=>b.avg-a.avg).slice(0,5),maxLatency=Math.max(1,...ranks.map(r=>r.avg));
 const topEvents=[...events].sort((a,b)=>LEVELS.indexOf(b.level)-LEVELS.indexOf(a.level)||new Date(b.createdAt)-new Date(a.createdAt)).slice(0,5);
 const impacted=assets.map(a=>({a,es:events.filter(e=>String(e.assetId)===String(a.id))})).filter(x=>x.es.length).sort((a,b)=>b.es.length-a.es.length).slice(0,10);
 const periodCards=[
  ['监测批次',monitorRuns(records).length,'批',`route('records',${JSON.stringify(range)})`,'pulse'],
  ['研判总数',judged.length,'个',eventAction({judgment:'已研判'}),'layers'],
  ['有效事件',valid.length,'个',eventAction({judgment:'有效'}),'check'],
  ['无效事件',invalid.length,'个',eventAction({judgment:'无效'}),'dismiss']
 ];
 return `<div class="overview-analytics">
  <section class="dash-panel period-panel" aria-labelledby="period-title">
   <div class="dash-section-title"><h2 id="period-title">时段统计</h2>${dashDates(p)}</div>
   <div class="period-grid">${periodCards.map(([label,n,unit,action,icon])=>`<button class="period-stat" onclick="${esc(action)}"><span>${uiIcon(icon)}${label}</span><strong>${n.toLocaleString()} <small>${unit}</small></strong></button>`).join('')}</div>
   <div class="dash-range-note"><span>${esc(range.start)} 至 ${esc(range.end)}</span><label><input type="checkbox" data-dash-focus="demo" ${p.demo==='1'?'checked':''} onchange="dashSet({demo:this.checked?'1':'0'})">包含其他来源（含演示）</label></div>
  </section>
  <div class="dash-columns">
    <section class="dash-panel overview-trend" aria-labelledby="trend-title">
     <div class="dash-section-title"><h2 id="trend-title">安全事件趋势</h2><span class="dash-caption">${p.demo==='1'?'全部来源':'本机检测'}</span></div>
     ${dashboardTrend(events,range,p)}
     <div class="dash-card-footer"><span><i class="legend-blue"></i>事件数量</span><span>${esc(range.start)} 至 ${esc(range.end)}</span></div>
    </section>
    <section class="dash-panel overview-events" aria-labelledby="overview-events-title">
     <div class="dash-section-title"><h2 id="overview-events-title">重点安全事件 <small>TOP 5</small></h2>${link('全部事件 →',eventAction({}))}</div>
     ${topEvents.length?`<div class="dash-table">${table(['风险等级','事件类型 / 网站','发现时间'],topEvents.map(e=>`<tr><td>${badge(e.level)}</td><td>${link(e.type,`route('event',${JSON.stringify({id:e.id})})`)}<small>${asset(e.assetId)?assetButton(e.assetId):esc(e.name||'—')}</small></td><td class="overview-event-time">${fmt(e.createdAt)}${e.source==='演示'?'<small>演示数据</small>':''}</td></tr>`))}</div>`:dashEmpty('暂无重点事件','当前时间范围内没有匹配事件','shield')}
     <div class="dash-card-footer"><span>按风险等级和发现时间排序</span></div>
    </section>
    <section class="dash-panel chart-panel" aria-labelledby="distribution-title">
     <div class="dash-section-title"><h2 id="distribution-title">按监测类型分布</h2>${dashSegments('统计口径','mode',[['records','监测数据'],['judged','研判数据'],['valid','有效事件']],mode)}</div>
     ${distribution.some(row=>row.count)?`<div class="chart-rows">${distribution.map(({type,count})=>`<button class="chart-row" onclick="${esc(distAction(type))}"><span class="chart-name">${uiIcon(MONITOR_ICONS[type])}${MONITOR_LABELS[type]||type}</span><span class="chart-meter" aria-hidden="true"><i style="--bar-width:${count/maxCount*100}%"></i></span><strong>${count.toLocaleString()}</strong></button>`).join('')}</div>`:dashEmpty('暂无匹配数据','可以切换统计口径或调整时间范围','analysis')}
     <div class="dash-card-footer"><span>${distributionRows.length?'点击监测类型可查看明细':''}</span><span>${mode==='records'?'单位：次':'单位：个'}</span></div>
    </section>
    <section class="dash-panel chart-panel latency-panel" aria-labelledby="latency-title">
     <div class="dash-section-title"><h2 id="latency-title">网站响应延迟 <small>TOP 5</small></h2>${dashSegments('延迟监测类型','latency',[['HTTP','HTTP'],['PING','PING']],latencyType)}</div>
     ${ranks.length?`<div class="chart-rows response-rows">${ranks.map((r,i)=>`<button class="chart-row response-row" onclick="route('records',${js({assetId:r.id,type:latencyType,...range})})"><span class="rank">${i+1}</span><span class="response-name">${esc(asset(r.id)?.name||'网站')}</span><strong>${r.avg.toLocaleString()} <small>ms</small></strong><span class="chart-meter" aria-hidden="true"><i style="--bar-width:${Math.max(0,r.avg/maxLatency*100)}%"></i></span></button>`).join('')}</div>`:dashEmpty('暂无响应数据',latencyType==='PING'?'执行 PING 监测后展示网络延迟':'执行 HTTP 监测后展示成功请求的平均采集耗时','gauge')}
     <div class="dash-card-footer"><span>按成功检测的平均采集耗时排序</span>${link('监测记录 →',`route('records',${JSON.stringify({type:latencyType,...range})})`)}</div>
    </section>
  </div>
  <section class="dash-panel affected-panel"><div class="dash-section-title"><h2>受影响网站 <small>TOP 10</small></h2>${link('资产分析 →',`route('analysis',${JSON.stringify(range)})`)}</div><div class="dash-table">${table(['排名','网站名称','事件总数',...TYPES.filter(type=>type!=='证书')],impacted.map(({a,es},i)=>`<tr><td>${i+1}</td><td>${assetButton(a.id)}</td><td>${link(String(es.length),eventAction({assetId:String(a.id)}))}</td>${TYPES.filter(type=>type!=='证书').map(type=>`<td>${link(String(es.filter(e=>e.type===type).length),eventAction({assetId:String(a.id),type}))}</td>`).join('')}</tr>`),'当前范围内没有受影响网站')}</div></section>
  <section class="dash-panel service-panel"><div class="dash-section-title"><h2>服务功能</h2>${link('网站授权与配额 →',"route('quotas')")}</div>
   <div class="service-launchers">${TYPES.map(type=>`<button class="service-launcher ${['挂马','仿冒钓鱼'].includes(type)?'candidate':''}" title="${['挂马','仿冒钓鱼'].includes(type)?'规则候选，需研判':'基础监测可用'}" onclick="route('tasks',${js({type})})"><span>${uiIcon(MONITOR_ICONS[type])}</span>${type}</button>`).join('')}</div>
   <div class="dash-card-footer"><span><i class="legend-candidate"></i>挂马和仿冒钓鱼结果需人工研判</span></div>
  </section>
  <div class="dashboard-footnote">数据来自当前机构的本机记录 · 未见异常不代表全面安全</div>
 </div>`;
}
function dashboardTrend(events,range,p){if(!events.length)return dashEmpty('暂无安全事件','当前机构与时间范围内没有匹配事件');let start=new Date(range.start+'T12:00:00'),end=new Date(range.end+'T12:00:00'),days=Math.max(1,Math.round((end-start)/86400000)+1);if(days>366)return dashEmpty('时间跨度较大','请选择一年以内的范围查看趋势');let counts=Array.from({length:days},(_,i)=>({day:localDay(new Date(start.getTime()+i*86400000)),n:0}));events.forEach(e=>{let d=localDay(e.createdAt),x=counts.find(x=>x.day===d);if(x)x.n++});let max=Math.max(...counts.map(x=>x.n),1),w=600,h=180,px=i=>40+(days===1?260:i/(days-1)*520),py=n=>155-n/max*115,points=counts.map((x,i)=>`${px(i)},${py(x.n)}`).join(' ');return `<div class="trend-chart"><svg viewBox="0 0 ${w} ${h}" role="img" aria-label="当前范围安全事件趋势"><defs><linearGradient id="trendFill" x1="0%" y1="0%" x2="0%" y2="100%"><stop stop-color="#1f9c88" stop-opacity=".22"/><stop offset="1" stop-color="#1f9c88" stop-opacity=".01"/></linearGradient></defs>${[0,1,2,3].map(i=>`<line x1="40" y1="${40+i*115/3}" x2="560" y2="${40+i*115/3}" stroke="#eaf0f7" stroke-dasharray="3 5"/><text x="24" y="${44+i*115/3}" text-anchor="end" fill="#536678" font-size="10">${Math.round(max-i*max/3)}</text>`).join('')}<polygon points="${px(0)},155 ${points} ${px(days-1)},155" fill="url(#trendFill)"/><polyline points="${points}" fill="none" stroke="#14796e" stroke-width="2.5" stroke-linejoin="round"/>${counts.filter((x,i)=>x.n||i===0||i===days-1).map(x=>{let i=counts.indexOf(x);return `<g class="trend-point" tabindex="0" role="button" aria-label="${x.day} ${x.n}个事件" onclick="route('events',{start:'${x.day}',end:'${x.day}',${p.demo==='1'?'':"source:'本机检测'"}})" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();this.onclick()}"><circle cx="${px(i)}" cy="${py(x.n)}" r="4" fill="white" stroke="#14796e" stroke-width="2"/><title>${x.day}：${x.n} 个事件</title></g>`}).join('')}${[0,Math.floor((days-1)/2),days-1].filter((v,i,a)=>a.indexOf(v)===i).map(i=>`<text x="${px(i)}" y="177" text-anchor="middle" fill="#536678" font-size="10">${counts[i].day.slice(5)}</text>`).join('')}</svg></div>`}
const WEBSITE_STATES={online:'在线',offline:'离线',warning:'访问异常',unknown:'未确认或未检测'};
function assetHealth(a,status,latestHttp=monitoringStats(orgRecords()).latestHttp){
  const state=websiteStatus(latestHttp.get(String(a.id))).state;
  if(status==='risk'||status==='safe'){
    const risk=orgEvents().some(e=>String(e.assetId)===String(a.id)&&e.source==='本机检测'&&e.judgment!=='无效'&&!['已处理','已恢复','误报'].includes(e.status));
    return status==='risk'?risk:state==='online'&&!risk;
  }
  return !WEBSITE_STATES[status]||state===status;
}

const inputDate=v=>v?String(v).slice(0,10):'';
const asset=i=>S.assets.find(a=>String(a.id)===String(i)&&(!selectedOrg||(a.org||'默认组织')===selectedOrg));
const policy=i=>S.notifyPolicies.find(p=>p.id===i);
const num=v=>Number.isFinite(Number(v))?Number(v):0;
function badge(v){let c=/异常|严重|高危|失败/.test(v)?'red':/未|待|停用|中危|候选|部分完成/.test(v)?'amber':/正常|完成|恢复|有效|启用|在线|送达/.test(v)?'green':'';return `<span class="pill ${c}">${esc(v)}</span>`}
function btn(text,fn,primary=false){if(!actionAllowed(fn))return `<button class="btn" disabled title="当前角色无此操作权限">${esc(text)}</button>`;return `<button class="btn ${primary?'primary':''}" onclick="${esc(fn)}">${esc(text)}</button>`}
function link(text,fn){if(!actionAllowed(fn))return `<span title="当前角色无此操作权限">${esc(text)}</span>`;return `<button class="link" onclick="${esc(fn)}">${esc(text)}</button>`}
function heading(t,s,actions=''){return `<div class="heading"><div><h1>${esc(t)}</h1><p class="sub">${esc(s)}</p></div><div class="row-actions">${actions}</div></div>`}
function table(h,rows,empty='暂无数据'){return `<table><thead><tr>${h.map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>${rows.length?'':`<div class="empty">${esc(empty)}</div>`}`}
function panel(title,body,action=''){return `<section class="panel">${title?`<div class="panelhead"><h2>${esc(title)}</h2>${action}</div>`:''}${body}</section>`}
function notice(s,cls=''){return `<div class="notice ${cls}">${esc(s)}</div>`}
function kv(label,value){return `<div><label>${esc(label)}</label>${value}</div>`}
function field(name,label,value='',type='text',extra=''){return `<label class="field">${esc(label)}<input name="${name}" type="${type}" value="${esc(value)}" ${extra}></label>`}
function area(name,label,value='',extra=''){return `<label class="field full">${esc(label)}<textarea name="${name}" ${extra}>${esc(value)}</textarea></label>`}
function select(name,label,options,value='',extra=''){return `<label class="field">${esc(label)}<select name="${name}" ${extra}>${options.map(o=>{let v=Array.isArray(o)?o[0]:o,t=Array.isArray(o)?o[1]:o;return `<option value="${esc(v)}" ${String(v)===String(value)?'selected':''}>${esc(t)}</option>`}).join('')}</select></label>`}
function checks(name,values,selected=[]){return `<div class="checks">${values.map(o=>{let v=Array.isArray(o)?o[0]:o,t=Array.isArray(o)?o[1]:o;return `<label><input type="checkbox" name="${name}" value="${esc(v)}" ${selected.map(String).includes(String(v))?'checked':''}>${esc(t)}</label>`}).join('')}</div>`}
function toggle(name,label,value){return `<label class="checkline"><input type="checkbox" name="${name}" ${value?'checked':''}>${esc(label)}</label>`}
function formActions(label='保存'){return `<div class="actions"><button type="button" class="btn" onclick="closeModal()">取消</button><button type="submit" class="btn primary">${esc(label)}</button></div>`}
function openModal(title,body,onSubmit,{reportIcon=''}={}){
 const dialog=$('#modal');
 dialog.classList.toggle('wide-dialog',title.startsWith('监测证据')||title.includes('监测策略')||title==='新建监测任务');
 dialog.classList.toggle('report-dialog',Boolean(reportIcon));
 dialog.setAttribute('aria-labelledby','modal-title');
 const heading=`<h2 id="modal-title">${esc(title)}</h2>`;
 const headingContent=reportIcon?`<div class="report-dialog-heading"><span class="report-heading-icon">${uiIcon(reportIcon)}</span>${heading}</div>`:heading;
 dialog.innerHTML=`<div class="modalhead">${headingContent}<button type="button" aria-label="关闭" onclick="closeModal()">×</button></div>${onSubmit?`<form id="editor">${body}<div class="editor-error" role="alert" tabindex="-1" hidden></div></form>`:body}`;
 if(!dialog.open)dialog.showModal();
 if(!onSubmit)return;

 const form=dialog.querySelector('#editor');
 const submit=form.querySelector('[type="submit"]');
 const error=form.querySelector('.editor-error');
 submit?.closest('.actions')?.before(error);
 form.onsubmit=async event=>{
  event.preventDefault();
  if(submit?.disabled)return;
  error.hidden=true;
  error.textContent='';
  if(submit)submit.disabled=true;
  try{
   await onSubmit(new FormData(form));
  }catch(err){
   if(!dialog.open||!dialog.contains(form))return;
   error.hidden=false;
   error.textContent=err?.message||'提交失败，请重试。';
   error.focus({preventScroll:true});
   error.scrollIntoView({block:'nearest',inline:'nearest'});
  }finally{
   if(submit)submit.disabled=false;
  }
 };
}
function closeModal(){$('#modal').close()}
function toast(s){$('#toast').textContent=s;$('#toast').style.display='block';clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('#toast').style.display='none',4500)}
async function api(path,body,method='POST'){let r=await fetch(path,body===undefined?{}:{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});let data=await r.json();if(r.status===401&&typeof currentUser!=='undefined'&&currentUser){currentUser=null;S=null;document.querySelector('#accountControls')?.remove();showLogin(false)}if(!r.ok)throw Error(data.error||'请求失败');return data}
async function refresh(){try{S=await api('/api/state');await loadJobs();render()}catch(e){toast(e.message)}}
async function mutate(action,fn){let before=structuredClone(S);try{fn();S.audit.unshift({time:new Date().toISOString(),action});let result=await api('/api/state',S,'PUT');S.revision=result.revision;S=await api('/api/state');await loadJobs();render();return true}catch(e){S=before;if(e.message.includes('数据已'))await refresh();throw e}}
function route(page,params={}){let q=new URLSearchParams(params);location.hash=page+(q.size?'?'+q.toString():'')}
function decodeRoute(){clearTimeout(searchTimer);wordSearchComposing=false;let [p,q='']=location.hash.slice(1).split('?');routeInfo={page:p||'overview',params:Object.fromEntries(new URLSearchParams(q))};pageNum=1;render();restoreWordSearch()}
window.addEventListener('hashchange',decodeRoute);
function rangeFilter(items,start,end){return items.filter(e=>{let date=e.createdAt||e.time;if(!date)return !start&&!end;let day=localDay(date);return (!start||day>=start)&&(!end||day<=end)})}
function currentEvents(){let p=routeInfo.params;return rangeFilter(orgEvents(),p.start,p.end).filter(e=>(!p.assetId||String(e.assetId)===p.assetId)&&(!p.type||e.type===p.type)&&(!p.status||(p.status==='未完成'?!['已处理','已恢复','误报'].includes(e.status):e.status===p.status))&&(!p.judgment||(p.judgment==='已研判'?e.judgment!=='未研判':e.judgment===p.judgment))&&(!p.source||e.source===p.source)&&(!p.q||[e.id,e.type,e.name,e.desc].join(' ').toLowerCase().includes(p.q.toLowerCase())))}
function filtersChanged(){const form=$('#filters');if(!form)return;let f=new FormData(form);let p=Object.fromEntries(Array.from(f).filter(([k,v])=>v!==''));route(routeInfo.page,p)}
function searchChanged(){clearTimeout(searchTimer);searchTimer=setTimeout(filtersChanged,350)}
function options(opts,selected,blank='全部'){return `<option value="">${blank}</option>`+opts.map(o=>`<option ${o===selected?'selected':''}>${esc(o)}</option>`).join('')}
function pagination(rows,renderRows,unit='条'){let per=12,total=Math.max(1,Math.ceil(rows.length/per));pageNum=Math.min(pageNum,total);return renderRows(rows.slice((pageNum-1)*per,pageNum*per))+`<div class="pagination">共 ${rows.length} ${unit} ${btn('上一页','changePage(-1)')} ${pageNum} / ${total} ${btn('下一页','changePage(1)')}</div>`}
function changePage(delta){pageNum=Math.max(1,pageNum+delta);render()}
function assetButton(i){let a=asset(i);return a?link(a.name,`route('asset',{id:${JSON.stringify(String(a.id))}})`):'未关联资产'}
function eventTable(list){return table(['<input aria-label="全选事件" type="checkbox" onchange="selectAllEvents(this.checked)"> 事件 / 网站','类型与等级','来源','最近发生','状态 / 研判','操作'],list.map(e=>`<tr><td><input aria-label="选择 ${esc(e.id)}" type="checkbox" name="eventSelection" value="${esc(e.id)}"> ${link(e.id,`route('event',{id:'${e.id}'})`)}<small>${assetButton(e.assetId)}</small></td><td>${esc(e.type)} ${badge(e.level)}<small>累计 ${e.count||1} 次</small></td><td>${badge(e.source||'演示')}</td><td>${fmt(e.lastSeen||e.createdAt)}</td><td>${badge(e.status)} ${badge(e.judgment||'未研判')}</td><td>${link('详情 →',`route('event',{id:'${e.id}'})`)}</td></tr>`))}
function render(){if(!S)return;updateOrgSelector();let {page,params:p}=routeInfo;$('#nav').innerHTML=renderSidebar(page);$('#breadcrumb').innerHTML='<span>网站安全运营</span><span class="crumb-divider" aria-hidden="true">/</span><b>'+esc(LABELS[page]||({'asset':'资产详情','event':'事件详情'}[page])||'工作台')+'</b>';$('#unread').textContent=S.messages.filter(m=>!m.read).length;const views={vulnerabilities:vulnerabilitiesView,overview:overviewView,assets:assetsView,asset:assetView,tasks:tasksView,jobs:jobsView,ipv6:ipv6View,parameters:parametersView,records:recordsView,events:eventsView,event:eventView,analysis:analysisView,rules:rulesView,words:wordsView,policies:policiesView,notificationChannels:notificationChannelsView,templates:templatesView,contacts:contactsView,reports:reportsView,plans:plansView,downloads:downloadsView,exports:exportsView,quotas:quotasView,inbox:inboxView,settings:settingsView};$('#view').innerHTML=(views[page]||overviewView)(p);document.title=(LABELS[page]||'详情')+' · 观域';
 if(page==='quotas')loadWebsiteAccessView();
 if(page==='overview'&&overviewFocus){
  const {id,key}=overviewFocus;
  const target=id?document.getElementById(id):$$('[data-dash-focus]').find(el=>el.dataset.dashFocus===key);
  target?.focus({preventScroll:true});
 }
 overviewFocus=null;
 if(monitorListFocus?.page===page){
  const target=document.getElementById(monitorListFocus.id);
  (target?.disabled?$('#monitor-site-results'):target)?.focus({preventScroll:true});
 }
 monitorListFocus=null;
}
function quotaNotice(){if(currentUser?.role!=='admin')return '';let qs=S.quotas.filter(q=>{let used=S.tasks.filter(t=>t.enabled&&t.types.includes(q.type)).length;return used>0&&(q.limit===0||used/q.limit*100>=q.warning)});return qs.length?`<div class="notice warn">${qs.map(q=>esc(q.type)+' 服务配置配额接近上限').join('；')}。${link('查看用量 →',"route('settings',{tab:'capacity'})")}</div>`:''}
function assetsView(p){const {latestHttp}=monitoringStats(orgRecords());let q=(p.q||'').toLowerCase(),list=orgAssets().filter(a=>[a.name,a.url,a.owner,a.group,a.tags].join(' ').toLowerCase().includes(q)&&(!p.health||assetHealth(a,p.health,latestHttp))&&(!p.group||a.group===p.group)&&(!p.coverage||orgTasks().every(t=>t.assetId!==a.id))&&(!p.owner||!a.owner||a.owner==='待分配')&&(!p.archived?!a.archived:a.archived));return heading('网站资产','资产档案、检测覆盖与责任归属统一管理。',btn('导入 CSV','importAssets()')+btn('新增网站','editAsset()',true))+panel('',`<form id="filters" class="toolbar" onsubmit="event.preventDefault();filtersChanged()"><input type="search" name="q" value="${esc(p.q||'')}" placeholder="搜索名称、URL、负责人、标签" oninput="searchChanged()"><select name="group" onchange="filtersChanged()">${options([...new Set(orgAssets().map(a=>a.group))],p.group,'全部分组')}</select><select name="archived" onchange="filtersChanged()"><option value="">正常资产</option><option value="1" ${p.archived?'selected':''}>已归档</option></select>${['coverage','owner'].filter(k=>p[k]).map(k=>`<input type="hidden" name="${k}" value="${esc(p[k])}">`).join('')}<select name="health" aria-label="网站状态" onchange="filtersChanged()">${filterChoices({...WEBSITE_STATES,safe:'未见异常',risk:'风险网站'},p.health,'全部网站状态')}</select>${btn('导出当前结果',`exportData('assets')`)}</form>${p.coverage||p.owner?notice('当前为概览下钻筛选。')+link('清除筛选',"route('assets')"):''}`+pagination(list,rows=>table(['网站 / URL','网站状态','分组 / 标签','负责人','监测覆盖','关联通知','操作'],rows.map(a=>`<tr><td>${assetButton(a.id)}<small>${esc(a.url)}</small></td><td>${websiteStatusCell(latestHttp.get(String(a.id)),false)}</td><td>${esc(a.group)}<small>${esc(a.tags||'—')}</small></td><td>${esc(a.owner||'待分配')}</td><td>${link(orgTasks().filter(t=>t.assetId===a.id).length+' 个任务',`route('tasks',{assetId:'${a.id}'})`)}<small>${a.authorized?'已确认监测授权':'未确认监测授权'}</small></td><td>${a.policyId?link(policy(a.policyId)?.name||'策略已失效',`route('policies',{id:'${a.policyId}'})`):link('关联策略',`bindPolicy(${JSON.stringify(a.id)})`)}</td><td>${link('详情',`route('asset',{id:'${a.id}'})`)} ${link('编辑',`editAsset(${JSON.stringify(a.id)})`)}</td></tr>`))))}
function assetView(p){let a=asset(p.id);if(!a)return notice('资产不存在。')+btn('返回资产',"route('assets')");let tabs=['概览','监测记录','安全事件','监测策略','网站档案'],tab=p.tab||'概览',records=orgRecords().filter(r=>r.assetId===a.id),events=orgEvents().filter(e=>e.assetId===a.id),tasks=orgTasks().filter(t=>t.assetId===a.id);let content='';if(tab==='概览')content=`<div class="stats">${[['监测任务',tasks.length,`route('asset',{id:'${a.id}',tab:'监测策略'})`],['安全事件',events.length,`route('asset',{id:'${a.id}',tab:'安全事件'})`],['监测批次',monitorRuns(records).length,`route('asset',{id:'${a.id}',tab:'监测记录'})`],['最近检测',records[0]?records[0].result:'未检测',`route('records',{assetId:'${a.id}'})`]].map(([l,v,f])=>`<button class="stat" onclick="${esc(f)}">${l}<strong style="font-size:24px">${v}</strong><span>查看详情 →</span></button>`).join('')}</div>`+panel('网站运行档案',`<div class="detailgrid">${kv('负责人',esc(a.owner||'待分配'))}${kv('组织 / 分组',esc(a.org+' / '+a.group))}${kv('通知策略',a.policyId?link(policy(a.policyId)?.name||'无效策略',`route('policies',{id:'${a.policyId}'})`):link('配置通知',`bindPolicy(${JSON.stringify(a.id)})`))}${kv('授权状态',badge(a.authorized?'已确认监测授权':'未确认监测授权'))}${kv('基线',S.baselines[String(a.id)]?fmt(S.baselines[String(a.id)].time):'未设置')}${kv('资产状态',badge(a.archived?'已归档':'正常'))}</div>`)+panel('最近事件',eventTable(events.slice(0,5)),link('全部事件 →',`route('events',{assetId:'${a.id}'})`));if(tab==='监测记录')content=panel('监测记录',monitorRunList(monitorRuns(records).slice(0,12)),link('完整记录与筛选 →',`route('records',{assetId:'${a.id}'})`));if(tab==='安全事件')content=panel('关联事件',eventTable(events),btn('生成网站报告',`editReport(null,'${a.id}')`));if(tab==='监测策略')content=panel('关联监测任务',taskTable(tasks),btn('新增监测任务',`editTask(null,'${a.id}')`,true));if(tab==='网站档案')content=panel('资产档案',`<div class="detailgrid">${[['名称',a.name],['URL',a.url],['所属单位',a.org],['应用类型',a.appType||'未填写'],['负责人',a.owner||'待分配'],['行业',a.industry||'未填写'],['标签',a.tags||'—'],['地区',a.region||'未填写'],['登记时间',fmt(a.createdAt)]].map(([k,v])=>kv(k,esc(v))).join('')}</div><div class="actions">${btn(a.archived?'恢复资产':'归档资产',`archiveAsset(${JSON.stringify(a.id)})`)}${btn('编辑档案',`editAsset(${JSON.stringify(a.id)})`,true)}</div>`);return heading(a.name,a.url,btn('返回列表',"route('assets')")+btn('编辑档案',`editAsset(${JSON.stringify(a.id)})`)+btn('漏洞扫描',`editVulnScan('${a.id}')`))+`<div class="tabs">${tabs.map(t=>`<button class="${t===tab?'active':''}" onclick="route('asset',{id:'${a.id}',tab:'${t}'})">${t}</button>`).join('')}</div>`+content}
// Build one row per execution. Older records in the same run share a timestamp.
function monitorRuns(records){
  const runs=new Map();
  for(const [index,record] of records.entries()){
    const assetId=String(record.assetId??'');
    const taskId=String(record.taskId??'');
    const identity=record.jobId?['job',assetId,record.jobId]:
      assetId&&taskId&&record.time?['legacy',assetId,taskId,record.time,record.node,record.protocol]:['record',record.id??index];
    const key=JSON.stringify(identity);
    const timestamp=Date.parse(record.time)||0;
    let run=runs.get(key);
    if(!run){
      run={key,assetId,taskId,time:record.time,timestamp,records:[]};
      runs.set(key,run);
    }
    run.records.push(record);
    if(timestamp>run.timestamp){run.timestamp=timestamp;run.time=record.time}
  }
  return [...runs.values()].sort((a,b)=>b.timestamp-a.timestamp);
}

function monitoringStats(records){
  const stats={assetRuns:new Map(),taskRuns:new Map(),latestHttp:new Map(),recentRuns:new Map()};
  for(const run of monitorRuns(records)){
    if(!stats.recentRuns.has(run.assetId))stats.recentRuns.set(run.assetId,[]);
    const recent=stats.recentRuns.get(run.assetId);
    if(recent.length<2)recent.push(run);
    stats.assetRuns.set(run.assetId,(stats.assetRuns.get(run.assetId)||0)+1);
    stats.taskRuns.set(run.taskId,(stats.taskRuns.get(run.taskId)||0)+1);
  }
  for(const record of records){
    if(record.type!=='HTTP')continue;
    const id=String(record.assetId??'');
    const previous=stats.latestHttp.get(id);
    if(!previous||(Date.parse(record.time)||0)>(Date.parse(previous.time)||0))stats.latestHttp.set(id,record);
  }
  return stats;
}

function websiteStatus(record){
  const pages=record?.evidence?.pages;
  const entry=Array.isArray(pages)?pages.find(page=>page?.depth===0||page?.depth==='0'):null;
  const rawCode=entry?.statusCode;
  const code=rawCode==null||rawCode===''?NaN:Number(rawCode);
  let state='unknown',label=record?'未确认':'未检测';
  let hint=record?'缺少入口 HTTP 结果':'暂无 HTTP 检测记录';
  if(code>=200&&code<400){state='online';label='在线';hint=`HTTP ${code}`}
  else if(code>=100&&code<=599){state='warning';label='访问异常';hint=`HTTP ${code}`}
  else if(code===0){state='offline';label='离线';hint='入口无 HTTP 响应'}
  return {state,label,hint,detail:entry?.error||hint};
}
function websiteStatusCell(record,showTime=true){
  const {state,label,hint,detail}=websiteStatus(record);
  return `<span class="website-status ${state}" title="${esc(detail)}">${label}</span><small>${esc(hint)}</small>${showTime&&record?`<small>${fmt(record.time)}</small>`:''}`;
}

function taskSchedule(t){return !t.enabled?'paused':!t.monitorStarted?'pending':'active'}
const TASK_SCHEDULES={active:'周期调度中',pending:'待首次运行',paused:'已停用'};
function filterChoices(choices,value,blank){
  return `<option value="">${esc(blank)}</option>`+Object.entries(choices).map(([key,label])=>`<option value="${esc(key)}" ${key===value?'selected':''}>${esc(label)}</option>`).join('');
}
function taskTable(list,stats){
  const columns=['任务 / 网站','监测策略','参数','状态 / 下次执行','操作'];
  if(stats)columns.splice(1,0,'网站状态','执行次数');
  const latestJobs=new Map();
  for(const job of JOBS)if(job.kind==='probe'&&!latestJobs.has(String(job.ref)))latestJobs.set(String(job.ref),job);
  const jobStates={queued:'排队中',running:'执行中',retrying:'等待重试',failed:'执行失败'};
  const rows=list.map(t=>{
    const job=latestJobs.get(String(t.id)),jobState=jobStates[job?.status];
    const taskId=JSON.stringify(String(t.id));
    const assetId=String(t.assetId);
    const assetRuns=stats?.assetRuns.get(assetId)||0;
    const websiteCells=stats?`<td>${websiteStatusCell(stats.latestHttp.get(assetId))}</td><td class="monitor-count">${link(`网站 ${assetRuns} 次`,`route('records',{assetId:${JSON.stringify(assetId)}})`)}<small>本任务 ${stats.taskRuns.get(String(t.id))||0} 次</small></td>`:'';
    return `<tr><td>${link(t.name,`editTask(${taskId})`)}<small>${assetButton(t.assetId)}</small></td>${websiteCells}
      <td>${t.types.map(type=>`<span class="tag">${esc(type)}</span>`).join('')}<small>${esc(t.scope)} · ${esc(t.protocol)} · ${esc(t.node)}</small></td>
      <td>每 ${t.interval} 分钟<small>超时 ${t.timeout}s / 连续 ${t.failures} 次</small></td>
      <td>${badge(TASK_SCHEDULES[taskSchedule(t)])}<small>${jobState?link(jobState,`route('jobs',{id:${JSON.stringify(job.id)}})`):esc(t.lastStatus||'尚未执行')}${t.nextRun?' · '+fmt(t.nextRun*1000):''}</small></td>
      <td>${link('配置',`editTask(${taskId})`)} ${link(t.enabled?'停用':'启用',`toggleTask(${taskId})`)} ${link('运行一次',`runTask(${taskId})`)}<small>${link('记录 →',`route('records',{taskId:${taskId}})`)}</small></td></tr>`;
  });
  const html=table(columns,rows);
  return stats?`<div class="monitor-task-table">${html}</div>`:html;
}
function monitorWebsiteSummary(sites,records){
  const stats=monitoringStats(records);
  const counts={online:0,offline:0,warning:0,unknown:0};
  for(const {id} of sites)counts[websiteStatus(stats.latestHttp.get(String(id))).state]++;
  const riskSites=new Map();
  for(const event of orgEvents()){
    if(event.source!=='本机检测'||event.judgment==='无效'||['已恢复','已处理','误报'].includes(event.status))continue;
    const key=String(event.assetId);
    riskSites.set(key,(riskSites.get(key)||0)+1);
  }
  return {stats,counts,riskSites};
}

function monitorListSet(update){
  const {page,params}=routeInfo;
  const next={...params,sitePage:'',...update};
  for(const key of Object.keys(next))if(next[key]==='')delete next[key];
  const query=new URLSearchParams(next).toString();
  if(location.hash===`#${page}${query?'?'+query:''}`)return;
  const focus=document.activeElement;
  if(focus?.id)monitorListFocus={page,id:focus.id};
  route(page,next);
}

function monitorListSearch(form){
  const fields=new FormData(form);
  const update={};
  for(const [key,value] of fields)update[key]=key==='q'?value.trim():value;
  monitorListSet(update);
}

function toggleMonitorWebsite(button){
  const list=button.closest('.monitor-websites');
  const wasOpen=button.getAttribute('aria-expanded')==='true';
  for(const control of list.querySelectorAll('.monitor-website-toggle')){
    const open=control===button&&!wasOpen;
    control.setAttribute('aria-expanded',String(open));
    control.closest('tr').classList.toggle('is-expanded',open);
    document.getElementById(control.getAttribute('aria-controls')).hidden=!open;
  }
}

function monitorWebsiteList(p,sites,summary,grouped=null){
  const {stats,counts,riskSites}=summary;
  const page=grouped?'tasks':'overview';
  const query=(p.q||'').trim().toLowerCase();
  const groupName=site=>site.group||'默认分组';
  const groups=Object.fromEntries([...new Set(sites.map(groupName))].sort((a,b)=>a.localeCompare(b,'zh-CN')).map(value=>[value,value]));
  const filters=[['','全部',sites.length],...Object.entries(WEBSITE_STATES).map(([state,label])=>[state,state==='unknown'?'未确认 / 未检测':label,counts[state]]),['risk','风险',sites.filter(site=>riskSites.has(String(site.id))).length]];
  const matching=sites.filter(site=>{
    const id=String(site.id);
    const state=websiteStatus(stats.latestHttp.get(id)).state;
    return (!p.health||(p.health==='risk'?riskSites.has(id):state===p.health))&&
      (!p.group||p.group===groupName(site))&&
      (!query||[site.name,site.url,site.org,groupName(site),...(grouped?.get(id)||[]).map(task=>task.name)].join(' ').toLowerCase().includes(query));
  });
  const perPage=[5,10,20].includes(Number(p.siteRows))?Number(p.siteRows):5;
  const lastPage=Math.max(1,Math.ceil(matching.length/perPage));
  const activePage=Math.min(lastPage,Math.max(1,Math.floor(Number(p.sitePage)||1)));
  const first=(activePage-1)*perPage;
  const scope=JSON.stringify([page,p,selectedOrg]);
  const previous=$('.monitor-websites');
  const expanded=previous?.dataset.scope===scope?previous.querySelector('.monitor-website-toggle[aria-expanded="true"]')?.dataset.site:grouped?p.assetId:null;
  const visible=matching.slice(first,first+perPage);
  const taskNames=new Map(orgTasks().map(task=>[String(task.id),task.name]));
  const rows=visible.map((site,index)=>{
    const id=String(site.id),recents=stats.recentRuns.get(id)||[];
    const http=stats.latestHttp.get(id),status=websiteStatus(http);
    const count=stats.assetRuns.get(id)||0,risk=riskSites.get(id)||0;
    const open=expanded===id;
    const detailId=`monitor-website-details-${index}`;
    const group=[groupName(site),!selectedOrg&&site.org].filter(Boolean).join(' · ');
    const viewRecords=`route('records',${JSON.stringify({assetId:id})})`;
    const tasks=grouped?.get(id)||[];
    const hostname=(()=>{try{return new URL(site.url).host||site.url}catch{return site.url}})();
    return `<tr class="monitor-website-row${status.state==='offline'?' is-offline':''}${open?' is-expanded':''}">
      <td class="monitor-website-identity"><div class="monitor-website-site">
        <button type="button" class="monitor-website-toggle" aria-label="${esc(site.name)}的最近执行批次" aria-expanded="${open}" aria-controls="${detailId}" data-site="${esc(id)}" onclick="toggleMonitorWebsite(this)">${uiIcon('chevron')}</button>
        <span class="monitor-website-icon">${uiIcon('globe')}</span>
        <span class="monitor-website-name"><strong title="${esc(site.name)}">${esc(site.name)}</strong><small title="${esc([site.url,group].join(' · '))}">${esc([hostname,group].join(' · '))}</small></span>
      </div></td>
      <td class="monitor-website-status"><span class="website-status ${status.state}" title="${esc(status.detail)}">${status.label}</span></td>
      <td class="monitor-website-time" data-label="最近监测">${recents.length?fmt(recents[0].time):'尚未执行'}</td>
      <td class="monitor-website-count" data-label="执行次数">${count?link(count.toLocaleString(),viewRecords):'0'}</td>
      <td class="monitor-website-risk" data-label="待处理事件">${risk?`<span class="monitor-risk-count">${risk.toLocaleString()} 条</span>`:'—'}</td>
      <td class="monitor-website-open">${link('查看网站',`route('asset',${JSON.stringify({id})})`)}</td>
    </tr>
    <tr class="monitor-website-expanded" id="${detailId}" ${open?'':'hidden'}><td colspan="6">
      <div class="monitor-website-history">
        <div class="monitor-website-history-title"><strong>${uiIcon('clock')}最近执行批次</strong>${link(`全部 ${count.toLocaleString()} 次记录 →`,viewRecords)}</div>
        ${recents.length?recents.map((run,i)=>{
          const issues=run.records.filter(isMonitorIssue).length;
          const allNormal=run.records.every(record=>record.result==='正常');
          return `<details class="monitor-website-run"><summary><strong>${i===0?'最近一批':'上一批'}<small>${esc(taskNames.get(run.taskId)||'')}</small></strong><span>${fmt(run.time)}</span><span>${run.records.length} 个检测项</span><span class="${issues?'has-issue':''}">${issues?`${issues} 项异常`:allNormal?'无异常':'查看检测结果'}</span><span class="monitor-website-run-action">查看检测项 ${uiIcon('chevron')}</span></summary><div>${monitorRunDetails(run)}</div></details>`;
        }).join(''):'<p class="monitor-website-empty-history">暂无留存执行记录。</p>'}
        ${grouped?`<details class="monitor-website-task-settings"><summary>监测任务（${tasks.length}）</summary>${tasks.length?`<div class="monitor-task-table">${taskTable(tasks)}</div>`:''}<div class="monitor-website-task-add">${link('为此网站新建任务',`editTask(null,${JSON.stringify(id)})`)}</div></details>`:''}
      </div>
    </td></tr>`;
  }).join('');
  const applyPage=(number,id,label,disabled=false,selected=false)=>`<button type="button" id="${id}" ${disabled?'disabled':''} ${selected?'aria-current="page"':''} aria-label="${esc(label)}" onclick="monitorListSet({sitePage:'${number}'})">${id==='monitor-site-prev'?'‹':id==='monitor-site-next'?'›':number}</button>`;
  const nearby=Array.from({length:Math.min(lastPage,3)},(_,i)=>i+Math.max(1,Math.min(activePage-1,lastPage-2)));
  const toolbar=`<div class="monitor-website-toolbar">
    <div class="monitor-health-tabs" role="group" aria-label="筛选网站状态">${filters.map(([key,label,n])=>`<button type="button" id="monitor-health-${key||'all'}" aria-pressed="${(p.health||'')===key}" onclick="monitorListSet({health:'${key}'})">${label} <b>${n.toLocaleString()}</b></button>`).join('')}</div>
    <form class="monitor-website-search" onsubmit="event.preventDefault();monitorListSearch(this)">
      <input type="search" id="monitor-site-query" name="q" aria-label="搜索网站名称或域名" placeholder="搜索网站名称或域名" value="${esc(p.q||'')}">
      <select id="monitor-site-group" name="group" aria-label="按分组筛选" onchange="monitorListSearch(this.form)">${filterChoices(groups,p.group,'全部分组')}</select>
      <button type="submit" id="monitor-site-search" class="btn">搜索</button>
    </form>
  </div>`;
  const clear=(p.health||p.q||p.group)?link('清除筛选',"monitorListSet({health:'',q:'',group:''})"):'';
  return `<section class="monitor-websites" data-scope="${esc(scope)}" aria-labelledby="monitor-site-title">
    <div class="monitor-website-header">
      <div class="monitor-website-title"><h2 id="monitor-site-title">网站列表</h2><span>共 ${sites.length.toLocaleString()} 个网站</span>${clear}${grouped?'':link('网站资产 →',"route('assets')")}</div>
      ${toolbar}
    </div>
    <div class="monitor-website-scroll" id="monitor-site-results" tabindex="-1" aria-label="网站筛选结果">
      ${rows?`<table class="monitor-website-table"><thead><tr><th scope="col">网站 / 业务分组</th><th scope="col" title="按最近一次入口 HTTP 结果判断">网站状态</th><th scope="col">最近监测</th><th scope="col" title="按留存的执行批次统计">执行次数</th><th scope="col">待处理事件</th><th scope="col">操作</th></tr></thead><tbody>${rows}</tbody></table>`:`<div class="empty">${sites.length?'暂无符合条件的网站':'当前范围内暂无网站'}</div>`}
    </div>
    <div class="monitor-website-pagination">
      <span aria-live="polite">${matching.length?`显示 ${visible.length===1?first+1:`${first+1}–${first+visible.length}`} 项，共 ${matching.length.toLocaleString()} 项`:'共 0 项'}</span>
      <div class="monitor-website-page-actions">
        ${lastPage>1?`<div class="monitor-website-page-buttons" role="group" aria-label="网站列表分页">${applyPage(activePage-1,'monitor-site-prev','上一页',activePage===1)}${nearby.map(number=>applyPage(number,`monitor-site-page-${number}`,`第 ${number} 页`,false,number===activePage)).join('')}${applyPage(activePage+1,'monitor-site-next','下一页',activePage===lastPage)}</div>`:''}
        <select id="monitor-site-rows" aria-label="每页显示条数" onchange="monitorListSet({siteRows:this.value})">${[5,10,20].map(size=>`<option value="${size}" ${size===perPage?'selected':''}>${size} 条 / 页</option>`).join('')}</select>
      </div>
    </div>
  </section>`;
}

function tasksView(p){
  const byTask=p.view==='task',query=(p.q||'').trim().toLowerCase();
  const grouped=new Map();
  for(const task of orgTasks()){
    if(p.type&&!task.types.includes(p.type)||p.protocol&&task.protocol!==p.protocol||p.schedule&&taskSchedule(task)!==p.schedule)continue;
    const key=String(task.assetId);
    if(!grouped.has(key))grouped.set(key,[]);
    grouped.get(key).push(task);
  }
  const sites=orgAssets().filter(a=>{
    const key=String(a.id);
    return (!a.archived||p.assetId===key)&&(!p.assetId||p.assetId===key)&&
      (!(p.schedule||p.type||p.protocol)||grouped.has(key));
  });
  const summary=monitorWebsiteSummary(sites,orgRecords());
  const {stats,counts,riskSites}=summary;
  const riskCount=sites.reduce((total,site)=>total+(riskSites.get(String(site.id))||0),0);
  const riskSiteCount=sites.filter(site=>riskSites.has(String(site.id))).length;
  const onlineRate=sites.length?(100*counts.online/sites.length).toLocaleString('zh-CN',{maximumFractionDigits:1})+'%':'—';
  const cards=[
    ['','监测网站',sites.length,'globe','base',`覆盖 ${new Set(sites.map(site=>site.group||'默认分组')).size} 个业务分组`],
    ['online','在线网站',counts.online,'pulse','online',`在线率 ${onlineRate}`],
    ['offline','离线网站',counts.offline,'offline','offline',`${counts.unknown} 个网站未确认或未检测`],
    ['risk','待处理事件',riskCount,'risk','risk',`涉及 ${riskSiteCount} 个网站`]
  ];
  const filters=`<form id="filters" class="toolbar monitor-filters" onsubmit="event.preventDefault();filtersChanged()">
    <input type="hidden" name="view" value="task">
    <input type="search" name="q" aria-label="搜索网站或任务" placeholder="搜索网站、URL、组织或任务" value="${esc(p.q||'')}">
    <select name="health" aria-label="网站状态" onchange="filtersChanged()">${filterChoices({...WEBSITE_STATES,risk:'风险网站'},p.health,'全部网站状态')}</select>
    <select name="schedule" aria-label="调度状态" onchange="filtersChanged()">${filterChoices(TASK_SCHEDULES,p.schedule,'全部调度状态')}</select>
    ${['assetId','type','protocol','group'].filter(k=>p[k]).map(k=>`<input type="hidden" name="${k}" value="${esc(p[k])}">`).join('')}
    <button class="btn" type="submit">搜索</button>
    ${Object.keys(p).some(k=>k!=='view')?link('清除筛选',"route('tasks',{view:'task'})"):''}
  </form>`;
  const scopeLabel=[p.assetId&&asset(p.assetId)?.name,p.type,p.protocol,byTask&&p.schedule&&TASK_SCHEDULES[p.schedule]].filter(Boolean).join(' · ');
  const tasks=sites.filter(site=>{
    const id=String(site.id);
    return (!p.group||p.group===(site.group||'默认分组'))&&(!p.health||(p.health==='risk'?riskSites.has(id):websiteStatus(stats.latestHttp.get(id)).state===p.health));
  }).flatMap(site=>grouped.get(String(site.id))||[]).filter(task=>{
    const site=asset(task.assetId);
    return !query||[task.name,site?.name,site?.url,site?.org,site?.group].join(' ').toLowerCase().includes(query);
  });
  return `<div class="dashboard dash-polished monitor-task-console">
    <div class="dash-page-title"><div><h1>任务监测中心</h1><p>查看网站在线状态与每次监测结果</p></div><div class="overview-actions">
      <button type="button" class="btn" onclick="route('records')">${uiIcon('clock')}全部监测记录</button>
      ${btn('＋ 新建监测任务',`editTask(null,${JSON.stringify(p.assetId||'')})`,true)}
    </div></div>
    <section class="health-grid monitor-task-kpis" aria-label="监测状态">${cards.map(([key,label,value,icon,tone,hint])=>`<button type="button" class="health-card tone-${tone}" onclick="monitorListSet({view:'',health:'${key}'})"><span class="health-kicker"><span class="health-icon">${uiIcon(icon)}</span><span>${label}</span></span><strong>${value.toLocaleString()}</strong><span class="health-hint">${hint}</span>${['online','offline'].includes(key)?`<span class="monitor-kpi-meter" aria-hidden="true"><i style="width:${sites.length?100*value/sites.length:0}%"></i></span>`:''}</button>`).join('')}</section>
    ${quotaNotice()}
    <div class="monitor-task-switch">
      <div class="monitor-overview-tabs" role="group" aria-label="监测中心视图"><button type="button" id="monitor-view-site" aria-pressed="${!byTask}" onclick="monitorListSet({view:''})">按网站</button><button type="button" id="monitor-view-task" aria-pressed="${byTask}" onclick="monitorListSet({view:'task'})">按任务</button></div>
      ${scopeLabel?`<span class="monitor-task-scope">${esc(scopeLabel)} ${link('清除范围',`monitorListSet({assetId:'',type:'',protocol:'',schedule:''})`)}</span>`:''}
      ${byTask?'':`<select class="monitor-task-schedule" id="monitor-task-schedule" aria-label="调度状态" onchange="monitorListSet({schedule:this.value})">${filterChoices(TASK_SCHEDULES,p.schedule,'全部调度状态')}</select>`}
    </div>
    ${byTask?panel('',filters+`<p class="monitor-table-note">状态取最近一次入口 HTTP，次数按留存批次统计。周期任务需先手动运行一次。</p>`+pagination(tasks,rows=>taskTable(rows,stats),'个任务')):monitorWebsiteList(p,sites,summary,grouped)}
  </div>`;
}
function parametersView(){return heading('任务参数配置','白名单、排除范围、敏感词库与基线配置。')+panel('',table(['网站','任务参数','基线','操作'],orgAssets().filter(a=>!a.archived).map(a=>{let ts=orgTasks().filter(t=>t.assetId===a.id);return `<tr><td>${assetButton(a.id)}<small>${esc(a.url)}</small></td><td>${ts.length?ts.map(t=>link(t.name,`editTask('${t.id}','',true)`)+`<small>外链白名单 ${t.whiteDomains?.split('\n').filter(Boolean).length||0} 条 · 词库 ${t.wordlistIds?.length||0} 个</small>`).join(''):'未配置任务'}</td><td>${Object.entries(S.baselines).filter(([k,v])=>k===String(a.id)||ts.some(t=>(k==='task:'+t.id+':'+(t.node||'本机')+':'+(t.protocol||'IPv4')||(t.protocol!=='IPv6'&&k==='task:'+t.id+':'+(t.node||'本机'))))).map(([k,v])=>fmt(v.time)).join(' / ')||'未建立'}</td><td>${link('配置任务',`editTask(null,'${a.id}')`)} ${link('审核基线记录',`route('records',{assetId:'${a.id}'})`)}</td></tr>`})))+notice('URL 排除在采集时生效；全站按同源链接、深度、页数和预算执行。正文基线及 DNS 基线需要在真实监测记录中人工确认。')}
function recordTable(list){return table(['时间 / 网站','任务 / 类型','结果','说明','操作'],list.map(r=>`<tr><td>${fmt(r.time)}<small>${assetButton(r.assetId)}</small></td><td>${esc(S.tasks.find(t=>t.id===r.taskId)?.name||r.taskId)}<small>${esc(r.type)} · ${esc(r.node)} · ${esc(r.protocol)}</small></td><td>${badge(r.result)}</td><td style="max-width:320px;white-space:normal">${esc(r.summary)}</td><td>${link('证据',`recordDetail('${r.id}')`)} ${r.eventId?link('关联事件',`route('event',{id:'${r.eventId}'})`):''}</td></tr>`))}
function monitorRunDetails(run){
  const rows=[...run.records].sort((a,b)=>Number(isMonitorIssue(b))-Number(isMonitorIssue(a))).map(record=>`<tr><td>${esc(record.type)}</td><td>${badge(record.result)}</td><td class="monitor-check-summary">${esc(record.summary||'—')}</td><td>${link('证据',`recordDetail(${JSON.stringify(record.id)})`)} ${record.eventId?link('关联事件',`route('event',{id:${JSON.stringify(record.eventId)}})`):''}</td></tr>`);
  return table(['检测项','结果','说明','操作'],rows);
}

function monitorRunList(runs){
  if(!runs.length)return '<div class="empty">暂无符合条件的监测批次</div>';
  const scope=JSON.stringify([location.hash,selectedOrg,pageNum]);
  const previous=$('.monitor-run-list');
  const expanded=previous?.dataset.scope===scope?
    new Set([...previous.querySelectorAll('details[open]')].map(row=>row.dataset.runKey)):new Set();
  const taskNames=new Map(S.tasks.map(task=>[String(task.id),task.name]));
  return `<div class="monitor-run-list" data-scope="${esc(scope)}">
    <div class="monitor-run-header" aria-hidden="true"><span>执行时间</span><span>网站 / 任务</span><span>本次检测结果</span><span>检测项</span></div>
    ${runs.map(run=>{
      const first=run.records[0];
      const counts=new Map();
      for(const record of run.records){
        const result=record.result||'未知';
        counts.set(result,(counts.get(result)||0)+1);
      }
      const results=[...counts].sort(([a],[b])=>Number(a==='正常')-Number(b==='正常'));
      const siteName=asset(run.assetId)?.name||'未关联资产';
      const taskName=taskNames.get(run.taskId)||run.taskId||'未关联任务';
      return `<details class="monitor-run" data-run-key="${esc(run.key)}" ${expanded.has(run.key)?'open':''}>
        <summary class="monitor-run-summary">
          <span class="monitor-run-time"><span class="monitor-run-chevron" aria-hidden="true"></span><span><strong>${fmt(run.time)}</strong><small>${esc([first.protocol,first.node].filter(Boolean).join(' · '))}</small></span></span>
          <span class="monitor-run-site"><strong>${esc(siteName)}</strong><small>${esc(taskName)}</small></span>
          <span class="monitor-run-results">${results.map(([result,count])=>badge(`${result} ${count}`)).join('')}</span>
          <span class="monitor-run-count">${run.records.length} 项</span>
        </summary>
        <div class="monitor-run-details">${monitorRunDetails(run)}</div>
      </details>`;
    }).join('')}
  </div>`;
}

function isMonitorIssue(record){return ['异常','失败','采集失败','部分完成'].includes(record.result)}
const RECORD_WINDOWS={24:'最近 24 小时',168:'最近 7 天'};
function recordRunMatches(run,p,now=Date.now()){
  const hours=Object.hasOwn(RECORD_WINDOWS,p.hours)?Number(p.hours):0;
  return rangeFilter(run.records,p.start,p.end).some(record=>{
    const timestamp=Date.parse(record.time);
    return (!hours||(timestamp>=now-hours*3600000&&timestamp<=now))&&
      (!p.protocol||record.protocol===p.protocol)&&(!p.type||record.type===p.type)&&(!p.issue||isMonitorIssue(record));
  });
}
function recordDateChanged(input){input.form.elements.hours.value='';filtersChanged()}
function recordWindowChanged(input){if(input.value){input.form.elements.start.value='';input.form.elements.end.value=''}filtersChanged()}
function recordsView(p){
  const records=orgRecords().filter(record=>(!p.assetId||String(record.assetId)===p.assetId)&&(!p.taskId||String(record.taskId)===p.taskId)&&(!p.jobId||record.jobId===p.jobId));
  const now=Date.now(),runs=monitorRuns(records).filter(run=>recordRunMatches(run,p,now));
  const filterLabels={jobId:'清除作业筛选',taskId:'清除任务筛选',protocol:'清除 '+p.protocol+' 筛选'};
  const filterLinks=Object.keys(filterLabels).filter(key=>p[key]).map(key=>{
    const remaining={...p};
    delete remaining[key];
    return link(filterLabels[key],`route('records',${JSON.stringify(remaining)})`);
  }).join('');
  const filters=`<form id="filters" class="toolbar monitor-filters records-filters" onsubmit="event.preventDefault();filtersChanged()">
    <select name="assetId" aria-label="筛选网站" onchange="filtersChanged()"><option value="">全部网站</option>${orgAssets().map(a=>`<option value="${esc(a.id)}" ${String(a.id)===p.assetId?'selected':''}>${esc(a.name)}</option>`).join('')}</select>
    <select name="type" aria-label="筛选检测类型" onchange="filtersChanged()">${options(TYPES,p.type,'全部类型')}</select>
    <select name="hours" aria-label="快捷时间范围" onchange="recordWindowChanged(this)">${filterChoices(RECORD_WINDOWS,p.hours,'全部时间')}</select>
    <div class="record-dates"><label>起始 <input aria-label="开始日期" type="date" name="start" value="${esc(p.start||'')}" onchange="recordDateChanged(this)"></label><label>结束 <input aria-label="结束日期" type="date" name="end" value="${esc(p.end||'')}" onchange="recordDateChanged(this)"></label></div>
    <label class="record-issue"><input type="checkbox" name="issue" value="1" ${p.issue?'checked':''} onchange="filtersChanged()"> 仅看异常</label>
    ${['protocol','jobId','taskId'].filter(key=>p[key]).map(key=>`<input type="hidden" name="${key}" value="${esc(p[key])}">`).join('')}
    ${Object.keys(p).length?link('清除筛选',"route('records')"):''}
  </form>`;
  const notes=[];
  if(p.type||p.protocol||p.issue)notes.push('展开可查看批次的全部检测项');
  if(p.issue)notes.push('异常筛选包含检测异常、采集失败及部分完成');
  const filtersNote=filterLinks||notes.length?`<div class="monitor-table-note filter-summary">${filterLinks}${notes.length?`<span>${notes.join(' · ')}</span>`:''}</div>`:'';
  const results=p.start&&p.end&&p.start>p.end?notice('结束日期不能早于开始日期。','warn'):pagination(runs,monitorRunList,'批');
  return heading('监测记录','按执行批次查看，展开可查看本次明细和证据。',btn('刷新结果','refresh()'))+
    panel('',filters+filtersNote+results);
}
function eventsView(p){let q=(p.q||'').toLowerCase(),list=currentEvents().filter(e=>[e.id,e.type,e.name,e.desc].join(' ').toLowerCase().includes(q));let grouped=p.view==='group';return heading('网站事件','支持聚合视图、人工研判、批量处置及证据追溯。',btn('批量导入','importEvents()')+btn('手工录入','manualEvent()')+btn('导出事件',"exportData('events')"))+panel('',`<div class="toolbar">${btn('批量研判与处理','batchEvents()')}</div><form id="filters" class="toolbar" onsubmit="event.preventDefault();filtersChanged()"><input type="search" name="q" value="${esc(p.q||'')}" placeholder="搜索编号、网站、描述" oninput="searchChanged()"><select name="assetId" onchange="filtersChanged()"><option value="">全部网站</option>${orgAssets().map(a=>`<option value="${a.id}" ${String(a.id)===p.assetId?'selected':''}>${esc(a.name)}</option>`).join('')}</select><select name="type" onchange="filtersChanged()">${options(TYPES,p.type,'全部类型')}</select><select name="status" onchange="filtersChanged()">${options(['未完成','待研判','待处理','处理中','已处理','误报','已恢复'],p.status,'全部状态')}</select><select name="judgment" onchange="filtersChanged()">${options(['未研判','已研判','有效','无效'],p.judgment,'全部研判')}</select><select name="source" onchange="filtersChanged()">${options(['本机检测','手工录入','演示'],p.source,'全部来源')}</select><input aria-label="开始日期" type="date" name="start" value="${esc(p.start||'')}" onchange="filtersChanged()"><input aria-label="结束日期" type="date" name="end" value="${esc(p.end||'')}" onchange="filtersChanged()"><select name="view" onchange="filtersChanged()"><option value="">事件列表</option><option value="group" ${grouped?'selected':''}>按网站聚合</option></select></form>`+(grouped?table(['网站','事件总数','待研判','未完成','操作'],orgAssets().map(a=>{let es=list.filter(e=>e.assetId===a.id);return es.length?`<tr><td>${assetButton(a.id)}</td><td>${es.length}</td><td>${es.filter(e=>e.judgment==='未研判').length}</td><td>${es.filter(e=>!['已处理','已恢复','误报'].includes(e.status)).length}</td><td>${link('展开事件',`route('events',{assetId:'${a.id}'})`)}</td></tr>`:''}).filter(Boolean)):pagination(list,eventTable))) }
function eventView(p){let e=orgEvents().find(e=>e.id===p.id);if(!e)return notice('事件不存在');let a=asset(e.assetId),records=orgRecords().filter(r=>r.eventId===e.id||(e.recordIds||[]).includes(r.id)),done=['已处理','已恢复','误报'].includes(e.status);return heading(e.type+'事件',e.id+' · '+(a?.name||e.name),btn('返回事件',"route('events')")+btn('研判与处理',`processEvent('${e.id}')`,true))+`<div class="steps">${[['发现',true],['研判',e.judgment!=='未研判'],['处理',e.status==='处理中'||done],['结束',done]].map(([t,d])=>`<div class="step ${d?'done':''}">${t}</div>`).join('')}</div>`+(e.source!=='本机检测'?notice('来源：'+e.source+'。此事件不是本机探测引擎采集的风险结论。','warn'):'')+panel('事件概况',`<div class="detailgrid">${kv('关联网站',assetButton(e.assetId))}${kv('风险等级',badge(e.level))}${kv('处理状态',badge(e.status))}${kv('研判结果',badge(e.judgment))}${kv('首次发现',fmt(e.createdAt))}${kv('最近发生',fmt(e.lastSeen))}${kv('恢复时间',fmt(e.recoveredAt))}${kv('聚合次数',String(e.count||1))}${kv('关联任务',e.taskId?link(orgTasks().find(t=>t.id===e.taskId)?.name||e.taskId,`route('tasks',{assetId:'${e.assetId}'})`):'—')}</div><h3>风险描述</h3><p>${esc(e.desc)}</p>`)+`<div class="grid">${panel('关联监测证据',recordTable(records),link('查看网站监测历史 →',`route('records',{assetId:'${e.assetId}'})`))}${panel('处理时间线',`<div class="timeline"><article><b>发现事件</b><small>${fmt(e.createdAt)} · ${esc(e.source)}</small></article>${(e.history||[]).map(h=>`<article><b>${esc(h.status)}</b><small>${fmt(h.time)}</small>${esc(h.note)}</article>`).join('')}</div>`)}</div>`+panel('后续操作',`<div class="toolbar">${btn('生成关联网站报告',`editReport(null,'${e.assetId}')`)}${btn('预览通知',`previewNotice('${e.id}')`)}${btn('查看通知记录',`route('inbox',{eventId:'${e.id}'})`)}</div>`)}
function analysisView(p){let es=rangeFilter(orgEvents(),p.start,p.end);return heading('资产分析','网站 × 事件类型风险矩阵，点击数量进入对应事件列表。',btn('导出分析',"exportData('analysis')"))+panel('',`<form id="filters" class="toolbar" onsubmit="event.preventDefault();filtersChanged()"><input aria-label="开始日期" type="date" name="start" value="${esc(p.start||'')}" onchange="filtersChanged()"><input aria-label="结束日期" type="date" name="end" value="${esc(p.end||'')}" onchange="filtersChanged()"></form>`+table(['网站','事件总数',...TYPES],orgAssets().filter(a=>!a.archived).map(a=>{let list=es.filter(e=>e.assetId===a.id);return `<tr><td>${assetButton(a.id)}</td><td>${link(String(list.length),`route('events',{assetId:'${a.id}',start:'${p.start||''}',end:'${p.end||''}'})`)}</td>${TYPES.map(t=>`<td>${link(String(list.filter(e=>e.type===t).length),`route('events',{assetId:'${a.id}',type:'${t}',start:'${p.start||''}',end:'${p.end||''}'})`)}</td>`).join('')}</tr>`})))}
function rulesView(){return heading('事件研判规则','按任务引用规则；连续失败阈值在任务中配置。',btn('新增规则','editRule()',true))+panel('',table(['规则名称','类型 / 级别','研判方式','引用任务','状态','操作'],S.rules.map(r=>`<tr><td>${esc(r.name)}</td><td>${r.types.map(esc).join(' / ')}<small>${badge(r.level)}</small></td><td>${r.autoValid?'达到阈值自动标为有效':'人工研判'}</td><td>${link(orgTasks().filter(t=>t.ruleId===r.id).length+' 个任务',`relatedTasks('ruleId','${r.id}')`)}</td><td>${badge(r.enabled?'启用':'停用')}</td><td>${link('编辑',`editRule('${r.id}')`)} ${link('复制',`cloneEntity('rules','${r.id}')`)}</td></tr>`)))}
// One workspace for library selection, category browsing and word management.
const wordRowsCache=new WeakMap();
let wordSearchFocus=null;
function wordBundle(w){return w.bundleId||(w.id.startsWith('builtin-fwwdn-')?'basic':'custom')}
function wordOriginKeys(w,index){if(!w.isTemplate)return ['custom'];if(w.sourceMasks)return (w.sourceKeys||[]).filter((key,i)=>w.sourceMasks[index]&(1<<i));return w.source?.name?.startsWith('fwwdn')?['fwwdn']:['konsheng']}
const normalizeWordQuery=value=>value.normalize('NFKC').trim().toLowerCase();
function wordLibraryRows(w){
  const cached=wordRowsCache.get(w);
  if(cached?.words===w.words)return cached.rows;
  const rows=w.words.map((word,index)=>({word,index,normalized:normalizeWordQuery(word),library:w,origins:wordOriginKeys(w,index)}));
  wordRowsCache.set(w,{words:w.words,rows});
  return rows;
}
function wordsModel(p={}){
  const requested=getById('wordlists',p.id),custom=Boolean(p.tab==='custom'||(requested&&!requested.isTemplate));
  const expanded=S.wordlists.some(w=>wordBundle(w)==='expanded');
  const bundle=custom?'custom':(requested?wordBundle(requested):(p.bundle==='basic'?'basic':expanded?'expanded':'basic'));
  const libraries=S.wordlists.filter(w=>custom?!w.isTemplate:w.isTemplate&&wordBundle(w)===bundle);
  const selected=libraries.find(w=>w.id===p.id);
  const query=normalizeWordQuery(p.q||''),global=Boolean(query&&p.scope!=='current');
  const scoped=global?S.wordlists:selected?[selected]:libraries;
  const partial=[],exact=[];
  for(const library of scoped){
    const disabled=new Set(library.disabledWords||[]);
    for(const row of wordLibraryRows(library)){
      if(query&&!row.normalized.includes(query)||p.source&&!row.origins.includes(p.source))continue;
      const stopped=disabled.has(row.word);
      if(p.status==='disabled'&&!stopped||p.status==='enabled'&&stopped)continue;
      (query&&row.normalized===query?exact:partial).push({...row,disabled:stopped});
    }
  }
  const rows=exact.concat(partial);
  const per=[10,20,50,100].includes(Number(p.per))?Number(p.per):10,totalPages=Math.max(1,Math.ceil(rows.length/per));
  const page=Math.max(1,Math.min(totalPages,Math.floor(Number(p.page)||1)));
  return {custom,bundle,libraries,selected,scoped,rows,global,per,page,totalPages,total:libraries.reduce((n,w)=>n+w.words.length,0)};
}
function wordsSet(changes){
  clearTimeout(searchTimer);
  const params={...routeInfo.params,...changes};
  for(const key of Object.keys(params))if(params[key]==null||params[key]==='')delete params[key];
  route('words',params);
}
let wordSearchComposing=false;
function wordSearchStart(){wordSearchComposing=true;clearTimeout(searchTimer)}
function wordSearchEnd(input){wordSearchComposing=false;wordSearchChanged(input)}
function submitWordSearch(input){
  if(!input?.isConnected||routeInfo.page!=='words'||wordSearchComposing)return;
  const value=input.value;
  if(value===(routeInfo.params.q||''))return;
  wordSearchFocus={pos:input.selectionStart};
  const clearSource=routeInfo.params.scope==='current'?{}:{source:null};
  wordsSet({q:value,...clearSource,page:1});
}
function wordSearchChanged(input,event){
  clearTimeout(searchTimer);
  if(wordSearchComposing||event?.isComposing)return;
  searchTimer=setTimeout(()=>submitWordSearch(input),250);
}
function restoreWordSearch(){
  const focus=wordSearchFocus;
  wordSearchFocus=null;
  if(!focus||routeInfo.page!=='words')return;
  const input=$('#wordSearch');
  if(input){input.focus();input.setSelectionRange(focus.pos,focus.pos)}
}
function wordPageButton(label,page,m){return `<button class="word-page-btn ${m.page===page?'current':''}" ${m.page===page?'aria-current="page"':''} onclick="wordsSet({page:${page}})">${esc(label)}</button>`}
function wordsView(p={}){
 const m=wordsModel(p),canEdit=w=>currentUser?.role==='admin'&&(!w.isTemplate||S.wordTemplateEditing),editable=m.scoped.some(canEdit),title=m.custom?'自定义词库':m.bundle==='expanded'?'增强通用词库':'基础分类词库';
 const name=m.global?'全部词库的搜索结果':m.selected?.category||'全部分类';
 const categoryScope=p.q?'current':p.scope||null;
 let pages=[1,m.page-1,m.page,m.page+1,m.totalPages].filter((n,i,a)=>n>=1&&n<=m.totalPages&&a.indexOf(n)===i).sort((a,b)=>a-b);
 const pager=pages.map((n,i)=>(i&&n-pages[i-1]>1?'<span class="word-page-gap">…</span>':'')+wordPageButton(n,n,m)).join('');
 const tab=(custom)=>`route('words',${JSON.stringify(custom?{tab:'custom'}:{})})`;
 const sideButton=(label,count,selected,fn)=>`<button class="word-category ${selected?'selected':''}" ${selected?'aria-current="true"':''} onclick="${esc(fn)}"><span>${esc(label)}</span><span class="word-category-count">${count.toLocaleString()}</span></button>`;
 const sourceName={fwwdn:'fwwdn',konsheng:'konsheng',custom:'自定义'};
 const visible=m.rows.slice((m.page-1)*m.per,m.page*m.per);
 return `<div class="word-workspace">
  <div class="word-page-heading"><div><h1>敏感词管理</h1><p>分类查词、维护词库，与网站监测任务关联。</p></div>${btn('新建词库','editWords()',true)}</div>
  <div class="word-tabs" role="tablist" aria-label="词库类型"><button role="tab" aria-selected="${!m.custom}" class="${!m.custom?'active':''}" onclick="${esc(tab(false))}">预置词库</button><button role="tab" aria-selected="${m.custom}" class="${m.custom?'active':''}" onclick="${esc(tab(true))}">自定义词库<span>${S.wordlists.filter(w=>!w.isTemplate).length}</span></button></div>
  <section class="word-library-header"><div class="word-library-heading">${!m.custom?`<label class="word-bundle-label"><span>当前词库</span><select aria-label="选择预置词库" onchange="wordsSet({bundle:this.value,id:null,q:null,source:null,page:1})"><option value="expanded" ${m.bundle==='expanded'?'selected':''}>增强通用词库</option><option value="basic" ${m.bundle==='basic'?'selected':''}>基础分类词库 · fwwdn</option></select></label>`:`<h2>自定义词库</h2>`}<span class="word-readonly">${m.custom?'可编辑':S.wordTemplateEditing?'预置 · 可编辑':'预置 · 只读'}</span></div><div class="word-library-stats"><b>${m.total.toLocaleString()}</b><span>词条</span><i></i><b>${m.libraries.length}</b><span>${m.custom?'个词库':'个分类'}</span></div><div class="word-header-tools">${!m.custom&&currentUser?.role==='admin'?btn(S.wordTemplateEditing?'关闭预置词库编辑':'开启预置词库编辑','configureWordEditing()'):''}${m.custom&&m.selected?link('编辑词库',`editWords('${m.selected.id}')`):link('来源与许可','showWordSources()')}${link('导出词库','exportWordSelection()')}</div></section>
  <section class="word-browser"><aside class="word-sidebar"><div class="word-sidebar-title">${m.custom?'我的词库':'敏感词分类'}</div>${sideButton(m.custom?'全部自定义词库':'全部分类',m.total,!m.selected,`wordsSet(${JSON.stringify({id:null,source:null,scope:categoryScope,page:1})})`)}${m.libraries.map(w=>sideButton(m.custom?w.name:w.category,w.words.length,m.selected?.id===w.id,`wordsSet(${JSON.stringify({id:w.id,source:null,scope:categoryScope,page:1})})`)).join('')}${!m.libraries.length?'<p class="word-side-empty">暂无自定义词库</p>':''}<div class="word-sidebar-foot">${m.custom?'可从预置分类复制词条，按业务维护。':'保留上游分类；未细分词条归入综合补充。'}</div></aside>
   <div class="word-content"><div class="word-content-heading"><div><h2>${esc(m.global?name:m.custom?(m.selected?.name||'词条列表'):name)}</h2><span>${m.rows.length.toLocaleString()} 个词条${p.q?' · 搜索结果':''}</span></div><div>${btn('关联任务','showWordTasks()')}${!m.custom?btn('复制为自定义','copyWordSelection()'):m.selected?btn('编辑词库',`editWords('${m.selected.id}')`):''}</div></div>
    <div class="word-toolbar"><div class="word-search"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" stroke="currentColor" stroke-width="1.7"/><path d="m15.5 15.5 5 5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg><input id="wordSearch" type="search" aria-label="查询词条" value="${esc(p.q||'')}" placeholder="输入词语，精确命中优先" onkeydown="if(event.key==='Enter'&&!event.isComposing){event.preventDefault();submitWordSearch(this)}" oncompositionstart="wordSearchStart()" oncompositionend="wordSearchEnd(this)" oninput="wordSearchChanged(this,event)"></div><select aria-label="查询范围" onchange="wordsSet({scope:this.value,source:null,page:1})">${filterChoices({current:'当前词库或分类'},p.scope,'有关键词时查全部词库')}</select><select aria-label="词条状态" onchange="wordsSet({status:this.value,page:1})">${filterChoices({enabled:'仅启用',disabled:'仅停用'},p.status,'全部词条状态')}</select>${(!m.custom||m.global)?`<select class="word-source-select" aria-label="筛选词条来源" onchange="wordsSet({source:this.value,page:1})"><option value="">全部来源</option><option value="fwwdn" ${p.source==='fwwdn'?'selected':''}>fwwdn</option><option value="konsheng" ${p.source==='konsheng'?'selected':''}>konsheng</option></select>`:''}${p.q||p.source||p.status?link('重置筛选',"wordsSet({q:null,source:null,status:null,scope:null,page:1})"):''}</div>
    <div class="word-table-wrap"><table class="word-table"><thead><tr><th class="word-index-col">序号</th><th>敏感词</th><th>词库 / 分类</th><th>来源</th><th>更新时间</th><th>状态</th>${editable?'<th>操作</th>':''}</tr></thead><tbody>${visible.map((r,i)=>`<tr><td class="word-index">${(m.page-1)*m.per+i+1}</td><td class="word-value">${esc(r.word)}</td><td><span class="word-kind">${esc(r.library.name)}</span><small>${esc(r.library.category||'—')}</small></td><td><div class="word-source-tags">${r.origins.map(key=>`<span>${sourceName[key]||esc(key)}</span>`).join('')}</div></td><td class="word-updated">${esc((r.library.updatedAt||'').slice(0,10)||'—')}</td><td>${badge(r.disabled?'已停用':'启用')}</td>${editable?`<td>${canEdit(r.library)?link('编辑',`editWordEntry(${JSON.stringify(r.library.id)},${r.index})`)+' '+link(r.disabled?'恢复':'停用',`toggleWordEntry(${JSON.stringify(r.library.id)},${r.index})`):'—'}</td>`:''}</tr>`).join('')}</tbody></table>${!visible.length?`<div class="word-empty"><span>⌕</span><h3>${m.libraries.length?'没有匹配的词条':'尚未创建自定义词库'}</h3><p>${m.libraries.length?'试试其他关键词，或重置当前筛选。':'从预置词库复制，或新建你自己的分类词库。'}</p>${m.libraries.length?btn('重置筛选',"wordsSet({q:null,source:null,status:null,scope:null,page:1})"):btn('新建词库','editWords()',true)}</div>`:''}</div>
    <div class="word-pagination"><span>共 <b>${m.rows.length.toLocaleString()}</b> 条</span><div><label class="word-page-size"><select aria-label="每页词条数" onchange="wordsSet({per:Number(this.value),page:1})">${[10,20,50,100].map(n=>`<option value="${n}" ${n===m.per?'selected':''}>${n} 条 / 页</option>`).join('')}</select></label><button class="word-page-btn" aria-label="上一页" ${m.page<=1?'disabled':''} onclick="wordsSet({page:${m.page-1}})">‹</button>${pager}<button class="word-page-btn" aria-label="下一页" ${m.page>=m.totalPages?'disabled':''} onclick="wordsSet({page:${m.page+1}})">›</button><form onsubmit="event.preventDefault();wordsSet({page:Number(this.elements.page.value)})"><label>跳至<input name="page" type="number" aria-label="跳转页码" min="1" max="${m.totalPages}" value="${m.page}">页</label><button type="submit" class="word-jump">跳转</button></form></div></div>
   </div></section><p class="word-footnote">词条命中仅作为内容监测候选，需结合上下文研判。管理员开启预置词库编辑后可修改或停用误报词条；停用仅影响后续检测，不修改历史证据。</p></div>`;
}
function wordLibraryView(p){return wordsView(p)}
function exportWordLibrary(key){const w=getById('wordlists',key);if(w)downloadJSON(w.name+'.json',w)}
function exportWordSelection(){const m=wordsModel(routeInfo.params);downloadJSON((m.selected?.name||'增强通用词库')+'.json',{name:!m.global&&m.selected?m.selected.name:'词库筛选结果',exportedAt:new Date().toISOString(),libraries:m.scoped.map(w=>({id:w.id,category:w.category,sources:w.sources||[w.source]})),words:m.rows.map(r=>({word:r.word,libraryId:r.library.id,category:r.library.category,origins:r.origins,disabled:r.disabled}))})}
function copyWordSelection(){const m=wordsModel(routeInfo.params);const words=[...new Set(m.rows.filter(r=>!r.disabled).map(r=>r.word))];if(!words.length){toast('当前没有可复制的启用词条');return}openModal('复制为自定义词库',field('name','词库名称',m.selected?m.selected.category+'词库（自定义）':'通用词库（自定义）','text','required maxlength="100"')+field('category','分类',m.selected?.category||'综合','text','required')+notice(`将复制当前筛选结果中的 ${words.length.toLocaleString()} 个启用词条。`)+formActions('创建副本'),async f=>{const w={id:id('WORD'),name:f.get('name').trim(),category:f.get('category').trim(),words,isTemplate:false,parentTemplateIds:m.scoped.map(w=>w.id),updatedAt:new Date().toISOString(),copiedFrom:m.scoped.map(w=>({id:w.id,name:w.name,sources:w.sources||[w.source]}))};if(!w.name||!w.category)throw Error('名称和分类不能为空');await saveEditor('复制词库：'+w.name,()=>S.wordlists.push(w));route('words',{tab:'custom',id:w.id})})}
function editWordEntry(key,index){const w=getById('wordlists',key);if(!w||currentUser?.role!=='admin'||(w.isTemplate&&!S.wordTemplateEditing))return;openModal('编辑敏感词',field('word','敏感词',w.words[index],'text','required maxlength="500"')+formActions(),async f=>{const word=f.get('word').trim();if(!word)throw Error('词条不能为空');if(w.words.some((v,i)=>v===word&&i!==index))throw Error('词条已存在');await saveEditor('编辑词条：'+w.words[index],()=>{const prior=w.words[index];w.disabledWords=(w.disabledWords||[]).map(v=>v===prior?word:v);w.words=w.words.map((v,i)=>i===index?word:v);w.updatedAt=new Date().toISOString()})})}
function showWordTasks(){const m=wordsModel(routeInfo.params),ids=new Set(m.scoped.map(w=>w.id)),tasks=orgTasks().filter(t=>t.wordlistIds.some(id=>ids.has(id)));openModal('关联监测任务',notice('下列任务已引用当前分类。新建或配置任务时，可在敏感词库中勾选需要的分类。')+taskTable(tasks)+`<div class="actions">${btn('关闭','closeModal()')}${btn('新建任务','closeModal();editTask()',true)}</div>`)}
function showWordSources(){const m=wordsModel(routeInfo.params),sources=new Map();m.libraries.forEach(w=>(w.sources||[w.source]).filter(Boolean).forEach(s=>sources.set(s.name,s)));const known={'fwwdn/sensitive-stop-words':'https://github.com/fwwdn/sensitive-stop-words','konsheng/Sensitive-lexicon':'https://github.com/konsheng/Sensitive-lexicon'};openModal('词库来源与许可',table(['开源项目','许可','固定版本'],Array.from(sources.values()).map(s=>`<tr><td>${known[s.name]?`<a class="link" href="${known[s.name]}" target="_blank" rel="noopener">${esc(s.name)}</a>`:esc(s.name)}</td><td>${esc(s.license)}</td><td>${esc((s.revision||'').slice(0,12))}</td></tr>`))+notice('增强词库跨分类去重；优先沿用明确分类，其余归入综合补充。不导入停止词、域名黑名单、普通输入法词汇和当前引擎不支持的加号组合规则。完整许可与原始文件保存在本机安装目录。')+`<div class="actions">${btn('关闭','closeModal()')}</div>`)}

const NOTIFICATION_CHANNELS = {
  '站内': {icon:'bell', description:'在观域内查看网站告警和恢复通知。', tone:'jade'},
  '邮件': {icon:'mail', description:'通过 SMTP 向联系人组发送邮件。', tone:'blue'},
  '飞书': {icon:'plane', description:'通过飞书自定义机器人向群聊发送消息。', tone:'violet'},
  '企业微信': {icon:'chat', description:'通过企业微信群机器人向群聊发送消息。', tone:'jade'},
  '短信': {icon:'phone', description:'通过自有短信网关向联系人组发送短信。', tone:'amber'},
};
const channelName = name => ['微信','微信公众号'].includes(name) ? '企业微信' : name;
function policyChannels(policy) {
  return [...new Set((policy.channels || [policy.channel || '站内']).map(channelName))];
}
function channelStatus(name) {
  if(name === '站内') return '可用';
  const config = INTEGRATIONS.channels?.[name];
  if(!config?.configured) return '未配置';
  return config.enabled ? '已启用' : '已停用';
}
function notificationChannelsView() {
  if(currentUser?.role !== 'admin') return heading('通知渠道','渠道配置由管理员维护。') + notice('当前账号可在消息记录中查看有权访问的网站通知。');
  const cards = Object.entries(NOTIFICATION_CHANNELS).map(([name,meta]) => {
    const status = channelStatus(name);
    const action = name === '站内' ? btn('查看消息', `route('inbox',{channel:'站内'})`) :
      btn(status === '未配置' ? '配置' : '编辑配置', `editNotificationChannel('${name}')`,status === '未配置') +
      (status === '已启用' ? btn('测试发送', `testNotificationChannel('${name}')`) : '');
    return `<article class="notify-channel-card"><div class="notify-card-top"><span class="notify-icon ${meta.tone}">${uiIcon(meta.icon)}</span>${badge(status)}</div><div><h3>${name}</h3><p>${meta.description}</p></div><div class="notify-card-actions">${action}</div></article>`;
  });
  return heading('通知渠道','配置发送服务。测试通过后，在通知策略中选择渠道并关联网站。',btn('查看通知策略',"route('policies')",true)) + `<div class="notify-channel-grid">${cards.join('')}</div>`;
}
function policiesView(params) {
  const admin = currentUser?.role === 'admin';
  const actions = admin ? btn('配置通知渠道',"route('notificationChannels')") + btn('新增策略','editPolicy()',true) : '';
  const rows = S.notifyPolicies.filter(policy => !params.id || policy.id === params.id).map(policy => {
    const key = JSON.stringify(String(policy.id));
    const channels = policyChannels(policy).map(name => `<span class="notify-pill">${esc(name)}${admin && !['可用','已启用'].includes(channelStatus(name)) ? ` <small>${channelStatus(name)}</small>` : ''}</span>`).join(' ');
    const group = S.contacts.find(contact => contact.id === policy.contactId);
    const sites = orgAssets().filter(asset => asset.policyId === policy.id).length;
    return `<tr><td><strong>${esc(policy.name)}</strong><small>${policy.recovery?'通知异常及恢复':'仅通知异常'}</small></td><td>${policy.levels.map(esc).join(' / ')}<small>${policy.types.map(esc).join(' / ')} · ${policy.startHour}:00–${policy.endHour}:00${policy.judgedOnly?' · 仅有效研判':''}</small></td><td>${channels}${group?`<small>${esc(group.name)}</small>`:''}</td><td>${link(sites+' 个网站',`bindPolicy(null,${key})`)}</td><td>${badge(policy.enabled?'启用':'停用')}</td><td>${link('编辑',`editPolicy(${key})`)} ${link('关联网站',`bindPolicy(null,${key})`)} ${link('消息记录',`route('inbox',{policyId:${key}})`)}</td></tr>`;
  });
  return heading('消息通知策略','设置哪些事件需要通知、通过哪些渠道发送，以及应用到哪些网站。',actions) +
    panel('',table(['策略名称','触发条件','渠道 / 接收组','关联网站','状态','操作'], rows, admin?'暂无通知策略，请新增策略并关联网站。':'通知策略由管理员维护。'));
}
function templatesView(){return heading('消息通知模板','支持变量替换与预览，区分事件和恢复通知。',btn('新增模板','editTemplate()',true))+panel('',table(['模板名称','渠道','内容预览','被引用策略','操作'],S.templates.map(t=>`<tr><td>${esc(t.name)}</td><td>${esc(channelName(t.channel))}</td><td style="max-width:400px;white-space:normal">${esc(t.body.slice(0,160))}</td><td>${S.notifyPolicies.filter(p=>p.templateId===t.id).length}</td><td>${link('编辑',`editTemplate('${t.id}')`)} ${link('复制',`cloneEntity('templates','${t.id}')`)}</td></tr>`)))}
function contactsView(){return heading('联系人组','将通知策略绑定到责任团队，邮件和短信使用对应邮箱及电话。',btn('新增成员组','editContact()',true))+panel('',table(['成员组','联系人','联系方式','引用策略','操作'],S.contacts.map(c=>`<tr><td>${esc(c.name)}</td><td>${esc(c.person)}</td><td>${esc(c.email||'—')}<small>${esc(c.phone||'—')}</small></td><td>${S.notifyPolicies.filter(p=>p.contactId===c.id).length}</td><td>${link('编辑',`editContact('${c.id}')`)}</td></tr>`)))}
function reportsView(){return heading('临时报告管理','按天、按周、按月或自定义日期生成图文报告，统计数据保存为不可变快照。',btn('新建报告','editReport()',true))+panel('',reportTable(orgReports()))+notice('报告采用观域封面、目录、安全综述、分项监测统计与附录版式，支持 Word / PDF / HTML；三种详略模板，默认仅统计真实检测事件。正常率为完整 HTTP 检测样本占比，不是 SLA。')}
function reportTable(list){return table(['报告名称','范围 / 条件','生成时间','状态','操作'],list.map(r=>`<tr><td>${esc(r.name)} ${r.demo?badge('含演示数据'):''} ${r.snapshot.dailyStats===undefined?badge('旧版快照，建议重新生成'):''}</td><td>${r.snapshot.assets.length} 个网站 / ${r.snapshot.events.length} 个事件<small>${r.config.start||'不限'} — ${r.config.end||'不限'}</small></td><td>${fmt(r.createdAt)}</td><td>${badge(r.status)}</td><td>${r.snapshot.dailyStats===undefined&&currentUser?.role!=='viewer'?link('按原条件重新生成',`regenerateReport('${r.id}')`)+' · ':''}<a class="link" target="_blank" rel="noopener" href="/api/report/${r.id}">打开 / 打印</a> ${['pdf','docx','csv','json','html'].map(f=>link(f.toUpperCase(),`downloadReport('${r.id}','${f}')`)).join(' · ')}</td></tr>`))}
function plansView(){return heading('周期报告管理','本地服务运行期间调度；关闭服务期间不会生成报告。',btn('新建周期任务','editPlan()',true))+panel('',table(['任务名称','周期','范围','下次执行','状态','操作'],S.reportPlans.filter(p=>!selectedOrg||p.org===selectedOrg).map(p=>`<tr><td>${esc(p.name)}</td><td>${{daily:'日报',weekly:'周报',monthly:'月报'}[p.period]}</td><td>${p.assetIds.length?p.assetIds.length+' 个网站':'全部网站'}</td><td>${fmt(p.nextRun*1000)}<small>${p.lastRun?'上次 '+fmt(p.lastRun):'尚未执行'}</small></td><td>${badge(p.enabled?'启用':'停用')}</td><td>${link('编辑',`editPlan('${p.id}')`)} ${link(p.enabled?'停用':'启用',`togglePlan('${p.id}')`)} ${link('立即生成',`runPlan('${p.id}')`)}</td></tr>`)))}
function downloadsView(){return heading('报告下载中心','所有临时与周期报告共享同一份结果快照。')+panel('',reportTable(orgReports()))}
function exportsView(){return heading('导出历史记录','记录资产、事件、分析及报告文件的导出动作。')+panel('',table(['文件名称','类型','条数','时间'],S.exports.map(e=>`<tr><td>${esc(e.name)}</td><td>${esc(e.type)}</td><td>${e.count}</td><td>${fmt(e.time)}</td></tr>`)))}
const accountRoleLabels={admin:'管理员',operator:'操作员',viewer:'只读用户'};
function quotasView(){
 const admin=currentUser?.role==='admin';
 return heading('网站授权与配额',admin?'为账号分配网站，设置可管理的网站数量上限。':'查看当前账号获授权的网站、配额上限和剩余名额。',btn('刷新','loadWebsiteAccessView()'))
  +'<div id="website-access-content" aria-live="polite">'+panel('', '<div class="empty">正在加载网站授权…</div>')+'</div>';
}
async function loadWebsiteAccessView(){
 const container=$('#website-access-content');
 if(!container)return;
 try{
  const {accounts,sites}=await api('/api/website-access');
  if(!container.isConnected)return;
  if(currentUser.role==='admin'){
   container.innerHTML=panel('账号授权',table(['账号','角色','已授权网站','上限','剩余名额','操作'],accounts.map(account=>{
    const admin=account.role==='admin';
    const legacy=account.inheritsOrganizations?'<small>沿用机构授权</small>':'';
    const edit=admin?'全部网站':link('分配网站',`editWebsiteAccess(${JSON.stringify(account.id)})`);
    return `<tr><td><strong>${esc(account.name)}</strong> ${account.enabled?'':badge('停用')}${legacy}</td><td>${esc(accountRoleLabels[account.role])}</td><td>${account.used}</td><td>${account.limit??'不限'}</td><td>${account.remaining??'不限'}</td><td>${edit}</td></tr>`;
   })))+notice('同一个网站在同一个账号下占 1 个名额。已归档网站保留原授权及名额，收回授权后释放名额。');
  }else{
   const account=accounts[0];
   const metrics=[['已授权网站',account.used],['上限',account.limit??'不限'],['剩余名额',account.remaining??'不限']];
   container.innerHTML=`<div class="website-access-metrics">${metrics.map(([label,value])=>`<section class="panel"><span>${label}</span><strong>${value}</strong></section>`).join('')}</div>`
    +panel('已授权网站',table(['网站','所属机构','资产状态'],sites.map(site=>`<tr><td>${link(site.name,`viewAssignedWebsite(${JSON.stringify(site.id)})`)}<small class="website-access-url">${esc(site.url)}</small></td><td>${esc(site.org)}</td><td>${badge(site.archived?'已归档':'在用')}</td></tr>`),'请联系管理员分配网站。'));
  }
 }catch(error){if(container.isConnected)container.innerHTML=notice(error.message,'warn');}
}
function viewAssignedWebsite(siteId){
 const site=S?.assets.find(item=>String(item.id)===siteId);
 if(!site){toast('请刷新网站列表');return;}
 if(selectedOrg&&selectedOrg!==site.org)chooseOrg(site.org);
 route('asset',{id:siteId});
}
async function editWebsiteAccess(accountId){
 if(currentUser?.role!=='admin')return;
 try{
  const {accounts,sites}=await api('/api/website-access');
  const account=accounts.find(item=>item.id===accountId&&item.role!=='admin');
  if(!account)throw Error('找不到可分配的账号');
  const assigned=new Set(account.assetIds);
  const organizations=[...new Set(sites.map(site=>site.org))].sort((a,b)=>a.localeCompare(b,'zh-CN'));
  const sortedSites=[...sites].sort((a,b)=>a.name.localeCompare(b.name,'zh-CN'));
  const siteRows=sortedSites.map(site=>`<label class="website-grant-row" data-search="${esc([site.name,site.url].join(' ').toLowerCase())}" data-org="${esc(site.org)}"><input type="checkbox" name="grantAsset" value="${esc(site.id)}" ${assigned.has(site.id)?'checked':''}><span><strong>${esc(site.name)}</strong><small>${esc(site.url)}</small></span><small>${esc(site.org)}${site.archived?' · 已归档':''}</small></label>`).join('');
  const body=`${field('websiteLimit','网站数量上限（留空表示不限）',account.limit??'','number','min="0" max="100000" step="1"')}
   ${account.inheritsOrganizations?notice('已勾选按机构授权覆盖的网站。保存后，这个账号按所选网站授权，机构新增网站时可在这里分配。','warn'):''}
   <div class="website-grant-toolbar">${field('websiteSearch','搜索网站','','search','placeholder="网站名称或 URL"')}${select('websiteOrg','所属机构',[['','全部机构'],...organizations])}</div>
   <div class="website-grant-selection"><button type="button" class="link" data-grant-select>全选筛选结果</button><button type="button" class="link" data-grant-clear>取消选择筛选结果</button><span role="status" data-grant-count></span></div>
   <div class="website-grant-list">${siteRows}<p data-grant-empty class="empty" hidden>没有匹配的网站</p></div>`+formActions('保存授权');
  openModal('分配网站 · '+account.name,body,async form=>{
   const rawLimit=form.get('websiteLimit');
   await api('/api/website-access',{accountId,limit:rawLimit===''?null:Number(rawLimit),assetIds:form.getAll('grantAsset')});
   closeModal();
   await refresh();
   toast('网站授权已保存');
  });
  const editor=$('#editor');
  const rows=Array.from(editor.querySelectorAll('.website-grant-row'));
  function updateSelection(){
   const query=editor.elements.websiteSearch.value.trim().toLowerCase();
   const organization=editor.elements.websiteOrg.value;
   for(const row of rows)row.hidden=Boolean((organization&&row.dataset.org!==organization)||!row.dataset.search.includes(query));
   editor.querySelector('[data-grant-empty]').hidden=rows.some(row=>!row.hidden);
   const count=editor.querySelectorAll('[name="grantAsset"]:checked').length;
   const limit=editor.elements.websiteLimit.value;
   editor.querySelector('[data-grant-count]').textContent=`已选择 ${count} 个网站${limit===''?'':` / ${limit} 个名额`}`;
  }
  editor.addEventListener('input',updateSelection);
  editor.addEventListener('change',updateSelection);
  for(const action of ['select','clear'])editor.querySelector(`[data-grant-${action}]`).onclick=()=>{
   for(const row of rows)if(!row.hidden)row.querySelector('input').checked=action==='select';
   updateSelection();
  };
  updateSelection();
 }catch(error){toast(error.message);}
}
function runtimeCapacityView(){return heading('运行容量','本地容量策略，按启用的任务配置计数；不是厂商授权或收费额度。')+panel('',table(['服务类型','已配置 / 上限','用量','执行能力','操作'],S.quotas.map(q=>{let n=S.tasks.filter(t=>t.enabled&&t.types.includes(q.type)).length;return `<tr><td>${esc(q.type)}</td><td>${n} / ${q.limit}</td><td style="min-width:160px"><div class="meter"><i style="width:${q.limit?Math.min(n/q.limit*100,100):100}%;background:${n>=q.limit?'#d97a6b':'#7199e8'}"></i></div></td><td>${badge(['挂马','仿冒钓鱼'].includes(q.type)?'规则候选检测':'本机可执行')}</td><td>${link('调整本地上限',`editQuota('${q.type}')`)}</td></tr>`})))+notice('配额是本地管理员设置的配置容量，不会通过购买或升级解锁检测能力。挂马和仿冒钓鱼需要独立规则、情报或外部服务。','warn')}
function inboxMessages(params) {
  return S.messages.filter(message => inOrg(message) && (!params.eventId || message.eventId === params.eventId) &&
    (!params.policyId || message.policyId === params.policyId) && (!params.channel || channelName(message.channel) === params.channel) &&
    (!params.status || (params.status === '未读' ? !message.read : message.status === params.status)));
}
function filterNotifications(form) {
  const params = {...routeInfo.params};
  for(const key of ['channel','status']) {
    if(form.elements[key].value) params[key] = form.elements[key].value;
    else delete params[key];
  }
  route('inbox', params);
}
function inboxView(params) {
  const messages = inboxMessages(params);
  const actions = btn('刷新','refresh()') + (currentUser?.role === 'admin' && messages.some(message => !message.read) ? btn('将筛选结果标为已读','readMessages()') : '');
  const filter = `<div class="notify-filters"><form onchange="filterNotifications(this)">${select('channel','通知渠道',[['','全部渠道'],...Object.keys(NOTIFICATION_CHANNELS)],params.channel||'')}${select('status','投递或阅读状态',[['','全部状态'],'未读','已送达站内','等待发送','发送中','已提交外部服务','发送失败'],params.status||'')}</form>${params.policyId||params.eventId ? btn('清除关联筛选',"route('inbox')") : ''}</div>`;
  return heading('消息记录','按渠道和状态查看发送结果。外部服务接受后，可到目标邮箱或群聊确认收件。',actions) + panel('',filter + pagination(messages,rows => table(['时间 / 网站','消息内容','渠道 / 状态','关联事件'],rows.map(message => {
    const eventId = JSON.stringify(String(message.eventId));
    return `<tr><td>${fmt(message.time)}<small>${esc(asset(message.assetId)?.name||'—')}</small></td><td class="notify-message-body">${esc(message.body)} ${!message.read?badge('未读'):''}${message.recovery?` ${badge('恢复')}`:''}</td><td>${esc(channelName(message.channel))}<small>${badge(message.status)} ${esc(message.receipt||'')}</small></td><td>${link(message.eventId,`route('event',{id:${eventId}})`)}</td></tr>`;
  }), '暂无符合条件的消息。')));
}
function settingsView(params={}){
  const admin=currentUser?.role==='admin';
  if(params.tab==='capacity'&&admin)return runtimeCapacityView();
  const capacity=admin?btn('运行容量',"route('settings',{tab:'capacity'})"):'';
  const actions = capacity + btn('检查动态渲染环境','checkBrowserRuntime()') + btn('通知渠道',"route('notificationChannels')") + btn('高级集成','editIntegrations()',true);
  const environment = `<div class="detailgrid">
    ${kv('软件版本','v0.8')}
    ${kv('部署方式','私有化部署 · 单工作空间')}
    ${kv('数据存储','SQLite / data/sitewatch.db')}
    ${kv('探测节点','默认使用本机，可配置远程探测节点')}
    ${kv('账号角色','管理员 / 操作员 / 只读用户')}
    ${kv('定时调度','服务运行期间，每 5 秒检查')}
    ${kv('数据备份','停止服务后复制 data 文件夹')}
  </div>`;
  const audit = pagination(S.audit,rows=>table(['时间','动作'],rows.map(a=>`
    <tr><td>${fmt(a.time)}</td><td>${esc(a.action)}</td></tr>`)));
  return heading('系统与审计','查看部署信息、配置探测节点和发送通道、查询操作审计。',actions)
    + panel('环境信息',environment)
    + panel('操作审计',audit);
}
function getById(collection,key){return S[collection].find(x=>String(x.id)===String(key))}
function upsert(collection,value){let i=S[collection].findIndex(x=>String(x.id)===String(value.id));if(i<0)S[collection].push(value);else S[collection][i]=value}
function values(f,name){return f.getAll(name).map(String)}
async function saveEditor(action,fn){await mutate(action,fn);closeModal();toast('已保存')}
function editAsset(key){let a=asset(key)||{id:id('AST'),name:'',url:'https://',org:selectedOrg||'默认组织',group:'默认分组',owner:'',tags:'',createdAt:new Date().toISOString(),archived:false,authorized:false};openModal(key?'编辑网站档案':'新增网站',`<div class="formgrid">${field('name','网站名称 *',a.name,'text','required maxlength="100"')}${field('url','网站 URL *',a.url,'url','required')}${field('org','所属单位',a.org)}${field('group','业务分组 *',a.group,'text','required')}${field('owner','负责人',a.owner)}${field('tags','标签（逗号分隔）',a.tags)}${field('appType','Web 应用类型',a.appType||'')}${field('industry','行业',a.industry||'')}${field('region','地区',a.region||'')}${select('policyId','消息通知策略',[['','暂不关联'],...S.notifyPolicies.map(p=>[p.id,p.name])],a.policyId)}</div>${toggle('authorized','我拥有该网站的监测授权，允许本地服务访问该 URL',a.authorized)}${notice('确认授权不会立即访问网站；只有运行任务时才发起请求。')}${formActions()}`,async f=>{let u=new URL(f.get('url'));if(!['http:','https:'].includes(u.protocol)||u.username||u.password)throw Error('请输入不含凭据的 HTTP/HTTPS 地址');if(S.assets.some(x=>x.id!==a.id&&x.url===u.href))throw Error('该 URL 已存在');if(!f.get('name').trim()||!f.get('group').trim())throw Error('网站名称和分组不能为空');await saveEditor('保存网站档案：'+f.get('name'),()=>upsert('assets',{...a,...Object.fromEntries(f),url:u.href,authorized:f.has('authorized')}))})}
async function archiveAsset(key){try{let a=asset(key);await mutate((a.archived?'恢复':'归档')+'资产：'+a.name,()=>{a.archived=!a.archived;if(a.archived)S.tasks.filter(t=>t.assetId===a.id).forEach(t=>{t.enabled=false;t.nextRun=null})});toast('资产状态已更新')}catch(e){toast(e.message)}}
function editTask(key,assetId='',advanced=false,defaultProtocol='IPv4'){let t=getById('tasks',key)||{id:id('TASK'),name:'',assetId:asset(assetId)?.id||orgAssets().find(a=>!a.archived)?.id,types:['HTTP'],interval:5,timeout:10,failures:3,enabled:false,scope:'首页',protocol:defaultProtocol,node:'本机',whiteDomains:'',exclude:'',wordlistIds:[],ruleId:'',policyId:'',failCounts:{},monitorStarted:false};if(!t.assetId){toast('请先创建网站资产');return}openModal(key?'编辑监测策略':'新建监测任务',taskEditorFields(t),async f=>{let types=values(f,'types');if(!types.length)throw Error('至少选择一种监测类型');let a=asset(f.get('assetId'));let rule=getById('rules',f.get('ruleId'));if(rule&&types.every(x=>!rule.types.includes(x)))throw Error('研判规则类型与任务类型没有交集');let v={...t,maxRetries:num(f.get('maxRetries')),retryDelay:num(f.get('retryDelay')),jobTimeout:num(f.get('jobTimeout')),wordOptions:Object.fromEntries(['nfkc','ignoreCase','ignoreInvisible','stripSeparators'].map(k=>[k,f.has('word_'+k)])),wordWhitelist:f.get('wordWhitelist')||'',wordAliases:f.get('wordAliases')||'',wordExcludeUrls:f.get('wordExcludeUrls')||'',name:f.get('name').trim(),assetId:a.id,types,interval:num(f.get('interval')),timeout:num(f.get('timeout')),failures:num(f.get('failures')),scope:f.get('scope'),protocol:f.get('protocol'),node:f.get('node')||'本机',renderMode:f.get('renderMode')||'static',renderOptions:{readiness:f.get('renderReadiness')||'dom',waitSelector:(f.get('renderSelector')||'').trim(),waitMs:num(f.get('renderWaitMs')),stableMs:num(f.get('renderStableMs')),scrollSteps:num(f.get('renderScrollSteps')),scrollWaitMs:num(f.get('renderScrollWaitMs')),blockMedia:f.has('renderBlockMedia')},crawlMode:f.get('crawlMode')||'bounded',completeMaxPages:num(f.get('completeMaxPages')),completeMaxDepth:num(f.get('completeMaxDepth')),completeTimeout:num(f.get('completeTimeout')),maxPages:num(f.get('maxPages')),maxDepth:num(f.get('maxDepth')),crawlBudget:num(f.get('crawlBudget')),profileId:f.get('profileId')||'',discoverSitemap:f.has('discoverSitemap'),respectRobots:f.has('respectRobots'),includeFrames:f.has('includeFrames'),includeHashRoutes:f.has('includeHashRoutes'),stripTracking:f.has('stripTracking'),seedUrls:f.get('seedUrls')||'',sitemapUrls:f.get('sitemapUrls')||'',deepMalware:f.has('deepMalware'),scriptLimit:num(f.get('scriptLimit')),scriptBudget:num(f.get('scriptBudget')),resourceDomains:f.get('resourceDomains')||'',malwareHashes:f.get('malwareHashes')||'',discoverPhishing:f.has('discoverPhishing'),certificateDiscovery:f.has('certificateDiscovery'),brandDomain:f.get('brandDomain')||'',discoveryLimit:num(f.get('discoveryLimit')),discoveryBudget:num(f.get('discoveryBudget')),discoverySuffixes:f.get('discoverySuffixes')||'',similarityThreshold:Number(f.get('similarityThreshold')),malwareIndicators:f.get('malwareIndicators'),brandKeywords:f.get('brandKeywords'),trustedDomains:f.get('trustedDomains'),phishingCandidates:f.get('phishingCandidates'),darkLinkKeywords:f.get('darkLinkKeywords')||'',whiteDomains:f.get('whiteDomains'),exclude:f.get('exclude'),wordlistIds:values(f,'wordlistIds'),ruleId:f.get('ruleId'),enabled:f.has('enabled')};if(!v.name)throw Error('请输入任务名称');if(!v.enabled)v.nextRun=null;await saveEditor('保存监测任务：'+v.name,()=>upsert('tasks',v))});updateTaskEditor()}
async function toggleTask(key){try{let t=getById('tasks',key);await mutate((t.enabled?'停用':'启用')+'任务配置：'+t.name,()=>{t.enabled=!t.enabled;t.nextRun=null});toast('配置已更新；首次运行需要手工触发')}catch(e){toast(e.message)}}
function runTask(key){let t=getById('tasks',key),a=asset(t.assetId);openModal('运行监测任务',`<div class="detailgrid">${kv('网站',esc(a.name))}${kv('目标 URL',esc(a.url))}${kv('检测类型',esc(t.types.join(' / ')))}</div>${notice(a.authorized?'将由本机访问以上网站并保存响应摘要。执行结果可能生成事件和站内通知。':'该资产尚未确认监测授权，请先编辑网站档案。',a.authorized?'':'warn')}${t.enabled?notice('此任务已启用配置：本次运行后将按配置间隔周期执行。','warn'):''}<p id="run-task-error" class="run-task-error" role="alert"></p><div class="actions">${btn('取消','closeModal()')}${a.authorized?btn('开始本次检测',`confirmRun('${t.id}')`,true):btn('编辑网站档案',`editAsset(${JSON.stringify(a.id)})`,true)}</div>`)}
async function confirmRun(key){
  const error=$('#run-task-error');
  if(error)error.textContent='';
  let queued;
  try{queued=await api('/api/run',{taskId:key})}catch(e){if(error)error.textContent=e.message;else toast(e.message);return}
  closeModal();
  if(routeInfo.page!=='tasks')route('jobs',{id:queued.jobId});
  toast('已加入执行队列');
  try{
    await loadJobs();
    if(routeInfo.page==='tasks'){S=await api('/api/state');render()}
  }catch(e){toast('已排队，刷新作业状态失败：'+e.message)}
}
function recordDetail(key){let r=getById('records',key);if(!r)return;let can=(r.type==='篡改'&&r.evidence.currentHash)||(r.type==='DNS'&&r.evidence.current?.length);openModal('监测证据 · '+r.type,`<div class="detailgrid">${kv('网站',assetButton(r.assetId))}${kv('执行时间',fmt(r.time))}${kv('结果',badge(r.result))}</div><p>${esc(r.summary)}</p>${dynamicEvidence(r)}${darkLinkEvidence(r)}${coverageEvidence(r)}${r.type==='篡改'?visualEvidence(r)+`<div class="split"><div><h3>基线正文</h3><div class="evidence">${esc(r.evidence.previousText||'尚无基线')}</div></div><div><h3>当前正文</h3><div class="evidence">${esc(r.evidence.currentText)}</div></div></div>`:(r.type==='敏感词'?sensitiveEvidence(r):r.type==='暗链'&&r.evidence.darkLinks?'':['挂马','仿冒钓鱼'].includes(r.type)?riskEvidence(r):`<div class="evidence">${esc(JSON.stringify(r.evidence,null,2))}</div>`)}${can?notice('设为基线表示你已审核并接受该内容或解析记录，后续检测将与此比较。'):''}<div class="actions">${btn('关闭','closeModal()')}${can?btn('确认并设为基线',`setBaseline('${r.id}')`,true):''}${r.eventId?btn('查看关联事件',`closeModal();route('event',{id:'${r.eventId}'})`):''}</div>`)}
async function setBaseline(key){try{await api('/api/baseline',{recordId:key});closeModal();await refresh();toast('已设为人工确认基线')}catch(e){toast(e.message)}}
function processEvent(key){let e=getById('events',key);openModal('事件研判与处理',`<div class="formgrid">${select('judgment','研判结果',['未研判','有效','无效'],e.judgment)}${select('level','风险等级',LEVELS,e.level)}${select('status','处理状态',['待研判','待处理','处理中','已处理','误报','已恢复'],e.status)}</div>${area('note','研判依据 / 处理备注 *','','required maxlength="2000"')}${notice('研判结果与处理状态分开保存；标记无效时会归为误报。恢复状态需填写恢复依据。')}${formActions('保存处理记录')}`,async f=>{let note=f.get('note').trim();if(!note)throw Error('请填写研判或处理依据');await saveEditor('处理事件 '+key,()=>{e.judgment=f.get('judgment');e.level=f.get('level');e.status=e.judgment==='无效'?'误报':f.get('status');if(e.status==='已恢复')e.recoveredAt=new Date().toISOString();e.history.push({time:new Date().toISOString(),status:e.status+' / '+e.judgment,note})})})}
function manualEvent(){openModal('手工录入事件',`<div class="formgrid">${select('assetId','关联网站',orgAssets().map(a=>[a.id,a.name]))}${select('type','事件类型',TYPES,'HTTP')}${select('level','风险等级',LEVELS,'中危')}</div>${area('desc','事件描述 *','','required maxlength="2000"')}${formActions('录入事件')}`,async f=>{let a=asset(f.get('assetId'));if(!a)throw Error('请先创建资产');let time=new Date().toISOString();await saveEditor('手工录入事件',()=>S.events.unshift({id:id('EV'),assetId:a.id,name:a.name,type:f.get('type'),level:f.get('level'),desc:f.get('desc'),source:'手工录入',judgment:'未研判',status:'待研判',createdAt:time,lastSeen:time,count:1,history:[]}))})}
function editRule(key){let r=getById('rules',key)||{id:id('RULE'),name:'',types:['HTTP'],level:'中危',autoValid:false,enabled:true};openModal('事件研判规则',`${field('name','规则名称 *',r.name,'text','required')}<label class="field">适用类型 *</label>${checks('types',TYPES,r.types)}${select('level','默认风险等级',LEVELS,r.level)}${toggle('autoValid','达到任务连续异常阈值后自动标为有效',r.autoValid)}${toggle('enabled','启用规则',r.enabled)}${notice('自动有效适用于规则可信的基础监测。页面变化与外链候选建议保留人工研判。')}${formActions()}`,async f=>{if(!values(f,'types').length)throw Error('请选择类型');await saveEditor('保存事件研判规则',()=>upsert('rules',{...r,name:f.get('name'),types:values(f,'types'),level:f.get('level'),autoValid:f.has('autoValid'),enabled:f.has('enabled')}))})}
function editWords(key){if(getById('wordlists',key)?.isTemplate){route('words',{id:key});return}let w=getById('wordlists',key)||{id:id('WORD'),name:'',category:'自定义',words:[]};openModal('敏感词库',`<div class="formgrid">${field('name','词库名称 *',w.name,'text','required')}${field('category','分类',w.category)}</div>${area('words','词条（每行一个，精确匹配）',w.words.join('\n'),'required')}${formActions()}`,async f=>{let words=[...new Set(f.get('words').split('\n').map(x=>x.trim()).filter(Boolean))];if(words.length>100000)throw Error('单个词库最多 100000 个词条');await saveEditor('保存敏感词库：'+f.get('name'),()=>upsert('wordlists',{...w,name:f.get('name'),category:f.get('category'),words,disabledWords:(w.disabledWords||[]).filter(v=>words.includes(v)),updatedAt:new Date().toISOString()}))})}
function relatedTasks(k,value){let list=S.tasks.filter(t=>Array.isArray(t[k])?t[k].includes(value):t[k]===value);openModal('关联任务',taskTable(list)+`<div class="actions">${btn('关闭','closeModal()')}</div>`)}
async function cloneEntity(collection,key){try{await mutate('复制配置：'+collection,()=>{let v=structuredClone(getById(collection,key));v.id=id('COPY');v.name+='（副本）';if(collection==='wordlists'){v.parentTemplateId=v.isTemplate?key:v.parentTemplateId;v.isTemplate=false;v.updatedAt=new Date().toISOString()}S[collection].push(v)});toast('副本已创建')}catch(e){toast(e.message)}}
function editPolicy(key) {
  if(currentUser?.role !== 'admin') return;
  const policy = getById('notifyPolicies',key) || {id:id('POL'),name:'',types:['HTTP','DNS','证书'],levels:['高危','中危'],channels:['站内'],contactId:'',templateId:S.templates[0]?.id,enabled:true,judgedOnly:false,recovery:true,startHour:0,endHour:24};
  const selected = policyChannels(policy);
  const channelOptions = checks('channels',Object.keys(NOTIFICATION_CHANNELS).map(name => [name,`${name}${name==='站内'?'':' · '+channelStatus(name)}`]),selected);
  const recipientGroup = `<div id="notify-policy-recipients">${select('contactId','联系人组',[['','请选择联系人组'],...S.contacts.map(contact => [contact.id,contact.name])],policy.contactId)}<p id="notify-policy-contacts-hint" class="notify-hint"></p></div>`;
  openModal('消息通知策略',`<div class="notify-editor">
    ${field('name','策略名称 *',policy.name,'text','required maxlength="100"')}
    <fieldset><legend>发送到哪些渠道</legend>${channelOptions}${recipientGroup}</fieldset>
    <fieldset><legend>哪些事件触发通知</legend><div class="notify-hint">事件类型</div>${checks('types',TYPES,policy.types)}<div class="notify-hint">风险等级</div>${checks('levels',LEVELS,policy.levels)}${toggle('judgedOnly','仅通知研判有效事件',policy.judgedOnly)}${toggle('recovery','同时发送恢复通知',policy.recovery)}</fieldset>
    <details class="notify-advanced"><summary>内容模板与发送时段</summary>${select('templateId','内容模板',S.templates.map(template=>[template.id,template.name]),policy.templateId)}<div class="formgrid">${field('startHour','开始小时（0—23）',policy.startHour,'number','min="0" max="23" step="1" required')}${field('endHour','结束小时（1—24）',policy.endHour,'number','min="1" max="24" step="1" required')}</div><p class="notify-hint">时段使用服务端本地时间。</p></details>
    ${toggle('enabled','启用策略',policy.enabled)}
  </div>${formActions('保存策略')}`,async form => {
    const channels = values(form,'channels'), types = values(form,'types'), levels = values(form,'levels');
    const enabled = form.has('enabled'), contactId = form.get('contactId') || '';
    if(!form.get('name').trim()) throw Error('请填写策略名称');
    if(!channels.length || !types.length || !levels.length) throw Error('请至少选择一个通知渠道、事件类型和风险等级');
    const group = S.contacts.find(contact => contact.id === contactId);
    if(enabled && channels.includes('邮件') && !group?.email) throw Error('请在联系人组中填写收件邮箱，再选择该联系人组');
    if(enabled && channels.includes('短信') && !group?.phone) throw Error('请选择已填写手机号的联系人组');
    await saveEditor('保存通知策略', () => upsert('notifyPolicies',{
      ...policy, name:form.get('name').trim(), channels, channel:channels[0], contactId, templateId:form.get('templateId'), types, levels, enabled,
      startHour:num(form.get('startHour')), endHour:num(form.get('endHour')), judgedOnly:form.has('judgedOnly'), recovery:form.has('recovery'),
    }));
  });
  const form = $('#editor');
  const updateRecipients = () => {
    const channels = values(new FormData(form),'channels');
    const types = ['邮件','短信'].filter(name => channels.includes(name));
    $('#notify-policy-recipients').hidden = !types.length;
    $('#notify-policy-contacts-hint').textContent = types.length ? `${types.join('、')}从联系人组读取收件地址。` : '';
  };
  form.querySelectorAll('[name="channels"]').forEach(input => input.addEventListener('change',updateRecipients));
  updateRecipients();
}
function bindPolicy(assetId,policyId){let a=asset(assetId);openModal('关联网站与通知策略',`${select('policyId','通知策略',[['','取消关联'],...S.notifyPolicies.map(p=>[p.id,p.name])],policyId||a?.policyId||'')}<label class="field">选择网站（所选网站将应用此策略）</label>${checks('assetIds',orgAssets().filter(a=>!a.archived).map(a=>[a.id,a.name]),a?[String(a.id)]:orgAssets().filter(x=>x.policyId===policyId).map(x=>String(x.id)))}${notice('一个网站关联一个通知策略，策略修改会同步影响所有关联网站。未勾选的原关联网站会解除关联。')}${formActions('保存关联')}`,async f=>{let selected=values(f,'assetIds'),pid=f.get('policyId');await saveEditor('更新网站通知策略关联',()=>{if(policyId)S.assets.filter(x=>x.policyId===policyId&&(!selectedOrg||(x.org||'默认组织')===selectedOrg)&&!selected.includes(String(x.id))).forEach(x=>x.policyId='');S.assets.filter(x=>selected.includes(String(x.id))).forEach(x=>x.policyId=pid)})})}
function editTemplate(key){let t=getById('templates',key)||{id:id('TPL'),name:'',channel:'站内',body:'【{{level}}】{{asset}}：{{type}} / {{status}}\n{{description}}'};openModal('通知内容模板',`${field('name','模板名称 *',t.name,'text','required')}${select('channel','模板分类',Object.keys(NOTIFICATION_CHANNELS),channelName(t.channel))}${area('body','消息正文 *',t.body,'required maxlength="5000"')}${notice('可用变量：{{level}}、{{asset}}、{{type}}、{{status}}、{{description}}。可以从事件详情中预览实际替换结果。')}${formActions()}`,async f=>saveEditor('保存通知模板',()=>upsert('templates',{...t,...Object.fromEntries(f)})))}
const contactText = value => Array.isArray(value) ? value.join('\n') : value || '';
function editContact(key) {
  const contact = getById('contacts',key) || {id:id('GROUP'),name:'',person:'',email:'',phone:''};
  openModal('联系人组',`<div class="notify-editor"><div class="formgrid">${field('name','组名称 *',contact.name,'text','required')}${field('person','联系人 *',contact.person,'text','required')}</div>${area('email','收件邮箱（多个地址可换行或用逗号分隔）',contactText(contact.email),'rows="3" maxlength="13000"')}${field('phone','手机号（短信渠道用）',contactText(contact.phone).replaceAll('\n',', '))}</div>${formActions()}`,async form => {
    const email = form.get('email').trim();
    const addresses = [...new Set(email.split(/[,;，；\s]+/).filter(Boolean))];
    if(addresses.length > 50 || addresses.some(value => !/^[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9](?:[A-Z0-9.-]*[A-Z0-9])?$/i.test(value) || value.length > 254)) throw Error('请填写有效的收件邮箱，每组最多 50 个');
    await saveEditor('保存联系人组',()=>upsert('contacts',{...contact,...Object.fromEntries(form),email:addresses.join(', ')}));
  });
}
function previewNotice(eventId){if(!S.notifyPolicies.length){toast('请先创建通知策略');route('policies');return}openModal('通知内容预览',`${select('policyId','选择策略',S.notifyPolicies.map(p=>[p.id,p.name]))}<div id="previewBody" class="evidence">选择策略后点击预览。预览不会发送消息。</div><div class="actions">${btn('关闭','closeModal()')}<button type="submit" class="btn primary">预览内容</button></div>`,async f=>{let r=await api('/api/notify-preview',{eventId,policyId:f.get('policyId')});$('#previewBody').textContent=r.body})}
async function readMessages() {
  try {
    await mutate('标记筛选结果已读', () => inboxMessages(routeInfo.params).forEach(message => {message.read = true}));
    toast('已标为已读');
  } catch(error) {toast(error.message)}
}
function reportDateDefaults(now=Date.now()){let day=new Date(now+8*3600000),iso=day.toISOString().slice(0,10),d=new Date(iso+'T00:00:00Z'),month=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()-1,1)).toISOString().slice(0,7);d.setUTCDate(d.getUTCDate()-1);let yesterday=d.toISOString().slice(0,10),w=new Date(iso+'T00:00:00Z');w.setUTCDate(w.getUTCDate()-((w.getUTCDay()+6)%7)-7+3);let wy=w.getUTCFullYear(),week=Math.ceil((((w-new Date(Date.UTC(wy,0,1)))/86400000)+1)/7);return {day:yesterday,month,week:wy+'-W'+String(week).padStart(2,'0')}}
function reportRangeChanged(form){
 const mode=form.elements.rangeMode.value;
 form.querySelectorAll('[data-report-range]').forEach(group=>{
  const active=group.dataset.reportRange===mode;
  group.hidden=!active;
  group.querySelectorAll('input').forEach(input=>{
   input.disabled=!active;
   input.required=active;
  });
 });
}
function reportSection(symbol,title,body){
 return `<section class="report-card"><h3>${uiIcon(symbol)}${title}</h3>${body}</section>`;
}
function reportRangeFields(p,isPlan){
 const defaults=reportDateDefaults();
 const mode=p.rangeMode||(isPlan?'fixed':'month');
 const options=[['month','按月'],['week','按周（周一至周日）'],['day','按天'],['fixed','自定义日期范围']];
 if(isPlan)options.unshift(['previous_period','上一个完整周期']);
 const group=(kind,body)=>`<div data-report-range="${kind}" ${mode===kind?'':'hidden'}>${body}</div>`;
 const extra=kind=>mode===kind?'required':'disabled';
 return `<div class="report-range">
  ${select('rangeMode','统计方式',options,mode,'onchange="reportRangeChanged(this.form)"')}
  ${group('month',field('rangeMonth','统计月份',p.rangeMode==='month'?p.rangeValue:defaults.month,'month',extra('month')))}
  ${group('week',field('rangeWeek','统计自然周',p.rangeMode==='week'?p.rangeValue:defaults.week,'week',extra('week')))}
  ${group('day',field('rangeDay','统计日期',p.rangeMode==='day'?p.rangeValue:defaults.day,'date',extra('day')))}
  ${group('fixed',`<div class="report-field-grid">${field('start','开始日期',p.start||'','date',mode==='fixed'?'':'disabled')}${field('end','结束日期',p.end||'','date',mode==='fixed'?'':'disabled')}</div>`)}
  ${isPlan?group('previous_period','<p class="report-hint">按北京时间统计。日报取昨天，周报取上个自然周，月报取上个自然月。</p>'):''}
 </div>`;
}
function reportScopeChanged(form){
 const count=form.querySelectorAll('[name="assetIds"]:checked').length;
 form.querySelector('.report-scope-status').textContent=count?`已选 ${count} 个网站`:'全部可见网站';
}
function reportScopeFields(p){
 const websites=orgAssets().map(a=>[a.id,a.name]);
 const selected=p.assetIds||[];
 const picked=new Set(selected.map(String));
 const count=websites.filter(([id])=>picked.has(String(id))).length;
 if(!websites.length)return '<p class="report-hint">当前没有可选网站。</p>';
 return `<div class="report-scope" onchange="reportScopeChanged(this.closest('form'))">
  <div class="report-scope-meta"><p class="report-hint">未勾选时纳入全部可见网站</p><span class="report-scope-status" aria-live="polite">${count?`已选 ${count} 个网站`:'全部可见网站'}</span></div>
  ${checks('assetIds',websites,selected)}
 </div>`;
}
function reportContentFields(p){
 return `<label class="report-option">
   <input type="checkbox" name="includeWebResults" ${p.includeWebResults!==false?'checked':''}>
   <span><strong>包含 Web 漏扫结果</strong><small>纳入所选网站在统计区间内的检查记录与风险候选。</small></span>
  </label>
  <label class="report-option">
   <input type="checkbox" name="includeDemo" ${p.includeDemo?'checked':''}>
   <span><strong>包含演示事件</strong></span>
  </label>`;
}
function reportFiltersChanged(filters){
 const filtered=filters.querySelector('input:checked')||filters.querySelector('[name=judgment]').value!=='全部';
 filters.querySelector('.report-filter-state').textContent=filtered?'已设条件':'全部事件';
}
function reportEventFilters(p){
 const filtered=p.types?.length||p.levels?.length||(p.judgment||'全部')!=='全部';
 return `<details class="report-card report-event-filters" ${filtered?'open':''}>
  <summary><span>${uiIcon('sliders')}事件筛选<span class="report-filter-state">${filtered?'已设条件':'全部事件'}</span></span>${uiIcon('chevron')}</summary>
  <div class="report-filter-body" onchange="reportFiltersChanged(this.closest('details'))">
   <fieldset><legend>事件类型</legend>${checks('types',TYPES,p.types||[])}</fieldset>
   <fieldset><legend>风险等级</legend>${checks('levels',LEVELS,p.levels||[])}</fieldset>
   ${select('judgment','研判条件',['全部','未研判','有效','无效'],p.judgment||'全部')}
   <p class="report-hint">未勾选类型或等级时统计全部。此处仅筛选网站事件。</p>
  </div>
 </details>`;
}
function reportScheduleFields(p){
 return `<div class="report-schedule">
  ${select('period','生成频率',[['daily','每天'],['weekly','每 7 天'],['monthly','每月']],p.period)}
  ${field('nextRun','下次执行时间（本地时间）',localDateTime(p.nextRun*1000),'datetime-local','required')}
 </div>
 <label class="report-option"><input type="checkbox" name="enabled" ${p.enabled?'checked':''}><span><strong>启用自动生成</strong><small>平台服务运行时，按设定时间生成周期报告。</small></span></label>`;
}
function reportFields(p,isPlan=false){
 const basic=field('name','报告任务名称 *',p.name||'网站安全监测报告','text','required')+
  select('template','报告模板',[['executive','管理摘要'],['technical','技术明细'],['audit','审计留痕']],p.template||'technical');
 return `<div class="report-editor-body"><div class="report-editor-grid">
  <div class="report-editor-column">
   ${reportSection('file','基本信息',basic)}
   ${reportSection('calendar','统计时间',reportRangeFields(p,isPlan))}
   ${isPlan?reportSection('clock','生成计划',reportScheduleFields(p)):''}
  </div>
  <div class="report-editor-column">
   ${reportSection('globe','网站范围',reportScopeFields(p))}
   ${reportSection('layers','报告内容',reportContentFields(p))}
   ${reportEventFilters(p)}
  </div>
 </div></div>`;
}
function reportConfig(f){let mode=f.get('rangeMode')||'fixed',value={month:'rangeMonth',week:'rangeWeek',day:'rangeDay'}[mode],p={rangeMode:mode,rangeValue:value?f.get(value):'',template:f.get('template')||'technical',includeDemo:f.has('includeDemo'),includeWebResults:f.has('includeWebResults'),name:f.get('name'),start:mode==='fixed'?f.get('start')||'':'',end:mode==='fixed'?f.get('end')||'':'',judgment:f.get('judgment'),org:selectedOrg,assetIds:values(f,'assetIds').length?values(f,'assetIds').map(x=>asset(x).id):(selectedOrg?orgAssets().map(a=>a.id):[]),types:values(f,'types'),levels:values(f,'levels')};if(mode==='previous_period')p.period=f.get('period');if(selectedOrg&&!orgAssets().length)throw Error('当前机构没有网站，无法生成报告');if(p.start&&p.end&&p.start>p.end)throw Error('开始日期不能晚于结束日期');return p}
function editReport(unused,assetId){
 const fields=reportFields({assetIds:assetId?[assetId]:[]});
 openModal('生成临时报告',fields+formActions('生成报告'),async f=>{
  await ensureReportService();
  const config=reportConfig(f);
  const result=await api('/api/report',config);
  closeModal();await refresh();route('jobs',{id:result.jobId});toast('报告已加入队列');
 },{reportIcon:'file'});
}
function editPlan(key){
 const p=getById('reportPlans',key)||{
  id:id('PLAN'),name:'周期网站报告',period:'monthly',rangeMode:'previous_period',
  enabled:false,assetIds:[],types:[],levels:[],judgment:'全部',nextRun:Date.now()/1000+86400
 };
 openModal('周期报告任务',reportFields(p,true)+formActions(),async f=>{
  const config=reportConfig(f);
  const next=new Date(f.get('nextRun')).getTime()/1000;
  if(!Number.isFinite(next))throw Error('执行时间无效');
  await saveEditor('保存周期报告任务',()=>upsert('reportPlans',{
   ...p,...config,period:f.get('period'),enabled:f.has('enabled'),nextRun:next
  }));
 },{reportIcon:'calendar'});
}
function localDateTime(ts){let d=new Date(ts);return new Date(d-d.getTimezoneOffset()*60000).toISOString().slice(0,16)}
async function togglePlan(key){try{let p=getById('reportPlans',key);await mutate('切换周期报告启停',()=>p.enabled=!p.enabled)}catch(e){toast(e.message)}}
async function runPlan(key){try{let r=await api('/api/report',getById('reportPlans',key));await refresh();route('jobs',{id:r.jobId});toast('报告已加入队列')}catch(e){toast(e.message)}}
function editQuota(type){if(currentUser?.role!=='admin')return;let q=S.quotas.find(x=>x.type===type);openModal('调整本地配置容量 · '+type,`${field('limit','启用任务数上限',q.limit,'number','min="0" max="100000" step="1" required')}${field('warning','告警阈值（百分比）',q.warning,'number','min="1" max="100" step="1" required')}${notice('仅改变本地容量策略，不会解锁尚未接入的检测能力。')}${formActions()}`,async f=>saveEditor('调整配额：'+type,()=>{q.limit=num(f.get('limit'));q.warning=num(f.get('warning'))}))}
function download(name,text,type='text/plain;charset=utf-8'){let u=URL.createObjectURL(new Blob([text],{type})),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
function downloadJSON(name,data){download(name,JSON.stringify(data,null,2),'application/json')}
function csv(rows){const cell=v=>'"'+String(v??'').replace(/^[=+@\-]/,"'$&").replace(/"/g,'""')+'"';return '\ufeff'+rows.map(row=>row.map(cell).join(',')).join('\r\n')}
async function exportData(type){try{let rows;if(type==='assets'){const {latestHttp}=monitoringStats(orgRecords());rows=[['网站名称','URL','分组','负责人','标签'],...orgAssets().filter(a=>{let p=routeInfo.params;return (!p.health||assetHealth(a,p.health,latestHttp))&&[a.name,a.url,a.owner,a.group,a.tags].join(' ').toLowerCase().includes((p.q||'').toLowerCase())&&(!p.group||a.group===p.group)&&(!p.coverage||S.tasks.every(t=>t.assetId!==a.id))&&(!p.owner||!a.owner||a.owner==='待分配')&&(!p.archived?!a.archived:a.archived)}).map(a=>[a.name,a.url,a.group,a.owner,a.tags])];}if(type==='events')rows=[['事件编号','网站','类型','等级','状态','研判','来源','说明'],...currentEvents().map(e=>[e.id,asset(e.assetId)?.name||e.name,e.type,e.level,e.status,e.judgment,e.source,e.desc])];if(type==='analysis')rows=[['网站',...TYPES],...orgAssets().map(a=>[a.name,...TYPES.map(t=>rangeFilter(orgEvents(),routeInfo.params.start,routeInfo.params.end).filter(e=>e.assetId===a.id&&e.type===t).length)])];let name=type+'-'+new Date().toISOString().slice(0,10)+'.csv';await mutate('导出 '+name,()=>S.exports.unshift({id:id('EXP'),name,type,count:rows.length-1,time:new Date().toISOString()}));download(name,csv(rows),'text/csv;charset=utf-8');toast('导出已生成')}catch(e){toast(e.message)}}
async function regenerateReport(key){try{await ensureReportService();let report=orgReports().find(r=>r.id===key);if(!report)throw Error('报告不存在');let result=await api('/api/report',{...report.config,name:report.name});await refresh();route('jobs',{id:result.jobId});toast('已按原筛选条件重新生成，原报告仍保留')}catch(e){toast(e.message)}}
async function ensureReportService(){let h=await api('/api/health');if(h.reportExportVersion!=='2026-12-02-web-scope-v4')throw Error('报告服务仍是旧版本：请在原终端按 Ctrl+C，再执行 ./start.command，刷新页面后重新生成报告。')}
async function downloadReport(key,format='html'){try{await ensureReportService();location.href='/api/report/'+encodeURIComponent(key)+'?format='+format+'&download=1'}catch(e){toast(e.message)}}
function parseCSV(text){let rows=[],row=[],v='',quoted=false;text=text.replace(/^\uFEFF/,'');for(let i=0;i<text.length;i++){let c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){v+='"';i++}else quoted=!quoted}else if(c===','&&!quoted){row.push(v);v=''}else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&text[i+1]==='\n')i++;row.push(v);if(row.some(x=>x.trim()))rows.push(row);row=[];v=''}else v+=c}if(quoted)throw Error('CSV 引号不完整');row.push(v);if(row.some(x=>x.trim()))rows.push(row);return rows}
function importAssets(){openModal('批量导入网站',notice('UTF-8 CSV，表头：网站名称,URL,分组,负责人,标签。最多 500 条，整批校验，授权状态默认为未确认。')+'<input id="csvFile" type="file" accept=".csv">'+formActions('校验并导入'),async()=>{let file=$('#csvFile').files[0];if(!file)throw Error('请选择文件');if(file.size>1e6)throw Error('文件不能超过 1MB');let rows=parseCSV(await file.text());if(rows.length<2||rows.length>501||rows[0][0]!=='网站名称'||rows[0][1]!=='URL')throw Error('表头或行数无效');let urls=new Set(S.assets.map(a=>a.url)),incoming=rows.slice(1).map((r,i)=>{let u=new URL(r[1]);if(!r[0]?.trim()||!['http:','https:'].includes(u.protocol)||u.username||u.password)throw Error('第 '+(i+2)+' 行名称或 URL 无效');if(urls.has(u.href))throw Error('第 '+(i+2)+' 行 URL 重复');urls.add(u.href);return{id:id('AST'),name:r[0],url:u.href,group:r[2]||'默认分组',owner:r[3]||'',tags:r[4]||'',authorized:false,archived:false,org:selectedOrg||'默认组织',createdAt:new Date().toISOString()}});await saveEditor('导入 '+incoming.length+' 个网站',()=>S.assets.push(...incoming))})}

function selectAllEvents(value){$$('input[name=eventSelection]').forEach(x=>x.checked=value)}
function batchEvents(){let ids=$$('input[name=eventSelection]:checked').map(x=>x.value);if(!ids.length){toast('请先勾选事件');return}openModal('批量研判与处理 · '+ids.length+' 条',select('judgment','研判结果',['有效','无效'],'有效')+select('status','处理状态',['待处理','处理中','已处理'],'待处理')+area('note','共同处理依据 *','','required maxlength="2000"')+formActions(),async f=>{let note=f.get('note').trim();if(!note)throw Error('请填写处理依据');await saveEditor('批量处理 '+ids.length+' 条事件',()=>S.events.filter(e=>ids.includes(e.id)).forEach(e=>{e.judgment=f.get('judgment');e.status=e.judgment==='无效'?'误报':f.get('status');e.history.push({time:new Date().toISOString(),status:e.status+' / '+e.judgment,note})}))})}
function importEvents(){openModal('批量导入事件',notice('UTF-8 CSV，表头：网站URL,类型,等级,描述。先建立匹配的网站资产，最多 500 条。类型使用 HTTP、DNS、篡改等标准名称。导入来源明确标记为手工录入。')+'<input id="eventCSV" type="file" accept=".csv">'+formActions('校验并导入'),async()=>{let f=$('#eventCSV').files[0];if(!f||f.size>1000000)throw Error('请选择 1MB 以内的 CSV');let rows=parseCSV(await f.text());if(rows.length<2||rows.length>501||rows[0].join(',')!=='网站URL,类型,等级,描述')throw Error('表头或行数无效');let time=new Date().toISOString(),incoming=rows.slice(1).map((r,i)=>{let a=S.assets.find(a=>new URL(a.url).href===new URL(r[0]).href);if(!a||!TYPES.includes(r[1])||!LEVELS.includes(r[2])||!r[3]?.trim())throw Error('第 '+(i+2)+' 行资产、类型、等级或描述无效');return{id:id('EV'),assetId:a.id,name:a.name,type:r[1],level:r[2],desc:r[3],source:'手工录入',judgment:'未研判',status:'待研判',createdAt:time,lastSeen:time,count:1,history:[]}});await saveEditor('导入 '+incoming.length+' 个事件',()=>S.events.unshift(...incoming))})}

// Close dialogs when a drill-down link changes the underlying route.
window.addEventListener('hashchange',()=>{if($('#modal').open)closeModal()});


// Persist sidebar section preferences independently of organization selection.
function sidebarPreferences(){try{return JSON.parse(localStorage.getItem('sitewatch-nav-sections')||'{}')}catch{return {}}}
function renderSidebar(page){const prefs=sidebarPreferences();return NAV.map((g,i)=>{const active=g[1].some(([key])=>page===key||(page==='asset'&&key==='assets')||(page==='event'&&key==='events'));const open=Object.prototype.hasOwnProperty.call(prefs,g[0])?prefs[g[0]]:active;return `<section class="nav-section"><button class="group-toggle ${active?'contains-active':''}" aria-expanded="${open}" aria-controls="nav-group-${i}" onclick="toggleSidebarGroup(${i})"><span class="nav-group-title">${uiIcon(['overview','assets','shield','flag','bell','sliders'][i])}${g[0]}</span><span class="nav-chevron" aria-hidden="true">${uiIcon('chevron')}</span></button><div class="nav-children" id="nav-group-${i}" ${open?'':'hidden'}>${g[1].map(([key,ico,text])=>`<a href="#${key}" class="${page===key||(page==='asset'&&key==='assets')||(page==='event'&&key==='events')?'active':''}" ${page===key?'aria-current="page"':''}><span class="ico">${uiIcon(ico)}</span>${text}</a>`).join('')}</div></section>`}).join('')}
function toggleSidebarGroup(index){const title=NAV[index][0],button=document.querySelector(`[aria-controls="nav-group-${index}"]`),open=button.getAttribute('aria-expanded')!=='true',prefs=sidebarPreferences();prefs[title]=open;localStorage.setItem('sitewatch-nav-sections',JSON.stringify(prefs));button.setAttribute('aria-expanded',String(open));document.querySelector('#nav-group-'+index).hidden=!open}

let INTEGRATIONS={nodes:[],channels:{}};
async function loadIntegrations(){try{INTEGRATIONS=await api('/api/integrations')}catch(e){toast(e.message)}}
function taskEditorFields(t){
 const profiles=INTEGRATIONS.collectionProfiles||[],profileOptions=[['','无需登录（公开页面）'],...profiles.map(p=>[p.id,(p.name||p.id)+' · '+p.origin])];
 if(t.profileId&&!profiles.some(p=>p.id===t.profileId))profileOptions.push([t.profileId,'原有登录会话（配置暂不可用）']);
 return `<div class="task-editor" onchange="updateTaskEditor()">
 <section class="task-form-section">
  <div class="task-section-title">${uiIcon('clock')}<div><h3>监测什么，多久检查一次</h3><p>选择网站和监测内容，设置执行计划。</p></div></div>
  <div class="formgrid">${field('name','任务名称 *',t.name,'text','required maxlength="100" placeholder="例如：门户网站日常巡检"')}${select('assetId','监测网站 *',orgAssets().filter(a=>!a.archived||a.id===t.assetId).map(a=>[a.id,a.name+' · '+a.url]),t.assetId)}${field('interval','每隔多少分钟检查',t.interval,'number','min="1" max="10080" step="1" required')}${select('scope','检查范围',[['首页','仅首页'],['全站','站内页面（沿链接发现）']],t.scope)}</div>
  <fieldset class="task-type-picker"><legend>监测内容 *</legend>${checks('types',TYPES,t.types)}</fieldset>
  <p class="task-field-hint" id="taskCoverageHint"></p>
 </section>
 <section class="task-form-section">
  <div class="task-section-title">${uiIcon('globe')}<div><h3>页面与访问</h3><p>普通网站使用默认方式；需要登录时选择已配置的会话。</p></div></div>
  <div class="formgrid">${select('renderMode','页面方式',[['static','普通页面（静态采集）'],['dynamic','动态页面（浏览器渲染）']],t.renderMode||'static')}${select('profileId','是否需要登录',profileOptions,t.profileId||'')}</div>
  <p class="task-field-hint" id="taskSessionHint"></p>
  <details class="task-login-help"><summary>需要登录的网站怎么配置？</summary><ol><li>用监测专用账号登录目标网站，取得有效的 Cookie 或访问令牌。</li><li>管理员在“系统与审计 → 节点与发送通道”配置对应站点的登录会话。</li><li>在上方选择该会话，并将监测网站设为登录后的页面地址。</li></ol><p class="task-field-hint">当前支持复用登录态，不会自动填写账号密码、处理验证码或续期。会话过期后需更新；不配置会话只能检查公开页面或登录页。</p></details>
 </section>
 <details class="task-advanced"><summary>高级设置 <span>采集上限、超时、规则与重试，通常无需调整</span></summary>
  <div class="task-advanced-body">
   <details><summary>执行与告警</summary><div class="formgrid">${field('timeout','单页超时（秒）',Math.min(t.timeout,30),'number','min="1" max="30" step="1" required')}${field('failures','连续异常多少次后告警',t.failures,'number','min="1" max="20" step="1" required')}${select('protocol','网络协议',['IPv4','IPv6'],t.protocol)}${select('node','探测节点',[['本机','本机'],...(INTEGRATIONS.nodes||[]).filter(n=>n.enabled).map(n=>[n.id,n.id+' · '+n.region])],t.node||'本机')}${select('ruleId','事件研判规则',[['','默认人工研判'],...S.rules.map(r=>[r.id,r.name])],t.ruleId)}</div></details>
   ${advancedTaskFields(t)}
   ${reliabilityFields(t)}
   <div data-task-render="dynamic">${dynamicFields(t)}</div>
   <div data-task-type="敏感词"><details><summary>敏感词库</summary>${checks('wordlistIds',S.wordlists.map(w=>[w.id,w.name]),t.wordlistIds)}</details>${sensitiveFields(t)}</div>
   <div data-task-type="暗链"><details><summary>外链与暗链规则</summary>${area('whiteDomains','可信外链域名（每行一个，支持 *.example.com）',t.whiteDomains)}${area('darkLinkKeywords','暗链可疑词（留空使用内置规则词）',t.darkLinkKeywords||'')}${notice('普通外链仅记录；隐藏链接与可疑词组合，或命中恶意域名 / URL 指标才告警。隐藏导航菜单进入待复核，不会访问外链目标。')}</details></div>
   <details><summary>不检查的页面</summary>${area('exclude','排除 URL（每行一个 URL 片段或 * 通配符）',t.exclude)}</details>
  </div>
 </details>
 <div class="task-form-footer">${toggle('enabled','启用定期监测',t.enabled)}<p class="task-field-hint">保存后先运行一次，才会启动后续周期调度。</p>${formActions('保存任务')}</div>
 </div>`;
}

function updateTaskEditor(){
 const form=$('#editor');if(!form?.querySelector('.task-editor'))return;
 const get=name=>form.querySelector(`[name="${name}"]`)?.value||'';
 const types=Array.from(form.querySelectorAll('[name="types"]:checked'),el=>el.value),complete=get('crawlMode')==='complete';
 form.querySelectorAll('[data-task-type]').forEach(el=>{el.hidden=!types.includes(el.dataset.taskType)});
 form.querySelectorAll('[data-task-render]').forEach(el=>{el.hidden=el.dataset.taskRender!==get('renderMode')});
 form.querySelectorAll('[data-task-crawl]').forEach(el=>{el.hidden=el.dataset.taskCrawl!==get('crawlMode')});
 const setLabel=(name,text)=>{const el=form.querySelector(`[name="${name}"]`);if(el)el.parentElement.firstChild.textContent=text};
 setLabel('maxPages',complete?'每批采集页数（1—100）':'每次最多采集页数（1—100）');
 setLabel('crawlBudget',complete?'每批采集时限（秒）':'每次采集时限（秒）');
 const hint=form.querySelector('#taskCoverageHint');
 hint.textContent=get('scope')==='全站'?(complete?`沿站内链接分批采集，最多 ${get('completeMaxPages')} 页、${get('completeMaxDepth')} 层，受 ${get('completeTimeout')} 秒作业保护时限约束。`:`沿站内链接发现页面，每次最多 ${get('maxPages')} 页、${get('maxDepth')} 层，采集时限 ${get('crawlBudget')} 秒。可在高级设置调整。`):'仅检查网站入口页面。需要检查站内内容时，请选择“站内页面”。';
 const session=form.querySelector('#taskSessionHint'),profile=(INTEGRATIONS.collectionProfiles||[]).find(p=>p.id===get('profileId'));
 session.classList.remove('task-hint-warn');
 if(!get('profileId'))session.textContent='公开页面无需配置。需要检查登录后内容时，请选择有效的登录会话。';
 else if(!profile){session.textContent='原有会话配置暂不可用，请联系管理员确认后再运行。';session.classList.add('task-hint-warn')}
 else{
  let matches=false;try{matches=new URL(asset(get('assetId')).url).origin===new URL(profile.origin).origin}catch{}
  session.textContent=matches?'将使用所选会话访问此网站。会话过期后需更新，不会自动续期。':'此会话与监测网站的协议、域名或端口不匹配，请选择对应会话或调整网站地址。';
  session.classList.toggle('task-hint-warn',!matches);
 }
}

function advancedTaskFields(t){return `<details><summary>站内采集与覆盖</summary><div class="formgrid">${select('crawlMode','完成策略',[['bounded','快速巡检（每次限制页数和时间）'],['complete','分批深入采集（直到队列处理完或达到上限）']],t.crawlMode||'bounded')}<div data-task-crawl="complete">${field('completeMaxPages','完整采集：总页数保护上限（1—1000）',t.completeMaxPages||1000,'number','min="1" max="1000" required')}</div><div data-task-crawl="complete">${field('completeMaxDepth','完整采集：链接深度保护（0—20）',t.completeMaxDepth??20,'number','min="0" max="20" required')}</div><div data-task-crawl="complete">${field('completeTimeout','完整采集：作业保护时限（秒，60—86400）',t.completeTimeout||7200,'number','min="60" max="86400" required')}</div>${field('maxPages','每次最多采集页数（1—100）',t.maxPages||20,'number','min="1" max="100" required')}<div data-task-crawl="bounded">${field('maxDepth','链接最大深度（0—5）',t.maxDepth??2,'number','min="0" max="5" required')}</div>${field('crawlBudget','每次采集时限（秒）',t.crawlBudget||120,'number','min="10" max="300" required')}</div>${toggle('discoverSitemap','全站模式：从 robots.txt 和 sitemap 发现页面',t.discoverSitemap??true)}${toggle('respectRobots','全站模式：遵守 robots.txt 的访问限制',t.respectRobots??true)}${toggle('includeFrames','全站模式：采集同源 iframe 页面',t.includeFrames??true)}${toggle('includeHashRoutes','采集 #/、#!/ 路由（仅动态模式）',t.includeHashRoutes||false)}${toggle('stripTracking','移除 utm_*、gclid、fbclid 参数，减少重复页面',t.stripTracking??true)}${area('seedUrls','额外入口（最多 30 条，同源 URL 或 /路径）',t.seedUrls||'')}${area('sitemapUrls','自定义 sitemap（最多 8 条，同源；留空尝试 /sitemap.xml）',t.sitemapUrls||'')}${notice('完整采集需选择全站范围和本机节点；每批结束自动继续，逐页保存进度，服务重启或自动重试后续采。以执行作业中心查看进度或取消。保护上限、排除项、访问失败和未发现页面仍会如实显示；不会把不可达页面标为成功。最多读取 8 个站点地图、发现 1000 个地址。会话密钥在“系统与审计 → 节点与发送通道”配置，只用于匹配的站点源。PDF、图片 OCR 和自动登录交互尚未包含。')}</details><div data-task-type="挂马"><details><summary>挂马与脚本分析</summary>${toggle('deepMalware','启用外部脚本及一层静态依赖分析（选择挂马类型后生效）',t.deepMalware??true)}<div class="formgrid">${field('scriptLimit','脚本采集上限（1—30）',t.scriptLimit||15,'number','min="1" max="30" required')}${field('scriptBudget','脚本分析预算（秒，仍受总预算限制）',t.scriptBudget||30,'number','min="1" max="120" required')}</div>${area('resourceDomains','允许采集的第三方脚本域名（每行一个，支持 *.example.com）',t.resourceDomains||'')}${area('malwareIndicators','恶意资源指标：完整域名或 URL（每行一个）',t.malwareIndicators||'')}${area('malwareHashes','恶意脚本 SHA-256（每行一个 64 位哈希）',t.malwareHashes||'')}${notice('分析内联/外部脚本、编码执行、常量 Base64、隐藏 iframe、恶意资源与哈希。保留规则、上下文、来源与哈希；分值表示规则强度，不是恶意概率。不会执行解码载荷，也不等于杀毒或沙箱判定。')}</details></div><div data-task-type="仿冒钓鱼"><details><summary>品牌仿冒与钓鱼发现</summary>${area('brandKeywords','品牌关键词（每行一个）',t.brandKeywords||'')}${area('trustedDomains','品牌信任域名（每行一个，支持 *.example.com）',t.trustedDomains||'')}${area('phishingCandidates','待分析的候选网址（每行一个，最多 20 条）',t.phishingCandidates||'')}${field('similarityThreshold','正文相似度阈值（0.5—1）',t.similarityThreshold??.85,'number','min="0.5" max="1" step="0.01" required')}${toggle('discoverPhishing','生成易混淆域名并检查 DNS（本机节点）',t.discoverPhishing||false)}${toggle('certificateDiscovery','补充 crt.sh 公开透明证书线索（需启用域名发现）',t.certificateDiscovery||false)}<div class="formgrid">${field('brandDomain','受保护域名（如 example.com；留空使用资产主机）',t.brandDomain||'')}${field('discoveryLimit','每次候选域名上限（1—40）',t.discoveryLimit||20,'number','min="1" max="40" required')}${field('discoveryBudget','DNS 发现预算（秒）',t.discoveryBudget||10,'number','min="1" max="30" required')}</div>${area('discoverySuffixes','补充候选后缀（每行一个，如 com、cn、net）',t.discoverySuffixes||'')}${notice('按字符遗漏、交换、重复、易混淆替换和后缀生成有限候选；可选 crt.sh 公开证书查询，服务限流或超时会明确标记。DNS 已解析不等于钓鱼。发现列表可加入任务后分析品牌、表单和正文相似度，不会自动打开新发现的站点。')}</details></div>`}

function notificationSecretField(name,label,saved,type='password') {
  return field(name,label,'',type,`autocomplete="off" maxlength="4096" placeholder="${saved.includes(name)?'已保存，留空保留':'请输入'+label}"`);
}
function editNotificationChannel(name) {
  if(currentUser?.role !== 'admin') return;
  const config = INTEGRATIONS.channels?.[name] || {};
  const {settings={},saved=[]} = config;
  let fields = '';
  let help = '';
  if(name === '邮件') {
    const ssl = settings.ssl !== false;
    fields = `<div class="formgrid">${field('host','SMTP 服务器',settings.host,'text','maxlength="253" placeholder="smtp.example.com"')}${field('port','端口',settings.port??(ssl?465:587),'number','min="1" max="65535" required')}${select('ssl','加密方式',[['ssl','SSL/TLS'],['starttls','STARTTLS']],ssl?'ssl':'starttls')}${field('from','发件邮箱',settings.from,'email')}${field('username','SMTP 账号',settings.username)}</div>${notificationSecretField('password','SMTP 密码或授权码',saved)}${saved.includes('password')?toggle('clearSecret','清除已保存的授权码',false):''}`;
    help = '使用邮箱服务商提供的 SMTP 服务器、端口及授权码。收件邮箱在联系人组配置。';
  } else if(name === '飞书' || name === '企业微信') {
    fields = notificationSecretField('webhook','群机器人 Webhook',saved,'password');
    if(name === '飞书') fields += notificationSecretField('secret','签名密钥（可选）',saved) + (saved.includes('secret')?toggle('clearSecret','清除已保存的签名密钥',false):'');
    help = name === '飞书' ? '在飞书群添加自定义机器人，复制 Webhook。若机器人开启签名校验，请填写签名密钥。' : '在企业微信群添加群机器人，复制机器人的 Webhook。';
  } else if(name === '短信') {
    fields = notificationSecretField('gateway','短信网关地址',saved) + notificationSecretField('token','访问令牌',saved) + field('templateId','模板 ID（可选）',settings.templateId);
    help = '填写已有短信网关的接口参数，手机号在联系人组配置。';
  } else return;
  openModal('配置'+name,`<div class="notify-editor">${notice(help)}${fields}${toggle('enabled','启用'+name,config.enabled??true)}</div>${formActions('保存配置')}`,async form => {
    const data = Object.fromEntries(form);
    delete data.clearSecret;
    data.enabled = form.has('enabled');
    if(name === '邮件') {data.ssl = data.ssl === 'ssl';data.port = Number(data.port);}
    for(const key of ['host','from','username','webhook','gateway','templateId']) if(key in data) data[key] = data[key].trim();
    INTEGRATIONS = await api('/api/notification-channels/save',{channel:name,settings:data,clearSecret:form.has('clearSecret')});
    closeModal();
    await refresh();
    toast('渠道配置已保存');
  });
  if(name === '邮件') {
    const form = $('#editor');
    form.elements.ssl.addEventListener('change',() => {
      if(['465','587'].includes(form.elements.port.value)) form.elements.port.value = form.elements.ssl.value === 'ssl' ? 465 : 587;
    });
  }
}
function testNotificationChannel(name) {
  if(currentUser?.role !== 'admin' || channelStatus(name) !== '已启用') return;
  const recipient = name === '邮件' ? field('recipient','测试收件邮箱','','email','required') :
    name === '短信' ? field('recipient','测试手机号','','tel','required maxlength="21"') : '';
  const destination = recipient ? '下方填写的收件地址' : '已配置的群聊';
  openModal('测试'+name,`<div class="notify-editor">${notice(`将向${destination}发送一条「观域」测试消息。`)}${recipient}<div id="notification-test-result" class="notify-test-result" role="status" hidden></div></div>${formActions('发送测试')}`,async form => {
    const element = $('#notification-test-result');
    element.hidden = false;
    element.textContent = '正在发送…';
    try {
      const result = await api('/api/notification-channels/test',{channel:name,recipient:form.get('recipient')?.trim()||''});
      element.textContent = result.receipt + '，请到目标邮箱或群聊确认收件。';
      await refresh();
    } catch(error) {
      element.hidden = true;
      await refresh();
      throw error;
    }
  });
}
async function editIntegrations(){await loadIntegrations();openModal('高级集成配置',notice('用于维护远程节点和站点会话。此表单替换节点与站点会话。通知渠道可从「通知与交付 → 通知渠道」单独配置。')+panel('当前配置摘要',`<pre class="evidence">${esc(JSON.stringify(INTEGRATIONS,null,2))}</pre>`)+area('config','完整 JSON 配置',JSON.stringify({nodes:[],collectionProfiles:[]},null,2),'required style="min-height:260px"')+notice('配置样例见安装目录 INTEGRATIONS.md。密钥保存在本机，配置摘要仅显示是否已保存。')+formActions('替换并保存'),async f=>{await api('/api/integrations',JSON.parse(f.get('config')));closeModal();await loadIntegrations();toast('配置已保存')})}

async function bootAuth(){try{const status=await api('/api/auth/status');currentUser=status.user;if(currentUser?.role==='admin')await loadIntegrations();if(!currentUser){showLogin(status.setupRequired);return}document.querySelector('.header-right').insertAdjacentHTML('beforeend',`<span id="accountControls">${esc(currentUser.name)} · ${esc({admin:'管理员',operator:'操作员',viewer:'只读用户'}[currentUser.role])} ${currentUser.role==='admin'?'<button class="icon" onclick="manageAccounts()">账号管理</button>':''}<button class="icon" onclick="logoutAccount()">退出</button></span>`);S=await api('/api/state');await loadJobs();decodeRoute()}catch(e){$('#view').textContent=e.message}}
function loginIllustration(){
 return `<div class="login-art" aria-hidden="true">
   <div class="login-radar"><div class="login-radar-scan"></div></div>
   <div class="login-orbit">
     <span class="login-satellite satellite-assets"><span>${uiIcon('globe')}</span></span>
     <span class="login-satellite satellite-risk"><span>${uiIcon('target')}</span></span>
     <span class="login-satellite satellite-evidence"><span>${uiIcon('file')}</span></span>
   </div>
   <div class="login-shield-shadow"></div>
   <div class="login-art-shield"><span class="login-shield-face"><span class="login-shield-check"></span></span></div>
 </div>`;
}
function showLogin(setup){
 document.body.classList.add('auth-screen');
 document.title=(setup?'创建首位管理员':'登录工作空间')+' · 观域';
 const submitLabel=setup?'创建并进入工作空间':'登录';
 $('#view').innerHTML=`<div class="login-shell">
   <section class="login-story" aria-labelledby="login-story-title">
     <div class="login-brand"><span class="brand-emblem" aria-hidden="true"></span><b class="brand-hanzi">观域</b><span class="brand-wordmark" lang="en">SITEWATCH</span></div>
     <div class="login-story-inner">
       <h2 id="login-story-title">看见网站全貌<br><em>让安全持续在线</em></h2>
       <p>在同一个工作空间监测网站、研判风险、追溯证据。</p>
       ${loginIllustration()}
       <ul class="login-capabilities">
         <li>${uiIcon('globe')}资产监测</li><li>${uiIcon('target')}风险研判</li><li>${uiIcon('file')}证据留存</li>
       </ul>
     </div>
   </section>
   <section class="login-entry" aria-labelledby="login-title">
     <div class="login-card">
       <span class="login-lock">${uiIcon('lock')}</span>
       <h1 id="login-title">${setup?'创建首位管理员':'登录工作空间'}</h1>
       ${setup?'<p class="login-intro">首次使用观域，请先设置管理员账号。</p>':''}
       <form id="loginForm" method="post">
         <div class="login-field">
           <label for="loginName">账号</label>
           <div class="login-field-control"><span class="login-field-icon">${uiIcon('people')}</span><input id="loginName" name="name" required maxlength="64" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="请输入账号"></div>
         </div>
         <div class="login-field">
           <label for="loginPassword">密码</label>
           <div class="login-field-control"><span class="login-field-icon">${uiIcon('lock')}</span><input id="loginPassword" name="password" type="password" required minlength="12" maxlength="256" autocomplete="${setup?'new-password':'current-password'}" placeholder="${setup?'至少 12 个字符':'请输入密码'}">
             <button type="button" class="login-password-toggle" aria-label="显示密码" aria-pressed="false" aria-controls="loginPassword" onclick="toggleLoginPassword(this)"><span class="login-eye-open">${uiIcon('eye')}</span><span class="login-eye-closed">${uiIcon('eyeOff')}</span></button>
           </div>
         </div>
         <p id="loginError" class="login-error" role="alert"></p>
         <button type="submit" class="login-submit"><span class="login-submit-label">${submitLabel}</span><span class="login-submit-arrow">${uiIcon('arrow')}</span></button>
       </form>
       <div class="login-card-note">${uiIcon('shield')}${setup?'账号信息保存在当前本地服务':'仅限已授权账号访问'}</div>
     </div>
     <p class="login-edition">观域 · 本地独立版</p>
   </section>
 </div>`;
 const form=$('#loginForm'),error=$('#loginError');
 const submit=form.querySelector('button[type="submit"]'),label=submit.querySelector('.login-submit-label');
 form.onsubmit=async event=>{
  event.preventDefault();
  if(submit.disabled)return;
  submit.disabled=true;
  label.textContent=setup?'正在创建…':'正在登录…';
  error.textContent='';
  try{
   await api(setup?'/api/auth/setup':'/api/auth/login',Object.fromEntries(new FormData(form)));
   location.reload();
  }catch(ex){
   error.textContent=ex.message;
  }finally{
   submit.disabled=false;
   label.textContent=submitLabel;
  }
 };
}
function toggleLoginPassword(button){
 const input=$('#loginPassword'),visible=input.type==='password';
 input.type=visible?'text':'password';
 button.setAttribute('aria-label',visible?'隐藏密码':'显示密码');
 button.setAttribute('aria-pressed',String(visible));
}
async function logoutAccount(){await api('/api/auth/logout',{});location.reload()}
async function manageAccounts(){
 if(currentUser?.role!=='admin')return;
 try{
  const users=await api('/api/users');
  const actions=btn('网站授权与配额',"closeModal();route('quotas')")+btn('新增账号','editAccount()',true);
  const rows=users.map(user=>`<tr><td>${esc(user.name)}</td><td>${esc(accountRoleLabels[user.role])}</td><td>${user.enabled?'启用':'停用'}</td><td>${link('编辑',`editAccount(${JSON.stringify(user.id)})`)}</td></tr>`);
  openModal('账号与权限',notice('管理员管理账号和网站分配。操作员在授权范围内执行监测和处理事件，只读用户在授权范围内查看数据。')+table(['账号','角色','状态','操作'],rows)+`<div class="actions">${actions}</div>`);
 }catch(error){toast(error.message);}
}
async function editAccount(accountId){
 if(currentUser?.role!=='admin')return;
 try{
  const users=await api('/api/users');
  const account=accountId?users.find(user=>user.id===accountId):{role:'operator',enabled:1};
  if(!account)throw Error('账号不存在');
  const password=accountId?'placeholder="留空保留原密码"':'required placeholder="至少 12 个字符"';
  const body=field('name','账号',account.name||'','text','required maxlength="64"')
   +field('password','密码','','password',`minlength="12" maxlength="256" autocomplete="new-password" ${password}`)
   +select('role','角色',Object.entries(accountRoleLabels),account.role)
   +toggle('enabled','启用账号',Boolean(account.enabled))
   +notice('网站分配请在「网站授权与配额」中维护。保存账号后，该账号需要重新登录。')+formActions();
  openModal(accountId?'编辑账号':'新增账号',body,async form=>{
   await api('/api/users',{id:accountId,name:form.get('name'),password:form.get('password'),role:form.get('role'),enabled:form.has('enabled')});
   closeModal();
   if(accountId===currentUser.id)location.reload();
   else await manageAccounts();
  });
 }catch(error){toast(error.message);}
}
function visualEvidence(r){let e=r.evidence;if(!e.screenshot)return notice('截图未采集：'+(e.screenshotError||'此为历史记录；运行新的篡改监测任务后采集。'),'warn');return `<h3>页面视觉证据</h3><p>采集时间：${fmt(e.screenshotTime)} · 固定视口 1440 × 1000，仅首页可见区域。${e.screenshotSource?'截图来源：'+esc(e.screenshotSource)+'。':'静态模式截图与正文独立请求，动态内容可能产生差异。'}</p><div class="split">${e.previousScreenshot?`<div><h4>人工确认基线</h4><img style="width:100%" src="/api/evidence/${e.previousScreenshot}"></div>`:''}<div><h4>本次截图</h4><img style="width:100%" src="/api/evidence/${e.screenshot}"></div></div>${e.previousScreenshot?`<button class="btn" onclick="drawVisualDiff('${r.id}')">生成像素差异高亮</button><div id="visualDiff"></div>`:notice('尚无截图基线，请审核本次截图后确认。')} ${currentUser?.role!=='viewer'?btn('确认本次截图为视觉基线',`saveVisualBaseline('${r.id}')`):''}`}
async function saveVisualBaseline(key){try{await api('/api/visual-baseline',{recordId:key});closeModal();await refresh();toast('截图基线已更新；后续记录将保留对比引用')}catch(e){toast(e.message)}}
async function drawVisualDiff(key){try{let e=getById('records',key).evidence;const load=name=>new Promise((resolve,reject)=>{let im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(Error('截图读取失败'));im.src='/api/evidence/'+name});let [a,b]=await Promise.all([load(e.previousScreenshot),load(e.screenshot)]);if(a.width!==b.width||a.height!==b.height)throw Error('截图尺寸不同，不能进行像素对比');let c=document.createElement('canvas');c.width=a.width;c.height=a.height;let ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(a,0,0);let old=ctx.getImageData(0,0,c.width,c.height);ctx.drawImage(b,0,0);let image=ctx.getImageData(0,0,c.width,c.height),n=0;for(let i=0;i<image.data.length;i+=4){let changed=Math.max(...[0,1,2].map(k=>Math.abs(old.data[i+k]-image.data[i+k])))>30;if(changed){n++;image.data[i]=255;image.data[i+1]=40;image.data[i+2]=100}else{image.data[i+3]=70}}ctx.putImageData(image,0,0);c.style.width='100%';let target=$('#visualDiff');target.innerHTML=`<p>变化像素 ${(n/(c.width*c.height)*100).toFixed(2)}%，红色为差异（通道容差 30）。动画、时间及广告变化也会被标记，需人工研判。</p>`;target.append(c)}catch(e){toast(e.message)}}


function actionAllowed(fn){if(!currentUser||currentUser.role==='admin')return true;const action=fn.trim().match(/^([A-Za-z]+)/)?.[1]||'';const config=/^(edit|toggleTask|archiveAsset|bindPolicy|createOrganization|delete|remove|copyWord|import|saveWord|reset|clear)/.test(action);if(currentUser.role==='viewer'&&/^(editVulnScan|retestVuln|stopVulnSchedule)/.test(action))return false;if(config&&!(['editReport','editVulnScan'].includes(action)&&currentUser.role==='operator'))return false;if(currentUser.role==='viewer'&&/^(run|confirmRun|checkBrowserRuntime|cancelJob|retryJob|processEvent|batch|setBaseline|saveVisualBaseline|mark|readAll)/.test(action))return false;return true}


function darkLinkEvidence(r){const d=r.evidence?.darkLinks;if(!d)return '';const rows=items=>table(['目标 / 出现次数','最强证据所在页面','判定原因 / 位置'],items.map(x=>{const e=x.strongest||{};return `<tr><td class="url-cell">${esc(x.url)}<small>${x.count} 次出现 · ${x.pageCount} 页 · 规则分 ${x.score}</small></td><td class="url-cell">${esc(e.page)}<small>链接文字：${esc(e.text||'无文字')}</small><small>${esc(e.source||'')}</small></td><td>${esc((e.reasons||[]).join('；')||'无可疑规则，仅记录外链')}<small>${esc(e.selector||'')}</small><details><summary>查看 HTML 片段与来源页面</summary><pre class="evidence">${esc(e.snippet||'')}</pre><pre class="evidence">${esc((x.pages||[]).join('\n'))}</pre></details></td></tr>`}));return `<section class="darklink-evidence"><h3>外链分类与判定证据</h3>${notice(d.ruleDescription)}<p>去重外链 ${d.externalCount} 个 / 出现 ${d.occurrences} 次 · 疑似暗链 ${d.alertCount} · 待复核 ${d.reviewCount} · 普通外链 ${d.ordinaryCount}</p><h4>疑似暗链（触发告警，需人工确认）</h4>${rows(d.alerts||[])}<details ${(d.reviewCount&&!d.alertCount)?'open':''}><summary>待复核外链（不单独触发异常） · ${d.reviewCount}</summary>${rows(d.review||[])}</details><details><summary>普通外链（不告警） · ${d.ordinaryCount}</summary>${rows(d.ordinary||[])}</details>${d.truncated?notice('链接或证据达到保存上限，请结合覆盖情况复核。','warn'):''}${notice(d.notice)}</section>`}
function coverageEvidence(r){const c=r.evidence?.coverage;if(!c)return '';return `<details class="coverage-evidence" ${r.type==='HTTP'?'open':''}><summary><b>页面覆盖与采集边界</b> · 已采集 ${c.visited??0} / 已发现 ${c.discovered??0}<small>${c.stopReasons?.length?'存在覆盖缺口，展开查看':'展开查看来源和页面明细'}</small></summary><div class="coverage-body">${c.crawlMode==='complete'?notice('完整采集 · 已执行 '+(c.batches||1)+' 批'+(c.resumed?' · 已从保存进度继续':'')+' · '+(c.scopeFinished?'地址队列已处理完（失败页仍需复核）':'仍有未完成地址')):''}<div class="coverage-counters">${[['已发现',c.discovered],['已采集',c.visited],['成功',c.succeeded],['失败',c.failed],['待采集',c.pending],['robots 禁止',c.robotsDenied],['不支持文档',c.unsupportedDocuments]].map(([label,value])=>`<div><strong>${value??0}</strong><span>${label}</span></div>`).join('')}</div><p class="muted">${esc(c.mode)} · ${Object.entries(c.sources||{}).map(([key,value])=>esc(key)+' '+value).join(' / ')}</p>${c.stopReasons?.length?notice('未完整覆盖：'+c.stopReasons.join('；'),'warn'):notice('本次已访问允许范围内已发现的地址；不代表网站不存在其他页面。')}${c.pendingUrls?.length?`<details><summary>未采集地址（最多展示 50 条）</summary><pre class="evidence">${esc(c.pendingUrls.join('\n'))}</pre></details>`:''}${c.discoveryErrors?.length?`<details><summary>发现源失败</summary><pre class="evidence">${esc(JSON.stringify(c.discoveryErrors,null,2))}</pre></details>`:''}${r.evidence.pages?.length?`<details><summary>已采集页面与来源</summary>${table(['页面','状态','发现来源'],r.evidence.pages.map(p=>`<tr><td class="url-cell">${esc(p.url)}</td><td>${p.statusCode||'失败'}</td><td>${esc((p.sources||[]).join(' / '))}</td></tr>`))}</details>`:''}</div></details>`}
function riskEvidence(r){const e=r.evidence||{},groups=e.hits||[],findings=groups.flatMap(group=>(group.hits||[]).map(hit=>({...hit,page:hit.page||group.url})));let content=`<h3>规则证据 <span class="tag">最高规则分值 ${Number(e.riskScore)||0} / 100</span></h3>`+notice((e.analysisMode||'规则命中仅供研判。')+(e.evidenceTruncated?'；证据超过 500 条，优先保存高分规则。':''));if(findings.length>150)content+=notice('此处展示前 150 条；可导出本次已保存的完整证据。')+btn('导出证据 JSON',`downloadRiskEvidence('${r.id}')`);content+=findings.length?table(['规则 / 分值','页面 / 资源','上下文与证据'],findings.slice(0,150).map(h=>`<tr><td><b>${esc(h.rule)}</b><small>${esc(h.ruleId||'')} · ${Number(h.score)||0}</small></td><td class="url-cell">${esc(h.page)}${h.resource?'<small>'+esc(h.resource)+'</small>':''}</td><td><pre class="evidence compact">${esc(h.context||h.sha256||JSON.stringify(Object.fromEntries(Object.entries(h).filter(([k])=>!['rule','ruleId','page','resource','score','severity'].includes(k)))))}</pre></td></tr>`)):notice('本次未命中已配置规则；是否完整采集请同时查看覆盖与失败信息。');
if(e.scriptAnalysis){let scripts=e.scriptAnalysis;content+=`<h3>外部脚本分析</h3><p>${esc(scripts.scope||'')} · 失败 ${scripts.scriptErrors||0} 条${scripts.truncated?' · 达到采集边界':''}</p>`+table(['脚本 / 来源','SHA-256','结果'],(scripts.scripts||[]).map(x=>`<tr><td class="url-cell">${esc(x.url)}<small>${esc(x.page)}</small></td><td class="url-cell">${esc(x.sha256||'—')}</td><td>${x.error?esc(x.error):'规则命中 '+x.findings+' 项 · '+x.bytes+' 字节'}</td></tr>`));if(scripts.skippedScripts?.length)content+=`<details><summary>未采集的第三方脚本（${scripts.skippedScripts.length} 条）</summary><pre class="evidence">${esc(scripts.skippedScripts.map(x=>x.url+' · '+x.reason).join('\n'))}</pre></details>`}
if(e.discovery){const d=e.discovery;content+=`<h3>易混淆域名发现</h3>${notice(d.notice||'DNS 发现候选待研判。')}${d.certificateSearch?.enabled?notice('透明证书线索：'+d.certificateSearch.status+(d.certificateSearch.error?' · '+d.certificateSearch.error:''),d.certificateSearch.error?'warn':''):''}`+table(['候选域名 / 变体','DNS 状态 / 地址','页面分析'],(d.candidates||[]).map(x=>`<tr><td>${esc(x.domain)}<small>${esc(x.reason)} · ${esc(x.source||'易混淆域名 + DNS')}</small></td><td>${esc(x.status)}<small>${esc((x.addresses||[]).join(', '))}</small></td><td>未访问页面${currentUser?.role==='admin'&&x.status==='已解析'?'<small>'+btn('加入任务候选',`addPhishingCandidate('${r.id}',${JSON.stringify(x.domain)})`)+'</small>':''}</td></tr>`))}
if(e.inspectedCandidates?.length)content+=`<h3>已分析候选页面</h3>`+table(['候选网址','标题','状态'],e.inspectedCandidates.map(x=>`<tr><td class="url-cell">${esc(x.url)}</td><td>${esc(x.title)}</td><td>HTTP ${x.statusCode}</td></tr>`));
if(e.failures?.length)content+=`<h3>失败请求</h3><pre class="evidence">${esc(JSON.stringify(e.failures,null,2))}</pre>`;return content}
async function addPhishingCandidate(recordId,domain){try{if(currentUser?.role!=='admin')throw Error('需要管理员权限');const r=getById('records',recordId),t=getById('tasks',r.taskId);if(!t)throw Error('关联任务已不存在');const candidate=r.evidence?.discovery?.candidates?.find(x=>x.domain===domain&&x.status==='已解析');if(!candidate)throw Error('候选不存在');const entries=(t.phishingCandidates||'').split('\n').filter(Boolean);if(entries.includes(candidate.url)){toast('此候选已在任务中');return}if(entries.length>=20)throw Error('任务候选最多 20 条，请先整理');await mutate('加入仿冒候选：'+domain,()=>{t.phishingCandidates=[...entries,candidate.url].join('\n')});toast('已加入任务候选；下次运行任务时才会访问该站点')}catch(e){toast(e.message)}}
function downloadRiskEvidence(key){const r=getById('records',key);if(r)download('evidence-'+r.id+'.json',JSON.stringify(r,null,2),'application/json')}

function ipv6View(){let tasks=orgTasks().filter(t=>t.protocol==='IPv6'),records=orgRecords().filter(r=>r.protocol==='IPv6');return heading('IPv6 专项监测','强制 IPv6 建连，独立保存监测记录与内容 / DNS 基线。',btn('新建 IPv6 任务',"editTask(null,'',false,'IPv6')",true))+notice('HTTP / TLS 不回退 IPv4；证据保留实际连接 IP 和地址族。DNS / PING 按 IPv6 解析；本机没有 IPv6 路由时将明确失败。浏览器渲染与截图暂不支持强制 IPv6。')+panel('专项任务',taskTable(tasks))+panel('最近 IPv6 检测',recordTable(records.slice(0,20)),link('全部 IPv6 记录',"route('records',{protocol:'IPv6'})"))}
function dynamicFields(t){let o=t.renderOptions||{};return `<details><summary>动态页面等待与懒加载</summary><div class="formgrid">${select('renderReadiness','就绪判断',[['dom','DOM 稳定（适合有轮询的页面）'],['network','DOM + 网络稳定（较严格）']],o.readiness||'dom')}${field('renderSelector','等待可见元素（CSS / Playwright 选择器，可留空）',o.waitSelector||'','text','maxlength="300"')}${field('renderWaitMs','DOM 加载后额外等待（毫秒）',o.waitMs??1000,'number','min="0" max="5000" required')}${field('renderStableMs','DOM 稳定窗口（毫秒）',o.stableMs??600,'number','min="200" max="2000" required')}${field('renderScrollSteps','懒加载滚动上限（0关闭，最多15次）',o.scrollSteps??4,'number','min="0" max="15" required')}${field('renderScrollWaitMs','每次滚动等待（毫秒）',o.scrollWaitMs??300,'number','min="100" max="1000" required')}</div>${toggle('renderBlockMedia','跳过视频 / 音频资源，保留图片与脚本',o.blockMedia??true)}${notice('仅动态模式生效。一次任务复用隔离浏览器；每个地址使用新页面。等待、滚动和截图共用单页超时预算。不会自动点击按钮、提交表单或绕过登录；无限滚动和超时会标记覆盖边界。动态篡改截图与 DOM 来自同一次页面采集。')}</details>`}
async function checkBrowserRuntime(){openModal('动态渲染环境检查',notice('正在尝试启动隔离浏览器，最多等待15秒；不会连接你的 Chrome 登录会话。'));try{const r=await api('/api/runtime/browser',{});openModal('动态渲染环境检查',notice(r.ok?'浏览器可用 · '+r.version:r.message,r.ok?'':'warn')+(r.detail?'<details><summary>技术诊断</summary><pre class="evidence">'+esc(r.detail)+'</pre></details>':'')+btn('关闭','closeModal()'))}catch(e){openModal('动态渲染环境检查',notice(e.message,'warn'))}}
function dynamicEvidence(r){const pages=(r.evidence?.pages||[]).filter(p=>p.renderDiagnostics);if(!pages.length)return '';return `<details open><summary>动态渲染诊断 · ${pages.length} 页</summary>${table(['页面','就绪与网络','懒加载 / 耗时','异常与边界'],pages.map(p=>{let d=p.renderDiagnostics;return `<tr><td class="url-cell">${esc(p.url)}</td><td>${badge(p.renderComplete?'完整就绪':'部分完成')}<small>DOM ${d.domStable?'稳定':'未稳定'} · 元素 ${d.selectorReady?'就绪':'未就绪'} · 网络 ${d.networkSettled?'稳定':'仍有活动'}</small></td><td>滚动 ${d.scrolls} 次<small>${d.durationMs} ms · ${d.scrollComplete?'已到达页面底部 / 未启用':'达到边界'}</small></td><td>${esc((d.warnings||[]).join('；')||'无就绪警告')}<small>脚本错误 ${p.consoleErrors?.length||0} · 请求失败 ${p.requestFailures?.length||0}</small></td></tr>`}))}</details>`}
function reliabilityFields(t){return `<details><summary>执行可靠性与重试</summary><div class="formgrid">${field('maxRetries','采集失败重试次数（0—5）',t.maxRetries??2,'number','min="0" max="5" required')}${field('retryDelay','首次重试等待（秒，指数退避）',t.retryDelay??5,'number','min="1" max="300" required')}${field('jobTimeout','整个作业硬超时（秒）',t.jobTimeout??360,'number','min="10" max="900" required')}</div>${notice('SQLite 持久化排队，两个并发执行槽；同一任务不重复执行。采集失败可重试，风险异常不重试。支持取消及服务重启恢复；服务关闭时不会监测。')}</details>`}
function sensitiveFields(t){return `<details><summary>敏感词高级检测</summary>${[['nfkc','统一全半角与兼容字符'],['ignoreCase','忽略大小写'],['ignoreInvisible','忽略零宽等不可见字符'],['stripSeparators','忽略空格与标点分隔（可能增加误报）']].map(([k,label])=>toggle('word_'+k,label,t.wordOptions?.[k]||false)).join('')}${area('wordAliases','显式变体 / 谐音别名（每行：变体=>已绑定词库中的原词）',t.wordAliases||'')}${area('wordWhitelist','短语白名单（仅忽略完整落在短语内的命中）',t.wordWhitelist||'')}${area('wordExcludeUrls','敏感词检测排除 URL（不影响其他检测）',t.wordExcludeUrls||'')}${notice('默认保留精确匹配。高级模式保留原文位置与上下文；谐音和繁简变体须配置别名，不是自动语义识别。')}</details>`}
async function loadJobs(){JOBS=await api('/api/jobs');clearTimeout(jobPoll);if(JOBS.some(j=>['queued','running','retrying'].includes(j.status)))jobPoll=setTimeout(async()=>{try{await loadJobs();if(!$('#modal')?.open){S=await api('/api/state');render()}}catch(e){toast(e.message)}},2000)}
const JOB_LABEL={queued:'排队中',running:'执行中',retrying:'等待重试',succeeded:'成功',failed:'失败',cancelled:'已取消'};
function jobsView(p={}){
 const rows=JOBS.filter(job=>{
  if(p.id&&job.id!==p.id)return false;
  if(!selectedOrg)return true;
  if(job.kind==='probe')return orgTasks().some(task=>String(task.id)===job.ref);
  if(job.kind==='vulnerability')return Boolean(vulnScanInScope(job.ref));
  return orgReports().some(report=>report.id===job.result_id);
 });
 return heading('执行作业中心','持久化排队、失败重试、取消与重启恢复。最多展示最近 200 个作业。',btn('刷新','refresh()'))+
  (p.id?link('查看全部作业',"route('jobs')"):'')+panel('',pagination(rows,items=>table(
   ['作业 / 发起者','类型 / 关联','状态 / 阶段','次数 / 时间','结果与操作'],items.map(jobRow))));
}
function jobRow(job){
 const scan=job.kind==='vulnerability'?vulnScanInScope(job.ref):null;
 const taskName=(job.kind==='vulnerability'?scan?.name:S.tasks.find(task=>String(task.id)===job.ref)?.name)||job.ref;
 const jobId=JSON.stringify(job.id);
 const kind=job.kind==='probe'?'网站监测':job.kind==='vulnerability'?'Web 漏洞检测':'报告生成';
 const lastTime=job.status==='retrying'?'重试 '+fmt(job.due*1000):job.finished?'结束 '+fmt(job.finished*1000):'启动 '+fmt(job.started*1000);
 let result='';
 if(job.kind==='probe')result=link('监测记录',`route('records',${JSON.stringify({taskId:job.ref,jobId:job.id})})`);
 else if(job.kind==='vulnerability')result=link('网站漏洞',`route('vulnerabilities',${JSON.stringify(scan?{assetId:scan.assetId}:{})})`);
 else if(job.result_id)result=link('报告下载',"route('downloads')");
 let operation='';
 if(currentUser?.role!=='viewer'){
  if(['queued','running','retrying'].includes(job.status))operation=link('取消',`cancelJob(${jobId})`);
  else if(['failed','cancelled'].includes(job.status)&&!scan?.deletedAt)operation=link('重新提交',`retryJob(${jobId})`);
 }
 return `<tr><td>${esc(job.id)}<small>${esc(job.owner)}</small></td>
  <td>${kind}<small>${esc(taskName)}${scan?.deletedAt?' · 任务已删除':''}</small></td>
  <td>${badge(JOB_LABEL[job.status]||job.status)}<small>${esc(job.phase)}</small>${job.error?`<small class="error">${esc(job.error)}</small>`:''}</td>
  <td>${job.attempts} / ${job.max_attempts}<small>提交 ${fmt(job.created*1000)}</small><small>${lastTime}</small>${job.recoveries?`<small>重启恢复 ${job.recoveries} 次</small>`:''}</td>
  <td><div class="vuln-row-actions">${result}${operation}</div></td></tr>`;
}
async function cancelJob(jobId){try{await api('/api/jobs/cancel',{jobId});await refresh();toast('取消请求已提交')}catch(e){toast(e.message)}}
async function retryJob(jobId){try{let r=await api('/api/jobs/retry',{jobId});await refresh();route('jobs',{id:r.jobId})}catch(e){toast(e.message)}}
function sensitiveEvidence(r){let e=r.evidence||{};return `<h3>敏感词原文证据</h3><p>词库 ${e.dictionarySize??0} 条 · 命中 ${e.distinctWords??0} 个词 · ${e.totalOccurrences??0} 次 · 白名单忽略 ${e.suppressedOccurrences??0} 次 · 排除 ${e.excludedPages??0} 页</p>${e.scanTruncated?notice('达到扫描上限，命中数量为下限，请缩小采集范围。','warn'):''}${e.unboundAliases?.length?notice('部分别名未绑定到所选词库：'+e.unboundAliases.join('、'),'warn'):''}${table(['标准词 / 次数','原文命中','页面与上下文'],(e.hits||[]).map(h=>`<tr><td>${esc(h.word)}<small>${h.count} 次</small></td><td>${esc(h.matchedText||h.word)}<small>${h.start!=null?'位置 '+h.start+'—'+h.end:'精确匹配'}</small></td><td class="url-cell">${esc(h.url)}<pre class="evidence compact">${esc(h.context)}</pre></td></tr>`))}`}



function configureWordEditing(){if(currentUser?.role!=='admin')return;openModal('预置词库编辑设置',notice('开启后可直接修改或停用预置词条，关联任务下次运行自动使用修改后的词库。关闭编辑不会撤销已保存的修改。停用可随时恢复，不改动历史检测记录。')+toggle('enabled','允许管理员编辑预置词库',Boolean(S.wordTemplateEditing))+formActions(),async f=>{await saveEditor('调整预置词库编辑开关',()=>{S.wordTemplateEditing=f.has('enabled')})})}
async function toggleWordEntry(key,index){const w=getById('wordlists',key);if(!w||currentUser?.role!=='admin'||(w.isTemplate&&!S.wordTemplateEditing))return;const word=w.words[index];if(!word)return;try{await mutate('切换词条启停：'+word,()=>{const disabled=new Set(w.disabledWords||[]);if(disabled.has(word))disabled.delete(word);else disabled.add(word);w.disabledWords=[...disabled];w.updatedAt=new Date().toISOString()});toast('已保存，后续监测生效')}catch(e){toast(e.message)}}

function vulnRows(){return (S.vulnerabilities||[]).filter(x=>asset(x.assetId))}
const VULN_STATUSES=['待确认','已确认','修复中','待复测','已修复','误报'];
const VULN_LEVELS=['严重','高危','中危','低危','信息'];
const openVulnSites=new Map();

function vulnScanInScope(scanId){
 return (S.vulnerabilityScans||[]).find(scan=>scan.id===scanId&&asset(scan.assetId));
}

function vulnerabilitiesView(p={}){
 const sites=orgAssets();
 const matchesSite=row=>!p.assetId||String(row.assetId)===String(p.assetId);
 const findings=vulnRows().filter(matchesSite);
 const scans=(S.vulnerabilityScans||[]).filter(scan=>!scan.deletedAt&&asset(scan.assetId)&&matchesSite(scan));
 const showTasks=p.tab==='tasks';
 const params=new URLSearchParams(p);
 params.delete('tab');
 const findingsHref='#vulnerabilities'+(params.size?'?'+params.toString():'');
 params.set('tab','tasks');
 const tasksHref='#vulnerabilities?'+params.toString();
 const tabs=`<nav class="vuln-tabs" aria-label="漏洞检测页面">
  <a href="${esc(findingsHref)}"${showTasks?'':' aria-current="page"'}>网站漏洞</a>
  <a href="${esc(tasksHref)}"${showTasks?' aria-current="page"':''}>扫描任务 <span>${scans.length}</span></a>
 </nav>`;
 const siteOptions=sites.map(a=>`<option value="${esc(a.id)}"${String(a.id)===p.assetId?' selected':''}>${esc(a.name)} · ${esc(a.url)}</option>`).join('');
 const hiddenSite=p.assetId&&!sites.some(a=>String(a.id)===p.assetId)
  ?`<option value="${esc(p.assetId)}" selected>所选网站不在当前范围</option>`:'';
 const queryControls=showTasks
  ?`<input type="hidden" name="tab" value="tasks"><input type="hidden" name="q" value="${esc(p.q||'')}"><input type="hidden" name="status" value="${esc(p.status||'')}">`
  :`<input type="search" name="q" aria-label="搜索漏洞" value="${esc(p.q||'')}" placeholder="漏洞名称、网址或 CVE">
    <select name="status" aria-label="漏洞状态" onchange="filtersChanged()">${options(VULN_STATUSES,p.status,'全部状态')}</select><button class="btn">查询</button>`;
 const filters=`<form id="filters" class="toolbar vuln-filters" onsubmit="event.preventDefault();filtersChanged()">
  <select name="assetId" aria-label="筛选网站" onchange="filtersChanged()"><option value="">全部网站</option>${hiddenSite}${siteOptions}</select>${queryControls}
 </form>`;
 const highRisk=findings.filter(row=>['严重','高危'].includes(row.severity)&&!['误报','已修复'].includes(row.status)).length;
 const metrics=[['风险候选',findings.length],['未关闭高危 / 严重',highRisk],['待复测',findings.filter(row=>row.status==='待复测').length],['已修复',findings.filter(row=>row.status==='已修复').length]];
 const stats=`<div class="stats">${metrics.map(([label,total])=>`<div class="stat">${label}<strong>${total}</strong></div>`).join('')}</div>`;
 return heading('Web 漏洞检测','按网站查看漏洞、整改进度和扫描任务。',btn('检查扫描环境','vulnRuntime()')+btn('新建扫描',`editVulnScan(${JSON.stringify(p.assetId||'')})`,true))+
  (showTasks?'':stats+notice('检测结果为待确认的风险候选，请结合证据研判。'))+panel('',`<div class="vuln-workspace">${tabs}${filters}${showTasks?vulnTaskList(scans):vulnSiteList(findings,p)}</div>`);
}

function vulnSiteList(findings,p){
 const query=(p.q||'').trim().toLowerCase();
 const groups=new Map();
 const byRecent=(a,b)=>(Date.parse(b.lastSeen)||0)-(Date.parse(a.lastSeen)||0);
 let matchCount=0;
 for(const row of findings){
  const site=asset(row.assetId);
  const cves=Array.isArray(row.cve)?row.cve.join(' '):row.cve;
  if(p.status&&row.status!==p.status)continue;
  if(query&&![row.title,row.url,cves,site.name,site.url].join(' ').toLowerCase().includes(query))continue;
  const key=String(site.id);
  if(!groups.has(key))groups.set(key,{site,findings:[]});
  groups.get(key).findings.push(row);
  matchCount++;
 }
 if(!groups.size)return `<div class="empty">${p.assetId||p.q||p.status?'当前筛选条件下没有漏洞记录。':'当前范围内暂无漏洞记录。'}</div>`;
 for(const group of groups.values())group.findings.sort(byRecent);
 const ordered=[...groups.values()].sort((a,b)=>byRecent(a.findings[0],b.findings[0]));
 return `<p class="vuln-results-count">${p.q||p.status?'筛选结果 · ':''}${ordered.length} 个网站 · ${matchCount} 条漏洞记录</p>`+
  pagination(ordered,items=>`<div class="vuln-site-list">${items.map(group=>vulnSiteCard(group,p)).join('')}</div>`,'个网站');
}

function vulnSiteCard({site,findings},p){
 const key=String(site.id);
 const opened=openVulnSites.get(key)??Boolean(p.assetId);
 const counts=new Map();
 for(const row of findings){
  const level=row.severity||'未分级';
  counts.set(level,(counts.get(level)||0)+1);
 }
 const levels=[...new Set([...VULN_LEVELS,...counts.keys()])];
 const tags=levels.filter(level=>counts.has(level)).map(level=>badge(`${level} ${counts.get(level)}`)).join('');
 return `<details class="vuln-site" data-site="${esc(key)}" ontoggle="if(this.isConnected)openVulnSites.set(this.dataset.site,this.open)"${opened?' open':''}>
  <summary class="vuln-site-summary">
   <span class="vuln-site-marker" aria-hidden="true"></span>
   <span class="vuln-site-identity"><strong>${esc(site.name)}</strong><small>${esc(site.url)}</small></span>
   <span class="vuln-site-metrics"><strong>${findings.length} 条</strong><span class="vuln-levels">${tags}</span></span>
   <span class="vuln-site-recent"><small>最近发现</small>${fmt(findings[0].lastSeen)}</span>
   <span class="vuln-site-chevron" aria-hidden="true"></span>
  </summary>
  <div class="vuln-site-body vuln-table-scroll">${table(['漏洞 / 受影响地址','等级 / 状态','最近发现','操作'],findings.map(vulnFindingRow))}</div>
 </details>`;
}

function vulnFindingRow(row){
 const scan=vulnScanInScope(row.scanId);
 const detail=`vulnDetail(${JSON.stringify(row.id)})`;
 const retest=scan&&!scan.deletedAt?link('复测原任务',`retestVuln(${JSON.stringify(scan.id)})`):'';
 return `<tr><td class="vuln-item-name">${link(row.title,detail)}<small>${esc(row.url)}</small></td>
  <td>${badge(row.severity||'未分级')} ${badge(row.status||'—')}</td><td>${fmt(row.lastSeen)}</td>
  <td><div class="vuln-row-actions">${link('详情与整改',detail)}${retest}</div></td></tr>`;
}

function vulnTaskList(scans){
 if(!scans.length)return '<div class="empty">当前范围内暂无扫描任务。</div>';
 return pagination(scans,items=>`<div class="vuln-table-scroll">${table(['任务 / 网站','引擎 / 覆盖','执行计划','上次执行','操作'],items.map(scan=>{
  const scanId=JSON.stringify(scan.id);
  const site=asset(scan.assetId);
  const remove=currentUser?.role==='admin'?`<button type="button" class="link vuln-delete" onclick="${esc(`deleteVulnScan(${scanId})`)}">删除</button>`:'';
  const job=scan.lastJobId?link('查看作业',`route('jobs',{id:${JSON.stringify(scan.lastJobId)}})`):'';
  const schedule=scan.intervalDays?`每 ${esc(scan.intervalDays)} 天<small>下次 ${fmt(scan.nextRun?scan.nextRun*1000:null)}</small>`:'手动执行';
  return `<tr><td class="vuln-item-name"><strong>${esc(scan.name)}</strong><small>${esc(site.name)} · ${esc(site.url)}</small></td>
   <td>${esc(scan.config?.engine||'—')}<small>${esc(scan.coverage||'尚未完成')}</small></td>
   <td>${schedule}${scan.scheduleError?`<small class="error">${esc(scan.scheduleError)}</small>`:''}</td><td>${fmt(scan.lastRun)}</td>
   <td><div class="vuln-row-actions">${link('执行 / 复测',`retestVuln(${scanId})`)}${scan.intervalDays?link('停用周期',`stopVulnSchedule(${scanId})`):''}${job}${remove}</div></td></tr>`;
 }))}</div>`,'个任务');
}

function deleteVulnScan(scanId){
 const scan=vulnScanInScope(scanId);
 if(!scan||scan.deletedAt||currentUser?.role!=='admin')return;
 openModal('删除扫描任务',`<div class="detailgrid">${kv('任务名称',esc(scan.name))}${kv('关联网站',esc(asset(scan.assetId)?.name))}</div>
  ${notice('删除后将停止此任务的周期执行和复测，历史作业、漏洞处理记录及已生成的报告仍可查阅。','warn')}
  <div class="actions"><button type="button" class="btn" onclick="closeModal()" autofocus>取消</button><button type="submit" class="btn vuln-confirm-delete">确认删除</button></div>`,async()=>{
   await api('/api/vulnerability/delete',{scanId});
   closeModal();
   await refresh();
   toast('扫描任务已删除');
  });
}
async function vulnRuntime(){try{let r=await api('/api/vulnerability/runtime');openModal('漏洞检测环境',`<div class="detailgrid">${kv('基础配置检查','可使用')}${kv('Nuclei 引擎',r.nuclei?'已检测到':'未安装 / 未配置')}${kv('审核模板',r.templates.length+' 个')}</div>`+notice(r.message)+`<p>安装和模板配置见项目中的 WEB-VULNERABILITY.md。</p>`)}catch(e){toast(e.message)}}
async function editVulnScan(assetId=''){try{let r=await api('/api/vulnerability/runtime');openModal('新建 Web 漏洞扫描',field('name','扫描任务名称','Web 安全检查')+select('assetId','扫描网站',orgAssets().filter(a=>a.authorized&&!a.archived).map(a=>[a.id,a.name]),assetId)+select('intervalDays','扫描周期',[[0,'仅执行一次'],[1,'每天'],[7,'每 7 天'],[30,'每 30 天']],0)+select('engine','检测方式',[['baseline','基础 Web 配置检查'],...(r.nuclei&&r.templates.length?[['nuclei','Nuclei 审核模板']]:[])],'baseline')+`<div class="formgrid">${field('rate','每秒请求上限',2,'number','min="1" max="5" required')}${field('timeout','总时限（秒）',300,'number','min="30" max="1800" required')}</div><label class="field">Nuclei 检测模板（仅该引擎使用）</label>`+checks('templateIds',r.templates.map(t=>[t.id,t.name]),[])+notice('仅扫描选定的已授权网站。基础检查只请求入口页面；Nuclei 限制并发、关闭跳转和外带。未安装引擎时仍可使用基础检查。')+formActions('加入扫描队列'),async f=>{let result=await api('/api/vulnerability/scan',{name:f.get('name'),intervalDays:Number(f.get('intervalDays')),assetId:asset(f.get('assetId'))?.id,engine:f.get('engine'),rate:Number(f.get('rate')),timeout:Number(f.get('timeout')),templateIds:values(f,'templateIds')});closeModal();await refresh();route('jobs',{id:result.jobId})})}catch(e){toast(e.message)}}
async function stopVulnSchedule(scanId){try{await api('/api/vulnerability/schedule',{scanId,intervalDays:0});await refresh();toast('周期扫描已停用')}catch(e){toast(e.message)}}
async function retestVuln(scanId){try{let r=await api('/api/vulnerability/retest',{scanId});await refresh();route('jobs',{id:r.jobId});toast('复测已加入队列')}catch(e){toast(e.message)}}
function vulnDetail(key){let x=vulnRows().find(x=>x.id===key);if(!x)return;openModal('漏洞详情与整改',`<div class="detailgrid">${kv('漏洞名称',esc(x.title))}${kv('等级 / 状态',badge(x.severity)+' '+badge(x.status))}${kv('关联网站',assetButton(x.assetId))}${kv('受影响地址',esc(x.url))}${kv('分类',esc(x.category))}${kv('CVE / CWE',esc([...(Array.isArray(x.cve)?x.cve:[]),...(Array.isArray(x.cwe)?x.cwe:[])].join(' / ')||'—'))}</div><h3>检测说明</h3><p>${esc(x.description)}</p><h3>修复建议</h3><p>${esc(x.remediation)}</p><h3>证据摘要</h3><pre class="vuln-evidence">${esc(JSON.stringify(x.evidence||{},null,2))}</pre><h3>处理记录</h3>${(x.history||[]).map(h=>`<p>${fmt(h.time)} · ${esc(h.status)} · ${esc(h.note)}</p>`).join('')}`+(currentUser?.role==='viewer'?'':select('status','处理状态',VULN_STATUSES,x.status)+area('note','处理说明 / 复测证据','','required maxlength="1000"')+toggle('verified','已人工复测，并在说明中记录验证结果和证据',false)+formActions('保存处理记录')),currentUser?.role==='viewer'?null:async f=>{await api('/api/vulnerability/status',{id:key,status:f.get('status'),note:f.get('note'),verified:f.has('verified')});closeModal();await refresh()})}

bootAuth();

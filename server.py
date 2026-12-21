#!/usr/bin/env python3
"""SiteWatch authenticated local workspace; Python 3.9+, no third-party packages."""
import argparse, csv, datetime as dt, hashlib, html, io, ipaddress, json, re, socket, sqlite3, ssl, threading, time, urllib.error, urllib.parse, urllib.request, uuid
from collections import Counter
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
ROOT=Path(__file__).resolve().parent
DB=ROOT/'data'/'sitewatch.db'
LOCK=threading.RLock()
RUNNING=set()
NOTIFICATION_TEST=threading.BoundedSemaphore(1)
import sys
sys.path.insert(0,str(ROOT))
import engine, integrations, auth, jobqueue, reporting, access, crawlcheckpoint, vulnerability
import signal
from http.cookies import SimpleCookie
import subprocess, shutil, os
TYPES=['HTTP','PING','DNS','篡改','挂马','敏感词','暗链','仿冒钓鱼','证书']
SUPPORTED=set(TYPES)
def task_words(state,task):
    words=[]
    for lib in state['wordlists']:
        if lib['id'] in task.get('wordlistIds',[]):
            disabled=set(lib.get('disabledWords',[]));words.extend(word for word in lib['words'] if word not in disabled)
    return words

def now(): return dt.datetime.now(dt.timezone.utc).isoformat()
def uid(prefix): return prefix+'-'+uuid.uuid4().hex[:10]
def connect():
    DB.parent.mkdir(exist_ok=True)
    c=sqlite3.connect(str(DB));c.execute('CREATE TABLE IF NOT EXISTS state(id INTEGER PRIMARY KEY CHECK(id=1),body TEXT NOT NULL)');return c

def normalize(s):
    s=s or {'assets':[],'tasks':[],'events':[],'audit':[]}
    defaults={'vulnerabilityRuns':[],'vulnerabilities':[],'vulnerabilityScans':[],'records':[],'rules':[],'wordlists':[],'notifyPolicies':[],'templates':[],'contacts':[],'messages':[],'reports':[],'reportPlans':[],'exports':[],'baselines':{},'revision':0,'schemaVersion':4,'wordTemplateEditing':False}
    for k,v in defaults.items(): s.setdefault(k,v)
    for a in s['assets']:
        a.setdefault('org','默认组织');a.setdefault('tags','');a.setdefault('authorized',False);a.setdefault('createdAt',now());a.setdefault('archived',False)
    for e in s['events']:
        e['type']={'HTTP 可用性':'HTTP','页面变化':'篡改','证书到期':'证书'}.get(e.get('type'),e.get('type'))
        e.setdefault('assetId',next((a['id'] for a in s['assets'] if a['name']==e.get('name')),None));e.setdefault('source','演示');e.setdefault('createdAt',now());e.setdefault('history',[]);e.setdefault('count',1);e.setdefault('judgment','未研判');e.setdefault('lastSeen',e['createdAt'])
    for t in s['tasks']:
        t['id']=str(t['id'])
        t.setdefault('scope','首页');t.setdefault('protocol','IPv4');t.setdefault('failures',3);t.setdefault('timeout',10);t.setdefault('interval',5);t.setdefault('enabled',False);t.setdefault('nextRun',None);t.setdefault('exclude','');t.setdefault('whiteDomains','');t.setdefault('wordlistIds',[]);t.setdefault('ruleId','');t.setdefault('policyId','');t.setdefault('node','本机');t.setdefault('failCounts',{});t.setdefault('monitorStarted',False)
    template_file=ROOT/'data'/'open-source-word-templates.json'
    if template_file.exists():
        existing={w['id'] for w in s['wordlists']}
        s['wordlists'].extend(w for w in json.loads(template_file.read_text()) if w['id'] not in existing)
    s.setdefault('quotas',[{'type':t,'limit':100,'warning':80} for t in TYPES])
    if not s['templates']:
        s['templates']=[{'id':'tpl-default','name':'默认事件通知','channel':'站内','body':'【{{level}}】{{asset}} 发生 {{type}}，状态：{{status}}。详情：{{description}}'}]
    return s

def read():
    with connect() as c: row=c.execute('SELECT body FROM state WHERE id=1').fetchone()
    return normalize(json.loads(row[0]) if row else None)
def write(s):
    s['revision']=s.get('revision',0)+1
    with connect() as c:c.execute('INSERT INTO state VALUES(1,?) ON CONFLICT(id) DO UPDATE SET body=excluded.body',(json.dumps(s,ensure_ascii=False),))
def audit(s,action):s['audit'].insert(0,{'time':now(),'action':action});s['audit']=s['audit'][:1000]
def validate_url(url):
    if not isinstance(url,str) or len(url)>4096:raise ValueError('URL 需要是最多 4096 字符的文本')
    u=urllib.parse.urlsplit(url)
    if u.scheme not in ('http','https') or not u.hostname or u.username or u.password:raise ValueError('需要不含凭据的 HTTP/HTTPS URL')
    return u

def validate(s):
    for k in ('assets','tasks','events','audit','rules','wordlists','notifyPolicies','templates','contacts','reportPlans','quotas'):
        if not isinstance(s.get(k),list):raise ValueError('缺少列表 '+k)
    ids=[a['id'] for a in s['assets']]
    if len(ids)!=len(set(map(str,ids))):raise ValueError('资产 ID 重复')
    for a in s['assets']:
        validate_url(a.get('url',''))
        if not a.get('name','').strip():raise ValueError('资产名称不能为空')
    for t in s['tasks']:
        if t.get('assetId') not in ids:raise ValueError('任务关联资产不存在')
        for k,lo,hi in [('interval',1,10080),('timeout',1,30),('failures',1,20)]:
            if not isinstance(t.get(k),int) or not lo<=t[k]<=hi:raise ValueError('任务参数无效：'+k)
        if not t.get('types') or any(x not in TYPES for x in t['types']):raise ValueError('检测类型无效')
        if t.get('protocol') not in ('IPv4','IPv6'):raise ValueError('协议无效')
        if t.get('node') not in ['本机']+[n['id'] for n in integrations.config().get('nodes',[])]:raise ValueError('节点未配置')
        if t.get('crawlMode','bounded') not in ('bounded','complete'):raise ValueError('采集完成策略无效')
        if t.get('crawlMode')=='complete' and (t.get('scope')!='全站' or t.get('node','本机')!='本机'):raise ValueError('完整采集模式需要全站范围与本机节点')
        for key,lo,hi in [('completeMaxPages',1,1000),('completeMaxDepth',0,20),('completeTimeout',60,86400)]:
            if key in t and (not isinstance(t[key],int) or isinstance(t[key],bool) or not lo<=t[key]<=hi):raise ValueError('完整采集参数无效：'+key)
        for k,lo,hi in [('maxPages',1,100),('maxDepth',0,5),('crawlBudget',10,300)]:
            if not isinstance(t.get(k,lo),int) or not lo<=t.get(k,lo)<=hi:raise ValueError('采集参数无效：'+k)
        profile=next((p for p in integrations.config().get('collectionProfiles',[]) if p['id']==t.get('profileId')),None)
        if t.get('profileId') and (not profile or engine.collection.origin(profile['origin'])!=engine.collection.origin(next(a['url'] for a in s['assets'] if a['id']==t['assetId']))):raise ValueError('会话配置不存在或与资产站点源不匹配')
        for key in ('darkLinkKeywords','seedUrls','sitemapUrls','resourceDomains','malwareHashes','malwareIndicators','brandKeywords','trustedDomains','phishingCandidates','brandDomain','discoverySuffixes','profileId'):
            if key in t and (not isinstance(t[key],str) or len(t[key])>50000):raise ValueError('文本参数无效：'+key)
        for key,lo,hi in [('maxRetries',0,5),('retryDelay',1,300),('jobTimeout',10,900)]:
            if key in t and (not isinstance(t[key],int) or isinstance(t[key],bool) or not lo<=t[key]<=hi):raise ValueError('作业参数无效：'+key)
        render_options=t.get('renderOptions',{})
        if not isinstance(render_options,dict) or any(k not in ('readiness','waitSelector','waitMs','stableMs','scrollSteps','scrollWaitMs','blockMedia') for k in render_options):raise ValueError('动态渲染配置无效')
        for key,lo,hi in [('waitMs',0,5000),('stableMs',200,2000),('scrollSteps',0,15),('scrollWaitMs',100,1000)]:
            if key in render_options and (not isinstance(render_options[key],int) or isinstance(render_options[key],bool) or not lo<=render_options[key]<=hi):raise ValueError('动态渲染参数无效：'+key)
        if render_options.get('readiness','dom') not in ('dom','network'):raise ValueError('动态等待策略无效')
        if not isinstance(render_options.get('waitSelector',''),str) or len(render_options.get('waitSelector',''))>300:raise ValueError('等待元素选择器过长或无效')
        if not isinstance(render_options.get('blockMedia',True),bool):raise ValueError('动态媒体开关无效')
        options=t.get('wordOptions',{})
        if not isinstance(options,dict) or any(k not in ('nfkc','ignoreCase','ignoreInvisible','stripSeparators') or not isinstance(v,bool) for k,v in options.items()):raise ValueError('敏感词归一化参数无效')
        for key,maximum in [('wordWhitelist',500),('wordAliases',500),('wordExcludeUrls',100)]:
            value=t.get(key,'')
            if not isinstance(value,str) or len(value)>100000 or len([x for x in value.splitlines() if x.strip()])>maximum or any(len(x)>1000 for x in value.splitlines()):raise ValueError('敏感词参数超出范围：'+key)
        if any('=>' not in x or not all(part.strip() for part in x.split('=>',1)) for x in t.get('wordAliases','').splitlines() if x.strip()):raise ValueError('别名格式为 变体=>已绑定的原词')
        if t.get('protocol')=='IPv6' and t.get('renderMode')=='dynamic':raise ValueError('专项 IPv6 请选择静态 HTTP，浏览器不能保证指定地址族')
        for key,lo,hi in [('scriptLimit',1,30),('scriptBudget',1,120),('discoveryLimit',1,40),('discoveryBudget',1,30)]:
            if key in t and (not isinstance(t[key],int) or isinstance(t[key],bool) or not lo<=t[key]<=hi):raise ValueError('检测预算无效：'+key)
        for key in ('deepMalware','discoverPhishing','discoverSitemap','respectRobots','includeFrames','includeHashRoutes','stripTracking','certificateDiscovery'):
            if key in t and not isinstance(t[key],bool):raise ValueError('开关参数无效：'+key)
        if any(key.startswith('_') for key in t):raise ValueError('任务含保留字段')
        if not isinstance(t.get('similarityThreshold',.85),(int,float)) or not .5<=t.get('similarityThreshold',.85)<=1:raise ValueError('正文相似度阈值须为 0.5～1')
        if t.get('certificateDiscovery') and not t.get('discoverPhishing'):raise ValueError('证书线索查询需要启用域名发现')
        if t.get('includeHashRoutes') and t.get('renderMode')!='dynamic':raise ValueError('Hash 路由采集需要动态浏览器渲染')
        asset_url=next(a['url'] for a in s['assets'] if a['id']==t['assetId'])
        for key,maximum in [('seedUrls',30),('sitemapUrls',8)]:
            entries=[x.strip() for x in (t.get(key) or '').splitlines() if x.strip()]
            if len(entries)>maximum:raise ValueError(key+' 超出条数限制')
            for entry in entries:
                target=engine.collection.normalized(entry,asset_url)
                if not target or engine.collection.origin(target)!=engine.collection.origin(asset_url):raise ValueError('额外入口和站点地图必须与资产同源')
        domain_pattern=r'(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*'
        for key in ('resourceDomains','trustedDomains','discoverySuffixes'):
            entries=[x.strip().lower() for x in (t.get(key) or '').splitlines() if x.strip()]
            if len(entries)>100 or any(not re.fullmatch(domain_pattern,x.removeprefix('*.')) or len(x.removeprefix('*.'))>253 or (key=='discoverySuffixes' and x.startswith('*.')) for x in entries):raise ValueError(key+' 需要有效域名，每行一条，最多 100 条')
        if t.get('brandDomain') and (len(t['brandDomain'])>253 or not re.fullmatch(domain_pattern,t['brandDomain'].lower())):raise ValueError('品牌域名格式无效')
        if any(not re.fullmatch(r'[0-9a-fA-F]{64}',x.strip()) for x in (t.get('malwareHashes') or '').splitlines() if x.strip()):raise ValueError('恶意脚本哈希须为 64 位 SHA-256')
        if len([x for x in (t.get('phishingCandidates') or '').splitlines() if x.strip()])>20:raise ValueError('仿冒候选地址最多 20 条')
        if t.get('renderMode','static') not in ('static','dynamic'):raise ValueError('渲染模式无效')
        if t.get('scope') not in ('首页','全站'):raise ValueError('采集范围无效')
        for candidate in t.get('phishingCandidates','').splitlines():
            if candidate.strip():validate_url(candidate.strip())
    for e in s['events']:
        if e.get('type') not in TYPES or e.get('status') not in ('待研判','待处理','处理中','已处理','误报','已恢复'):raise ValueError('事件类型或状态无效')
        if e.get('judgment') not in ('未研判','有效','无效'):raise ValueError('研判状态无效')
    if not isinstance(s.get('wordTemplateEditing',False),bool):raise ValueError('词库编辑开关无效')
    for w in s['wordlists']:
        if not isinstance(w.get('disabledWords',[]),list) or any(not isinstance(x,str) or x not in w['words'] for x in w.get('disabledWords',[])):raise ValueError('停用词条必须属于当前词库')
        if not isinstance(w.get('words'),list) or len(w['words'])>100000 or any(not isinstance(word,str) or not word or len(word)>500 for word in w['words']):raise ValueError('词库须为有效词条列表，最多 100000 条，每条最多 500 字符')
    for policy in s['notifyPolicies']:
        if 'channels' not in policy:
            continue  # Policies saved before multi-channel support.
        channels = policy['channels']
        if not isinstance(channels, list) or not channels or any(name not in ('站内', *integrations.CHANNEL_FIELDS) for name in channels) or len(set(channels)) != len(channels):
            raise ValueError('请选择有效的通知渠道')
    for q in s['quotas']:
        if not isinstance(q.get('limit'),int) or q['limit']<0:raise ValueError('配额上限无效')
    for p in s['reportPlans']:
        if p.get('period') not in ('daily','weekly','monthly'):raise ValueError('报告周期无效')
        reporting.validate(p)
    if len(json.dumps(s))>8_000_000:raise ValueError('数据过大')

def rendered_message(s,e,a,p):
    tpl=next((t for t in s['templates'] if t['id']==p.get('templateId')),s['templates'][0])
    vals={'level':e['level'],'asset':a['name'],'type':e['type'],'status':e['status'],'description':e['desc']}
    body=tpl['body']
    for k,v in vals.items():body=body.replace('{{'+k+'}}',str(v))
    return body

def notify(s,e,a,recovery=False):
    p=next((p for p in s['notifyPolicies'] if p['id']==a.get('policyId') and p.get('enabled')),None)
    if not p:return
    if p.get('types') and e['type'] not in p['types']:return
    if p.get('levels') and e['level'] not in p['levels']:return
    if recovery and not p.get('recovery'):return
    if p.get('judgedOnly') and e.get('judgment')!='有效':return
    hour=dt.datetime.now().hour
    start,end=p.get('startHour',0),p.get('endHour',24)
    inside=start<=hour<end if start<end else hour>=start or hour<end
    if start!=end and not inside:return
    sent = {
        integrations.canonical_channel(m.get('channel', '站内')) for m in s['messages']
        if m.get('eventId') == e['id'] and m.get('recovery', False) == recovery
    }
    for channel in integrations.policy_channels(p):
        if channel in sent:
            continue
        s['messages'].insert(0, {
            'id': uid('MSG'), 'eventId': e['id'], 'assetId': a['id'],
            'policyId': p['id'], 'channel': channel, 'body': rendered_message(s, e, a, p),
            'time': now(), 'status': '已送达站内' if channel == '站内' else '等待发送',
            'recovery': recovery, 'contactId': p.get('contactId', ''),
        })

def event_from(s,t,a,r):
    typ=r['type'];key=typ+'@'+r.get('node','本机');active=next((e for e in s['events'] if e.get('taskId')==t['id'] and e['type']==typ and e.get('node','本机')==r.get('node','本机') and e.get('source')=='本机检测' and e['status'] in ('待研判','待处理','处理中')),None)
    if r['result']=='异常':
        t['failCounts'][key]=t['failCounts'].get(key,0)+1
        if t['failCounts'][key]<t['failures']:return
        if not active:
            rule=next((x for x in s['rules'] if x['id']==t.get('ruleId') and x.get('enabled') and typ in x.get('types',[])),None)
            active={'id':uid('EV'),'assetId':a['id'],'taskId':t['id'],'name':a['name'],'type':typ,'level':rule.get('level','中危') if rule else ('高危' if typ=='HTTP' else '中危'),'desc':r['summary'],'status':'待研判','judgment':'未研判','createdAt':r['time'],'lastSeen':r['time'],'source':'本机检测','node':r.get('node','本机'),'count':0,'history':[],'recordIds':[]}
            if rule and rule.get('autoValid'):active['judgment']='有效';active['status']='待处理'
            s['events'].insert(0,active)
        active['count']+=1;active['lastSeen']=r['time'];active['desc']=r['summary'];active['recordIds']=(active.get('recordIds',[])+[r['id']])[-100:];r['eventId']=active['id'];notify(s,active,a)
    elif r['result']=='正常':
        t['failCounts'][key]=0
        if active:
            active['status']='已恢复';active['recoveredAt']=r['time'];active['history'].append({'time':r['time'],'status':'已恢复','note':'检测恢复正常，自动结束异常'});notify(s,active,a,True)

def fetch_page(url,timeout):
    req=urllib.request.Request(url,headers={'User-Agent':'SiteWatch-Local/0.3','Accept':'text/html,*/*;q=0.8'})
    try:
        opener=urllib.request.build_opener(urllib.request.ProxyHandler({}),urllib.request.HTTPSHandler(context=ssl.create_default_context()))
        with opener.open(req,timeout=timeout) as res:
            raw=res.read(1_000_001)
            if len(raw)>1_000_000:raise ValueError('响应超过 1MB 采集上限')
            ct=res.headers.get('Content-Type','');charset=res.headers.get_content_charset() or 'utf-8'
            return {'status':res.status,'url':res.geturl(),'contentType':ct,'body':raw.decode(charset,errors='replace'),'bytes':len(raw)}
    except urllib.error.HTTPError as e:return {'status':e.code,'url':url,'contentType':'','body':'','bytes':0}

class LimitedRedirect(urllib.request.HTTPRedirectHandler):pass

class TerminalJobError(ValueError):pass
class TransientJobError(RuntimeError):pass
class CancelledJobError(RuntimeError):pass

def queue():return jobqueue.Store(DB)
def task_spec(t):
    return hashlib.sha256(json.dumps({k:v for k,v in t.items() if k not in ('lastStatus','lastRun','nextRun','failCounts','monitorStarted','enabled')},sort_keys=True,ensure_ascii=False).encode()).hexdigest()
def baseline_key(t):return 'task:'+t['id']+':'+t.get('node','本机')+':'+t.get('protocol','IPv4')
def isolated_probe(payload,job_id):
    task=payload['task'];complete=task.get('crawlMode')=='complete'
    deadline=time.monotonic()+int(task.get('completeTimeout',7200) if complete else task.get('jobTimeout',360))
    if complete:payload['checkpointPath']=str(ROOT/'data'/'crawl-progress'/(job_id+'.sqlite'))
    last_progress=0
    proc=subprocess.Popen([sys.executable,str(ROOT/'probe-worker.py')],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,start_new_session=True)
    first=True
    try:
        while True:
            if queue().get(job_id)['cancel']:raise CancelledJobError('用户取消')
            if time.monotonic()>deadline:raise TransientJobError('完整采集达到作业保护时限，进度已保留，重试将继续' if complete else '作业超过硬超时上限，已终止执行进程')
            if complete and time.monotonic()-last_progress>2 and Path(payload['checkpointPath']).is_file():
                last_progress=time.monotonic();progress=crawlcheckpoint.Store(payload['checkpointPath']).summary()
                if progress:queue().phase(job_id,'完整采集 · 第 %s 批 · 已访问 %s / 已发现 %s · 待处理 %s'%(progress['batches'],progress['visited'],progress['discovered'],progress['pending']))
            try:
                output,error=proc.communicate(json.dumps(payload,ensure_ascii=False) if first else None,timeout=.5)
                if proc.returncode:raise TransientJobError('探测进程失败：'+error[-500:])
                if len(output)>8_000_000:raise TerminalJobError('探测结果超过 8MB，请缩小采集范围')
                return json.loads(output)
            except subprocess.TimeoutExpired:first=False
    finally:
        # A separate process group also contains renderer descendants.
        try:os.killpg(proc.pid,signal.SIGTERM)
        except ProcessLookupError:pass
        try:proc.communicate(timeout=2)
        except subprocess.TimeoutExpired:
            try:os.killpg(proc.pid,signal.SIGKILL)
            except ProcessLookupError:pass
            proc.communicate()

def execute_task(task_id,job_id=None):
    try:
        with LOCK:
            s=read();t=next(x for x in s['tasks'] if x['id']==task_id);a=next(x for x in s['assets'] if x['id']==t['assetId'])
            if job_id:
                job=queue().get(job_id,True);saved=job['payload']['task']
                if task_spec(t)!=task_spec(saved) or a['url']!=job['payload']['assetUrl']:raise TerminalJobError('排队期间策略或资产 URL 已修改，请重新运行')
                if a.get('archived') or not a.get('authorized'):raise TerminalJobError('资产已归档或监测授权已撤销')
                existing=next((r for r in s['records'] if r.get('jobId')==job_id),None)
                if existing:
                    if all(r['result']=='采集失败' for r in s['records'] if r.get('jobId')==job_id):raise TerminalJobError('已保存最终采集失败记录')
                    return existing['id']
            legacy=s['baselines'].get('task:'+t['id']+':'+t.get('node','本机'),s['baselines'].get(str(a['id'])) if t.get('scope')=='首页' and t.get('renderMode','static')=='static' else None) if t.get('protocol','IPv4')=='IPv4' else None
            baseline=s['baselines'].get(baseline_key(t),legacy);words=task_words(s,t);t['lastStatus']='执行中';write(s)
        profile=next((p for p in integrations.config().get('collectionProfiles',[]) if p['id']==t.get('profileId')),None)
        if t.get('profileId') and not profile:raise ValueError('采集会话配置已删除，请重新配置')
        if job_id:
            queue().phase(job_id,'采集、分析与证据生成')
            node=next((n for n in integrations.config().get('nodes',[]) if n['id']==t.get('node') and n.get('enabled',True)),None) if t.get('node','本机')!='本机' else None
            if t.get('node','本机')!='本机' and not node:raise TerminalJobError('节点不存在或已停用')
            results=isolated_probe({'task':t,'asset':a,'baseline':baseline,'words':words,'profile':profile,'node':node},job_id)
            job=queue().get(job_id)
            if t.get('crawlMode')=='complete' and any('浏览器环境不可用，已停止后续渲染' in r.get('evidence',{}).get('coverage',{}).get('stopReasons',[]) for r in results):raise TransientJobError('浏览器中断；保留采集进度，下次重试继续')
            if results and all(r['result']=='采集失败' for r in results) and job['attempts']<job['max_attempts']:raise TransientJobError('所有检测均采集失败，将按策略重试')
        else:
            if t.get('node','本机')=='本机':results=engine.checks(t,a,baseline,words,profile)
            else:
                node=next(n for n in integrations.config().get('nodes',[]) if n['id']==t['node'] and n.get('enabled',True))
                try:results=integrations.remote(node,t,a,baseline,words,profile)
                except Exception as ex:results=[dict(type=typ,node=t['node'],result='采集失败',summary='节点执行失败：'+str(ex)[:200],evidence={},time=now(),duration=0,protocol=t['protocol']) for typ in t['types']]
        for r in results:
            if r['type']=='篡改' and not job_id:
                e=r.setdefault('evidence',{})
                if t.get('protocol')=='IPv6':e['screenshotError']='IPv6 专项监测不使用无法强制地址族的浏览器截图'
                elif t.get('node','本机')!='本机':e['screenshotError']='远程节点暂不支持截图回传'
                else:
                    try:
                        folder=ROOT/'data'/'screenshots';folder.mkdir(exist_ok=True);name=uuid.uuid4().hex+'.png'
                        node=os.environ.get('SITEWATCH_NODE') or shutil.which('node')
                        if not node:raise RuntimeError('截图需要 Node.js')
                        proc=subprocess.run([node,str(ROOT/'screenshot.cjs'),a['url'],str(folder/name),str(t['timeout']),'--profile-stdin'],input=json.dumps(profile or {}),capture_output=True,text=True,timeout=t['timeout']+20)
                        if proc.returncode:raise RuntimeError(proc.stderr[-600:])
                        e.update(screenshot=name,screenshotTime=now(),previousScreenshot=(baseline or {}).get('screenshot'),viewport={'width':1440,'height':1000})
                    except Exception as ex:e['screenshotError']=str(ex)[:600]
        for r in results:r.setdefault('evidence',{})['baselineKey']=baseline_key(t);r.update(id=uid('REC'),taskId=task_id,assetId=a['id'],assetName=a['name'])
        with LOCK:
            s=read();live=next((x for x in s['tasks'] if x['id']==task_id),None)
            if not live:raise TerminalJobError('关联任务已删除')
            if job_id:
                if queue().get(job_id)['cancel']:raise CancelledJobError('用户取消')
                live_asset=next((x for x in s['assets'] if x['id']==live['assetId']),None)
                if not live_asset or live_asset.get('archived') or not live_asset.get('authorized') or live_asset['url']!=a['url']:raise TerminalJobError('执行期间资产或监测授权已修改，结果未提交')
                if task_spec(live)!=task_spec(t):raise TerminalJobError('执行期间策略已修改，结果未提交，请重新运行')
                for r in results:r.update(jobId=job_id,attempt=queue().get(job_id)['attempts'],taskSpecHash=task_spec(t))
            for r in results:
                s['records'].insert(0,r);event_from(s,live,a,r)
            s['records']=s['records'][:3000];live['lastRun']=now();live['lastStatus']='完成';live['nextRun']=time.time()+live['interval']*60 if live.get('enabled') else None;live['monitorStarted']=True
            audit(s,'完成监测任务：'+t['name']);write(s)
            if job_id and all(r['result']=='采集失败' for r in results):raise TerminalJobError('采集失败，已保存最终失败记录')
            return results[0]['id'] if results else None
    except Exception as e:
        with LOCK:
            s=read();t=next((x for x in s['tasks'] if x['id']==task_id),None)
            if t:t['lastStatus']='失败：'+str(e)[:200];t['nextRun']=time.time()+t['interval']*60;write(s)
        if job_id:raise
    finally:
        with LOCK:RUNNING.discard(task_id)

def start_task(s,task_id):
    t=next((x for x in s['tasks'] if x['id']==task_id),None)
    if not t:raise ValueError('任务不存在')
    a=next(x for x in s['assets'] if x['id']==t['assetId'])
    if a.get('archived'):raise ValueError('资产已归档')
    if not a.get('authorized'):raise ValueError('请先在资产档案确认拥有监测授权')
    if t.get('protocol')=='IPv6' and t.get('renderMode')=='dynamic':raise ValueError('IPv6 专项检测请选择静态 HTTP，浏览器无法保证强制 IPv6')
    if not any(x in SUPPORTED for x in t['types']):raise ValueError('所选检测类型尚无可用执行器')
    for typ in t['types']:
        q=next((q for q in s['quotas'] if q['type']==typ),None)
        occupied=sum(1 for x in s['tasks'] if x.get('enabled') and typ in x['types'])
        if q and (q['limit']==0 or occupied>q['limit']):raise ValueError(typ+' 配额不足')
    if task_id in RUNNING or queue().active('probe',task_id):raise ValueError('任务已有排队、重试或运行中的作业')
    key=queue().enqueue('probe',task_id,{'taskId':task_id,'task':t,'assetUrl':a['url']},owner=s.pop('_jobOwner','scheduler'),retries=t.get('maxRetries',2))
    t.update(lastStatus='已排队',monitorStarted=True,nextRun=None);audit(s,'监测任务进入队列：'+t['name']);write(s);return key

def create_report(s,config):
    report=reporting.build(s,config,uid('RPT'),now())
    s['reports'].insert(0,report);s['reports']=s['reports'][:100];audit(s,'生成报告：'+report['name']);return report

def report_html(r):return reporting.html_report(r)
def report_export(r,format):
    if format=='html':return report_html(r),'text/html; charset=utf-8'
    if format=='json':return json.dumps(r,ensure_ascii=False,indent=2).encode(),'application/json; charset=utf-8'
    if format=='csv':return reporting.csv_report(r),'text/csv; charset=utf-8'
    if format=='docx':return reporting.docx_report(r),'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    if format=='pdf':
        candidates=[os.environ.get('SITEWATCH_REPORT_PYTHON',''),str(ROOT/'.venv'/'bin'/'python3'),sys.executable]
        runtime=next(path for path in candidates if path and Path(path).is_file())
        result=subprocess.run([runtime,str(ROOT/'report_pdf.py')],input=json.dumps(r,ensure_ascii=False).encode(),capture_output=True,timeout=90)
        if result.returncode:raise ValueError(result.stderr.decode(errors='replace')[-600:])
        return result.stdout,'application/pdf'
    raise ValueError('报告格式无效')

def next_plan(period):
    current=dt.datetime.now(dt.timezone.utc)
    if period=='daily':n=current+dt.timedelta(days=1)
    elif period=='weekly':n=current+dt.timedelta(days=7)
    else:n=(current.replace(day=28)+dt.timedelta(days=4)).replace(day=1)
    return n.replace(hour=1,minute=0,second=0,microsecond=0).timestamp()

def scheduler():
    while True:
        time.sleep(5)
        try:
            with LOCK:
                s=read();changed=False
                for p in s['reportPlans']:
                    if p.get('enabled') and p.get('nextRun',0)<=time.time():

                        if not queue().active('report',p['id']):queue().enqueue('report',p['id'],{'config':reporting.resolve_config(p,now()),'planId':p['id']},retries=1)
                        p['nextRun']=next_plan(p['period']);changed=True
                if changed:write(s)
                for scan in s['vulnerabilityScans']:
                    if not scan.get('deletedAt') and scan.get('intervalDays') and (scan.get('nextRun') or 0)<=time.time() and not queue().active('vulnerability',scan['id']):
                        user=next((u for u in auth.users() if u['id']==scan['owner'] and u['enabled']),None)
                        try:
                            if not user:raise ValueError('扫描账号已停用')
                            enqueue_vulnerability(s,scan,user);scan.pop('scheduleError',None)
                        except (ValueError,PermissionError,StopIteration) as ex:scan['scheduleError']=str(ex)
                        scan['nextRun']=time.time()+scan['intervalDays']*86400;write(s)
                for t in s['tasks']:
                    if t.get('enabled') and t.get('monitorStarted') and (t.get('nextRun') or 0)<=time.time() and t['id'] not in RUNNING and not queue().active('probe',t['id']):
                        try:start_task(s,t['id'])
                        except ValueError as ex:
                            t['lastStatus']='调度失败：'+str(ex)[:120];t['nextRun']=time.time()+t['interval']*60;write(s)
        except Exception:pass

def enqueue_vulnerability(state,scan,user):
    if scan.get('deletedAt'):raise ValueError('扫描任务已删除')
    a=next(a for a in state['assets'] if a['id']==scan['assetId']);access.require_asset(state,user,a['id'])
    config=vulnerability.config(scan['config'],a)
    key=queue().enqueue('vulnerability',scan['id'],{'config':config,'requestUserId':user['id']},owner=user['name'],retries=0)
    scan['lastJobId']=key;return key

def execute_vulnerability(job):
    key=job['id']
    with LOCK:
        s=read();scan=next(x for x in s['vulnerabilityScans'] if x['id']==job['ref']);a=next(x for x in s['assets'] if x['id']==scan['assetId'])
        user=next((u for u in auth.users() if u['id']==job['payload']['requestUserId'] and u['enabled']),None)
        if not user:raise PermissionError('扫描发起账号已停用')
        access.require_asset(s,user,a['id']);config=vulnerability.config(job['payload']['config'],a)
        if config['url']!=job['payload']['config']['url']:raise ValueError('资产地址已变更，请重新创建扫描')
    queue().phase(key,'执行 Web 配置检查' if config['engine']=='baseline' else '执行审核模板；未命中不代表全部已覆盖')
    rows,covered=(vulnerability.baseline if config['engine']=='baseline' else vulnerability.nuclei)(config,lambda:bool(queue().get(key)['cancel']))
    with LOCK:
        if queue().get(key)['cancel']:raise CancelledJobError('用户取消')
        s=read();scan=next(x for x in s['vulnerabilityScans'] if x['id']==job['ref'])
        current=next((u for u in auth.users() if u['id']==user['id'] and u['enabled']),None)
        if not current:raise PermissionError('扫描账号已停用')
        access.require_asset(s,current,scan['assetId'])
        current_asset=next(a for a in s['assets'] if a['id']==scan['assetId'])
        if vulnerability.config(config,current_asset)['url']!=config['url']:raise ValueError('扫描期间资产地址已变更，结果不入库')
        count=vulnerability.merge(s,scan,rows,covered,key);scan.update(lastRun=now(),findingCount=count,coverage='入口配置检查完成' if config['engine']=='baseline' else '已执行引擎；逐模板覆盖未确认，不自动关闭漏洞')
        s['vulnerabilityRuns'].insert(0,{'id':key,'scanId':scan['id'],'assetId':scan['assetId'],'time':now(),'engine':config['engine'],'findings':count,'coverage':scan['coverage']})
        audit(s,'漏洞检测完成 '+scan['id']+'，候选 '+str(count)+' 项');write(s)
    return scan['id']

def job_worker():
    while True:
        try:
            job=queue().claim()
            if not job:time.sleep(.5);continue
            key=job['id'];ref=job['ref']
            try:
                if job['kind']=='probe':
                    RUNNING.add(ref);result_id=execute_task(ref,key)
                elif job['kind']=='vulnerability':
                    result_id=execute_vulnerability(job)
                else:
                    queue().phase(key,'构建报告快照')
                    with LOCK:
                        s=read();existing=next((r for r in s['reports'] if r.get('jobId')==key),None)
                        if existing:result_id=existing['id']
                        else:
                            if queue().get(key)['cancel']:raise CancelledJobError('用户取消')
                            config=job['payload']['config']
                            if job['payload'].get('requestUserId'):
                                owner=next((u for u in auth.users() if u['id']==job['payload']['requestUserId'] and u['enabled']),None)
                                if not owner:raise PermissionError('报告发起账号已停用')
                                config=access.report_config(s,owner,config)
                            report=create_report(s,config);report['jobId']=key;result_id=report['id']
                            plan=next((p for p in s['reportPlans'] if p['id']==job['payload'].get('planId')),None)
                            if plan:plan.update(lastReportId=result_id,lastRun=now())
                            write(s)
                queue().finish(key,'succeeded',result_id)
            except (CancelledJobError,vulnerability.Cancelled) as ex:queue().finish(key,'cancelled',error=str(ex))
            except Exception as ex:
                delay=job['payload'].get('task',{}).get('retryDelay',5)
                status=queue().fail(key,str(ex),delay,retryable=not isinstance(ex,(TerminalJobError,ValueError,KeyError,StopIteration,PermissionError)))
                if job['kind']=='probe':
                    with LOCK:
                        s=read();t=next((t for t in s['tasks'] if t['id']==ref),None)
                        if t:t['lastStatus']={'retrying':'等待重试','failed':'执行失败','cancelled':'已取消'}.get(status,status);write(s)
            finally:
                if job['kind']=='probe':
                    RUNNING.discard(ref)
                    if queue().get(key)['status'] in ('cancelled','failed'):
                        with LOCK:
                            s=read();t=next((t for t in s['tasks'] if t['id']==ref),None)
                            if t:t['lastStatus']='已取消' if queue().get(key)['status']=='cancelled' else '执行失败';t['nextRun']=time.time()+t['interval']*60 if t.get('enabled') else None;write(s)
        except Exception as ex:
            print('queue error:',str(ex)[:200],file=sys.stderr,flush=True);time.sleep(1)

def deliver_next_message():
    with LOCK:
        state = read()
        message = next((row for row in reversed(state['messages']) if row.get('status') == '等待发送'), None)
        if not message:
            return
        channel = integrations.canonical_channel(message['channel'])
        policy = next((row for row in state['notifyPolicies'] if row['id'] == message['policyId']), {})
        contact_id = message.get('contactId', policy.get('contactId'))
        group = next((row for row in state['contacts'] if row['id'] == contact_id), {})
        recipients = integrations.recipients_from(group.get('email' if channel == '邮件' else 'phone')) if channel in ('邮件', '短信') else []
        message.update(status='发送中', attemptedAt=now())
        write(state)

    try:
        receipt = integrations.deliver(channel, message['body'], recipients)
        status = '已提交外部服务'
    except integrations.DeliveryError as exc:
        receipt, status = str(exc), '发送失败'
    except Exception:
        receipt, status = '发送组件异常，请检查渠道配置', '发送失败'
    with LOCK:
        state = read()
        row = next((row for row in state['messages'] if row['id'] == message['id']), None)
        if row:
            row.update(status=status, receipt=receipt, completedAt=now())
            write(state)


def delivery_worker():
    while True:
        time.sleep(2)
        try:
            deliver_next_message()
        except Exception as exc:
            print('notification queue error:', type(exc).__name__, file=sys.stderr, flush=True)

class Handler(SimpleHTTPRequestHandler):
    STATIC_PATHS = ('/', '/index.html', '/app.js', '/style.css', '/favicon.ico')
    def __init__(self,*a,**kw):super().__init__(*a,directory=str(ROOT),**kw)
    def end_headers(self):
        self.send_header('X-Content-Type-Options','nosniff');self.send_header('Cache-Control','no-store');self.send_header('X-Frame-Options','DENY');super().end_headers()
    def reply(self,status,data,ctype='application/json; charset=utf-8',download=None):
        b=data if isinstance(data,bytes) else json.dumps(data,ensure_ascii=False).encode();self.send_response(status);self.send_header('Content-Type',ctype);self.send_header('Content-Length',str(len(b)));
        if download:self.send_header('Content-Disposition',"attachment; filename*=UTF-8''"+urllib.parse.quote(download))
        self.end_headers();self.wfile.write(b)
    def allowed(self):
        # Use the accepted socket's address instead of the listener's wildcard address.
        address, port = self.connection.getsockname()
        names = (address, 'localhost') if address == '127.0.0.1' else (address,)
        allowed_hosts = {f'{name}:{port}' for name in names}
        if port == 80:
            allowed_hosts.update(names)
        hosts = self.headers.get_all('Host', [])
        return len(hosts) == 1 and hosts[0] in allowed_hosts

    def do_HEAD(self):
        if not self.allowed():
            return self.send_error(403, 'Invalid host')
        path = urllib.parse.urlsplit(self.path).path
        if path not in self.STATIC_PATHS:
            return self.send_error(404, 'Not found')
        if path == '/favicon.ico':
            self.send_response(200)
            self.send_header('Content-Type', 'image/x-icon')
            self.send_header('Content-Length', '0')
            return self.end_headers()
        super().do_HEAD()
    def token(self):
        try:
            cookie=SimpleCookie(self.headers.get('Cookie',''));return cookie['sitewatch_session'].value if 'sitewatch_session' in cookie else ''
        except Exception:return ''
    def authorize(self,write=False,admin=False):
        user=auth.session(self.token())
        if not user:self.reply(401,{'error':'请先登录'});return False
        if (admin and user['role']!='admin') or (write and user['role']=='viewer'):self.reply(403,{'error':'当前账号没有此操作权限'});return False
        self.user=user;return True
    def do_GET(self):
        if not self.allowed():return self.reply(403,{'error':'Invalid host'})
        path=urllib.parse.urlsplit(self.path).path
        if path=='/api/auth/status':return self.reply(200,{'setupRequired':not bool(auth.users()),'user':auth.session(self.token())})
        if path.startswith('/api/') and path!='/api/health' and not self.authorize(admin=path in ('/api/users','/api/integrations')):return
        if path=='/api/users':return self.reply(200,auth.users())
        if path=='/api/website-access':
            with LOCK:
                user=auth.session(self.token())
                if not user:return self.reply(401,{'error':'请先登录'})
                s=read()
                admin=user['role']=='admin'
                accounts=auth.users() if admin else [user]
                allocations=[access.website_allocation(s,account) for account in accounts]
                ids=None if admin else set(allocations[0]['assetIds'])
                sites=[{**{k:a[k] for k in ('name','url','org','archived')},'id':str(a['id'])}
                       for a in s['assets'] if ids is None or str(a['id']) in ids]
            return self.reply(200,{'accounts':allocations,'sites':sites})
        if path=='/api/jobs':
            with LOCK:s=read()
            return self.reply(200,[j for j in queue().list() if access.job_allowed(j,s,self.user)])
        if path.startswith('/api/evidence/'):
            name=path.split('/')[-1]
            if not re.fullmatch(r'[a-f0-9]{32}\.png',name):return self.reply(404,{'error':'证据不存在'})
            with LOCK:s=access.visible(read(),self.user)
            if self.user['role']!='admin' and not any(name in (r.get('evidence',{}).get('screenshot'),r.get('evidence',{}).get('previousScreenshot')) for r in s['records']):return self.reply(404,{'error':'证据不存在'})
            file=ROOT/'data'/'screenshots'/name
            return self.reply(200,file.read_bytes(),'image/png') if file.exists() else self.reply(404,{'error':'证据不存在'})
        if path=='/api/health':return self.reply(200,{'status':'ok','version':'0.8','reportExportVersion':reporting.EXPORT_VERSION,'vulnerabilityVersion':'1.0','storage':'sqlite','running':[],'supported':sorted(SUPPORTED)})
        if path=='/api/vulnerability/runtime':
            try:return self.reply(200,vulnerability.runtime())
            except (ValueError,KeyError,OSError) as ex:return self.reply(400,{'error':str(ex)})
        if path=='/api/integrations':return self.reply(200,integrations.public())
        if path=='/api/state':
            with LOCK:s=read()
            return self.reply(200,access.visible(s,self.user))
        if path.startswith('/api/report/'):
            with LOCK:s=read();r=next((x for x in s['reports'] if x['id']==path.split('/')[-1]),None)
            if not r or (self.user['role']!='admin' and not access.report_allowed(r,access.asset_ids(s,self.user))):return self.reply(404,{'error':'报告不存在'})
            try:
                params=urllib.parse.parse_qs(urllib.parse.urlsplit(self.path).query);format=params.get('format',['html'])[0]
                content,ctype=report_export(r,format)
                if format!='html' or params.get('download'):
                    with LOCK:
                        state=read();state['exports'].insert(0,{'id':uid('EXP'),'name':reporting.filename(r,format),'type':'报告','count':len(r['snapshot']['events']),'time':now(),'user':self.user['name']});write(state)
                return self.reply(200,content,ctype,download=reporting.filename(r,format) if format!='html' or params.get('download') else None)
            except (ValueError,subprocess.TimeoutExpired) as ex:return self.reply(400,{'error':str(ex)[:600]})
        if path not in self.STATIC_PATHS:return self.reply(404,{'error':'Not found'})
        if path=='/favicon.ico':return self.reply(200,b'','image/x-icon')
        super().do_GET()
    def body(self):
        if not self.allowed():
            raise PermissionError('Invalid host')
        host = self.headers['Host'].removesuffix(':80')
        origins = self.headers.get_all('Origin', [])
        if origins and origins != [f'http://{host}']:
            raise PermissionError('Invalid origin')
        n=int(self.headers.get('Content-Length','0'))
        if not 0<n<=8_000_000:raise ValueError('请求体大小无效')
        return json.loads(self.rfile.read(n))
    def do_PUT(self):
        try:
            if not self.authorize(write=True):return
            data=self.body()
            if self.path!='/api/state':return self.reply(404,{'error':'Not found'})
            with LOCK:
                old=read()
                if data.get('revision')!=old['revision']:return self.reply(409,{'error':'数据已被后台任务或其他页面更新，请刷新后重试'})
                if self.user['role']!='admin':
                    view=access.visible(old,self.user)
                    for key in set(view)|set(data):
                        if key not in ('events','audit','revision') and data.get(key)!=view.get(key):raise PermissionError('不能修改配置或授权范围')
                    if {e['id'] for e in data['events']}!={e['id'] for e in view['events']}:raise PermissionError('不能增删事件或访问未授权事件')
                    incoming={e['id']:e for e in data['events']}
                    data={**old,'events':[incoming.get(e['id'],e) for e in old['events']]}
                    for key in set(old)|set(data):
                        if key not in ('events','audit','revision') and data.get(key)!=old.get(key):raise PermissionError('操作员仅可处理事件，配置修改需要管理员权限')
                    original_events={e['id']:e for e in old['events']}
                    if set(original_events)!={e['id'] for e in data['events']}:raise PermissionError('操作员不能增删事件')
                    for event in data['events']:
                        prior=original_events[event['id']]
                        if any(event.get(k)!=prior.get(k) for k in set(event)|set(prior) if k not in ('status','judgment','history','recoveredAt')):raise PermissionError('不可修改事件证据')
                s=normalize(data);validate(s)
                for original in old['wordlists']:
                    if original.get('isTemplate'):
                        updated=next((w for w in s['wordlists'] if w['id']==original['id']),None)
                        if updated!=original:
                            if not old.get('wordTemplateEditing'):raise ValueError('请先开启预置词库编辑，再修改词条')
                            if not updated or any(updated.get(k)!=original.get(k) for k in (set(updated)|set(original))-{'words','disabledWords','updatedAt'}):raise ValueError('仅允许修改预置词条及启停状态，不可删除分类或修改来源信息')
                # Execution evidence and generated files are backend-owned.
                for k in ('vulnerabilityRuns','vulnerabilities','vulnerabilityScans','records','reports','baselines'):s[k]=old[k]
                read_ids={m['id'] for m in s['messages'] if m.get('read')}
                s['messages']=old['messages']
                for m in s['messages']:
                    if m['id'] in read_ids:m['read']=True
                previous={e['id']:e for e in old['events']}
                for e in s['events']:
                    prior=previous.get(e['id'],{})
                    a=next((x for x in s['assets'] if x['id']==e.get('assetId')),None)
                    if a and e.get('judgment')=='有效' and prior.get('judgment')!='有效':notify(s,e,a)
                    if a and e.get('status')=='已恢复' and prior.get('status')!='已恢复':notify(s,e,a,True)
                s['audit']=old['audit'];audit(s,self.user['name']+' 更新工作空间 / 处理事件');write(s)
            self.reply(200,{'ok':True,'revision':s['revision']})
        except PermissionError as e:self.reply(403,{'error':str(e)})
        except (ValueError,KeyError,TypeError) as e:self.reply(400,{'error':str(e)})
    def do_POST(self):
        try:
            b=self.body()
            if not isinstance(b, dict):
                raise ValueError('请求必须为对象')
            if self.path in ('/api/auth/setup','/api/auth/login'):
                if self.path.endswith('setup'):auth.save(b,setup=True)
                token,user=auth.login(b)
                self.send_response(200);self.send_header('Content-Type','application/json');self.send_header('Set-Cookie','sitewatch_session='+token+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800');self.end_headers();self.wfile.write(json.dumps({'user':user}).encode());return
            admin_routes = ('/api/users', '/api/website-access', '/api/integrations', '/api/vulnerability/delete', '/api/notification-channels/save', '/api/notification-channels/test')
            if not self.authorize(write=self.path != '/api/auth/logout', admin=self.path in admin_routes):return
            if self.path=='/api/auth/logout':auth.logout(self.token());return self.reply(200,{'ok':True})
            if self.path in ('/api/users','/api/website-access'):
                with LOCK:
                    if not self.authorize(admin=True):return
                    s=read()
                    if self.path=='/api/users':
                        auth.save(b,assets=s['assets'])
                    else:
                        if not isinstance(b.get('accountId'),str) or 'limit' not in b:
                            raise ValueError('请选择账号并设置网站上限')
                        # Keep the authorization, session revocation and audit write in one transaction.
                        with auth.LOCK, auth.db() as connection:
                            connection.execute('ATTACH DATABASE ? AS workspace',(str(DB),))
                            account=auth.save_website_access(connection,b['accountId'],b.get('assetIds'),b['limit'],s['assets'])
                            if account:
                                allocation=access.website_allocation(s,account)
                                limit='不限' if allocation['limit'] is None else str(allocation['limit'])
                                audit(s,f"{self.user['name']} 调整 {account['name']} 的网站授权，已授权 {allocation['used']} 个，上限 {limit}")
                                s['revision']+=1
                                connection.execute('INSERT INTO workspace.state VALUES(1,?) ON CONFLICT(id) DO UPDATE SET body=excluded.body',
                                                   (json.dumps(s,ensure_ascii=False),))
                return self.reply(200,{'ok':True})
            if self.path=='/api/visual-baseline':
                with LOCK:
                    s=read();r=next(x for x in s['records'] if x['id']==b['recordId']);access.require_asset(s,self.user,r.get('assetId'));e=r['evidence']
                    if not e.get('screenshot') or not (ROOT/'data'/'screenshots'/e['screenshot']).is_file():raise ValueError('此记录没有成功采集的截图，或证据文件已丢失')
                    s['baselines'].setdefault(e['baselineKey'],{}).update(screenshot=e['screenshot'],screenshotTime=e['screenshotTime']);audit(s,self.user['name']+' 确认截图基线 '+r['id']);write(s)
                return self.reply(200,{'ok':True})
            if self.path=='/api/runtime/browser':
                node=os.environ.get('SITEWATCH_NODE') or shutil.which('node')
                if not node:return self.reply(200,{'ok':False,'message':'未找到 Node.js，请配置 SITEWATCH_NODE'})
                try:
                    result=subprocess.run([node,str(ROOT/'render.cjs'),'--diagnose'],capture_output=True,text=True,timeout=15)
                    if result.returncode:return self.reply(200,{'ok':False,'message':'隔离浏览器启动失败。请从正常终端启动观域；检查 Chrome 安装与系统权限。','detail':re.sub(r'\x1b\[[0-9;]*m','',result.stderr)[-1600:]})
                    return self.reply(200,json.loads(result.stdout))
                except subprocess.TimeoutExpired:return self.reply(200,{'ok':False,'message':'浏览器启动超过15秒，请检查 Chrome 与系统权限'})
            if self.path=='/api/integrations':
                integrations.save(b);return self.reply(200,{'ok':True})
            if self.path == '/api/notification-channels/save':
                channel = b.get('channel')
                integrations.save_channel(channel, b.get('settings'), b.get('clearSecret', False))
                with LOCK:
                    s = read()
                    audit(s, self.user['name'] + ' 保存通知渠道 ' + channel)
                    write(s)
                return self.reply(200, integrations.public())
            if self.path == '/api/notification-channels/test':
                channel = b.get('channel')
                if channel not in integrations.CHANNEL_FIELDS:
                    raise ValueError('通知渠道无效')
                recipient = b.get('recipient', '')
                if channel == '邮件' and not integrations.valid_mailbox(recipient):
                    raise ValueError('请填写一个有效的测试收件邮箱')
                if channel == '短信' and (not isinstance(recipient, str) or not re.fullmatch(r'\+?[0-9]{6,20}', recipient)):
                    raise ValueError('请填写一个有效的测试手机号')
                if not NOTIFICATION_TEST.acquire(blocking=False):
                    return self.reply(409, {'error': '已有测试正在发送，请稍后重试'})
                try:
                    recipients = [recipient] if channel in ('邮件', '短信') else []
                    receipt = integrations.deliver(channel, '【观域】这是一条通知渠道测试消息。', recipients, '观域通知渠道测试')
                    result, status = {'receipt': receipt}, 200
                except integrations.DeliveryError as exc:
                    result, status = {'error': str(exc)}, 400
                finally:
                    NOTIFICATION_TEST.release()
                with LOCK:
                    s = read()
                    audit(s, self.user['name'] + ' 测试通知渠道 ' + channel + (' · 服务已接受' if status == 200 else ' · 发送失败'))
                    write(s)
                return self.reply(status, result)
            with LOCK:
                s=read()
                if self.path=='/api/vulnerability/scan':
                    a=next(a for a in s['assets'] if a['id']==b.get('assetId'));access.require_asset(s,self.user,a['id'])
                    config=vulnerability.config(b,a);scan={'id':uid('VSCAN'),'name':str(b.get('name') or a['name']+' Web检查')[:120],'assetId':a['id'],'config':config,'createdAt':now(),'owner':self.user['id'],'intervalDays':int(b.get('intervalDays',0))}
                    if scan['intervalDays'] not in (0,1,7,30):raise ValueError('扫描周期无效')
                    scan['nextRun']=time.time()+scan['intervalDays']*86400 if scan['intervalDays'] else None
                    s['vulnerabilityScans'].insert(0,scan);key=enqueue_vulnerability(s,scan,self.user);audit(s,self.user['name']+' 创建漏洞检测 '+scan['id']);write(s)
                    return self.reply(202,{'jobId':key})
                elif self.path=='/api/vulnerability/retest':
                    scan=next(x for x in s['vulnerabilityScans'] if x['id']==b.get('scanId'));access.require_asset(s,self.user,scan['assetId']);key=enqueue_vulnerability(s,scan,self.user);write(s);return self.reply(202,{'jobId':key})
                elif self.path=='/api/vulnerability/delete':
                    scan=next((x for x in s['vulnerabilityScans'] if x['id']==b.get('scanId')),None)
                    if scan is None:return self.reply(404,{'error':'扫描任务不存在'})
                    if scan.get('deletedAt'):return self.reply(200,{'ok':True})
                    if queue().active('vulnerability',scan['id']):
                        return self.reply(409,{'error':'还有作业在排队、重试或执行中。请在执行作业中心取消作业，或等待作业结束后再删除。'})
                    # Keep the task reference for access checks on historical jobs.
                    scan.update(deletedAt=now(),intervalDays=0,nextRun=None)
                    scan.pop('scheduleError',None)
                    audit(s,self.user['name']+' 删除漏洞扫描任务 '+scan['id'])
                    write(s)
                elif self.path=='/api/vulnerability/schedule':
                    scan=next(x for x in s['vulnerabilityScans'] if x['id']==b.get('scanId'));access.require_asset(s,self.user,scan['assetId']);days=int(b.get('intervalDays',0))
                    if scan.get('deletedAt'):raise ValueError('扫描任务已删除')
                    if days not in (0,1,7,30):raise ValueError('扫描周期无效')
                    scan.update(intervalDays=days,nextRun=time.time()+days*86400 if days else None);audit(s,self.user['name']+' 修改漏洞检测周期 '+scan['id']);write(s);return self.reply(200,{'ok':True})
                elif self.path=='/api/vulnerability/status':
                    row=next(x for x in s['vulnerabilities'] if x['id']==b.get('id'));access.require_asset(s,self.user,row['assetId']);status=b.get('status');note=str(b.get('note','')).strip()
                    if status not in vulnerability.STATUSES:raise ValueError('请选择有效状态')
                    if status=='已修复' and b.get('verified') is not True:raise ValueError('请先人工复测，并在说明中记录验证结果及证据')
                    if not note or len(note)>1000:raise ValueError('请填写 1～1000 字的处理说明')
                    row['status']=status;row.setdefault('history',[]).append({'time':now(),'status':status,'note':note,'user':self.user['name'],'verification':'人工确认' if status=='已修复' else '状态更新'});audit(s,self.user['name']+' 更新漏洞 '+row['id']);write(s);return self.reply(200,{'ok':True})
                elif self.path=='/api/run':
                    access.require_asset(s,self.user,next(t for t in s['tasks'] if t['id']==b['taskId'])['assetId']);s['_jobOwner']=self.user['name'];key=start_task(s,b['taskId']);return self.reply(202,{'ok':True,'jobId':key})
                elif self.path=='/api/jobs/cancel':
                    target=queue().get(b['jobId'])
                    if not access.job_allowed(target,s,self.user):raise PermissionError('无权操作此作业')
                    queue().cancel(b['jobId'])
                    if target and target['kind']=='probe':
                        task=next((t for t in s['tasks'] if t['id']==target['ref']),None)
                        if task:task.update(lastStatus='取消中' if target['status']=='running' else '已取消',nextRun=time.time()+task['interval']*60 if task.get('enabled') else None)
                    audit(s,self.user['name']+' 取消作业 '+b['jobId']);write(s)
                elif self.path=='/api/baseline':
                    r=next(x for x in s['records'] if x['id']==b['recordId'])
                    access.require_asset(s,self.user,r['assetId'])
                    if r['type']=='篡改' and r['evidence'].get('currentHash'):
                        s['baselines'].setdefault(r.get('evidence',{}).get('baselineKey',str(r['assetId'])),{}).update({'hash':r['evidence']['currentHash'],'text':r['evidence']['currentText'],'time':now()})
                    elif r['type']=='DNS' and r['evidence'].get('current'):
                        s['baselines'].setdefault(r.get('evidence',{}).get('baselineKey',str(r['assetId'])),{}).update({'dns':r['evidence']['current'],'time':now()})
                    else:raise ValueError('这条记录不能设为基线')
                    audit(s,'人工确认监测基线：'+r['id']);write(s)
                elif self.path=='/api/jobs/retry':
                    previous=queue().get(b['jobId'],True)
                    if not access.job_allowed(previous,s,self.user):raise PermissionError('无权操作此作业')
                    if not previous or previous['status'] not in ('failed','cancelled'):raise ValueError('仅可重试已失败或取消的作业')
                    if previous['kind']=='vulnerability':
                        scan=next(x for x in s['vulnerabilityScans'] if x['id']==previous['ref']);key=enqueue_vulnerability(s,scan,self.user);write(s)
                    elif previous['kind']=='probe':
                        s['_jobOwner']=self.user['name'];key=start_task(s,previous['ref'])
                        source=ROOT/'data'/'crawl-progress'/(previous['id']+'.sqlite')
                        if source.is_file():
                            target=ROOT/'data'/'crawl-progress'/(key+'.sqlite')
                            with sqlite3.connect(str(source)) as src,sqlite3.connect(str(target)) as dst:src.backup(dst)
                            target.chmod(0o600)
                    else:
                        payload=dict(previous['payload']);payload['requestUserId']=self.user['id'];payload['config']=access.report_config(s,self.user,payload['config'])
                        key=queue().enqueue('report',uid('REPORTREQ'),payload,owner=self.user['name'],retries=1)
                    return self.reply(202,{'jobId':key})
                elif self.path=='/api/report':
                    reporting.validate(b)
                    b=reporting.resolve_config(b,now())
                    b=access.report_config(s,self.user,b)
                    if b.get('start') and b.get('end') and b['start']>b['end']:raise ValueError('开始日期不能晚于结束日期')
                    key=queue().enqueue('report',uid('REPORTREQ'),{'config':b,'requestUserId':self.user['id']},owner=self.user['name'],retries=1);return self.reply(202,{'jobId':key})
                elif self.path=='/api/notify-preview':
                    e=next(x for x in s['events'] if x['id']==b['eventId']);access.require_asset(s,self.user,e['assetId']);a=next(x for x in s['assets'] if x['id']==e['assetId']);p=next(x for x in s['notifyPolicies'] if x['id']==b['policyId']);return self.reply(200,{'body':rendered_message(s,e,a,p)})
                else:return self.reply(404,{'error':'Not found'})
            self.reply(200,{'ok':True})
        except PermissionError as e:self.reply(403,{'error':str(e)})
        except (ValueError,KeyError,TypeError,StopIteration) as e:self.reply(400,{'error':str(e) or '关联对象不存在'})

if __name__=='__main__':
    p = argparse.ArgumentParser()
    p.add_argument('--bind', choices=('0.0.0.0', '127.0.0.1'), default='0.0.0.0',
                   help='IPv4 listen address (default: %(default)s)')
    p.add_argument('--port', type=int, default=8899)
    args = p.parse_args()
    with LOCK:s=read();write(s)
    queue().recover()
    with LOCK:
        s=read()
        for t in s['tasks']:
            if t.get('lastStatus') in ('执行中','取消中','已排队','等待重试') and not queue().active('probe',t['id']):
                t.update(lastStatus='服务中断后结束',nextRun=time.time()+t['interval']*60 if t.get('enabled') else None)
        write(s)
    for _ in range(2):threading.Thread(target=job_worker,daemon=True).start()
    server = ThreadingHTTPServer((args.bind, args.port), Handler)
    threading.Thread(target=scheduler, daemon=True).start()
    threading.Thread(target=delivery_worker, daemon=True).start()
    print(f'SiteWatch v0.8 监听 {args.bind}:{server.server_port}', flush=True)
    server.serve_forever()

"""Bounded website collection and evidence-based monitoring (no exploit execution)."""
import gzip,io
import datetime as dt, difflib, fnmatch, hashlib, html, ipaddress, json, os, re, shutil, socket, ssl, subprocess, time, urllib.request, urllib.error, urllib.parse
from html.parser import HTMLParser
from pathlib import Path
from wordmatch import match_pages
import renderer,uuid
import collection,riskengine,transport,darklinks
ROOT=Path(__file__).resolve().parent
class Links(HTMLParser):
    def __init__(self):
        super().__init__();self.links=[];self.resources=[];self.forms=[];self.scripts=[];self.refreshes=[];self.title='';self.baseHref='';self._script=None;self._title=False
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if tag=='base' and a.get('href') and not self.baseHref:self.baseHref=a['href']
        if tag=='a' and a.get('href'):self.links.append(a['href'])
        if tag in ('script','iframe','object','embed') and (a.get('src') or a.get('data')):
            hidden='hidden' in a or bool(re.search(r'display\s*:\s*none|visibility\s*:\s*hidden|opacity\s*:\s*0',a.get('style',''),re.I)) or any(a.get(k) in ('0','1','0px','1px') for k in ('width','height'))
            self.resources.append({'tag':tag,'url':a.get('src') or a.get('data'),'hidden':hidden})
        if tag=='form':self.forms.append(a.get('action',''))
        if tag=='script':self._script={'src':a.get('src',''),'body':''};self.scripts.append(self._script)
        if tag=='title':self._title=True
        if tag=='meta' and a.get('http-equiv','').lower()=='refresh':
            match=re.search(r'url\s*=\s*(.+)',a.get('content',''),re.I)
            if match:self.refreshes.append(match.group(1).strip().strip('"'+chr(39)))
    def handle_endtag(self,tag):
        if tag=='script':self._script=None
        if tag=='title':self._title=False
    def handle_data(self,data):
        if self._script is not None:self._script['body']=(self._script['body']+data)[:200000]
        if self._title:self.title=(self.title+data)[:500]
def plain(body):return re.sub(r'\s+',' ',html.unescape(re.sub(r'<[^>]+>',' ',re.sub(r'<(script|style)\b[^>]*>.*?</\1>','',body,flags=re.I|re.S)))).strip()[:100000]
def fetch(url,timeout,headers=None,protocol=None):
    req=urllib.request.Request(url,headers={'User-Agent':'SiteWatch/0.7','Accept-Encoding':'identity',**(headers or {})})
    class SameHostRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self,req,fp,code,msg,response_headers,newurl):
            old=urllib.parse.urlsplit(url);new=urllib.parse.urlsplit(newurl)
            if new.scheme not in ('http','https') or new.hostname!=old.hostname or collection.origin(newurl)!=collection.origin(url):raise ValueError('重定向超出授权主机范围')
            return super().redirect_request(req,fp,code,msg,response_headers,newurl)
    op=urllib.request.build_opener(urllib.request.ProxyHandler({}),SameHostRedirect(),*(transport.handlers(protocol) if protocol else ()))
    try:
        with op.open(req,timeout=timeout) as r:
            connected_ip=transport.peer(r)
            data=r.read(1000001)
            if len(data)>1000000:raise ValueError('响应超过 1MB 上限')
            if data[:2]==b'\x1f\x8b':
                with gzip.GzipFile(fileobj=io.BytesIO(data)) as compressed:data=compressed.read(1000001)
                if len(data)>1000000:raise ValueError('解压后响应超过 1MB 上限')
            return dict(status=r.status,url=r.geturl(),body=data.decode(r.headers.get_content_charset() or 'utf-8',errors='replace'),bytes=len(data),connectedIP=connected_ip,addressFamily=protocol or '系统选择',sha256=hashlib.sha256(data).hexdigest(),contentType=r.headers.get('Content-Type',''))
    except urllib.error.HTTPError as e:return dict(status=e.code,url=url,body='',bytes=0,contentType='',connectedIP=transport.peer(e),addressFamily=protocol or '系统选择')
def render(url,timeout,profile=None,options=None):
    session=renderer.Session(url,profile,options)
    try:return session.render(url,timeout)
    finally:session.close()
render.session_factory=renderer.Session

def crawl(t,url):
    pages,truncated,_=collection.collect(t,url,fetch,render,Links,plain)
    return pages,truncated

def ping(host,timeout,protocol='IPv4'):
    family=socket.AF_INET6 if protocol=='IPv6' else socket.AF_INET
    address=socket.getaddrinfo(host,None,family,socket.SOCK_DGRAM)[0][4][0]
    binary=shutil.which('ping6' if protocol=='IPv6' and os.uname().sysname=='Darwin' else 'ping')
    if not binary:raise RuntimeError('未安装系统 PING 命令')
    args=[binary]+(['-6'] if protocol=='IPv6' and os.uname().sysname!='Darwin' else [])+['-n','-c','2',address]
    p=subprocess.run(args,capture_output=True,text=True,timeout=timeout)
    avg=re.search(r'=\s*[\d.]+/([\d.]+)/',p.stdout)
    return p.returncode==0,{'durationMs':float(avg.group(1)) if avg else None,'address':address,'output':(p.stdout+p.stderr)[-4000:],'exitCode':p.returncode}

def risk(p,t,typ,host):
    return riskengine.malware_page(p,t,host) if typ=='挂马' else riskengine.phishing_page(p,t,host)

def checks(t,a,baseline=None,words=None,profile=None):
    baseline=baseline or {};words=words or [];started=time.monotonic();host=urllib.parse.urlsplit(a['url']).hostname
    need=any(x in t['types'] for x in ['HTTP','篡改','挂马','敏感词','暗链','仿冒钓鱼'])
    profile=profile or {}
    if profile and collection.origin(profile.get('origin',''))!=collection.origin(a['url']):raise ValueError('会话配置与资产站点源不匹配')
    def site_fetch(url,timeout):
        if t.get('_nodeHosts') and urllib.parse.urlsplit(url).hostname not in t['_nodeHosts']:raise ValueError('资源不在节点主机白名单')
        headers=profile.get('headers') if profile and collection.origin(url)==collection.origin(a['url']) else None
        return fetch(url,timeout,headers,protocol=t['protocol'])
    browser_session=None
    def site_render(url,timeout):
        nonlocal browser_session
        if t['protocol']=='IPv6':raise ValueError('专项 IPv6 不支持浏览器渲染，请选择静态 HTTP')
        browser_profile=dict(profile,allowedHosts=t['_nodeHosts']) if t.get('_nodeHosts') else profile
        factory=getattr(render,'session_factory',None)
        if not factory:return render(url,timeout,browser_profile) if browser_profile else render(url,timeout)
        if browser_session is None:browser_session=factory(a['url'],browser_profile,t.get('renderOptions',{}))
        screenshot_path=None
        if t.get('_captureVisual') and url==collection.normalized(a['url'],a['url'],bool(t.get('includeHashRoutes')),bool(t.get('stripTracking',True))):
            folder=ROOT/'data'/'screenshots';folder.mkdir(exist_ok=True);screenshot_path=str(folder/(uuid.uuid4().hex+'.png'))
        return browser_session.render(url,timeout,screenshot_path)
    collection_task=t
    if t.get('crawlMode')!='complete' and t.get('deepMalware') and '挂马' in t['types']:
        budget=min(300,max(1,int(t.get('crawlBudget',120))))
        collection_task=dict(t,crawlBudget=max(1,budget-min(30,max(1,budget//5))))
    try:pages,truncated,coverage=collection.collect(collection_task,a['url'],site_fetch,site_render,Links,plain) if need else ([],False,{})
    finally:
        if browser_session:browser_session.close()
    deadline=(time.monotonic()+min(120,max(1,float(t.get('scriptBudget',30))))) if t.get('crawlMode')=='complete' else started+min(300,max(1,int(t.get('crawlBudget',120))))
    out=[];stamp=dt.datetime.now(dt.timezone.utc).isoformat()
    for typ in t['types']:
        r=dict(type=typ,time=stamp,node=t.get('node','本机'),result='正常',summary='',evidence={},duration=round((time.monotonic()-started)*1000),protocol=t['protocol'])
        try:
            if typ=='PING':
                ok,e=ping(host,t['timeout'],t['protocol']);r.update(result='正常' if ok else '异常',summary='ICMP 可达' if ok else 'ICMP 无响应（可能被网络策略禁用）',evidence=e)
            elif typ=='DNS':
                ips=sorted({x[4][0] for x in socket.getaddrinfo(host,None,socket.AF_INET6 if t['protocol']=='IPv6' else socket.AF_INET)})
                r['evidence']={'previous':baseline.get('dns'),'current':ips};r['summary']='解析记录：'+', '.join(ips)
                if baseline.get('dns') and baseline['dns']!=ips:r['result']='异常'
            elif typ=='证书':
                u=urllib.parse.urlsplit(a['url'])
                if u.scheme!='https':r.update(result='不适用',summary='HTTP 网站无 TLS 证书')
                else:
                    with transport.connect(host,u.port or 443,t['timeout'],t['protocol']) as so:
                        with ssl.create_default_context().wrap_socket(so,server_hostname=host) as ss:
                            cert=ss.getpeercert();expiry=dt.datetime.strptime(cert['notAfter'],'%b %d %H:%M:%S %Y %Z').replace(tzinfo=dt.timezone.utc);days=(expiry-dt.datetime.now(dt.timezone.utc)).days
                            r.update(result='异常' if days<=14 else '正常',summary='证书剩余 %s 天'%days,evidence=dict(daysLeft=days,expiresAt=expiry.isoformat(),connectedIP=ss.getpeername()[0],addressFamily=t['protocol'],tlsVersion=ss.version(),subject=cert.get('subject'),issuer=cert.get('issuer')))
            else:
                evidence=[];failed=[p for p in pages if not p['status'] or p['status']>=400];good=[p for p in pages if p['status'] and p['status']<400];hits=[]
                if typ=='HTTP':
                    r['evidence']['durationMs']=sum(p.get('durationMs',0) for p in pages)/max(1,len(pages))
                    r.update(result=('异常' if any(p.get('status',0)>=400 for p in failed) else ('部分完成' if good else '采集失败')) if failed else ('正常' if good else '采集失败'),summary='采集 %s 页，失败 %s 页'%(len(pages),len(failed)))
                    evidence=[dict(url=p['url'],statusCode=p['status'],connectedIP=p.get('connectedIP'),addressFamily=p.get('addressFamily'),error=p.get('error',''),depth=p.get('depth',0),sources=p.get('discoverySources',[]),networkSettled=p.get('networkSettled'),renderComplete=p.get('renderComplete'),renderDiagnostics=p.get('renderDiagnostics'),requestFailures=p.get('requestFailures',[])[:10],observedRequests=[{**x,'url':x.get('url','')[:500]} for x in p.get('observedRequests',[])[:5]],consoleErrors=p.get('consoleErrors',[])[:5],title=(re.findall(r'<title[^>]*>(.*?)</title>',p['body'],re.I|re.S) or [''])[0][:200]) for p in pages]
                elif typ=='篡改':
                    if t.get('renderMode')=='dynamic' and t.get('_captureVisual'):
                        visual=pages[0] if pages else {}
                        if visual.get('screenshotPath'):r['evidence'].update(screenshot=Path(visual['screenshotPath']).name,screenshotTime=visual.get('screenshotTime'),previousScreenshot=baseline.get('screenshot'),viewport={'width':1440,'height':1000},screenshotSource='本次动态 DOM 同一页面')
                        else:r['evidence']['screenshotError']=visual.get('screenshotError') or visual.get('error') or '动态页面未成功生成截图'
                    text=good[0]['text'] if len(pages)==1 and good else '\n'.join(p['url']+'\n'+p['text'] for p in sorted(good,key=lambda p:p['url']));digest=hashlib.sha256(text.encode()).hexdigest()
                    r['evidence'].update(previousHash=baseline.get('hash'),currentHash=digest,currentText=text[:20000],previousText=baseline.get('text','')[:20000]);r.update(result=('异常' if baseline['hash']!=digest else '正常') if baseline.get('hash') else '待建基线',summary='正文基线比较（需人工确认页面变化）')
                    if failed or truncated:r.update(result='部分完成' if good else '采集失败',summary='正文已采集但覆盖不完整，暂不建立或比较整站基线' if good else '未成功采集正文，无法进行基线比较');r['evidence'].pop('currentHash',None)
                elif typ=='敏感词':
                    matches=match_pages(good,words,options=t.get('wordOptions'),whitelist=t.get('wordWhitelist',''),aliases=t.get('wordAliases',''),exclude_urls=t.get('wordExcludeUrls',''));r['evidence'].update(matches);hits=matches['hits']
                    if not words:r.update(result='未配置',summary='未绑定含词条的敏感词库')
                elif typ=='暗链':
                    analysis=darklinks.analyze(good,t,host);hits=analysis['alerts'];r['evidence']['darkLinks']=analysis;r['evidence']['externalLinks']=[x['strongest'] for x in hits]
                elif typ in ('挂马','仿冒钓鱼'):
                    extra=[]
                    if typ=='仿冒钓鱼':
                        reference=next((p for p in good if '首页' in p.get('discoverySources',[])),None)
                        t=dict(t,_referenceText=reference['text'] if reference else '',_referenceTitle=reference['parsed'].title if reference else '')
                        if t.get('discoverPhishing'):
                            if time.monotonic()<deadline:
                                r['evidence']['discovery']=riskengine.discover_phishing(dict(t,discoveryBudget=min(float(t.get('discoveryBudget',10)),deadline-time.monotonic())),host,fetch)
                            else:r['evidence']['discovery']={'truncated':True,'candidates':[],'notice':'采集时间预算已耗尽，未执行域名发现'}
                        candidate_evidence=[]
                        for candidate in t.get('phishingCandidates','').splitlines()[:20]:
                            if not candidate.strip():continue
                            if time.monotonic()>=deadline:
                                r['evidence']['candidateTruncated']=True;break
                            try:
                                u=urllib.parse.urlsplit(candidate.strip())
                                if u.scheme not in ('https','http') or not u.hostname or u.username or u.password:raise ValueError('候选 URL 无效')
                                cp=fetch(candidate.strip(),max(.1,min(float(t['timeout']),deadline-time.monotonic())),protocol=t['protocol']);pa=Links();pa.feed(cp['body']);cp.update(parsed=pa,text=plain(cp['body']))
                                if cp['status']>=400:raise ValueError('HTTP '+str(cp['status']))
                                extra.append(cp);candidate_evidence.append({'url':cp['url'],'statusCode':cp['status'],'title':pa.title,'sha256':cp.get('sha256'),'inspected':True})
                            except Exception as ex:failed.append(dict(url=candidate,error=str(ex)))
                        r['evidence']['inspectedCandidates']=candidate_evidence
                    hits=[dict(url=p['url'],hits=risk(p,t,typ,host)) for p in good+extra];hits=[h for h in hits if h['hits']]
                    if typ=='挂马' and t.get('deepMalware'):
                        if time.monotonic()<deadline:
                            script_result=riskengine.deep_scripts(good,dict(t,scriptBudget=min(float(t.get('scriptBudget',30)),deadline-time.monotonic())),site_fetch)
                        else:script_result={'scripts':[],'hits':[],'scriptErrors':0,'truncated':True,'scope':'采集时间预算已耗尽'}
                        r['evidence']['scriptAnalysis']={k:v for k,v in script_result.items() if k!='hits'}
                        if script_result['hits']:hits.append({'url':a['url'],'hits':script_result['hits'],'source':'外部脚本静态分析'})
                    total_findings=sum(len(group['hits']) for group in hits)
                    if total_findings>500:
                        ranked=sorted(((group,hit) for group in hits for hit in group['hits']),key=lambda item:item[1].get('score',0),reverse=True)[:500]
                        bounded={}
                        for group,hit in ranked:
                            key=(group['url'],group.get('source',''))
                            bounded.setdefault(key,dict(group,hits=[]))['hits'].append(hit)
                        hits=list(bounded.values())
                    r['evidence'].update(findingCount=total_findings,evidenceTruncated=total_findings>500)
                    for finding in hits:finding['riskScore']=min(100,max(x.get('score',0) for x in finding['hits']))
                    r['evidence'].update(hits=hits[:500],riskScore=max((h['riskScore'] for h in hits),default=0),analysisMode='可解释规则和静态解码；不执行载荷，不等于恶意软件沙箱判定')
                if typ not in ('HTTP','篡改') and r['result']!='未配置':r.update(result='异常' if hits else (('部分完成' if good else '采集失败') if failed else '正常'),summary='发现 %s 项%s'%(len(hits),'风险候选，需人工研判' if typ in ('挂马','暗链','仿冒钓鱼') else '命中'))
                if typ in ('挂马','仿冒钓鱼'):
                    r['summary']='发现 %s 组风险候选 / %s 条规则证据，需人工研判'%(len(hits),r['evidence'].get('findingCount',0))
                    if failed:r['summary']+='；%s 个请求失败'%len(failed)
                if typ=='敏感词' and words:r['summary']='命中 %s 个词条 / %s 次出现；保存 %s 条页面证据'%(r['evidence']['distinctWords'],r['evidence']['totalOccurrences'],len(hits))
                if typ=='暗链':
                    d=r['evidence']['darkLinks'];r['summary']='发现 %s 个去重外链：疑似暗链 %s，待复核 %s，普通外链 %s（普通外链不告警）'%(d['externalCount'],d['alertCount'],d['reviewCount'],d['ordinaryCount'])
                if failed:r['evidence']['failures']=[dict(url=p['url'],error=p.get('error','HTTP '+str(p.get('status',0)))) for p in failed]
                r['evidence'].update(pages=evidence or [dict(url=p['url'],statusCode=p['status'],connectedIP=p.get('connectedIP'),addressFamily=p.get('addressFamily'),error=p.get('error',''),depth=p.get('depth',0),sources=p.get('discoverySources',[]),networkSettled=p.get('networkSettled'),renderComplete=p.get('renderComplete'),renderDiagnostics=p.get('renderDiagnostics'),requestFailures=p.get('requestFailures',[])[:10],observedRequests=[{**x,'url':x.get('url','')[:500]} for x in p.get('observedRequests',[])[:5]],consoleErrors=p.get('consoleErrors',[])[:5]) for p in pages],truncated=truncated,coverage=coverage,renderMode=t.get('renderMode','static'))
                incomplete=bool(r['evidence'].get('darkLinks',{}).get('truncated')) or bool(r['evidence'].get('scanTruncated')) or bool(r['evidence'].get('unboundAliases')) or truncated or any((p.get('renderComplete') is False or ('renderComplete' not in p and p.get('networkSettled') is False)) for p in pages) or bool(r['evidence'].get('candidateTruncated')) or bool(r['evidence'].get('discovery',{}).get('truncated'))
                script_stats=r['evidence'].get('scriptAnalysis',{})
                incomplete=incomplete or bool(script_stats.get('truncated')) or bool(script_stats.get('scriptErrors')) or bool(script_stats.get('skippedScripts'))
                if incomplete:r['evidence']['truncated']=True
                if not good and r['result']=='正常':r.update(result='采集失败',summary='未成功采集页面，不能判断风险')
                if incomplete and r['result']=='正常':r.update(result='部分完成',summary=r['summary']+'；达到采集边界，未覆盖所有页面')
                if typ=='仿冒钓鱼' and t.get('discoverPhishing'):
                    d=r['evidence'].get('discovery',{});
                    if d.get('resolved') and r['result']=='正常':r['result']='部分完成'
                    r['summary']+='；发现 %s 个 DNS 已解析候选（待研判）'%d.get('resolved',0)
                if typ=='仿冒钓鱼' and not t.get('discoverPhishing') and not t.get('phishingCandidates') and not t.get('brandKeywords') and not hits:r.update(result='未配置',summary='仅检查本站跨域密码表单；请配置品牌词与已授权候选地址以进行仿冒比对')
        except Exception as e:r.update(result='采集失败',summary=str(e)[:500])
        out.append(r)
    return out

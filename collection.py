"""Bounded, same-origin collection with explainable discovery coverage."""
import hashlib,json,re,fnmatch,time,urllib.parse,urllib.robotparser,xml.etree.ElementTree as ET
from collections import deque
import crawlcheckpoint

SKIP_EXTENSIONS=('.pdf','.zip','.rar','.7z','.exe','.dmg','.mp4','.mp3','.png','.jpg','.jpeg','.gif','.webp','.woff','.woff2')
def origin(url):
 u=urllib.parse.urlsplit(url);return u.scheme,u.hostname,u.port or (443 if u.scheme=='https' else 80)
def normalized(url,base,hash_routes=False,strip_tracking=True):
 u=urllib.parse.urlsplit(urllib.parse.urljoin(base,url.strip()))
 if u.scheme not in ('http','https') or not u.hostname or u.username or u.password:return None
 pairs=urllib.parse.parse_qsl(u.query,keep_blank_values=True);query=u.query
 if strip_tracking:
  kept=[(k,v) for k,v in pairs if not k.lower().startswith('utm_') and k.lower() not in ('fbclid','gclid')]
  if len(kept)!=len(pairs):query=urllib.parse.urlencode(kept)
 fragment=u.fragment if hash_routes and u.fragment.startswith(('/','!/')) else ''
 result=urllib.parse.urlunsplit((u.scheme,u.netloc.lower(),u.path or '/',query,fragment))
 return result if len(result)<=4096 else None

def collect(t,url,fetch,render,parser,plain):
 complete=t.get('crawlMode')=='complete' and t.get('scope')=='全站'
 started=time.monotonic();budget=min(300,max(1,int(t.get('crawlBudget',120))))
 if complete:budget=max(budget,float(t['timeout'])+1)
 deadline=started+budget
 limit=min(100,max(1,int(t.get('maxPages',20)))) if t.get('scope')=='全站' else 1
 if complete:limit=min(1000,max(1,int(t.get('completeMaxPages',1000))))
 depth=min(20,max(0,int(t.get('completeMaxDepth',20)))) if complete else min(5,max(0,int(t.get('maxDepth',2))));full=t.get('scope')=='全站'
 batches=1;batch_pages=0;resumed=False
 checkpoint=crawlcheckpoint.Store(t['_checkpointPath']) if complete and t.get('_checkpointPath') else None
 checkpoint_key=hashlib.sha256(json.dumps({k:v for k,v in t.items() if not k.startswith('_') and k not in ('lastStatus','lastRun','nextRun','failCounts','monitorStarted','enabled')},sort_keys=True).encode()).hexdigest()+url
 hashes=t.get('renderMode')=='dynamic' and bool(t.get('includeHashRoutes'))
 base=normalized(url,url,hashes,False);allowed=origin(base)
 queue=deque();discovered={};pages=[];visited=set();reasons=set();metadata=[];excluded=set();robots_denied=set();unsupported=set();outside=set();errors=[];robots=None
 excludes=[x.strip() for x in t.get('exclude','').splitlines() if x.strip()]
 def timeout():
  left=deadline-time.monotonic()
  if left<=0:raise TimeoutError('达到采集时间预算')
  return max(.1,min(float(t['timeout']),left))
 def discover(raw,parent,level,source,source_page=None):
  try:v=normalized(raw,parent,hashes,bool(t.get('stripTracking',True)))
  except (ValueError,TypeError):return
  if not v:return
  if origin(v)!=allowed:
   if len(outside)<1000:outside.add(v)
   return
  if any(fnmatch.fnmatch(v,x) or x in v for x in excludes):excluded.add(v);return
  if urllib.parse.urlsplit(v).path.lower().endswith(SKIP_EXTENSIONS):unsupported.add(v);return
  if v in discovered:
   if source not in discovered[v]['sources']:discovered[v]['sources'].append(source)
   if level<discovered[v]['depth']:
    discovered[v]['depth']=level
    if level<=depth and v not in visited:queue.append((v,level))
   return
  if len(discovered)>=1000:reasons.add('发现地址达到 1000 条上限');return
  discovered[v]={'url':v,'depth':level,'sources':[source],'parent':source_page or parent}
  if level<=depth:queue.append((v,level))
  else:reasons.add('链接深度上限')
 discover(base,base,0,'首页')
 if full:
  for seed in t.get('seedUrls','').splitlines():
   if seed.strip():discover(seed,base,0,'额外入口')
 sitemaps=[]
 discovery_deadline=min(deadline,started+max(1,min(30,budget/4)))
 def discovery_timeout():return max(.1,min(timeout(),discovery_deadline-time.monotonic()))
 if full and (t.get('discoverSitemap') or t.get('respectRobots')):
  robot_url=urllib.parse.urljoin(base,'/robots.txt')
  try:
   p=fetch(robot_url,discovery_timeout());metadata.append({'url':robot_url,'statusCode':p['status'],'source':'robots.txt'})
   if p['status']==200:
    if t.get('respectRobots'):
     robots=urllib.robotparser.RobotFileParser();robots.parse(p['body'].splitlines())
    if t.get('discoverSitemap'):
     sitemaps += [line.split(':',1)[1].strip() for line in p['body'].splitlines() if line.lower().startswith('sitemap:')][:8]
   elif p['status'] not in (404,410):errors.append({'url':robot_url,'error':'HTTP '+str(p['status'])})
  except Exception as ex:errors.append({'url':robot_url,'error':str(ex)[:300]})
 if full and t.get('discoverSitemap'):
  sitemaps+=([x.strip() for x in t.get('sitemapUrls','').splitlines() if x.strip()] or [urllib.parse.urljoin(base,'/sitemap.xml')])
  maps=deque(sitemaps);seen_maps=set()
  while maps and len(seen_maps)<8 and time.monotonic()<discovery_deadline:
   raw=maps.popleft();u=normalized(raw,base)
   if not u or origin(u)!=allowed:metadata.append({'url':raw,'error':'站点地图超出同源范围'});continue
   if u in seen_maps:continue
   seen_maps.add(u)
   try:
    p=fetch(u,discovery_timeout());metadata.append({'url':u,'statusCode':p['status'],'source':'sitemap'})
    if p['status']!=200:
     if p['status'] not in (404,410):errors.append({'url':u,'error':'HTTP '+str(p['status'])})
     continue
    if re.search(r'<(?:!doctype\s+html|html\b)',p['body'][:2000],re.I):
     metadata[-1]['notice']='返回 HTML 页面，非 XML 站点地图，已跳过'
     continue
    if '<!DOCTYPE' in p['body'].upper() or '<!ENTITY' in p['body'].upper():raise ValueError('不支持含 DTD / ENTITY 的站点地图')
    root=ET.fromstring(p['body']);kind=root.tag.rsplit('}',1)[-1]
    if kind not in ('sitemapindex','urlset'):raise ValueError('未知站点地图格式')
    for element in root:
     locations=[x.text.strip() for x in element if x.tag.rsplit('}',1)[-1]=='loc' and x.text]
     for location in locations:
      if kind=='sitemapindex':
       if len(maps)<100:maps.append(location)
       else:reasons.add('站点地图队列上限')
      else:discover(location,u,0,'sitemap')
   except Exception as ex:errors.append({'url':u,'error':str(ex)[:300]})
  if maps:reasons.add('站点地图数量或时间上限')
 if checkpoint:
  saved=checkpoint.load(checkpoint_key)
  if saved:
   queue=deque((u,d) for u,d in saved['queue']);discovered=saved['discovered'];visited=set(saved['visited']);pages=saved['pages'];reasons=set(saved['reasons']);metadata=saved['metadata'];errors=saved['errors'];robots_denied=set(saved['robotsDenied']);unsupported=set(saved['unsupported']);outside=set(saved['outside']);excluded=set(saved['excluded']);batches=saved.get('batches',1);resumed=True;reasons.discard('浏览器环境不可用，已停止后续渲染')
   for page in pages:
    parsed=parser();parsed.feed(page.get('body',''));page['parsed']=parsed
 def persist(page=None):
  if checkpoint:checkpoint.save({'key':checkpoint_key,'queue':list(queue),'discovered':discovered,'visited':list(visited),'reasons':sorted(reasons),'metadata':metadata,'errors':errors,'robotsDenied':list(robots_denied),'unsupported':list(unsupported),'outside':list(outside),'excluded':list(excluded),'batches':batches},page)
 persist()
 while queue and len(pages)<limit:
  if deadline-time.monotonic()<(float(t['timeout'])+1 if complete else min(.5,float(t['timeout'])/10)) or (complete and batch_pages>=int(t.get('maxPages',20))):
   if complete:deadline=time.monotonic()+budget;batches+=1;batch_pages=0;persist()
   else:reasons.add('采集时间预算');break
  u,d=queue.popleft()
  if u in visited:continue
  if robots and not robots.can_fetch('SiteWatch',u):robots_denied.add(u);continue
  visited.add(u);info=discovered[u]
  try:
   page_started=time.monotonic()
   attempts=2 if complete else 1
   for attempt in range(attempts):
    try:
     p=(render if t.get('renderMode')=='dynamic' else fetch)(u,timeout());break
    except Exception as ex:
     if getattr(ex,'render_fatal',False) or attempt+1==attempts:raise
     if deadline-time.monotonic()<float(t['timeout']):deadline=time.monotonic()+budget;batches+=1;batch_pages=0
   if origin(p['url'])!=allowed:raise ValueError('导航超出同源采集范围')
   p.update(requestedUrl=u,depth=d,durationMs=round((time.monotonic()-page_started)*1000),discoverySources=info['sources'],parentUrl=info['parent'])
   if p.get('renderComplete') is False:reasons.add('动态页面未完整就绪或懒加载达到边界')
   elif 'renderComplete' not in p and p.get('networkSettled') is False:reasons.add('动态页面网络尚未稳定')
   parsed=parser();parsed.feed(p['body']);p.update(parsed=parsed,text=plain(p['body']));pages.append(p)
   if full and 'html' in p.get('contentType','').lower():
    link_base=urllib.parse.urljoin(p['url'],getattr(parsed,'baseHref',''))
    for link in parsed.links:discover(link,link_base,d+1,'页面链接',p['url'])
    if t.get('includeFrames'):
     for res in parsed.resources:
      if res['tag']=='iframe':discover(res['url'],link_base,d+1,'iframe',p['url'])
  except Exception as ex:
   pages.append(dict(url=u,requestedUrl=u,status=0,error=str(ex)[:1000],body='',text='',parsed=parser(),depth=d,discoverySources=info['sources']))
   if getattr(ex,'render_fatal',False):
    pages.pop();visited.remove(u);queue.appendleft((u,d));reasons.add('浏览器环境不可用，已停止后续渲染');persist();break
  batch_pages+=1;persist(pages[-1])
 pending=[v for v in discovered if v not in visited and v not in robots_denied]
 if pending and queue:reasons.add('采集页数上限' if len(pages)>=limit else '采集时间预算')
 if not any(discovered[v]['depth']>depth for v in pending):reasons.discard('链接深度上限')
 if robots_denied:reasons.add('robots 禁止访问部分页面')
 if errors:reasons.add('发现源读取失败')
 persist()
 coverage={'crawlMode':'complete' if complete else 'bounded','batches':batches,'resumed':resumed,'scopeFinished':not queue,'mode':'已发现地址覆盖（不代表全网或全站已穷尽）','discovered':len(discovered),'visited':len(pages),'succeeded':sum(0<p['status']<400 for p in pages),'failed':sum(not p['status'] or p['status']>=400 for p in pages),'pending':len(pending),'excluded':len(excluded),'robotsDenied':len(robots_denied),'unsupportedDocuments':len(unsupported),'offOriginLinks':len(outside),'stopReasons':sorted(reasons),'pendingUrls':pending[:50],'deniedUrls':sorted(robots_denied)[:20],'unsupportedUrls':sorted(unsupported)[:20],'discoveryRequests':metadata[:20],'discoveryErrors':errors[:20],'durationMs':round((time.monotonic()-started)*1000),'sources':{source:sum(source in x['sources'] for x in discovered.values()) for source in ('首页','额外入口','sitemap','页面链接','iframe')}}
 return pages,bool(reasons),coverage

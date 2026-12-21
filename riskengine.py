"""Explainable static content analysis. Never executes decoded payloads."""
import base64,concurrent.futures,ipaddress,json,difflib,hashlib,re,socket,time,urllib.parse
DNS_POOL=concurrent.futures.ThreadPoolExecutor(max_workers=4,thread_name_prefix='sitewatch-dns')

def domain_matches(host,entries):
 host=(host or '').lower().rstrip('.')
 return any(host==v or (v.startswith('*.') and host.endswith(v[1:]) and host!=v[2:]) for v in entries)
def lines(value):return [x.strip() for x in (value or '').splitlines() if x.strip()]
def indicators(t,url):
 host=urllib.parse.urlsplit(url).hostname or '';matched=[]
 for value in lines(t.get('malwareIndicators')):
  v=value.lower()
  if v==host or v==url.lower() or (v.startswith('*.') and domain_matches(host,[v])):matched.append(value)
 return matched

def script_findings(source,location,hash_value=None,hashes=()):
 source=source[:200000];findings=[]
 if hash_value and hash_value.lower() in hashes:findings.append({'ruleId':'MAL-HASH','rule':'脚本 SHA-256 命中自定义恶意哈希','severity':'高','score':95,'resource':location,'sha256':hash_value})
 patterns=[('MAL-ENCODED-EXEC','解码结果直接执行',r'(?:eval|Function)\s*\(\s*(?:atob|unescape|decodeURIComponent)\s*\(',70),('MAL-DECODE-WRITE','解码后写入 HTML',r'document\.write(?:ln)?\s*\(\s*(?:unescape|atob)\s*\(',65),('MAL-CHARCODE','字符码组合与动态执行',r'(?:eval|Function)\s*\([^;\n]{0,200}String\.fromCharCode',60),('MAL-MINER','浏览器挖矿组件引用',r'\b(?:CoinHive|CryptoLoot|coinimp)\b',65)]
 for rid,label,pattern,score in patterns:
  match=re.search(pattern,source,re.I)
  if match:findings.append({'ruleId':rid,'rule':label,'severity':'中','score':score,'resource':location,'context':source[max(0,match.start()-60):match.end()+180]})
 if len(re.findall(r'\\x[0-9a-f]{2}|\\u[0-9a-f]{4}',source,re.I))>=20 and re.search(r'\b(?:eval|Function)\s*\(',source):findings.append({'ruleId':'MAL-OBFUSCATION','rule':'高密度转义与动态执行组合','severity':'中','score':55,'resource':location})
 # Decode only constant strings, at most 3 layers / 64KB each, without evaluation.
 decoded=[];current=source
 for layer in range(3):
  candidates=re.findall(r'\batob\s*\(\s*[\"\x27]([A-Za-z0-9+/=]{16,90000})[\"\x27]\s*\)',current)[:4]
  fragments=[]
  for encoded in candidates:
   try:
    raw=base64.b64decode(encoded,validate=True)
    if len(raw)>65536:continue
    text=raw.decode('utf-8',errors='replace');fragments.append(text)
    if re.search(r'(?:<iframe|<script|document\.write|\beval\s*\(|\bfetch\s*\(|XMLHttpRequest|location\.(?:href|replace))',text,re.I):decoded.append({'ruleId':'MAL-DECODED-CONTENT','rule':'常量 Base64 解码含脚本或导航片段','severity':'中','score':60,'resource':location,'decodeLayer':layer+1,'decodedSha256':hashlib.sha256(raw).hexdigest(),'context':text[:400]})
   except (ValueError,UnicodeError):continue
  if not fragments:break
  current='\n'.join(fragments)
 return findings+decoded

def page_base(p):return urllib.parse.urljoin(p['url'],getattr(p['parsed'],'baseHref',''))

def malware_page(p,t,host):
 hits=[];parsed=p['parsed'];hashes={x.lower() for x in lines(t.get('malwareHashes'))}
 for resource in parsed.resources:
  url=urllib.parse.urljoin(page_base(p),resource['url']);matched=indicators(t,url)
  if matched:hits.append({'ruleId':'MAL-IOC','rule':'自定义恶意资源指标','resource':url,'tag':resource['tag'],'indicators':matched,'severity':'高','score':90})
  if resource['tag']=='iframe' and resource.get('hidden'):hits.append({'ruleId':'MAL-HIDDEN-FRAME','rule':'隐藏 iframe 候选','resource':url,'severity':'低','score':35})
 for index,script in enumerate(parsed.scripts):
  if not script.get('src'):
   text=script.get('body','');hits.extend(script_findings(text,p['url']+'#inline-'+str(index+1),hashlib.sha256(text.encode()).hexdigest(),hashes))
 for refresh in getattr(parsed,'refreshes',[]):
  dest=urllib.parse.urljoin(page_base(p),refresh);matched=indicators(t,dest)
  if matched:hits.append({'ruleId':'MAL-REFRESH-IOC','rule':'刷新跳转命中恶意资源指标','resource':dest,'score':90,'severity':'高'})
 return hits

def deep_scripts(pages,t,fetch):
 limit=min(30,max(1,int(t.get('scriptLimit',15))));deadline=time.monotonic()+min(120,max(1,int(t.get('scriptBudget',30))));allowed=set(lines(t.get('resourceDomains')));hashes={x.lower() for x in lines(t.get('malwareHashes'))}
 seen=set();queue=[];evidence=[];hits=[];skipped=[];truncated=False
 for p in pages:
  for resource in p['parsed'].resources:
   if resource['tag']=='script':queue.append((urllib.parse.urljoin(page_base(p),resource['url']),p['url'],0))
 while queue and len(evidence)<limit:
  if time.monotonic()>=deadline:truncated=True;break
  url,page,depth=queue.pop(0)
  if url in seen:continue
  seen.add(url);u=urllib.parse.urlsplit(url)
  same=u.hostname==urllib.parse.urlsplit(page).hostname
  if u.scheme not in ('http','https') or u.username or u.password or not (same or domain_matches(u.hostname,allowed)):
   skipped.append({'url':url,'reason':'第三方资源不在配置的采集域名范围'});continue
  try:
   p=fetch(url,max(.1,min(float(t['timeout']),deadline-time.monotonic())))
   if p['status']>=400:raise ValueError('HTTP '+str(p['status']))
   text=p['body'];digest=p.get('sha256') or hashlib.sha256(text.encode()).hexdigest();found=script_findings(text,url,digest,hashes)
   evidence.append({'url':url,'page':page,'statusCode':p['status'],'sha256':digest,'bytes':p.get('bytes',0),'findings':len(found),'depth':depth});hits.extend(dict(x,page=page) for x in found)
   # Static literal imports only; no execution and one extra dependency layer.
   if depth==0:
    imports=re.findall(r'(?:\bfrom\s*|\bimport\s*(?:\(\s*)?|\bimportScripts\s*\()\s*[\"\x27]([^\"\x27]{1,1024})[\"\x27]',text)[:20]
    for value in imports:
     if value.startswith(('./','../','/','https://','http://')):queue.append((urllib.parse.urljoin(url,value),page,1))
  except Exception as ex:evidence.append({'url':url,'page':page,'error':str(ex)[:300]})
 return {'scripts':evidence,'skippedScripts':skipped[:50],'scriptErrors':sum('error' in x for x in evidence),'truncated':truncated or bool(queue),'hits':hits[:500],'scope':'同主机及显式资源域名；外部脚本 + 一层静态依赖，不执行解码载荷'}

def phishing_page(p,t,host):
 trusted={host.lower()}|{x.lower() for x in lines(t.get('trustedDomains'))};domain=urllib.parse.urlsplit(p['url']).hostname or '';untrusted=not domain_matches(domain,trusted)
 brands=[x for x in lines(t.get('brandKeywords')) if x.casefold() in p['text'].casefold()];hits=[]
 password=bool(re.search(r'<input\b[^>]*type\s*=\s*[\"\x27]?password',p['body'],re.I))
 resolved_forms=[urllib.parse.urljoin(page_base(p),x) if x else p['url'] for x in p['parsed'].forms]
 external=[x for x in resolved_forms if urllib.parse.urlsplit(x).scheme in ('http','https') and not domain_matches(urllib.parse.urlsplit(x).hostname,trusted)]
 if password and external:hits.append({'ruleId':'PHISH-CREDENTIALS','rule':'密码表单提交到非信任域名','actions':external[:10],'score':80,'severity':'高'})
 if untrusted and brands and password:hits.append({'ruleId':'PHISH-BRAND-LOGIN','rule':'非信任域名同时使用品牌词和密码输入','brands':brands[:10],'score':70,'severity':'高'})
 reference=t.get('_referenceText','')[:12000];text=p['text'][:12000]
 similarity=difflib.SequenceMatcher(None,reference,text).ratio() if reference and text else 0
 if untrusted and len(reference)>=40 and similarity>=float(t.get('similarityThreshold',.85)):hits.append({'ruleId':'PHISH-SIMILAR-TEXT','rule':'与品牌站正文高度相似','similarity':round(similarity,3),'score':55,'severity':'中'})
 title=getattr(p['parsed'],'title','').strip();ref=t.get('_referenceTitle','').strip()
 if untrusted and title and ref and title.casefold()==ref.casefold() and brands:hits.append({'ruleId':'PHISH-TITLE','rule':'标题与品牌站相同且含品牌词','title':title[:200],'score':35,'severity':'低'})
 return hits

def variants(domain,suffixes=()):
 domain=domain.lower().strip().removeprefix('www.');parts=domain.split('.')
 if len(parts)<2:return []
 label=parts[0];tail='.'.join(parts[1:]);out=[];seen={domain}
 def add(value,reason):
  candidate=value+'.'+tail
  if candidate not in seen and 1<=len(value)<=63 and re.fullmatch(r'[a-z0-9](?:[a-z0-9-]*[a-z0-9])?',value):seen.add(candidate);out.append({'domain':candidate,'reason':reason})
 # Put diverse transformations first so small limits are not all deletion variants.
 if len(label)>1:add(label[1:],'首字符遗漏');add(label[:-1],'末字符遗漏');add(label[1]+label[0]+label[2:],'相邻字符交换')
 add(label+'-login','登录诱导后缀');add(label+'-secure','安全诱导后缀');add(label+'online','服务诱导后缀')
 for a,b in [('o','0'),('l','1'),('i','1'),('m','rn')]:
  if a in label:add(label.replace(a,b,1),'易混淆字符替换')
 for suffix in suffixes:
  candidate=label+'.'+suffix
  if candidate not in seen:seen.add(candidate);out.append({'domain':candidate,'reason':'顶级域名替换'})
 for i in range(len(label)):
  add(label[:i]+label[i+1:],'字符遗漏');add(label[:i]+label[i]*2+label[i+1:],'字符重复')
  if i+1<len(label):add(label[:i]+label[i+1]+label[i]+label[i+2:],'相邻字符交换')
 return out[:100]

def discover_phishing(t,host,fetch=None):
 if t.get('_nodeHosts'):return {'candidates':[],'truncated':True,'notice':'远程节点只允许显式主机范围，请使用本机执行易混淆域名发现'}
 base=(t.get('brandDomain') or host).strip().lower()
 try:ipaddress.ip_address(base);return {'candidates':[],'truncated':True,'notice':'资产主机为 IP，请先填写受保护的品牌域名'}
 except ValueError:pass
 if '.' not in base:return {'candidates':[],'truncated':True,'notice':'请填写完整的受保护品牌域名'}
 limit=min(40,max(1,int(t.get('discoveryLimit',20))));trusted={host,base}|set(lines(t.get('trustedDomains')))
 started=time.monotonic();budget=min(30,float(t.get('discoveryBudget',10)));certificate={'enabled':bool(t.get('certificateDiscovery')),'provider':'crt.sh','status':'未启用'};cert_candidates=[]
 if t.get('certificateDiscovery'):
  try:
   if fetch is None:raise ValueError('证书查询适配器不可用')
   keyword=base.removeprefix('www.').split('.')[0]
   if len(keyword)<3:raise ValueError('品牌关键词少于 3 字符，证书查询范围过宽')
   query='https://crt.sh/?'+urllib.parse.urlencode({'q':'%'+keyword+'%','output':'json','exclude':'expired'})
   response=fetch(query,max(.1,min(float(t['timeout']),budget/2)))
   if response['status']!=200:raise ValueError('HTTP '+str(response['status']))
   records=json.loads(response['body'])
   if not isinstance(records,list):raise ValueError('证书服务返回非列表数据')
   seen=set()
   for record in records[:2000]:
    if not isinstance(record,dict):continue
    for raw in str(record.get('name_value','')).splitlines()[:50]:
     name=raw.lower().strip().removeprefix('*.')
     if not re.fullmatch(r'[a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?',name) or '.' not in name or '..' in name or name in seen or name==base or name.endswith('.'+base) or domain_matches(name,trusted):continue
     seen.add(name);cert_candidates.append({'domain':name,'reason':'公开透明证书包含品牌域名关键词','source':'crt.sh 透明证书 + DNS','certificateId':str(record.get('id',''))[:30],'certificateNotBefore':str(record.get('not_before',''))[:40]})
     if len(cert_candidates)>=limit:break
    if len(cert_candidates)>=limit:break
   certificate.update(status='成功',queryKeyword=keyword,returnedRecords=len(records),candidateCount=len(cert_candidates),truncated=len(records)>2000 or len(cert_candidates)>=limit)
  except Exception as ex:certificate.update(status='查询失败',error=str(ex)[:300],truncated=True)
 generated=[x for x in variants(base,lines(t.get('discoverySuffixes'))) if not domain_matches(x['domain'],trusted)]
 candidates=[];seen_domains=set()
 for x in cert_candidates+generated:
  if x['domain'] not in seen_domains:seen_domains.add(x['domain']);candidates.append(x)
  if len(candidates)>=limit:break
 future={DNS_POOL.submit(socket.getaddrinfo,x['domain'],443,socket.AF_UNSPEC,socket.SOCK_STREAM):x for x in candidates};done,pending=concurrent.futures.wait(future,timeout=max(0,budget-(time.monotonic()-started)))
 rows=[]
 for f,x in future.items():
  row=dict(x,url='https://'+x['domain']+'/',source=x.get('source','易混淆域名生成 + DNS'),classification='未判定（DNS 结果不等于仿冒）',inspected=False)
  if f in pending:f.cancel();row.update(status='超时',addresses=[])
  else:
   try:row.update(status='已解析',addresses=sorted({r[4][0] for r in f.result()}))
   except socket.gaierror as ex:row.update(status='未解析' if ex.errno==socket.EAI_NONAME else '解析失败',addresses=[],error=str(ex)[:200])
   except Exception as ex:row.update(status='解析失败',addresses=[],error=str(ex)[:200])
  rows.append(row)
 return {'baseDomain':base,'generated':len(candidates),'resolved':sum(x['status']=='已解析' for x in rows),'candidates':rows,'certificateSearch':certificate,'truncated':bool(certificate.get('truncated')) or bool(pending) or any(x['status']=='解析失败' for x in rows),'notice':'生成、公开证书线索与 DNS 均只覆盖有限候选，不代表全网穷尽；候选不会自动访问，需加入任务候选地址后分析。'}

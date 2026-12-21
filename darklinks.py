"""External-link inventory and explainable suspicious-link triage, without visiting targets."""
import re,urllib.parse
from html.parser import HTMLParser
import riskengine
VOID={'area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr'}
DEFAULT_TERMS=['博彩','赌博','送彩金','真人娱乐城','色情直播','办假证']
def hidden_reasons(attrs):
 style=attrs.get('style','');reasons=[]
 if 'hidden' in attrs:reasons.append('hidden 属性')
 for pattern,label in [(r'display\s*:\s*none','display:none'),(r'visibility\s*:\s*(?:hidden|collapse)','visibility:hidden'),(r'opacity\s*:\s*0(?:\.0+)?\s*(?:!important\s*)?(?:;|$)','透明度为零'),(r'font-size\s*:\s*[01](?:px|pt)\b','极小字体'),(r'(?:left|top|text-indent)\s*:\s*-\d{4,}(?:px|em)','移出可视区域')]:
  if re.search(pattern,style,re.I):reasons.append(label)
 return reasons
class Anchors(HTMLParser):
 def __init__(self):super().__init__(convert_charrefs=True);self.stack=[];self.rows=[];self.current=None;self.base=''
 def handle_starttag(self,tag,attrs):
  a=dict(attrs);reasons=hidden_reasons(a);nav=tag=='nav' or a.get('role') in ('navigation','menu','menubar')
  inherited=[v for x in self.stack for v in x['hidden']];in_nav=nav or any(x['nav'] for x in self.stack)
  if tag=='base' and not self.base:self.base=a.get('href','')
  if tag=='a' and a.get('href'):
   row={'url':a['href'],'text':'','hiddenReasons':list(dict.fromkeys(inherited+reasons)),'inNavigation':in_nav,'selector':(tag+'#'+a['id']) if a.get('id') else ' > '.join(x['tag'] for x in self.stack[-5:])+(' > ' if self.stack else '')+'a','snippet':self.get_starttag_text()[:600],'source':'静态 HTML'}
   self.current=row;self.rows.append(row)
  if tag not in VOID:self.stack.append({'tag':tag,'hidden':reasons,'nav':nav})
 def handle_startendtag(self,tag,attrs):self.handle_starttag(tag,attrs);self.handle_endtag(tag)
 def handle_endtag(self,tag):
  if tag=='a':self.current=None
  for i in range(len(self.stack)-1,-1,-1):
   if self.stack[i]['tag']==tag:del self.stack[i:];break
 def handle_data(self,text):
  if self.current:self.current['text']=(self.current['text']+text)[:200]
def analyze(pages,task,host):
 trusted=[x.lower().rstrip('.') for x in riskengine.lines(task.get('whiteDomains',''))];host=host.lower().rstrip('.')
 terms=riskengine.lines(task.get('darkLinkKeywords','')) or DEFAULT_TERMS
 groups={};truncated=False;occurrences=0;trusted_count=0
 for page in pages:
  parser=Anchors();parser.feed(page.get('body',''));base=urllib.parse.urljoin(page['url'],parser.base)
  observations=page.get('linkObservations')
  rows=observations if isinstance(observations,list) else parser.rows
  if page.get('linkObservationsTruncated'):truncated=True
  for row in rows:
   try:
    url=urllib.parse.urljoin(base,row.get('url',''));parts=urllib.parse.urlsplit(url);target=(parts.hostname or '').lower().rstrip('.')
    if parts.scheme not in ('http','https') or not target:continue
    if target==host or riskengine.domain_matches(target,trusted):trusted_count+=1;continue
    # Do not persist credentials accidentally embedded in a link.
    if parts.username or parts.password:url=urllib.parse.urlunsplit((parts.scheme,target+(':'+str(parts.port) if parts.port else ''),parts.path,parts.query,parts.fragment))
   except ValueError:continue
   occurrences+=1;key=urllib.parse.urldefrag(url)[0]
   if key not in groups and len(groups)>=2000:truncated=True;continue
   reasons=list(dict.fromkeys(row.get('hiddenReasons',[])))[:12];text=row.get('text','').strip()[:200];matched=[w for w in terms if w.casefold() in (text+' '+urllib.parse.unquote(url)).casefold()][:10]
   indicators=riskengine.indicators(task,url);score=100 if indicators else (60 if matched else 0)
   if reasons:score+=10 if row.get('inNavigation') else 25
   score=min(100,score);rules=[]
   if indicators:rules.append('命中配置的恶意域名或 URL 指标')
   if matched:rules.append('链接文字或地址命中可疑词：'+'、'.join(matched))
   if reasons:rules.append(('导航或菜单内隐藏（可能为正常交互）' if row.get('inNavigation') else '隐藏链接：'+'、'.join(reasons)))
   evidence={'page':page['url'],'url':key,'text':text,'score':score,'reasons':rules,'hiddenReasons':reasons,'selector':row.get('selector','')[:500],'snippet':row.get('snippet','')[:600],'source':row.get('source','动态 DOM'),'inNavigation':bool(row.get('inNavigation'))}
   item=groups.setdefault(key,{'url':key,'count':0,'pageCount':0,'pages':[],'_seenPages':set(),'score':score,'examples':[]})
   item['count']+=1;item['score']=max(item['score'],score)
   if page['url'] not in item['_seenPages']:
    item['_seenPages'].add(page['url'])
    if len(item['pages'])<20:item['pages'].append(page['url'])
    item['pageCount']+=1
   if len(item['examples'])<5:item['examples'].append(evidence)
   # Always retain the strongest observation, even when a normal link was seen first.
   if not item.get('strongest') or score>item['strongest']['score']:item['strongest']=evidence
 for item in groups.values():item.pop('_seenPages',None)
 alerts=[x for x in groups.values() if x['score']>=70];review=[x for x in groups.values() if 0<x['score']<70];ordinary=[x for x in groups.values() if x['score']==0]
 def compact(items):return sorted(items,key=lambda x:-x['score'])[:200]
 return {'version':2,'ruleDescription':'普通外链不告警；恶意指标，或隐藏与可疑词组合达到 70 分才告警。分值为规则强度，不是恶意概率。','externalCount':len(groups),'occurrences':occurrences,'trustedOccurrences':trusted_count,'alertCount':len(alerts),'reviewCount':len(review),'ordinaryCount':len(ordinary),'alerts':compact(alerts),'review':compact(review),'ordinary':compact(ordinary),'truncated':truncated or any(len(x)>200 for x in (alerts,review,ordinary)),'keywords':terms,'notice':'不访问外链目标，不判断目标最终跳转或实时信誉；静态模式只能识别 HTML 属性和内联样式。'}

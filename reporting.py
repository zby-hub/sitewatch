"""Immutable, filtered report snapshots and portable HTML/DOCX/CSV exports."""
import collections,copy,csv,datetime as dt,hashlib,html,io,json,re,zipfile
from xml.sax.saxutils import escape as xml_escape
TEMPLATES={'executive':'管理摘要','technical':'技术明细','audit':'审计留痕'}
RECOMMEND={'HTTP':'复核失败页面、网络链路与服务健康，再确认恢复。','PING':'结合 HTTP 判断；ICMP 禁用不等于网站离线。','证书':'检查证书有效期、证书链与域名，安排更新。','DNS':'核对变更单及权威解析，人工确认新的基线。','篡改':'对照已批准基线与发布记录，保留差异证据。','敏感词':'查看原文上下文，必要时配置短语白名单或别名。','挂马':'复核脚本来源和哈希，在隔离环境进一步分析候选。','仿冒钓鱼':'复核品牌、表单去向与域名权属，确认后再处置。','暗链':'核对链接业务用途和允许域名，人工判定异常。'}
TZ=dt.timezone(dt.timedelta(hours=8))
EXPORT_VERSION='2026-12-02-web-scope-v4'

def filename(r,format):
 if format not in ('html','pdf','docx','csv','json'):raise ValueError('报告格式无效')
 config=r.get('config',{});start=config.get('start');end=config.get('end')
 date_tag=(start.replace('-','')+'-'+end.replace('-','')) if start and end else ('自'+start.replace('-','') if start else '截至'+end.replace('-','') if end else '全部数据')
 if not start or not end:date_tag+='_生成'+date_of(r.get('createdAt')).replace('-','')
 name=re.sub(r'[\x00-\x1f\\/:*?"<>|]','_',r.get('name') or '网站安全监测报告').strip(' .')[:120] or '网站安全监测报告'
 return name+'_'+date_tag+'.'+format
def date_of(value):
 try:return dt.datetime.fromisoformat(str(value).replace('Z','+00:00')).astimezone(TZ).date().isoformat()
 except (ValueError,TypeError):return str(value or '')[:10]
def validate(config):
 if not isinstance(config,dict):raise ValueError('报告配置无效')
 from report_period import resolve
 resolve(config)
 if not isinstance(config.get('name','网站监测报告'),str) or not 1<=len(config.get('name','网站监测报告').strip())<=120:raise ValueError('报告名称需要 1～120 字符')
 if 'includeDemo' in config and not isinstance(config['includeDemo'],bool):raise ValueError('演示数据开关无效')
 if not isinstance(config.get('includeWebResults',True),bool):raise ValueError('Web 漏扫结果开关无效')
 if not isinstance(config.get('org',''),str):raise ValueError('机构范围无效')
 if config.get('template','technical') not in TEMPLATES:raise ValueError('报告模板无效')
 for key in ('assetIds','types','levels'):
  if not isinstance(config.get(key,[]),list) or any(not isinstance(x,(str,int)) for x in config.get(key,[])):raise ValueError('报告筛选需要有效列表：'+key)
 for key in ('start','end'):
  if config.get(key):dt.date.fromisoformat(config[key])
 if config.get('start') and config.get('end') and config['start']>config['end']:raise ValueError('报告日期范围无效')
 if config.get('judgment','全部') not in ('全部','未研判','有效','无效'):raise ValueError('研判条件无效')

def build(s,config,report_id,stamp):
 from report_period import resolve
 config=resolve(config,stamp);validate(config);ids=set(config.get('assetIds',[]));org=config.get('org','')
 assets=[a for a in s['assets'] if (not ids or a['id'] in ids) and (not org or a.get('org')==org)];allowed={a['id'] for a in assets}
 if ids-allowed:raise ValueError('部分报告资产不存在或不属于指定机构')
 def in_scope(row,time_key):
  day=date_of(row.get(time_key))
  return row.get('assetId') in allowed and (not config.get('start') or day>=config['start']) and (not config.get('end') or day<=config['end'])
 def selected(row,time_key):
  return in_scope(row,time_key) and (not config.get('types') or row.get('type') in config['types'])
 events=[e for e in s['events'] if selected(e,'createdAt') and (not config.get('levels') or e.get('level') in config['levels']) and (config.get('judgment','全部')=='全部' or e.get('judgment')==config['judgment']) and (config.get('includeDemo',False) or e.get('source')=='本机检测')]
 records=[r for r in s['records'] if selected(r,'time')]
 availability=[r for r in records if r.get('type')=='HTTP' and r.get('result') in ('正常','异常') and not r.get('evidence',{}).get('truncated')];good=sum(r['result']=='正常' for r in availability)
 summary={'assets':len(assets),'events':len(events),'openEvents':sum(e.get('status') not in ('已处理','已恢复','误报') for e in events),'records':len(records),'httpCompleteChecks':len(availability),'httpNormalChecks':good,'httpNormalPercent':round(good/len(availability)*100,1) if availability else None,'incompleteRecords':sum(r.get('result') in ('部分完成','采集失败') or bool(r.get('evidence',{}).get('truncated')) for r in records),'ipv6Records':sum(r.get('protocol')=='IPv6' for r in records),'byType':dict(collections.Counter(e.get('type') for e in events)),'byLevel':dict(collections.Counter(e.get('level') for e in events)),'trend':dict(sorted(collections.Counter(date_of(e.get('createdAt')) for e in events).items()))}
 names={a['id']:a.get('name',a['id']) for a in assets}
 events=copy.deepcopy(events)
 for event in events:event['name']=names.get(event['assetId'],event.get('name') or '未知网站')
 record_copies=[]
 for record in records[:500]:
  row={k:copy.deepcopy(record.get(k)) for k in ('id','assetId','assetName','taskId','jobId','type','time','result','summary','protocol','node','duration')};row['assetName']=names.get(record['assetId'],record.get('assetName') or '未知网站');e=record.get('evidence',{});coverage=e.get('coverage',{})
  row['evidenceSummary']={'coverage':{k:coverage.get(k) for k in ('discovered','visited','failed','pending','stopReasons')} if coverage else {},'riskScore':e.get('riskScore'),'distinctWords':e.get('distinctWords'),'totalOccurrences':e.get('totalOccurrences'),'suppressedOccurrences':e.get('suppressedOccurrences'),'pages':[{k:p.get(k) for k in ('url','statusCode','connectedIP','addressFamily')} for p in e.get('pages',[])[:5]],'scope':'仅摘录监测证据摘要；完整证据保存在对应监测记录'}
  record_copies.append(row)
 snapshot={'assets':copy.deepcopy(assets),'events':copy.deepcopy(events[:1000]),'records':record_copies,'counts':summary['byType'],'summary':summary,'truncation':{'eventsTotal':len(events),'eventsStored':min(len(events),1000),'recordsTotal':len(records),'recordsStored':min(len(records),500)},'recommendations':[{'type':kind,'count':count,'action':RECOMMEND.get(kind,'复核原始证据并人工研判。')} for kind,count in sorted(summary['byType'].items(),key=lambda x:-x[1])],'workspaceRevision':s.get('revision'), 'dateTimezone':'Asia/Shanghai'}
 report={'id':report_id,'name':config.get('name','网站综合报告'),'createdAt':stamp,'status':'已完成','format':'HTML / PDF / DOCX / CSV / JSON','config':config,'template':config.get('template','technical'),'snapshot':snapshot,'demo':any(e.get('source')!='本机检测' for e in events)}
 import report_layout
 snapshot['monitoringStats']=report_layout.aggregate(assets,records,events)
 snapshot['dailyStats']=report_layout.daily_stats(records,events)
 if config.get('includeWebResults',True):
  snapshot['vulnerabilities']=copy.deepcopy([x for x in s.get('vulnerabilities',[]) if in_scope(x,'lastSeen')])
  snapshot['vulnerabilityRuns']=copy.deepcopy([x for x in s.get('vulnerabilityRuns',[]) if in_scope(x,'time')])
 report['snapshotSha256']=hashlib.sha256(json.dumps(snapshot,ensure_ascii=False,sort_keys=True,separators=(',',':')).encode()).hexdigest();return report

def summary(r):
 snapshot=r['snapshot'];return snapshot.get('summary',{'assets':len(snapshot.get('assets',[])),'events':len(snapshot.get('events',[])),'records':len(snapshot.get('records',[])),'openEvents':sum(e.get('status') not in ('已处理','已恢复','误报') for e in snapshot.get('events',[])),'httpNormalPercent':None,'incompleteRecords':0,'ipv6Records':0,'byType':snapshot.get('counts',{})})
def scope_text(r):return '%s 至 %s（Asia/Shanghai），模板：%s'%(r['config'].get('start') or '不限',r['config'].get('end') or '不限',TEMPLATES.get(r.get('template','technical'),'技术明细'))
def caveat(r):return ('包含演示事件，不能据此判断真实网站风险。' if r.get('demo') else '仅反映已采集数据；规则候选需要人工研判。')+' HTTP 正常率按完整检测次数统计，不是按时间加权的 SLA；部分完成与采集失败不计入正常率。'
def event_rows(r):return [[e.get(k,'') for k in ('name','type','level','status','createdAt','desc')] for e in r['snapshot'].get('events',[])]
def record_rows(r):return [[x.get(k,'') for k in ('assetName','type','protocol','result','time','summary')] for x in r['snapshot'].get('records',[])]
def csv_report(r):
 stream=io.StringIO();writer=csv.writer(stream)
 def safe(v):
  text=str(v or '');return "'"+text if text.lstrip().startswith(('=','+','-','@')) else text
 writer.writerow(['网站','类型','等级','状态','发现时间','说明'])
 for row in event_rows(r):writer.writerow([safe(x) for x in row])
 return ('\ufeff'+stream.getvalue()).encode('utf-8')

def html_report(r):
 from report_export import html_report as export
 return export(r)
def docx_report(r):
 from report_export import docx_report as export
 return export(r)

def resolve_config(config,anchor=None):
 from report_period import resolve
 return resolve(config,anchor)

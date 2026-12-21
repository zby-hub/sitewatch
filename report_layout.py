"""Shared, snapshot-only report chapters for HTML, Word and PDF."""
import collections,datetime as dt
TYPES=['HTTP','篡改','敏感词','暗链','挂马','DNS','证书','PING','仿冒钓鱼']
GROUPS=[('HTTP 可用性',['HTTP']),('页面内容监测',['篡改','敏感词','暗链']),('挂马监测',['挂马']),('DNS 监测',['DNS']),('其他专项监测',['证书','PING','仿冒钓鱼'])]
def aggregate(assets,records,events):
 def stats(rs,es):
  incomplete=lambda r:r.get('result') in ('部分完成','采集失败') or bool(r.get('evidence',{}).get('truncated'))
  return {'records':len(rs),'abnormal':sum(r.get('result')=='异常' for r in rs),'incomplete':sum(incomplete(r) for r in rs),'normal':sum(r.get('result')=='正常' and not incomplete(r) for r in rs),'events':len(es),'valid':sum(e.get('judgment')=='有效' for e in es),'invalid':sum(e.get('judgment')=='无效' for e in es),'pending':sum(e.get('judgment') not in ('有效','无效') for e in es),'assets':len({r.get('assetId') for r in rs})}
 return {'byType':{t:stats([r for r in records if r.get('type')==t],[e for e in events if e.get('type')==t]) for t in TYPES},'byAsset':{str(a['id']):stats([r for r in records if r.get('assetId')==a['id']],[e for e in events if e.get('assetId')==a['id']]) for a in assets}}
def daily_stats(records,events):
 from reporting import date_of
 import math
 days={}
 def row(day):return days.setdefault(day,{'records':0,'incomplete':0,'events':0,'httpComplete':0,'httpNormal':0,'responseSumMs':0,'responseSamples':0})
 for r in records:
  d=row(date_of(r.get('time')));d['records']+=1;e=r.get('evidence',{})
  if r.get('result') in ('部分完成','采集失败') or e.get('truncated'):d['incomplete']+=1
  if r.get('type')=='HTTP':
   if r.get('result') in ('正常','异常') and not e.get('truncated'):
    d['httpComplete']+=1;d['httpNormal']+=int(r.get('result')=='正常')
   ms=e.get('durationMs')
   if isinstance(ms,(float,int)) and not isinstance(ms,bool) and math.isfinite(ms) and ms>=0 and any((p.get('statusCode') or 0)>0 for p in e.get('pages',[])):
    d['responseSumMs']+=ms;d['responseSamples']+=1
 for e in events:row(date_of(e.get('createdAt')))['events']+=1
 return dict(sorted(days.items()))
def local_time(value):
 try:return dt.datetime.fromisoformat(str(value).replace('Z','+00:00')).astimezone(dt.timezone(dt.timedelta(hours=8))).strftime('%Y-%m-%d %H:%M:%S')
 except (ValueError,TypeError):return str(value or '—')
def period(r):return (r['config'].get('start') or '起始不限')+' 至 '+(r['config'].get('end') or '截止不限')
def organization(r):
 if r['config'].get('org'):return r['config']['org']
 orgs={a.get('org') for a in r['snapshot'].get('assets',[]) if a.get('org')}
 return next(iter(orgs)) if len(orgs)==1 else '网站监测汇总'
def blocks(r):
 import reporting
 s=reporting.summary(r);snap=r['snapshot'];assets=snap.get('assets',[]);events=snap.get('events',[]);records=snap.get('records',[]);agg=snap.get('monitoringStats');out=[]
 def h(v,level=1):out.append(('heading',v,level))
 def p(v):out.append(('paragraph',v))
 def table(headers,rows,widths):out.append(('table',headers,rows,widths))
 include_web=r['config'].get('includeWebResults',True)
 vs=snap.get('vulnerabilities',[]);runs=snap.get('vulnerabilityRuns',[])
 data_scope='监测、事件与 Web 检查数据' if include_web else '常规监测与事件数据'
 h('1 监测概况');p('本报告汇总 '+period(r)+' 期间所选网站的'+data_scope+'。统计时区为北京时间。')
 p('纳入网站 %s 个，检测记录 %s 条，安全事件 %s 个，其中未结束事件 %s 个，采集不完整记录 %s 条。'%(s['assets'],s['records'],s['events'],s['openEvents'],s.get('incompleteRecords',0)))
 if include_web and 'vulnerabilities' in snap:p('Web 检查完成 %s 次，覆盖网站 %s 个。最近发现时间落在本周期的风险候选 %s 项，其中待确认 %s 项。'%(len(runs),len({x['assetId'] for x in runs}),len(vs),sum(x.get('status')=='待确认' for x in vs)))
 p(reporting.caveat(r))
 if not agg:p('此历史快照未保存分项全量统计，以下明细仅反映已保存摘要；请重新生成报告以获得全量分项统计。')
 out.append(('chart','metrics'))
 h('1.1 纳入报告的网站',2)
 rows=[]
 for a in assets:
  st=(agg or {}).get('byAsset',{}).get(str(a['id']),{});status='有确认事件' if st.get('valid') else '有待研判事件' if st.get('pending') else '采集不完整' if st.get('incomplete') else '有异常记录待复核' if st.get('abnormal') else '未见已记录异常' if st.get('records') else '无检测数据'
  rows.append([a.get('name',''),a.get('url',''),status if agg else '历史快照未评级'])
 table(['网站名称','网站地址','本周期状态'],rows,[.26,.49,.25])
 h('2 常规监测与事件')
 p('检测次数按监测记录计；异常记录与事件数量不是同一口径，重复异常可能合并为同一事件。有效与无效仅按人工研判状态统计。分项次数来自全部匹配记录，明细受快照保存上限限制。')
 out.append(('chart','daily'));out.append(('chart','events'))
 for index,(title,types) in enumerate(GROUPS,1):
  h('2.%s %s'%(index,title),2);rows=[]
  for t in types:
   x=(agg or {}).get('byType',{}).get(t)
   rows.append([t]+([x[k] for k in ['records','abnormal','incomplete','valid','pending']] if x else ['未保存']*5))
  table(['监测项','检测次数','异常记录','不完整','有效事件','待研判事件'],rows,[.2,.16,.16,.16,.16,.16])
  if 'HTTP' in types:out.append(('chart','response'))
  if 'HTTP' in types:p('完整 HTTP 检测正常率：'+(str(s.get('httpNormalPercent'))+'%' if s.get('httpNormalPercent') is not None else '无完整检测数据')+'。该比例按检测次数统计，不代表时间可用率，也不能推算中断持续时长。')
  if r.get('template')!='executive':
   es=[e for e in events if e.get('type') in types]
   if not es:continue
   p('事件及研判明细（按发现时间倒序，每节最多展示 20 条）')
   table(['网站 / 检测项','发现时间','研判 / 状态','事件说明'],[[str(e.get('name',''))+' / '+str(e.get('type','')),local_time(e.get('createdAt')),str(e.get('judgment') or '未研判')+' / '+str(e.get('status','')),e.get('desc','')] for e in sorted(es,key=lambda e:str(e.get('createdAt','')),reverse=True)[:20]],[.24,.22,.18,.36])
   if len(es)>20:p('本节快照事件 %s 条，已展示最新 20 条；其余请查看 JSON 或平台事件列表。'%len(es))
 if include_web:
  h('3 Web 漏洞检测')
  if 'vulnerabilities' not in snap:
   p('这份历史快照未保存 Web 漏洞检测数据。重新生成报告可按所选范围取数。')
  else:
   p('统计范围为 '+period(r)+'。检查按执行时间计入，候选按最近发现时间计入。整改状态取自报告生成时的快照。')
   if runs:
    p('本周期完成 Web 检查 %s 次，其中入口配置检查 %s 次，审核模板扫描 %s 次。'%(len(runs),sum(x.get('engine')=='baseline' for x in runs),sum(x.get('engine')=='nuclei' for x in runs)))
   else:
    p('本周期未记录已完成的 Web 检查，缺少据此评估 Web 风险的执行记录。')
   if vs:
    p('本周期纳入 %s 项风险候选。入口配置检查中的发现按安全配置风险列示，待确认项需人工复核。'%len(vs))
    out.append(('chart','vulnerabilities'))
    if r.get('template')!='executive':
     names={a['id']:a.get('name','') for a in assets}
     rows=[[names.get(v['assetId'],''),v['title']+' / '+v.get('category','漏洞候选'),v['severity']+' / '+v['status'],local_time(v.get('lastSeen')),v['remediation']] for v in vs[:50]]
     table(['网站','风险候选','等级 / 状态','最近发现','修复建议'],rows,[.17,.23,.14,.18,.28])
     if len(vs)>50:p('明细展示前 50 项，完整清单见 JSON 快照。')
   elif runs:
    p('所选网站在本周期内没有匹配的风险候选。结论限于本周期已执行的检查范围。')
   else:
    p('本周期无匹配的风险候选。若发现时间在统计区间之外，可调整日期范围后生成报告。')
 advice_section=4 if include_web else 3
 appendix_section=advice_section+1
 h(f'{advice_section} 处置建议')
 for x in snap.get('recommendations',[]):p('针对'+x['type']+'事件，'+x['action'])
 if include_web and any(v.get('status')=='待确认' for v in vs):p('复核 Web 待确认候选，确认实际影响后按明细中的建议整改，并在原任务中复测。')
 if s.get('incompleteRecords'):p('检查采集不完整记录中的任务时限、失败地址和登录权限，再补充执行检测。')
 if not (snap.get('recommendations') or (include_web and vs) or s.get('incompleteRecords')):
  p('请按本报告列出的覆盖范围核对监测任务'+('与 Web 检查' if include_web else '')+'的执行情况。')
 out.append(('pagebreak',));h(f'{appendix_section} 附录');h(f'{appendix_section}.1 监测覆盖',2)
 p('下表按本周期是否存在检测记录统计，不代表服务已签约、持续运行或已覆盖网站全部页面。无检测数据时请核对任务是否启用和执行。')
 table(['监测功能','本周期执行情况'],[[t,('已有检测记录' if agg['byType'][t]['records'] else '本周期无检测记录') if agg else '历史快照未保存全量统计'] for t in TYPES],[.4,.6])
 h(f'{appendix_section}.2 状态判定',2)
 table(['状态','判定依据'],[['有确认事件','本周期至少存在一条人工研判为有效的事件。'],['有待研判事件','存在尚未研判为有效或无效的事件，应复核原始证据。'],['采集不完整','存在部分完成、采集失败或覆盖截断，不能作完整安全结论。'],['未见已记录异常','有检测记录且没有已记录异常或事件，仅代表本次数据范围。'],['无检测数据','本周期未有匹配监测记录，不能评为安全或优秀。']],[.3,.7])
 h(f'{appendix_section}.3 数据范围与快照校验',2)
 if not include_web:p('生成时已取消勾选「包含 Web 漏扫结果」。')
 tr=snap.get('truncation',{});p('事件明细保存 %s / %s 条；记录摘要保存 %s / %s 条。'%(tr.get('eventsStored',len(events)),tr.get('eventsTotal',s['events']),tr.get('recordsStored',len(records)),tr.get('recordsTotal',s['records'])))
 p('事件条件：研判 %s；类型 %s；等级 %s。事件等级和研判筛选不用于过滤检测记录。'%(r['config'].get('judgment','全部'),'、'.join(map(str,r['config'].get('types',[]))) or '全部','、'.join(map(str,r['config'].get('levels',[]))) or '全部'))
 p('表格长字段最多展示 350 字，完整快照字段请下载 JSON。详细页面证据保存在对应监测记录中。')
 if r.get('template')!='executive':
  h(f'{appendix_section}.4 检测记录摘要',2);rr=sorted(records,key=lambda x:str(x.get('time','')),reverse=True)
  table(['网站 / 检测项','检测时间','结果 / 地址族','检测摘要'],[[str(x.get('assetName',''))+' / '+str(x.get('type','')),local_time(x.get('time')),str(x.get('result',''))+' / '+str(x.get('protocol','')),x.get('summary','')] for x in rr[:30]],[.24,.22,.18,.36])
  if len(rr)>30:p('已展示最新 30 条快照记录，其余摘要可下载 JSON 查看。')

 if r.get('template')=='audit':p('工作空间版本：'+str(snap.get('workspaceRevision','未保存'))+'。该版本与快照摘要用于回溯生成时的数据范围。')
 p('报告编号：'+r['id']);p('快照 SHA-256：'+r.get('snapshotSha256','旧报告无摘要'));p('摘要用于核对快照内容，不是数字签名或司法存证。')
 return out

def display(value):
 text=str(value if value is not None else '—');return text[:350]+('…' if len(text)>350 else '')

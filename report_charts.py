"""Original report icons and charts. SVG is dependency-free; PNG uses isolated Pillow runtime."""
import base64,datetime as dt,html,io,json,math,os,subprocess,sys
from pathlib import Path
TITLES={'vulnerabilities':'漏洞候选风险等级分布','metrics':'监测关键指标','daily':'检测量与采集完整性趋势','events':'安全事件类型分布','response':'HTTP 页面平均耗时趋势'}
JADE='#187D70';ORANGE='#D88B32';INK='#243E39';MUTED='#6D827C';GRID='#E1EAE6';RED='#C45E70'
class Scene:
 def __init__(self,w,h):self.w=w;self.h=h;self.ops=[]
 def rect(self,x,y,w,h,fill):self.ops.append(('rect',(x,y,w,h,fill)))
 def line(self,x,y,x2,y2,color=GRID,width=2):self.ops.append(('line',(x,y,x2,y2,color,width)))
 def text(self,x,y,text,size=22,color=MUTED):self.ops.append(('text',(x,y,str(text),size,color)))
 def polygon(self,points,fill):self.ops.append(('polygon',(points,fill)))
 def svg(self):
  E=html.escape;parts=['<svg xmlns="http://www.w3.org/2000/svg" role="img" viewBox="0 0 %s %s">'%(self.w,self.h)]
  for kind,v in self.ops:
   if kind=='rect':x,y,w,h,c=v;parts.append('<rect x="%s" y="%s" width="%s" height="%s" rx="8" fill="%s"/>'%(x,y,w,h,c))
   elif kind=='line':x,y,x2,y2,c,w=v;parts.append('<line x1="%s" y1="%s" x2="%s" y2="%s" stroke="%s" stroke-width="%s"/>'%(x,y,x2,y2,c,w))
   elif kind=='text':x,y,t,size,c=v;parts.append('<text x="%s" y="%s" dominant-baseline="text-before-edge" font-family="Arial,Microsoft YaHei,sans-serif" font-size="%s" fill="%s">%s</text>'%(x,y,size,c,E(t)))
   else:points,c=v;parts.append('<polygon points="%s" fill="%s"/>'%(' '.join('%s,%s'%p for p in points),c))
  return ''.join(parts)+'</svg>'
 def png(self):
  from PIL import Image,ImageDraw,ImageFont
  im=Image.new('RGB',(self.w,self.h),'white');draw=ImageDraw.Draw(im)
  fonts={}
  def font(size):
   if size not in fonts:
    paths=[os.environ.get('SITEWATCH_CHART_FONT',''),'/System/Library/Fonts/Supplemental/Arial Unicode.ttf','/Library/Fonts/Arial Unicode.ttf','/System/Library/Fonts/STHeiti Light.ttc','/usr/share/fonts/truetype/wqy/wqy-microhei.ttc','C:/Windows/Fonts/msyh.ttc']
    for path in paths:
     if path and Path(path).is_file():
      try:fonts[size]=ImageFont.truetype(path,size);break
      except OSError:continue
    if size not in fonts:raise ValueError('未找到中文图表字体，请配置 SITEWATCH_CHART_FONT')
   return fonts[size]
  for kind,v in self.ops:
   if kind=='rect':x,y,w,h,c=v;draw.rounded_rectangle((x,y,x+w,y+h),radius=8,fill=c)
   elif kind=='line':x,y,x2,y2,c,w=v;draw.line((x,y,x2,y2),fill=c,width=w)
   elif kind=='text':x,y,t,size,c=v;draw.text((x,y),t,font=font(size),fill=c,anchor='lt')
   else:points,c=v;draw.polygon(points,fill=c)
  out=io.BytesIO();im.save(out,format='PNG');return out.getvalue()
def icon(s,x,y,kind,size=64):
 c=JADE
 if kind=='shield':
  s.polygon([(x+size*.5,y),(x+size*.92,y+size*.2),(x+size*.84,y+size*.65),(x+size*.5,y+size),(x+size*.16,y+size*.65),(x+size*.08,y+size*.2)],c)
  s.line(x+size*.3,y+size*.48,x+size*.46,y+size*.65,'#FFFFFF',5);s.line(x+size*.46,y+size*.65,x+size*.73,y+size*.35,'#FFFFFF',5)
 elif kind=='site':
  s.rect(x,y,size,size*.7,c);s.rect(x+5,y+5,size-10,size*.7-10,'#FFFFFF');s.line(x+size*.5,y+size*.7,x+size*.5,y+size*.9,c,4);s.line(x+size*.25,y+size*.9,x+size*.75,y+size*.9,c,4)
 elif kind=='warning':
  s.polygon([(x+size*.5,y),(x+size,y+size*.9),(x,y+size*.9)],ORANGE);s.line(x+size*.5,y+size*.3,x+size*.5,y+size*.56,'#FFFFFF',5);s.rect(x+size*.46,y+size*.68,size*.08,size*.08,'#FFFFFF')
 else:
  for i in range(3):s.rect(x+i*7,y+i*13,size*.75,size*.25,c)
def timeline(r):
 days=r['snapshot'].get('dailyStats');config=r['config']
 if days is None:return None
 valid={k:v for k,v in days.items() if len(k)==10 and k[4:5]=='-' and k[7:8]=='-'}
 try:
  start=dt.date.fromisoformat(config.get('start') or min(valid));end=dt.date.fromisoformat(config.get('end') or max(valid))
 except (ValueError,TypeError):return []
 span=(end-start).days+1
 if span<1:return []
 step=max(1,math.ceil(span/62));bins=[]
 for offset in range(0,span,step):
  first=start+dt.timedelta(days=offset);last=min(end,first+dt.timedelta(days=step-1));bins.append({'start':first.isoformat(),'end':last.isoformat(),'records':0,'incomplete':0,'events':0,'responseSumMs':0,'responseSamples':0,'coveredDays':0,'days':(last-first).days+1})
 for day,row in valid.items():
  try:index=(dt.date.fromisoformat(day)-start).days//step
  except ValueError:continue
  if day<start.isoformat() or day>end.isoformat() or not 0<=index<len(bins):continue
  item=bins[index]
  for key in ('records','incomplete','events','responseSumMs','responseSamples'):item[key]+=row.get(key,0)
  item['coveredDays']+=int(row.get('records',0)>0)
 return bins

def model(r):
 import reporting
 from report_layout import TYPES
 summary=reporting.summary(r);charts={};logo=Scene(160,160);icon(logo,30,20,'shield',100);charts['logo']={'scene':logo,'caption':'观域原创盾牌标识'}
 s=Scene(1200,190)
 for i,(label,value,kind,color) in enumerate([('网站',summary['assets'],'site',JADE),('检测记录',summary['records'],'stack',JADE),('安全事件',summary['events'],'shield',RED),('不完整记录',summary.get('incompleteRecords',0),'warning',ORANGE)]):
  x=i*300;s.rect(x+4,4,285,180,'#F2F7F5');icon(s,x+218,25,kind,42);s.text(x+24,23,label,23);s.text(x+24,78,value,48,color)
 charts['metrics']={'scene':s,'caption':'指标按报告筛选范围统计；安全事件包含待研判候选，不等于已确认风险。'}
 agg=r['snapshot'].get('monitoringStats')
 if agg:
  s=Scene(1200,440);maxval=max([agg['byType'][t]['events'] for t in TYPES]+[1]);left=160;right=1100
  for i,t in enumerate(TYPES):
   y=10+i*46;v=agg['byType'][t]['events'];s.text(10,y+1,t,23,INK);s.rect(left,y+4,right-left,27,'#F1F5F3')
   if v:s.rect(left,y+4,max(3,(right-left)*v/maxval),27,JADE)
   s.text(1120,y+1,v,23,INK)
  charts['events']={'scene':s,'caption':'事件类型分布；为筛选范围内全部匹配事件的聚合数量，重复异常可能合并为同一事件。'}
 if 'vulnerabilities' in r['snapshot']:
  s=Scene(1200,320);levels=['严重','高危','中危','低危','信息'];counts=[sum(v['severity']==level for v in r['snapshot']['vulnerabilities']) for level in levels];peak=max(counts+[1])
  for i,(level,value) in enumerate(zip(levels,counts)):
   y=10+i*58;s.text(10,y,level,23,INK);s.rect(140,y+4,950,30,'#F1F5F3')
   if value:s.rect(140,y+4,950*value/peak,30,RED if i<2 else ORANGE if i==2 else JADE)
   s.text(1120,y,value,23,INK)
  charts['vulnerabilities']={'scene':s,'caption':'按最近发现时间筛选；包含配置风险和待确认候选，不等于已证实的可利用漏洞。'}
 bins=timeline(r)
 if bins:
  for key in ('daily','response'):
   s=Scene(1200,420);left,top,right,bottom=95,45,1160,340
   values=[b['records'] for b in bins] if key=='daily' else [b['responseSumMs']/b['responseSamples'] for b in bins if b['responseSamples']]
   peak=max(values+[1]);peak=math.ceil(peak/4)*4
   for i in range(5):
    y=bottom-(bottom-top)*i/4;s.line(left,y,right,y);s.text(8,y-12,('%g'%(peak*i/4)),20)
   s.text(10,5,'次数' if key=='daily' else 'ms',20)
   width=(right-left)/len(bins);previous=None
   for i,b in enumerate(bins):
    x=left+(i+.5)*width
    if key=='daily':
     if not b['records']:s.line(x-4,bottom-2,x+4,bottom-2,'#AAB7B1',3)
     else:
      h=(bottom-top)*b['records']/peak;bar=max(2,width*.62);s.rect(x-bar/2,bottom-h,bar,h,JADE)
      if b['incomplete']:h=(bottom-top)*b['incomplete']/peak;s.rect(x-bar/2,bottom-h,bar,h,ORANGE)
    elif b['responseSamples']:
     y=bottom-(bottom-top)*(b['responseSumMs']/b['responseSamples'])/peak
     if previous:s.line(previous[0],previous[1],x,y,JADE,4)
     s.rect(x-4,y-4,8,8,JADE);previous=(x,y)
    else:previous=None;s.line(x-4,bottom-2,x+4,bottom-2,'#AAB7B1',3)
    stride=max(1,math.ceil(len(bins)/10))
    if i%stride==0 or i==len(bins)-1:s.text(x-25,bottom+18,b['start'][5:],18)
   covered=sum(b['coveredDays'] for b in bins);total=sum(b['days'] for b in bins);group=max(b['days'] for b in bins)
   if key=='daily':
    s.rect(95,390,18,15,JADE);s.text(122,386,'检测记录',20);s.rect(320,390,18,15,ORANGE);s.text(348,386,'其中不完整记录',20)
    caption='检测量趋势：橙色为检测记录中不完整的部分；灰色短线表示无检测记录。有检测记录 %s / %s 天。'%(covered,total)
   else:
    count=sum(b['responseSamples'] for b in bins)
    if not count:continue
    caption='HTTP 页面平均耗时趋势：基于 %s 个含有效页面响应的记录，按记录采集的页面平均耗时求均值，不是浏览器首屏时间；缺失数据断开绘制。'%count
   if group>1:caption+=' 时间范围较长，每 %s 天汇总一组。'%group
   charts[key]={'scene':s,'caption':caption}
 return charts

def png_assets(r,charts=None):
 charts=charts or model(r)
 try:
  import PIL
 except ImportError:
  candidates=[os.environ.get('SITEWATCH_REPORT_PYTHON',''),str(Path(__file__).parent/'.venv/bin/python3')]
  runtime=next((p for p in candidates if p and Path(p).is_file()),None)
  if not runtime:raise ValueError('图表导出需要 Pillow，请配置 SITEWATCH_REPORT_PYTHON')
  result=subprocess.run([runtime,str(Path(__file__).resolve())],input=json.dumps(r,ensure_ascii=False).encode(),capture_output=True,timeout=60)
  if result.returncode:raise ValueError('图表生成失败：'+result.stderr.decode(errors='replace')[-300:])
  return {k:base64.b64decode(v) for k,v in json.loads(result.stdout).items()}
 return {key:value['scene'].png() for key,value in charts.items()}
if __name__=='__main__':
 try:sys.stdout.write(json.dumps({k:base64.b64encode(v).decode() for k,v in png_assets(json.load(sys.stdin)).items()}))
 except Exception as ex:sys.stderr.write(str(ex));sys.exit(1)

"""Calendar report periods in Asia/Shanghai, independent of host timezone."""
import calendar,copy,datetime as dt,re
TZ=dt.timezone(dt.timedelta(hours=8))
def bounds(kind,value):
 if kind=='month':
  if not re.fullmatch(r'\d{4}-\d{2}',str(value)):raise ValueError('请选择有效月份')
  y,m=map(int,value.split('-'));return dt.date(y,m,1),dt.date(y,m,calendar.monthrange(y,m)[1])
 if kind=='week':
  if not re.fullmatch(r'\d{4}-W\d{2}',str(value)):raise ValueError('请选择有效周次')
  y,w=map(int,value.split('-W'));start=dt.date.fromisocalendar(y,w,1);return start,start+dt.timedelta(days=6)
 if kind=='day':
  day=dt.date.fromisoformat(value);return day,day
 raise ValueError('报告时间方式无效')
def resolve(config,anchor=None):
 c=copy.deepcopy(config);mode=c.get('rangeMode','fixed')
 if mode not in ('fixed','day','week','month','previous_period'):raise ValueError('报告时间方式无效')
 if mode=='fixed':return c
 if mode=='previous_period':
  period=c.get('period')
  if period not in ('daily','weekly','monthly'):raise ValueError('滚动报告需要有效执行周期')
  instant=dt.datetime.fromisoformat(str(anchor).replace('Z','+00:00')) if anchor else dt.datetime.now(TZ)
  if instant.tzinfo is None:instant=instant.replace(tzinfo=TZ)
  today=instant.astimezone(TZ).date()
  if period=='daily':start=end=today-dt.timedelta(days=1)
  elif period=='weekly':end=today-dt.timedelta(days=today.weekday()+1);start=end-dt.timedelta(days=6)
  else:end=today.replace(day=1)-dt.timedelta(days=1);start=end.replace(day=1)
 else:start,end=bounds(mode,c.get('rangeValue',''))
 c.update(start=start.isoformat(),end=end.isoformat(),rangeMode='fixed',rangeSource=mode)
 return c

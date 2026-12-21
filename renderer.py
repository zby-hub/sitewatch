"""Bounded NDJSON browser worker; one isolated context per collection task."""
import json,os,queue,shutil,subprocess,threading,time,re
from pathlib import Path
ROOT=Path(__file__).resolve().parent
class RendererUnavailable(RuntimeError):render_fatal=True
class Session:
 def __init__(self,url,profile=None,options=None):
  self.url=url;self.profile=profile or {};self.options=options or {};self.proc=None;self.failed=None;self.messages=queue.Queue();self.errors=''
 def reader(self):
  try:
   for line in self.proc.stdout:
    if len(line)>8_000_000:raise ValueError('浏览器响应超过 8MB')
    self.messages.put(json.loads(line))
  except Exception as ex:self.messages.put({'error':str(ex)})
  finally:self.messages.put({'error':'渲染进程已退出'})
 def stderr(self):
  for line in self.proc.stderr:self.errors=(self.errors+line)[-2500:]
 def exchange(self,value,timeout):
  try:
   self.proc.stdin.write(json.dumps(value,ensure_ascii=False)+'\n');self.proc.stdin.flush();message=self.messages.get(timeout=max(.1,timeout))
  except queue.Empty:
   self.close();raise RendererUnavailable('动态渲染进程未在预算内响应，已终止；请检查浏览器环境与页面脚本')
  except (OSError,ValueError) as ex:raise RendererUnavailable('动态渲染通信失败：'+str(ex)[:300])
  if message.get('error'):raise RuntimeError(message['error']+('；'+self.errors[-500:] if self.errors else ''))
  return message
 def start(self,timeout=13):
  if self.failed:raise RendererUnavailable(self.failed)
  if self.proc:return
  node=os.environ.get('SITEWATCH_NODE') or shutil.which('node')
  if not node:raise RendererUnavailable('动态渲染需要 Node.js，请配置 SITEWATCH_NODE')
  try:
   self.proc=subprocess.Popen([node,str(ROOT/'render.cjs'),'--server'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,bufsize=1)
   threading.Thread(target=self.reader,daemon=True).start();threading.Thread(target=self.stderr,daemon=True).start()
   self.exchange({'url':self.url,'profile':self.profile,'options':self.options},min(13,timeout))
  except Exception as ex:
   self.failed='隔离浏览器启动失败：'+re.sub(r'\x1b\[[0-9;]*m','',str(ex))[-700:]+'；可在系统与审计执行渲染环境检查，或从正常终端启动服务'
   self.close();raise RendererUnavailable(self.failed)
 def render(self,url,timeout,screenshot_path=None):
  started=time.monotonic();self.start(timeout)
  remaining=timeout-(time.monotonic()-started)
  if remaining<=0:raise RendererUnavailable('浏览器启动已耗尽单页预算，请提高任务超时')
  try:return self.exchange({'url':url,'timeout':remaining,'options':self.options,'screenshotPath':screenshot_path},remaining+3)['result']
  except RendererUnavailable as ex:self.failed=str(ex);raise
 def close(self):
  if not self.proc:return
  proc=self.proc
  try:
   proc.stdin.close();proc.wait(timeout=2)
  except (OSError,subprocess.TimeoutExpired):
   proc.terminate()
   try:proc.wait(timeout=2)
   except subprocess.TimeoutExpired:proc.kill();proc.wait()
  for stream in (proc.stdout,proc.stderr):
   try:stream.close()
   except OSError:pass
  self.proc=None

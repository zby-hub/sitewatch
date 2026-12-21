#!/usr/bin/env python3
"""Killable isolated probe process. Credentials enter over stdin, never argv/files."""
import datetime as dt,json,os,shutil,subprocess,sys,uuid
from pathlib import Path
import engine,integrations
ROOT=Path(__file__).resolve().parent
try:
 b=json.load(sys.stdin);task=dict(b['task']);task.pop('_checkpointPath',None)
 if b.get('checkpointPath') and not b.get('node'):task['_checkpointPath']=b['checkpointPath']
 profile=b.get('profile') or {}
 if b.get('node'):rows=integrations.remote(b['node'],task,b['asset'],b.get('baseline'),b.get('words'),profile)
 else:
  task=dict(task,_captureVisual='篡改' in task['types'] and task.get('renderMode')=='dynamic');rows=engine.checks(task,b['asset'],b.get('baseline'),b.get('words'),profile)
 for row in rows:
  if row['type']!='篡改':continue
  evidence=row.setdefault('evidence',{})
  if task.get('protocol')=='IPv6':evidence['screenshotError']='IPv6 专项监测不使用无法强制地址族的浏览器截图';continue
  if b.get('node'):evidence['screenshotError']='远程节点暂不回传截图';continue
  if task.get('renderMode')=='dynamic':continue
  try:
   folder=ROOT/'data'/'screenshots';folder.mkdir(exist_ok=True);name=uuid.uuid4().hex+'.png';node=os.environ.get('SITEWATCH_NODE') or shutil.which('node')
   if not node:raise RuntimeError('截图需要 Node.js')
   result=subprocess.run([node,str(ROOT/'screenshot.cjs'),b['asset']['url'],str(folder/name),str(task['timeout']),'--profile-stdin'],input=json.dumps(profile),capture_output=True,text=True,timeout=task['timeout']+20)
   if result.returncode:raise RuntimeError(result.stderr[-500:])
   evidence.update(screenshot=name,screenshotTime=dt.datetime.now(dt.timezone.utc).isoformat(),previousScreenshot=(b.get('baseline') or {}).get('screenshot'),viewport={'width':1440,'height':1000})
  except Exception as ex:evidence['screenshotError']=str(ex)[:600]
 sys.stdout.write(json.dumps(rows,ensure_ascii=False))
except Exception as ex:sys.stderr.write(str(ex)[:1000]);sys.exit(1)

"""Durable SQLite queue with atomic claims, bounded retry and restart recovery."""
import json,sqlite3,time,uuid
ACTIVE=('queued','running','retrying')
class Store:
 def __init__(self,path):self.path=str(path)
 def connect(self):
  c=sqlite3.connect(self.path,timeout=30);c.row_factory=sqlite3.Row
  c.execute('CREATE TABLE IF NOT EXISTS jobs(id TEXT PRIMARY KEY,kind TEXT,ref TEXT,payload TEXT,status TEXT,attempts INTEGER,max_attempts INTEGER,due REAL,created REAL,started REAL,updated REAL,finished REAL,cancel INTEGER,error TEXT,result_id TEXT,owner TEXT,phase TEXT,recoveries INTEGER DEFAULT 0)')
  c.execute('CREATE INDEX IF NOT EXISTS job_due ON jobs(status,due)');return c
 def enqueue(self,kind,ref,payload,owner='scheduler',retries=2):
  with self.connect() as c:
   c.execute('BEGIN IMMEDIATE')
   row=c.execute("SELECT id FROM jobs WHERE kind=? AND ref=? AND status IN ('queued','running','retrying')",(kind,str(ref))).fetchone()
   if row:raise ValueError('已有排队、重试或运行中的作业')
   key='JOB-'+uuid.uuid4().hex[:16];stamp=time.time()
   c.execute('INSERT INTO jobs VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',(key,kind,str(ref),json.dumps(payload,ensure_ascii=False),'queued',0,1+retries,stamp,stamp,None,stamp,None,0,'',None,owner,'等待执行',0));return key
 def get(self,key,private=False):
  with self.connect() as c:r=c.execute('SELECT * FROM jobs WHERE id=?',(key,)).fetchone()
  if not r:return None
  value=dict(r)
  if private:value['payload']=json.loads(value['payload'])
  else:value.pop('payload',None)
  return value
 def list(self,limit=200):
  with self.connect() as c:rows=c.execute('SELECT * FROM jobs ORDER BY created DESC LIMIT ?',(limit,)).fetchall()
  return [{k:r[k] for k in r.keys() if k!='payload'} for r in rows]
 def active(self,kind,ref):
  with self.connect() as c:return bool(c.execute("SELECT 1 FROM jobs WHERE kind=? AND ref=? AND status IN ('queued','running','retrying')",(kind,str(ref))).fetchone())
 def claim(self):
  with self.connect() as c:
   c.execute('BEGIN IMMEDIATE');r=c.execute("SELECT * FROM jobs WHERE status IN ('queued','retrying') AND due<=? AND cancel=0 ORDER BY created LIMIT 1",(time.time(),)).fetchone()
   if not r:return None
   c.execute("UPDATE jobs SET status='running',attempts=attempts+1,started=?,updated=?,phase='准备执行' WHERE id=?",(time.time(),time.time(),r['id']))
  return self.get(r['id'],True)
 def phase(self,key,text):
  with self.connect() as c:c.execute("UPDATE jobs SET phase=?,updated=? WHERE id=? AND status='running'",(text,time.time(),key))
 def finish(self,key,status,result_id=None,error=''):
  if status not in ('succeeded','failed','cancelled'):raise ValueError('Invalid terminal status')
  with self.connect() as c:c.execute('UPDATE jobs SET status=?,result_id=?,error=?,finished=?,updated=?,phase=? WHERE id=?',(status,result_id,error[:1000],time.time(),time.time(),{'succeeded':'完成','failed':'失败','cancelled':'取消'}[status],key))
 def fail(self,key,error,delay=5,retryable=True):
  job=self.get(key)
  if job['cancel']:self.finish(key,'cancelled',error='用户取消');return 'cancelled'
  if retryable and job['attempts']<job['max_attempts']:
   due=time.time()+min(900,delay*2**max(0,job['attempts']-1))
   with self.connect() as c:c.execute("UPDATE jobs SET status='retrying',due=?,error=?,updated=?,phase='等待重试' WHERE id=?",(due,str(error)[:1000],time.time(),key))
   return 'retrying'
  self.finish(key,'failed',error=str(error));return 'failed'
 def cancel(self,key):
  with self.connect() as c:
   row=c.execute('SELECT status FROM jobs WHERE id=?',(key,)).fetchone()
   if not row:raise ValueError('作业不存在')
   if row['status'] not in ACTIVE:raise ValueError('作业已结束')
   c.execute('UPDATE jobs SET cancel=1,updated=? WHERE id=?',(time.time(),key))
   if row['status']!='running':c.execute("UPDATE jobs SET status='cancelled',finished=?,phase='取消' WHERE id=?",(time.time(),key))
 def recover(self):
  recovered=0
  with self.connect() as c:
   for row in c.execute("SELECT * FROM jobs WHERE status='running'").fetchall():
    if row['cancel'] or row['recoveries']>=3:
     c.execute("UPDATE jobs SET status=?,finished=?,phase='中断结束',error='服务中断，作业取消或达到恢复上限' WHERE id=?",('cancelled' if row['cancel'] else 'failed',time.time(),row['id']))
    else:
     c.execute("UPDATE jobs SET status='queued',due=?,updated=?,phase='重启后恢复排队',recoveries=recoveries+1,max_attempts=max(max_attempts,attempts+1) WHERE id=?",(time.time(),time.time(),row['id']));recovered+=1
  return recovered

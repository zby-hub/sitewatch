"""Atomic crawl progress and page cache, scoped to one execution job."""
import json,sqlite3,os
from pathlib import Path
class Store:
 def __init__(self,path):
  self.path=Path(path);self.path.parent.mkdir(parents=True,exist_ok=True)
  with self.connect() as c:c.executescript('CREATE TABLE IF NOT EXISTS progress(id INTEGER PRIMARY KEY,body TEXT);CREATE TABLE IF NOT EXISTS pages(url TEXT PRIMARY KEY,body TEXT);')
  os.chmod(self.path,0o600)
 def connect(self):return sqlite3.connect(str(self.path),timeout=15)
 def load(self,key):
  with self.connect() as c:
   row=c.execute('SELECT body FROM progress WHERE id=1').fetchone()
   state=json.loads(row[0]) if row else None
   if not state:return None
   if state['key']!=key:
    c.execute('DELETE FROM pages');c.execute('DELETE FROM progress');return None
   state['pages']=[json.loads(x[0]) for x in c.execute('SELECT body FROM pages ORDER BY rowid')];return state
 def save(self,state,page=None):
  with self.connect() as c:
   if page:
    clean={k:v for k,v in page.items() if k!='parsed'}
    c.execute('INSERT OR REPLACE INTO pages VALUES(?,?)',(page['requestedUrl'],json.dumps(clean,ensure_ascii=False)))
   c.execute('INSERT OR REPLACE INTO progress VALUES(1,?)',(json.dumps(state,ensure_ascii=False),))
 def summary(self):
  with self.connect() as c:row=c.execute('SELECT body FROM progress WHERE id=1').fetchone()
  if not row:return None
  state=json.loads(row[0]);return {'visited':len(state['visited']),'discovered':len(state['discovered']),'pending':len({u for u,d in state['queue'] if u not in set(state['visited'])}),'batches':state.get('batches',1)}

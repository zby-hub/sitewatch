"""Local account store and revocable server-side sessions."""
import hashlib,hmac,secrets,sqlite3,time,threading,json
from pathlib import Path
DB=Path(__file__).resolve().parent/'data'/'accounts.db'
LOCK=threading.RLock()
def db():
 c=sqlite3.connect(str(DB));c.row_factory=sqlite3.Row
 c.executescript('CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,name TEXT UNIQUE NOT NULL,salt TEXT NOT NULL,password TEXT NOT NULL,role TEXT NOT NULL,enabled INTEGER NOT NULL); CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user_id TEXT,expires REAL); CREATE TABLE IF NOT EXISTS attempts(key TEXT PRIMARY KEY,count INTEGER,until REAL);')
 if 'grants' not in {r[1] for r in c.execute('PRAGMA table_info(users)')}:c.execute("ALTER TABLE users ADD COLUMN grants TEXT NOT NULL DEFAULT '{}'")
 DB.chmod(0o600);return c
def public(r):
 result={k:r[k] for k in ('id','name','role','enabled')};result.update(json.loads(r['grants']));return result
def users():
 with db() as c:return [public(r) for r in c.execute('SELECT * FROM users')]
def digest(password,salt):return hashlib.pbkdf2_hmac('sha256',password.encode(),bytes.fromhex(salt),310000).hex()
def website_grants(asset_ids, orgs, limit, assets):
 if any(not isinstance(v,list) or any(not isinstance(x,str) for x in v) for v in (asset_ids,orgs)):
  raise ValueError('网站授权范围无效')
 if limit is not None and (type(limit) is not int or limit < 0 or limit > 100000):
  raise ValueError('网站上限须为 0 到 100000 的整数，或设为不限')
 ids=set(asset_ids)
 if ids-{str(a['id']) for a in assets}:
  raise ValueError('部分网站已不存在，请刷新后重新选择')
 if limit is not None:
  if orgs:raise ValueError('设置网站上限时须按具体网站分配')
  if len(ids)>limit:raise ValueError(f'已选 {len(ids)} 个网站，超过 {limit} 个名额')
 return {'orgs':sorted(set(orgs)), 'assetIds':sorted(ids), 'websiteLimit':limit}

def save_website_access(connection, account_id, asset_ids, limit, assets):
 row=connection.execute('SELECT * FROM users WHERE id=?',(account_id,)).fetchone()
 if not row:raise ValueError('账号不存在')
 if row['role']=='admin':raise ValueError('管理员具有全部网站权限')
 grants=website_grants(asset_ids,[],limit,assets)
 if json.loads(row['grants'])==grants:return None
 connection.execute('UPDATE users SET grants=? WHERE id=?',(json.dumps(grants,ensure_ascii=False),account_id))
 connection.execute('DELETE FROM sessions WHERE user_id=?',(account_id,))
 return public(row) | grants

def save(b,setup=False,assets=()):
 with LOCK,db() as c:
  count=c.execute('SELECT count(*) FROM users').fetchone()[0]
  if setup and count:raise ValueError('管理员已创建')
  name=str(b.get('name','')).strip();role='admin' if setup else b.get('role');key=b.get('id') or secrets.token_hex(12);enabled=bool(b.get('enabled',True));password=b.get('password','')
  if not name or len(name)>64 or role not in ('admin','operator','viewer'):raise ValueError('账号名称或角色无效')
  old=c.execute('SELECT * FROM users WHERE id=?',(key,)).fetchone()
  if not old or password:
   if len(password)<12 or len(password)>256:raise ValueError('密码需要 12～256 个字符')
   salt=secrets.token_hex(16);hashed=digest(password,salt)
  else:salt=old['salt'];hashed=old['password']
  if old and old['role']=='admin' and old['enabled'] and (role!='admin' or not enabled) and not c.execute("SELECT 1 FROM users WHERE role='admin' AND enabled=1 AND id<>?",(key,)).fetchone():raise ValueError('必须保留一名启用的管理员')
  grants=json.loads(old['grants']) if old else {}
  if not setup and any(k in b for k in ('orgs','assetIds','websiteLimit')):
   grants=website_grants(b.get('assetIds',grants.get('assetIds',[])),b.get('orgs',grants.get('orgs',[])),b.get('websiteLimit',grants.get('websiteLimit')),assets)
  try:c.execute('INSERT INTO users(id,name,salt,password,role,enabled) VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,salt=excluded.salt,password=excluded.password,role=excluded.role,enabled=excluded.enabled',(key,name,salt,hashed,role,int(enabled)))
  except sqlite3.IntegrityError:raise ValueError('账号名称已存在')
  c.execute('UPDATE users SET grants=? WHERE id=?',(json.dumps(grants,ensure_ascii=False),key))
  c.execute('DELETE FROM sessions WHERE user_id=?',(key,))
def login(b):
 with LOCK,db() as c:
  name=str(b.get('name',''))[:64];attempt=c.execute('SELECT * FROM attempts WHERE key=?',(name,)).fetchone()
  if attempt and attempt['count']>=5 and attempt['until']>time.time():raise ValueError('失败次数过多，请 15 分钟后重试')
  r=c.execute('SELECT * FROM users WHERE name=?',(name,)).fetchone();salt=r['salt'] if r else '00'*16
  valid=hmac.compare_digest(digest(str(b.get('password',''))[:256],salt),r['password'] if r else '0'*64)
  if not r or not valid or not r['enabled']:
   n=attempt['count']+1 if attempt and attempt['until']>time.time() else 1
   c.execute('INSERT OR REPLACE INTO attempts VALUES(?,?,?)',(name,n,time.time()+900));c.commit();raise ValueError('账号或密码错误，或账号已停用')
  c.execute('DELETE FROM attempts WHERE key=?',(name,));token=secrets.token_urlsafe(32);c.execute('DELETE FROM sessions WHERE expires<?',(time.time(),));c.execute('INSERT INTO sessions VALUES(?,?,?)',(hashlib.sha256(token.encode()).hexdigest(),r['id'],time.time()+28800));return token,public(r)
def session(token):
 with db() as c:
  r=c.execute('SELECT u.* FROM users u JOIN sessions s ON s.user_id=u.id WHERE s.token=? AND s.expires>? AND u.enabled=1',(hashlib.sha256(token.encode()).hexdigest(),time.time())).fetchone();return public(r) if r else None
def logout(token):
 with db() as c:c.execute('DELETE FROM sessions WHERE token=?',(hashlib.sha256(token.encode()).hexdigest(),))

#!/usr/bin/env python3
"""Deploy behind an HTTPS reverse proxy; scopes and token are configured on each node."""
import argparse, hmac, json, os, threading, urllib.parse
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
import engine
GATE=threading.BoundedSemaphore(2)
class Handler(BaseHTTPRequestHandler):
    def log_message(self,*a):pass
    def do_POST(self):
        code=200
        try:
            if self.path!='/probe':raise ValueError('Unknown endpoint')
            if not hmac.compare_digest(self.headers.get('Authorization',''),'Bearer '+TOKEN):self.send_error(401);return
            length=int(self.headers.get('Content-Length',0))
            if not 0<length<=8000000:raise ValueError('Invalid payload size')
            b=json.loads(self.rfile.read(length));a=b['asset'];t=b['task']
            words=b.get('words') or []
            if not isinstance(words,list) or len(words)>100000 or any(not isinstance(w,str) or not w or len(w)>500 for w in words):raise ValueError('Invalid word library')
            urls=[a['url']]+[u.strip() for u in t.get('phishingCandidates','').splitlines() if u.strip()]
            profile=b.get('collectionProfile')
            if profile and engine.collection.origin(profile.get('origin',''))!=engine.collection.origin(a['url']):raise ValueError('Session origin mismatch')
            if t.get('crawlMode')=='complete':raise ValueError('完整采集目前仅支持主服务本机节点')
            t=dict({k:v for k,v in t.items() if not k.startswith('_')},_nodeHosts=sorted(HOSTS))
            if not a.get('authorized') or any(urllib.parse.urlsplit(u).hostname not in HOSTS for u in urls):raise ValueError('Target not in node allowlist')
            if not 1<=int(t['timeout'])<=30:raise ValueError('Invalid timeout')
            if not GATE.acquire(False):self.send_error(429);return
            try:result={'records':engine.checks(t,a,b.get('baseline'),b.get('words'),profile)}
            finally:GATE.release()
        except Exception as e:code=400;result={'error':str(e)[:300]}
        data=json.dumps(result,ensure_ascii=False).encode();self.send_response(code);self.send_header('Content-Type','application/json');self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data)
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--port',type=int,default=8900);p.add_argument('--hosts',required=True,help='Comma separated authorized hostnames');args=p.parse_args();TOKEN=os.environ.get('SITEWATCH_AGENT_TOKEN','');HOSTS=set(args.hosts.split(','))
    if len(TOKEN)<24:raise SystemExit('SITEWATCH_AGENT_TOKEN must contain at least 24 characters')
    ThreadingHTTPServer(('127.0.0.1',args.port),Handler).serve_forever()

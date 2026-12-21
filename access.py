"""Server-side asset visibility; non-admin accounts default to no grants."""
import copy

def asset_ids(state,user):
 if user['role']=='admin':return {a['id'] for a in state['assets']}
 grants={str(asset_id) for asset_id in user.get('assetIds',[])}
 organizations=set(user.get('orgs',[]))
 return {a['id'] for a in state['assets'] if str(a['id']) in grants or a.get('org','默认组织') in organizations}
def website_allocation(state,user):
 ids=asset_ids(state,user)
 is_admin=user['role']=='admin'
 limit=None if is_admin else user.get('websiteLimit')
 return {
  'id':user['id'],'name':user['name'],'role':user['role'],'enabled':user['enabled'],
  'assetIds':[] if is_admin else sorted(map(str,ids)), 'used':len(ids), 'limit':limit,
  'remaining':None if limit is None else max(0,limit-len(ids)),
  'inheritsOrganizations':not is_admin and bool(user.get('orgs')),
 }

def report_allowed(report,ids):
 assets=report.get('snapshot',{}).get('assets',[])
 return bool(assets) and all(a['id'] in ids for a in assets)
def visible(state,user):
 if user['role']=='admin':return copy.deepcopy(state)
 s=copy.deepcopy(state);ids=asset_ids(state,user)
 for key in ('assets','tasks','events','records','messages','vulnerabilities','vulnerabilityScans','vulnerabilityRuns'):
  s[key]=[x for x in s.get(key,[]) if (x['id'] if key=='assets' else x.get('assetId')) in ids]
 s['reports']=[r for r in s['reports'] if report_allowed(r,ids)]
 s['organizations']=sorted({a.get('org','默认组织') for a in s['assets']})
 for key in ('audit','exports','reportPlans','contacts','notifyPolicies','baselines'):s[key]={} if key=='baselines' else []
 return s

def require_asset(state,user,asset_id):
 if user['role']=='admin':return
 if asset_id not in asset_ids(state,user):raise PermissionError('无权访问此资产')
def job_allowed(job,state,user):
 if user['role']=='admin':return True
 if not job:return False
 if job['kind']=='vulnerability':return any(x['id']==job['ref'] and x.get('assetId') in asset_ids(state,user) for x in state.get('vulnerabilityScans',[]))
 if job['kind']=='probe':return any(t['id']==job['ref'] and t.get('assetId') in asset_ids(state,user) for t in state['tasks'])
 return job.get('owner')==user['name'] and (not job.get('result_id') or any(r['id']==job['result_id'] and report_allowed(r,asset_ids(state,user)) for r in state['reports']))

def report_config(state,user,config):
 if user['role']=='admin':return config
 config=copy.deepcopy(config)
 ids=asset_ids(state,user)
 by_key={str(asset_id):asset_id for asset_id in ids}
 requested_ids=config.get('assetIds',[])
 if not isinstance(requested_ids,list) or any(type(asset_id) not in (str,int) for asset_id in requested_ids):
  raise ValueError('报告筛选需要有效列表：assetIds')
 requested={str(asset_id) for asset_id in requested_ids}
 if requested-by_key.keys():raise PermissionError('报告包含未授权资产')
 config['assetIds']=[by_key[key] for key in sorted(requested or by_key.keys())]
 if not config['assetIds']:raise PermissionError('没有可生成报告的授权资产')
 return config

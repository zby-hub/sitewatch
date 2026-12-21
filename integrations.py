"""Private local configuration, authenticated remote probes and delivery adapters."""
import base64, hashlib, hmac, json, re, smtplib, ssl, tempfile, time, urllib.request, urllib.error
from ipaddress import ip_address
from threading import RLock
from urllib.parse import parse_qs, urlsplit
from email.message import EmailMessage
from pathlib import Path
ROOT=Path(__file__).resolve().parent
CONFIG=ROOT/'data'/'integrations.json'
CHANNEL_FIELDS = {
    '邮件': ('host', 'port', 'ssl', 'from', 'username', 'password'),
    '飞书': ('webhook', 'secret'),
    '企业微信': ('webhook',),
    '短信': ('gateway', 'token', 'templateId'),
}
SECRET_FIELDS = {'password', 'webhook', 'secret', 'token', 'gateway'}
CONFIG_LOCK = RLock()


def config():
    return json.loads(CONFIG.read_text()) if CONFIG.exists() else {'nodes': [], 'channels': {}}


def canonical_channel(name):
    return '企业微信' if name in ('微信', '微信公众号') else name


def policy_channels(policy):
    names = policy.get('channels')
    if not isinstance(names, list):
        names = [policy.get('channel', '站内')]
    return list(dict.fromkeys(canonical_channel(name) for name in names if isinstance(name, str)))


def channel_config(channels, name):
    if name == '企业微信':
        return channels.get(name, channels.get('微信', {}))
    return channels.get(name, {})


def recipients_from(raw):
    if isinstance(raw, list):
        raw = ' '.join(str(item) for item in raw)
    return list(dict.fromkeys(value for value in re.split(r'[,;，；\s]+', str(raw or '')) if value))


def valid_mailbox(value):
    if not isinstance(value, str) or len(value) > 254:
        return False
    return bool(re.fullmatch(r"[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?", value))


def validate_robot(name, endpoint):
    u = urlsplit(endpoint)
    try:
        valid_port = u.port in (None, 443)
    except ValueError:
        valid_port = False
    if u.scheme != 'https' or u.username or u.password or not valid_port or u.fragment:
        raise ValueError('请填写群机器人的 HTTPS Webhook 地址')
    if name == '飞书':
        valid = u.hostname == 'open.feishu.cn' and re.fullmatch(r'/open-apis/bot/v2/hook/[^/]+', u.path) and not u.query
    else:
        valid = u.hostname == 'qyapi.weixin.qq.com' and u.path == '/cgi-bin/webhook/send' and bool(parse_qs(u.query).get('key'))
    if not valid:
        raise ValueError('请填写' + name + '群机器人的 Webhook 地址')


def validate_channel(name, values):
    if not isinstance(values, dict) or not isinstance(values.get('enabled', False), bool):
        raise ValueError('通知渠道配置格式错误')
    required = {'邮件': ('host', 'from'), '飞书': ('webhook',), '企业微信': ('webhook',), '微信': ('webhook',), '短信': ('gateway', 'token')}[name]
    if values.get('enabled') and any(not isinstance(values.get(key), str) or not values[key].strip() for key in required):
        raise ValueError(name + '渠道缺少必填配置')
    for key in CHANNEL_FIELDS[canonical_channel(name)]:
        if key not in values or key in ('port', 'ssl'):
            continue
        value = values[key]
        if not isinstance(value, str) or len(value) > 4096 or any(ch in value for ch in '\r\n\x00'):
            raise ValueError('渠道配置字段格式错误')
    if name == '邮件':
        if not isinstance(values.get('ssl', True), bool):
            raise ValueError('SMTP 加密方式无效')
        port = str(values.get('port', 465 if values.get('ssl', True) else 587))
        if not re.fullmatch(r'[0-9]{1,5}', port) or not 1 <= int(port) <= 65535:
            raise ValueError('SMTP 端口无效')
        if values.get('from') and not valid_mailbox(values['from']):
            raise ValueError('发件邮箱格式无效')
        host = values.get('host', '')
        if host and not re.fullmatch(r'[A-Za-z0-9.-]+', host):
            try:
                ip_address(host)
            except ValueError:
                raise ValueError('SMTP 服务器请填写主机名或 IP 地址') from None
    elif name in ('飞书', '企业微信') and values.get('webhook'):
        validate_robot(name, values['webhook'])
    elif name in ('微信', '短信'):
        endpoint = values.get('webhook' if name == '微信' else 'gateway')
        if endpoint:
            validate_endpoint(endpoint)


def save(value):
    with CONFIG_LOCK:
        if isinstance(value, dict) and 'channels' not in value:
            value = {**value, 'channels': config().get('channels', {})}
        _save(value)


def _save(value):
    if not isinstance(value,dict) or not isinstance(value.get('nodes',[]),list) or not isinstance(value.get('channels',{}),dict):raise ValueError('配置格式错误')
    for name, values in value.get('channels', {}).items():
        if name not in (*CHANNEL_FIELDS, '微信'):
            raise ValueError('未知通知渠道')
        validate_channel(name, values)
    ids=[]
    for node in value.get('nodes',[]):
        if not node.get('id') or node['id']=='本机' or node['id'] in ids:raise ValueError('节点 ID 重复或无效')
        ids.append(node['id']);validate_endpoint(node.get('url',''))
        if len(node.get('token',''))<24:raise ValueError('节点令牌至少 24 位')
    profiles=value.get('collectionProfiles',[])
    if not isinstance(profiles,list) or len(profiles)>30:raise ValueError('会话配置最多 30 个')
    profile_ids=set()
    for profile in profiles:
        if not isinstance(profile,dict) or not isinstance(profile.get('id'),str) or not profile['id'] or profile['id'] in profile_ids:raise ValueError('会话配置 ID 重复或无效')
        profile_ids.add(profile['id'])
        from urllib.parse import urlsplit
        u=urlsplit(profile.get('origin',''))
        if u.scheme not in ('http','https') or not u.hostname or u.username or u.password or u.path not in ('','/') or u.query or u.fragment:raise ValueError('会话 origin 必须是完整 HTTP/HTTPS 站点源，不含路径或凭据')
        headers=profile.get('headers',{})
        if not isinstance(headers,dict) or len(headers)>10:raise ValueError('会话请求头无效')
        if any(k.lower() not in ('cookie','authorization','x-api-key','accept-language') or not isinstance(v,str) or len(v)>16000 or '\r' in v or '\n' in v for k,v in headers.items()):raise ValueError('会话仅支持 Cookie、Authorization、X-API-Key、Accept-Language，禁止换行')
    CONFIG.parent.mkdir(exist_ok=True)
    with tempfile.NamedTemporaryFile(mode='w', encoding='utf-8', dir=CONFIG.parent, delete=False) as file:
        temp = Path(file.name)
        try:
            json.dump(value, file, ensure_ascii=False, indent=2)
            file.close()
            temp.replace(CONFIG)
        finally:
            temp.unlink(missing_ok=True)


def save_channel(name, changes, clear_secret=False):
    if name not in CHANNEL_FIELDS or not isinstance(changes, dict) or not isinstance(clear_secret, bool):
        raise ValueError('通知渠道配置无效')
    if set(changes) - {'enabled', *CHANNEL_FIELDS[name]}:
        raise ValueError('未知渠道配置字段')
    with CONFIG_LOCK:
        value = config()
        channels = value.setdefault('channels', {})
        legacy = name == '企业微信' and name not in channels and '微信' in channels and not changes.get('webhook')
        updated = dict(channel_config(channels, name))
        for key, field in changes.items():
            if key not in SECRET_FIELDS or field != '':
                updated[key] = field
        optional_secret = {'邮件': 'password', '飞书': 'secret'}.get(name)
        if clear_secret and optional_secret:
            updated.pop(optional_secret, None)
        channels['微信' if legacy else name] = updated
        if name == '企业微信' and not legacy:
            channels.pop('微信', None)
        _save(value)
def validate_endpoint(url):
    from urllib.parse import urlsplit
    u=urlsplit(url)
    if not u.hostname or u.username or u.scheme not in ('https','http'):raise ValueError('端点 URL 无效')
    if u.scheme=='http' and u.hostname not in ('localhost','127.0.0.1','::1'):raise ValueError('非本机端点必须使用 HTTPS')
def public():
    c = config()
    channels = {}
    for name, fields in CHANNEL_FIELDS.items():
        values = channel_config(c.get('channels', {}), name)
        required = {'邮件': ('host', 'from'), '飞书': ('webhook',), '企业微信': ('webhook',), '短信': ('gateway', 'token')}[name]
        channels[name] = {
            'configured': all(bool(values.get(key)) for key in required),
            'enabled': values.get('enabled', False),
            'settings': {key: values[key] for key in fields if key in values and key not in SECRET_FIELDS},
            'saved': [key for key in fields if key in SECRET_FIELDS and values.get(key)],
        }
    return {'nodes':[{'id':n['id'],'region':n.get('region','未标注'),'url':n['url'],'enabled':n.get('enabled',True)} for n in c.get('nodes',[])], 'channels': channels, 'collectionProfiles':[{'id':p['id'],'name':p.get('name',p['id']),'origin':p['origin']} for p in c.get('collectionProfiles',[])]}


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def post(url, body, headers=None, timeout=30, follow_redirects=True):
    validate_endpoint(url)
    req = urllib.request.Request(url, json.dumps(body, ensure_ascii=False).encode('utf-8'), {'Content-Type':'application/json', **(headers or {})})
    handlers = [urllib.request.ProxyHandler({})]
    if not follow_redirects:
        handlers.append(NoRedirect())
    with urllib.request.build_opener(*handlers).open(req, timeout=timeout) as r:
        raw=r.read(2000001)
        if len(raw)>2000000:raise ValueError('适配器响应超过 2MB')
        return json.loads(raw or b'{}')
def remote(node,t,a,baseline,words,profile=None):
    result=post(node['url'].rstrip('/')+'/probe',{'task':t,'asset':a,'baseline':baseline,'words':words,'collectionProfile':profile},{'Authorization':'Bearer '+node['token']},timeout=330)
    rows=result.get('records')
    if not isinstance(rows,list) or len(rows)!=len(t['types']) or sorted(r.get('type','') for r in rows)!=sorted(t['types']):raise ValueError('远程节点返回的检测类型无效')
    for r in rows:
        if r.get('result') not in ('正常','异常','不适用','待建基线','未配置','部分完成','采集失败'):raise ValueError('节点返回未知结果')
        r['node']=node['id'];r['region']=node.get('region','未标注')
    return rows

class DeliveryError(ValueError):
    """An error safe to show to workspace users without credentials or recipient addresses."""


def deliver(channel, body, recipients, subject='观域网站监测通知'):
    channel = canonical_channel(channel)
    c = channel_config(config().get('channels', {}), channel)
    if not c.get('enabled'):
        raise DeliveryError('渠道未配置或未启用')
    try:
        if channel == '邮件':
            return send_email(c, body, recipients, subject)
        if channel == '企业微信':
            truncated = body.encode('utf-8')
            if len(truncated) > 2048:
                body = truncated[:2045].decode('utf-8', errors='ignore') + '…'
            response = post(c['webhook'], {'msgtype': 'text', 'text': {'content': body}}, timeout=12, follow_redirects=False)
            require_robot_ok(response, ('errcode',), '企业微信')
            return '企业微信接口已接受'
        if channel == '飞书':
            payload = {'msg_type': 'text', 'content': {'text': body}}
            if c.get('secret'):
                stamp = str(int(time.time()))
                key = (stamp + '\n' + c['secret']).encode('utf-8')
                payload.update(timestamp=stamp, sign=base64.b64encode(hmac.new(key, b'', hashlib.sha256).digest()).decode('ascii'))
            response = post(c['webhook'], payload, timeout=12, follow_redirects=False)
            require_robot_ok(response, ('code', 'StatusCode'), '飞书')
            return '飞书接口已接受'
        if channel == '短信':
            if not recipients:
                raise DeliveryError('没有短信收件人')
            response = post(c['gateway'], {'recipients': recipients, 'content': body, 'templateId': c.get('templateId', '')}, {'Authorization': 'Bearer ' + c['token']}, timeout=12, follow_redirects=False)
            if not isinstance(response, dict) or response.get('accepted') is not True:
                raise DeliveryError('短信网关未确认接收')
            message_id = response.get('messageId')
            if isinstance(message_id, str) and re.fullmatch(r'[A-Za-z0-9_.:-]{1,100}', message_id):
                return '短信网关已接受，回执：' + message_id
            return '短信网关已接受'
    except DeliveryError:
        raise
    except smtplib.SMTPAuthenticationError:
        raise DeliveryError('SMTP 认证失败，请检查账号与授权码') from None
    except smtplib.SMTPRecipientsRefused:
        raise DeliveryError('SMTP 拒绝了收件人，请检查邮箱地址') from None
    except smtplib.SMTPResponseException as exc:
        raise DeliveryError('SMTP 拒绝发送（代码 %s）' % exc.smtp_code) from None
    except urllib.error.HTTPError as exc:
        raise DeliveryError('外部接口返回 HTTP %s' % exc.code) from None
    except (TimeoutError, urllib.error.URLError, OSError):
        raise DeliveryError('无法连接发送服务，请检查服务器的网络、地址及端口') from None
    except (ValueError, TypeError, KeyError):
        raise DeliveryError('渠道配置或外部接口响应无效') from None
    raise DeliveryError('不支持的外部渠道')


def require_robot_ok(response, codes, provider):
    if not isinstance(response, dict):
        raise DeliveryError(provider + '接口响应无效')
    code = next((response[key] for key in codes if key in response), None)
    if type(code) is int and code == 0:
        return
    details = {19021: '请检查签名密钥及服务器时间'} if provider == '飞书' else {}
    reason = details.get(code, '') if type(code) is int else ''
    suffix = ('（代码 %s）' % code) if type(code) is int else ''
    raise DeliveryError(provider + '接口拒绝消息' + suffix + ('，' + reason if reason else ''))


def send_email(c, body, recipients, subject):
    if not recipients:
        raise DeliveryError('没有邮件收件人')
    if len(recipients) > 50 or any(not valid_mailbox(address) for address in recipients):
        raise DeliveryError('收件邮箱格式无效或超过 50 个')
    message = EmailMessage()
    message['Subject'] = subject
    message['From'] = c['from']
    message['To'] = 'undisclosed-recipients:;' if len(recipients) > 1 else recipients[0]
    message.set_content(body)
    tls_context = ssl.create_default_context()
    if c.get('ssl', True):
        smtp = smtplib.SMTP_SSL(c['host'], int(c.get('port', 465)), timeout=12, context=tls_context)
    else:
        smtp = smtplib.SMTP(c['host'], int(c.get('port', 587)), timeout=12)
    with smtp:
        if not c.get('ssl', True):
            smtp.starttls(context=tls_context)
        if c.get('username'):
            smtp.login(c['username'], c.get('password', ''))
        if smtp.send_message(message, to_addrs=recipients):
            raise DeliveryError('SMTP 已接受部分邮件，有收件人被拒绝')
    return 'SMTP 服务器已接受'

export type VlessSource = 'v2ray' | 'happ';
export const sourceOf = (x: { source?: VlessSource }): VlessSource => (x.source === 'happ' ? 'happ' : 'v2ray');

export interface VlessNode {
  source?: VlessSource;
  id: string;
  proto: 'vless' | 'vmess' | 'trojan' | 'ss';
  name: string;
  host: string;
  port: number;
  raw: string;
  ping?: number;
  subId?: string;
  subName?: string;
}

const b64Decode = (s: string): string => {
  const clean = s.trim().replace(/-/g, '+').replace(/_/g, '/');
  const pad = clean.length % 4 ? clean + '='.repeat(4 - (clean.length % 4)) : clean;
  try {
    return decodeURIComponent(escape(atob(pad)));
  } catch {
    try { return atob(pad); } catch { return ''; }
  }
};

export function parseProxyLine(line: string): VlessNode | null {
  const raw = line.trim();
  if (!raw) return null;
  const uid = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  try {
    if (raw.startsWith('vless://') || raw.startsWith('trojan://')) {
      const proto = raw.startsWith('vless://') ? 'vless' : 'trojan';
      const u = new URL(raw);
      const name = decodeURIComponent(u.hash.replace(/^#/, '')) || `${u.hostname}:${u.port || 443}`;
      return { id: uid, proto, name, host: u.hostname, port: Number(u.port || 443), raw };
    }
    if (raw.startsWith('vmess://')) {
      const obj = JSON.parse(b64Decode(raw.slice(8)));
      if (!obj?.add) return null;
      return {
        id: uid,
        proto: 'vmess',
        name: String(obj.ps || `${obj.add}:${obj.port || 443}`),
        host: String(obj.add),
        port: Number(obj.port || 443),
        raw,
      };
    }
    if (raw.startsWith('ss://')) {
      const hashIdx = raw.indexOf('#');
      const name = hashIdx >= 0 ? decodeURIComponent(raw.slice(hashIdx + 1)) : '';
      const body = (hashIdx >= 0 ? raw.slice(5, hashIdx) : raw.slice(5));
      let hostPort = body;
      if (body.includes('@')) {
        hostPort = body.split('@')[1];
      } else {
        const dec = b64Decode(body);
        if (dec.includes('@')) hostPort = dec.split('@')[1];
      }
      const [host, portStr] = hostPort.split(':');
      if (!host) return null;
      return { id: uid, proto: 'ss', name: name || `${host}:${portStr || 8388}`, host, port: Number(portStr || 8388), raw };
    }
  } catch {}
  return null;
}

export interface SavedSubscription {
  source?: VlessSource;
  id: string;
  name: string;
  url: string;
  updatedAt: number;
  userinfo?: string;
  nodes: VlessNode[];
}

export function decodeProfileTitle(rawTitle: string): string {
  const t = (rawTitle || '').trim();
  if (!t) return '';
  if (t.toLowerCase().startsWith('base64:')) {
    return b64Decode(t.slice(7)).trim() || t;
  }
  return t;
}

export function normalizeSubscriptionInput(rawInput: string): { url?: string; inlineText?: string; hintName?: string; encryptedHapp?: boolean } {
  let s = (rawInput || '').trim();
  if (!s) return {};
  const low = s.toLowerCase();

  // happ://add/<url-or-base64> или happ://crypt/...
  if (low.startsWith('happ://')) {
    const rest = s.slice(7);
    const slashIdx = rest.indexOf('/');
    const action = (slashIdx >= 0 ? rest.slice(0, slashIdx) : rest).toLowerCase();
    const payload = slashIdx >= 0 ? rest.slice(slashIdx + 1) : '';
    const hashIdx = payload.indexOf('#');
    const hintName = hashIdx >= 0 ? decodeURIComponent(payload.slice(hashIdx + 1)) : '';
    const cleanPayload = hashIdx >= 0 ? payload.slice(0, hashIdx) : payload;
    if (action === 'add' || action === 'sub' || action === 'import') {
      const decUrl = decodeURIComponent(cleanPayload);
      if (/^https?:\/\//i.test(decUrl)) return { url: decUrl, hintName };
      const b64 = b64Decode(cleanPayload);
      if (/^https?:\/\//i.test(b64.trim())) return { url: b64.trim(), hintName };
      if (b64.includes('://') || b64.trim().startsWith('{') || b64.trim().startsWith('[')) {
        return { inlineText: b64, hintName };
      }
    }
    const urlMatch = s.match(/https?:\/\/[^\s#]+/i);
    if (urlMatch) return { url: decodeURIComponent(urlMatch[0]), hintName };
    if (action.startsWith('crypt')) return { encryptedHapp: true, hintName };
    return { inlineText: s, hintName };
  }

  // Шифрованный контейнер подписки Happ (all1.all-wrap-01.<iv>.<cipher>.<sig>)
  if (/^all\d+\.[a-z0-9-]+\.[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{20,}/i.test(s)) {
    return { encryptedHapp: true };
  }

  // sub://<base64-url> или v2ray://... или clash://install-config?url=...
  if (low.startsWith('sub://') || low.startsWith('v2ray://')) {
    const body = s.slice(s.indexOf('://') + 3).split('#')[0];
    const dec = b64Decode(body).trim();
    if (/^https?:\/\//i.test(dec)) return { url: dec };
    if (/^https?:\/\//i.test(body)) return { url: decodeURIComponent(body) };
  }
  if (low.startsWith('clash://') || low.startsWith('sing-box://') || low.startsWith('v2rayng://')) {
    try {
      const u = new URL(s.replace(/^[a-z0-9-]+:/i, 'http:'));
      const targetUrl = u.searchParams.get('url');
      if (targetUrl && /^https?:\/\//i.test(targetUrl)) {
        return { url: targetUrl, hintName: u.searchParams.get('name') || '' };
      }
    } catch {}
  }

  if (/^https?:\/\//i.test(s)) {
    const hashIdx = s.indexOf('#');
    const hintName = hashIdx >= 0 ? decodeURIComponent(s.slice(hashIdx + 1)) : '';
    return { url: hashIdx >= 0 ? s.slice(0, hashIdx) : s, hintName };
  }

  return { inlineText: s };
}

function xrayJsonOutboundToNode(cfgObj: any, fallbackName = ''): VlessNode | null {
  try {
    const outbounds = Array.isArray(cfgObj?.outbounds) ? cfgObj.outbounds : (cfgObj?.protocol ? [cfgObj] : []);
    const ob = outbounds.find((o: any) => ['vless', 'vmess', 'trojan', 'shadowsocks'].includes(String(o?.protocol || '').toLowerCase()));
    if (!ob) return null;
    const protoRaw = String(ob.protocol).toLowerCase();
    const proto: VlessNode['proto'] = protoRaw === 'shadowsocks' ? 'ss' : (protoRaw as any);
    const remarks = String(cfgObj?.remarks || cfgObj?.ps || ob.tag || fallbackName || '').trim();
    const stream = ob.streamSettings || {};
    const net = String(stream.network || 'tcp');
    const sec = String(stream.security || 'none');
    const tlsObj = sec === 'reality' ? (stream.realitySettings || {}) : (stream.tlsSettings || {});
    const sni = String(tlsObj.serverName || '');
    const fp = String(tlsObj.fingerprint || 'chrome');
    const pbk = String(tlsObj.publicKey || '');
    const sid = String(tlsObj.shortId || '');
    const spx = String(tlsObj.spiderX || '/');

    let host = '';
    let port = 443;
    let raw = '';
    const uid = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    if (proto === 'vless' || proto === 'trojan') {
      const vnext = ob.settings?.vnext?.[0] || ob.settings?.servers?.[0];
      if (!vnext?.address) return null;
      host = String(vnext.address);
      port = Number(vnext.port || 443);
      const user = vnext.users?.[0] || {};
      const secret = encodeURIComponent(String(user.id || vnext.password || ''));
      const q = new URLSearchParams();
      q.set('type', net);
      q.set('security', sec);
      if (sni) q.set('sni', sni);
      if (fp) q.set('fp', fp);
      if (pbk) q.set('pbk', pbk);
      if (sid) q.set('sid', sid);
      if (spx) q.set('spx', spx);
      if (user.flow) q.set('flow', String(user.flow));
      if (net === 'ws' && stream.wsSettings) {
        if (stream.wsSettings.path) q.set('path', String(stream.wsSettings.path));
        if (stream.wsSettings.headers?.Host) q.set('host', String(stream.wsSettings.headers.Host));
      }
      if (net === 'httpupgrade' && stream.httpupgradeSettings) {
        if (stream.httpupgradeSettings.path) q.set('path', String(stream.httpupgradeSettings.path));
        if (stream.httpupgradeSettings.host) q.set('host', String(stream.httpupgradeSettings.host));
      }
      if (tlsObj.allowInsecure) q.set('allowInsecure', '1');
      if (net === 'grpc' && stream.grpcSettings?.serviceName) {
        q.set('serviceName', String(stream.grpcSettings.serviceName));
      }
      if ((net === 'xhttp' || net === 'splithttp') && (stream.xhttpSettings || stream.splithttpSettings)) {
        const xh = stream.xhttpSettings || stream.splithttpSettings;
        if (xh.path) q.set('path', String(xh.path));
        if (xh.host) q.set('host', String(xh.host));
        if (xh.mode) q.set('mode', String(xh.mode));
      }
      const name = remarks || `${host}:${port}`;
      raw = `${proto}://${secret}@${host}:${port}?${q.toString()}#${encodeURIComponent(name)}`;
      return { id: uid, proto, name, host, port, raw };
    }

    if (proto === 'vmess') {
      const vnext = ob.settings?.vnext?.[0];
      if (!vnext?.address) return null;
      host = String(vnext.address);
      port = Number(vnext.port || 443);
      const user = vnext.users?.[0] || {};
      const name = remarks || `${host}:${port}`;
      const vmessObj = {
        v: '2',
        ps: name,
        add: host,
        port: String(port),
        id: String(user.id || ''),
        aid: String(user.alterId || 0),
        scy: String(user.security || 'auto'),
        net,
        type: 'none',
        host: stream.wsSettings?.headers?.Host || sni,
        path: stream.wsSettings?.path || '/',
        tls: sec === 'tls' ? 'tls' : '',
        sni,
        fp,
      };
      raw = 'vmess://' + btoa(unescape(encodeURIComponent(JSON.stringify(vmessObj))));
      return { id: uid, proto: 'vmess', name, host, port, raw };
    }

    if (proto === 'ss') {
      const srv = ob.settings?.servers?.[0];
      if (!srv?.address) return null;
      host = String(srv.address);
      port = Number(srv.port || 8388);
      const name = remarks || `${host}:${port}`;
      const creds = btoa(`${srv.method || 'aes-256-gcm'}:${srv.password || ''}`);
      raw = `ss://${creds}@${host}:${port}#${encodeURIComponent(name)}`;
      return { id: uid, proto: 'ss', name, host, port, raw };
    }
  } catch {}
  return null;
}

export function parseSubscriptionText(text: string, subMeta?: { id: string; name: string }): VlessNode[] {
  const trimmed = (text || '').trim();
  if (!trimmed) return [];
  const decoded = (trimmed.includes('://') || trimmed.startsWith('{') || trimmed.startsWith('[')) ? trimmed : b64Decode(trimmed);
  const clean = decoded.trim();
  const out: VlessNode[] = [];

  // Поддержка JSON-конфигов Happ / Xray (массив или одиночный объект с outbounds)
  if (clean.startsWith('{') || clean.startsWith('[')) {
    try {
      const parsedJson = JSON.parse(clean);
      const items = Array.isArray(parsedJson) ? parsedJson : [parsedJson];
      for (const item of items) {
        const node = xrayJsonOutboundToNode(item, subMeta?.name || '');
        if (node) {
          if (subMeta) { node.subId = subMeta.id; node.subName = subMeta.name; }
          out.push(node);
        }
      }
      if (out.length > 0) return out;
    } catch {}
  }

  for (const line of decoded.split(/\r?\n/)) {
    const node = parseProxyLine(line);
    if (node) {
      if (subMeta) { node.subId = subMeta.id; node.subName = subMeta.name; }
      out.push(node);
    }
  }
  return out;
}

export interface AppTunnelOpts {
  httpPort?: number;
  appMode?: 'all' | 'include' | 'exclude';
  apps?: string[];
  routeMode?: string;
  customDomains?: string[];
  noInsecure?: boolean;
}

const asciiDomain = (d: string): string => {
  if (!/[^\x00-\x7f]/.test(d)) return d;
  const [, prefix = '', rest] = d.match(/^(domain:|full:)?(.*)$/)!;
  return prefix + new URL(`http://${rest}`).hostname;
};

export function buildXrayConfig(node: VlessNode, socksPort = 10808, opts?: AppTunnelOpts): string {
  if (!node || !node.host || !node.host.trim()) {
    throw new Error('Некорректный сервер: пустой адрес хоста');
  }
  const safePort = Number(node.port);
  if (!Number.isInteger(safePort) || safePort < 1 || safePort > 65535) {
    throw new Error(`Некорректный порт сервера: ${node.port}`);
  }
  let outbound: any = null;

  if (node.proto === 'vless' || node.proto === 'trojan') {
    const u = new URL(node.raw);
    const p = u.searchParams;
    const net = p.get('type') || 'tcp';
    const sec = p.get('security') || (node.proto === 'trojan' ? 'tls' : 'none');
    const sni = p.get('sni') || p.get('peer') || node.host;
    const fp = p.get('fp') || 'chrome';

    const streamSettings: any = { network: net, security: sec };
    if (sec === 'reality') {
      streamSettings.realitySettings = {
        serverName: sni,
        fingerprint: fp,
        publicKey: p.get('pbk') || '',
        shortId: p.get('sid') || '',
        spiderX: p.get('spx') || '/',
      };
    } else if (sec === 'tls') {
      streamSettings.tlsSettings = {
        serverName: sni,
        fingerprint: fp,
        alpn: p.get('alpn') ? p.get('alpn')!.split(',') : undefined,
        allowInsecure: !opts?.noInsecure && ['1', 'true'].includes(p.get('allowInsecure') || p.get('insecure') || '') ? true : undefined,
      };
    }
    if (net === 'ws') {
      streamSettings.wsSettings = {
        path: p.get('path') || '/',
        headers: p.get('host') ? { Host: p.get('host') } : undefined,
      };
    } else if (net === 'grpc') {
      streamSettings.grpcSettings = {
        serviceName: p.get('serviceName') || '',
        multiMode: p.get('mode') === 'multi',
      };
    } else if (net === 'xhttp' || net === 'splithttp') {
      streamSettings.network = 'xhttp';
      streamSettings.xhttpSettings = {
        path: p.get('path') || '/',
        host: p.get('host') || '',
        mode: p.get('mode') || undefined,
      };
    } else if (net === 'httpupgrade') {
      streamSettings.httpupgradeSettings = { path: p.get('path') || '/', host: p.get('host') || sni };
    }

    if (node.proto === 'vless') {
      const flowVal = p.get('flow') || '';
      outbound = {
        protocol: 'vless',
        settings: {
          address: node.host,
          port: node.port,
          id: decodeURIComponent(u.username),
          encryption: p.get('encryption') || 'none',
          ...(flowVal ? { flow: flowVal } : {}),
        },
        streamSettings,
      };
    } else {
      outbound = {
        protocol: 'trojan',
        settings: {
          servers: [{
            address: node.host,
            port: node.port,
            password: decodeURIComponent(u.username),
          }],
        },
        streamSettings,
      };
    }
  } else if (node.proto === 'vmess') {
    const obj = JSON.parse(b64Decode(node.raw.slice(8)));
    const net = obj.net || 'tcp';
    const sec = obj.tls === 'tls' ? 'tls' : 'none';
    const streamSettings: any = { network: net, security: sec };
    if (sec === 'tls') {
      streamSettings.tlsSettings = {
        serverName: obj.sni || obj.host || node.host,
        fingerprint: obj.fp || 'chrome',
        allowInsecure: !opts?.noInsecure && ['1', 'true'].includes(String(obj.allowInsecure ?? obj.insecure ?? '')) ? true : undefined,
      };
    }
    if (net === 'ws') {
      streamSettings.wsSettings = { path: obj.path || '/', headers: obj.host ? { Host: obj.host } : undefined };
    } else if (net === 'grpc') {
      streamSettings.grpcSettings = { serviceName: obj.path || '' };
    } else if (net === 'httpupgrade') {
      streamSettings.httpupgradeSettings = { path: obj.path || '/', host: obj.host || node.host };
    } else if (net === 'xhttp' || net === 'splithttp') {
      streamSettings.network = 'xhttp';
      streamSettings.xhttpSettings = { path: obj.path || '/', host: obj.host || '' };
    }
    outbound = {
      protocol: 'vmess',
      settings: {
        vnext: [{
          address: node.host,
          port: node.port,
          users: [{ id: String(obj.id), alterId: Number(obj.aid || 0), security: String(obj.scy || 'auto') }],
        }],
      },
      streamSettings,
    };
  } else if (node.proto === 'ss') {
    const hashIdx = node.raw.indexOf('#');
    const body = hashIdx >= 0 ? node.raw.slice(5, hashIdx) : node.raw.slice(5);
    let method = 'aes-256-gcm';
    let password = '';
    if (body.includes('@')) {
      const cred = b64Decode(body.split('@')[0]);
      const idx = cred.indexOf(':');
      if (idx > 0) { method = cred.slice(0, idx); password = cred.slice(idx + 1); }
    } else {
      const dec = b64Decode(body);
      const userPart = dec.split('@')[0];
      const idx = userPart.indexOf(':');
      if (idx > 0) { method = userPart.slice(0, idx); password = userPart.slice(idx + 1); }
    }
    outbound = {
      protocol: 'shadowsocks',
      settings: {
        servers: [{ address: node.host, port: node.port, method, password }],
      },
    };
  }

  const httpPort = opts?.httpPort ?? 10809;
  const appMode = opts?.appMode || 'all';
  const cleanApps = (opts?.apps || []).map(a => a.trim()).filter(Boolean);
  const rules: any[] = [
    { type: 'field', ip: ['geoip:private'], outboundTag: 'direct' },
  ];

  if (opts?.routeMode === 'ru') {
    rules.push({ type: 'field', domain: ['domain:ru', 'domain:xn--p1ai', 'domain:su'], outboundTag: 'direct' });
  } else if (opts?.routeMode === 'selected') {
    const doms = (opts?.customDomains || []).map(d => d.trim().replace(/^https?:\/\//i, '').split('/')[0]).filter(Boolean).map(asciiDomain);
    if (doms.length > 0) {
      rules.push({ type: 'field', domain: doms, outboundTag: 'proxy' });
    }
  }

  if (appMode === 'include' && cleanApps.length > 0) {
    rules.push({ type: 'field', process: cleanApps, outboundTag: 'proxy' });
    rules.push({ type: 'field', port: '0-65535', outboundTag: 'direct' });
  } else if (appMode === 'exclude' && cleanApps.length > 0) {
    rules.push({ type: 'field', process: cleanApps, outboundTag: 'direct' });
  }

  const mainOutbound = { ...outbound, tag: 'proxy' };

  return JSON.stringify({
    log: { loglevel: 'warning' },
    inbounds: [
      { tag: 'socks-in', port: socksPort, listen: '127.0.0.1', protocol: 'socks', settings: { auth: 'noauth', udp: true } },
      { tag: 'http-in', port: httpPort, listen: '127.0.0.1', protocol: 'http', settings: { allowTransparent: false } },
    ],
    outbounds: [mainOutbound, { protocol: 'freedom', tag: 'direct' }],
    routing: { domainStrategy: 'AsIs', rules },
  }, null, 2);
}

export const RU_BYPASS_LIST = [
  'localhost', '127.0.0.1', '192.168.*', '10.*', '172.16.*',
  '*.ru', '*.рф', '*.xn--p1ai', '*.su',
  'yandex.ru', '*.yandex.ru', 'ya.ru', '*.ya.ru',
  'vk.com', '*.vk.com', 'vk.ru', '*.vk.ru', 'ok.ru', '*.ok.ru',
  'gosuslugi.ru', '*.gosuslugi.ru', 'mos.ru', '*.mos.ru',
  'sberbank.ru', '*.sberbank.ru', 'tbank.ru', '*.tbank.ru', 'alfabank.ru', '*.alfabank.ru', 'vtb.ru', '*.vtb.ru',
  'ozon.ru', '*.ozon.ru', 'wildberries.ru', '*.wildberries.ru', 'avito.ru', '*.avito.ru',
  'kinopoisk.ru', '*.kinopoisk.ru', 'rutube.ru', '*.rutube.ru', 'dzen.ru', '*.dzen.ru',
].join(';');

export function buildBypassString(routeMode: string, customDomains: string[]): string {
  if (routeMode === 'ru') return RU_BYPASS_LIST;
  if (routeMode === 'selected') {
    const clean = customDomains.map(d => d.trim().replace(/^https?:\/\//i, '').split('/')[0]).filter(Boolean);
    if (clean.length === 0) return '<-loopback>;*';
    const excl = clean.flatMap(d => [d, `*.${d.replace(/^\*\./, '')}`]).join(';');
    return `<-loopback>;*;!${excl.replace(/;/g, ';!')}`;
  }
  return 'localhost;127.0.0.1;192.168.*;10.*';
}


let _nodesCache: { raw: string; list: VlessNode[] } | null = null;
let _subsCache: { raw: string; list: SavedSubscription[] } | null = null;

export function getCachedVlessNodes(): VlessNode[] {
  const raw = localStorage.getItem('enzli.vless_nodes') || '[]';
  if (_nodesCache && _nodesCache.raw === raw) return _nodesCache.list;
  try {
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed) ? parsed : [];
    _nodesCache = { raw, list };
    return list;
  } catch {
    return [];
  }
}

export function setCachedVlessNodes(list: VlessNode[]) {
  const raw = JSON.stringify(list);
  _nodesCache = { raw, list };
  localStorage.setItem('enzli.vless_nodes', raw);
}

export function getCachedVlessSubs(): SavedSubscription[] {
  const raw = localStorage.getItem('enzli.vless_subs') || '[]';
  if (_subsCache && _subsCache.raw === raw) return _subsCache.list;
  try {
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed) ? parsed : [];
    _subsCache = { raw, list };
    return list;
  } catch {
    return [];
  }
}

export function setCachedVlessSubs(list: SavedSubscription[]) {
  const raw = JSON.stringify(list);
  _subsCache = { raw, list };
  localStorage.setItem('enzli.vless_subs', raw);
}


export function formatSubUserinfo(raw?: string): string {
  if (!raw || !raw.trim()) return '';
  const map: Record<string, number> = {};
  for (const part of raw.split(';')) {
    const [k, v] = part.split('=').map(s => (s || '').trim().toLowerCase());
    if (k && v && !Number.isNaN(Number(v))) map[k] = Number(v);
  }
  const bits: string[] = [];
  if (typeof map.total === 'number' && map.total > 0) {
    const used = (map.upload || 0) + (map.download || 0);
    const left = Math.max(0, map.total - used);
    const gb = (n: number) => (n / 1073741824).toFixed(n >= 10737418240 ? 1 : 2);
    bits.push(`Осталось ${gb(left)} / ${gb(map.total)} ГБ`);
  }
  if (typeof map.expire === 'number' && map.expire > 0) {
    const d = new Date(map.expire * 1000);
    if (!Number.isNaN(d.getTime())) {
      bits.push(`до ${d.toLocaleDateString('ru-RU')}`);
    }
  }
  return bits.join(' · ');
}

export async function pingNodesBatch(
  list: VlessNode[],
  pingFn: (host: string, port: number) => Promise<number>,
  onProgress?: (updated: VlessNode[]) => void
): Promise<VlessNode[]> {
  const copy = list.map(n => ({ ...n }));
  const batchSize = 8;
  for (let i = 0; i < copy.length; i += batchSize) {
    const slice = copy.slice(i, i + batchSize);
    await Promise.all(
      slice.map(async (item, idx) => {
        const ms = await pingFn(item.host, item.port).catch(() => -1);
        copy[i + idx] = { ...item, ping: ms };
      })
    );
    if (onProgress) onProgress([...copy]);
  }
  return copy;
}

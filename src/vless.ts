export interface VlessNode {
  id: string;
  proto: 'vless' | 'vmess' | 'trojan' | 'ss';
  name: string;
  host: string;
  port: number;
  raw: string;
  ping?: number;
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

export function parseSubscriptionText(text: string): VlessNode[] {
  const trimmed = text.trim();
  const decoded = trimmed.includes('://') ? trimmed : b64Decode(trimmed);
  return decoded
    .split(/\r?\n/)
    .map(parseProxyLine)
    .filter((x): x is VlessNode => x !== null);
}

export function buildXrayConfig(node: VlessNode, socksPort = 10808): string {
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
      };
    }

    if (node.proto === 'vless') {
      outbound = {
        protocol: 'vless',
        settings: {
          vnext: [{
            address: node.host,
            port: node.port,
            users: [{
              id: decodeURIComponent(u.username),
              encryption: p.get('encryption') || 'none',
              flow: p.get('flow') || '',
            }],
          }],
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
      streamSettings.tlsSettings = { serverName: obj.sni || obj.host || node.host, fingerprint: 'chrome' };
    }
    if (net === 'ws') {
      streamSettings.wsSettings = { path: obj.path || '/', headers: obj.host ? { Host: obj.host } : undefined };
    } else if (net === 'grpc') {
      streamSettings.grpcSettings = { serviceName: obj.path || '' };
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

  return JSON.stringify({
    log: { loglevel: 'warning' },
    inbounds: [{
      tag: 'socks-in',
      port: socksPort,
      listen: '127.0.0.1',
      protocol: 'socks',
      settings: { auth: 'noauth', udp: true },
    }],
    outbounds: [outbound, { protocol: 'freedom', tag: 'direct' }],
  }, null, 2);
}

export const RU_BYPASS_LIST = [
  'localhost', '127.0.0.1', '192.168.*', '10.*', '172.16.*',
  '*.ru', '*.рф', '*.su',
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

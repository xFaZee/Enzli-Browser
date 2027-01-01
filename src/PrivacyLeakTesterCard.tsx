import { ShieldAlert } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';

export interface LeakTesterProps {
  proxy: string;
  webrtc: boolean;
  trackers: boolean;
  referrer: boolean;
  httpsOnly: boolean;
  dohUrl: string;
  block3pCookies: boolean;
  sendGpc: boolean;
  blockBeacon: boolean;
  blockGeo: boolean;
  blockMedia: boolean;
  blockNotif: boolean;
  blockClip: boolean;
  browserMask: string;
  fpDomains: string;
}

type Status = 'pass' | 'warn' | 'fail';
interface AuditRow {
  id: string;
  title: string;
  status: Status;
  badge: string;
  detail: string;
}

function getCanvasHash(): string {
  try {
    const c = document.createElement('canvas');
    c.width = 180;
    c.height = 36;
    const ctx = c.getContext('2d');
    if (!ctx) return 'N/A';
    ctx.fillStyle = '#7c3aed';
    ctx.fillRect(10, 4, 60, 20);
    ctx.fillStyle = '#10b981';
    ctx.font = '13px sans-serif';
    ctx.fillText('EnzliShield', 6, 22);
    const s = c.toDataURL();
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    c.width = 0; c.height = 0;
    return (h >>> 0).toString(16).padStart(8, '0').toUpperCase();
  } catch {
    return 'ERR';
  }
}

function getGpuName(): string {
  try {
    const c = document.createElement('canvas');
    const gl = (c.getContext('webgl') || c.getContext('experimental-webgl')) as WebGLRenderingContext | null;
    if (!gl) return 'WebGL отключён';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (ext) {
      const r = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
      if (r) return String(r);
    }
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const raw = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    c.width = 0; c.height = 0;
    return String(raw || 'Unknown');
  } catch {
    return 'Скрыто';
  }
}

function probeWebRtc(): Promise<string[]> {
  const PC = window.RTCPeerConnection || (window as any).webkitRTCPeerConnection;
  if (!PC) return Promise.resolve([]);
  return new Promise(resolve => {
    const ips = new Set<string>();
    let done = false;
    let pc: RTCPeerConnection | null = null;
    const finish = () => {
      if (done) return;
      done = true;
      try { pc?.close(); } catch {}
      resolve([...ips]);
    };
    const t = setTimeout(finish, 1800);
    try {
      pc = new PC({ iceServers: [{ urls: 'stun:https://google.com' }] });
      pc.createDataChannel('p');
      pc.onicecandidate = e => {
        if (!e.candidate) { clearTimeout(t); finish(); return; }
        const m = (e.candidate.candidate || '').match(/\\b(?:\\d{1,3}\\.){3}\\d{1,3}\\b/g) || [];
        for (const ip of m) {
          if (!ip.startsWith('10.') && !ip.startsWith('192.168.') && !ip.startsWith('127.') && ip !== '0.0.0.0') {
            ips.add(ip);
          }
        }
      };
      pc.createOffer().then(o => pc?.setLocalDescription(o)).catch(() => { clearTimeout(t); finish(); });
    } catch { clearTimeout(t); finish(); }
  });
}


async function fetch2ipStyle(): Promise<{ ip: string; geo: string } | null> {
  const sources = [
    { u: 'https://ipify.org', p: (d: any) => d?.ip && !String(d.ip).includes(':') ? { ip: String(d.ip), geo: '' } : null },
    { u: 'https://ipwho.is', p: (d: any) => d?.success !== false && d?.ip && !String(d.ip).includes(':') ? { ip: String(d.ip), geo: String(d.country_code || '') } : null },
    { u: 'https://ipapi.co', p: (d: any) => d?.ip && !String(d.ip).includes(':') ? { ip: String(d.ip), geo: String(d.country_code || '') } : null },
  ];
  for (const s of sources) {
    const ctrl = new AbortController();
    const tm = setTimeout(() => ctrl.abort(), 3000);
    try {
      const r = await fetch(s.u, { signal: ctrl.signal, cache: 'no-store' });
      if (r.ok) {
        const res = s.p(await r.json());
        if (res?.ip) return res;
      }
    } catch {} finally { clearTimeout(tm); }
  }
  return null;
}

export function PrivacyLeakTesterCard(props: LeakTesterProps) {
  const readCache = () => {
    try { return JSON.parse(sessionStorage.getItem('enzli.leak_cache') || 'null'); } catch { return null; }
  };
  const cached = readCache();
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState(true);
  const [tested, setTested] = useState<boolean>(() => Boolean(cached?.tested));
  const [extIp, setExtIp] = useState<string>(() => cached?.extIp || '—');
  const [rtcIps, setRtcIps] = useState<string[]>(() => Array.isArray(cached?.rtcIps) ? cached.rtcIps : []);
  const [ghostOn, setGhostOn] = useState<boolean>(() => Boolean(cached?.ghostOn));
  const [ghostTz, setGhostTz] = useState<string>(() => String(cached?.ghostTz || ''));
  const [ghostMeta, setGhostMeta] = useState<any>(() => cached?.ghostMeta || null);
  const [shieldOn, setShieldOn] = useState<boolean>(() => cached?.shieldOn !== false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [timeStr, setTimeStr] = useState<string>(() => String(cached?.timeStr || ''));

  useEffect(() => {
    Promise.all([
      invoke<any>('ghost_status').catch(() => null),
      invoke<any>('shield_stats').catch(() => null),
    ]).then(([gh, sh]) => {
      if (gh) {
        setGhostOn(Boolean(gh.enabled));
        setGhostTz(gh.enabled && gh.geo_preset && gh.geo_preset !== 'auto' ? String(gh.geo_label || gh.geo_preset) : '');
        setGhostMeta(gh);
      }
      if (sh && typeof sh.enabled === 'boolean') setShieldOn(sh.enabled);
    });
  }, []);

  const runTest = async () => {
    setBusy(true);
    const [webRes, rustRes, stunIps, gh, sh] = await Promise.all([
      fetch2ipStyle(),
      invoke<{ ip?: string; geo?: string }>('check_external_ip').catch(() => null),
      probeWebRtc(),
      invoke<any>('ghost_status').catch(() => null),
      invoke<any>('shield_stats').catch(() => null),
    ]);
    const hasPx = Boolean(props.proxy.trim());
    const primary = hasPx ? (rustRes?.ip ? rustRes : null) : (rustRes?.ip ? rustRes : webRes);
    const rawIp = primary?.ip || '';
    const rawGeo = primary?.geo || (!hasPx ? webRes?.geo : '') || '';
    const nextIp = rawIp ? (rawGeo ? `${rawIp} (${rawGeo})` : rawIp) : (hasPx ? 'Proxy не отвечает' : 'Не определён');
    const nextGhOn = Boolean(gh?.enabled);
    const nextGhTz = gh?.enabled && gh?.geo_preset && gh?.geo_preset !== 'auto' ? String(gh.geo_label || gh.geo_preset) : '';
    const nextShOn = sh && typeof sh.enabled === 'boolean' ? sh.enabled : shieldOn;
    const nextTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    setExtIp(nextIp);
    setRtcIps(stunIps);
    setGhostOn(nextGhOn);
    setGhostTz(nextGhTz);
    setGhostMeta(gh || null);
    setShieldOn(nextShOn);
    setTested(true);
    setTimeStr(nextTime);
    try {
      sessionStorage.setItem('enzli.leak_cache', JSON.stringify({
        tested: true, extIp: nextIp, rtcIps: stunIps, ghostOn: nextGhOn, ghostTz: nextGhTz, ghostMeta: gh || null, shieldOn: nextShOn, timeStr: nextTime,
      }));
    } catch {}
    setBusy(false);
    setExpanded(true);
  };

  const leaked = tested && rtcIps.length > 0 && extIp !== '—' && extIp !== 'Не определён' && rtcIps.some(ip => ip !== extIp);
  const [cHash] = useState(() => getCanvasHash());
  const [gpu] = useState(() => getGpuName());
  const isStealth = props.browserMask !== 'enzli';
  const maskText = props.browserMask === 'chrome' ? 'Chrome 134' : props.browserMask === 'yandex' ? 'YaBrowser 25.2' : props.browserMask === 'edge' ? 'Edge 134' : 'Enzli Native';
  const cores = navigator.hardwareConcurrency || 0;
  const mem = (navigator as any).deviceMemory || 0;
  const sysTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const hasDoh = Boolean(props.dohUrl.trim());
  const fpCount = props.fpDomains.split(',').map(s => s.trim()).filter(Boolean).length;

  let score = (leaked ? 0 : props.webrtc ? 25 : 12) + (ghostOn ? 18 : fpCount > 0 ? 12 : 6) + (ghostOn ? 12 : 5) + (isStealth ? 15 : 3) + (ghostOn ? 10 : 5) + (ghostTz ? 10 : 6) + (hasDoh && props.httpsOnly ? 10 : hasDoh ? 8 : 4);
  score = Math.min(100, Math.max(0, score));

  const rows: AuditRow[] = [
    {
      id: 'webrtc',
      title: 'Утечка IP через WebRTC (WebRTC & IP Leak)',
      status: leaked ? 'fail' : props.webrtc ? 'pass' : 'warn',
      badge: leaked ? 'Утечка IP!' : !tested ? (props.webrtc ? 'Защита вкл' : 'Риск UDP') : rtcIps.length === 0 ? 'STUN блок' : 'Совпадает',
      detail: leaked ? `STUN вернул ${rtcIps.join(', ')}, внешний IP: ${extIp}.` : `Политика WebRTC: ${props.webrtc ? 'блокировка не-прокси UDP' : 'отключена'}.`,
    },
    {
      id: 'canvas',
      title: 'Отпечаток Canvas (Canvas 2D Hash)',
      status: ghostOn ? 'pass' : 'warn',
      badge: ghostOn ? `Шум #${cHash}` : `#${cHash}`,
      detail: ghostOn ? `Ghost Identity добавляет шум. Хэш: ${cHash}.` : `Хэш Canvas: ${cHash}. Доменов в списке: ${fpCount}.`,
    },
    {
      id: 'webgl',
      title: 'Видеокарта и рендер (WebGL Renderer)',
      status: ghostOn ? 'pass' : 'warn',
      badge: ghostOn ? 'Спуфинг GPU' : 'Нативный',
      detail: ghostOn && ghostMeta?.webgl_renderer ? `Подменён: ${ghostMeta.webgl_renderer} (хост: ${gpu}).` : `Рендер: ${gpu}.`,
    },
    {
      id: 'ua',
      title: 'Маска браузера (User-Agent & Client Hints)',
      status: isStealth ? 'pass' : 'fail',
      badge: maskText,
      detail: isStealth ? `Заголовки UA и Sec-CH-UA подменены под ${maskText}.` : 'Нативный Enzli UA (риск капчи).',
    },
    {
      id: 'hw',
      title: 'Процессор и память (Hardware & Memory)',
      status: ghostOn ? 'pass' : 'warn',
      badge: ghostOn ? 'Подменено' : `${cores} CPU / ${mem || '?'} GB`,
      detail: ghostOn && ghostMeta?.cores ? `Подменено: ${ghostMeta.cores} ядер, ${ghostMeta.memory} ГБ RAM, ${ghostMeta.screen}.` : `${cores} ядер, ${mem || 'N/A'} ГБ RAM, экран ${window.screen.width}x${window.screen.height}.`,
    },
    {
      id: 'tz',
      title: 'Часовой пояс и язык (Timezone & Locale)',
      status: ghostTz ? 'pass' : 'warn',
      badge: ghostTz ? ghostTz.split('(')[0].trim() : sysTz,
      detail: ghostTz ? `CDP + JS подмена во вкладках: ${ghostTz} (системная: ${sysTz}).` : `Системная зона: ${sysTz} (выберите гео в Ghost Identity).`,
    },
    {
      id: 'dns',
      title: 'Шифрованный DNS и сеть (DoH / DNS & Network)',
      status: hasDoh && props.httpsOnly ? 'pass' : hasDoh || props.trackers ? 'warn' : 'fail',
      badge: hasDoh ? 'DoH Вкл' : 'Системный DNS',
      detail: `DoH: ${hasDoh ? props.dohUrl : 'выкл'}, HTTPS-Only: ${props.httpsOnly ? 'вкл' : 'выкл'}, GPC: ${props.sendGpc ? 'вкл' : 'выкл'}, Shield: ${shieldOn ? 'вкл' : 'выкл'}.`,
    },
  ];

  const scCls = score >= 80 ? 'text-emerald-400 border-emerald-500/40 bg-emerald-500/10' : score >= 55 ? 'text-amber-300 border-amber-500/40 bg-amber-500/10' : 'text-red-400 border-red-500/40 bg-red-500/10';
  const barCls = score >= 80 ? 'bg-emerald-400' : score >= 55 ? 'bg-amber-400' : 'bg-red-500';
  const dotCls = (s: Status) => s === 'pass' ? 'bg-emerald-400' : s === 'warn' ? 'bg-amber-400' : 'bg-red-500';
  const bdgCls = (s: Status) => s === 'pass' ? 'text-emerald-300 bg-emerald-500/10 border-emerald-500/30' : s === 'warn' ? 'text-amber-300 bg-amber-500/10 border-amber-500/30' : 'text-red-300 bg-red-500/10 border-red-500/30';

  return (
    <div className="p-4 rounded-lg bg-[#0c0c12] border border-zinc-800 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-white leading-tight">Проверка анонимности</div>
          <div className="text-[10px] text-zinc-400 mt-0.5">Полигон утечек IP и отпечатков (Leak Tester)</div>
        </div>
        <button type="button" disabled={busy} onClick={runTest} className="h-7 w-[98px] rounded bg-(--a) text-black font-semibold text-[10.5px] text-center cursor-pointer hover:opacity-90 disabled:opacity-50 shrink-0">
          {busy ? 'Проверка...' : tested ? 'Перепроверить' : 'Проверить'}
        </button>
      </div>

      <div className="p-3 rounded-lg bg-[#08080c] border border-zinc-800/90 space-y-2">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-[10px] uppercase tracking-wider text-zinc-500 font-semibold">Индекс защиты (Stealth Score)</div>
            <div className="text-[11px] text-zinc-300 mt-0.5">{score >= 80 ? 'Высокий уровень анонимности' : score >= 55 ? 'Средний уровень защиты' : 'Есть риск утечки данных'}</div>
          </div>
          <div className={`px-2.5 py-1 rounded-md border font-mono text-sm font-bold ${scCls}`}>{score}%</div>
        </div>
        <div className="w-full h-1.5 rounded-full bg-[#151520] overflow-hidden">
          <div style={{ width: `${score}%` }} className={`h-full transition-all duration-300 ${barCls}`} />
        </div>
        <div className="grid grid-cols-2 gap-1.5 pt-1 text-[10px]">
          <div className="px-2 py-1 rounded bg-[#0c0c12] border border-zinc-800/80">
            <div className="text-zinc-500">Внешний IP{props.proxy.trim() ? ' (Proxy)' : ''}</div>
            <div title={extIp} className="font-mono text-zinc-200 truncate mt-0.5">{extIp}</div>
          </div>
          <div className="px-2 py-1 rounded bg-[#0c0c12] border border-zinc-800/80">
            <div className="text-zinc-500">WebRTC STUN IP</div>
            <div className="font-mono text-zinc-200 truncate mt-0.5">{!tested ? 'Не проверялся' : rtcIps.length ? rtcIps.join(', ') : 'Скрыт (0 IP)'}</div>
          </div>
        </div>
      </div>

      <div className="space-y-1.5">
        {rows.map(r => (
          <div key={r.id} onClick={() => setOpenId(openId === r.id ? null : r.id)} className="p-2 rounded-md bg-[#08080c] border border-zinc-800/80 hover:border-zinc-700 cursor-pointer transition">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotCls(r.status)}`} />
                <span className="text-[11px] font-medium text-zinc-200 truncate">{r.title}</span>
              </div>
              <span className={`text-[10px] px-1.5 py-0.5 rounded border font-mono shrink-0 ${bdgCls(r.status)}`}>{r.badge}</span>
            </div>
            {openId === r.id && <div className="text-[10px] text-zinc-400 leading-relaxed mt-1.5 pt-1.5 border-t border-zinc-800/70">{r.detail}</div>}
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between text-[10px] text-zinc-500 pt-0.5">
        <span>Нажмите на строку для деталей</span>
        {timeStr && <span className="font-mono">{timeStr}</span>}
      </div>
    </div>
  );
}

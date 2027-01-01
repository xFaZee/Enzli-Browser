import React, { useEffect, useState } from 'react';
import { getVersion } from '@tauri-apps/api/app';
import { invoke } from '@tauri-apps/api/core';
import { Check, CheckCircle2, Compass, Copy, Cpu, Download, ExternalLink, FileText, Ghost, Globe, Layers, RefreshCw, Shield, Upload, Wifi } from 'lucide-react';
import { checkAppUpdate, installAppUpdate, subscribeUpdate, UpdateState } from './updater';
import { EnzliShieldLogo } from './shared';

export function AboutUpdateCard({
  onOpenUrl,
  onExportBackup,
  onImportBackup,
}: {
  onOpenUrl?: (u: string) => void;
  onExportBackup?: () => void;
  onImportBackup?: () => void;
}) {
  const [curVer, setCurVer] = useState('0.1.2');
  const [autoCheck, setAutoCheck] = useState(() => localStorage.getItem('enzli.auto_update') !== '0');
  const [st, setSt] = useState<UpdateState>({ status: 'idle', version: '', notes: '', progress: 0, error: '' });
  const [diag, setDiag] = useState({ wvMb: 0, actTabs: 0, shieldOn: false, shieldBlocked: 0, zapActive: false, zapPreset: '', ghostOn: false, ghostPersona: '' });
  const [copied, setCopied] = useState(false);
  const [isDefault, setIsDefault] = useState(false);
  const [defHint, setDefHint] = useState(false);
  const [ghRel, setGhRel] = useState<{ tag: string; body: string; date: string } | null>(null);

  const loadDiag = () => {
    Promise.all([
      invoke<any>('get_system_stats').catch(() => null),
      invoke<any>('shield_stats').catch(() => null),
      invoke<any>('zapret_status').catch(() => null),
      invoke<any>('ghost_status').catch(() => null),
      invoke<boolean>('check_is_default_browser').catch(() => false),
    ]).then(([sys, sh, zap, gh, defBr]) => {
      setIsDefault(Boolean(defBr));
      setDiag({
        wvMb: sys?.webview_ram_mb || 0,
        actTabs: Array.isArray(sys?.active_labels) ? sys.active_labels.length : 0,
        shieldOn: Boolean(sh?.enabled),
        shieldBlocked: Number(sh?.blocked || 0),
        zapActive: Boolean(zap?.running),
        zapPreset: String(zap?.preset || localStorage.getItem('enzli.zapret_preset') || 'general.bat'),
        ghostOn: Boolean(gh?.enabled),
        ghostPersona: String(gh?.persona || 'Standard'),
      });
    });
  };

  const loadGithubRelease = () => {
    fetch('https://github.com', { headers: { Accept: 'application/vnd.github+json' } })
      .then(r => (r.ok ? r.json() : fetch('https://github.com').then(r2 => r2.json()).then(arr => (Array.isArray(arr) ? arr[0] : null))))
      .then(data => {
        if (data?.tag_name) {
          setGhRel({
            tag: String(data.tag_name),
            body: String(data.body || '').trim(),
            date: data.published_at ? new Date(data.published_at).toLocaleDateString('ru-RU') : '',
          });
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    getVersion().then(setCurVer).catch(() => {});
    loadDiag();
    loadGithubRelease();
    const onFocus = () => invoke<boolean>('check_is_default_browser').then(v => setIsDefault(Boolean(v))).catch(() => {});
    window.addEventListener('focus', onFocus);
    const unsub = subscribeUpdate(setSt);
    return () => {
      window.removeEventListener('focus', onFocus);
      unsub();
    };
  }, []);

  const handleSetDefault = async () => {
    await invoke('set_as_default_browser').catch(() => {});
    setDefHint(true);
    setTimeout(() => {
      invoke<boolean>('check_is_default_browser').then(v => setIsDefault(Boolean(v))).catch(() => {});
    }, 1500);
  };

  const copySysInfo = () => {
    const info = [
      `Enzli Browser: v${curVer}${ghRel?.tag ? ` (GitHub: ${ghRel.tag})` : ''}`,
      `Браузер по умолчанию: ${isDefault ? 'Да' : 'Нет'}`,
      `User-Agent: ${navigator.userAgent}`,
      `Платформа: ${navigator.platform} (${window.screen.width}x${window.screen.height})`,
      `Память WebView2: ${diag.wvMb} МБ (активных вкладок: ${diag.actTabs})`,
      `Enzli Shield: ${diag.shieldOn ? `Вкл (заблокировано: ${diag.shieldBlocked})` : 'Выкл'}`,
      `Zapret DPI: ${diag.zapActive ? `Активен (${diag.zapPreset})` : 'Выкл'}`,
      `Ghost Identity: ${diag.ghostOn ? diag.ghostPersona : 'Выкл'}`,
    ].join('\n');
    navigator.clipboard.writeText(info).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    }).catch(() => {});
  };

  const busy = st.status === 'checking' || st.status === 'downloading';
  const latestNotes = st.notes || ghRel?.body || '';
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      <div className="lg:col-span-7 space-y-3">
        <div className="p-4 rounded-lg bg-[#0c0c12] border border-zinc-800 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-(--a)/15 border border-(--a)/40 flex items-center justify-center shrink-0 shadow-[0_0_20px_rgba(124,58,237,0.2)]">
                <EnzliShieldLogo className="w-6 h-6 text-(--a)" />
              </div>
              <div>
                <div className="text-sm font-bold text-white flex flex-wrap items-center gap-2">
                  <span>Enzli Browser</span>
                  <span className="px-2 py-0.5 rounded-md bg-(--a)/15 border border-(--a)/40 text-[11px] font-mono text-(--a)">v{curVer}</span>
                  {ghRel?.tag && (
                    <span className="px-2 py-0.5 rounded-md bg-zinc-900 border border-zinc-800 text-[10px] font-mono text-zinc-400">
                      GitHub: {ghRel.tag}{ghRel.date ? ` · ${ghRel.date}` : ''}
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-zinc-400 mt-0.5">Приватный браузер на базе Tauri + WebView2 · Ed25519 Signed</div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={busy}
                onClick={() => { checkAppUpdate(false); loadGithubRelease(); }}
                className="h-8 px-3 rounded-lg border border-zinc-700 hover:border-(--a) bg-[#14141e] text-xs text-zinc-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${st.status === 'checking' ? 'animate-spin text-(--a)' : ''}`} />
                <span>{st.status === 'checking' ? 'Проверка...' : 'Проверить обновления'}</span>
              </button>
              {(st.status === 'available' || st.status === 'downloading') && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => installAppUpdate()}
                  className="h-8 px-3.5 rounded-lg bg-(--a) text-black font-semibold text-xs cursor-pointer disabled:opacity-50 shadow-lg"
                >
                  {st.status === 'downloading' ? `Загрузка ${st.progress}%` : `Обновить до v${st.version}`}
                </button>
              )}
            </div>
          </div>

          {st.status === 'downloading' && (
            <div className="w-full h-1.5 rounded-full bg-[#151520] overflow-hidden">
              <div style={{ width: `${st.progress}%` }} className="h-full bg-(--a) transition-all duration-200" />
            </div>
          )}

          {st.status === 'up_to_date' && (
            <div className="text-[11px] text-emerald-400 flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5" />
              <span>Установлена самая свежая версия Enzli Browser.</span>
            </div>
          )}

          {st.status === 'error' && st.error && (
            <div className="text-[11px] text-amber-300">{st.error}</div>
          )}

          {latestNotes && (
            <div className="p-3 rounded-lg bg-[#08080c] border border-zinc-800/90 space-y-1.5">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-300">
                <FileText className="w-3.5 h-3.5 text-(--a)" />
                <span>Что нового {ghRel?.tag ? `(${ghRel.tag})` : ''}</span>
              </div>
              <div className="text-[11px] text-zinc-400 whitespace-pre-line leading-relaxed max-h-36 overflow-y-auto pr-1">
                {latestNotes}
              </div>
            </div>
          )}

          <div className="pt-3 border-t border-zinc-800/80 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-white">Автоматически проверять обновления при запуске</div>
              <div className="text-[11px] text-zinc-400">Тихая фоновая проверка релизов GitHub после старта браузера</div>
            </div>
            <button
              type="button"
              onClick={() => { const n = !autoCheck; setAutoCheck(n); localStorage.setItem('enzli.auto_update', n ? '1' : '0'); }}
              className={`h-7 px-3 rounded text-xs font-medium cursor-pointer shrink-0 ${autoCheck ? 'bg-(--a) text-black' : 'bg-zinc-800 text-zinc-300'}`}
            >
              {autoCheck ? 'Вкл' : 'Выкл'}
            </button>
          </div>
        </div>

        <div className="p-4 rounded-lg bg-[#0c0c12] border border-zinc-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-(--a)/15 border border-(--a)/40 flex items-center justify-center shrink-0">
                <Compass className="w-3.5 h-3.5 text-(--a)" />
              </div>
              <div>
                <div className="text-xs font-medium text-white">Браузер по умолчанию</div>
                <div className="text-[11px] text-zinc-400">
                  {isDefault
                    ? 'Enzli Browser используется для открытия всех ссылок в Windows'
                    : defHint
                      ? 'Выберите Enzli Browser в открывшемся окне параметров Windows'
                      : 'Открывать внешние ссылки и HTML-файлы в Enzli Browser'}
                </div>
              </div>
            </div>
            {isDefault ? (
              <span className="h-7 px-3 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-medium flex items-center gap-1.5 shrink-0">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Основной браузер</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={handleSetDefault}
                className="h-7 px-3 rounded-lg bg-(--a) text-black font-semibold text-xs cursor-pointer hover:opacity-90 shrink-0"
              >
                Сделать основным
              </button>
            )}
          </div>

          <div className="pt-3 border-t border-zinc-800/80 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-white">Резервная копия и перенос настроек</div>
              <div className="text-[11px] text-zinc-400">Все параметры автоматически дублируются в settings.json на диске</div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {onExportBackup && (
                <button type="button" onClick={onExportBackup} className="h-7 px-2.5 rounded border border-zinc-700 hover:border-(--a) bg-[#14141c] text-xs text-zinc-200 flex items-center gap-1 cursor-pointer">
                  <Download className="w-3 h-3 text-(--a)" /> Экспорт JSON
                </button>
              )}
              {onImportBackup && (
                <button type="button" onClick={onImportBackup} className="h-7 px-2.5 rounded bg-(--a) text-black font-semibold text-xs flex items-center gap-1 cursor-pointer">
                  <Upload className="w-3 h-3" /> Импорт JSON
                </button>
              )}
            </div>
          </div>

          <div className="pt-3 border-t border-zinc-800/80 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-white">Диагностический отчёт</div>
              <div className="text-[11px] text-zinc-400">Версия сборки, активные модули и параметры WebView2 для баг-репорта</div>
            </div>
            <button
              type="button"
              onClick={copySysInfo}
              className="h-7 px-3 rounded border border-zinc-700 hover:border-(--a) bg-[#14141c] text-xs text-zinc-200 flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-(--a)" />}
              <span>{copied ? 'Скопировано' : 'Скопировать инфо'}</span>
            </button>
          </div>
        </div>
      </div>
      <div className="lg:col-span-5 space-y-3">
        <div className="p-4 rounded-lg bg-[#0c0c12] border border-zinc-800 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-(--a)/15 border border-(--a)/40 flex items-center justify-center shrink-0">
                <Cpu className="w-3.5 h-3.5 text-(--a)" />
              </div>
              <div className="text-xs font-semibold text-white">Состояние встроенных модулей</div>
            </div>
            <button type="button" onClick={loadDiag} className="text-[11px] text-(--a) hover:underline cursor-pointer">Обновить</button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="p-2.5 rounded-lg bg-[#08080c] border border-zinc-800/90 space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
                <Shield className={`w-3.5 h-3.5 ${diag.shieldOn ? 'text-emerald-400' : 'text-zinc-500'}`} />
                <span>Enzli Shield</span>
              </div>
              <div className="text-xs font-semibold text-white">
                {diag.shieldOn ? `Активен · ${diag.shieldBlocked} блок.` : 'Выключен'}
              </div>
            </div>

            <div className="p-2.5 rounded-lg bg-[#08080c] border border-zinc-800/90 space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
                <Wifi className={`w-3.5 h-3.5 ${diag.zapActive ? 'text-(--a)' : 'text-zinc-500'}`} />
                <span>Zapret DPI</span>
              </div>
              <div className="text-xs font-semibold text-white truncate">
                {diag.zapActive ? diag.zapPreset : 'Остановлен'}
              </div>
            </div>

            <div className="p-2.5 rounded-lg bg-[#08080c] border border-zinc-800/90 space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
                <Ghost className={`w-3.5 h-3.5 ${diag.ghostOn ? 'text-emerald-400' : 'text-zinc-500'}`} />
                <span>Ghost Identity</span>
              </div>
              <div className="text-xs font-semibold text-white truncate">
                {diag.ghostOn ? diag.ghostPersona : 'Стандартный'}
              </div>
            </div>

            <div className="p-2.5 rounded-lg bg-[#08080c] border border-zinc-800/90 space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
                <Layers className="w-3.5 h-3.5 text-(--a)" />
                <span>Память вкладок</span>
              </div>
              <div className="text-xs font-mono font-semibold text-white">
                {diag.wvMb} МБ · {diag.actTabs} акт.
              </div>
            </div>
          </div>
        </div>

        <div className="p-4 rounded-lg bg-[#0c0c12] border border-zinc-800 space-y-3">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-(--a)/15 border border-(--a)/40 flex items-center justify-center shrink-0">
              <Globe className="w-3.5 h-3.5 text-(--a)" />
            </div>
            <div className="text-xs font-semibold text-white">Движок и архитектура</div>
          </div>

          <div className="divide-y divide-zinc-800/70 text-xs">
            {[
              { k: 'Ядро приложения', v: 'Tauri v2 · Rust 2021' },
              { k: 'Движок рендера', v: 'Microsoft Edge WebView2' },
              { k: 'Сетевой туннель', v: 'Xray-core + Zapret DPI' },
              { k: 'Проверка обновлений', v: 'Ed25519 Signature' },
            ].map(row => (
              <div key={row.k} className="py-2 flex items-center justify-between gap-2">
                <span className="text-zinc-400">{row.k}</span>
                <span className="font-mono text-[11px] text-zinc-200">{row.v}</span>
              </div>
            ))}
          </div>

          <div className="pt-2 border-t border-zinc-800/80 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onOpenUrl?.('https://duckdns.org')}
              className="h-8 px-3 rounded-lg border border-zinc-800 hover:border-(--a)/60 bg-[#08080c] text-xs text-zinc-200 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5 text-(--a)" />
              <span>Сайт и идеи</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenUrl?.('https://github.com')}
              className="h-8 px-3 rounded-lg border border-zinc-800 hover:border-(--a)/60 bg-[#08080c] text-xs text-zinc-200 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5 text-(--a)" />
              <span>GitHub Releases</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

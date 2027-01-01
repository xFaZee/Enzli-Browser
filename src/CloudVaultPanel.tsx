import QRCode from 'qrcode';
import React, { useEffect, useState } from 'react';
import { listen } from '@tauri-apps/api/event';
import { invoke } from '@tauri-apps/api/core';
import { Cloud, Copy, Download, Lock, LogIn, Plus, RefreshCw, Smartphone, Trash2, Upload } from 'lucide-react';
import { Favicon } from './shared';

function makeBase32Secret(): string {
  const alpha = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const arr = new Uint8Array(32);
  crypto.getRandomValues(arr);
  return Array.from(arr, b => alpha[b % 32]).join('');
}

export function CloudVaultPanel({ onOpen }: { onOpen?: (u: string) => void }) {
  const [ov, setOv] = useState<any>({ unlocked: false, has_pin: false, accounts: [] });
  const [setupSecret, setSetupSecret] = useState(() => makeBase32Secret());
  const [qrSrc, setQrSrc] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [adding, setAdding] = useState(false);
  const [siteName, setSiteName] = useState('');
  const [siteUrl, setSiteUrl] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  const refresh = () => {
    invoke<any>('vault_get_overview').then(d => {
      if (!d) return;
      setOv(d);
      if (!d.has_pin && !setupSecret) {
        invoke<string>('cloud_generate_totp_secret').then(s => setSetupSecret(s)).catch(() => {});
      }
    }).catch(() => {});
  };

  useEffect(() => { if (setupSecret) { QRCode.toDataURL(`otpauth://totp/EnzliBrowser:CloudVault?secret=${setupSecret}&issuer=EnzliBrowser`, { width: 200, margin: 2 }).then(setQrSrc).catch(() => {}); } }, [setupSecret]);
  useEffect(() => {
    refresh();
    const un = listen('vault-updated', () => refresh());
    return () => { un.then(f => f()); };
  }, []);

  if (!ov.has_pin) {
    return (
      <div className="p-6 rounded-xl bg-[#0c0c12] border border-(--a)/40 max-w-lg mx-auto space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-(--a)/15 border border-(--a)/40 flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5 text-(--a)" />
          </div>
          <div>
            <div className="text-sm font-semibold text-white">Подключите Google Authenticator</div>
            <div className="text-xs text-zinc-400">Облако паролей и авторизованных сайтов открывается только по 6-значному коду 2FA</div>
          </div>
        </div>
        <div className="flex flex-col sm:flex-row items-center gap-4 p-4 rounded-xl bg-[#08080c] border border-zinc-800">
          {setupSecret && <img src={qrSrc} alt="QR" className="w-36 h-36 rounded-lg border border-zinc-800 shrink-0" />}
          <div className="space-y-2 text-xs text-zinc-300 min-w-0">
            <div>1. Откройте приложение <b>Google Authenticator</b> на телефоне.</div>
            <div>2. Отсканируйте QR-код или введите ключ вручную:</div>
            <div className="flex items-center gap-1.5">
              <code className="px-2 py-1 rounded bg-[#14141c] border border-zinc-800 text-[11px] text-(--a) font-mono truncate">{setupSecret}</code>
              <button type="button" onClick={() => { navigator.clipboard.writeText(setupSecret); setMsg('Ключ скопирован'); }} className="p-1.5 rounded bg-zinc-800 hover:bg-zinc-700 cursor-pointer"><Copy className="w-3.5 h-3.5" /></button>
            </div>
            <div>3. Введите 6-значный код из приложения ниже:</div>
          </div>
        </div>
        <form onSubmit={async e => {
          e.preventDefault(); setErr('');
          try { const ok = await invoke<boolean>('cloud_bind_totp', { secret: setupSecret, code: totpCode }); if (ok) { setTotpCode(''); invoke('vault_scan_active_sessions').catch(() => {}); refresh(); } else { setErr('Неверный 6-значный код.'); } } catch (ex) { setErr(String(ex)); }
        }} className="flex gap-2">
          <input maxLength={6} value={totpCode} onChange={e => setTotpCode(e.target.value.replace(/\D/g, ''))} placeholder="000000" className="flex-1 h-10 px-3 rounded-lg bg-[#08080c] border border-zinc-800 text-base font-mono text-white text-center tracking-[0.4em] outline-none focus:border-(--a)" />
          <button type="submit" className="h-10 px-4 rounded-lg bg-(--a) text-black font-semibold text-xs cursor-pointer">Подключить и открыть</button>
        </form>
        {err && <div className="text-xs text-red-400 text-center">{err}</div>}
        {msg && <div className="text-xs text-(--a) text-center">{msg}</div>}
      </div>
    );
  }
  if (!ov.unlocked) {
    return (
      <div className="p-6 rounded-xl bg-[#0c0c12] border border-(--a)/40 max-w-md mx-auto text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-(--a)/15 border border-(--a)/40 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6 text-(--a)" />
        </div>
        <div>
          <div className="text-sm font-semibold text-white">Вход в Облако паролей</div>
          <div className="text-xs text-zinc-400 mt-1">Введите 6-значный код из Google Authenticator для расшифровки облака</div>
        </div>
        <form onSubmit={async e => {
          e.preventDefault(); setErr('');
          const ok = await invoke<boolean>('cloud_unlock_totp', { code: totpCode }).catch(() => false);
          if (ok) { setTotpCode(''); invoke('vault_scan_active_sessions').catch(() => {}); refresh(); } else { setErr('Неверный код Google Authenticator'); }
        }} className="flex gap-2">
          <input autoFocus maxLength={6} value={totpCode} onChange={e => setTotpCode(e.target.value.replace(/\D/g, ''))} placeholder="000000" className="flex-1 h-10 px-3 rounded-lg bg-[#08080c] border border-zinc-800 text-base font-mono text-white text-center tracking-[0.4em] outline-none focus:border-(--a)" />
          <button type="submit" className="h-10 px-4 rounded-lg bg-(--a) text-black font-semibold text-xs cursor-pointer">Войти</button>
        </form>
        {err && <div className="text-xs text-red-400">{err}</div>}
      </div>
    );
  }

  const saveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = siteUrl.trim().startsWith('http') ? siteUrl.trim() : `https://${siteUrl.trim()}`;
    let domain = url; try { domain = new URL(url).hostname; } catch {}
    await invoke('vault_save_account', {
      acc: { id: `cloud-${Date.now()}`, service: 'cloud', name: siteName.trim() || domain, domain, login_url: url, username: username.trim(), password, note: 'Защищено Google Authenticator', protected: true, updated_at: Math.floor(Date.now() / 1000) },
    }).catch(ex => setErr(String(ex)));
    setSiteName(''); setSiteUrl(''); setUsername(''); setPassword(''); setAdding(false);
    setMsg('Логин и пароль зашифрованы в Облаке'); refresh();
  };

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-lg bg-[#0c0c12] border border-(--a)/40 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-(--a)/15 border border-(--a)/40 flex items-center justify-center shrink-0"><Cloud className="w-3.5 h-3.5 text-(--a)" /></div>
          <div>
            <div className="text-xs font-semibold text-white flex items-center gap-2">
              <span>Облако паролей и авторизованных сайтов</span>
              <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px]">2FA Google Authenticator Активен</span>
            </div>
            <div className="text-[11px] text-zinc-400">Шифрование TOTP-ключом + Windows DPAPI. Доступ только после кода из Authenticator</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => invoke('vault_scan_active_sessions').then(() => setMsg('Авторизованные сайты обновлены'))} className="h-7 px-2.5 rounded bg-(--a)/15 border border-(--a)/40 hover:bg-(--a)/25 text-[11px] text-white flex items-center gap-1 cursor-pointer"><RefreshCw className="w-3 h-3" /> Подтянуть сайты</button>
          <button type="button" onClick={async () => { const b = await invoke<string>('cloud_export_bundle').catch(() => ''); if (b) { navigator.clipboard.writeText(b); setMsg('Зашифрованный слепок облака скопирован в буфер'); } }} className="h-7 px-2.5 rounded border border-zinc-700 text-[11px] text-zinc-200 flex items-center gap-1 cursor-pointer"><Download className="w-3 h-3" /> Экспорт облака</button>
          <button type="button" onClick={async () => { const txt = await navigator.clipboard.readText().catch(() => ''); if (!txt) return; const n = await invoke<number>('cloud_import_bundle', { bundle: txt }).catch(() => -1); if (n >= 0) { setMsg(`Импортировано записей: ${n}`); refresh(); } else setErr('В буфере нет корректного файла облака'); }} className="h-7 px-2.5 rounded border border-zinc-700 text-[11px] text-zinc-200 flex items-center gap-1 cursor-pointer"><Upload className="w-3 h-3" /> Импорт</button>
          <button type="button" onClick={() => invoke('vault_lock').then(refresh)} className="h-7 px-2.5 rounded bg-zinc-800 hover:bg-zinc-700 text-[11px] text-zinc-200 flex items-center gap-1 cursor-pointer"><Lock className="w-3 h-3" /> Заблокировать</button>
        </div>
      </div>
      <div className="flex items-center justify-between">
        <div className="text-xs font-medium text-zinc-300">Сохранённые пароли и авторизованные сайты ({ov.accounts.length})</div>
        <button type="button" onClick={() => setAdding(v => !v)} className="h-7 px-3 rounded bg-(--a) text-black font-semibold text-xs flex items-center gap-1 cursor-pointer"><Plus className="w-3.5 h-3.5" /> Добавить логин и пароль</button>
      </div>
      {adding && (
        <form onSubmit={saveEntry} className="p-4 rounded-lg bg-[#0c0c12] border border-(--a)/40 space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <input required value={siteName} onChange={e => setSiteName(e.target.value)} placeholder="Название сайта (напр. GitHub)" className="h-8 px-2.5 rounded bg-[#08080c] border border-zinc-800 text-xs text-white outline-none" />
            <input required value={siteUrl} onChange={e => setSiteUrl(e.target.value)} placeholder="https://github.com" className="h-8 px-2.5 rounded bg-[#08080c] border border-zinc-800 text-xs text-white outline-none" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input required value={username} onChange={e => setUsername(e.target.value)} placeholder="Логин или Email" className="h-8 px-2.5 rounded bg-[#08080c] border border-zinc-800 text-xs text-white outline-none" />
            <input required type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Пароль" className="h-8 px-2.5 rounded bg-[#08080c] border border-zinc-800 text-xs text-white outline-none" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setAdding(false)} className="h-8 px-3 rounded border border-zinc-700 text-xs text-zinc-300 cursor-pointer">Отмена</button>
            <button type="submit" className="h-8 px-3 rounded bg-(--a) text-black font-semibold text-xs cursor-pointer">Сохранить в Облако</button>
          </div>
        </form>
      )}
      {ov.accounts.length === 0 ? (
        <div className="p-8 text-center text-xs text-zinc-500 rounded-lg bg-[#0c0c12] border border-zinc-800">В облаке пока нет записей. Нажмите «Добавить логин и пароль» или «Подтянуть сайты».</div>
      ) : (
        <div className="space-y-2">
          {ov.accounts.map((a: any) => (
            <div key={a.id} className="p-3 rounded-lg bg-[#0c0c12] border border-zinc-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Favicon url={a.login_url} className="w-4 h-4 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-medium text-white truncate">{a.name} · <span className="text-(--a)">{a.username}</span></div>
                  <div className="text-[10px] text-zinc-500 truncate">{a.domain} · {a.has_password ? 'Пароль зашифрован' : 'Авторизованная сессия'}</div>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button type="button" onClick={() => { navigator.clipboard.writeText(a.username); setMsg('Логин скопирован'); }} className="h-7 px-2 rounded border border-zinc-800 hover:border-zinc-600 text-[10px] text-zinc-300 cursor-pointer">Логин</button>
                <button type="button" onClick={() => { onOpen?.(a.login_url); const curTab = localStorage.getItem('enzli.active_tab') || 'tab-1'; if (a.has_password) setTimeout(() => invoke('vault_autofill_tab', { tabId: curTab, accountId: a.id }).catch(() => {}), 1800); }} className="h-7 px-2.5 rounded bg-(--a) text-black font-semibold text-[11px] flex items-center gap-1 cursor-pointer"><LogIn className="w-3 h-3" /> {a.has_password ? 'Войти и заполнить' : 'Открыть сайт'}</button>
                <button type="button" onClick={() => invoke('vault_delete_account', { id: a.id }).then(refresh)} className="p-1 text-zinc-500 hover:text-red-400 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
            </div>
          ))}
        </div>
      )}
      {err && <div className="text-xs text-red-400">{err}</div>}
      {msg && <div className="text-xs text-(--a)">{msg}</div>}
    </div>
  );
}
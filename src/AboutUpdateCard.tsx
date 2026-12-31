import React, { useEffect, useState } from 'react';
import { getVersion } from '@tauri-apps/api/app';
import { checkAppUpdate, installAppUpdate, subscribeUpdate, UpdateState } from './updater';

export function AboutUpdateCard() {
  const [curVer, setCurVer] = useState('0.1.0');
  const [autoCheck, setAutoCheck] = useState(() => localStorage.getItem('enzli.auto_update') !== '0');
  const [st, setSt] = useState<UpdateState>({ status: 'idle', version: '', notes: '', progress: 0, error: '' });

  useEffect(() => {
    getVersion().then(setCurVer).catch(() => {});
    return subscribeUpdate(setSt);
  }, []);

  const busy = st.status === 'checking' || st.status === 'downloading';

  return (
    <div className="p-4 rounded-lg bg-[#0c0c12] border border-zinc-800 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="text-xs font-semibold text-white flex items-center gap-2">
            <span>Обновления Enzli Browser</span>
            <span className="px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-[10px] font-mono text-zinc-300">v{curVer}</span>
          </div>
          <div className="text-[11px] text-zinc-400 mt-0.5">GitHub Releases (xFaZee/Enzli-Browser) · Ed25519</div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={busy}
            onClick={() => checkAppUpdate(false)}
            className="h-7 px-3 rounded border border-zinc-700 hover:border-(--a) text-xs text-zinc-200 cursor-pointer disabled:opacity-50"
          >
            {st.status === 'checking' ? 'Проверка...' : 'Проверить'}
          </button>
          {(st.status === 'available' || st.status === 'downloading') && (
            <button
              type="button"
              disabled={busy}
              onClick={() => installAppUpdate()}
              className="h-7 px-3 rounded bg-(--a) text-black font-semibold text-xs cursor-pointer disabled:opacity-50"
            >
              {st.status === 'downloading' ? `Загрузка ${st.progress}%` : `Установить v${st.version}`}
            </button>
          )}
        </div>
      </div>

      {st.status === 'downloading' && (
        <div className="w-full h-1.5 rounded-full bg-[#151520] overflow-hidden">
          <div style={{ width: `${st.progress}%` }} className="h-full bg-(--a) transition-all duration-200" />
        </div>
      )}

      {st.status === 'available' && st.notes && (
        <div className="p-2.5 rounded bg-emerald-500/10 border border-emerald-500/30 text-[11px] text-emerald-200 whitespace-pre-line">
          {st.notes}
        </div>
      )}

      {st.status === 'up_to_date' && (
        <div className="text-[11px] text-emerald-400">Установлена актуальная версия браузера.</div>
      )}

      {st.status === 'error' && st.error && (
        <div className="text-[11px] text-amber-300">{st.error}</div>
      )}

      <div className="pt-2 border-t border-zinc-800/80 flex items-center justify-between">
        <div>
          <div className="text-xs font-medium text-white">Проверять обновления при запуске</div>
          <div className="text-[11px] text-zinc-400">Тихая фоновая проверка через 4 секунды после старта</div>
        </div>
        <button
          type="button"
          onClick={() => { const n = !autoCheck; setAutoCheck(n); localStorage.setItem('enzli.auto_update', n ? '1' : '0'); }}
          className={`h-7 px-3 rounded text-xs font-medium cursor-pointer ${autoCheck ? 'bg-(--a) text-black' : 'bg-zinc-800 text-zinc-300'}`}
        >
          {autoCheck ? 'Вкл' : 'Выкл'}
        </button>
      </div>
    </div>
  );
}

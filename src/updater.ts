import { check, Update } from '@tauri-apps/plugin-updater';
import { relaunch } from '@tauri-apps/plugin-process';

export interface UpdateState {
  status: 'idle' | 'checking' | 'available' | 'downloading' | 'ready' | 'up_to_date' | 'error';
  version: string;
  notes: string;
  progress: number;
  error: string;
}

let state: UpdateState = {
  status: 'idle',
  version: '',
  notes: '',
  progress: 0,
  error: '',
};

let pendingUpdate: Update | null = null;
const listeners = new Set<(s: UpdateState) => void>();

function emit(patch: Partial<UpdateState>) {
  state = { ...state, ...patch };
  listeners.forEach(fn => fn(state));
}

export function getUpdateState(): UpdateState {
  return state;
}

export function subscribeUpdate(fn: (s: UpdateState) => void): () => void {
  listeners.add(fn);
  fn(state);
  return () => listeners.delete(fn);
}

export async function checkAppUpdate(silent = false): Promise<UpdateState> {
  if (state.status === 'checking' || state.status === 'downloading') return state;
  if (!silent) emit({ status: 'checking', error: '' });
  try {
    const upd = await check();
    if (upd) {
      pendingUpdate = upd;
      emit({
        status: 'available',
        version: upd.version,
        notes: upd.body || 'Исправления ошибок и улучшения производительности.',
        progress: 0,
        error: '',
      });
    } else {
      pendingUpdate = null;
      emit({ status: silent ? 'idle' : 'up_to_date', error: '' });
    }
  } catch (e: any) {
    emit({
      status: silent ? 'idle' : 'error',
      error: silent ? '' : String(e?.message || e || 'Не удалось проверить обновления'),
    });
  }
  return state;
}

export async function installAppUpdate(): Promise<void> {
  if (!pendingUpdate) {
    await checkAppUpdate(false);
    if (!pendingUpdate) return;
  }
  emit({ status: 'downloading', progress: 0, error: '' });
  let total = 0;
  let downloaded = 0;
  try {
    await pendingUpdate.downloadAndInstall(ev => {
      if (ev.event === 'Started') {
        total = ev.data.contentLength || 0;
      } else if (ev.event === 'Progress') {
        downloaded += ev.data.chunkLength;
        const pct = total > 0 ? Math.min(99, Math.round((downloaded / total) * 100)) : 50;
        emit({ progress: pct });
      } else if (ev.event === 'Finished') {
        emit({ status: 'ready', progress: 100 });
      }
    });
    emit({ status: 'ready', progress: 100 });
    await relaunch();
  } catch (e: any) {
    emit({
      status: 'error',
      error: String(e?.message || e || 'Ошибка установки обновления'),
    });
  }
}

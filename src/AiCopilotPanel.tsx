import React, { useEffect, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import {
  Bot, Check, Copy, FileText, Globe, KeyRound, Languages,
  MessageSquare, Search, Send, Sliders, Sparkles, Terminal, Trash2, X
} from 'lucide-react';
import { Tab, loadJson, saveJson } from './shared';

export interface AiBrowserAction {
  type: 'open' | 'search' | 'nav' | 'internal' | 'bookmark' | 'find' | 'group';
  arg: string;
}

interface ChatMsg {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  actions?: string[];
}

function parseAiReply(raw: string): { cleanText: string; actions: AiBrowserAction[]; labels: string[] } {
  const actions: AiBrowserAction[] = [];
  const labels: string[] = [];
  const re = /\[\[(OPEN|SEARCH|NAV|INTERNAL|BOOKMARK|FIND|GROUP)(?::([^\]]*))?\]\]/gi;

  const cleanText = raw
    .replace(re, (_, kindRaw: string, argRaw?: string) => {
      const k = kindRaw.toUpperCase();
      const arg = (argRaw || '').trim();
      if (k === 'OPEN' && arg) {
        actions.push({ type: 'open', arg });
        labels.push(`Открыто: ${arg.replace(/^https?:\/\//, '').slice(0, 26)}`);
      } else if (k === 'SEARCH' && arg) {
        actions.push({ type: 'search', arg });
        labels.push(`Поиск: ${arg.slice(0, 24)}`);
      } else if (k === 'NAV' && arg) {
        actions.push({ type: 'nav', arg: arg.toLowerCase() });
        labels.push(`Вкладка: ${arg}`);
      } else if (k === 'INTERNAL' && arg) {
        actions.push({ type: 'internal', arg: arg.toLowerCase() });
        labels.push(`Раздел: ${arg}`);
      } else if (k === 'BOOKMARK') {
        actions.push({ type: 'bookmark', arg: '' });
        labels.push('В закладки');
      } else if (k === 'FIND' && arg) {
        actions.push({ type: 'find', arg });
        labels.push(`Найдено: ${arg.slice(0, 20)}`);
      } else if (k === 'GROUP' && arg) {
        actions.push({ type: 'group', arg });
        labels.push(`Папка: ${arg.split('|')[0] || 'Группа'}`);
      }
      return '';
    })
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return { cleanText, actions, labels };
}

export function AiCopilotPanel({
  open,
  activeTabId,
  activeTitle,
  activeUrl,
  tabs = [],
  onAction,
  onClose,
}: {
  open: boolean;
  activeTabId: string;
  activeTitle: string;
  activeUrl: string;
  tabs?: Tab[];
  onAction?: (act: AiBrowserAction) => void;
  onClose: () => void;
}) {
  const [msgs, setMsgs] = useState<ChatMsg[]>(() => loadJson('enzli.ai_history', []));
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [usePageCtx, setUsePageCtx] = useState(() => localStorage.getItem('enzli.ai_page_ctx') === '1');
  const [apiUrl, setApiUrl] = useState(() => localStorage.getItem('enzli.ai_url') || '');
  const [apiKey, setApiKey] = useState(() => localStorage.getItem('enzli.ai_key') || '');
  const [model, setModel] = useState(() => localStorage.getItem('enzli.ai_model') || '');
  const [panelTab, setPanelTab] = useState<'chat' | 'api'>(() =>
    (localStorage.getItem('enzli.ai_key') || '').trim() ? 'chat' : 'api'
  );
  const endRef = useRef<HTMLDivElement>(null);

  const hasKey = apiKey.trim().length > 0;

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [msgs, busy]);

  const persistMsgs = (next: ChatMsg[]) => {
    setMsgs(next);
    saveJson('enzli.ai_history', next.slice(-20));
  };

  const saveSettings = () => {
    localStorage.setItem('enzli.ai_url', apiUrl.trim());
    localStorage.setItem('enzli.ai_key', apiKey.trim());
    localStorage.setItem('enzli.ai_model', model.trim());
    if (apiKey.trim()) setPanelTab('chat');
  };

  const getPageText = async (forceCtx = false): Promise<string> => {
    if ((!usePageCtx && !forceCtx) || !activeUrl || activeUrl.startsWith('enzli://')) return '';
    return new Promise(resolve => {
      let done = false;
      let unlisten: (() => void) | null = null;
      const timer = setTimeout(() => { if (!done) { done = true; if (unlisten) unlisten(); resolve(''); } }, 850);
      listen<{ text?: string }>('ai-page-context', e => {
        if (!done) { done = true; clearTimeout(timer); if (unlisten) unlisten(); resolve(e.payload?.text || ''); }
      }).then(fn => {
        unlisten = fn;
        invoke('ai_extract_tab_text', { label: activeTabId }).catch(() => { if (!done) { done = true; clearTimeout(timer); fn(); resolve(''); } });
      });
    });
  };

  const sendPrompt = async (customText?: string, forcePageCtx = false) => {
    const q = (customText ?? input).trim();
    if (!q || busy) return;
    if (!hasKey) { setPanelTab('api'); return; }
    if (!customText) setInput('');
    const userMsg: ChatMsg = { id: String(Date.now()), role: 'user', content: q };
    const nextHistory = [...msgs, userMsg];
    persistMsgs(nextHistory);
    setBusy(true);
    try {
      const pageText = await getPageText(forcePageCtx);
      const tabsSummary = tabs.length > 1
        ? tabs.slice(0, 14).map(t => `${t.id}:${(t.title || t.url).slice(0, 32)}`).join('; ')
        : '';
      const rawReply = await invoke<string>('ai_chat', {
        req: {
          messages: nextHistory.slice(-8).map(m => ({ role: m.role, content: m.content })),
          page_title: activeTitle,
          page_url: (usePageCtx || forcePageCtx) ? activeUrl : '',
          page_text: pageText,
          tabs_summary: tabsSummary,
          provider_preset: 'custom',
          api_url: apiUrl,
          api_key: apiKey,
          model,
        },
      });
      const { cleanText, actions, labels } = parseAiReply(rawReply);
      actions.forEach(a => onAction?.(a));
      persistMsgs([
        ...nextHistory,
        {
          id: String(Date.now() + 1),
          role: 'assistant',
          content: cleanText || (labels.length ? 'Готово.' : rawReply),
          actions: labels,
        },
      ]);
    } catch (e: any) {
      persistMsgs([...nextHistory, { id: String(Date.now() + 1), role: 'assistant', content: `Ошибка: ${String(e)}` }]);
    } finally {
      setBusy(false);
    }
  };
  return (
    <aside
      className={`order-2 shrink-0 overflow-hidden bg-[#0b0b12]/78 backdrop-blur-2xl border-l border-white/10 shadow-[-12px_0_32px_rgba(0,0,0,0.45)] flex flex-col select-text z-20 transition-all duration-200 ease-out ${
        open ? 'w-[350px] opacity-100' : 'w-0 opacity-0 border-l-0 pointer-events-none'
      }`}
    >
      <div className="w-[350px] h-full flex flex-col">
        <div className="h-10 px-3 border-b border-white/10 flex items-center justify-between gap-2 shrink-0 select-none">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-6 h-6 rounded-lg bg-(--a)/15 border border-(--a)/40 flex items-center justify-center shrink-0">
              <Bot className="w-3.5 h-3.5 text-(--a)" />
            </div>
            <div className="text-xs font-semibold text-white truncate">Enzli AI Core</div>
          </div>

          <div className="flex items-center gap-1 p-0.5 rounded-lg bg-black/35 border border-white/10">
            <button
              type="button"
              onClick={() => setPanelTab('chat')}
              className={`px-2 py-0.5 rounded-md text-[10.5px] flex items-center gap-1 cursor-pointer transition ${
                panelTab === 'chat' ? 'bg-(--a) text-black font-semibold' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <MessageSquare className="w-3 h-3" />
              <span>Чат</span>
            </button>
            <button
              type="button"
              onClick={() => setPanelTab('api')}
              className={`px-2 py-0.5 rounded-md text-[10.5px] flex items-center gap-1 cursor-pointer transition ${
                panelTab === 'api' ? 'bg-(--a) text-black font-semibold' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Sliders className="w-3 h-3" />
              <span>API</span>
            </button>
          </div>

          <div className="flex items-center gap-0.5 shrink-0">
            {panelTab === 'chat' && msgs.length > 0 && (
              <button
                type="button"
                onClick={() => persistMsgs([])}
                title="Очистить историю"
                className="w-6 h-6 rounded-lg text-zinc-400 hover:bg-white/10 hover:text-red-400 flex items-center justify-center cursor-pointer transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              title="Свернуть"
              className="w-6 h-6 rounded-lg text-zinc-400 hover:bg-white/10 hover:text-white flex items-center justify-center cursor-pointer transition"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {panelTab === 'api' ? (
          <div className="flex-1 overflow-y-auto p-4 flex flex-col justify-center space-y-3 text-xs select-none">
            <div className="text-center space-y-1.5 pb-1">
              <div className="w-10 h-10 mx-auto rounded-2xl bg-(--a)/15 border border-(--a)/35 flex items-center justify-center">
                <KeyRound className="w-5 h-5 text-(--a)" />
              </div>
              <div className="text-sm font-semibold text-white">Подключите нейросеть</div>
              <div className="text-[11px] text-zinc-400 leading-relaxed">
                Укажите параметры вашего OpenAI-совместимого API. Управление вкладками работает через лёгкие команды без расхода лишних токенов.
              </div>
            </div>

            <div className="space-y-2">
              <div className="space-y-1">
                <div className="text-[10.5px] text-zinc-400">Endpoint URL</div>
                <input
                  value={apiUrl}
                  onChange={e => setApiUrl(e.target.value)}
                  placeholder="https://example.com"
                  className="w-full h-8 px-2.5 rounded-lg bg-black/40 border border-white/10 focus:border-(--a) text-xs text-zinc-100 outline-none"
                />
              </div>
              <div className="space-y-1">
                <div className="text-[10.5px] text-zinc-400">API-ключ</div>
                <input
                  type="password"
                  value={apiKey}
                  onChange={e => setApiKey(e.target.value)}
                  placeholder="sk-..."
                  className="w-full h-8 px-2.5 rounded-lg bg-black/40 border border-white/10 focus:border-(--a) text-xs text-zinc-100 outline-none"
                />
              </div>
              <div className="space-y-1">
                <div className="text-[10.5px] text-zinc-400">Модель</div>
                <input
                  value={model}
                  onChange={e => setModel(e.target.value)}
                  placeholder="Название модели"
                  className="w-full h-8 px-2.5 rounded-lg bg-black/40 border border-white/10 focus:border-(--a) text-xs text-zinc-100 outline-none"
                />
              </div>
            </div>

            <button
              type="button"
              disabled={!apiKey.trim()}
              onClick={saveSettings}
              className="w-full h-8 rounded-lg bg-(--a) disabled:opacity-40 text-black font-semibold text-xs cursor-pointer hover:opacity-90 transition"
            >
              Подключить и перейти в чат
            </button>
          </div>
        ) : (          <>
            <div className="px-3 py-1.5 bg-black/25 border-b border-white/10 flex items-center justify-between gap-2 select-none">
              <button
                type="button"
                onClick={() => {
                  const next = !usePageCtx;
                  setUsePageCtx(next);
                  localStorage.setItem('enzli.ai_page_ctx', next ? '1' : '0');
                }}
                title="Передавать текст открытой страницы (включайте при необходимости для экономии токенов)"
                className={`flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10.5px] cursor-pointer transition ${
                  usePageCtx
                    ? 'bg-(--a)/20 text-(--a) font-medium border border-(--a)/40'
                    : 'bg-white/5 text-zinc-400 hover:text-zinc-200 border border-white/10'
                }`}
              >
                <Globe className="w-3 h-3" />
                <span>{usePageCtx ? 'Страница: Вкл' : 'Страница: Выкл'}</span>
              </button>
              <span className="text-[10px] text-zinc-400 truncate max-w-[175px]">
                {activeUrl && !activeUrl.startsWith('enzli://') ? activeTitle : 'Новая вкладка'}
              </span>
            </div>

            <div className="flex-1 overflow-y-auto px-3 py-3 space-y-2.5 [scrollbar-width:thin] [scrollbar-color:rgba(255,255,255,0.16)_transparent]">
              {!hasKey ? (
                <div className="p-3 rounded-xl bg-white/5 border border-white/10 text-center space-y-2 select-none">
                  <div className="text-xs text-zinc-300">Сначала укажите ключ во вкладке API</div>
                  <button
                    type="button"
                    onClick={() => setPanelTab('api')}
                    className="h-7 px-3 rounded-lg bg-(--a) text-black font-semibold text-xs cursor-pointer"
                  >
                    Настроить API
                  </button>
                </div>
              ) : msgs.length === 0 ? (
                <div className="space-y-1.5 pt-1 select-none">
                  <div className="px-1 text-[11px] text-zinc-400 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-(--a)" />
                    <span>Быстрые команды</span>
                  </div>
                  {[
                    { icon: FileText, label: 'Перескажи суть страницы', prompt: 'Кратко перескажи главную суть этой страницы по пунктам.', ctx: true },
                    { icon: Languages, label: 'Переведи на русский', prompt: 'Переведи выделенный фрагмент или основной текст страницы на русский язык.', ctx: true },
                    { icon: Search, label: 'Открой YouTube и GitHub', prompt: 'Открой YouTube и GitHub в новых вкладках.', ctx: false },
                  ].map(q => (
                    <button
                      key={q.label}
                      type="button"
                      onClick={() => sendPrompt(q.prompt, q.ctx)}
                      className="w-full px-3 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 hover:border-(--a)/40 text-left flex items-center gap-2.5 text-[11.5px] text-zinc-200 cursor-pointer transition"
                    >
                      <q.icon className="w-3.5 h-3.5 text-(--a) shrink-0" />
                      <span className="truncate">{q.label}</span>
                    </button>
                  ))}
                </div>
              ) : (
                msgs.map(m => (
                  <div key={m.id} className={`group flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                    <div
                      className={`relative max-w-[90%] px-3 py-2 rounded-2xl text-[12px] leading-relaxed whitespace-pre-wrap break-words ${
                        m.role === 'user'
                          ? 'bg-(--a)/25 text-white rounded-br-sm border border-(--a)/30'
                          : 'bg-white/[0.06] text-zinc-100 rounded-bl-sm border border-white/10'
                      }`}
                    >
                      {m.content}
                      {m.actions && m.actions.length > 0 && (
                        <div className="mt-2 pt-1.5 border-t border-white/10 flex flex-wrap gap-1">
                          {m.actions.map((actLbl, idx) => (
                            <span
                              key={idx}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-(--a)/20 border border-(--a)/40 text-[10px] text-(--a) font-medium"
                            >
                              <Terminal className="w-2.5 h-2.5" />
                              {actLbl}
                            </span>
                          ))}
                        </div>
                      )}
                      {m.role === 'assistant' && (
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(m.content).catch(() => {});
                            setCopiedId(m.id);
                            setTimeout(() => setCopiedId(null), 1500);
                          }}
                          title="Копировать"
                          className="opacity-0 group-hover:opacity-100 mt-1.5 inline-flex items-center gap-1 text-[10px] text-zinc-400 hover:text-white cursor-pointer transition-opacity select-none"
                        >
                          {copiedId === m.id ? <Check className="w-2.5 h-2.5 text-emerald-400" /> : <Copy className="w-2.5 h-2.5" />}
                          <span>{copiedId === m.id ? 'Скопировано' : 'Копировать'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
              {busy && (
                <div className="inline-flex items-center gap-2 px-3 py-2 rounded-2xl rounded-bl-sm bg-white/[0.06] border border-white/10 text-[11px] text-zinc-400">
                  <span className="w-2 h-2 rounded-full bg-(--a) animate-pulse" />
                  <span>Думаю...</span>
                </div>
              )}
              <div ref={endRef} />
            </div>

            <form
              onSubmit={e => {
                e.preventDefault();
                sendPrompt();
              }}
              className="p-2.5 border-t border-white/10 bg-black/25 flex items-center gap-1.5 shrink-0 select-none"
            >
              <input
                value={input}
                onChange={e => setInput(e.target.value)}
                placeholder="Команда, перевод или вопрос..."
                className="flex-1 h-8 px-3 rounded-xl bg-black/40 border border-white/10 focus:border-(--a) text-xs text-zinc-100 outline-none"
              />
              <button
                type="submit"
                disabled={busy || !input.trim()}
                className="w-8 h-8 rounded-xl bg-(--a) disabled:opacity-35 text-black flex items-center justify-center cursor-pointer hover:opacity-90 transition shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </>
        )}
      </div>
    </aside>
  );
}
import React from 'react';
import { AlertTriangle, RotateCcw, Trash2 } from 'lucide-react';

interface Props {
  name: string;
  resetKeys?: string[];
  children: React.ReactNode;
}

interface State {
  err: Error | null;
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { err: null };
  }

  static getDerivedStateFromError(err: Error): State {
    return { err };
  }

  componentDidCatch(err: Error, info: React.ErrorInfo) {
    console.error(`[Enzli ErrorBoundary: ${this.props.name}]`, err, info?.componentStack);
  }

  render() {
    if (!this.state.err) return this.props.children;
    return (
      <div className="p-4 rounded-xl bg-[#120d14] border border-red-500/40 space-y-2.5 text-left">
        <div className="flex items-center gap-2 text-red-300 text-xs font-semibold">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>Сбой в модуле «{this.props.name}»</span>
        </div>
        <div className="text-[11px] text-zinc-400 font-mono break-all bg-black/40 p-2 rounded border border-zinc-800">
          {this.state.err.message || 'Непредвиденная ошибка рендера'}
        </div>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => this.setState({ err: null })}
            className="h-7 px-3 rounded bg-(--a) text-black font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Восстановить модуль</span>
          </button>
          {this.props.resetKeys && this.props.resetKeys.length > 0 && (
            <button
              type="button"
              onClick={() => {
                for (const k of this.props.resetKeys!) localStorage.removeItem(k);
                this.setState({ err: null });
              }}
              className="h-7 px-3 rounded border border-red-500/40 bg-red-500/15 hover:bg-red-500/25 text-red-200 text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              <span>Очистить кэш модуля</span>
            </button>
          )}
        </div>
      </div>
    );
  }
}

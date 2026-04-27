import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, Clock, RotateCcw, Send, Settings2, Sparkles, StopCircle, Trash2 } from 'lucide-react';
import { cn } from '../lib/utils';
import { ThemeToggle } from './ThemeToggle';
import { StatusIndicator } from './StatusIndicator';

export interface HistoryEntry {
  id: string;
  query: string;
  preference: string;
  timestamp: number;
}

interface StylePreset {
  id: string;
  label: string;
  preference: string;
}

const STYLE_PRESETS: StylePreset[] = [
  {
    id: 'empathetic',
    label: 'Empathetic',
    preference: 'Use an empathetic, supportive tone. Acknowledge feelings, avoid jargon, and speak directly to the reader.',
  },
  {
    id: 'eli5',
    label: 'ELI5',
    preference: 'Explain like I am five years old. Use short sentences, simple words, and everyday analogies.',
  },
  {
    id: 'technical',
    label: 'Technical',
    preference: 'Use precise technical language. Be rigorous, include relevant terminology, and avoid metaphors.',
  },
  {
    id: 'concise',
    label: 'Bullet',
    preference: 'Answer as a concise bulleted list. Each bullet should be a short, self-contained fact.',
  },
  {
    id: 'socratic',
    label: 'Socratic',
    preference: 'Teach by asking guiding questions. Lead the reader to the answer instead of stating it directly.',
  },
  {
    id: 'narrative',
    label: 'Story',
    preference: 'Tell the answer as a short narrative with a clear arc, vivid detail, and a satisfying close.',
  },
];

const EXAMPLE_QUERIES = [
  'Write a brief explanation of quantum entanglement.',
  'Explain how a transformer model processes a sentence.',
  'Summarize the causes of the French Revolution.',
  'Describe what happens during photosynthesis.',
];

interface SidebarProps {
  query: string;
  setQuery: (query: string) => void;
  preference: string;
  setPreference: (preference: string) => void;
  onRun: () => void;
  onCancel: () => void;
  onReset: () => void;
  loading: boolean;
  history: HistoryEntry[];
  onPickHistory: (entry: HistoryEntry) => void;
  onClearHistory: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  query,
  setQuery,
  preference,
  setPreference,
  onRun,
  onCancel,
  onReset,
  loading,
  history,
  onPickHistory,
  onClearHistory,
}) => {
  const [historyOpen, setHistoryOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const canRun = !!query.trim() && !!preference.trim() && !loading;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key === 'Enter' && canRun) {
        e.preventDefault();
        onRun();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [canRun, onRun]);

  const randomExample = useMemo(
    () => EXAMPLE_QUERIES[Math.floor(Math.random() * EXAMPLE_QUERIES.length)],
    []
  );

  const content = (
    <div className="w-full md:w-80 border-r bg-muted/30 p-6 flex flex-col gap-5 h-full overflow-y-auto">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Settings2 className="w-5 h-5 text-primary" />
          <h2 className="text-sm font-semibold tracking-tight uppercase">Alignment Lab</h2>
        </div>
        <div className="flex items-center gap-2">
          <ThemeToggle />
        </div>
      </div>

      <StatusIndicator />

      <div className="space-y-4">
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label htmlFor="query" className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Primary Query
            </label>
            <button
              type="button"
              onClick={() => setQuery(randomExample)}
              className="text-[10px] uppercase tracking-wider text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1"
              title="Fill with a random example"
            >
              <Sparkles className="w-3 h-3" /> Example
            </button>
          </div>
          <textarea
            id="query"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="e.g. Write a brief explanation of quantum entanglement..."
            className="w-full min-h-[110px] p-3 text-sm bg-background border rounded-md focus:ring-2 focus:ring-primary/30 focus:border-primary/50 outline-none transition-all resize-y"
          />
        </div>

        <div className="space-y-2">
          <label htmlFor="preference" className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
            Style Preference
          </label>
          <div className="flex flex-wrap gap-1.5">
            {STYLE_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPreference(p.preference)}
                className="text-[10px] px-2 py-1 rounded-full border bg-background hover:bg-muted transition-colors text-muted-foreground hover:text-foreground"
              >
                {p.label}
              </button>
            ))}
          </div>
          <textarea
            id="preference"
            value={preference}
            onChange={(e) => setPreference(e.target.value)}
            placeholder="e.g. Use an empathetic and supportive tone, avoid jargon..."
            className="w-full min-h-[110px] p-3 text-sm bg-background border rounded-md focus:ring-2 focus:ring-primary/30 focus:border-primary/50 outline-none transition-all resize-y"
          />
        </div>

        <div className="flex gap-2">
          {loading ? (
            <button
              type="button"
              onClick={onCancel}
              className="flex-1 py-3 px-4 rounded-md flex items-center justify-center gap-2 text-sm font-medium transition-all bg-destructive text-destructive-foreground hover:opacity-90"
            >
              <StopCircle className="w-4 h-4" />
              Cancel
            </button>
          ) : (
            <button
              type="button"
              onClick={onRun}
              disabled={!canRun}
              className={cn(
                'flex-1 py-3 px-4 rounded-md flex items-center justify-center gap-2 text-sm font-medium transition-all',
                canRun
                  ? 'bg-primary text-primary-foreground hover:opacity-90'
                  : 'bg-muted text-muted-foreground cursor-not-allowed'
              )}
              title="Run pipeline (Ctrl/⌘+Enter)"
            >
              <Send className="w-4 h-4" />
              Run Pipeline
            </button>
          )}
          <button
            type="button"
            onClick={onReset}
            disabled={loading}
            className="px-3 rounded-md border bg-background hover:bg-muted transition-colors text-muted-foreground hover:text-foreground disabled:opacity-40 disabled:cursor-not-allowed"
            title="Clear inputs and outputs"
            aria-label="Reset"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
        <p className="text-[10px] text-muted-foreground/70 text-center">
          Press <kbd className="px-1 py-0.5 bg-muted border rounded text-[9px]">Ctrl</kbd>
          {' + '}
          <kbd className="px-1 py-0.5 bg-muted border rounded text-[9px]">Enter</kbd> to run
        </p>
      </div>

      <div className="border rounded-lg bg-background/50 overflow-hidden">
        <button
          type="button"
          onClick={() => setHistoryOpen((v) => !v)}
          className="w-full px-3 py-2 flex items-center justify-between hover:bg-muted/50 transition-colors"
        >
          <div className="flex items-center gap-2 text-xs font-medium">
            <Clock className="w-3.5 h-3.5 text-muted-foreground" />
            <span>Recent Runs</span>
            <span className="text-[10px] text-muted-foreground">({history.length})</span>
          </div>
          <ChevronDown
            className={cn('w-3.5 h-3.5 text-muted-foreground transition-transform', historyOpen && 'rotate-180')}
          />
        </button>
        {historyOpen && (
          <div className="border-t max-h-56 overflow-y-auto">
            {history.length === 0 ? (
              <p className="p-3 text-[11px] text-muted-foreground italic">No runs yet.</p>
            ) : (
              <>
                <ul className="divide-y">
                  {history.map((h) => (
                    <li key={h.id}>
                      <button
                        type="button"
                        onClick={() => onPickHistory(h)}
                        className="w-full p-2.5 text-left hover:bg-muted/50 transition-colors"
                      >
                        <p className="text-xs truncate">{h.query}</p>
                        <p className="text-[10px] text-muted-foreground truncate mt-0.5">{h.preference}</p>
                        <p className="text-[9px] text-muted-foreground/70 mt-0.5">
                          {new Date(h.timestamp).toLocaleString()}
                        </p>
                      </button>
                    </li>
                  ))}
                </ul>
                <div className="border-t p-1.5">
                  <button
                    type="button"
                    onClick={onClearHistory}
                    className="w-full flex items-center justify-center gap-1.5 px-2 py-1.5 text-[11px] text-muted-foreground hover:text-destructive hover:bg-destructive/5 rounded transition-colors"
                  >
                    <Trash2 className="w-3 h-3" /> Clear history
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      <div className="mt-auto pt-4 border-t">
        <div className="p-3 bg-primary/5 rounded-lg border border-primary/10">
          <p className="text-[10px] leading-relaxed text-muted-foreground uppercase font-semibold mb-1">
            Zero-Shot Engine v1.0
          </p>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Aligning knowledge retrieval with specific stylistic constraints via multi-agent loops.
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <button
        type="button"
        onClick={() => setMobileOpen((v) => !v)}
        className="md:hidden fixed top-3 left-3 z-30 w-9 h-9 rounded-md border bg-background shadow-sm flex items-center justify-center"
        aria-label="Toggle sidebar"
      >
        <Settings2 className="w-4 h-4" />
      </button>

      <aside className="hidden md:flex h-full">{content}</aside>

      {mobileOpen && (
        <div className="md:hidden fixed inset-0 z-40 bg-black/50" onClick={() => setMobileOpen(false)}>
          <aside
            className="h-full w-80 max-w-[85vw] bg-background shadow-xl animate-in slide-in-from-left duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {content}
          </aside>
        </div>
      )}
    </>
  );
};

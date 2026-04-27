import { useCallback, useEffect, useRef, useState } from 'react';
import { Sidebar, type HistoryEntry } from './components/Sidebar';
import { Canvas } from './components/Canvas';
import { OutputViewer, type Metrics, type Revision } from './components/OutputViewer';
import { ThemeProvider } from './lib/theme';
import { ToastProvider, useToast } from './lib/toast';
import './App.css';

const HISTORY_KEY = 'alignment-lab.history';
const DRAFT_KEY = 'alignment-lab.draft';
const MAX_HISTORY = 25;

interface DraftState {
  query: string;
  preference: string;
}

const loadHistory = (): HistoryEntry[] => {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed;
  } catch {
    return [];
  }
};

const loadDraft = (): DraftState => {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return { query: '', preference: '' };
    const parsed = JSON.parse(raw);
    return {
      query: typeof parsed.query === 'string' ? parsed.query : '',
      preference: typeof parsed.preference === 'string' ? parsed.preference : '',
    };
  } catch {
    return { query: '', preference: '' };
  }
};

const AppInner: React.FC = () => {
  const initialDraft = loadDraft();
  const [query, setQuery] = useState(initialDraft.query);
  const [preference, setPreference] = useState(initialDraft.preference);

  const [loading, setLoading] = useState(false);
  const [activeStep, setActiveStep] = useState<'idle' | 'retrieval' | 'draft' | 'revision' | 'final'>('idle');
  const [draft, setDraft] = useState('');
  const [finalOutput, setFinalOutput] = useState('');
  const [revisions, setRevisions] = useState<Revision[]>([]);
  const [metrics, setMetrics] = useState<Metrics | undefined>(undefined);
  const [trace, setTrace] = useState<unknown>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>(() => loadHistory());

  const abortRef = useRef<AbortController | null>(null);
  const { push } = useToast();

  useEffect(() => {
    const t = setTimeout(() => {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ query, preference }));
    }, 250);
    return () => clearTimeout(t);
  }, [query, preference]);

  const persistHistory = useCallback((entries: HistoryEntry[]) => {
    setHistory(entries);
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(entries));
    } catch {
      /* ignore quota errors */
    }
  }, []);

  const addHistory = useCallback(
    (q: string, p: string) => {
      const entry: HistoryEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        query: q,
        preference: p,
        timestamp: Date.now(),
      };
      const next = [entry, ...history.filter((h) => !(h.query === q && h.preference === p))].slice(
        0,
        MAX_HISTORY
      );
      persistHistory(next);
    },
    [history, persistHistory]
  );

  const clearHistory = useCallback(() => {
    persistHistory([]);
    push({ kind: 'info', title: 'History cleared' });
  }, [persistHistory, push]);

  const pickHistory = useCallback((entry: HistoryEntry) => {
    setQuery(entry.query);
    setPreference(entry.preference);
  }, []);

  const resetState = useCallback(() => {
    setDraft('');
    setFinalOutput('');
    setRevisions([]);
    setMetrics(undefined);
    setTrace(undefined);
    setError(null);
    setActiveStep('idle');
  }, []);

  const resetAll = useCallback(() => {
    resetState();
    setQuery('');
    setPreference('');
  }, [resetState]);

  const cancel = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setLoading(false);
    setActiveStep('idle');
    push({ kind: 'info', title: 'Pipeline cancelled' });
  }, [push]);

  const runPipeline = useCallback(async () => {
    const q = query.trim();
    const p = preference.trim();
    if (!q || !p) return;

    resetState();
    setLoading(true);
    setActiveStep('retrieval');

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const response = await fetch('/api/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
        body: JSON.stringify({ query: q, preference: p, top_k: 3 }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const text = await response.text().catch(() => '');
        throw new Error(`Backend returned ${response.status}: ${text.slice(0, 200) || response.statusText}`);
      }
      if (!response.body) throw new Error('Response has no stream body.');

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let lastEventName: string | null = null;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        let sepIndex: number;
        while ((sepIndex = indexOfSSEEventEnd(buffer)) !== -1) {
          const rawEvent = buffer.slice(0, sepIndex);
          buffer = buffer.slice(sepIndex).replace(/^(\r\n\r\n|\n\n|\r\r)/, '');

          const { event, data } = parseSSEEvent(rawEvent);
          if (event) lastEventName = event;
          if (!data) continue;

          try {
            const payload = JSON.parse(data);
            if (lastEventName === 'error' || payload?.detail) {
              throw new Error(payload?.detail || 'Server error');
            }
            applyTracePayload(payload, lastEventName);
          } catch (e) {
            if (e instanceof SyntaxError) {
              console.warn('[sse] bad json', data);
              continue;
            }
            throw e;
          }
        }
      }

      addHistory(q, p);
      setActiveStep('final');
      push({ kind: 'success', title: 'Pipeline complete' });
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
      const msg = (err as Error).message || 'Unknown error';
      console.error('[pipeline]', err);
      setError(msg);
      setActiveStep('idle');
      push({ kind: 'error', title: 'Pipeline failed', message: msg });
    } finally {
      setLoading(false);
      abortRef.current = null;
    }

    function applyTracePayload(payload: any, evt: string | null) {
      setTrace(payload);

      if (typeof payload.draft === 'string' && payload.draft.length > 0) {
        setDraft(payload.draft);
      }

      if (Array.isArray(payload.revisions) && payload.revisions.length > 0) {
        setRevisions(
          payload.revisions.map((r: any) => ({
            attempt: r.attempt,
            style_id: r.style_id,
            styled: r.styled ?? '',
            action: r.verdict?.action,
            style_score: r.verdict?.style_score,
            content_cosine: r.verdict?.content_cosine,
          }))
        );
      }

      const finalReady = evt === 'final_output' || payload.final_verdict;
      if (payload.final_output && finalReady) {
        setFinalOutput(payload.final_output);
      }

      if (payload.final_verdict) {
        setMetrics({
          alignment_score: payload.final_verdict.style_score ?? 0,
          faithfulness: payload.final_verdict.content_cosine ?? 0,
          iterations: Array.isArray(payload.revisions) ? payload.revisions.length : 0,
          verdict_action: payload.final_verdict.action,
          style_id: payload.final_style_id,
        });
      }

      if (evt === 'retrieval_complete') setActiveStep('retrieval');
      else if (evt === 'draft_generated') setActiveStep('draft');
      else if (evt === 'revision_step') setActiveStep('revision');
      else if (evt === 'final_output') setActiveStep('final');
    }
  }, [query, preference, resetState, addHistory, push]);

  return (
    <div className="flex flex-col md:flex-row h-screen w-screen overflow-hidden bg-background text-foreground font-sans">
      <Sidebar
        query={query}
        setQuery={setQuery}
        preference={preference}
        setPreference={setPreference}
        onRun={runPipeline}
        onCancel={cancel}
        onReset={resetAll}
        loading={loading}
        history={history}
        onPickHistory={pickHistory}
        onClearHistory={clearHistory}
      />

      <main className="flex-1 flex flex-col md:flex-row overflow-hidden min-h-0">
        <Canvas activeStep={activeStep} />
        <OutputViewer
          draft={draft}
          final={finalOutput}
          revisions={revisions}
          metrics={metrics}
          trace={trace}
          loading={loading}
          error={error}
        />
      </main>
    </div>
  );
};

function indexOfSSEEventEnd(buffer: string): number {
  const a = buffer.indexOf('\n\n');
  const b = buffer.indexOf('\r\n\r\n');
  if (a === -1) return b;
  if (b === -1) return a;
  return Math.min(a, b);
}

function parseSSEEvent(raw: string): { event: string | null; data: string | null } {
  let event: string | null = null;
  const dataLines: string[] = [];
  for (const line of raw.split(/\r?\n/)) {
    if (!line || line.startsWith(':')) continue;
    const idx = line.indexOf(':');
    const field = idx === -1 ? line : line.slice(0, idx);
    const rawValue = idx === -1 ? '' : line.slice(idx + 1);
    const value = rawValue.startsWith(' ') ? rawValue.slice(1) : rawValue;
    if (field === 'event') event = value;
    else if (field === 'data') dataLines.push(value);
  }
  return { event, data: dataLines.length > 0 ? dataLines.join('\n') : null };
}

const App: React.FC = () => (
  <ThemeProvider>
    <ToastProvider>
      <AppInner />
    </ToastProvider>
  </ThemeProvider>
);

export default App;

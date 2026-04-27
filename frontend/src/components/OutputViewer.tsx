import { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileText,
  History,
  Info,
  Loader2,
  XCircle,
} from 'lucide-react';
import { cn } from '../lib/utils';
import { useToast } from '../lib/toast';

export interface Metrics {
  alignment_score: number;
  faithfulness: number;
  iterations: number;
  verdict_action?: string;
  style_id?: string;
}

export interface Revision {
  attempt?: number;
  style_id?: string;
  styled: string;
  action?: string;
  style_score?: number;
  content_cosine?: number;
}

interface OutputViewerProps {
  draft: string;
  final: string;
  revisions: Revision[];
  metrics?: Metrics;
  trace?: unknown;
  loading: boolean;
  error?: string | null;
}

type View = 'final' | 'draft' | 'history';

export const OutputViewer: React.FC<OutputViewerProps> = ({
  draft,
  final,
  revisions,
  metrics,
  trace,
  loading,
  error,
}) => {
  const [view, setView] = useState<View>('final');
  const { push } = useToast();
  const [copied, setCopied] = useState<string | null>(null);

  const copy = async (label: string, text: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
      setTimeout(() => setCopied((c) => (c === label ? null : c)), 1500);
      push({ kind: 'success', title: 'Copied to clipboard' });
    } catch {
      push({ kind: 'error', title: 'Copy failed', message: 'Clipboard access denied.' });
    }
  };

  const download = () => {
    if (!trace) return;
    const blob = new Blob([JSON.stringify(trace, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `alignment-trace-${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    push({ kind: 'success', title: 'Trace downloaded' });
  };

  const Tab = ({ id, label, disabled }: { id: View; label: string; disabled?: boolean }) => (
    <button
      type="button"
      onClick={() => !disabled && setView(id)}
      disabled={disabled}
      className={cn(
        'px-3 py-1 text-xs font-medium rounded-sm transition-all',
        view === id
          ? 'bg-background text-foreground shadow-sm'
          : 'text-muted-foreground hover:text-foreground',
        disabled && 'opacity-50 cursor-not-allowed'
      )}
    >
      {label}
    </button>
  );

  return (
    <div className="w-full md:w-[450px] border-l bg-background flex flex-col h-full min-h-0">
      <div className="border-b px-4 md:px-6 py-3 flex items-center justify-between bg-muted/20 gap-2">
        <h2 className="text-sm font-semibold tracking-tight uppercase">Artifacts</h2>
        <div className="flex items-center gap-1.5">
          <div className="flex bg-muted p-1 rounded-md">
            <Tab id="final" label="Final" />
            <Tab id="draft" label="Initial" />
            <Tab id="history" label="History" />
          </div>
          <button
            type="button"
            onClick={download}
            disabled={!trace}
            className="w-8 h-8 rounded-md border bg-background hover:bg-muted transition-colors text-muted-foreground hover:text-foreground flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed"
            title="Download trace JSON"
            aria-label="Download trace"
          >
            <Download className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {error && (
        <div className="border-b bg-destructive/5 text-destructive px-4 py-2 text-xs flex items-start gap-2">
          <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span className="break-words">{error}</span>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-6">
        {view === 'final' && (
          <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-primary">
                {loading && !final ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                <span className="text-xs font-bold uppercase tracking-wider">
                  {loading && !final ? 'Generating…' : 'Aligned Response'}
                </span>
              </div>
              <CopyButton
                disabled={!final}
                active={copied === 'final'}
                onClick={() => copy('final', final)}
              />
            </div>
            <div className="prose prose-sm dark:prose-invert max-w-none">
              {final ? (
                <p className="text-sm leading-relaxed whitespace-pre-wrap text-foreground/90">{final}</p>
              ) : loading ? (
                <SkeletonLines />
              ) : (
                <p className="text-sm text-muted-foreground italic">
                  No output yet. Set a query and preference, then run the pipeline.
                </p>
              )}
            </div>

            {metrics && (
              <div className="space-y-3 pt-4 border-t">
                <div className="grid grid-cols-3 gap-3">
                  <Metric label="Alignment" value={metrics.alignment_score} max={5} />
                  <Metric label="Faithful" value={metrics.faithfulness} max={1} />
                  <Metric label="Loops" value={metrics.iterations} max={undefined} raw />
                </div>
                {(metrics.verdict_action || metrics.style_id) && (
                  <div className="flex flex-wrap gap-1.5">
                    {metrics.style_id && (
                      <span className="text-[10px] px-2 py-1 rounded-full bg-muted border">
                        style: <span className="font-mono">{metrics.style_id}</span>
                      </span>
                    )}
                    {metrics.verdict_action && (
                      <span className="text-[10px] px-2 py-1 rounded-full bg-muted border">
                        verdict: <span className="font-mono">{metrics.verdict_action}</span>
                      </span>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {view === 'draft' && (
          <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-muted-foreground">
                <FileText className="w-4 h-4" />
                <span className="text-xs font-bold uppercase tracking-wider">Neutral Knowledge Draft</span>
              </div>
              <CopyButton
                disabled={!draft}
                active={copied === 'draft'}
                onClick={() => copy('draft', draft)}
              />
            </div>
            <div className="prose prose-sm dark:prose-invert max-w-none">
              {draft ? (
                <p className="text-sm leading-relaxed whitespace-pre-wrap text-muted-foreground">{draft}</p>
              ) : loading ? (
                <SkeletonLines />
              ) : (
                <p className="text-sm text-muted-foreground italic">
                  The raw knowledge retrieved will appear here.
                </p>
              )}
            </div>
            <div className="p-3 bg-blue-500/5 border border-blue-500/20 rounded-lg flex gap-3">
              <Info className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
              <p className="text-xs text-blue-700 dark:text-blue-300 leading-relaxed">
                This is the raw output from the Knowledge Retriever before stylistic alignment.
              </p>
            </div>
          </div>
        )}

        {view === 'history' && (
          <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
            <div className="flex items-center gap-2 text-muted-foreground">
              <History className="w-4 h-4" />
              <span className="text-xs font-bold uppercase tracking-wider">Revision Iterations</span>
            </div>
            <div className="space-y-3">
              {revisions.length > 0 ? (
                revisions.map((rev, i) => (
                  <div
                    key={i}
                    className="p-4 border rounded-lg bg-muted/30 relative overflow-hidden group"
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-background border">
                          Iter {i + 1}
                        </span>
                        {rev.style_id && (
                          <span className="text-[10px] font-mono text-muted-foreground">
                            {rev.style_id}
                          </span>
                        )}
                        {rev.action && (
                          <span
                            className={cn(
                              'text-[10px] font-mono px-1.5 py-0.5 rounded',
                              rev.action === 'accept'
                                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                                : 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                            )}
                          >
                            {rev.action}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => copy(`rev-${i}`, rev.styled)}
                        className="opacity-0 group-hover:opacity-100 transition-opacity text-muted-foreground hover:text-foreground"
                        title="Copy"
                      >
                        {copied === `rev-${i}` ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                    <p className="text-xs leading-relaxed text-muted-foreground whitespace-pre-wrap">
                      {rev.styled}
                    </p>
                    {(rev.style_score !== undefined || rev.content_cosine !== undefined) && (
                      <div className="flex gap-3 mt-2 pt-2 border-t text-[10px] font-mono text-muted-foreground">
                        {rev.style_score !== undefined && <span>style {rev.style_score}/5</span>}
                        {rev.content_cosine !== undefined && (
                          <span>cos {rev.content_cosine.toFixed(2)}</span>
                        )}
                      </div>
                    )}
                  </div>
                ))
              ) : loading ? (
                <SkeletonLines />
              ) : (
                <p className="text-sm text-muted-foreground italic">No revisions yet.</p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

const CopyButton = ({
  active,
  disabled,
  onClick,
}: {
  active: boolean;
  disabled: boolean;
  onClick: () => void;
}) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    className={cn(
      'inline-flex items-center gap-1 text-[10px] uppercase tracking-wider px-2 py-1 rounded border bg-background hover:bg-muted transition-colors text-muted-foreground hover:text-foreground',
      disabled && 'opacity-40 cursor-not-allowed hover:bg-background'
    )}
    title="Copy"
  >
    {active ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
    {active ? 'Copied' : 'Copy'}
  </button>
);

const Metric = ({
  label,
  value,
  max,
  raw,
}: {
  label: string;
  value: number | undefined;
  max: number | undefined;
  raw?: boolean;
}) => {
  const v = value ?? 0;
  const pct = max ? Math.max(0, Math.min(1, v / max)) : 0;
  return (
    <div className="p-3 bg-muted/50 rounded-lg border">
      <p className="text-[10px] font-bold text-muted-foreground uppercase leading-none mb-1.5">
        {label}
      </p>
      <p className="text-lg font-mono font-bold leading-none">
        {raw ? v : v.toFixed(2)}
        {max !== undefined && !raw && (
          <span className="text-[10px] text-muted-foreground font-normal">/{max}</span>
        )}
      </p>
      {max !== undefined && !raw && (
        <div className="mt-2 h-1 bg-background rounded-full overflow-hidden">
          <div
            className="h-full bg-primary transition-all duration-500"
            style={{ width: `${pct * 100}%` }}
          />
        </div>
      )}
    </div>
  );
};

const SkeletonLines = () => (
  <div className="space-y-2 animate-pulse">
    <div className="h-3 bg-muted rounded w-11/12" />
    <div className="h-3 bg-muted rounded w-full" />
    <div className="h-3 bg-muted rounded w-10/12" />
    <div className="h-3 bg-muted rounded w-3/4" />
  </div>
);

import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  History,
  Loader2,
  PenLine,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { AIServiceError, analyzeWritingWithAI } from '../services/aiService';
import { analyzeWritingOffline } from '../services/offlineCoach';
import type { WritingFeedback, WritingMode } from '../types';

interface DiffToken {
  type: 'same' | 'removed' | 'added';
  text: string;
}

function computeWordDiff(original: string, improved: string): DiffToken[] {
  const a = original.trim().split(/\s+/).filter(Boolean);
  const b = improved.trim().split(/\s+/).filter(Boolean);
  const m = a.length;
  const n = b.length;

  // Guard for very long essays to keep O(m*n) instant
  if (m * n > 25000) {
    return [
      { type: 'removed', text: original },
      { type: 'added', text: improved },
    ];
  }

  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      dp[i][j] =
        a[i] === b[j] ? 1 + dp[i + 1][j + 1] : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const tokens: DiffToken[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      tokens.push({ type: 'same', text: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      tokens.push({ type: 'removed', text: a[i] });
      i++;
    } else {
      tokens.push({ type: 'added', text: b[j] });
      j++;
    }
  }
  while (i < m) {
    tokens.push({ type: 'removed', text: a[i++] });
  }
  while (j < n) {
    tokens.push({ type: 'added', text: b[j++] });
  }
  return tokens;
}

const MODES: { id: WritingMode; label: string; hint: string }[] = [
  { id: 'casual', label: 'Casual Conversation', hint: 'Friendly, natural everyday tone' },
  { id: 'professional', label: 'Professional', hint: 'Clear, confident workplace style' },
  { id: 'academic', label: 'Academic Writing', hint: 'Formal, structured, objective' },
  { id: 'email', label: 'Email Writing', hint: 'Polite, concise, action-oriented' },
];

const SAMPLE_TEXT =
  'hi team, i am agree with your idea for the project. Please revert back to me by tomorrow morning so we can discuss about the budget and timeline';

export const WritingPage: React.FC = () => {
  const { state, recordWritingFeedback } = useApp();
  const [mode, setMode] = useState<WritingMode>('email');
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const [result, setResult] = useState<WritingFeedback | null>(null);
  const [copied, setCopied] = useState(false);

  const diffTokens = useMemo(
    () => (result ? computeWordDiff(result.originalText, result.correctedText) : []),
    [result]
  );

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draft.trim();
    if (cleaned.length < 8) {
      setErrorMsg('Please enter at least a full sentence (8+ characters) to analyze.');
      return;
    }
    setErrorMsg(null);
    setNoticeMsg(null);
    setLoading(true);

    try {
      const aiRes = await analyzeWritingWithAI({
        text: cleaned,
        mode,
        level: state.preferences.level,
        easyHints: state.preferences.easyHints,
        nativeLanguage: state.preferences.nativeLanguage,
      });
      const feedback: WritingFeedback = {
        id: `wr-${Date.now()}`,
        date: new Date().toISOString(),
        mode,
        originalText: cleaned,
        ...aiRes,
        source: 'ai',
      };
      setResult(feedback);
      recordWritingFeedback(feedback);
    } catch (err) {
      if (err instanceof AIServiceError && (err.code === 'unconfigured' || err.code === 'network')) {
        const offline = analyzeWritingOffline(
          cleaned,
          mode,
          state.preferences.easyHints
        );
        const feedback: WritingFeedback = {
          id: `wr-${Date.now()}`,
          date: new Date().toISOString(),
          mode,
          originalText: cleaned,
          ...offline,
          source: 'offline',
        };
        setResult(feedback);
        recordWritingFeedback(feedback);
        setNoticeMsg(
          'Analyzed using Built-in Local Writing Checker (connect Cloudflare Worker for full DeepSeek style & nuance feedback).'
        );
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to analyze writing.');
      }
    } finally {
      setLoading(false);
    }
  };

  const copyCorrected = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.correctedText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be blocked in non-HTTPS contexts
    }
  };

  return (
    <div className="space-y-6">
      {/* Mode & Editor Card */}
      <form onSubmit={(e) => void handleAnalyze(e)} className="surface-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold flex items-center gap-2">
              <PenLine className="w-5 h-5 text-indigo-500" />
              Writing Improvement Studio
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Get grammar, spelling, clarity, and vocabulary upgrades with side-by-side comparison.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setDraft(SAMPLE_TEXT);
              setErrorMsg(null);
            }}
            className="text-xs px-3 py-1.5 rounded-xl surface-subtle hover:border-indigo-500/40 font-medium"
          >
            Load Sample Draft
          </button>
        </div>

        {/* Writing Modes */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              className={`p-3 rounded-xl text-left border transition-colors ${
                mode === m.id
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'surface-subtle hover:border-indigo-500/40'
              }`}
            >
              <div className="text-xs font-semibold">{m.label}</div>
              <div
                className={`text-[11px] mt-0.5 ${
                  mode === m.id ? 'text-indigo-100' : 'text-[var(--text-muted)]'
                }`}
              >
                {m.hint}
              </div>
            </button>
          ))}
        </div>

        <textarea
          rows={6}
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            if (errorMsg) setErrorMsg(null);
          }}
          placeholder="Paste or write a paragraph, email, essay, or everyday message here..."
          className="w-full p-4 rounded-xl bg-transparent border border-[var(--border-default)] text-sm leading-relaxed focus:outline-none focus:border-indigo-500"
        />

        {errorMsg && <p className="text-xs text-rose-500">{errorMsg}</p>}

        <div className="flex items-center justify-between gap-3">
          <span className="text-xs text-[var(--text-muted)]">
            {draft.trim() ? draft.trim().split(/\s+/).length : 0} words
          </span>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold disabled:opacity-50"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            Analyze &amp; Improve
          </button>
        </div>
      </form>

      {noticeMsg && (
        <div className="flex items-start gap-2 p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-700 dark:text-amber-300">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{noticeMsg}</span>
        </div>
      )}

      {/* Side-by-side Result */}
      {result && (
        <section className="space-y-4">
          <div className="surface-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="text-sm font-bold">Feedback Summary</span>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                  Readability: {result.readabilityScore}/100
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-xs surface-subtle capitalize">
                  {result.source === 'ai' ? 'DeepSeek AI' : 'Local Analyzer'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => void copyCorrected()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--border-default)] text-xs font-medium hover:bg-[var(--bg-subtle)]"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy Improved Text'}
              </button>
            </div>
            <p className="text-sm text-[var(--text-muted)]">{result.summary}</p>

            {/* Side-by-Side Comparison */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="surface-subtle rounded-xl p-4 space-y-2 border-l-4 border-l-rose-500">
                <div className="text-xs font-semibold uppercase tracking-wider text-rose-500">
                  Original
                </div>
                <p className="text-sm leading-relaxed whitespace-pre-wrap">{result.originalText}</p>
              </div>
              <div className="surface-subtle rounded-xl p-4 space-y-2 border-l-4 border-l-emerald-500">
                <div className="text-xs font-semibold uppercase tracking-wider text-emerald-500">
                  Corrected &amp; Improved
                </div>
                <p className="text-sm leading-relaxed whitespace-pre-wrap">{result.correctedText}</p>
              </div>
            </div>

            {/* Inline Word-Level Visual Diff */}
            <div className="surface-subtle rounded-xl p-4 space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Inline Changes Highlighted
              </div>
              <p className="text-sm leading-relaxed flex flex-wrap gap-x-1.5 gap-y-1">
                {diffTokens.map((tok, idx) => {
                  if (tok.type === 'removed') {
                    return (
                      <span
                        key={idx}
                        className="px-1 rounded bg-rose-500/15 text-rose-600 dark:text-rose-400 line-through"
                      >
                        {tok.text}
                      </span>
                    );
                  }
                  if (tok.type === 'added') {
                    return (
                      <span
                        key={idx}
                        className="px-1 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-medium"
                      >
                        {tok.text}
                      </span>
                    );
                  }
                  return <span key={idx}>{tok.text}</span>;
                })}
              </p>
            </div>
          </div>

          {/* Detailed Explanations & Vocabulary Upgrades */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="surface-card p-5 space-y-3">
              <h3 className="text-sm font-bold">Why Corrections Were Made</h3>
              {result.corrections.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">
                  No major grammar or spelling mistakes detected.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {result.corrections.map((c, idx) => (
                    <div key={idx} className="surface-subtle rounded-xl p-3 text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="uppercase text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-500">
                          {c.category}
                        </span>
                      </div>
                      <div>
                        <span className="line-through text-rose-500">{c.original}</span> →{' '}
                        <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                          {c.corrected}
                        </span>
                      </div>
                      <p className="text-[var(--text-muted)]">{c.reason}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="surface-card p-5 space-y-3">
              <h3 className="text-sm font-bold">Vocabulary &amp; Readability Upgrades</h3>
              {result.vocabularyUpgrades.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">
                  Your vocabulary choice fits this mode well.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {result.vocabularyUpgrades.map((v, idx) => (
                    <div key={idx} className="surface-subtle rounded-xl p-3 text-xs space-y-1">
                      <div>
                        <span className="text-[var(--text-muted)]">{v.basic}</span> →{' '}
                        <span className="font-semibold text-indigo-500">{v.upgraded}</span>
                      </div>
                      <p className="text-[var(--text-muted)]">{v.note}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Recent Writing History */}
      {state.writingHistory.length > 0 && (
        <section className="surface-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <History className="w-4 h-4 text-indigo-500" />
              Recent Writing Checks ({state.writingHistory.length})
            </h3>
            <span className="text-xs text-[var(--text-muted)]">Click any entry to inspect</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {state.writingHistory.slice(0, 6).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setResult(item);
                  setDraft(item.originalText);
                  setMode(item.mode);
                }}
                className="surface-subtle rounded-xl p-3 text-left hover:border-indigo-500/40 transition-colors space-y-1"
              >
                <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                  <span className="capitalize font-semibold">{item.mode}</span>
                  <span>Score: {item.readabilityScore}/100</span>
                </div>
                <p className="text-xs line-clamp-2">{item.originalText}</p>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};

import React, { useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Loader2,
  PenLine,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { AIServiceError, analyzeWritingWithAI } from '../services/aiService';
import { analyzeWritingOffline } from '../services/offlineCoach';
import type { WritingFeedback, WritingMode } from '../types';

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
    </div>
  );
};

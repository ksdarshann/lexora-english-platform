import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  BookMarked,
  CheckCircle2,
  Clock,
  Loader2,
  Sparkles,
  Target,
  Volume2,
  Zap,
} from 'lucide-react';
import { MatchFollowingGame } from '../components/MatchFollowingGame';
import {
  COMMON_MISTAKES,
  CONFUSING_WORD_PAIRS,
  IDIOMS_LIST,
  JOURNAL_PROMPTS,
  PHRASAL_VERBS_LIST,
  SMART_ENGLISH_TIPS,
  VOCABULARY_DECK,
} from '../data/curriculumData';
import { GRAMMAR_QUESTIONS } from '../data/grammarData';
import { useApp } from '../context/AppContext';
import { requestStructuredAI } from '../services/aiService';
import {
  analyzeWritingOffline,
  buildPersonalLearningPlan,
  computeWeaknessInsights,
} from '../services/offlineCoach';
import { speakText } from '../services/speechService';
import { getTodayISO } from '../services/storageService';
import type { JournalEntry } from '../types';

type SmartTab =
  | 'rewriter'
  | 'explainer'
  | 'confusing-pairs'
  | 'mistakes'
  | 'idioms'
  | 'phrasal-verbs'
  | 'journal'
  | 'plan'
  | 'weaknesses'
  | 'quick-practice'
  | 'match'
  | 'tips';

const TABS: { id: SmartTab; label: string }[] = [
  { id: 'rewriter', label: '1. Sentence Rewriter' },
  { id: 'explainer', label: '2. Explain Sentence' },
  { id: 'confusing-pairs', label: '3. Confusing Word Pairs' },
  { id: 'mistakes', label: '4. Common Mistakes' },
  { id: 'idioms', label: '5. Idioms & Phrases' },
  { id: 'phrasal-verbs', label: '6. Phrasal Verbs' },
  { id: 'journal', label: '7. English Journal' },
  { id: 'plan', label: '8. Learning Plan' },
  { id: 'weaknesses', label: '9. Weakness Detection' },
  { id: 'quick-practice', label: '10. 5-Min Quick Practice' },
  { id: 'match', label: '11. Match the Following' },
  { id: 'tips', label: '12. Smart English Tips' },
];

export const SmartToolsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const paramTab = searchParams.get('tab') as SmartTab | null;
  const activeTab: SmartTab = TABS.some((t) => t.id === paramTab)
    ? (paramTab as SmartTab)
    : 'rewriter';

  const setActiveTab = (tab: SmartTab) => {
    setSearchParams({ tab });
  };

  const { state, saveJournalEntry, logPracticeTime } = useApp();

  // 1. Rewriter state
  const [rewriteInput, setRewriteInput] = useState('');
  const [rewriteLoading, setRewriteLoading] = useState(false);
  const [rewriteResult, setRewriteResult] = useState<{
    simple: string;
    natural: string;
    professional: string;
    note: string;
  } | null>(null);

  // 2. Explainer state
  const [explainInput, setExplainInput] = useState('');
  const [explainLoading, setExplainLoading] = useState(false);
  const [explainResult, setExplainResult] = useState<{
    simpleMeaning: string;
    memoryClue: string;
    breakdown: string[];
  } | null>(null);

  // 3. Confusing Pairs custom query
  const [pairQuery, setPairQuery] = useState('');
  const [pairLoading, setPairLoading] = useState(false);
  const [pairCustomResult, setPairCustomResult] = useState<{
    topic: string;
    rule: string;
    easyTip: string;
    example: string;
  } | null>(null);

  // 7. Journal state
  const [journalPromptIdx, setJournalPromptIdx] = useState(0);
  const [journalText, setJournalText] = useState('');
  const [journalLoading, setJournalLoading] = useState(false);

  // 10. Quick Practice (5-minute timer + 4 mixed questions)
  const [qpStarted, setQpStarted] = useState(false);
  const [qpSecondsLeft, setQpSecondsLeft] = useState(300);
  const [qpAnswers, setQpAnswers] = useState<Record<string, string>>({});
  const [qpSubmitted, setQpSubmitted] = useState(false);

  useEffect(() => {
    if (!qpStarted || qpSubmitted) return;
    const id = window.setInterval(() => {
      setQpSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [qpStarted, qpSubmitted]);

  const quickItems = useMemo(() => {
    const gram = GRAMMAR_QUESTIONS.filter((q) => q.type === 'mcq').slice(0, 2);
    const voc = VOCABULARY_DECK.slice(0, 2).map((v, i) => ({
      id: `qp-v-${i}`,
      prompt: `Select the meaning of "${v.word}":`,
      options: [
        v.meaningEnglish,
        VOCABULARY_DECK[(i + 3) % VOCABULARY_DECK.length].meaningEnglish,
        VOCABULARY_DECK[(i + 5) % VOCABULARY_DECK.length].meaningEnglish,
      ].sort(),
      answer: v.meaningEnglish,
    }));
    return [
      ...gram.map((g) => ({
        id: g.id,
        prompt: g.prompt,
        options: g.options ?? [],
        answer: g.answer,
      })),
      ...voc,
    ];
  }, []);

  const handleRewrite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rewriteInput.trim()) return;
    setRewriteLoading(true);
    try {
      const res = await requestStructuredAI<{
        simple: string;
        natural: string;
        professional: string;
        note: string;
      }>({
        systemPrompt:
          'Rewrite the user sentence into 3 styles. Return JSON: {"simple":"string","natural":"string","professional":"string","note":"short explanation"}',
        userPrompt: rewriteInput.trim(),
      });
      setRewriteResult(res);
    } catch {
      const offline = analyzeWritingOffline(
        rewriteInput.trim(),
        'professional',
        state.preferences.easyHints
      );
      setRewriteResult({
        simple: offline.correctedText,
        natural: offline.correctedText,
        professional: `Please note: ${offline.correctedText}`,
        note: `${offline.summary} (Generated locally; connect Cloudflare Worker for richer style variations.)`,
      });
    } finally {
      setRewriteLoading(false);
    }
  };

  const handleExplainSentence = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!explainInput.trim()) return;
    setExplainLoading(true);
    try {
      const res = await requestStructuredAI<{
        simpleMeaning: string;
        memoryClue: string;
        breakdown: string[];
      }>({
        systemPrompt:
          'Explain a difficult English sentence in very simple, clear everyday English. Return JSON: {"simpleMeaning":"string","memoryClue":"short easy takeaway","breakdown":["point 1","point 2"]}',
        userPrompt: explainInput.trim(),
      });
      setExplainResult(res);
    } catch {
      const words = explainInput.trim().split(/\s+/);
      setExplainResult({
        simpleMeaning: `This sentence (${words.length} words) expresses a key idea—break it into Subject + Main Verb + Supporting details to read it smoothly.`,
        memoryClue:
          'Read the main who-did-what part first, then add the extra details at the end.',
        breakdown: [
          `Opening phrase: "${words.slice(0, Math.min(5, words.length)).join(' ')}..."`,
          'Try reading each clause separately to see how they connect.',
        ],
      });
    } finally {
      setExplainLoading(false);
    }
  };

  const handleConfusingPair = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pairQuery.trim()) return;
    setPairLoading(true);
    try {
      const res = await requestStructuredAI<{
        topic: string;
        rule: string;
        easyTip: string;
        example: string;
      }>({
        systemPrompt:
          'Explain a confusing English word pair or expression in plain, easy-to-remember English. Return JSON: {"topic":"string","rule":"string","easyTip":"string","example":"string"}',
        userPrompt: pairQuery.trim(),
      });
      setPairCustomResult(res);
    } catch {
      setPairCustomResult({
        topic: pairQuery.trim(),
        rule:
          'Check the exact verb-preposition pairing and whether the word describes an action, duration, or state.',
        easyTip:
          'Learn the pair inside two short real-life sentences rather than memorizing a rule alone.',
        example: 'See the curated Confusing Word Pairs cards below for common examples.',
      });
    } finally {
      setPairLoading(false);
    }
  };

  const handleSaveJournal = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = journalText.trim();
    if (text.length < 15) return;
    setJournalLoading(true);
    const prompt = JOURNAL_PROMPTS[journalPromptIdx % JOURNAL_PROMPTS.length];
    let feedback: JournalEntry['feedback'];
    try {
      const ai = await requestStructuredAI<{
        correctedText: string;
        encouragement: string;
        keyTips: string[];
      }>({
        systemPrompt:
          'You are a warm English journal coach. Correct grammar gently and encourage the learner. Return JSON: {"correctedText":"string","encouragement":"string","keyTips":["tip 1","tip 2"]}',
        userPrompt: `Prompt: ${prompt}\nEntry:\n${text}`,
      });
      feedback = { ...ai, source: 'ai' };
    } catch {
      const offline = analyzeWritingOffline(text, 'casual', state.preferences.easyHints);
      feedback = {
        correctedText: offline.correctedText,
        encouragement: 'Great consistency! Daily journaling builds natural thinking in English.',
        keyTips:
          offline.corrections.length > 0
            ? offline.corrections.map((c) => c.reason)
            : ['Clean sentence flow! Try adding one new vocabulary word tomorrow.'],
        source: 'offline',
      };
    }

    const entry: JournalEntry = {
      id: `jr-${Date.now()}`,
      date: getTodayISO(),
      prompt,
      content: text,
      wordCount: text.split(/\s+/).filter(Boolean).length,
      feedback,
    };
    saveJournalEntry(entry);
    setJournalText('');
    setJournalLoading(false);
  };

  const weaknesses = useMemo(() => computeWeaknessInsights(state), [state]);
  const plan = useMemo(() => buildPersonalLearningPlan(state), [state]);

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div className="space-y-6">
      {/* Tool Tabs */}
      <div className="surface-card p-3 flex flex-wrap gap-1.5">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
              activeTab === t.id
                ? 'bg-indigo-600 text-white'
                : 'surface-subtle hover:border-indigo-500/40'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 1. AI Sentence Rewriter */}
      {activeTab === 'rewriter' && (
        <div className="surface-card p-5 space-y-4">
          <h2 className="text-lg font-bold">AI Sentence Rewriter</h2>
          <p className="text-xs text-[var(--text-muted)]">
            Transform any rough sentence into Simple, Natural, and Professional English.
          </p>
          <form onSubmit={(e) => void handleRewrite(e)} className="space-y-3">
            <textarea
              rows={3}
              value={rewriteInput}
              onChange={(e) => setRewriteInput(e.target.value)}
              placeholder='e.g., "Please do the needful and tell me when the work is done."'
              className="w-full p-3.5 rounded-xl border border-[var(--border-default)] bg-transparent text-sm"
            />
            <button
              type="submit"
              disabled={rewriteLoading || !rewriteInput.trim()}
              className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              {rewriteLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              Rewrite in 3 Styles
            </button>
          </form>
          {rewriteResult && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
              <div className="surface-subtle rounded-xl p-4 space-y-1">
                <div className="text-xs font-bold text-emerald-500">Simple English</div>
                <p className="text-sm">{rewriteResult.simple}</p>
              </div>
              <div className="surface-subtle rounded-xl p-4 space-y-1">
                <div className="text-xs font-bold text-indigo-500">Natural Everyday</div>
                <p className="text-sm">{rewriteResult.natural}</p>
              </div>
              <div className="surface-subtle rounded-xl p-4 space-y-1">
                <div className="text-xs font-bold text-amber-500">Professional</div>
                <p className="text-sm">{rewriteResult.professional}</p>
              </div>
              <div className="md:col-span-3 text-xs text-[var(--text-muted)]">
                <strong>Note:</strong> {rewriteResult.note}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 2. Explain This Sentence */}
      {activeTab === 'explainer' && (
        <div className="surface-card p-5 space-y-4">
          <h2 className="text-lg font-bold">Explain This Sentence</h2>
          <p className="text-xs text-[var(--text-muted)]">
            Paste any confusing sentence from an article, email, or book to get a plain, easy-English breakdown.
          </p>
          <form onSubmit={(e) => void handleExplainSentence(e)} className="space-y-3">
            <textarea
              rows={3}
              value={explainInput}
              onChange={(e) => setExplainInput(e.target.value)}
              placeholder='e.g., "Notwithstanding the initial setback, the rollout proceeded ahead of schedule."'
              className="w-full p-3.5 rounded-xl border border-[var(--border-default)] bg-transparent text-sm"
            />
            <button
              type="submit"
              disabled={explainLoading || !explainInput.trim()}
              className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              {explainLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              Explain Simply
            </button>
          </form>
          {explainResult && (
            <div className="surface-subtle rounded-xl p-4 space-y-2 text-sm">
              <div>
                <strong className="text-indigo-500">Simple Meaning:</strong> {explainResult.simpleMeaning}
              </div>
              {state.preferences.easyHints && (
                <div>
                  <strong className="text-emerald-500">Easy Takeaway:</strong> {explainResult.memoryClue}
                </div>
              )}
              <ul className="list-disc pl-5 text-xs text-[var(--text-muted)] space-y-1 pt-1">
                {explainResult.breakdown.map((b, i) => (
                  <li key={i}>{b}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* 3. Confusing Word Pairs */}
      {activeTab === 'confusing-pairs' && (
        <div className="space-y-4">
          <form onSubmit={(e) => void handleConfusingPair(e)} className="surface-card p-5 space-y-3">
            <h2 className="text-lg font-bold">Confusing Word Pairs Solver</h2>
            <div className="flex gap-2">
              <input
                type="text"
                value={pairQuery}
                onChange={(e) => setPairQuery(e.target.value)}
                placeholder='Ask any confusing pair (e.g., "keep vs put", "until vs unless")...'
                className="flex-1 px-3.5 py-2 rounded-xl border border-[var(--border-default)] bg-transparent text-sm"
              />
              <button
                type="submit"
                disabled={pairLoading || !pairQuery.trim()}
                className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
              >
                {pairLoading ? 'Checking...' : 'Compare'}
              </button>
            </div>
            {pairCustomResult && (
              <div className="surface-subtle rounded-xl p-4 text-xs space-y-1.5">
                <div className="font-bold text-sm">{pairCustomResult.topic}</div>
                <p>{pairCustomResult.rule}</p>
                <p className="text-indigo-500">{pairCustomResult.easyTip}</p>
                <p className="italic text-[var(--text-muted)]">{pairCustomResult.example}</p>
              </div>
            )}
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {CONFUSING_WORD_PAIRS.map((item) => (
              <div key={item.topic} className="surface-card p-5 space-y-2 text-xs">
                <h3 className="font-bold text-base text-indigo-500">{item.topic}</h3>
                <p>{item.rule}</p>
                <div className="surface-subtle rounded-xl p-3">{item.easyTip}</div>
                <p className="italic text-[var(--text-muted)]">Example: {item.example}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. Common Mistakes */}
      {activeTab === 'mistakes' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {COMMON_MISTAKES.map((m) => (
            <div key={m.incorrect} className="surface-card p-5 space-y-2 text-xs">
              <div className="text-rose-500 line-through font-medium">{m.incorrect}</div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-emerald-600 dark:text-emerald-400 font-bold text-sm">
                  {m.correct}
                </span>
                <button
                  type="button"
                  onClick={() => void speakText(m.correct)}
                  className="p-1.5 rounded-lg surface-subtle"
                  aria-label="Listen"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <p>{m.explanation}</p>
              {state.preferences.easyHints && (
                <p className="text-[var(--text-muted)]">Tip: {m.tip}</p>
              )}
            </div>
          ))}
        </div>
      )}

      {/* 5. Idioms & Phrases */}
      {activeTab === 'idioms' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {IDIOMS_LIST.map((item) => (
            <div key={item.idiom} className="surface-card p-5 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-base text-indigo-500">{item.idiom}</h3>
                <button
                  type="button"
                  onClick={() => void speakText(item.example)}
                  className="p-1.5 rounded-lg surface-subtle"
                  aria-label={`Listen to ${item.idiom}`}
                >
                  <Volume2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-sm">{item.meaning}</p>
              {state.preferences.easyHints && (
                <p className="text-[var(--text-muted)]">When to use: {item.usageNote}</p>
              )}
              <div className="surface-subtle rounded-xl p-2.5 italic">{item.example}</div>
            </div>
          ))}
        </div>
      )}

      {/* 6. Phrasal Verbs */}
      {activeTab === 'phrasal-verbs' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {PHRASAL_VERBS_LIST.map((pv) => (
            <div key={pv.verb} className="surface-card p-5 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-base text-emerald-500">{pv.verb}</h3>
                <button
                  type="button"
                  onClick={() => void speakText(pv.example)}
                  className="p-1.5 rounded-lg surface-subtle"
                  aria-label={`Listen to ${pv.verb}`}
                >
                  <Volume2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-sm">{pv.meaning}</p>
              {state.preferences.easyHints && (
                <p className="text-[var(--text-muted)]">Usage note: {pv.usageNote}</p>
              )}
              <div className="surface-subtle rounded-xl p-2.5 italic">{pv.example}</div>
            </div>
          ))}
        </div>
      )}

      {/* 7. English Journal */}
      {activeTab === 'journal' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <form onSubmit={(e) => void handleSaveJournal(e)} className="surface-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold flex items-center gap-2">
                <BookMarked className="w-4 h-4 text-indigo-500" /> Daily English Journal
              </h2>
              <button
                type="button"
                onClick={() => setJournalPromptIdx((i) => (i + 1) % JOURNAL_PROMPTS.length)}
                className="text-xs px-2.5 py-1 rounded-lg surface-subtle"
              >
                New Prompt
              </button>
            </div>
            <div className="surface-subtle rounded-xl p-3 text-xs font-medium">
              Prompt: {JOURNAL_PROMPTS[journalPromptIdx % JOURNAL_PROMPTS.length]}
            </div>
            <textarea
              rows={6}
              value={journalText}
              onChange={(e) => setJournalText(e.target.value)}
              placeholder="Write 3-6 sentences about your day or thoughts..."
              className="w-full p-3.5 rounded-xl border border-[var(--border-default)] bg-transparent text-sm"
            />
            <button
              type="submit"
              disabled={journalLoading || journalText.trim().length < 15}
              className="px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold disabled:opacity-50"
            >
              {journalLoading ? 'Reviewing entry...' : 'Save & Get AI Feedback'}
            </button>
          </form>

          <div className="surface-card p-5 space-y-3 max-h-[480px] overflow-y-auto">
            <h3 className="font-bold text-sm">Saved Journal Entries ({state.journalEntries.length})</h3>
            {state.journalEntries.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                No journal entries yet. Write your first short entry on the left!
              </p>
            ) : (
              state.journalEntries.map((entry) => (
                <div key={entry.id} className="surface-subtle rounded-xl p-3.5 space-y-2 text-xs">
                  <div className="flex justify-between text-[var(--text-muted)]">
                    <span>{entry.date}</span>
                    <span>{entry.wordCount} words</span>
                  </div>
                  <p className="text-sm">{entry.content}</p>
                  {entry.feedback && (
                    <div className="pt-2 border-t border-[var(--border-default)] space-y-1">
                      <div className="font-semibold text-emerald-500">
                        {entry.feedback.encouragement}
                      </div>
                      <div>
                        <strong>Polished:</strong> {entry.feedback.correctedText}
                      </div>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* 8. Personal Learning Plan */}
      {activeTab === 'plan' && (
        <div className="surface-card p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Target className="w-5 h-5 text-indigo-500" />
            <h2 className="text-lg font-bold">Personal Learning Plan</h2>
          </div>
          <p className="text-xs text-[var(--text-muted)]">
            Automatically tailored to your {state.preferences.level} level, {state.savedWords.length} saved words, and detected grammar weaknesses.
          </p>
          <div className="space-y-3">
            {plan.map((item) => (
              <Link
                key={item.step}
                to={item.path}
                className="flex items-center justify-between p-4 rounded-xl surface-subtle hover:border-indigo-500/40"
              >
                <div>
                  <div className="font-semibold text-sm">
                    Step {item.step}: {item.title}
                  </div>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">{item.reason}</p>
                </div>
                <span className="text-xs font-semibold text-indigo-500">{item.duration} →</span>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* 9. Weakness Detection */}
      {activeTab === 'weaknesses' && (
        <div className="surface-card p-5 space-y-4">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-rose-500" />
            <h2 className="text-lg font-bold">Weakness Detection Report</h2>
          </div>
          {weaknesses.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)]">
              Complete Grammar quizzes or Writing checks first so Lexora can identify recurring error patterns.
            </p>
          ) : (
            <div className="space-y-3">
              {weaknesses.map((w) => (
                <div
                  key={w.topic}
                  className="surface-subtle rounded-xl p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="font-bold text-sm">{w.label}</div>
                    <div className="text-xs text-[var(--text-muted)]">
                      {w.mistakes} mistakes across {w.attempts} attempts · Accuracy {w.accuracy}%
                    </div>
                  </div>
                  <Link
                    to={w.recommendedPath}
                    className="px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
                  >
                    Targeted Practice
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 10. 5-Minute Quick Practice */}
      {activeTab === 'quick-practice' && (
        <div className="surface-card p-5 space-y-4 max-w-2xl">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold flex items-center gap-2">
                <Zap className="w-5 h-5 text-amber-500" /> 5-Minute Quick Practice
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Short mixed sprint combining grammar and vocabulary recall.
              </p>
            </div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl surface-subtle font-mono text-sm font-bold">
              <Clock className="w-4 h-4 text-indigo-500" /> {formatTimer(qpSecondsLeft)}
            </div>
          </div>

          {!qpStarted ? (
            <button
              type="button"
              onClick={() => {
                setQpStarted(true);
                setQpSecondsLeft(300);
                setQpAnswers({});
                setQpSubmitted(false);
              }}
              className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold"
            >
              Start 5-Minute Session
            </button>
          ) : (
            <div className="space-y-4">
              {quickItems.map((item, idx) => (
                <div key={item.id} className="surface-subtle rounded-xl p-4 space-y-2 text-xs">
                  <div className="font-semibold text-sm">
                    {idx + 1}. {item.prompt}
                  </div>
                  <div className="space-y-1.5">
                    {item.options.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        disabled={qpSubmitted}
                        onClick={() => setQpAnswers((p) => ({ ...p, [item.id]: opt }))}
                        className={`w-full text-left px-3 py-2 rounded-xl font-medium ${
                          qpSubmitted && opt === item.answer
                            ? 'bg-emerald-500/15 border border-emerald-500'
                            : qpAnswers[item.id] === opt
                            ? 'bg-indigo-600 text-white'
                            : 'bg-[var(--bg-surface)] border border-[var(--border-default)]'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
              {!qpSubmitted ? (
                <button
                  type="button"
                  disabled={Object.keys(qpAnswers).length < quickItems.length}
                  onClick={() => {
                    setQpSubmitted(true);
                    const correctCount = quickItems.filter(
                      (q) => qpAnswers[q.id] === q.answer
                    ).length;
                    logPracticeTime(5, correctCount * 10 + 15);
                  }}
                  className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold disabled:opacity-50"
                >
                  Finish Quick Practice
                </button>
              ) : (
                <div className="flex items-center gap-2 text-sm font-semibold text-emerald-500">
                  <CheckCircle2 className="w-5 h-5" />
                  Session logged! +5 minutes added to your daily goal.
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 11. Match the Following */}
      {activeTab === 'match' && <MatchFollowingGame />}

      {/* 12. Smart English Tips */}
      {activeTab === 'tips' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {SMART_ENGLISH_TIPS.map((tip) => (
            <div key={tip.id} className="surface-card p-5 space-y-2.5 text-xs">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-bold text-sm text-indigo-500">{tip.title}</h3>
                <button
                  type="button"
                  onClick={() => void speakText(tip.sayThis)}
                  className="p-1.5 rounded-lg surface-subtle shrink-0"
                  aria-label={`Listen to ${tip.sayThis}`}
                >
                  <Volume2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="text-emerald-600 dark:text-emerald-400 font-semibold text-sm">
                Say: &ldquo;{tip.sayThis}&rdquo;
              </div>
              <div className="text-rose-500 line-through">
                Avoid: &ldquo;{tip.avoidThis}&rdquo;
              </div>
              <p>{tip.why}</p>
              <div className="surface-subtle rounded-xl p-2.5 italic">
                Example: {tip.example}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  BookOpen,
  CheckCircle2,
  Loader2,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { READING_PASSAGES } from '../data/curriculumData';
import { useApp } from '../context/AppContext';
import { generateReadingPassageWithAI } from '../services/aiService';
import { speakText } from '../services/speechService';
import type { ReadingPassage } from '../types';

export const ReadingPage: React.FC = () => {
  const { state, toggleSaveWord, recordQuizAttempt } = useApp();
  const [passages, setPassages] = useState<ReadingPassage[]>(READING_PASSAGES);
  const [selectedId, setSelectedId] = useState(READING_PASSAGES[0].id);
  const [categoryFilter, setCategoryFilter] = useState<'all' | ReadingPassage['category']>('all');
  const [showComplexSentences, setShowComplexSentences] = useState(false);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submittedQuiz, setSubmittedQuiz] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const visiblePassages = useMemo(
    () =>
      categoryFilter === 'all'
        ? passages
        : passages.filter((p) => p.category === categoryFilter),
    [passages, categoryFilter]
  );

  const activePassage =
    passages.find((p) => p.id === selectedId) ?? visiblePassages[0] ?? passages[0];

  const isWordSaved = (word: string) =>
    state.savedWords.some((w) => w.word.toLowerCase() === word.toLowerCase());

  const handleSaveDifficultWord = (item: ReadingPassage['difficultWords'][number]) => {
    toggleSaveWord({
      id: `read-${item.word.toLowerCase().replace(/\s+/g, '-')}`,
      word: item.word,
      pronunciation: '',
      partOfSpeech: 'vocabulary',
      meaningEnglish: item.meaningEnglish,
      meaningHindi: item.meaningHindi,
      examples: [item.example],
      synonyms: [],
      antonyms: [],
      commonUsage: `Encountered in "${activePassage.title}"`,
      level: activePassage.level,
    });
  };

  const handleCheckComprehension = () => {
    const score = activePassage.questions.filter(
      (q) => answers[q.id] === q.answer
    ).length;
    setSubmittedQuiz(true);
    recordQuizAttempt({
      id: `rq-${Date.now()}`,
      date: new Date().toISOString(),
      topic: `reading:${activePassage.category}`,
      level: activePassage.level,
      score,
      total: activePassage.questions.length,
      missedTopics: [],
    });
  };

  const handleGeneratePassage = async () => {
    setGenerating(true);
    setAiError(null);
    try {
      const cat = categoryFilter === 'all' ? 'story' : categoryFilter;
      const created = await generateReadingPassageWithAI({
        category: cat,
        level: state.preferences.level,
      });
      setPassages((prev) => [created, ...prev]);
      setSelectedId(created.id);
      setAnswers({});
      setSubmittedQuiz(false);
    } catch (err) {
      setAiError(
        err instanceof Error
          ? err.message
          : 'Could not generate a new passage right now. Built-in library remains ready.'
      );
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Filter & Passage Picker */}
      <div className="surface-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-indigo-500" />
              Reading Room
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Stories, news, everyday dialogues, and business passages with vocabulary &amp; sentence breakdowns.
            </p>
          </div>
          <button
            type="button"
            disabled={generating}
            onClick={() => void handleGeneratePassage()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold disabled:opacity-50"
          >
            {generating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            Generate AI Passage
          </button>
        </div>

        {aiError && (
          <div className="text-xs p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300">
            {aiError}
          </div>
        )}

        <div className="flex flex-wrap gap-1.5 text-xs">
          {(['all', 'story', 'news', 'conversation', 'business'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3 py-1.5 rounded-xl capitalize font-medium ${
                categoryFilter === cat ? 'bg-indigo-600 text-white' : 'surface-subtle'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {visiblePassages.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setSelectedId(p.id);
                setAnswers({});
                setSubmittedQuiz(false);
                setShowComplexSentences(false);
              }}
              className={`p-3 rounded-xl text-left border transition-colors ${
                p.id === activePassage.id
                  ? 'border-indigo-500 bg-indigo-500/10'
                  : 'surface-subtle hover:border-indigo-500/40'
              }`}
            >
              <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] capitalize">
                <span>{p.category}</span>
                <span>{p.level}</span>
              </div>
              <div className="font-semibold text-xs mt-1 line-clamp-2">{p.title}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Main Reading Content */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <article className="lg:col-span-2 surface-card p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs text-[var(--text-muted)] capitalize">
                {activePassage.category} · {activePassage.level} · {activePassage.readMinutes} min read
              </div>
              <h3 className="text-xl font-bold mt-1">{activePassage.title}</h3>
            </div>
            <button
              type="button"
              onClick={() => void speakText(activePassage.paragraphs.join(' '), 0.92)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl surface-subtle text-xs font-semibold hover:text-indigo-500"
            >
              <Volume2 className="w-4 h-4" /> Read Aloud
            </button>
          </div>

          <div className="reading-prose space-y-4">
            {activePassage.paragraphs.map((para, i) => (
              <p key={i}>{para}</p>
            ))}
          </div>

          {/* Summary */}
          <div className="surface-subtle rounded-xl p-4 space-y-1.5 text-xs">
            <div className="font-semibold uppercase tracking-wider text-indigo-500">Short Summary</div>
            <p className="text-sm">{activePassage.summary}</p>
            {state.preferences.hindiSupport && (
              <p className="text-[var(--text-muted)]">Hindi: {activePassage.summaryHindi}</p>
            )}
          </div>

          {/* Complex Sentence Breakdown Toggle */}
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => setShowComplexSentences((s) => !s)}
              className="px-3.5 py-2 rounded-xl border border-[var(--border-default)] text-xs font-semibold hover:bg-[var(--bg-subtle)]"
            >
              {showComplexSentences ? 'Hide' : 'Explain'} Complex Sentences ({activePassage.complexSentences.length})
            </button>
            {showComplexSentences && (
              <div className="space-y-2.5">
                {activePassage.complexSentences.map((cs, idx) => (
                  <div key={idx} className="surface-subtle rounded-xl p-3.5 text-xs space-y-1.5">
                    <div className="font-medium italic">&ldquo;{cs.sentence}&rdquo;</div>
                    <p>{cs.simpleExplanation}</p>
                    {state.preferences.hindiSupport && (
                      <p className="text-[var(--text-muted)]">Hindi: {cs.hindiExplanation}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </article>

        {/* Vocabulary + Comprehension Sidebar */}
        <div className="space-y-5">
          {/* Difficult Vocabulary */}
          <div className="surface-card p-5 space-y-3">
            <h4 className="font-bold text-sm">Key Vocabulary</h4>
            <div className="space-y-2.5">
              {activePassage.difficultWords.map((dw) => {
                const saved = isWordSaved(dw.word);
                return (
                  <div key={dw.word} className="surface-subtle rounded-xl p-3 text-xs space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sm text-indigo-600 dark:text-indigo-400">
                        {dw.word}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleSaveDifficultWord(dw)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold"
                      >
                        {saved ? (
                          <>
                            <BookmarkCheck className="w-3.5 h-3.5 text-emerald-500" /> Saved
                          </>
                        ) : (
                          <>
                            <Bookmark className="w-3.5 h-3.5" /> Save
                          </>
                        )}
                      </button>
                    </div>
                    <p>{dw.meaningEnglish}</p>
                    {state.preferences.hindiSupport && (
                      <p className="text-[var(--text-muted)]">{dw.meaningHindi}</p>
                    )}
                    <p className="italic text-[var(--text-muted)]">&ldquo;{dw.example}&rdquo;</p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Comprehension Questions */}
          <div className="surface-card p-5 space-y-4">
            <h4 className="font-bold text-sm">Comprehension Check</h4>
            <div className="space-y-4">
              {activePassage.questions.map((q, qIdx) => (
                <div key={q.id} className="space-y-2 text-xs">
                  <div className="font-semibold">
                    {qIdx + 1}. {q.question}
                  </div>
                  <div className="space-y-1.5">
                    {q.options.map((opt) => {
                      const picked = answers[q.id] === opt;
                      const isCorrect = opt === q.answer;
                      let cls = 'surface-subtle';
                      if (submittedQuiz) {
                        if (isCorrect) cls = 'bg-emerald-500/15 border border-emerald-500';
                        else if (picked) cls = 'bg-rose-500/15 border border-rose-500';
                      } else if (picked) {
                        cls = 'bg-indigo-600 text-white';
                      }
                      return (
                        <button
                          key={opt}
                          type="button"
                          disabled={submittedQuiz}
                          onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                          className={`w-full text-left px-3 py-2 rounded-xl font-medium ${cls}`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                  {submittedQuiz && (
                    <p className="text-[var(--text-muted)] flex items-start gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                      {q.explanation}
                    </p>
                  )}
                </div>
              ))}
            </div>
            {!submittedQuiz && (
              <button
                type="button"
                disabled={Object.keys(answers).length < activePassage.questions.length}
                onClick={handleCheckComprehension}
                className="w-full py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold disabled:opacity-50"
              >
                Check Comprehension
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

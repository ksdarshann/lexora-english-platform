import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  Loader2,
  RotateCw,
  Search,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { MatchFollowingGame } from '../components/MatchFollowingGame';
import { VOCABULARY_DECK } from '../data/curriculumData';
import { useApp } from '../context/AppContext';
import { lookupVocabularyWordWithAI } from '../services/aiService';
import { getWordOfTheDay } from '../services/offlineCoach';
import { speakText } from '../services/speechService';
import { getDueWords, getTodayISO } from '../services/storageService';
import type { LearningLevel, VocabWord } from '../types';

type VocabTab = 'explore' | 'saved' | 'flashcards' | 'match' | 'quiz' | 'lookup';

export const VocabularyPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { state, toggleSaveWord, reviewWordCard, recordQuizAttempt } = useApp();
  const initialTab = searchParams.get('tab') as VocabTab | null;
  const validTabs: VocabTab[] = ['explore', 'saved', 'flashcards', 'match', 'quiz', 'lookup'];
  const [tab, setTab] = useState<VocabTab>(
    initialTab && validTabs.includes(initialTab) ? initialTab : 'explore'
  );

  useEffect(() => {
    const param = searchParams.get('tab') as VocabTab | null;
    if (param && validTabs.includes(param)) {
      setTab(param);
    }
  }, [searchParams]);
  const [levelFilter, setLevelFilter] = useState<LearningLevel | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Flashcards state
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  // Daily Vocab Quiz state
  const [quizIdx, setQuizIdx] = useState(0);
  const [quizChoice, setQuizChoice] = useState('');
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [quizScore, setQuizScore] = useState(0);
  const [quizDone, setQuizDone] = useState(false);

  // AI Word Lookup state
  const [lookupInput, setLookupInput] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookupResult, setLookupResult] = useState<VocabWord | null>(null);

  const today = getTodayISO();
  const wordOfTheDay = useMemo(
    () => getWordOfTheDay(today, state.preferences.level),
    [today, state.preferences.level]
  );

  const isSaved = (word: VocabWord) =>
    state.savedWords.some(
      (w) => w.id === word.id || w.word.toLowerCase() === word.word.toLowerCase()
    );

  const filteredDeck = useMemo(() => {
    return VOCABULARY_DECK.filter((w) => {
      const matchesLevel = levelFilter === 'all' || w.level === levelFilter;
      const q = searchQuery.trim().toLowerCase();
      const matchesQuery =
        !q ||
        w.word.toLowerCase().includes(q) ||
        w.meaningEnglish.toLowerCase().includes(q) ||
        w.simpleNote.toLowerCase().includes(q);
      return matchesLevel && matchesQuery;
    });
  }, [levelFilter, searchQuery]);

  const strictDueCount = useMemo(
    () => getDueWords(state.savedWords, today).length,
    [state.savedWords, today]
  );

  const dueCards = useMemo(() => {
    const due = getDueWords(state.savedWords, today);
    return due.length > 0 ? due : state.savedWords;
  }, [state.savedWords, today]);

  const activeFlashcard = dueCards[cardIndex % Math.max(1, dueCards.length)];

  // Build 5-word daily quiz
  const vocabQuizItems = useMemo(() => {
    const pool = state.savedWords.length >= 4 ? state.savedWords.slice(0, 5) : VOCABULARY_DECK.slice(0, 5);
    return pool.map((word, idx) => {
      const distractors = VOCABULARY_DECK.filter((w) => w.word !== word.word)
        .slice(idx, idx + 3)
        .map((w) => w.meaningEnglish);
      const options = [word.meaningEnglish, ...distractors].sort();
      return { word, options, answer: word.meaningEnglish };
    });
  }, [state.savedWords]);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const query = lookupInput.trim();
    if (!query) {
      setLookupError('Enter an English word or phrase to look up.');
      return;
    }
    setLookupError(null);
    const localHit = VOCABULARY_DECK.find(
      (w) => w.word.toLowerCase() === query.toLowerCase()
    );
    if (localHit) {
      setLookupResult(localHit);
      return;
    }
    setLookupLoading(true);
    try {
      const res = await lookupVocabularyWordWithAI({
        word: query,
        level: state.preferences.level,
        nativeLanguage: state.preferences.nativeLanguage,
      });
      setLookupResult(res);
    } catch (err) {
      setLookupError(
        err instanceof Error
          ? err.message
          : 'Could not look up word via AI proxy right now.'
      );
    } finally {
      setLookupLoading(false);
    }
  };

  const renderWordCard = (w: VocabWord) => {
    const saved = isSaved(w);
    return (
      <div key={w.id} className="surface-card p-5 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h3 className="text-lg font-bold">{w.word}</h3>
              <span className="font-mono text-xs text-[var(--text-muted)]">
                {w.pronunciation}
              </span>
              <button
                type="button"
                onClick={() => void speakText(w.word)}
                className="p-1.5 rounded-lg surface-subtle hover:text-indigo-500"
                title="Listen to pronunciation"
                aria-label={`Pronounce ${w.word}`}
              >
                <Volume2 className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex items-center gap-2 mt-1 text-xs">
              <span className="px-2 py-0.5 rounded-full surface-subtle capitalize font-medium">
                {w.level}
              </span>
              <span className="text-[var(--text-muted)] italic">{w.partOfSpeech}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => toggleSaveWord(w)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
              saved
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                : 'border border-[var(--border-default)] hover:bg-[var(--bg-subtle)]'
            }`}
          >
            {saved ? <BookmarkCheck className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
            {saved ? 'Saved' : 'Save'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          <div className="surface-subtle rounded-xl p-3">
            <div className="font-semibold text-[var(--text-muted)]">Simple English</div>
            <p className="mt-1 text-sm text-[var(--text-primary)]">{w.meaningEnglish}</p>
          </div>
          <div className="surface-subtle rounded-xl p-3">
            <div className="font-semibold text-[var(--text-muted)]">Easy Memory Clue</div>
            <p className="mt-1 text-sm text-[var(--text-primary)]">{w.simpleNote}</p>
          </div>
        </div>

        <div className="text-xs space-y-1.5">
          <div className="font-semibold text-[var(--text-muted)]">Examples</div>
          {w.examples.map((ex) => (
            <div key={ex} className="pl-2.5 border-l-2 border-indigo-500/50">
              {ex}
            </div>
          ))}
        </div>

        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--text-muted)] pt-1">
          <span>
            <strong>Synonyms:</strong> {w.synonyms.join(', ')}
          </span>
          <span>
            <strong>Antonyms:</strong> {w.antonyms.join(', ')}
          </span>
        </div>
        <div className="text-xs text-indigo-600 dark:text-indigo-400">
          <strong>Usage:</strong> {w.commonUsage}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Word of the Day Banner */}
      <section className="surface-card p-5 border-l-4 border-l-amber-500 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-semibold uppercase tracking-wider text-amber-500">
            Word of the Day
          </div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="text-xl font-bold">{wordOfTheDay.word}</h2>
            <span className="font-mono text-xs text-[var(--text-muted)]">
              {wordOfTheDay.pronunciation}
            </span>
            <button
              type="button"
              onClick={() => void speakText(wordOfTheDay.word)}
              className="p-1.5 rounded-lg surface-subtle hover:text-indigo-500"
              aria-label="Listen to Word of the Day"
            >
              <Volume2 className="w-4 h-4" />
            </button>
          </div>
          <p className="text-sm">{wordOfTheDay.meaningEnglish}</p>
          {state.preferences.easyHints && (
            <p className="text-xs text-[var(--text-muted)]">Tip: {wordOfTheDay.simpleNote}</p>
          )}
        </div>
        <button
          type="button"
          onClick={() => toggleSaveWord(wordOfTheDay)}
          className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shrink-0"
        >
          {isSaved(wordOfTheDay) ? 'Saved to Collection' : 'Save Word of the Day'}
        </button>
      </section>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'explore', label: 'Explore Words' },
            { id: 'saved', label: `My Collection (${state.savedWords.length})` },
            { id: 'flashcards', label: `Spaced Repetition (${strictDueCount} due)` },
            { id: 'match', label: 'Match the Following' },
            { id: 'quiz', label: 'Daily Vocab Quiz' },
            { id: 'lookup', label: 'AI Word Lookup' },
          ] as { id: VocabTab; label: string }[]
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setTab(t.id);
              setSearchParams({ tab: t.id });
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
              tab === t.id
                ? 'bg-indigo-600 text-white'
                : 'surface-card hover:bg-[var(--bg-subtle)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {tab === 'explore' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search word, meaning, or memory clue..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl surface-card text-sm focus:outline-none focus:border-indigo-500"
              />
            </div>
            <div className="flex gap-1.5 text-xs">
              {(['all', 'beginner', 'intermediate', 'advanced'] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setLevelFilter(lvl)}
                  className={`px-3 py-2 rounded-xl font-medium capitalize ${
                    levelFilter === lvl ? 'bg-indigo-600 text-white' : 'surface-card'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredDeck.map(renderWordCard)}
          </div>
        </div>
      )}

      {tab === 'saved' && (
        <div>
          {state.savedWords.length === 0 ? (
            <div className="surface-card p-8 text-center space-y-2">
              <p className="font-semibold">Your personal vocabulary collection is empty</p>
              <p className="text-xs text-[var(--text-muted)]">
                Save difficult words from Explore, Reading Room, or AI Lookup to review them with spaced repetition.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {state.savedWords.map(renderWordCard)}
            </div>
          )}
        </div>
      )}

      {tab === 'flashcards' && (
        <div className="max-w-xl mx-auto">
          {state.savedWords.length === 0 ? (
            <div className="surface-card p-8 text-center space-y-3">
              <p className="font-semibold">Save at least 1 word to start Flashcards</p>
              <p className="text-xs text-[var(--text-muted)]">
                Spaced repetition schedules each saved word based on how well you recall it (SM-2 algorithm).
              </p>
              <button
                type="button"
                onClick={() => setTab('explore')}
                className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
              >
                Browse Words
              </button>
            </div>
          ) : activeFlashcard ? (
            <div className="surface-card p-6 space-y-5 text-center">
              <div className="text-xs text-[var(--text-muted)] flex justify-between">
                <span>
                  Card {(cardIndex % dueCards.length) + 1} of {dueCards.length}
                </span>
                <span>
                  Interval: {activeFlashcard.intervalDays ?? 0}d · Next: {activeFlashcard.nextReviewAt ?? today}
                </span>
              </div>

              <div
                onClick={() => setFlipped((f) => !f)}
                className="surface-subtle rounded-2xl p-8 min-h-[210px] flex flex-col items-center justify-center cursor-pointer space-y-3"
              >
                <div className="flex items-center gap-2">
                  <div className="text-2xl font-bold">{activeFlashcard.word}</div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void speakText(activeFlashcard.word);
                    }}
                    className="p-1.5 rounded-lg bg-[var(--bg-surface)] hover:text-indigo-500"
                    aria-label={`Pronounce ${activeFlashcard.word}`}
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>
                <div className="font-mono text-xs text-[var(--text-muted)]">
                  {activeFlashcard.pronunciation}
                </div>
                {flipped ? (
                  <div className="space-y-2 pt-2 text-sm">
                    <p className="font-medium">{activeFlashcard.meaningEnglish}</p>
                    <p className="text-xs text-[var(--text-muted)]">{activeFlashcard.simpleNote}</p>
                    <p className="text-xs italic text-indigo-500">
                      &ldquo;{activeFlashcard.examples[0]}&rdquo;
                    </p>
                  </div>
                ) : (
                  <div className="inline-flex items-center gap-1.5 text-xs text-indigo-500 font-medium pt-2">
                    <RotateCw className="w-3.5 h-3.5" /> Tap card to reveal meaning
                  </div>
                )}
              </div>

              {flipped && (
                <div className="grid grid-cols-4 gap-2 text-xs">
                  {(
                    [
                      { q: 1, label: 'Again (1d)', cls: 'bg-rose-500/15 text-rose-500' },
                      { q: 3, label: 'Hard', cls: 'bg-amber-500/15 text-amber-500' },
                      { q: 4, label: 'Good', cls: 'bg-indigo-500/15 text-indigo-500' },
                      { q: 5, label: 'Easy', cls: 'bg-emerald-500/15 text-emerald-500' },
                    ] as const
                  ).map((btn) => (
                    <button
                      key={btn.q}
                      type="button"
                      onClick={() => {
                        reviewWordCard(activeFlashcard.id, btn.q);
                        setFlipped(false);
                        setCardIndex((i) => i + 1);
                      }}
                      className={`py-2.5 rounded-xl font-semibold ${btn.cls}`}
                    >
                      {btn.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : null}
        </div>
      )}

      {tab === 'match' && <MatchFollowingGame />}

      {tab === 'quiz' && (
        <div className="max-w-xl mx-auto surface-card p-6 space-y-4">
          {quizDone ? (
            <div className="text-center space-y-3 py-4">
              <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
              <h3 className="text-lg font-bold">
                Vocab Quiz Complete: {quizScore} / {vocabQuizItems.length}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setQuizIdx(0);
                  setQuizChoice('');
                  setQuizSubmitted(false);
                  setQuizScore(0);
                  setQuizDone(false);
                }}
                className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
              >
                Practice Again
              </button>
            </div>
          ) : (
            (() => {
              const item = vocabQuizItems[quizIdx];
              return (
                <div className="space-y-4">
                  <div className="text-xs text-[var(--text-muted)]">
                    Question {quizIdx + 1} of {vocabQuizItems.length}
                  </div>
                  <div className="text-base font-semibold">
                    What is the meaning of <span className="text-indigo-500">&ldquo;{item.word.word}&rdquo;</span>?
                  </div>
                  <div className="space-y-2">
                    {item.options.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        disabled={quizSubmitted}
                        onClick={() => setQuizChoice(opt)}
                        className={`w-full text-left px-4 py-3 rounded-xl text-xs font-medium ${
                          quizSubmitted && opt === item.answer
                            ? 'bg-emerald-500/15 border border-emerald-500'
                            : quizSubmitted && opt === quizChoice
                            ? 'bg-rose-500/15 border border-rose-500'
                            : quizChoice === opt
                            ? 'bg-indigo-600 text-white'
                            : 'surface-subtle'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                  <div className="flex justify-end">
                    {!quizSubmitted ? (
                      <button
                        type="button"
                        disabled={!quizChoice}
                        onClick={() => {
                          if (quizChoice === item.answer) setQuizScore((s) => s + 1);
                          setQuizSubmitted(true);
                        }}
                        className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold disabled:opacity-50"
                      >
                        Check
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          if (quizIdx + 1 >= vocabQuizItems.length) {
                            setQuizDone(true);
                            recordQuizAttempt({
                              id: `vq-${Date.now()}`,
                              date: new Date().toISOString(),
                              topic: 'vocabulary',
                              level: state.preferences.level,
                              score: quizScore,
                              total: vocabQuizItems.length,
                              missedTopics: [],
                            });
                          } else {
                            setQuizIdx((i) => i + 1);
                            setQuizChoice('');
                            setQuizSubmitted(false);
                          }
                        }}
                        className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
                      >
                        {quizIdx + 1 >= vocabQuizItems.length ? 'Finish' : 'Next'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })()
          )}
        </div>
      )}

      {tab === 'lookup' && (
        <div className="max-w-2xl mx-auto space-y-4">
          <form onSubmit={(e) => void handleLookup(e)} className="surface-card p-4 flex gap-2">
            <input
              type="text"
              value={lookupInput}
              onChange={(e) => setLookupInput(e.target.value)}
              placeholder="Enter any English word (e.g., meticulous, candid, negotiate)..."
              className="flex-1 px-3.5 py-2 rounded-xl border border-[var(--border-default)] bg-transparent text-sm focus:outline-none focus:border-indigo-500"
            />
            <button
              type="submit"
              disabled={lookupLoading}
              className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              {lookupLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              Explain Word
            </button>
          </form>
          {lookupError && (
            <div className="text-xs p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300">
              {lookupError}
            </div>
          )}
          {lookupResult && renderWordCard(lookupResult)}
        </div>
      )}
    </div>
  );
};

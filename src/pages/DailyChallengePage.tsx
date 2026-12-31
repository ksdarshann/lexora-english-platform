import React, { useMemo, useState } from 'react';
import { CalendarCheck, CheckCircle2, Flame, Mic, PenLine, Sparkles } from 'lucide-react';
import { SPEAKING_SCENARIOS } from '../data/curriculumData';
import { useApp } from '../context/AppContext';
import { analyzeWritingOffline, getDailyChallengeBundle } from '../services/offlineCoach';
import { getTodayISO } from '../services/storageService';

export const DailyChallengePage: React.FC = () => {
  const { state, updateDailyChallenge, recordQuizAttempt } = useApp();
  const today = getTodayISO();
  const bundle = useMemo(() => getDailyChallengeBundle(today), [today]);
  const record = state.dailyChallenges[today] ?? {
    date: today,
    vocabDone: false,
    vocabScore: 0,
    grammarDone: false,
    grammarScore: 0,
    writingDone: false,
    speakingDone: false,
  };

  // Vocab 5-question state
  const [vocabAnswers, setVocabAnswers] = useState<Record<string, string>>({});
  // Grammar 5-question state
  const [grammarAnswers, setGrammarAnswers] = useState<Record<string, string>>({});
  // Writing 1-exercise state
  const [writingText, setWritingText] = useState('');
  const [writingFeedback, setWritingFeedback] = useState<string | null>(null);
  // Speaking 1-exercise state
  const [speakingText, setSpeakingText] = useState('');

  const speakingScenario =
    SPEAKING_SCENARIOS.find((s) => s.id === bundle.speakingScenarioId) ?? SPEAKING_SCENARIOS[0];

  const completedParts = [
    record.vocabDone,
    record.grammarDone,
    record.writingDone,
    record.speakingDone,
  ].filter(Boolean).length;

  const submitVocabSection = () => {
    const score = bundle.vocabQuestions.filter(
      (q) => vocabAnswers[q.id] === q.answer
    ).length;
    updateDailyChallenge({ vocabDone: true, vocabScore: score });
    recordQuizAttempt({
      id: `dc-vocab-${today}`,
      date: new Date().toISOString(),
      topic: 'daily-vocab',
      level: state.preferences.level,
      score,
      total: 5,
      missedTopics: [],
    });
  };

  const submitGrammarSection = () => {
    let score = 0;
    const missed: string[] = [];
    for (const q of bundle.grammarQuestions) {
      const userVal = (grammarAnswers[q.id] ?? '').trim().toLowerCase();
      if (userVal === q.answer.toLowerCase()) {
        score += 1;
      } else {
        missed.push(q.topic);
      }
    }
    updateDailyChallenge({ grammarDone: true, grammarScore: score });
    recordQuizAttempt({
      id: `dc-gram-${today}`,
      date: new Date().toISOString(),
      topic: 'daily-grammar',
      level: state.preferences.level,
      score,
      total: 5,
      missedTopics: missed,
    });
  };

  const submitWritingSection = () => {
    if (writingText.trim().length < 15) return;
    const analysis = analyzeWritingOffline(
      writingText.trim(),
      'casual',
      state.preferences.hindiSupport
    );
    setWritingFeedback(`${analysis.summary} Polished: "${analysis.correctedText}"`);
    updateDailyChallenge({ writingDone: true });
  };

  const submitSpeakingSection = () => {
    if (speakingText.trim().length < 10) return;
    updateDailyChallenge({ speakingDone: true });
  };

  return (
    <div className="space-y-6">
      {/* Banner */}
      <section className="surface-card p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-indigo-500">
            <CalendarCheck className="w-4 h-4" /> Daily Challenge · {today}
          </div>
          <h2 className="text-xl font-bold">5 Vocab · 5 Grammar · 1 Writing · 1 Speaking</h2>
          <p className="text-xs text-[var(--text-muted)]">
            Complete all 4 sections to build your daily learning streak ({completedParts}/4 finished).
          </p>
        </div>
        <div className="flex items-center gap-2 px-4 py-2 rounded-xl surface-subtle text-sm font-bold text-amber-500">
          <Flame className="w-4 h-4" /> {state.currentStreak} Day Streak
        </div>
      </section>

      {/* Section 1: 5 Vocabulary Questions */}
      <section className="surface-card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-base">1. Vocabulary (5 Questions)</h3>
          {record.vocabDone && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-500">
              <CheckCircle2 className="w-4 h-4" /> Done ({record.vocabScore}/5)
            </span>
          )}
        </div>
        <div className="space-y-4">
          {bundle.vocabQuestions.map((vq, idx) => (
            <div key={vq.id} className="surface-subtle rounded-xl p-4 space-y-2 text-xs">
              <div className="font-semibold text-sm">
                {idx + 1}. Choose the meaning of &ldquo;{vq.word.word}&rdquo;:
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {vq.options.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    disabled={record.vocabDone}
                    onClick={() => setVocabAnswers((p) => ({ ...p, [vq.id]: opt }))}
                    className={`text-left px-3 py-2 rounded-xl font-medium ${
                      record.vocabDone && opt === vq.answer
                        ? 'bg-emerald-500/15 border border-emerald-500'
                        : vocabAnswers[vq.id] === opt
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
        </div>
        {!record.vocabDone && (
          <button
            type="button"
            disabled={Object.keys(vocabAnswers).length < 5}
            onClick={submitVocabSection}
            className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold disabled:opacity-50"
          >
            Submit Vocabulary (5/5 answered)
          </button>
        )}
      </section>

      {/* Section 2: 5 Grammar Questions */}
      <section className="surface-card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-base">2. Grammar (5 Questions)</h3>
          {record.grammarDone && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-500">
              <CheckCircle2 className="w-4 h-4" /> Done ({record.grammarScore}/5)
            </span>
          )}
        </div>
        <div className="space-y-4">
          {bundle.grammarQuestions.map((gq, idx) => (
            <div key={`${gq.id}-${idx}`} className="surface-subtle rounded-xl p-4 space-y-2 text-xs">
              <div className="font-semibold text-sm">
                {idx + 1}. {gq.prompt}
              </div>
              {gq.type === 'mcq' && gq.options ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {gq.options.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      disabled={record.grammarDone}
                      onClick={() => setGrammarAnswers((p) => ({ ...p, [gq.id]: opt }))}
                      className={`text-left px-3 py-2 rounded-xl font-medium ${
                        record.grammarDone && opt === gq.answer
                          ? 'bg-emerald-500/15 border border-emerald-500'
                          : grammarAnswers[gq.id] === opt
                          ? 'bg-indigo-600 text-white'
                          : 'bg-[var(--bg-surface)] border border-[var(--border-default)]'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              ) : (
                <input
                  type="text"
                  disabled={record.grammarDone}
                  value={grammarAnswers[gq.id] ?? ''}
                  onChange={(e) => setGrammarAnswers((p) => ({ ...p, [gq.id]: e.target.value }))}
                  placeholder="Type your answer..."
                  className="w-full px-3 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-default)]"
                />
              )}
              {record.grammarDone && (
                <div className="text-[var(--text-muted)]">
                  Answer: <strong>{gq.answer}</strong> — {gq.explanation}
                </div>
              )}
            </div>
          ))}
        </div>
        {!record.grammarDone && (
          <button
            type="button"
            disabled={Object.keys(grammarAnswers).length < bundle.grammarQuestions.length}
            onClick={submitGrammarSection}
            className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold disabled:opacity-50"
          >
            Submit Grammar Section
          </button>
        )}
      </section>

      {/* Section 3 & 4: 1 Writing + 1 Speaking Exercise */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <section className="surface-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm flex items-center gap-1.5">
              <PenLine className="w-4 h-4 text-indigo-500" /> 3. Writing Exercise
            </h3>
            {record.writingDone && <CheckCircle2 className="w-4 h-4 text-emerald-500" />}
          </div>
          <p className="text-xs text-[var(--text-muted)]">{bundle.writingPrompt}</p>
          <textarea
            rows={4}
            disabled={record.writingDone}
            value={writingText}
            onChange={(e) => setWritingText(e.target.value)}
            placeholder="Write 2-3 clear sentences..."
            className="w-full p-3 rounded-xl border border-[var(--border-default)] bg-transparent text-xs"
          />
          {writingFeedback && (
            <div className="surface-subtle rounded-xl p-3 text-xs">{writingFeedback}</div>
          )}
          {!record.writingDone && (
            <button
              type="button"
              disabled={writingText.trim().length < 15}
              onClick={submitWritingSection}
              className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold disabled:opacity-50"
            >
              Complete Writing Exercise
            </button>
          )}
        </section>

        <section className="surface-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm flex items-center gap-1.5">
              <Mic className="w-4 h-4 text-indigo-500" /> 4. Speaking Prompt
            </h3>
            {record.speakingDone && <CheckCircle2 className="w-4 h-4 text-emerald-500" />}
          </div>
          <div className="surface-subtle rounded-xl p-3 text-xs space-y-1">
            <div className="font-semibold flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-amber-500" /> {speakingScenario.title}
            </div>
            <p>{speakingScenario.starterPrompt}</p>
          </div>
          <textarea
            rows={3}
            disabled={record.speakingDone}
            value={speakingText}
            onChange={(e) => setSpeakingText(e.target.value)}
            placeholder="Speak aloud first, then type a 1-2 sentence response to log completion..."
            className="w-full p-3 rounded-xl border border-[var(--border-default)] bg-transparent text-xs"
          />
          {!record.speakingDone && (
            <button
              type="button"
              disabled={speakingText.trim().length < 10}
              onClick={submitSpeakingSection}
              className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold disabled:opacity-50"
            >
              Mark Speaking Done
            </button>
          )}
        </section>
      </div>
    </div>
  );
};

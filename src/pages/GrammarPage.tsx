import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  Loader2,
  RotateCcw,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { GRAMMAR_QUESTIONS, GRAMMAR_TOPICS } from '../data/grammarData';
import { useApp } from '../context/AppContext';
import { generateGrammarQuestionsWithAI } from '../services/aiService';
import type { GrammarQuestion, GrammarTopicId, LearningLevel } from '../types';

export const GrammarPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const initialTopic = (searchParams.get('topic') as GrammarTopicId) || 'tenses';
  const { state, recordQuizAttempt } = useApp();

  const [selectedTopic, setSelectedTopic] = useState<GrammarTopicId>(
    GRAMMAR_TOPICS.some((t) => t.id === initialTopic) ? initialTopic : 'tenses'
  );

  useEffect(() => {
    const param = searchParams.get('topic') as GrammarTopicId | null;
    if (param && GRAMMAR_TOPICS.some((t) => t.id === param)) {
      setSelectedTopic(param);
    }
  }, [searchParams]);
  const [levelFilter, setLevelFilter] = useState<LearningLevel | 'all'>(state.preferences.level);
  const [customAIQuestions, setCustomAIQuestions] = useState<GrammarQuestion[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  // Quiz State
  const [quizIndex, setQuizIndex] = useState(0);
  const [selectedAnswer, setSelectedAnswer] = useState('');
  const [blankInput, setBlankInput] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [score, setScore] = useState(0);
  const [missedIds, setMissedIds] = useState<string[]>([]);
  const [quizFinished, setQuizFinished] = useState(false);
  const [validationMsg, setValidationMsg] = useState<string | null>(null);

  const topicMeta = useMemo(
    () => GRAMMAR_TOPICS.find((t) => t.id === selectedTopic) ?? GRAMMAR_TOPICS[0],
    [selectedTopic]
  );

  const questions = useMemo(() => {
    if (customAIQuestions.length > 0) return customAIQuestions;
    const byTopic = GRAMMAR_QUESTIONS.filter((q) => q.topic === selectedTopic);
    const filtered =
      levelFilter === 'all' ? byTopic : byTopic.filter((q) => q.level === levelFilter);
    return filtered.length > 0 ? filtered : byTopic;
  }, [selectedTopic, levelFilter, customAIQuestions]);

  const resetQuiz = () => {
    setQuizIndex(0);
    setSelectedAnswer('');
    setBlankInput('');
    setSubmitted(false);
    setScore(0);
    setMissedIds([]);
    setQuizFinished(false);
    setValidationMsg(null);
  };

  useEffect(() => {
    setCustomAIQuestions([]);
    resetQuiz();
  }, [selectedTopic, levelFilter]);

  const currentQ = questions[quizIndex];

  const handleSubmitAnswer = () => {
    if (!currentQ) return;
    const userVal = (currentQ.type === 'mcq' ? selectedAnswer : blankInput).trim();
    if (!userVal) {
      setValidationMsg('Please choose or type an answer before checking.');
      return;
    }
    setValidationMsg(null);
    const isCorrect = userVal.toLowerCase() === currentQ.answer.toLowerCase();
    if (isCorrect) {
      setScore((s) => s + 1);
    } else {
      setMissedIds((prev) => [...prev, currentQ.id]);
    }
    setSubmitted(true);
  };

  const handleNextQuestion = () => {
    if (quizIndex + 1 >= questions.length) {
      setQuizFinished(true);
      recordQuizAttempt({
        id: `quiz-${Date.now()}`,
        date: new Date().toISOString(),
        topic: selectedTopic,
        level: levelFilter === 'all' ? state.preferences.level : levelFilter,
        score,
        total: questions.length,
        missedTopics: missedIds.length > 0 ? [selectedTopic] : [],
      });
    } else {
      setQuizIndex((i) => i + 1);
      setSelectedAnswer('');
      setBlankInput('');
      setSubmitted(false);
      setValidationMsg(null);
    }
  };

  const handleGenerateAI = async () => {
    setIsGenerating(true);
    setAiError(null);
    try {
      const targetLevel = levelFilter === 'all' ? state.preferences.level : levelFilter;
      const generated = await generateGrammarQuestionsWithAI({
        topic: selectedTopic,
        level: targetLevel,
        count: 4,
      });
      if (generated.length === 0) {
        throw new Error('No questions returned.');
      }
      setCustomAIQuestions(generated);
      resetQuiz();
    } catch (err) {
      setAiError(
        err instanceof Error
          ? err.message
          : 'Could not generate AI questions right now. Built-in quiz remains available.'
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const userAnswerValue = currentQ
    ? (currentQ.type === 'mcq' ? selectedAnswer : blankInput).trim()
    : '';
  const isCurrentCorrect =
    submitted && currentQ && userAnswerValue.toLowerCase() === currentQ.answer.toLowerCase();

  return (
    <div className="space-y-6">
      {/* Topic Selector */}
      <div className="surface-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">Grammar Lessons &amp; Interactive Practice</h2>
            <p className="text-xs text-[var(--text-muted)]">
              9 essential topics with Beginner, Intermediate &amp; Advanced quizzes.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5 text-xs">
            {(['all', 'beginner', 'intermediate', 'advanced'] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setLevelFilter(lvl)}
                className={`px-3 py-1.5 rounded-xl font-medium capitalize transition-colors ${
                  levelFilter === lvl
                    ? 'bg-indigo-600 text-white'
                    : 'surface-subtle text-[var(--text-muted)]'
                }`}
              >
                {lvl === 'all' ? 'All Levels' : lvl}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {GRAMMAR_TOPICS.map((topic) => {
            const completed = state.completedLessons.includes(topic.id);
            return (
              <button
                key={topic.id}
                type="button"
                onClick={() => setSelectedTopic(topic.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors inline-flex items-center gap-1.5 ${
                  selectedTopic === topic.id
                    ? 'bg-indigo-600 text-white'
                    : 'surface-subtle hover:border-indigo-500/40'
                }`}
              >
                <span>{topic.title}</span>
                {completed && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Lesson Card + Interactive Quiz Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
        {/* Lesson Guide */}
        <div className="lg:col-span-2 surface-card p-5 space-y-4">
          <div>
            <h3 className="text-base font-bold">{topicMeta.title}</h3>
            <p className="text-xs text-[var(--text-muted)] mt-1">{topicMeta.shortDescription}</p>
          </div>

          <div className="space-y-2">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Key Rules
            </h4>
            <ul className="space-y-2 text-xs leading-relaxed">
              {topicMeta.keyRules.map((rule) => (
                <li key={rule} className="surface-subtle rounded-xl p-2.5">
                  {rule}
                </li>
              ))}
            </ul>
          </div>

          {state.preferences.hindiSupport && (
            <div className="rounded-xl p-3 bg-indigo-500/10 border border-indigo-500/20 text-xs space-y-1">
              <div className="font-semibold text-indigo-600 dark:text-indigo-400">Hindi Tip</div>
              <p>{topicMeta.hindiTip}</p>
            </div>
          )}

          <div className="space-y-2">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Examples
            </h4>
            {topicMeta.examples.map((ex, i) => (
              <div key={i} className="surface-subtle rounded-xl p-3 text-xs space-y-1">
                {ex.incorrect && (
                  <div className="text-rose-500 line-through">{ex.incorrect}</div>
                )}
                <div className="text-emerald-600 dark:text-emerald-400 font-medium">
                  {ex.correct}
                </div>
                <div className="text-[var(--text-muted)]">{ex.note}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Interactive Quiz */}
        <div className="lg:col-span-3 surface-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold">
                Practice Quiz {customAIQuestions.length > 0 ? '(AI Generated)' : ''}
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                Question {Math.min(quizIndex + 1, questions.length)} of {questions.length} · Score: {score}
              </p>
            </div>
            <button
              type="button"
              disabled={isGenerating}
              onClick={() => void handleGenerateAI()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--border-default)] hover:bg-[var(--bg-subtle)] text-xs font-semibold disabled:opacity-50"
            >
              {isGenerating ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
              )}
              New AI Questions
            </button>
          </div>

          {aiError && (
            <div className="text-xs p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300">
              {aiError}
            </div>
          )}

          {quizFinished ? (
            <div className="surface-subtle rounded-2xl p-6 text-center space-y-4">
              <div className="text-3xl font-bold text-indigo-600 dark:text-indigo-400">
                {score} / {questions.length}
              </div>
              <div className="space-y-1">
                <h4 className="font-semibold text-base">
                  {score === questions.length
                    ? 'Perfect Score!'
                    : score >= Math.ceil(questions.length * 0.6)
                    ? 'Great Effort!'
                    : 'Good Practice—Keep Going!'}
                </h4>
                <p className="text-xs text-[var(--text-muted)]">
                  Your result and any missed questions have been saved to your dashboard and weakness tracker.
                </p>
              </div>
              <button
                type="button"
                onClick={resetQuiz}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold"
              >
                <RotateCcw className="w-4 h-4" /> Retry Quiz
              </button>
            </div>
          ) : currentQ ? (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-xs">
                <span className="px-2 py-0.5 rounded-full surface-subtle capitalize font-medium">
                  {currentQ.level}
                </span>
                <span className="px-2 py-0.5 rounded-full surface-subtle font-medium">
                  {currentQ.type === 'mcq' ? 'Multiple Choice' : 'Fill in the Blank'}
                </span>
              </div>

              <div className="text-base font-medium leading-relaxed">{currentQ.prompt}</div>

              {currentQ.type === 'mcq' && currentQ.options ? (
                <div className="space-y-2">
                  {currentQ.options.map((opt) => {
                    const isSelected = selectedAnswer === opt;
                    const isAnswer = opt.toLowerCase() === currentQ.answer.toLowerCase();
                    let style = 'surface-subtle hover:border-indigo-500/50';
                    if (submitted) {
                      if (isAnswer) style = 'bg-emerald-500/15 border border-emerald-500 text-emerald-700 dark:text-emerald-300';
                      else if (isSelected) style = 'bg-rose-500/15 border border-rose-500 text-rose-700 dark:text-rose-300';
                    } else if (isSelected) {
                      style = 'bg-indigo-600 text-white border border-indigo-600';
                    }
                    return (
                      <button
                        key={opt}
                        type="button"
                        disabled={submitted}
                        onClick={() => {
                          setSelectedAnswer(opt);
                          setValidationMsg(null);
                        }}
                        className={`w-full text-left px-4 py-3 rounded-xl text-sm font-medium transition-colors ${style}`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <input
                  type="text"
                  disabled={submitted}
                  value={blankInput}
                  onChange={(e) => {
                    setBlankInput(e.target.value);
                    setValidationMsg(null);
                  }}
                  placeholder="Type your answer here..."
                  className="w-full px-4 py-3 rounded-xl bg-transparent border border-[var(--border-default)] text-sm focus:outline-none focus:border-indigo-500"
                />
              )}

              {validationMsg && <p className="text-xs text-rose-500">{validationMsg}</p>}

              {submitted && (
                <div
                  className={`p-4 rounded-xl border text-xs space-y-1.5 ${
                    isCurrentCorrect
                      ? 'bg-emerald-500/10 border-emerald-500/30'
                      : 'bg-rose-500/10 border-rose-500/30'
                  }`}
                >
                  <div className="font-semibold flex items-center gap-1.5 text-sm">
                    {isCurrentCorrect ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-emerald-500" /> Correct!
                      </>
                    ) : (
                      <>
                        <XCircle className="w-4 h-4 text-rose-500" /> Correct answer:{' '}
                        <span className="underline">{currentQ.answer}</span>
                      </>
                    )}
                  </div>
                  <p>{currentQ.explanation}</p>
                  {state.preferences.hindiSupport && (
                    <p className="text-[var(--text-muted)]">Hindi: {currentQ.explanationHindi}</p>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2">
                {!submitted ? (
                  <button
                    type="button"
                    onClick={handleSubmitAnswer}
                    className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold"
                  >
                    Check Answer
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleNextQuestion}
                    className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold"
                  >
                    {quizIndex + 1 >= questions.length ? 'Finish Quiz' : 'Next Question'}
                  </button>
                )}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};

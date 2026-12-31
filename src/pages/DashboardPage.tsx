import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BookMarked,
  CalendarCheck,
  Clock,
  Flame,
  GraduationCap,
  PenLine,
  Sparkles,
  Target,
  Zap,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../context/AppContext';
import { buildPersonalLearningPlan, computeWeaknessInsights } from '../services/offlineCoach';
import { addDaysISO, getTodayISO } from '../services/storageService';

export const DashboardPage: React.FC = () => {
  const { state } = useApp();
  const today = getTodayISO();

  const todayMinutes = state.activityByDate[today]?.minutes ?? 0;
  const goalPct = Math.min(
    100,
    Math.round((todayMinutes / Math.max(1, state.preferences.dailyGoalMinutes)) * 100)
  );

  const grammarStats = useMemo(() => {
    if (state.quizHistory.length === 0) return { avgPct: null as number | null, totalQuizzes: 0 };
    const totals = state.quizHistory.reduce(
      (acc, q) => ({ score: acc.score + q.score, total: acc.total + q.total }),
      { score: 0, total: 0 }
    );
    return {
      avgPct: totals.total > 0 ? Math.round((totals.score / totals.total) * 100) : 0,
      totalQuizzes: state.quizHistory.length,
    };
  }, [state.quizHistory]);

  const weeklyChartData = useMemo(() => {
    const days: { label: string; minutes: number; xp: number }[] = [];
    for (let offset = -6; offset <= 0; offset++) {
      const iso = addDaysISO(today, offset);
      const dt = new Date(`${iso}T12:00:00`);
      const label = dt.toLocaleDateString('en-US', { weekday: 'short' });
      const log = state.activityByDate[iso];
      days.push({
        label,
        minutes: log?.minutes ?? 0,
        xp: log?.xp ?? 0,
      });
    }
    return days;
  }, [state.activityByDate, today]);

  const topicAccuracyData = useMemo(() => {
    const map = new Map<string, { score: number; total: number }>();
    for (const attempt of state.quizHistory) {
      const prev = map.get(attempt.topic) ?? { score: 0, total: 0 };
      map.set(attempt.topic, {
        score: prev.score + attempt.score,
        total: prev.total + attempt.total,
      });
    }
    return Array.from(map.entries()).map(([topic, val]) => ({
      topic: topic.replace(/-/g, ' ').slice(0, 14),
      accuracy: Math.round((val.score / Math.max(1, val.total)) * 100),
    }));
  }, [state.quizHistory]);

  const weaknesses = useMemo(() => computeWeaknessInsights(state), [state]);
  const personalPlan = useMemo(() => buildPersonalLearningPlan(state), [state]);
  const todayChallenge = state.dailyChallenges[today];
  const challengeStepsDone = todayChallenge
    ? [
        todayChallenge.vocabDone,
        todayChallenge.grammarDone,
        todayChallenge.writingDone,
        todayChallenge.speakingDone,
      ].filter(Boolean).length
    : 0;

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <section className="surface-card p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-semibold px-2.5 py-1 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
            <Sparkles className="w-3.5 h-3.5" />
            <span className="capitalize">{state.preferences.level} Track</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight">
            Welcome back, {state.preferences.userName || 'Learner'}
          </h2>
          <p className="text-sm text-[var(--text-muted)]">
            Today&apos;s goal: {todayMinutes} / {state.preferences.dailyGoalMinutes} minutes ({goalPct}%)
          </p>
          <div className="w-full max-w-xs h-2 rounded-full bg-[var(--bg-subtle)] overflow-hidden mt-2">
            <div
              className="h-full bg-indigo-600 rounded-full transition-all duration-300"
              style={{ width: `${goalPct}%` }}
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Link
            to="/smart-tools?tab=quick-practice"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition-colors"
          >
            <Zap className="w-4 h-4" />
            5-Min Quick Practice
          </Link>
          <Link
            to="/daily-challenge"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[var(--border-default)] hover:bg-[var(--bg-subtle)] text-sm font-semibold transition-colors"
          >
            <CalendarCheck className="w-4 h-4 text-emerald-500" />
            Daily Challenge ({challengeStepsDone}/4)
          </Link>
        </div>
      </section>

      {/* KPI Metrics Grid */}
      <section className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
        <div className="surface-card p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Daily Streak</span>
            <Flame className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-bold">{state.currentStreak} days</div>
          <div className="text-[11px] text-[var(--text-muted)]">Best: {state.longestStreak} days</div>
        </div>

        <div className="surface-card p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Learning Time</span>
            <Clock className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="text-2xl font-bold">{state.totalMinutes} min</div>
          <div className="text-[11px] text-[var(--text-muted)]">{todayMinutes} min today</div>
        </div>

        <div className="surface-card p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Saved Vocab</span>
            <BookMarked className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-bold">{state.savedWords.length}</div>
          <div className="text-[11px] text-[var(--text-muted)]">Personal collection</div>
        </div>

        <div className="surface-card p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Grammar Score</span>
            <GraduationCap className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="text-2xl font-bold">
            {grammarStats.avgPct === null ? '—' : `${grammarStats.avgPct}%`}
          </div>
          <div className="text-[11px] text-[var(--text-muted)]">
            {grammarStats.totalQuizzes} quiz(zes) taken
          </div>
        </div>

        <div className="surface-card p-4 space-y-1 col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Writing Checks</span>
            <PenLine className="w-4 h-4 text-rose-500" />
          </div>
          <div className="text-2xl font-bold">{state.writingHistory.length}</div>
          <div className="text-[11px] text-[var(--text-muted)]">
            {state.journalEntries.length} journal entries
          </div>
        </div>
      </section>

      {/* Charts Row */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
        <div className="surface-card p-5 space-y-3 min-w-0">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-semibold text-base">Weekly Learning Activity</h3>
              <p className="text-xs text-[var(--text-muted)]">Minutes practiced over the past 7 days</p>
            </div>
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full surface-subtle">
              {state.xp} Total XP
            </span>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklyChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis dataKey="label" tick={{ fontSize: 12 }} stroke="#94a3b8" />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} stroke="#94a3b8" />
                <Tooltip
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid var(--border-default)',
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--text-primary)',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="minutes" name="Minutes" fill="#4f46e5" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="surface-card p-5 space-y-3 min-w-0">
          <div>
            <h3 className="font-semibold text-base">Grammar Performance by Topic</h3>
            <p className="text-xs text-[var(--text-muted)]">Real accuracy calculated from your quiz attempts</p>
          </div>
          {topicAccuracyData.length === 0 ? (
            <div className="h-56 flex flex-col items-center justify-center text-center surface-subtle rounded-xl p-6 space-y-3">
              <GraduationCap className="w-8 h-8 text-indigo-500" />
              <div className="space-y-1">
                <p className="text-sm font-medium">No quiz results recorded yet</p>
                <p className="text-xs text-[var(--text-muted)]">
                  Complete any grammar quiz to see your real topic-by-topic accuracy chart.
                </p>
              </div>
              <Link
                to="/grammar"
                className="px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
              >
                Take First Grammar Quiz
              </Link>
            </div>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topicAccuracyData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                  <XAxis dataKey="topic" tick={{ fontSize: 11 }} stroke="#94a3b8" />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} stroke="#94a3b8" />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid var(--border-default)',
                      backgroundColor: 'var(--bg-surface)',
                      color: 'var(--text-primary)',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="accuracy" name="Accuracy %" fill="#10b981" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </section>

      {/* Personal Learning Plan & Weakness Detection */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
        <div className="surface-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Target className="w-5 h-5 text-indigo-500" />
              <h3 className="font-semibold text-base">Personal Learning Plan</h3>
            </div>
            <span className="text-xs text-[var(--text-muted)]">Adaptive to your progress</span>
          </div>
          <div className="space-y-2.5">
            {personalPlan.map((item) => (
              <Link
                key={item.step}
                to={item.path}
                className="flex items-center justify-between gap-3 p-3.5 rounded-xl surface-subtle hover:border-indigo-500/50 transition-colors"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-indigo-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                      {item.step}
                    </span>
                    <span className="text-sm font-semibold truncate">{item.title}</span>
                  </div>
                  <p className="text-xs text-[var(--text-muted)] pl-7">{item.reason}</p>
                </div>
                <div className="flex items-center gap-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400 shrink-0">
                  <span>{item.duration}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </div>
              </Link>
            ))}
          </div>
        </div>

        <div className="surface-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-rose-500" />
              <h3 className="font-semibold text-base">Weakness Detection</h3>
            </div>
            <Link to="/smart-tools?tab=weaknesses" className="text-xs text-indigo-600 dark:text-indigo-400 font-medium">
              Full Report
            </Link>
          </div>

          {weaknesses.length === 0 ? (
            <div className="surface-subtle rounded-xl p-5 text-center space-y-2">
              <p className="text-sm font-medium">No recurring mistakes detected yet</p>
              <p className="text-xs text-[var(--text-muted)]">
                As you complete grammar quizzes and writing checks, Lexora tracks your missed patterns here automatically.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {weaknesses.slice(0, 4).map((w) => (
                <Link
                  key={w.topic}
                  to={w.recommendedPath}
                  className="block p-3.5 rounded-xl surface-subtle hover:border-rose-500/40 transition-colors"
                >
                  <div className="flex items-center justify-between text-sm font-semibold">
                    <span>{w.label}</span>
                    <span className="text-xs text-rose-500">{w.mistakes} error(s)</span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-xs text-[var(--text-muted)]">
                    <span>Accuracy: {w.accuracy}%</span>
                    <span className="text-indigo-600 dark:text-indigo-400 font-medium">Practice now →</span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};

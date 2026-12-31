import type {
  DailyChallengeRecord,
  JournalEntry,
  QuizAttempt,
  UserPreferences,
  UserProgressState,
  VocabWord,
  WritingFeedback,
} from '../types';

export const STORAGE_KEY = 'lexora_learning_state_v1';
const CURRENT_VERSION = 1;

export function getTodayISO(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDaysISO(baseISO: string, days: number): string {
  const [y, m, d] = baseISO.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  const year = dt.getFullYear();
  const month = String(dt.getMonth() + 1).padStart(2, '0');
  const day = String(dt.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function createInitialState(): UserProgressState {
  return {
    version: CURRENT_VERSION,
    preferences: {
      level: 'intermediate',
      dailyGoalMinutes: 20,
      easyHints: true,
      nativeLanguage: 'none',
      theme: 'system',
      userName: 'Learner',
    },
    totalMinutes: 0,
    xp: 0,
    currentStreak: 0,
    longestStreak: 0,
    streakFreezes: 1,
    frozenDates: [],
    lastActiveDate: null,
    activityByDate: {},
    savedWords: [],
    completedLessons: [],
    quizHistory: [],
    writingHistory: [],
    journalEntries: [],
    dailyChallenges: {},
    tutorHistory: [],
    weaknesses: {},
  };
}

export function loadProgressState(): UserProgressState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as Partial<UserProgressState>;
    const initial = createInitialState();
    return {
      ...initial,
      ...parsed,
      preferences: {
        ...initial.preferences,
        ...(parsed.preferences ?? {}),
      },
      activityByDate: parsed.activityByDate ?? {},
      streakFreezes: typeof parsed.streakFreezes === 'number' ? parsed.streakFreezes : initial.streakFreezes,
      frozenDates: Array.isArray(parsed.frozenDates) ? parsed.frozenDates : [],
      savedWords: Array.isArray(parsed.savedWords) ? parsed.savedWords : [],
      completedLessons: Array.isArray(parsed.completedLessons) ? parsed.completedLessons : [],
      quizHistory: Array.isArray(parsed.quizHistory) ? parsed.quizHistory : [],
      writingHistory: Array.isArray(parsed.writingHistory) ? parsed.writingHistory : [],
      journalEntries: Array.isArray(parsed.journalEntries) ? parsed.journalEntries : [],
      dailyChallenges: parsed.dailyChallenges ?? {},
      tutorHistory: Array.isArray(parsed.tutorHistory) ? parsed.tutorHistory : [],
      weaknesses: parsed.weaknesses ?? {},
    };
  } catch {
    return createInitialState();
  }
}

export function saveProgressState(state: UserProgressState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function recalculateStreak(
  state: UserProgressState,
  activeDateISO: string
): Pick<
  UserProgressState,
  'currentStreak' | 'longestStreak' | 'lastActiveDate' | 'streakFreezes' | 'frozenDates'
> {
  if (!state.lastActiveDate) {
    return {
      currentStreak: 1,
      longestStreak: Math.max(1, state.longestStreak),
      lastActiveDate: activeDateISO,
      streakFreezes: state.streakFreezes,
      frozenDates: state.frozenDates,
    };
  }
  if (state.lastActiveDate === activeDateISO) {
    const streak = Math.max(1, state.currentStreak);
    return {
      currentStreak: streak,
      longestStreak: Math.max(streak, state.longestStreak),
      lastActiveDate: activeDateISO,
      streakFreezes: state.streakFreezes,
      frozenDates: state.frozenDates,
    };
  }

  const yesterday = addDaysISO(activeDateISO, -1);
  const twoDaysAgo = addDaysISO(activeDateISO, -2);
  let nextStreak = 1;
  let nextFreezes = state.streakFreezes;
  let nextFrozenDates = state.frozenDates;

  if (state.lastActiveDate === yesterday) {
    nextStreak = state.currentStreak + 1;
    if (nextStreak % 7 === 0 && nextFreezes < 3) {
      nextFreezes += 1;
    }
  } else if (state.lastActiveDate === twoDaysAgo && state.streakFreezes > 0) {
    // Automatically spend 1 Streak Freeze to protect a 1-day gap
    nextStreak = state.currentStreak + 1;
    nextFreezes = Math.max(0, state.streakFreezes - 1);
    nextFrozenDates = [...state.frozenDates, yesterday].slice(-30);
  }

  return {
    currentStreak: nextStreak,
    longestStreak: Math.max(nextStreak, state.longestStreak),
    lastActiveDate: activeDateISO,
    streakFreezes: nextFreezes,
    frozenDates: nextFrozenDates,
  };
}

export function getTodayChecklist(
  state: UserProgressState,
  todayISO: string = getTodayISO()
): {
  id: string;
  title: string;
  subtitle: string;
  done: boolean;
  path: string;
}[] {
  const todayMinutes = state.activityByDate[todayISO]?.minutes ?? 0;
  const targetMinutes = Math.min(10, state.preferences.dailyGoalMinutes);
  const quizToday = state.quizHistory.some((q) => q.date.slice(0, 10) === todayISO);
  const reviewedWordToday = state.savedWords.some((w) => w.lastReviewedAt === todayISO);
  const wroteToday =
    state.writingHistory.some((w) => w.date.slice(0, 10) === todayISO) ||
    state.journalEntries.some((j) => j.date === todayISO);
  const dc = state.dailyChallenges[todayISO];
  const spokeOrChallengedToday = Boolean(dc?.writingDone || dc?.speakingDone);

  return [
    {
      id: 'task-minutes',
      title: `Practice ${targetMinutes}+ minutes today`,
      subtitle: `${todayMinutes} / ${targetMinutes} min completed`,
      done: todayMinutes >= targetMinutes,
      path: '/smart-tools?tab=quick-practice',
    },
    {
      id: 'task-drill',
      title: 'Complete 1 Grammar Quiz or Vocab Review',
      subtitle: quizToday || reviewedWordToday ? 'Completed today' : 'Strengthen accuracy or recall',
      done: quizToday || reviewedWordToday || Boolean(dc?.grammarDone || dc?.vocabDone),
      path: state.savedWords.length > 0 ? '/vocabulary' : '/grammar',
    },
    {
      id: 'task-output',
      title: 'Practice active Writing, Speaking, or Journal',
      subtitle: wroteToday || spokeOrChallengedToday ? 'Completed today' : 'Turn passive knowledge into fluency',
      done: wroteToday || spokeOrChallengedToday,
      path: '/writing',
    },
  ];
}

export function recordStudyActivity(
  state: UserProgressState,
  minutesToAdd: number,
  xpToAdd: number,
  dateISO: string = getTodayISO()
): UserProgressState {
  const existing = state.activityByDate[dateISO] ?? { date: dateISO, minutes: 0, xp: 0 };
  const streakUpdate =
    minutesToAdd > 0 || xpToAdd > 0
      ? recalculateStreak(state, dateISO)
      : {
          currentStreak: state.currentStreak,
          longestStreak: state.longestStreak,
          lastActiveDate: state.lastActiveDate,
          streakFreezes: state.streakFreezes,
          frozenDates: state.frozenDates,
        };

  return {
    ...state,
    totalMinutes: state.totalMinutes + minutesToAdd,
    xp: state.xp + xpToAdd,
    ...streakUpdate,
    activityByDate: {
      ...state.activityByDate,
      [dateISO]: {
        date: dateISO,
        minutes: existing.minutes + minutesToAdd,
        xp: existing.xp + xpToAdd,
      },
    },
  };
}

/**
 * SM-2 Spaced Repetition review scheduling.
 * quality: 1 (Again), 3 (Hard), 4 (Good), 5 (Easy)
 */
export function applySpacedRepetition(
  word: VocabWord,
  quality: 1 | 3 | 4 | 5,
  todayISO: string = getTodayISO()
): VocabWord {
  let repetitions = word.repetitions ?? 0;
  let intervalDays = word.intervalDays ?? 0;
  let easeFactor = word.easeFactor ?? 2.5;

  if (quality < 3) {
    repetitions = 0;
    intervalDays = 1;
  } else {
    if (repetitions === 0) intervalDays = 1;
    else if (repetitions === 1) intervalDays = 6;
    else intervalDays = Math.round(intervalDays * easeFactor);
    repetitions += 1;
  }

  easeFactor = Math.max(
    1.3,
    Number((easeFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02))).toFixed(2))
  );

  return {
    ...word,
    saved: true,
    repetitions,
    intervalDays,
    easeFactor,
    lastReviewedAt: todayISO,
    nextReviewAt: addDaysISO(todayISO, intervalDays),
  };
}

export function getDueWords(words: VocabWord[], todayISO: string = getTodayISO()): VocabWord[] {
  return words.filter((w) => !w.nextReviewAt || w.nextReviewAt <= todayISO);
}

export function updatePreferencesInState(
  state: UserProgressState,
  patch: Partial<UserPreferences>
): UserProgressState {
  return {
    ...state,
    preferences: {
      ...state.preferences,
      ...patch,
    },
  };
}

export function recordQuizAttemptInState(
  state: UserProgressState,
  attempt: QuizAttempt
): UserProgressState {
  const nextWeaknesses = { ...state.weaknesses };
  const currentTopic = nextWeaknesses[attempt.topic] ?? {
    topic: attempt.topic,
    mistakes: 0,
    attempts: 0,
    lastMissedAt: attempt.date,
  };
  const mistakes = Math.max(0, attempt.total - attempt.score);
  nextWeaknesses[attempt.topic] = {
    topic: attempt.topic,
    mistakes: currentTopic.mistakes + mistakes,
    attempts: currentTopic.attempts + attempt.total,
    lastMissedAt: mistakes > 0 ? attempt.date : currentTopic.lastMissedAt,
  };

  const withXp = recordStudyActivity(state, 2, attempt.score * 10 + 10);
  const completedLessons =
    attempt.score / Math.max(1, attempt.total) >= 0.6 &&
    !withXp.completedLessons.includes(attempt.topic)
      ? [...withXp.completedLessons, attempt.topic]
      : withXp.completedLessons;

  return {
    ...withXp,
    completedLessons,
    quizHistory: [attempt, ...withXp.quizHistory].slice(0, 100),
    weaknesses: nextWeaknesses,
  };
}

export function recordWritingInState(
  state: UserProgressState,
  feedback: WritingFeedback
): UserProgressState {
  const withXp = recordStudyActivity(state, 3, 25);
  const nextWeaknesses = { ...withXp.weaknesses };

  for (const corr of feedback.corrections) {
    const key = `writing:${corr.category}`;
    const prev = nextWeaknesses[key] ?? {
      topic: key,
      mistakes: 0,
      attempts: 0,
      lastMissedAt: feedback.date,
    };
    nextWeaknesses[key] = {
      topic: key,
      mistakes: prev.mistakes + 1,
      attempts: prev.attempts + 1,
      lastMissedAt: feedback.date,
    };
  }

  return {
    ...withXp,
    writingHistory: [feedback, ...withXp.writingHistory].slice(0, 50),
    weaknesses: nextWeaknesses,
  };
}

export function saveJournalEntryInState(
  state: UserProgressState,
  entry: JournalEntry
): UserProgressState {
  const exists = state.journalEntries.some((j) => j.id === entry.id);
  const updated = exists
    ? state.journalEntries.map((j) => (j.id === entry.id ? entry : j))
    : [entry, ...state.journalEntries];
  const withXp = exists ? state : recordStudyActivity(state, 4, 20);
  return {
    ...withXp,
    journalEntries: updated.slice(0, 100),
  };
}

export function updateDailyChallengeInState(
  state: UserProgressState,
  dateISO: string,
  patch: Partial<DailyChallengeRecord>
): UserProgressState {
  const existing: DailyChallengeRecord = state.dailyChallenges[dateISO] ?? {
    date: dateISO,
    vocabDone: false,
    vocabScore: 0,
    grammarDone: false,
    grammarScore: 0,
    writingDone: false,
    speakingDone: false,
  };
  const updated: DailyChallengeRecord = {
    ...existing,
    ...patch,
    date: dateISO,
  };
  if (
    updated.vocabDone &&
    updated.grammarDone &&
    updated.writingDone &&
    updated.speakingDone &&
    !updated.completedAt
  ) {
    updated.completedAt = new Date().toISOString();
  }
  const withXp = recordStudyActivity(state, 2, 15, dateISO);
  return {
    ...withXp,
    dailyChallenges: {
      ...withXp.dailyChallenges,
      [dateISO]: updated,
    },
  };
}

export function exportUserDataJSON(state: UserProgressState): string {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      app: 'Lexora',
      data: state,
    },
    null,
    2
  );
}

export function importUserDataJSON(rawJson: string): UserProgressState {
  const parsed = JSON.parse(rawJson) as { data?: Partial<UserProgressState> } & Partial<UserProgressState>;
  const candidate = parsed.data ?? parsed;
  if (!candidate || typeof candidate !== 'object' || !candidate.preferences) {
    throw new Error('Invalid Lexora backup file format.');
  }
  // Security: strip any unexpected credential fields if present
  const sanitized = { ...candidate } as Record<string, unknown>;
  delete sanitized.apiKey;
  delete sanitized.deepseekApiKey;
  delete sanitized.token;

  const initial = createInitialState();
  return {
    ...initial,
    ...(sanitized as Partial<UserProgressState>),
    version: CURRENT_VERSION,
    preferences: {
      ...initial.preferences,
      ...(candidate.preferences ?? {}),
    },
  };
}

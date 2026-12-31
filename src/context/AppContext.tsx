import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { checkProxyHealth, type AIServiceStatus } from '../services/aiService';
import {
  applySpacedRepetition,
  createInitialState,
  exportUserDataJSON,
  getTodayISO,
  importUserDataJSON,
  loadProgressState,
  recordQuizAttemptInState,
  recordStudyActivity,
  recordWritingInState,
  saveJournalEntryInState,
  saveProgressState,
  updateDailyChallengeInState,
  updatePreferencesInState,
} from '../services/storageService';
import type {
  ChatMessage,
  DailyChallengeRecord,
  JournalEntry,
  QuizAttempt,
  UserPreferences,
  UserProgressState,
  VocabWord,
  WritingFeedback,
} from '../types';

interface AppContextValue {
  state: UserProgressState;
  aiStatus: AIServiceStatus;
  refreshAIStatus: () => Promise<void>;
  updatePreferences: (patch: Partial<UserPreferences>) => void;
  toggleSaveWord: (word: VocabWord) => void;
  reviewWordCard: (wordId: string, quality: 1 | 3 | 4 | 5) => void;
  recordQuizAttempt: (attempt: QuizAttempt) => void;
  recordWritingFeedback: (feedback: WritingFeedback) => void;
  saveJournalEntry: (entry: JournalEntry) => void;
  updateDailyChallenge: (patch: Partial<DailyChallengeRecord>) => void;
  setTutorHistory: (messages: ChatMessage[]) => void;
  logPracticeTime: (minutes: number, xp: number) => void;
  exportBackup: () => string;
  importBackup: (json: string) => void;
  resetAllProgress: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<UserProgressState>(() => loadProgressState());
  const [aiStatus, setAiStatus] = useState<AIServiceStatus>({
    configured: false,
    proxyUrl: '',
    reachable: null,
    lastError: null,
  });

  // Sync state to localStorage whenever it changes
  useEffect(() => {
    saveProgressState(state);
  }, [state]);

  // Apply light/dark/system theme class to <html>
  useEffect(() => {
    const root = document.documentElement;
    const applyTheme = () => {
      const mode = state.preferences.theme;
      const prefersDark =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-color-scheme: dark)').matches;
      const isDark = mode === 'dark' || (mode === 'system' && prefersDark);
      root.classList.toggle('dark', isDark);
    };

    applyTheme();

    if (state.preferences.theme === 'system' && typeof window !== 'undefined') {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      mq.addEventListener('change', applyTheme);
      return () => mq.removeEventListener('change', applyTheme);
    }
    return undefined;
  }, [state.preferences.theme]);

  // Track real active learning minutes while user has the tab open and visible
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        setState((prev) => recordStudyActivity(prev, 1, 2));
      }
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const refreshAIStatus = useCallback(async () => {
    const status = await checkProxyHealth();
    setAiStatus(status);
  }, []);

  useEffect(() => {
    void refreshAIStatus();
  }, [refreshAIStatus]);

  const updatePreferences = useCallback((patch: Partial<UserPreferences>) => {
    setState((prev) => updatePreferencesInState(prev, patch));
  }, []);

  const toggleSaveWord = useCallback((word: VocabWord) => {
    setState((prev) => {
      const exists = prev.savedWords.some(
        (w) => w.id === word.id || w.word.toLowerCase() === word.word.toLowerCase()
      );
      if (exists) {
        return {
          ...prev,
          savedWords: prev.savedWords.filter(
            (w) => w.id !== word.id && w.word.toLowerCase() !== word.word.toLowerCase()
          ),
        };
      }
      const nextWord: VocabWord = {
        ...word,
        saved: true,
        repetitions: word.repetitions ?? 0,
        intervalDays: word.intervalDays ?? 0,
        easeFactor: word.easeFactor ?? 2.5,
        nextReviewAt: word.nextReviewAt ?? getTodayISO(),
      };
      const withXp = recordStudyActivity(prev, 0, 5);
      return {
        ...withXp,
        savedWords: [nextWord, ...withXp.savedWords],
      };
    });
  }, []);

  const reviewWordCard = useCallback((wordId: string, quality: 1 | 3 | 4 | 5) => {
    setState((prev) => {
      const updated = prev.savedWords.map((w) =>
        w.id === wordId ? applySpacedRepetition(w, quality) : w
      );
      const withXp = recordStudyActivity(prev, 1, quality >= 3 ? 10 : 4);
      return {
        ...withXp,
        savedWords: updated,
      };
    });
  }, []);

  const recordQuizAttempt = useCallback((attempt: QuizAttempt) => {
    setState((prev) => recordQuizAttemptInState(prev, attempt));
  }, []);

  const recordWritingFeedback = useCallback((feedback: WritingFeedback) => {
    setState((prev) => recordWritingInState(prev, feedback));
  }, []);

  const saveJournalEntry = useCallback((entry: JournalEntry) => {
    setState((prev) => saveJournalEntryInState(prev, entry));
  }, []);

  const updateDailyChallenge = useCallback((patch: Partial<DailyChallengeRecord>) => {
    setState((prev) => updateDailyChallengeInState(prev, getTodayISO(), patch));
  }, []);

  const setTutorHistory = useCallback((messages: ChatMessage[]) => {
    setState((prev) => ({
      ...prev,
      tutorHistory: messages.slice(-40),
    }));
  }, []);

  const logPracticeTime = useCallback((minutes: number, xp: number) => {
    setState((prev) => recordStudyActivity(prev, minutes, xp));
  }, []);

  const exportBackup = useCallback(() => exportUserDataJSON(state), [state]);

  const importBackup = useCallback((json: string) => {
    const imported = importUserDataJSON(json);
    setState(imported);
  }, []);

  const resetAllProgress = useCallback(() => {
    setState(createInitialState());
  }, []);

  return (
    <AppContext.Provider
      value={{
        state,
        aiStatus,
        refreshAIStatus,
        updatePreferences,
        toggleSaveWord,
        reviewWordCard,
        recordQuizAttempt,
        recordWritingFeedback,
        saveJournalEntry,
        updateDailyChallenge,
        setTutorHistory,
        logPracticeTime,
        exportBackup,
        importBackup,
        resetAllProgress,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}

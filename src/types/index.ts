export type LearningLevel = 'beginner' | 'intermediate' | 'advanced';
export type ThemeMode = 'light' | 'dark' | 'system';
export type NativeLanguage = 'none' | 'kannada' | 'tamil' | 'telugu' | 'malayalam' | 'hindi';

export type GrammarTopicId =
  | 'tenses'
  | 'articles'
  | 'prepositions'
  | 'subject-verb-agreement'
  | 'active-passive'
  | 'direct-indirect'
  | 'modal-verbs'
  | 'conditionals'
  | 'sentence-structure';

export type WritingMode = 'casual' | 'professional' | 'academic' | 'email';

export interface UserPreferences {
  level: LearningLevel;
  dailyGoalMinutes: number;
  easyHints: boolean;
  nativeLanguage: NativeLanguage;
  theme: ThemeMode;
  userName: string;
}

export interface VocabWord {
  id: string;
  word: string;
  pronunciation: string;
  partOfSpeech: string;
  meaningEnglish: string;
  simpleNote: string;
  examples: string[];
  synonyms: string[];
  antonyms: string[];
  commonUsage: string;
  level: LearningLevel;
  saved?: boolean;
  // SM-2 Spaced Repetition fields
  repetitions?: number;
  intervalDays?: number;
  easeFactor?: number;
  nextReviewAt?: string; // ISO date YYYY-MM-DD
  lastReviewedAt?: string;
}

export interface GrammarQuestion {
  id: string;
  topic: GrammarTopicId;
  level: LearningLevel;
  type: 'mcq' | 'fill-blank';
  prompt: string;
  options?: string[];
  answer: string;
  explanation: string;
  quickTip: string;
}

export interface GrammarTopicMeta {
  id: GrammarTopicId;
  title: string;
  shortDescription: string;
  keyRules: string[];
  quickTip: string;
  examples: { incorrect?: string; correct: string; note: string }[];
}

export interface QuizAttempt {
  id: string;
  date: string;
  topic: string;
  level: LearningLevel;
  score: number;
  total: number;
  missedTopics: string[];
}

export interface WritingCorrection {
  original: string;
  corrected: string;
  reason: string;
  category: 'grammar' | 'spelling' | 'clarity' | 'vocabulary' | 'tone';
}

export interface WritingFeedback {
  id: string;
  date: string;
  mode: WritingMode;
  originalText: string;
  correctedText: string;
  readabilityScore: number;
  summary: string;
  corrections: WritingCorrection[];
  vocabularyUpgrades: { basic: string; upgraded: string; note: string }[];
  source: 'ai' | 'offline';
}

export interface JournalEntry {
  id: string;
  date: string;
  prompt: string;
  content: string;
  wordCount: number;
  feedback?: {
    correctedText: string;
    encouragement: string;
    keyTips: string[];
    source: 'ai' | 'offline';
  };
}

export interface SpeakingTurn {
  role: 'user' | 'partner';
  text: string;
  correction?: string;
  naturalAlternative?: string;
  timestamp: string;
}

export interface SpeakingScenario {
  id: string;
  title: string;
  category: string;
  level: LearningLevel;
  description: string;
  starterPrompt: string;
  usefulPhrases: string[];
}

export interface ReadingPassage {
  id: string;
  title: string;
  category: 'story' | 'news' | 'conversation' | 'business';
  level: LearningLevel;
  readMinutes: number;
  paragraphs: string[];
  summary: string;
  takeawayTip: string;
  difficultWords: {
    word: string;
    meaningEnglish: string;
    simpleNote: string;
    example: string;
  }[];
  complexSentences: {
    sentence: string;
    simpleExplanation: string;
    easyBreakdown: string;
  }[];
  questions: {
    id: string;
    question: string;
    options: string[];
    answer: string;
    explanation: string;
  }[];
}

export interface DailyChallengeRecord {
  date: string; // YYYY-MM-DD
  vocabDone: boolean;
  vocabScore: number;
  grammarDone: boolean;
  grammarScore: number;
  writingDone: boolean;
  speakingDone: boolean;
  completedAt?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}

export interface DailyActivityLog {
  date: string; // YYYY-MM-DD
  minutes: number;
  xp: number;
}

export interface WeaknessRecord {
  topic: string;
  mistakes: number;
  attempts: number;
  lastMissedAt: string;
}

export interface UserProgressState {
  version: number;
  preferences: UserPreferences;
  totalMinutes: number;
  xp: number;
  currentStreak: number;
  longestStreak: number;
  streakFreezes: number;
  frozenDates: string[];
  lastActiveDate: string | null;
  activityByDate: Record<string, DailyActivityLog>;
  savedWords: VocabWord[];
  completedLessons: string[];
  quizHistory: QuizAttempt[];
  writingHistory: WritingFeedback[];
  journalEntries: JournalEntry[];
  dailyChallenges: Record<string, DailyChallengeRecord>;
  tutorHistory: ChatMessage[];
  weaknesses: Record<string, WeaknessRecord>;
}

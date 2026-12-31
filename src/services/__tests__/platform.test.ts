import { describe, expect, it } from 'vitest';
import { GRAMMAR_QUESTIONS, GRAMMAR_TOPICS } from '../../data/grammarData';
import {
  analyzeWritingOffline,
  buildPersonalLearningPlan,
  computeWeaknessInsights,
  getDailyChallengeBundle,
  getWordOfTheDay,
} from '../offlineCoach';
import {
  applySpacedRepetition,
  createInitialState,
  exportUserDataJSON,
  getDueWords,
  importUserDataJSON,
  recordQuizAttemptInState,
  recordStudyActivity,
} from '../storageService';
import type { VocabWord } from '../../types';

describe('curriculumData coverage', () => {
  it('covers all 9 required grammar topics with questions', () => {
    expect(GRAMMAR_TOPICS).toHaveLength(9);
    for (const topic of GRAMMAR_TOPICS) {
      const count = GRAMMAR_QUESTIONS.filter((q) => q.topic === topic.id).length;
      expect(count).toBeGreaterThanOrEqual(3);
    }
  });
});

describe('storageService persistence & SM-2', () => {
  it('increments streak on consecutive days and resets on skipped days', () => {
    let state = createInitialState();
    state = recordStudyActivity(state, 10, 20, '2026-12-28');
    expect(state.currentStreak).toBe(1);

    state = recordStudyActivity(state, 15, 30, '2026-12-29');
    expect(state.currentStreak).toBe(2);
    expect(state.longestStreak).toBe(2);

    // Skipped Dec 30 -> resets streak to 1 on Dec 31
    state = recordStudyActivity(state, 5, 10, '2026-12-31');
    expect(state.currentStreak).toBe(1);
    expect(state.longestStreak).toBe(2);
    expect(state.totalMinutes).toBe(30);
  });

  it('schedules SM-2 spaced repetition intervals properly', () => {
    const sampleWord: VocabWord = {
      id: 'v-1',
      word: 'Concise',
      pronunciation: '/kənˈsaɪs/',
      partOfSpeech: 'adjective',
      meaningEnglish: 'Brief and clear',
      simpleNote: 'Short + complete in fewer words',
      examples: ['Be concise.'],
      synonyms: ['brief'],
      antonyms: ['wordy'],
      commonUsage: 'Emails',
      level: 'intermediate',
    };

    const first = applySpacedRepetition(sampleWord, 4, '2026-12-31');
    expect(first.intervalDays).toBe(1);
    expect(first.nextReviewAt).toBe('2027-01-01');

    const second = applySpacedRepetition(first, 4, '2027-01-01');
    expect(second.intervalDays).toBe(6);
    expect(second.nextReviewAt).toBe('2027-01-07');

    expect(getDueWords([second], '2027-01-02')).toHaveLength(0);
    expect(getDueWords([second], '2027-01-07')).toHaveLength(1);
  });

  it('exports and imports user progress while stripping any accidental secret keys', () => {
    let state = createInitialState();
    state = recordStudyActivity(state, 12, 50, '2026-12-31');
    const raw = exportUserDataJSON(state);
    const parsed = JSON.parse(raw) as { data: Record<string, unknown> };
    parsed.data.apiKey = 'should-be-stripped';

    const restored = importUserDataJSON(JSON.stringify(parsed));
    expect(restored.totalMinutes).toBe(12);
    expect((restored as unknown as Record<string, unknown>).apiKey).toBeUndefined();
  });
});

describe('offlineCoach intelligence', () => {
  it('detects common grammar & phrasing issues in writing offline', () => {
    const res = analyzeWritingOffline(
      'i am agree with you. Please revert back soon.',
      'email',
      true
    );
    expect(res.correctedText).toContain('I agree');
    expect(res.correctedText).toContain('reply');
    expect(res.corrections.length).toBeGreaterThanOrEqual(2);
  });

  it('generates deterministic daily challenge bundle (5 vocab + 5 grammar)', () => {
    const a = getDailyChallengeBundle('2026-12-31');
    const b = getDailyChallengeBundle('2026-12-31');
    expect(a.vocabQuestions).toHaveLength(5);
    expect(a.grammarQuestions).toHaveLength(5);
    expect(a.vocabQuestions[0].word.id).toBe(b.vocabQuestions[0].word.id);
    expect(getWordOfTheDay('2026-12-31').word).toBeTruthy();
  });

  it('computes weakness insights and adaptive learning plan from quiz mistakes', () => {
    let state = createInitialState();
    state = recordQuizAttemptInState(state, {
      id: 'q-1',
      date: '2026-12-31',
      topic: 'prepositions',
      level: 'intermediate',
      score: 1,
      total: 4,
      missedTopics: ['prepositions'],
    });
    const insights = computeWeaknessInsights(state);
    expect(insights[0].topic).toBe('prepositions');
    expect(insights[0].mistakes).toBe(3);

    const plan = buildPersonalLearningPlan(state);
    expect(plan[0].title).toContain('Prepositions');
  });
});

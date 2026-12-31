import { GRAMMAR_QUESTIONS } from '../data/grammarData';
import {
  COMMON_MISTAKES,
  JOURNAL_PROMPTS,
  SPEAKING_SCENARIOS,
  VOCABULARY_DECK,
} from '../data/curriculumData';
import type {
  GrammarQuestion,
  LearningLevel,
  UserProgressState,
  VocabWord,
  WritingCorrection,
  WritingFeedback,
  WritingMode,
} from '../types';

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function getWordOfTheDay(dateISO: string, level?: LearningLevel): VocabWord {
  const pool = level
    ? VOCABULARY_DECK.filter((w) => w.level === level)
    : VOCABULARY_DECK;
  const activePool = pool.length > 0 ? pool : VOCABULARY_DECK;
  const idx = hashString(dateISO) % activePool.length;
  return activePool[idx];
}

export interface DailyChallengeBundle {
  vocabQuestions: {
    id: string;
    word: VocabWord;
    options: string[];
    answer: string;
  }[];
  grammarQuestions: GrammarQuestion[];
  writingPrompt: string;
  speakingScenarioId: string;
}

export function getDailyChallengeBundle(dateISO: string): DailyChallengeBundle {
  const seed = hashString(dateISO);
  const vocabPicked: VocabWord[] = [];
  for (let i = 0; i < 5; i++) {
    vocabPicked.push(VOCABULARY_DECK[(seed + i * 3) % VOCABULARY_DECK.length]);
  }

  const vocabQuestions = vocabPicked.map((word, idx) => {
    const distractors = VOCABULARY_DECK.filter((w) => w.id !== word.id)
      .slice(idx, idx + 3)
      .map((w) => w.meaningEnglish);
    const allOptions = [word.meaningEnglish, ...distractors];
    // Deterministic rotation
    const rot = (seed + idx) % allOptions.length;
    const rotated = [...allOptions.slice(rot), ...allOptions.slice(0, rot)];
    return {
      id: `dc-v-${dateISO}-${idx}`,
      word,
      options: rotated,
      answer: word.meaningEnglish,
    };
  });

  const grammarQuestions: GrammarQuestion[] = [];
  for (let i = 0; i < 5; i++) {
    grammarQuestions.push(GRAMMAR_QUESTIONS[(seed + i * 5) % GRAMMAR_QUESTIONS.length]);
  }

  const writingPrompt = JOURNAL_PROMPTS[seed % JOURNAL_PROMPTS.length];
  const speakingScenarioId = SPEAKING_SCENARIOS[seed % SPEAKING_SCENARIOS.length].id;

  return {
    vocabQuestions,
    grammarQuestions,
    writingPrompt,
    speakingScenarioId,
  };
}

export function analyzeWritingOffline(
  text: string,
  mode: WritingMode,
  hindiSupport: boolean
): Omit<WritingFeedback, 'id' | 'date' | 'mode' | 'originalText' | 'source'> {
  let corrected = text.trim().replace(/\s{2,}/g, ' ');
  const corrections: WritingCorrection[] = [];

  const rules: {
    regex: RegExp;
    replace: string;
    reason: string;
    category: WritingCorrection['category'];
  }[] = [
    {
      regex: /\brevert back\b/gi,
      replace: 'reply',
      reason: '"Revert" already implies returning; "reply" or "get back to you" is cleaner and more natural.',
      category: 'vocabulary',
    },
    {
      regex: /\bI am agree\b/gi,
      replace: 'I agree',
      reason: '"Agree" is a verb, so omit "am" before it.',
      category: 'grammar',
    },
    {
      regex: /\bdiscuss about\b/gi,
      replace: 'discuss',
      reason: '"Discuss" does not take "about" after it.',
      category: 'grammar',
    },
    {
      regex: /\bdid a mistake\b/gi,
      replace: 'made a mistake',
      reason: 'Use the natural collocation "make a mistake" rather than "do a mistake".',
      category: 'vocabulary',
    },
    {
      regex: /\bcousin (brother|sister)\b/gi,
      replace: 'cousin',
      reason: '"Cousin" already covers both genders in standard English.',
      category: 'clarity',
    },
    {
      regex: /\bMyself ([A-Z][a-z]+)/g,
      replace: 'I am $1',
      reason: 'Avoid starting an introduction with "Myself"; use "I am" or "My name is".',
      category: 'grammar',
    },
    {
      regex: /\bi\b/g,
      replace: 'I',
      reason: 'The pronoun "I" is always capitalized in English.',
      category: 'spelling',
    },
    {
      regex: /\bAlthough ([^,.]+), but\b/gi,
      replace: 'Although $1,',
      reason: 'Do not pair "although" with "but" in the same sentence.',
      category: 'grammar',
    },
    {
      regex: /\bBecause ([^,.]+), so\b/gi,
      replace: 'Because $1,',
      reason: 'Do not pair "because" with "so" in the same sentence.',
      category: 'grammar',
    },
  ];

  for (const rule of rules) {
    const match = corrected.match(rule.regex);
    if (match) {
      corrected = corrected.replace(rule.regex, rule.replace);
      corrections.push({
        original: match[0],
        corrected: match[0].replace(rule.regex, rule.replace),
        reason: rule.reason,
        category: rule.category,
      });
    }
  }

  if (corrected.length > 0 && /^[a-z]/.test(corrected)) {
    corrected = corrected[0].toUpperCase() + corrected.slice(1);
    corrections.push({
      original: text.trim().slice(0, 12),
      corrected: corrected.slice(0, 12),
      reason: 'Capitalize the first letter of a sentence.',
      category: 'spelling',
    });
  }

  if (corrected.length > 0 && !/[.!?]$/.test(corrected)) {
    corrected += '.';
    corrections.push({
      original: text.trim().slice(-10),
      corrected: corrected.slice(-11),
      reason: 'End complete sentences with appropriate punctuation.',
      category: 'clarity',
    });
  }

  if (mode === 'professional' || mode === 'email') {
    if (/\bhi guys\b/i.test(corrected)) {
      corrected = corrected.replace(/\bhi guys\b/gi, 'Hello team');
      corrections.push({
        original: 'Hi guys',
        corrected: 'Hello team',
        reason: '"Hello team" fits professional and email communication better.',
        category: 'tone',
      });
    }
  }

  const words = corrected.split(/\s+/).filter(Boolean);
  const score = Math.max(62, Math.min(96, 94 - corrections.length * 6 + (words.length >= 12 ? 2 : 0)));

  const vocabularyUpgrades = [
    { basic: 'very good', upgraded: 'effective / impressive', note: 'Stronger impact in reports' },
    { basic: 'tell me', upgraded: 'let me know / share', note: 'Politer tone' },
  ];

  const summary =
    corrections.length === 0
      ? `Clean ${mode} draft! Your sentence structure looks solid.${
          hindiSupport ? ' (बढ़िया! वाक्य संरचना साफ और सही है।)' : ''
        } Connect the DeepSeek proxy for deeper stylistic nuances.`
      : `Found ${corrections.length} area(s) to polish for clearer ${mode} English.${
          hindiSupport ? ' (सुझाए गए बदलावों से आपका वाक्य और अधिक स्वाभाविक लगेगा।)' : ''
        }`;

  return {
    correctedText: corrected,
    readabilityScore: score,
    summary,
    corrections,
    vocabularyUpgrades,
  };
}

export function generateOfflineTutorReply(
  userPrompt: string,
  level: LearningLevel,
  hindiSupport: boolean
): string {
  const lower = userPrompt.toLowerCase();

  const matchedMistake = COMMON_MISTAKES.find((m) =>
    lower.includes(m.incorrect.toLowerCase().slice(0, 12))
  );
  if (matchedMistake) {
    return [
      `Great check! Let's polish that sentence:`,
      `• **Needs adjustment:** "${matchedMistake.incorrect}"`,
      `• **Natural English:** "${matchedMistake.correct}"`,
      `• **Why:** ${matchedMistake.explanation}`,
      hindiSupport ? `• **Hindi Tip:** ${matchedMistake.hindi}` : '',
      `\nWant 2 more examples or a quick quiz on this?`,
    ]
      .filter(Boolean)
      .join('\n');
  }

  if (lower.includes('simpler') || lower.includes('confused')) {
    return [
      `No problem at all—let's keep it super simple (${level} level):`,
      `1. Focus on **Subject + Verb + Object** first ("I reviewed the document").`,
      `2. Use short sentences instead of joining everything with "and" or "but".`,
      hindiSupport ? `3. **Hindi Hint:** पहले छोटा और सीधा वाक्य बनाएं, फिर उसमें समय या कारण जोड़ें।` : '',
      `\nPaste any single sentence you find confusing and I will break it down word by word!`,
    ]
      .filter(Boolean)
      .join('\n');
  }

  if (lower.includes('example')) {
    return [
      `Here are 3 natural everyday examples:`,
      `1. **Casual:** "Could you give me a quick hand with this?"`,
      `2. **Workplace:** "I will share an updated timeline by 4 PM."`,
      `3. **Expressing opinion:** "From my perspective, consistency matters more than speed."`,
      hindiSupport ? `\n**Hindi Tip:** ऑफिस में हमेशा सीधे आदेश के बजाय "Could you..." या "Would you mind..." का प्रयोग करें।` : '',
    ]
      .filter(Boolean)
      .join('\n');
  }

  return [
    `I am currently running in **Built-in Practice Mode** (DeepSeek Worker proxy not connected yet), so here is structured guidance based on your message:`,
    `• **Practice Tip (${level}):** Try expressing your main idea in one clear sentence, then read it aloud once.`,
    `• **Quick Check:** Watch out for articles (*a/an/the*), prepositions (*at/on/in*), and verb tense consistency.`,
    hindiSupport
      ? `• **Hindi Note:** किसी भी अंग्रेजी वाक्य को शब्द-दर-शब्द हिंदी से अनुवाद न करें; पहले सही क्रिया (verb) और समय (tense) चुनें।`
      : '',
    `\nTip: Configure \`VITE_AI_PROXY_URL\` with your Cloudflare Worker to unlock live streaming DeepSeek conversations!`,
  ]
    .filter(Boolean)
    .join('\n');
}

export interface WeaknessInsight {
  topic: string;
  label: string;
  mistakes: number;
  attempts: number;
  accuracy: number;
  recommendedPath: string;
}

const TOPIC_LABELS: Record<string, { label: string; path: string }> = {
  tenses: { label: 'Verb Tenses', path: '/grammar?topic=tenses' },
  articles: { label: 'Articles (a/an/the)', path: '/grammar?topic=articles' },
  prepositions: { label: 'Prepositions', path: '/grammar?topic=prepositions' },
  'subject-verb-agreement': { label: 'Subject-Verb Agreement', path: '/grammar?topic=subject-verb-agreement' },
  'active-passive': { label: 'Active & Passive Voice', path: '/grammar?topic=active-passive' },
  'direct-indirect': { label: 'Direct & Indirect Speech', path: '/grammar?topic=direct-indirect' },
  'modal-verbs': { label: 'Modal Verbs', path: '/grammar?topic=modal-verbs' },
  conditionals: { label: 'Conditional Sentences', path: '/grammar?topic=conditionals' },
  'sentence-structure': { label: 'Sentence Structure', path: '/grammar?topic=sentence-structure' },
  'writing:grammar': { label: 'Writing Grammar', path: '/writing' },
  'writing:spelling': { label: 'Spelling & Capitalization', path: '/writing' },
  'writing:clarity': { label: 'Writing Clarity', path: '/writing' },
  'writing:vocabulary': { label: 'Word Choice & Collocations', path: '/vocabulary' },
  'writing:tone': { label: 'Professional Tone', path: '/writing' },
};

export function computeWeaknessInsights(state: UserProgressState): WeaknessInsight[] {
  return Object.values(state.weaknesses)
    .filter((w) => w.mistakes > 0)
    .map((w) => {
      const meta = TOPIC_LABELS[w.topic] ?? { label: w.topic, path: '/grammar' };
      const attempts = Math.max(w.attempts, w.mistakes);
      const accuracy = Math.max(0, Math.round(((attempts - w.mistakes) / attempts) * 100));
      return {
        topic: w.topic,
        label: meta.label,
        mistakes: w.mistakes,
        attempts,
        accuracy,
        recommendedPath: meta.path,
      };
    })
    .sort((a, b) => b.mistakes - a.mistakes);
}

export function buildPersonalLearningPlan(state: UserProgressState) {
  const insights = computeWeaknessInsights(state);
  const topWeakness = insights[0];
  const savedCount = state.savedWords.length;

  return [
    {
      step: 1,
      title: topWeakness ? `Repair ${topWeakness.label}` : 'Complete a Core Grammar Check',
      reason: topWeakness
        ? `${topWeakness.mistakes} recent mistake(s) detected (${topWeakness.accuracy}% accuracy).`
        : 'Establish your grammar baseline across tenses and sentence structure.',
      duration: '5 mins',
      path: topWeakness?.recommendedPath ?? '/grammar',
    },
    {
      step: 2,
      title: savedCount < 5 ? 'Build Your Personal Vocabulary Deck' : 'Review Due Spaced-Repetition Cards',
      reason:
        savedCount < 5
          ? 'Save at least 5 useful words with Hindi & English examples to start spaced repetition.'
          : `You have ${savedCount} saved words in your personal deck.`,
      duration: '4 mins',
      path: '/vocabulary',
    },
    {
      step: 3,
      title: `Practice ${state.preferences.level === 'beginner' ? 'Everyday' : 'Professional'} Writing`,
      reason: 'Side-by-side rewriting builds active recall faster than passive reading.',
      duration: '6 mins',
      path: '/writing',
    },
    {
      step: 4,
      title: 'Speak Aloud in a Guided Scenario',
      reason: 'Practice thinking directly in English without translating word-for-word.',
      duration: '5 mins',
      path: '/speaking',
    },
  ];
}

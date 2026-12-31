import React, { useMemo, useState } from 'react';
import { CheckCircle2, RefreshCw, Sparkles, Trophy, Volume2 } from 'lucide-react';
import {
  IDIOMS_LIST,
  PHRASAL_VERBS_LIST,
  SMART_ENGLISH_TIPS,
  VOCABULARY_DECK,
} from '../data/curriculumData';
import { useApp } from '../context/AppContext';
import { speakText } from '../services/speechService';

type MatchCategory = 'vocab' | 'idioms' | 'phrasal' | 'tips';

interface MatchPair {
  id: string;
  left: string;
  right: string;
  hint: string;
}

function shuffleArray<T>(items: T[], seedOffset = 0): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(((Math.sin(i * 9301 + seedOffset * 49297) + 1) / 2) * (i + 1)) % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function buildMatchPairs(category: MatchCategory, round: number): MatchPair[] {
  if (category === 'idioms') {
    const rotated = [...IDIOMS_LIST.slice(round % IDIOMS_LIST.length), ...IDIOMS_LIST.slice(0, round % IDIOMS_LIST.length)];
    return rotated.slice(0, 5).map((item, i) => ({
      id: `id-${i}-${item.idiom}`,
      left: item.idiom,
      right: item.meaning,
      hint: item.example,
    }));
  }
  if (category === 'phrasal') {
    const rotated = [...PHRASAL_VERBS_LIST.slice(round % PHRASAL_VERBS_LIST.length), ...PHRASAL_VERBS_LIST.slice(0, round % PHRASAL_VERBS_LIST.length)];
    return rotated.slice(0, 5).map((item, i) => ({
      id: `pv-${i}-${item.verb}`,
      left: item.verb,
      right: item.meaning,
      hint: item.example,
    }));
  }
  if (category === 'tips') {
    const rotated = [...SMART_ENGLISH_TIPS.slice(round % SMART_ENGLISH_TIPS.length), ...SMART_ENGLISH_TIPS.slice(0, round % SMART_ENGLISH_TIPS.length)];
    return rotated.slice(0, 5).map((item) => ({
      id: item.id,
      left: item.sayThis,
      right: `Avoid: "${item.avoidThis}"`,
      hint: item.why,
    }));
  }
  const offset = (round * 3) % VOCABULARY_DECK.length;
  const rotated = [...VOCABULARY_DECK.slice(offset), ...VOCABULARY_DECK.slice(0, offset)];
  return rotated.slice(0, 5).map((w) => ({
    id: w.id,
    left: w.word,
    right: w.meaningEnglish,
    hint: w.examples[0] ?? w.simpleNote,
  }));
}

export const MatchFollowingGame: React.FC = () => {
  const { logPracticeTime } = useApp();
  const [category, setCategory] = useState<MatchCategory>('vocab');
  const [round, setRound] = useState(0);
  const [selectedLeft, setSelectedLeft] = useState<string | null>(null);
  const [selectedRight, setSelectedRight] = useState<string | null>(null);
  const [matchedIds, setMatchedIds] = useState<string[]>([]);
  const [wrongPair, setWrongPair] = useState<{ left: string; right: string } | null>(null);
  const [mistakes, setMistakes] = useState(0);
  const [awardedRound, setAwardedRound] = useState(false);

  const pairs = useMemo(() => buildMatchPairs(category, round), [category, round]);

  const leftItems = useMemo(
    () => shuffleArray(pairs.map((p) => ({ id: p.id, label: p.left })), round + 1),
    [pairs, round]
  );

  const rightItems = useMemo(
    () => shuffleArray(pairs.map((p) => ({ id: p.id, label: p.right })), round + 7),
    [pairs, round]
  );

  const resetRound = (nextRound: number, nextCat: MatchCategory = category) => {
    setCategory(nextCat);
    setRound(nextRound);
    setSelectedLeft(null);
    setSelectedRight(null);
    setMatchedIds([]);
    setWrongPair(null);
    setMistakes(0);
    setAwardedRound(false);
  };

  const evaluatePair = (leftId: string, rightId: string) => {
    if (leftId === rightId) {
      const nextMatched = [...matchedIds, leftId];
      setMatchedIds(nextMatched);
      setSelectedLeft(null);
      setSelectedRight(null);
      if (nextMatched.length === pairs.length && !awardedRound) {
        setAwardedRound(true);
        logPracticeTime(2, 20);
      }
    } else {
      setMistakes((m) => m + 1);
      setWrongPair({ left: leftId, right: rightId });
      window.setTimeout(() => {
        setWrongPair(null);
        setSelectedLeft(null);
        setSelectedRight(null);
      }, 650);
    }
  };

  const handleSelectLeft = (id: string) => {
    if (matchedIds.includes(id) || wrongPair) return;
    if (selectedRight) {
      evaluatePair(id, selectedRight);
    } else {
      setSelectedLeft((prev) => (prev === id ? null : id));
    }
  };

  const handleSelectRight = (id: string) => {
    if (matchedIds.includes(id) || wrongPair) return;
    if (selectedLeft) {
      evaluatePair(selectedLeft, id);
    } else {
      setSelectedRight((prev) => (prev === id ? null : id));
    }
  };

  const isComplete = matchedIds.length === pairs.length;
  const accuracy = Math.max(0, Math.round((pairs.length / Math.max(pairs.length, pairs.length + mistakes)) * 100));

  return (
    <div className="surface-card p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-indigo-500" />
            Match the Following
          </h3>
          <p className="text-xs text-[var(--text-muted)]">
            Tap an item on the left, then tap its match on the right ({matchedIds.length}/{pairs.length} matched · {mistakes} miss{mistakes === 1 ? '' : 'es'}).
          </p>
        </div>

        <button
          type="button"
          onClick={() => resetRound(round + 1)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl surface-subtle hover:border-indigo-500/40 text-xs font-semibold"
        >
          <RefreshCw className="w-3.5 h-3.5" /> New Round
        </button>
      </div>

      {/* Category Switcher */}
      <div className="flex flex-wrap gap-2 text-xs">
        {(
          [
            { id: 'vocab', label: 'Words ↔ Meanings' },
            { id: 'tips', label: 'Natural Phrasing ↔ Mistake' },
            { id: 'idioms', label: 'Idioms ↔ Meanings' },
            { id: 'phrasal', label: 'Phrasal Verbs ↔ Meanings' },
          ] as { id: MatchCategory; label: string }[]
        ).map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => resetRound(0, c.id)}
            className={`px-3 py-1.5 rounded-xl font-semibold transition-colors ${
              category === c.id
                ? 'bg-indigo-600 text-white'
                : 'surface-subtle hover:border-indigo-500/40'
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      {/* Columns */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-2.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Column A
          </div>
          {leftItems.map((item) => {
            const matched = matchedIds.includes(item.id);
            const selected = selectedLeft === item.id;
            const wrong = wrongPair?.left === item.id;
            return (
              <div
                key={item.id}
                onClick={() => handleSelectLeft(item.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleSelectLeft(item.id);
                  }
                }}
                className={`w-full flex items-center justify-between gap-2 px-4 py-3 rounded-xl border text-sm font-semibold transition-all cursor-pointer ${
                  matched
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                    : wrong
                    ? 'bg-rose-500/15 border-rose-500 text-rose-600 dark:text-rose-400'
                    : selected
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                    : 'surface-subtle hover:border-indigo-500/50'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  {matched && <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />}
                  <span className="truncate">{item.label}</span>
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void speakText(item.label);
                  }}
                  className={`p-1 rounded-lg shrink-0 ${
                    selected ? 'hover:bg-white/20 text-white' : 'hover:bg-[var(--bg-surface)] text-[var(--text-muted)]'
                  }`}
                  aria-label={`Pronounce ${item.label}`}
                >
                  <Volume2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>

        <div className="space-y-2.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Column B
          </div>
          {rightItems.map((item) => {
            const matched = matchedIds.includes(item.id);
            const selected = selectedRight === item.id;
            const wrong = wrongPair?.right === item.id;
            return (
              <button
                key={item.id}
                type="button"
                disabled={matched}
                onClick={() => handleSelectRight(item.id)}
                className={`w-full text-left px-4 py-3 rounded-xl border text-xs sm:text-sm leading-snug transition-all ${
                  matched
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                    : wrong
                    ? 'bg-rose-500/15 border-rose-500 text-rose-600 dark:text-rose-400'
                    : selected
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                    : 'surface-subtle hover:border-indigo-500/50'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Round Complete Summary */}
      {isComplete && (
        <div className="rounded-2xl p-4 bg-emerald-500/10 border border-emerald-500/30 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Trophy className="w-6 h-6 text-amber-500 shrink-0" />
            <div>
              <div className="text-sm font-bold">
                Round Complete! {accuracy}% Accuracy (+20 XP)
              </div>
              <div className="text-xs text-[var(--text-muted)]">
                Great recall—play another round or switch categories to test idioms &amp; phrasing tips.
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => resetRound(round + 1)}
            className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
          >
            Play Next Round
          </button>
        </div>
      )}
    </div>
  );
};

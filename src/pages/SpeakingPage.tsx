import React, { useEffect, useRef, useState } from 'react';
import {
  Info,
  Loader2,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Volume2,
} from 'lucide-react';
import { SPEAKING_SCENARIOS } from '../data/curriculumData';
import { useApp } from '../context/AppContext';
import { AIServiceError, getSpeakingPartnerReplyWithAI } from '../services/aiService';
import {
  isSpeechRecognitionSupported,
  isTextToSpeechSupported,
  speakText,
  startSpeechRecognition,
  stopSpeaking,
} from '../services/speechService';
import type { SpeakingTurn } from '../types';

export const SpeakingPage: React.FC = () => {
  const { state, logPracticeTime } = useApp();
  const [scenarioId, setScenarioId] = useState(SPEAKING_SCENARIOS[0].id);
  const scenario = SPEAKING_SCENARIOS.find((s) => s.id === scenarioId) ?? SPEAKING_SCENARIOS[0];

  const [turns, setTurns] = useState<SpeakingTurn[]>([
    {
      role: 'partner',
      text: scenario.starterPrompt,
      timestamp: new Date().toISOString(),
    },
  ]);
  const [userDraft, setUserDraft] = useState('');
  const [interimText, setInterimText] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [loadingReply, setLoadingReply] = useState(false);
  const [lastTip, setLastTip] = useState<string | null>(null);
  const stopMicRef = useRef<(() => void) | null>(null);

  const sttSupported = isSpeechRecognitionSupported();
  const ttsSupported = isTextToSpeechSupported();

  useEffect(() => {
    setTurns([
      {
        role: 'partner',
        text: scenario.starterPrompt,
        timestamp: new Date().toISOString(),
      },
    ]);
    setUserDraft('');
    setInterimText('');
    setLastTip(null);
    setMicError(null);
    return () => {
      stopMicRef.current?.();
      stopSpeaking();
    };
  }, [scenario.id, scenario.starterPrompt]);

  const toggleMic = () => {
    if (isListening) {
      stopMicRef.current?.();
      setIsListening(false);
      return;
    }
    setMicError(null);
    setIsListening(true);
    stopMicRef.current = startSpeechRecognition({
      onTranscript: (finalChunk, interim) => {
        if (finalChunk) {
          setUserDraft((prev) => (prev ? `${prev} ${finalChunk}` : finalChunk));
        }
        setInterimText(interim);
      },
      onError: (msg) => {
        setMicError(msg);
      },
      onEnd: () => {
        setIsListening(false);
        setInterimText('');
      },
    });
  };

  const submitSpokenTurn = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleaned = userDraft.trim();
    if (!cleaned) {
      setMicError('Speak into your microphone or type what you want to say first.');
      return;
    }
    setMicError(null);

    const userTurn: SpeakingTurn = {
      role: 'user',
      text: cleaned,
      timestamp: new Date().toISOString(),
    };
    const nextHistory = [...turns, userTurn];
    setTurns(nextHistory);
    setUserDraft('');
    setLoadingReply(true);

    try {
      const ai = await getSpeakingPartnerReplyWithAI({
        scenarioTitle: scenario.title,
        userTranscript: cleaned,
        history: nextHistory.map((t) => ({ role: t.role, text: t.text })),
        level: state.preferences.level,
        easyHints: state.preferences.easyHints,
        nativeLanguage: state.preferences.nativeLanguage,
      });

      const updatedTurns: SpeakingTurn[] = nextHistory.map((t, idx) =>
        idx === nextHistory.length - 1
          ? { ...t, correction: ai.correction, naturalAlternative: ai.naturalAlternative }
          : t
      );
      const partnerTurn: SpeakingTurn = {
        role: 'partner',
        text: ai.partnerReply,
        timestamp: new Date().toISOString(),
      };
      setTurns([...updatedTurns, partnerTurn]);
      setLastTip(ai.tip);
      logPracticeTime(2, 15);
      if (ttsSupported) void speakText(ai.partnerReply);
    } catch (err) {
      // Offline graceful response
      const isOffline =
        err instanceof AIServiceError && (err.code === 'unconfigured' || err.code === 'network');
      const fallbackReply = `Thanks for sharing that! Could you tell me a bit more detail about "${cleaned.split(' ').slice(0, 4).join(' ')}..."?`;
      const updatedTurns: SpeakingTurn[] = nextHistory.map((t, idx) =>
        idx === nextHistory.length - 1
          ? {
              ...t,
              correction: cleaned[0] === cleaned[0]?.toLowerCase()
                ? 'Start sentences with a capital letter when writing transcripts.'
                : 'Clear phrasing! Watch verb tenses as you speak.',
              naturalAlternative: `Natural flow: "${cleaned}"`,
            }
          : t
      );
      setTurns([
        ...updatedTurns,
        { role: 'partner', text: fallbackReply, timestamp: new Date().toISOString() },
      ]);
      setLastTip(
        isOffline
          ? 'Built-in Practice Mode active. Connect Cloudflare Worker for live DeepSeek conversation feedback.'
          : err instanceof Error
          ? err.message
          : 'AI reply unavailable.'
      );
      logPracticeTime(1, 10);
    } finally {
      setLoadingReply(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Honest Capability Notice */}
      <div className="surface-card p-4 border-l-4 border-l-indigo-500 flex items-start gap-3 text-xs">
        <Info className="w-4 h-4 text-indigo-500 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <div className="font-semibold">
            How Speaking Lab Works: Speech-to-Text vs. Pronunciation Assessment
          </div>
          <p className="text-[var(--text-muted)]">
            Your microphone uses browser <strong>Speech-to-Text</strong> ({sttSupported ? 'Supported in this browser' : 'Not supported in this browser—text input available'}) to transcribe words and get AI grammar/phrasing feedback, plus <strong>Text-to-Speech</strong> audio playback for listening &amp; shadowing. It does <em>not</em> perform acoustic phoneme-level accent scoring.
          </p>
        </div>
      </div>

      {/* Scenario Selector */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {SPEAKING_SCENARIOS.map((sc) => (
          <button
            key={sc.id}
            type="button"
            onClick={() => setScenarioId(sc.id)}
            className={`p-4 rounded-2xl text-left border transition-colors ${
              sc.id === scenario.id
                ? 'bg-indigo-600 text-white border-indigo-600'
                : 'surface-card hover:border-indigo-500/40'
            }`}
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold opacity-80">{sc.category}</span>
              <span className="capitalize opacity-80">{sc.level}</span>
            </div>
            <div className="font-bold text-sm mt-1">{sc.title}</div>
            <p className={`text-xs mt-1 ${sc.id === scenario.id ? 'text-indigo-100' : 'text-[var(--text-muted)]'}`}>
              {sc.description}
            </p>
          </button>
        ))}
      </div>

      {/* Conversation Area */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 surface-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-base">{scenario.title}</h3>
            <button
              type="button"
              onClick={() =>
                setTurns([
                  {
                    role: 'partner',
                    text: scenario.starterPrompt,
                    timestamp: new Date().toISOString(),
                  },
                ])
              }
              className="inline-flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-xl surface-subtle"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Restart
            </button>
          </div>

          <div className="space-y-3 max-h-[360px] overflow-y-auto pr-1">
            {turns.map((turn, idx) => (
              <div
                key={idx}
                className={`flex ${turn.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl p-3.5 text-sm space-y-2 ${
                    turn.role === 'user'
                      ? 'bg-indigo-600 text-white rounded-tr-sm'
                      : 'surface-subtle rounded-tl-sm'
                  }`}
                >
                  <p>{turn.text}</p>
                  {turn.role === 'partner' && ttsSupported && (
                    <button
                      type="button"
                      onClick={() => void speakText(turn.text)}
                      className="inline-flex items-center gap-1 text-xs text-indigo-500 font-medium"
                    >
                      <Volume2 className="w-3.5 h-3.5" /> Listen
                    </button>
                  )}
                  {turn.correction && (
                    <div className="text-xs bg-black/15 rounded-xl p-2 space-y-1">
                      <div>
                        <strong>Feedback:</strong> {turn.correction}
                      </div>
                      {turn.naturalAlternative && (
                        <div>
                          <strong>Natural phrasing:</strong> {turn.naturalAlternative}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {loadingReply && (
              <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                <Loader2 className="w-4 h-4 animate-spin" /> Partner is responding...
              </div>
            )}
          </div>

          <form onSubmit={(e) => void submitSpokenTurn(e)} className="space-y-2 pt-2 border-t border-[var(--border-default)]">
            <div className="flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                onClick={toggleMic}
                disabled={!sttSupported}
                className={`px-4 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 ${
                  isListening
                    ? 'bg-rose-600 text-white'
                    : 'surface-subtle hover:border-indigo-500/50 disabled:opacity-40'
                }`}
              >
                {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                {isListening ? 'Stop Mic' : 'Speak'}
              </button>

              <input
                type="text"
                value={interimText ? `${userDraft} ${interimText}`.trim() : userDraft}
                onChange={(e) => setUserDraft(e.target.value)}
                placeholder="Your speech transcript appears here (or type your reply)..."
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-[var(--border-default)] bg-transparent text-sm focus:outline-none focus:border-indigo-500"
              />

              <button
                type="submit"
                disabled={loadingReply}
                className="px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <Send className="w-4 h-4" /> Send
              </button>
            </div>
            {micError && <p className="text-xs text-rose-500">{micError}</p>}
            {lastTip && <p className="text-xs text-indigo-500">Tip: {lastTip}</p>}
          </form>
        </div>

        {/* Useful Phrases & Shadowing */}
        <div className="surface-card p-5 space-y-4">
          <h4 className="font-bold text-sm">Useful Phrases &amp; Shadowing</h4>
          <p className="text-xs text-[var(--text-muted)]">
            Click listen and repeat aloud to practice rhythm and phrasing:
          </p>
          <div className="space-y-2.5">
            {scenario.usefulPhrases.map((phrase) => (
              <div
                key={phrase}
                className="surface-subtle rounded-xl p-3 flex items-center justify-between gap-2 text-xs"
              >
                <span>{phrase}</span>
                {ttsSupported && (
                  <button
                    type="button"
                    onClick={() => void speakText(phrase, 0.9)}
                    className="p-1.5 rounded-lg hover:bg-[var(--bg-surface)] text-indigo-500 shrink-0"
                    aria-label={`Listen to ${phrase}`}
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

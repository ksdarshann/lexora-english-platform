import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Loader2,
  Send,
  Sparkles,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { AIServiceError, streamTutorChat } from '../services/aiService';
import { generateOfflineTutorReply } from '../services/offlineCoach';
import { speakText } from '../services/speechService';
import type { ChatMessage } from '../types';

const QUICK_PROMPTS = [
  'Correct this sentence: "I am agree with your plan and will revert back soon."',
  'Explain when to use "since" vs "for" with simple examples.',
  'Explain simpler — I still feel confused about Present Perfect vs Past Simple.',
  'Teach me 3 natural expressions for polite office emails.',
  'Give me 3 examples of how to disagree politely in a meeting.',
];

export const TutorPage: React.FC = () => {
  const { state, setTutorHistory, logPracticeTime, aiStatus } = useApp();
  const [input, setInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [state.tutorHistory, streamingText]);

  const sendMessage = async (promptText?: string) => {
    const content = (promptText ?? input).trim();
    if (!content) {
      setValidationError('Please enter a question or sentence for your tutor.');
      return;
    }
    setValidationError(null);
    setErrorBanner(null);

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content,
      timestamp: new Date().toISOString(),
    };

    const nextHistory = [...state.tutorHistory, userMsg];
    setTutorHistory(nextHistory);
    if (!promptText) setInput('');

    setIsStreaming(true);
    setStreamingText('');
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const result = await streamTutorChat({
        messages: nextHistory.slice(-10).map((m) => ({
          role: m.role,
          content: m.content,
        })),
        level: state.preferences.level,
        easyHints: state.preferences.easyHints,
        nativeLanguage: state.preferences.nativeLanguage,
        onToken: (partial) => setStreamingText(partial),
        signal: controller.signal,
      });

      const assistantMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: result.text,
        timestamp: new Date().toISOString(),
      };
      setTutorHistory([...nextHistory, assistantMsg]);
      logPracticeTime(1, 10);
    } catch (err) {
      if (err instanceof AIServiceError && err.code === 'aborted') {
        if (streamingText.trim()) {
          setTutorHistory([
            ...nextHistory,
            {
              id: `a-${Date.now()}`,
              role: 'assistant',
              content: streamingText,
              timestamp: new Date().toISOString(),
            },
          ]);
        }
      } else {
        const message =
          err instanceof Error ? err.message : 'Unable to reach DeepSeek right now.';
        if (err instanceof AIServiceError && (err.code === 'unconfigured' || err.code === 'network')) {
          // Graceful fallback so user still gets a helpful response
          const fallbackReply = generateOfflineTutorReply(
            content,
            state.preferences.level,
            state.preferences.easyHints
          );
          setTutorHistory([
            ...nextHistory,
            {
              id: `a-${Date.now()}`,
              role: 'assistant',
              content: fallbackReply,
              timestamp: new Date().toISOString(),
            },
          ]);
          setErrorBanner(
            'Live DeepSeek proxy is offline/unconfigured — answered using Built-in Practice Mode.'
          );
        } else {
          setErrorBanner(message);
        }
      }
    } finally {
      setIsStreaming(false);
      setStreamingText('');
      abortRef.current = null;
    }
  };

  const stopStreaming = () => {
    abortRef.current?.abort();
  };

  return (
    <div className="space-y-4 max-w-4xl mx-auto">
      {/* Header */}
      <div className="surface-card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-indigo-500" />
            AI English Tutor
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            Ask grammar questions, practice conversations, or ask for simpler explanations ({state.preferences.level} level).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`text-xs px-2.5 py-1 rounded-full font-medium ${
              aiStatus.reachable
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
            }`}
          >
            {aiStatus.reachable ? 'DeepSeek Streaming Live' : 'Built-in Coach Fallback'}
          </span>
          {state.tutorHistory.length > 0 && (
            <button
              type="button"
              onClick={() => setTutorHistory([])}
              className="p-2 rounded-xl border border-[var(--border-default)] hover:bg-[var(--bg-subtle)] text-[var(--text-muted)]"
              title="Clear chat history"
              aria-label="Clear chat history"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {errorBanner && (
        <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-700 dark:text-amber-300">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorBanner}</span>
        </div>
      )}

      {/* Quick Prompts */}
      <div className="flex flex-wrap gap-2">
        {QUICK_PROMPTS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={isStreaming}
            onClick={() => void sendMessage(q)}
            className="text-xs px-3 py-1.5 rounded-xl surface-card hover:border-indigo-500/50 transition-colors text-left disabled:opacity-50"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Chat Thread */}
      <div className="surface-card p-4 sm:p-5 min-h-[380px] max-h-[56vh] overflow-y-auto space-y-4">
        {state.tutorHistory.length === 0 && !isStreaming ? (
          <div className="h-72 flex flex-col items-center justify-center text-center space-y-2 px-4">
            <Sparkles className="w-8 h-8 text-indigo-500" />
            <h3 className="font-semibold text-base">Hello! I am your patient English teacher.</h3>
            <p className="text-xs text-[var(--text-muted)] max-w-md">
              Ask me anything—sentence corrections, grammar doubts, natural phrases, or tell me &quot;explain simpler&quot; anytime.
            </p>
          </div>
        ) : (
          <>
            {state.tutorHistory.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                    msg.role === 'user'
                      ? 'bg-indigo-600 text-white rounded-tr-sm'
                      : 'surface-subtle rounded-tl-sm'
                  }`}
                >
                  <div>{msg.content}</div>
                  {msg.role === 'assistant' && (
                    <div className="mt-2 pt-2 border-t border-[var(--border-default)] flex items-center gap-3 text-[11px] text-[var(--text-muted)]">
                      <button
                        type="button"
                        onClick={() => void speakText(msg.content)}
                        className="inline-flex items-center gap-1 hover:text-indigo-500"
                      >
                        <Volume2 className="w-3.5 h-3.5" /> Listen
                      </button>
                      <button
                        type="button"
                        disabled={isStreaming}
                        onClick={() => void sendMessage('Please explain that even simpler with 2 examples.')}
                        className="hover:text-indigo-500"
                      >
                        Explain simpler
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}

            {isStreaming && (
              <div className="flex justify-start">
                <div className="max-w-[85%] surface-subtle rounded-2xl rounded-tl-sm px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap">
                  {streamingText || (
                    <span className="inline-flex items-center gap-2 text-[var(--text-muted)]">
                      <Loader2 className="w-4 h-4 animate-spin" /> Thinking...
                    </span>
                  )}
                </div>
              </div>
            )}
            <div ref={endRef} />
          </>
        )}
      </div>

      {/* Input Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendMessage();
        }}
        className="surface-card p-3 space-y-2"
      >
        <div className="flex gap-2">
          <textarea
            rows={2}
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              if (validationError) setValidationError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void sendMessage();
              }
            }}
            placeholder="Ask any English question, paste a sentence to correct, or start a conversation..."
            className="flex-1 resize-none bg-transparent text-sm px-3 py-2 rounded-xl border border-[var(--border-default)] focus:outline-none focus:border-indigo-500"
          />
          {isStreaming ? (
            <button
              type="button"
              onClick={stopStreaming}
              className="px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold inline-flex items-center gap-1.5"
            >
              <Square className="w-4 h-4" /> Stop
            </button>
          ) : (
            <button
              type="submit"
              className="px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold inline-flex items-center gap-1.5"
            >
              <Send className="w-4 h-4" /> Send
            </button>
          )}
        </div>
        {validationError && <p className="text-xs text-rose-500 px-1">{validationError}</p>}
      </form>
    </div>
  );
};

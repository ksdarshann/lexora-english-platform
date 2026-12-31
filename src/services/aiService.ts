import type {
  GrammarQuestion,
  GrammarTopicId,
  LearningLevel,
  ReadingPassage,
  VocabWord,
  WritingFeedback,
  WritingMode,
} from '../types';

export interface AIServiceStatus {
  configured: boolean;
  proxyUrl: string;
  reachable: boolean | null;
  lastError: string | null;
}

export class AIServiceError extends Error {
  code: 'unconfigured' | 'rate_limit' | 'network' | 'empty' | 'server_error' | 'aborted';

  constructor(
    message: string,
    code: 'unconfigured' | 'rate_limit' | 'network' | 'empty' | 'server_error' | 'aborted'
  ) {
    super(message);
    this.name = 'AIServiceError';
    this.code = code;
  }
}

const RAW_PROXY_URL = (import.meta.env.VITE_AI_PROXY_URL as string | undefined)?.trim() ?? '';

export function getProxyBaseUrl(): string {
  return RAW_PROXY_URL.replace(/\/+$/, '');
}

export function isProxyConfigured(): boolean {
  const url = getProxyBaseUrl();
  return url.length > 0 && (url.startsWith('http://') || url.startsWith('https://'));
}

export async function checkProxyHealth(): Promise<AIServiceStatus> {
  const proxyUrl = getProxyBaseUrl();
  if (!isProxyConfigured()) {
    return {
      configured: false,
      proxyUrl: '',
      reachable: false,
      lastError: 'VITE_AI_PROXY_URL is not configured. Running in Built-in Practice Mode.',
    };
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const res = await fetch(`${proxyUrl}/api/health`, {
      method: 'GET',
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) {
      return {
        configured: true,
        proxyUrl,
        reachable: false,
        lastError: `Proxy returned HTTP ${res.status}`,
      };
    }
    return {
      configured: true,
      proxyUrl,
      reachable: true,
      lastError: null,
    };
  } catch {
    return {
      configured: true,
      proxyUrl,
      reachable: false,
      lastError: 'Proxy is unreachable right now. Built-in Practice Mode remains active.',
    };
  }
}

interface ChatPayloadMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

async function handleErrorResponse(res: Response): Promise<never> {
  if (res.status === 429) {
    throw new AIServiceError(
      'Rate limit reached on the AI service. Please wait a few seconds and try again.',
      'rate_limit'
    );
  }
  let detail = `AI proxy error (HTTP ${res.status})`;
  try {
    const data = (await res.json()) as { error?: string };
    if (data.error) detail = data.error;
  } catch {
    // ignore json parse failure
  }
  throw new AIServiceError(detail, 'server_error');
}

export async function streamTutorChat(params: {
  messages: ChatPayloadMessage[];
  level: LearningLevel;
  hindiSupport: boolean;
  onToken: (partialText: string) => void;
  signal?: AbortSignal;
}): Promise<{ text: string; source: 'ai' | 'offline' }> {
  if (!isProxyConfigured()) {
    throw new AIServiceError(
      'AI proxy URL is not configured. Set VITE_AI_PROXY_URL to enable live DeepSeek streaming.',
      'unconfigured'
    );
  }

  const systemPrompt = [
    'You are Lexora, a warm, patient, encouraging personal English teacher.',
    `The learner is currently at the ${params.level} level.`,
    'Keep explanations clear, structured, and easy to understand.',
    'Always give practical examples and natural everyday alternatives when correcting sentences.',
    params.hindiSupport
      ? 'When helpful (especially for confusing concepts or nuance), include a brief, clear Hindi note in parentheses or a short "Hindi tip" line, while keeping English as the primary teaching language.'
      : 'Teach exclusively in clear, accessible English.',
  ].join(' ');

  try {
    const res = await fetch(`${getProxyBaseUrl()}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: params.signal,
      body: JSON.stringify({
        stream: true,
        temperature: 0.6,
        messages: [{ role: 'system', content: systemPrompt }, ...params.messages],
      }),
    });

    if (!res.ok) {
      await handleErrorResponse(res);
    }

    const contentType = res.headers.get('content-type') ?? '';
    if (!contentType.includes('text/event-stream') || !res.body) {
      const json = (await res.json()) as { content?: string; choices?: { message?: { content?: string } }[] };
      const text = json.content ?? json.choices?.[0]?.message?.content ?? '';
      if (!text.trim()) {
        throw new AIServiceError('The AI service returned an empty response.', 'empty');
      }
      params.onToken(text);
      return { text, source: 'ai' };
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let accumulated = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line || !line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (payload === '[DONE]') continue;
        try {
          const parsed = JSON.parse(payload) as {
            choices?: { delta?: { content?: string } }[];
            delta?: string;
          };
          const chunk = parsed.choices?.[0]?.delta?.content ?? parsed.delta ?? '';
          if (chunk) {
            accumulated += chunk;
            params.onToken(accumulated);
          }
        } catch {
          // Ignore malformed SSE keepalive chunks
        }
      }
    }

    if (!accumulated.trim()) {
      throw new AIServiceError('The AI stream ended with an empty response.', 'empty');
    }
    return { text: accumulated, source: 'ai' };
  } catch (err) {
    if (err instanceof AIServiceError) throw err;
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new AIServiceError('Response generation was stopped.', 'aborted');
    }
    throw new AIServiceError(
      'Unable to reach the DeepSeek proxy right now. Check your Worker URL or internet connection.',
      'network'
    );
  }
}

export async function requestStructuredAI<T>(params: {
  systemPrompt: string;
  userPrompt: string;
  temperature?: number;
}): Promise<T> {
  if (!isProxyConfigured()) {
    throw new AIServiceError('AI proxy is not configured.', 'unconfigured');
  }

  try {
    const res = await fetch(`${getProxyBaseUrl()}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        stream: false,
        temperature: params.temperature ?? 0.3,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content: `${params.systemPrompt} Respond ONLY with valid JSON and no markdown fences.`,
          },
          { role: 'user', content: params.userPrompt },
        ],
      }),
    });

    if (!res.ok) {
      await handleErrorResponse(res);
    }

    const json = (await res.json()) as {
      content?: string;
      choices?: { message?: { content?: string } }[];
    };
    const rawText = (json.content ?? json.choices?.[0]?.message?.content ?? '').trim();
    if (!rawText) {
      throw new AIServiceError('Received an empty response from DeepSeek.', 'empty');
    }

    const cleaned = rawText
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();

    return JSON.parse(cleaned) as T;
  } catch (err) {
    if (err instanceof AIServiceError) throw err;
    if (err instanceof SyntaxError) {
      throw new AIServiceError('AI returned malformed structured data. Please retry.', 'server_error');
    }
    throw new AIServiceError('Could not connect to the AI proxy.', 'network');
  }
}

export async function analyzeWritingWithAI(params: {
  text: string;
  mode: WritingMode;
  level: LearningLevel;
  hindiSupport: boolean;
}): Promise<Omit<WritingFeedback, 'id' | 'date' | 'mode' | 'originalText' | 'source'>> {
  return requestStructuredAI({
    systemPrompt: `You are an expert English writing coach. Analyze the user's ${params.mode} writing for a ${params.level} learner. ${
      params.hindiSupport ? 'Include short Hindi notes in explanations where helpful.' : ''
    } Return JSON matching:
{
  "correctedText": "string",
  "readabilityScore": number (0-100),
  "summary": "string",
  "corrections": [{"original": "string", "corrected": "string", "reason": "string", "category": "grammar|spelling|clarity|vocabulary|tone"}],
  "vocabularyUpgrades": [{"basic": "string", "upgraded": "string", "note": "string"}]
}`,
    userPrompt: `Mode: ${params.mode}\nText:\n${params.text}`,
  });
}

export async function getSpeakingPartnerReplyWithAI(params: {
  scenarioTitle: string;
  userTranscript: string;
  history: { role: 'user' | 'partner'; text: string }[];
  level: LearningLevel;
  hindiSupport: boolean;
}): Promise<{
  partnerReply: string;
  correction: string;
  naturalAlternative: string;
  tip: string;
}> {
  return requestStructuredAI({
    systemPrompt: `You are a friendly English conversation partner practicing the scenario "${params.scenarioTitle}" with a ${params.level} learner. ${
      params.hindiSupport ? 'Add a concise Hindi tip if helpful.' : ''
    } Note: you only receive a speech-to-text transcript, NOT audio acoustics, so focus feedback on grammar, phrasing, clarity, and naturalness—never pretend to score acoustic pronunciation. Return JSON:
{
  "partnerReply": "string (natural next conversational turn + 1 follow-up question)",
  "correction": "string (gentle correction or 'Looks great! No grammar errors.')",
  "naturalAlternative": "string (how a native speaker might say it)",
  "tip": "string"
}`,
    userPrompt: `Conversation so far:\n${params.history
      .slice(-6)
      .map((h) => `${h.role}: ${h.text}`)
      .join('\n')}\n\nLearner just said: "${params.userTranscript}"`,
    temperature: 0.5,
  });
}

export async function generateGrammarQuestionsWithAI(params: {
  topic: GrammarTopicId;
  level: LearningLevel;
  count?: number;
}): Promise<GrammarQuestion[]> {
  const data = await requestStructuredAI<{ questions: Omit<GrammarQuestion, 'id'>[] }>({
    systemPrompt: `Generate ${params.count ?? 5} English grammar questions on topic "${params.topic}" at "${params.level}" level. Mix "mcq" (4 options) and "fill-blank". Return JSON:
{
  "questions": [
    {
      "topic": "${params.topic}",
      "level": "${params.level}",
      "type": "mcq" | "fill-blank",
      "prompt": "string",
      "options": ["opt1", "opt2", "opt3", "opt4"],
      "answer": "string",
      "explanation": "string",
      "explanationHindi": "string"
    }
  ]
}`,
    userPrompt: `Create ${params.count ?? 5} engaging questions for ${params.topic} (${params.level}).`,
    temperature: 0.5,
  });
  return (data.questions ?? []).map((q, idx) => ({
    ...q,
    id: `ai-gram-${Date.now()}-${idx}`,
  }));
}

export async function lookupVocabularyWordWithAI(params: {
  word: string;
  level: LearningLevel;
}): Promise<VocabWord> {
  const res = await requestStructuredAI<Omit<VocabWord, 'id'>>({
    systemPrompt: `You are an English-Hindi vocabulary teacher. Explain the requested English word clearly for a ${params.level} learner. Return JSON:
{
  "word": "string",
  "pronunciation": "/IPA/",
  "partOfSpeech": "noun|verb|adjective|adverb|phrase",
  "meaningEnglish": "simple English definition",
  "meaningHindi": "clear Hindi meaning in Devanagari",
  "examples": ["sentence 1", "sentence 2"],
  "synonyms": ["syn1", "syn2", "syn3"],
  "antonyms": ["ant1", "ant2"],
  "commonUsage": "practical usage note",
  "level": "${params.level}"
}`,
    userPrompt: `Explain the word or phrase: "${params.word}"`,
  });
  return {
    ...res,
    id: `ai-word-${Date.now()}`,
  };
}

export async function generateReadingPassageWithAI(params: {
  category: 'story' | 'news' | 'conversation' | 'business';
  level: LearningLevel;
}): Promise<ReadingPassage> {
  const res = await requestStructuredAI<Omit<ReadingPassage, 'id'>>({
    systemPrompt: `Write an engaging English reading passage (${params.category}, ${params.level} level, 3-4 paragraphs) with Hindi-friendly vocabulary support and 3 comprehension questions. Return JSON:
{
  "title": "string",
  "category": "${params.category}",
  "level": "${params.level}",
  "readMinutes": 3,
  "paragraphs": ["p1", "p2", "p3"],
  "summary": "string",
  "summaryHindi": "string",
  "difficultWords": [{"word": "string", "meaningEnglish": "string", "meaningHindi": "string", "example": "string"}],
  "complexSentences": [{"sentence": "string", "simpleExplanation": "string", "hindiExplanation": "string"}],
  "questions": [{"id": "q1", "question": "string", "options": ["a","b","c","d"], "answer": "exact option text", "explanation": "string"}]
}`,
    userPrompt: `Create a fresh ${params.level} ${params.category} passage.`,
    temperature: 0.65,
  });
  return {
    ...res,
    id: `ai-read-${Date.now()}`,
  };
}

export interface Env {
  DEEPSEEK_API_KEY: string;
  ALLOWED_ORIGIN: string;
  DEEPSEEK_MODEL?: string;
}

interface IncomingMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface ChatRequestBody {
  messages: IncomingMessage[];
  stream?: boolean;
  temperature?: number;
  response_format?: { type: 'json_object' | 'text' };
}

function getCorsHeaders(request: Request, env: Env): Record<string, string> {
  const origin = request.headers.get('Origin') ?? '';
  const allowedList = (env.ALLOWED_ORIGIN ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const allowOrigin =
    allowedList.includes('*') || allowedList.includes(origin)
      ? origin || '*'
      : allowedList[0] ?? '';

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function jsonResponse(
  data: unknown,
  status: number,
  corsHeaders: Record<string, string>
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...corsHeaders,
    },
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const cors = getCorsHeaders(request, env);
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }

    if (url.pathname === '/api/health' && request.method === 'GET') {
      return jsonResponse(
        {
          ok: true,
          configured: Boolean(env.DEEPSEEK_API_KEY),
          model: env.DEEPSEEK_MODEL ?? 'deepseek-chat',
        },
        200,
        cors
      );
    }

    if (url.pathname !== '/api/chat' || request.method !== 'POST') {
      return jsonResponse({ error: 'Not found' }, 404, cors);
    }

    if (!env.DEEPSEEK_API_KEY) {
      return jsonResponse(
        { error: 'DEEPSEEK_API_KEY secret is not configured on the Worker.' },
        503,
        cors
      );
    }

    let body: ChatRequestBody;
    try {
      body = (await request.json()) as ChatRequestBody;
    } catch {
      return jsonResponse({ error: 'Invalid JSON request body.' }, 400, cors);
    }

    if (!Array.isArray(body.messages) || body.messages.length === 0) {
      return jsonResponse({ error: 'messages array is required.' }, 400, cors);
    }

    const sanitizedMessages = body.messages.slice(-20).map((m) => ({
      role: m.role,
      content: String(m.content ?? '').slice(0, 8000),
    }));

    const wantsStream = Boolean(body.stream);
    const temperature =
      typeof body.temperature === 'number'
        ? Math.min(1.2, Math.max(0, body.temperature))
        : 0.5;

    const deepseekPayload: Record<string, unknown> = {
      model: env.DEEPSEEK_MODEL ?? 'deepseek-chat',
      messages: sanitizedMessages,
      stream: wantsStream,
      temperature,
      max_tokens: 1400,
    };

    if (body.response_format) {
      deepseekPayload.response_format = body.response_format;
    }

    try {
      const upstream = await fetch('https://api.deepseek.com/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${env.DEEPSEEK_API_KEY}`,
        },
        body: JSON.stringify(deepseekPayload),
      });

      if (!upstream.ok) {
        const errText = await upstream.text();
        return jsonResponse(
          {
            error:
              upstream.status === 429
                ? 'DeepSeek API rate limit reached. Please try again shortly.'
                : `DeepSeek API error (${upstream.status})`,
            detail: errText.slice(0, 400),
          },
          upstream.status,
          cors
        );
      }

      if (wantsStream && upstream.body) {
        return new Response(upstream.body, {
          status: 200,
          headers: {
            'Content-Type': 'text/event-stream; charset=utf-8',
            'Cache-Control': 'no-cache, no-transform',
            ...cors,
          },
        });
      }

      const data = await upstream.json();
      return jsonResponse(data, 200, cors);
    } catch {
      return jsonResponse(
        { error: 'Upstream connection to DeepSeek failed.' },
        502,
        cors
      );
    }
  },
};

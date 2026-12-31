import { GoogleGenAI } from '@google/genai';
import { findModel, isProviderConfigured, PROVIDER_ENV_VARS, type ProviderId } from './registry.ts';

export interface ChatHistoryTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface ProviderCallParams {
  modelId: string;
  systemInstruction: string;
  userMessage: string;
  history: ChatHistoryTurn[];
  maxOutputTokens: number;
}

export interface ProviderCallResult {
  text: string;
  provider: ProviderId;
  modelId: string;
  inputTokens?: number;
  outputTokens?: number;
}

let cachedGeminiClient: { key: string; client: GoogleGenAI } | null = null;

function getGeminiClient(): GoogleGenAI {
  const key = process.env.GEMINI_API_KEY?.trim() || '';
  if (!cachedGeminiClient || cachedGeminiClient.key !== key) {
    cachedGeminiClient = {
      key,
      client: new GoogleGenAI({
        apiKey: key,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      }),
    };
  }
  return cachedGeminiClient.client;
}

export async function invokeProvider(params: ProviderCallParams): Promise<ProviderCallResult> {
  const spec = findModel(params.modelId);
  if (!spec) {
    throw new Error(`Unknown model "${params.modelId}".`);
  }
  if (!isProviderConfigured(spec.provider)) {
    throw new Error(
      `${spec.providerLabel} is not configured on this server. Add ${PROVIDER_ENV_VARS[spec.provider]} in Settings > Secrets to enable it.`
    );
  }

  switch (spec.provider) {
    case 'gemini':
      return callGemini(spec.id, params);
    case 'openai':
      return callOpenAICompatible(
        'openai',
        'https://api.openai.com/v1/chat/completions',
        process.env.OPENAI_API_KEY || '',
        spec.id,
        params
      );
    case 'deepseek':
      return callOpenAICompatible(
        'deepseek',
        'https://api.deepseek.com/v1/chat/completions',
        process.env.DEEPSEEK_API_KEY || '',
        spec.id,
        params
      );
    case 'anthropic':
      return callAnthropic(spec.id, params);
    default:
      throw new Error(`Unsupported provider: ${spec.provider}`);
  }
}

const PROVIDER_TIMEOUT_MS = 48_000;

function withTimeout<T>(promise: Promise<T>, label: string, ms = PROVIDER_TIMEOUT_MS): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return new Promise<T>((resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`Request timed out: ${label} did not finish within ${Math.round(ms / 1000)}s. Try Gemini 3.5 Flash Lite or a shorter Answer Depth.`));
    }, ms);
    promise.then(
      (val) => {
        if (timer) clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        if (timer) clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function callGemini(modelId: string, params: ProviderCallParams): Promise<ProviderCallResult> {
  const client = getGeminiClient();
  const conversationBlocks = [
    ...params.history.slice(-12).map((h) => ({
      type: h.role === 'user' ? ('user_input' as const) : ('model_output' as const),
      content: [{ type: 'text' as const, text: h.content }],
    })),
    {
      type: 'user_input' as const,
      content: [{ type: 'text' as const, text: params.userMessage }],
    },
  ];

  const interaction = await withTimeout(
    client.interactions.create({
      model: modelId,
      input: conversationBlocks,
      system_instruction: params.systemInstruction,
      store: false,
    }),
    `Gemini (${modelId})`
  );

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error('Gemini returned an empty response. Please rephrase your question and try again.');
  }

  return {
    text,
    provider: 'gemini',
    modelId,
  };
}

async function callOpenAICompatible(
  provider: 'openai' | 'deepseek',
  endpoint: string,
  apiKey: string,
  modelId: string,
  params: ProviderCallParams
): Promise<ProviderCallResult> {
  const isReasoningModel = modelId.startsWith('o3') || modelId.includes('reasoner');
  const messages = [
    { role: isReasoningModel && provider === 'openai' ? 'developer' : 'system', content: params.systemInstruction },
    ...params.history.slice(-12).map((h) => ({ role: h.role, content: h.content })),
    { role: 'user', content: params.userMessage },
  ];

  const body: Record<string, unknown> = {
    model: modelId,
    messages,
  };
  if (isReasoningModel && provider === 'openai') {
    body.max_completion_tokens = params.maxOutputTokens;
  } else {
    body.max_tokens = params.maxOutputTokens;
  }

  const response = await withTimeout(
    fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey.trim()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
    }),
    `${provider === 'openai' ? 'OpenAI' : 'DeepSeek'} (${modelId})`
  );

  const data = (await response.json().catch(() => ({}))) as {
    error?: { message?: string };
    choices?: { message?: { content?: string } }[];
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };

  if (!response.ok) {
    const errMsg = data.error?.message || `Provider returned HTTP ${response.status}.`;
    throw new Error(`${provider === 'openai' ? 'OpenAI' : 'DeepSeek'} error: ${errMsg}`);
  }

  const text = data.choices?.[0]?.message?.content?.trim();
  if (!text) {
    throw new Error(`${provider === 'openai' ? 'OpenAI' : 'DeepSeek'} returned an empty response.`);
  }

  return {
    text,
    provider,
    modelId,
    inputTokens: data.usage?.prompt_tokens,
    outputTokens: data.usage?.completion_tokens,
  };
}

async function callAnthropic(modelId: string, params: ProviderCallParams): Promise<ProviderCallResult> {
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim() || '';
  const messages = [
    ...params.history.slice(-12).map((h) => ({ role: h.role, content: h.content })),
    { role: 'user', content: params.userMessage },
  ];

  const response = await withTimeout(
    fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: modelId,
        max_tokens: params.maxOutputTokens,
        system: params.systemInstruction,
        messages,
      }),
      signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
    }),
    `Anthropic (${modelId})`
  );

  const data = (await response.json().catch(() => ({}))) as {
    error?: { message?: string };
    content?: { type: string; text?: string }[];
    usage?: { input_tokens?: number; output_tokens?: number };
  };

  if (!response.ok) {
    const errMsg = data.error?.message || `Provider returned HTTP ${response.status}.`;
    throw new Error(`Anthropic error: ${errMsg}`);
  }

  const text = (data.content || [])
    .filter((c) => c.type === 'text' && typeof c.text === 'string')
    .map((c) => c.text)
    .join('\n')
    .trim();

  if (!text) {
    throw new Error('Anthropic returned an empty response.');
  }

  return {
    text,
    provider: 'anthropic',
    modelId,
    inputTokens: data.usage?.input_tokens,
    outputTokens: data.usage?.output_tokens,
  };
}

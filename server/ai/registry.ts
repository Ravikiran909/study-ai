export type ProviderId = 'gemini' | 'openai' | 'anthropic' | 'deepseek';
export type ModelCapability = 'reasoning' | 'coding' | 'math' | 'long_context' | 'fast' | 'general';

export interface AiModelSpec {
  id: string;
  provider: ProviderId;
  providerLabel: string;
  name: string;
  description: string;
  capabilities: ModelCapability[];
  maxOutputTokens: number;
  defaultFor?: ('general' | 'reasoning' | 'coding' | 'fast' | 'long_context')[];
}

export interface PublicModelInfo extends AiModelSpec {
  available: boolean;
  statusNote: string;
}

export interface ProviderStatus {
  id: ProviderId;
  label: string;
  envVar: string;
  configured: boolean;
  modelCount: number;
}

const PLACEHOLDER_PREFIXES = ['MY_', 'YOUR_', 'REPLACE_'];

function isKeyConfigured(envVar: string): boolean {
  const val = process.env[envVar]?.trim();
  if (!val || val.length < 8) return false;
  return !PLACEHOLDER_PREFIXES.some((p) => val.toUpperCase().startsWith(p));
}

export const PROVIDER_ENV_VARS: Record<ProviderId, string> = {
  gemini: 'GEMINI_API_KEY',
  openai: 'OPENAI_API_KEY',
  anthropic: 'ANTHROPIC_API_KEY',
  deepseek: 'DEEPSEEK_API_KEY',
};

export const PROVIDER_LABELS: Record<ProviderId, string> = {
  gemini: 'Google Gemini',
  openai: 'OpenAI GPT',
  anthropic: 'Anthropic Claude',
  deepseek: 'DeepSeek',
};

export const MODEL_REGISTRY: AiModelSpec[] = [
  // Google Gemini (free-tier compatible)
  {
    id: 'gemini-3.5-flash-lite',
    provider: 'gemini',
    providerLabel: 'Google Gemini',
    name: 'Gemini 3.5 Flash Lite',
    description: 'Fast, reliable tutoring model for detailed explanations, math, coding, and document Q&A without timeouts.',
    capabilities: ['general', 'reasoning', 'math', 'coding', 'long_context', 'fast'],
    maxOutputTokens: 8192,
    defaultFor: ['general', 'reasoning', 'coding', 'long_context', 'fast'],
  },
  {
    id: 'gemini-helium',
    provider: 'gemini',
    providerLabel: 'Google Gemini',
    name: 'Gemini Helium',
    description: 'Higher-latency Gemini model (typically 25–60s). Best for shorter targeted prompts.',
    capabilities: ['general', 'reasoning', 'math', 'coding', 'long_context'],
    maxOutputTokens: 8192,
  },

  // OpenAI GPT
  {
    id: 'gpt-4o',
    provider: 'openai',
    providerLabel: 'OpenAI GPT',
    name: 'GPT-4o',
    description: 'Versatile flagship model for detailed explanations, coding, and structured academic analysis.',
    capabilities: ['general', 'coding', 'math', 'long_context'],
    maxOutputTokens: 4096,
  },
  {
    id: 'gpt-4o-mini',
    provider: 'openai',
    providerLabel: 'OpenAI GPT',
    name: 'GPT-4o Mini',
    description: 'Fast, lightweight model for concise explanations and everyday tutoring.',
    capabilities: ['fast', 'general'],
    maxOutputTokens: 2048,
  },
  {
    id: 'o3-mini',
    provider: 'openai',
    providerLabel: 'OpenAI GPT',
    name: 'o3-mini',
    description: 'Reasoning-optimized model tailored for multi-step mathematics, proofs, and algorithms.',
    capabilities: ['reasoning', 'math', 'coding'],
    maxOutputTokens: 4096,
  },

  // Anthropic Claude
  {
    id: 'claude-sonnet-4-20250514',
    provider: 'anthropic',
    providerLabel: 'Anthropic Claude',
    name: 'Claude Sonnet 4',
    description: 'Strong technical writing, clear pedagogy, code architecture explanations, and long-context analysis.',
    capabilities: ['general', 'coding', 'reasoning', 'long_context'],
    maxOutputTokens: 4096,
  },
  {
    id: 'claude-3-5-haiku-20241022',
    provider: 'anthropic',
    providerLabel: 'Anthropic Claude',
    name: 'Claude 3.5 Haiku',
    description: 'Responsive model for fast homework check-ins and concise study summaries.',
    capabilities: ['fast', 'general'],
    maxOutputTokens: 2048,
  },

  // DeepSeek
  {
    id: 'deepseek-chat',
    provider: 'deepseek',
    providerLabel: 'DeepSeek',
    name: 'DeepSeek Chat',
    description: 'Strong general academic and programming tutor with clear worked code examples.',
    capabilities: ['general', 'coding', 'long_context'],
    maxOutputTokens: 4096,
  },
  {
    id: 'deepseek-reasoner',
    provider: 'deepseek',
    providerLabel: 'DeepSeek',
    name: 'DeepSeek Reasoner',
    description: 'Step-by-step reasoning model suited for mathematics, physics derivations, and hard debugging.',
    capabilities: ['reasoning', 'math', 'coding'],
    maxOutputTokens: 4096,
  },
];

export function isProviderConfigured(provider: ProviderId): boolean {
  return isKeyConfigured(PROVIDER_ENV_VARS[provider]);
}

export function getPublicModelRegistry(): {
  models: PublicModelInfo[];
  providers: ProviderStatus[];
} {
  const models: PublicModelInfo[] = MODEL_REGISTRY.map((m) => {
    const available = isProviderConfigured(m.provider);
    return {
      ...m,
      available,
      statusNote: available
        ? 'Connected via server environment'
        : `Add ${PROVIDER_ENV_VARS[m.provider]} in Settings > Secrets to enable`,
    };
  });

  const providers: ProviderStatus[] = (Object.keys(PROVIDER_ENV_VARS) as ProviderId[]).map((id) => ({
    id,
    label: PROVIDER_LABELS[id],
    envVar: PROVIDER_ENV_VARS[id],
    configured: isProviderConfigured(id),
    modelCount: MODEL_REGISTRY.filter((m) => m.provider === id).length,
  }));

  return { models, providers };
}

export function findModel(modelId: string): AiModelSpec | undefined {
  return MODEL_REGISTRY.find((m) => m.id === modelId);
}

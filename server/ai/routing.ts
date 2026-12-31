import {
  findModel,
  isProviderConfigured,
  MODEL_REGISTRY,
  type AiModelSpec,
  type ModelCapability,
} from './registry.ts';
import type { ResponseLength } from './prompts.ts';

export interface RouteDecision {
  model: AiModelSpec;
  autoSelected: boolean;
  reason: string;
}

const MATH_REGEX = /\b(calculus|integral|derivative|matrix|eigenvalue|algebra|trigonometr|theorem|proof|equation|probability|variance|differential|linear algebra|laplace|fourier|solve|derive)\b/i;
const CODE_REGEX = /\b(code|program|python|java|c\+\+|javascript|typescript|sql|query|algorithm|data structure|binary tree|graph|recursion|debug|compile|react|html|css|machine learning|complexity|big-o)\b/i;

export function selectModelForRequest(params: {
  requestedModelId: string;
  subject: string;
  message: string;
  responseLength: ResponseLength;
  hasDocument: boolean;
}): RouteDecision {
  const { requestedModelId, subject, message, responseLength, hasDocument } = params;

  // Manual selection: NEVER silently switch providers/models!
  if (requestedModelId && requestedModelId !== 'auto') {
    const chosen = findModel(requestedModelId);
    if (!chosen) {
      throw new Error(`Requested model "${requestedModelId}" is not in the model registry.`);
    }
    if (!isProviderConfigured(chosen.provider)) {
      throw new Error(
        `Selected provider "${chosen.providerLabel}" (${chosen.name}) is not currently configured. Please pick an available model or configure its API key in Settings > Secrets.`
      );
    }
    return {
      model: chosen,
      autoSelected: false,
      reason: `Manually selected ${chosen.name} (${chosen.providerLabel})`,
    };
  }

  // Automatic routing across actually configured models only
  const configured = MODEL_REGISTRY.filter((m) => isProviderConfigured(m.provider));
  if (configured.length === 0) {
    throw new Error('No AI provider API keys are configured on the server.');
  }

  let needed: ModelCapability = 'general';
  let reason = 'General academic tutoring';

  if (hasDocument) {
    needed = 'long_context';
    reason = 'Document Q&A routed to long-context model';
  } else if (subject === 'Mathematics' || subject === 'Physics' || MATH_REGEX.test(message)) {
    needed = 'math';
    reason = 'Mathematics / scientific reasoning task';
  } else if (subject === 'Programming' || subject === 'Computer Science' || CODE_REGEX.test(message)) {
    needed = 'coding';
    reason = 'Programming / CS task routed to coding-capable model';
  } else if (responseLength === 'quick') {
    needed = 'fast';
    reason = 'Quick answer routed to low-latency model';
  }

  // Prefer default model for the capability, else any configured model with it, else first configured
  const picked =
    configured.find((m) => m.capabilities.includes(needed) && m.defaultFor?.includes('general') && needed !== 'fast') ||
    configured.find((m) => m.defaultFor?.includes(needed === 'math' ? 'reasoning' : needed)) ||
    configured.find((m) => m.capabilities.includes(needed)) ||
    configured[0];

  return {
    model: picked,
    autoSelected: true,
    reason: `${reason} → ${picked.name}`,
  };
}

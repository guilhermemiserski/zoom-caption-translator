import { languagePromptName } from "./languages";
import type { AppSettings } from "./types";

type OpenAIErrorBody = {
  error?: {
    message?: string;
  };
};

type OpenAIChatCompletion = {
  choices?: Array<{
    message?: {
      content?: string | null;
    };
  }>;
  error?: {
    message?: string;
  };
};

const cache: Map<string, string> = new Map();
const inflight: Map<string, Promise<string>> = new Map();
const MAX_CACHE_ENTRIES: number = 300;

function cacheKey(source: string, target: string, text: string): string {
  return `${source}|${target}|${text}`;
}

function remember(key: string, value: string): void {
  cache.set(key, value);
  if (cache.size > MAX_CACHE_ENTRIES) {
    const oldest: string | undefined = cache.keys().next().value;
    if (oldest !== undefined) {
      cache.delete(oldest);
    }
  }
}

export async function translateWithOpenAI(
  text: string,
  settings: AppSettings
): Promise<string> {
  const key: string = cacheKey(
    settings.sourceLanguage,
    settings.targetLanguage,
    text
  );
  const cached: string | undefined = cache.get(key);
  if (cached !== undefined) {
    return cached;
  }

  const pending: Promise<string> | undefined = inflight.get(key);
  if (pending !== undefined) {
    return pending;
  }

  const request: Promise<string> = requestOpenAI(text, settings, key);
  inflight.set(key, request);
  try {
    return await request;
  } finally {
    inflight.delete(key);
  }
}

async function requestOpenAI(
  text: string,
  settings: AppSettings,
  key: string
): Promise<string> {
  if (!settings.apiKey.trim()) {
    throw new Error("Configure a chave da OpenAI nas opções da extensão.");
  }

  const sourceName: string = languagePromptName(settings.sourceLanguage);
  const targetName: string = languagePromptName(settings.targetLanguage);

  const response: Response = await fetch(
    "https://api.openai.com/v1/chat/completions",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${settings.apiKey.trim()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: settings.model.trim() || "gpt-4o-mini",
        temperature: 0.2,
        max_tokens: 400,
        messages: [
          {
            role: "system",
            content: `You translate live meeting captions from ${sourceName} to ${targetName}. Return only the translation. Keep names, numbers, and technical terms. Do not add quotes, labels, or explanations.`,
          },
          {
            role: "user",
            content: text,
          },
        ],
      }),
    }
  );

  const raw: string = await response.text();
  let parsed: OpenAIChatCompletion | OpenAIErrorBody = {};
  try {
    parsed = JSON.parse(raw) as OpenAIChatCompletion;
  } catch {
    parsed = {};
  }

  if (!response.ok) {
    const message: string =
      parsed.error?.message || raw.slice(0, 180) || `HTTP ${response.status}`;
    throw new Error(message);
  }

  const translated: string =
    parsed.choices?.[0]?.message?.content?.trim() ?? "";
  if (!translated) {
    throw new Error("A OpenAI devolveu uma tradução vazia.");
  }

  remember(key, translated);
  return translated;
}

import { browser } from "wxt/browser";
import { DEFAULT_SETTINGS, type AppSettings, type TranslationProvider } from "./types";

function asString(value: unknown, fallback: string): string {
  return typeof value === "string" ? value : fallback;
}

function asBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function asProvider(value: unknown, apiKey: string): TranslationProvider {
  if (value === "chrome" || value === "openai") {
    return value;
  }
  return apiKey.trim().length > 0 ? "openai" : DEFAULT_SETTINGS.provider;
}

export function normalizeSettings(value: unknown): AppSettings {
  const record: Record<string, unknown> =
    typeof value === "object" && value !== null
      ? (value as Record<string, unknown>)
      : {};

  const apiKey: string = asString(record.apiKey, DEFAULT_SETTINGS.apiKey);

  return {
    enabled: asBoolean(record.enabled, DEFAULT_SETTINGS.enabled),
    provider: asProvider(record.provider, apiKey),
    apiKey,
    model: asString(record.model, DEFAULT_SETTINGS.model) || DEFAULT_SETTINGS.model,
    sourceLanguage:
      asString(record.sourceLanguage, DEFAULT_SETTINGS.sourceLanguage) ||
      DEFAULT_SETTINGS.sourceLanguage,
    targetLanguage:
      asString(record.targetLanguage, DEFAULT_SETTINGS.targetLanguage) ||
      DEFAULT_SETTINGS.targetLanguage,
  };
}

export async function getSettings(): Promise<AppSettings> {
  const stored: Record<string, unknown> = await browser.storage.local.get([
    "enabled",
    "provider",
    "apiKey",
    "model",
    "sourceLanguage",
    "targetLanguage",
  ]);
  return normalizeSettings(stored);
}

export async function saveSettings(
  patch: Partial<AppSettings>
): Promise<AppSettings> {
  const current: AppSettings = await getSettings();
  const next: AppSettings = {
    ...current,
    ...patch,
  };
  await browser.storage.local.set(next);
  return next;
}

export function subscribeToSettings(
  listener: (settings: AppSettings) => void
): () => void {
  const settingKeys: string[] = [
    "enabled",
    "provider",
    "apiKey",
    "model",
    "sourceLanguage",
    "targetLanguage",
  ];

  const handler = (
    changes: Record<string, { newValue?: unknown }>,
    areaName: string
  ): void => {
    if (areaName !== "local") {
      return;
    }
    const settingsChanged: boolean = settingKeys.some(
      (key: string) => key in changes
    );
    if (!settingsChanged) {
      return;
    }
    void getSettings().then(listener);
  };

  browser.storage.onChanged.addListener(handler);
  return (): void => {
    browser.storage.onChanged.removeListener(handler);
  };
}

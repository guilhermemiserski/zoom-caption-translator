import type { AppSettings, ContentStatus } from "./types";

export type TranslateMessage = {
  type: "TRANSLATE";
  requestId: string;
  text: string;
  sourceLanguage: string;
  targetLanguage: string;
};

export type GetSettingsMessage = {
  type: "GET_SETTINGS";
};

export type SaveSettingsMessage = {
  type: "SAVE_SETTINGS";
  settings: Partial<AppSettings>;
};

export type ReportStatusMessage = {
  type: "REPORT_STATUS";
  status: ContentStatus;
};

export type GetStatusMessage = {
  type: "GET_STATUS";
  tabId?: number;
};

export type ExtensionMessage =
  | TranslateMessage
  | GetSettingsMessage
  | SaveSettingsMessage
  | ReportStatusMessage
  | GetStatusMessage;

export type TranslateSuccess = {
  ok: true;
  translated: string;
};

export type TranslateFailure = {
  ok: false;
  error: string;
};

export type TranslateResponse = TranslateSuccess | TranslateFailure;

export function isExtensionMessage(value: unknown): value is ExtensionMessage {
  if (typeof value !== "object" || value === null || !("type" in value)) {
    return false;
  }
  const type: unknown = (value as { type: unknown }).type;
  return (
    type === "TRANSLATE" ||
    type === "GET_SETTINGS" ||
    type === "SAVE_SETTINGS" ||
    type === "REPORT_STATUS" ||
    type === "GET_STATUS"
  );
}

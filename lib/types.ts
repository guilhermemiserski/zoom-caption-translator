export type TranslationProvider = "chrome" | "openai";

export type AppSettings = {
  enabled: boolean;
  provider: TranslationProvider;
  apiKey: string;
  model: string;
  sourceLanguage: string;
  targetLanguage: string;
};

export type CaptionState =
  | "idle"
  | "waiting_for_meeting"
  | "waiting_for_captions"
  | "captions_detected"
  | "translating"
  | "error";

export type ContentStatus = {
  state: CaptionState;
  meetingFound: boolean;
  captionsFound: boolean;
  lastOriginal: string;
  lastTranslated: string;
  error: string;
  frameUrl: string;
};

export type OverlayLine = {
  id: string;
  speaker: string;
  original: string;
  translated: string;
  isPartial: boolean;
};

export const DEFAULT_SETTINGS: AppSettings = {
  enabled: true,
  provider: "chrome",
  apiKey: "",
  model: "gpt-4o-mini",
  sourceLanguage: "en",
  targetLanguage: "pt-BR",
};

export const DEFAULT_STATUS: ContentStatus = {
  state: "idle",
  meetingFound: false,
  captionsFound: false,
  lastOriginal: "",
  lastTranslated: "",
  error: "",
  frameUrl: "",
};

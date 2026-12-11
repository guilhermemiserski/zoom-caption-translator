import { browser } from "wxt/browser";
import { translateWithChrome } from "./chrome-translator";
import { shouldIgnoreCaption, normalizeCaption } from "./ignore-text";
import type { TranslateMessage, TranslateResponse } from "./messages";
import { TranslationOverlay } from "./overlay";
import { getSettings } from "./settings";
import type { AppSettings, ContentStatus } from "./types";

const CAPTION_ITEM_SELECTORS: string[] = [
  ".live-transcription-subtitle__item",
  ".cc-caption",
];

const CAPTION_BOX_SELECTORS: string[] = [
  ".live-transcription-subtitle__box",
  "#live-transcription-subtitle",
  ".live-transcription-subtitle__on-open",
  ".captions-box",
];

const MEETING_SELECTORS: string[] = [
  ".meeting-client-inner",
  ".footer__btns-container",
  ...CAPTION_BOX_SELECTORS,
];

const SPEAKER_SELECTOR =
  '[data-testid*="speaker"], [class*="speaker"], [aria-label*="speaker" i]';

const EXTRACT_DEBOUNCE_MS = 50;
const TRANSLATE_DEBOUNCE_MS = 400;
const TRANSLATE_MAX_WAIT_MS = 1200;
const FINALIZE_MS = 1500;
const POLL_MS = 900;
const STATUS_RANK: Record<ContentStatus["state"], number> = {
  idle: 0,
  waiting_for_meeting: 1,
  waiting_for_captions: 2,
  captions_detected: 3,
  translating: 4,
  error: 3,
};

export function isZoomWebClientRoute(): boolean {
  return window.location.pathname.includes("/wc/");
}

export function isTopLevelZoomShell(): boolean {
  if (window !== window.top) {
    return false;
  }
  const frame: Element | null = document.querySelector("iframe#webclient");
  return frame instanceof HTMLIFrameElement && !hasMeetingSurface(document);
}

export function hasMeetingSurface(root: ParentNode): boolean {
  return MEETING_SELECTORS.some((selector: string) =>
    Boolean(root.querySelector(selector))
  );
}

type ExtractedCaption = {
  speaker: string;
  text: string;
};

function isSameUtterance(previous: string, next: string): boolean {
  if (!previous || !next) {
    return true;
  }
  if (next.startsWith(previous) || previous.startsWith(next)) {
    return true;
  }
  const tail: string = previous.slice(-40);
  return tail.length >= 12 && next.includes(tail);
}

function splitSpeakerAndText(raw: string): ExtractedCaption {
  const colonIndex: number = raw.indexOf(":");
  if (colonIndex > 0 && colonIndex < 48) {
    const speaker: string = raw.slice(0, colonIndex).trim();
    const text: string = raw.slice(colonIndex + 1).trim();
    if (speaker.length > 0 && speaker.split(" ").length <= 5) {
      return { speaker, text };
    }
  }
  return { speaker: "", text: raw };
}

function speakerFromElement(element: Element): string {
  const speakerEl: Element | null =
    element.querySelector(SPEAKER_SELECTOR) ??
    element.parentElement?.querySelector(SPEAKER_SELECTOR) ??
    null;
  return normalizeCaption(speakerEl?.textContent ?? "");
}

function extractLatestCaption(root: ParentNode): ExtractedCaption | null {
  const items: Element[] = CAPTION_ITEM_SELECTORS.flatMap((selector: string) =>
    Array.from(root.querySelectorAll(selector))
  );

  for (let index: number = items.length - 1; index >= 0; index -= 1) {
    const item: Element | undefined = items[index];
    if (item === undefined) {
      continue;
    }
    const raw: string = normalizeCaption(item.textContent ?? "");
    if (shouldIgnoreCaption(raw)) {
      continue;
    }
    const speaker: string = speakerFromElement(item);
    const parsed: ExtractedCaption = speaker
      ? { speaker, text: raw }
      : splitSpeakerAndText(raw);
    if (!shouldIgnoreCaption(parsed.text)) {
      return parsed;
    }
  }

  for (const selector of CAPTION_BOX_SELECTORS) {
    const box: Element | null = root.querySelector(selector);
    const raw: string = normalizeCaption(box?.textContent ?? "");
    if (!raw || shouldIgnoreCaption(raw)) {
      continue;
    }
    return splitSpeakerAndText(raw);
  }

  return null;
}

export class CaptionPipeline {
  private readonly overlay: TranslationOverlay;
  private observer: MutationObserver | null = null;
  private extractTimer: number | null = null;
  private debounceTimer: number | null = null;
  private finalizeTimer: number | null = null;
  private pollTimer: number | null = null;
  private firstPendingAt: number | null = null;
  private requestSeq: number = 0;
  private currentId: string = crypto.randomUUID();
  private currentSpeaker: string = "";
  private currentText: string = "";
  private lastSeenText: string = "";
  private lastTranslatedOriginal: string = "";
  private missingKeyWarned: boolean = false;
  private settings: AppSettings | null = null;
  private status: ContentStatus = {
    state: "waiting_for_meeting",
    meetingFound: false,
    captionsFound: false,
    lastOriginal: "",
    lastTranslated: "",
    error: "",
    frameUrl: window.location.href,
  };

  constructor(overlay: TranslationOverlay) {
    this.overlay = overlay;
  }

  async start(): Promise<void> {
    this.settings = await getSettings();
    this.observe();
    this.pollTimer = window.setInterval(() => {
      this.extractAndHandle();
    }, POLL_MS);
    this.extractAndHandle();
  }

  stop(): void {
    this.observer?.disconnect();
    this.observer = null;
    if (this.extractTimer !== null) {
      window.clearTimeout(this.extractTimer);
    }
    if (this.debounceTimer !== null) {
      window.clearTimeout(this.debounceTimer);
    }
    if (this.finalizeTimer !== null) {
      window.clearTimeout(this.finalizeTimer);
    }
    if (this.pollTimer !== null) {
      window.clearInterval(this.pollTimer);
    }
    this.extractTimer = null;
    this.debounceTimer = null;
    this.finalizeTimer = null;
    this.pollTimer = null;
    this.overlay.unmount();
  }

  setSettings(settings: AppSettings): void {
    this.settings = settings;
    if (settings.provider === "openai" && !settings.apiKey.trim()) {
      this.overlay.setBanner(
        "Configure a chave da OpenAI nas opções da extensão."
      );
    } else {
      this.overlay.setBanner("");
      this.missingKeyWarned = false;
    }
  }

  getStatus(): ContentStatus {
    return this.status;
  }

  private observe(): void {
    this.observer = new MutationObserver(() => {
      this.scheduleExtract();
    });
    const root: Element = document.body ?? document.documentElement;
    this.observer.observe(root, {
      subtree: true,
      childList: true,
      characterData: true,
    });
  }

  private scheduleExtract(): void {
    if (this.extractTimer !== null) {
      return;
    }
    this.extractTimer = window.setTimeout(() => {
      this.extractTimer = null;
      this.extractAndHandle();
    }, EXTRACT_DEBOUNCE_MS);
  }

  private extractAndHandle(): void {
    if (isTopLevelZoomShell()) {
      this.overlay.unmount();
      return;
    }

    const meetingFound: boolean = hasMeetingSurface(document);
    const extracted: ExtractedCaption | null = extractLatestCaption(document);
    const onMeetingRoute: boolean = isZoomWebClientRoute();

    if (!meetingFound && extracted === null && !onMeetingRoute) {
      this.overlay.unmount();
      return;
    }

    this.overlay.mount();

    if (!meetingFound && extracted === null) {
      this.updateStatus({
        state: "waiting_for_meeting",
        meetingFound: false,
        captionsFound: false,
      });
      this.overlay.setStatus("Aguardando reunião");
      return;
    }

    if (extracted === null) {
      this.updateStatus({
        state: "waiting_for_captions",
        meetingFound: true,
        captionsFound: false,
      });
      this.overlay.setStatus("Ligue as closed captions no Zoom");
      return;
    }

    if (extracted.text === this.lastSeenText) {
      this.updateStatus({
        state:
          this.status.state === "translating"
            ? "translating"
            : "captions_detected",
        meetingFound: true,
        captionsFound: true,
      });
      return;
    }

    this.lastSeenText = extracted.text;
    this.handleCaption(extracted);
  }

  private handleCaption(extracted: ExtractedCaption): void {
    const sameLine: boolean = isSameUtterance(
      this.currentText,
      extracted.text
    );
    if (!sameLine && this.currentText) {
      void this.translateSnapshot(
        this.currentId,
        this.currentSpeaker,
        this.currentText,
        true
      );
      this.currentId = crypto.randomUUID();
      this.lastTranslatedOriginal = "";
    }

    this.currentSpeaker = extracted.speaker || this.currentSpeaker;
    this.currentText = extracted.text;
    this.overlay.upsertLine({
      id: this.currentId,
      speaker: this.currentSpeaker,
      original: this.currentText,
      translated: "",
      isPartial: true,
    });
    this.updateStatus({
      state: "captions_detected",
      meetingFound: true,
      captionsFound: true,
      lastOriginal: this.currentText,
    });
    this.overlay.setStatus("Legendas detectadas");
    this.scheduleTranslate();
    this.scheduleFinalize();
  }

  private scheduleTranslate(): void {
    if (this.debounceTimer !== null) {
      window.clearTimeout(this.debounceTimer);
    }
    const now: number = Date.now();
    if (this.firstPendingAt === null) {
      this.firstPendingAt = now;
    }
    const waited: number = now - this.firstPendingAt;
    const delay: number =
      waited >= TRANSLATE_MAX_WAIT_MS ? 0 : TRANSLATE_DEBOUNCE_MS;
    this.debounceTimer = window.setTimeout(() => {
      this.debounceTimer = null;
      this.firstPendingAt = null;
      void this.translateCurrent(false);
    }, delay);
  }

  private scheduleFinalize(): void {
    if (this.finalizeTimer !== null) {
      window.clearTimeout(this.finalizeTimer);
    }
    this.finalizeTimer = window.setTimeout(() => {
      this.finalizeTimer = null;
      void this.translateCurrent(true);
    }, FINALIZE_MS);
  }

  private async translateCurrent(isFinal: boolean): Promise<void> {
    await this.translateSnapshot(
      this.currentId,
      this.currentSpeaker,
      this.currentText,
      isFinal
    );
  }

  private async translateSnapshot(
    id: string,
    speaker: string,
    text: string,
    isFinal: boolean
  ): Promise<void> {
    if (!text || text === this.lastTranslatedOriginal) {
      if (isFinal && id === this.currentId) {
        this.markFinal(id);
      }
      return;
    }

    const settings: AppSettings = this.settings ?? (await getSettings());
    this.settings = settings;
    if (!settings.enabled) {
      return;
    }
    if (settings.provider === "openai" && !settings.apiKey.trim()) {
      if (!this.missingKeyWarned) {
        this.overlay.setBanner(
          "Configure a chave da OpenAI nas opções da extensão."
        );
        this.missingKeyWarned = true;
      }
      this.updateStatus({
        state: "error",
        error: "API key ausente",
      });
      return;
    }

    const seq: number = ++this.requestSeq;
    this.updateStatus({ state: "translating" });
    this.overlay.setStatus("Traduzindo…");

    const response: TranslateResponse = await this.requestTranslation(
      text,
      settings
    );

    if (
      !isFinal &&
      id === this.currentId &&
      seq !== this.requestSeq &&
      this.currentText !== text &&
      this.currentText.startsWith(text)
    ) {
      return;
    }

    if (!response.ok) {
      if (id === this.currentId) {
        this.overlay.setBanner(response.error);
        this.updateStatus({
          state: "error",
          error: response.error,
          lastOriginal: text,
        });
        this.overlay.setStatus("Erro na tradução");
      }
      return;
    }

    this.overlay.upsertLine({
      id,
      speaker,
      original: text,
      translated: response.translated,
      isPartial: !isFinal,
    });

    if (id !== this.currentId) {
      return;
    }

    this.overlay.setBanner("");
    this.lastTranslatedOriginal = text;
    this.updateStatus({
      state: "captions_detected",
      captionsFound: true,
      meetingFound: true,
      lastOriginal: text,
      lastTranslated: response.translated,
      error: "",
    });
    this.overlay.setStatus(isFinal ? "Traduzido" : "Traduzindo…");
  }

  private markFinal(id: string): void {
    this.overlay.upsertLine({
      id,
      speaker: this.currentSpeaker,
      original: this.currentText,
      translated: this.status.lastTranslated,
      isPartial: false,
    });
  }

  private async requestTranslation(
    text: string,
    settings: AppSettings
  ): Promise<TranslateResponse> {
    if (settings.provider === "chrome") {
      try {
        const translated: string = await translateWithChrome(
          text,
          settings.sourceLanguage,
          settings.targetLanguage,
          (loaded: number) => {
            const percent: number = Math.round(Math.min(1, Math.max(0, loaded)) * 100);
            this.overlay.setBanner(
              `Baixando o modelo de tradução do Chrome… ${percent}%`
            );
          }
        );
        return { ok: true, translated };
      } catch (error: unknown) {
        const messageText: string =
          error instanceof Error ? error.message : "Falha ao traduzir.";
        return { ok: false, error: messageText };
      }
    }

    const message: TranslateMessage = {
      type: "TRANSLATE",
      requestId: crypto.randomUUID(),
      text,
      sourceLanguage: settings.sourceLanguage,
      targetLanguage: settings.targetLanguage,
    };

    try {
      const response: unknown = await browser.runtime.sendMessage(message);
      if (
        typeof response === "object" &&
        response !== null &&
        "ok" in response
      ) {
        return response as TranslateResponse;
      }
      return { ok: false, error: "Resposta inválida do service worker." };
    } catch (error: unknown) {
      const messageText: string =
        error instanceof Error ? error.message : "Falha ao traduzir.";
      return { ok: false, error: messageText };
    }
  }

  private updateStatus(patch: Partial<ContentStatus>): void {
    const nextState: ContentStatus["state"] = patch.state ?? this.status.state;
    if (
      patch.state !== undefined &&
      STATUS_RANK[nextState] < STATUS_RANK[this.status.state] &&
      patch.state !== "error" &&
      patch.state !== "waiting_for_meeting" &&
      patch.state !== "waiting_for_captions"
    ) {
      return;
    }
    this.status = {
      ...this.status,
      ...patch,
      frameUrl: window.location.href,
    };
    void browser.runtime.sendMessage({
      type: "REPORT_STATUS",
      status: this.status,
    });
  }
}

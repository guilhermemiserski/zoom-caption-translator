import { browser } from "wxt/browser";
import type { OverlayLine } from "./types";

const HOST_ID = "zct-overlay-host";
const MAX_LINES = 3;
const POSITION_KEY = "overlayPosition";

type OverlayPosition = {
  left: number;
  top: number;
};

const STYLES = `
  :host {
    all: initial;
  }

  .zct-card {
    box-sizing: border-box;
    width: min(640px, calc(100vw - 32px));
    color: #f4f6fb;
    font-family: "Segoe UI", system-ui, sans-serif;
    background: rgba(12, 16, 28, 0.94);
    border: 1px solid rgba(255, 255, 255, 0.12);
    border-radius: 14px;
    box-shadow: 0 16px 48px rgba(0, 0, 0, 0.35);
    overflow: hidden;
  }

  .zct-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 8px 12px;
    cursor: grab;
    user-select: none;
    background: rgba(255, 255, 255, 0.04);
    border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  }

  .zct-header:active {
    cursor: grabbing;
  }

  .zct-title {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 12px;
    font-weight: 650;
    letter-spacing: 0.02em;
  }

  .zct-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: #7c9cff;
    box-shadow: 0 0 0 4px rgba(124, 156, 255, 0.18);
  }

  .zct-status {
    font-size: 11px;
    color: rgba(244, 246, 251, 0.68);
    max-width: 280px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .zct-lines {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 12px;
    min-height: 64px;
  }

  .zct-empty {
    font-size: 13px;
    line-height: 1.4;
    color: rgba(244, 246, 251, 0.62);
  }

  .zct-line {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .zct-speaker {
    font-size: 11px;
    font-weight: 650;
    color: #9db0ff;
  }

  .zct-text {
    font-size: 16px;
    line-height: 1.35;
    font-weight: 500;
  }

  .zct-line.is-partial .zct-text {
    opacity: 0.82;
  }

  .zct-banner {
    margin: 0 12px 12px;
    padding: 8px 10px;
    border-radius: 8px;
    font-size: 12px;
    line-height: 1.4;
    background: rgba(255, 196, 92, 0.12);
    color: #ffd89a;
  }

  .zct-banner[hidden] {
    display: none;
  }
`;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export class TranslationOverlay {
  private host: HTMLDivElement | null = null;
  private shadow: ShadowRoot | null = null;
  private linesEl: HTMLDivElement | null = null;
  private statusEl: HTMLSpanElement | null = null;
  private bannerEl: HTMLDivElement | null = null;
  private lines: OverlayLine[] = [];
  private statusText: string = "Aguardando legendas";
  private bannerText: string = "";
  private dragOffsetX: number = 0;
  private dragOffsetY: number = 0;
  private dragging: boolean = false;

  mount(): void {
    if (this.host !== null) {
      return;
    }

    const host: HTMLDivElement = document.createElement("div");
    host.id = HOST_ID;
    host.style.position = "fixed";
    host.style.zIndex = "2147483647";
    host.style.left = "50%";
    host.style.bottom = "96px";
    host.style.top = "auto";
    host.style.transform = "translateX(-50%)";
    host.style.pointerEvents = "none";

    const shadow: ShadowRoot = host.attachShadow({ mode: "open" });
    const style: HTMLStyleElement = document.createElement("style");
    style.textContent = STYLES;

    const card: HTMLDivElement = document.createElement("div");
    card.className = "zct-card";
    card.style.pointerEvents = "auto";

    card.innerHTML = `
      <div class="zct-header">
        <div class="zct-title">
          <span class="zct-dot"></span>
          <span>Tradução ao vivo</span>
        </div>
        <span class="zct-status"></span>
      </div>
      <div class="zct-lines"></div>
      <div class="zct-banner" hidden></div>
    `;

    shadow.append(style, card);
    document.documentElement.append(host);

    this.host = host;
    this.shadow = shadow;
    this.linesEl = shadow.querySelector(".zct-lines");
    this.statusEl = shadow.querySelector(".zct-status");
    this.bannerEl = shadow.querySelector(".zct-banner");

    const header: HTMLElement | null = shadow.querySelector(".zct-header");
    if (header !== null) {
      header.addEventListener("pointerdown", this.onPointerDown);
    }
    window.addEventListener("pointermove", this.onPointerMove);
    window.addEventListener("pointerup", this.onPointerUp);

    this.restorePosition();
    this.render();
  }

  unmount(): void {
    const header: HTMLElement | null =
      this.shadow?.querySelector(".zct-header") ?? null;
    if (header !== null) {
      header.removeEventListener("pointerdown", this.onPointerDown);
    }
    window.removeEventListener("pointermove", this.onPointerMove);
    window.removeEventListener("pointerup", this.onPointerUp);
    this.host?.remove();
    this.host = null;
    this.shadow = null;
    this.linesEl = null;
    this.statusEl = null;
    this.bannerEl = null;
    this.lines = [];
  }

  setStatus(text: string): void {
    this.statusText = text;
    this.render();
  }

  setBanner(text: string): void {
    this.bannerText = text;
    this.render();
  }

  upsertLine(line: OverlayLine): void {
    const index: number = this.lines.findIndex(
      (item: OverlayLine) => item.id === line.id
    );
    if (index >= 0) {
      this.lines[index] = line;
    } else {
      this.lines.push(line);
      if (this.lines.length > MAX_LINES) {
        this.lines = this.lines.slice(-MAX_LINES);
      }
    }
    this.render();
  }

  private render(): void {
    if (this.statusEl !== null) {
      this.statusEl.textContent = this.statusText;
    }
    if (this.bannerEl !== null) {
      this.bannerEl.hidden = this.bannerText.length === 0;
      this.bannerEl.textContent = this.bannerText;
    }
    if (this.linesEl === null) {
      return;
    }
    if (this.lines.length === 0) {
      this.linesEl.innerHTML =
        '<div class="zct-empty">As traduções aparecem aqui quando o Zoom mostrar closed captions.</div>';
      return;
    }

    this.linesEl.replaceChildren(
      ...this.lines.map((line: OverlayLine) => this.buildLine(line))
    );
  }

  private buildLine(line: OverlayLine): HTMLDivElement {
    const root: HTMLDivElement = document.createElement("div");
    root.className = line.isPartial ? "zct-line is-partial" : "zct-line";

    if (line.speaker) {
      const speaker: HTMLDivElement = document.createElement("div");
      speaker.className = "zct-speaker";
      speaker.textContent = line.speaker;
      root.append(speaker);
    }

    const text: HTMLDivElement = document.createElement("div");
    text.className = "zct-text";
    text.textContent = line.translated || line.original;
    root.append(text);
    return root;
  }

  private onPointerDown = (event: PointerEvent): void => {
    if (this.host === null || event.button !== 0) {
      return;
    }
    const rect: DOMRect = this.host.getBoundingClientRect();
    this.dragging = true;
    this.dragOffsetX = event.clientX - rect.left;
    this.dragOffsetY = event.clientY - rect.top;
    this.host.style.transform = "none";
    this.host.style.bottom = "auto";
    this.host.style.left = `${rect.left}px`;
    this.host.style.top = `${rect.top}px`;
  };

  private onPointerMove = (event: PointerEvent): void => {
    if (!this.dragging || this.host === null) {
      return;
    }
    const width: number = this.host.offsetWidth;
    const height: number = this.host.offsetHeight;
    const left: number = clamp(
      event.clientX - this.dragOffsetX,
      8,
      window.innerWidth - width - 8
    );
    const top: number = clamp(
      event.clientY - this.dragOffsetY,
      8,
      window.innerHeight - height - 8
    );
    this.host.style.left = `${left}px`;
    this.host.style.top = `${top}px`;
  };

  private onPointerUp = (): void => {
    if (!this.dragging || this.host === null) {
      return;
    }
    this.dragging = false;
    const rect: DOMRect = this.host.getBoundingClientRect();
    const position: OverlayPosition = { left: rect.left, top: rect.top };
    void browser.storage.local.set({ [POSITION_KEY]: position });
  };

  private restorePosition(): void {
    void browser.storage.local.get(POSITION_KEY).then((stored: Record<string, unknown>) => {
      const value: unknown = stored[POSITION_KEY];
      if (
        typeof value !== "object" ||
        value === null ||
        this.host === null
      ) {
        return;
      }
      const record: Record<string, unknown> = value as Record<string, unknown>;
      if (typeof record.left !== "number" || typeof record.top !== "number") {
        return;
      }
      this.host.style.transform = "none";
      this.host.style.bottom = "auto";
      this.host.style.left = `${record.left}px`;
      this.host.style.top = `${record.top}px`;
    });
  }
}

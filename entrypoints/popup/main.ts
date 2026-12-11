import { browser } from "wxt/browser";
import { getSettings, saveSettings } from "../../lib/settings";
import type { AppSettings, ContentStatus } from "../../lib/types";

const STATE_LABELS: Record<ContentStatus["state"], string> = {
  idle: "Inativo",
  waiting_for_meeting: "Aguardando reunião do Zoom",
  waiting_for_captions: "Reunião encontrada — ligue as CC",
  captions_detected: "Legendas detectadas",
  translating: "Traduzindo…",
  error: "Erro",
};

const enabledInput: HTMLInputElement | null = document.querySelector("#enabled");
const stateEl: HTMLElement | null = document.querySelector("#status-state");
const detailEl: HTMLElement | null = document.querySelector("#status-detail");
const optionsButton: HTMLButtonElement | null =
  document.querySelector("#open-options");

function setText(element: HTMLElement | null, text: string): void {
  if (element !== null) {
    element.textContent = text;
  }
}

async function refreshStatus(): Promise<void> {
  const tabs: Array<{ id?: number; url?: string }> = await browser.tabs.query({
    active: true,
    currentWindow: true,
  });
  const tab: { id?: number; url?: string } | undefined = tabs[0];
  const url: string = tab?.url ?? "";
  const isZoom: boolean = /zoom\.us/i.test(url);

  if (!isZoom) {
    setText(stateEl, "Abra uma reunião Zoom no navegador");
    setText(
      detailEl,
      "Entre pelo Chrome em zoom.us (Join from browser) com closed captions ligadas."
    );
    return;
  }

  const status: unknown = await browser.runtime.sendMessage({
    type: "GET_STATUS",
    tabId: tab?.id,
  });

  if (status === null || typeof status !== "object") {
    setText(stateEl, "Extensão carregada nesta aba");
    setText(
      detailEl,
      "Ainda não vimos a superfície da reunião. Confirme que entrou pelo cliente web."
    );
    return;
  }

  const contentStatus: ContentStatus = status as ContentStatus;
  setText(stateEl, STATE_LABELS[contentStatus.state]);
  if (contentStatus.error) {
    setText(detailEl, contentStatus.error);
    return;
  }
  if (contentStatus.lastTranslated) {
    setText(detailEl, contentStatus.lastTranslated);
    return;
  }
  if (contentStatus.captionsFound) {
    setText(detailEl, "Lendo as legendas do Zoom.");
    return;
  }
  if (contentStatus.meetingFound) {
    setText(detailEl, "CC não encontradas ainda. Ligue Show Captions.");
    return;
  }
  setText(detailEl, "Procurando a reunião dentro do Zoom web.");
}

async function initPopup(): Promise<void> {
  const settings: AppSettings = await getSettings();
  if (enabledInput !== null) {
    enabledInput.checked = settings.enabled;
    enabledInput.addEventListener("change", () => {
      void saveSettings({ enabled: enabledInput.checked });
    });
  }
  if (optionsButton !== null) {
    optionsButton.addEventListener("click", () => {
      void browser.runtime.openOptionsPage();
    });
  }
  await refreshStatus();
  window.setInterval(() => {
    void refreshStatus();
  }, 1000);
}

void initPopup();

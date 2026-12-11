import { LANGUAGE_OPTIONS, type LanguageOption } from "../../lib/languages";
import { getSettings, saveSettings } from "../../lib/settings";
import type { AppSettings, TranslationProvider } from "../../lib/types";

const CHROME_LEDE =
  "Tradução grátis no próprio Chrome, sem chave. A primeira vez pode baixar o modelo de idioma (precisa do Chrome 138+).";
const OPENAI_LEDE =
  "A chave fica só neste navegador, em chrome.storage.local. Não é enviada para nenhum servidor nosso.";

const form: HTMLFormElement | null = document.querySelector("#settings-form");
const ledeEl: HTMLElement | null = document.querySelector("#lede");
const providerSelect: HTMLSelectElement | null =
  document.querySelector("#provider");
const openaiFields: HTMLElement | null = document.querySelector("#openai-fields");
const apiKeyInput: HTMLInputElement | null = document.querySelector("#apiKey");
const modelInput: HTMLInputElement | null = document.querySelector("#model");
const sourceSelect: HTMLSelectElement | null =
  document.querySelector("#sourceLanguage");
const targetSelect: HTMLSelectElement | null =
  document.querySelector("#targetLanguage");
const saveStatus: HTMLElement | null = document.querySelector("#save-status");

function fillLanguageSelect(
  select: HTMLSelectElement,
  selected: string
): void {
  select.replaceChildren(
    ...LANGUAGE_OPTIONS.map((option: LanguageOption) => {
      const element: HTMLOptionElement = document.createElement("option");
      element.value = option.code;
      element.textContent = option.label;
      element.selected = option.code === selected;
      return element;
    })
  );
}

function syncProviderUi(provider: TranslationProvider): void {
  if (openaiFields !== null) {
    openaiFields.hidden = provider !== "openai";
  }
  if (ledeEl !== null) {
    ledeEl.textContent = provider === "openai" ? OPENAI_LEDE : CHROME_LEDE;
  }
}

function selectedProvider(): TranslationProvider {
  return providerSelect?.value === "openai" ? "openai" : "chrome";
}

async function initOptions(): Promise<void> {
  const settings: AppSettings = await getSettings();
  if (providerSelect !== null) {
    providerSelect.value = settings.provider;
    providerSelect.addEventListener("change", () => {
      syncProviderUi(selectedProvider());
    });
  }
  syncProviderUi(settings.provider);
  if (apiKeyInput !== null) {
    apiKeyInput.value = settings.apiKey;
  }
  if (modelInput !== null) {
    modelInput.value = settings.model;
  }
  if (sourceSelect !== null) {
    fillLanguageSelect(sourceSelect, settings.sourceLanguage);
  }
  if (targetSelect !== null) {
    fillLanguageSelect(targetSelect, settings.targetLanguage);
  }
}

if (form !== null) {
  form.addEventListener("submit", (event: SubmitEvent) => {
    event.preventDefault();
    void saveSettings({
      provider: selectedProvider(),
      apiKey: apiKeyInput?.value.trim() ?? "",
      model: modelInput?.value.trim() || "gpt-4o-mini",
      sourceLanguage: sourceSelect?.value ?? "en",
      targetLanguage: targetSelect?.value ?? "pt-BR",
    }).then(() => {
      if (saveStatus !== null) {
        saveStatus.textContent = "Salvo.";
      }
    });
  });
}

void initOptions();

import { browser } from "wxt/browser";
import { isExtensionMessage } from "../lib/messages";
import { translateWithOpenAI } from "../lib/openai";
import { getSettings, saveSettings } from "../lib/settings";
import type { AppSettings, ContentStatus } from "../lib/types";
import type {
  ExtensionMessage,
  TranslateResponse,
} from "../lib/messages";

const tabStatus: Map<number, ContentStatus> = new Map();

function statusRank(status: ContentStatus): number {
  if (status.captionsFound) {
    return 3;
  }
  if (status.meetingFound) {
    return 2;
  }
  if (status.state === "error") {
    return 1;
  }
  return 0;
}

export default defineBackground(() => {
  browser.runtime.onMessage.addListener(
    (
      message: unknown,
      sender: { tab?: { id?: number } },
      sendResponse: (response: unknown) => void
    ) => {
      if (!isExtensionMessage(message)) {
        return false;
      }
      void handleMessage(message, sender.tab?.id).then(sendResponse);
      return true;
    }
  );
});

async function handleMessage(
  message: ExtensionMessage,
  tabId: number | undefined
): Promise<unknown> {
  switch (message.type) {
    case "TRANSLATE": {
      return translateMessage(
        message.text,
        message.sourceLanguage,
        message.targetLanguage
      );
    }
    case "GET_SETTINGS": {
      return getSettings();
    }
    case "SAVE_SETTINGS": {
      return saveSettings(message.settings);
    }
    case "REPORT_STATUS": {
      if (tabId !== undefined) {
        const previous: ContentStatus | undefined = tabStatus.get(tabId);
        if (
          previous === undefined ||
          message.status.meetingFound ||
          message.status.captionsFound ||
          statusRank(message.status) >= statusRank(previous)
        ) {
          tabStatus.set(tabId, message.status);
        }
      }
      return { ok: true };
    }
    case "GET_STATUS": {
      const requestedTabId: number | undefined = message.tabId ?? tabId;
      if (requestedTabId === undefined) {
        return null;
      }
      return tabStatus.get(requestedTabId) ?? null;
    }
    default: {
      return null;
    }
  }
}

async function translateMessage(
  text: string,
  sourceLanguage: string,
  targetLanguage: string
): Promise<TranslateResponse> {
  try {
    const settings: AppSettings = await getSettings();
    const translated: string = await translateWithOpenAI(text, {
      ...settings,
      sourceLanguage,
      targetLanguage,
    });
    return { ok: true, translated };
  } catch (error: unknown) {
    const messageText: string =
      error instanceof Error ? error.message : "Falha ao traduzir.";
    return { ok: false, error: messageText };
  }
}

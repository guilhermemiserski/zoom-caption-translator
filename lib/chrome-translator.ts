type TranslatorAvailability =
  | "unavailable"
  | "downloadable"
  | "downloading"
  | "available";

type DownloadProgressEvent = Event & {
  loaded: number;
};

type TranslatorMonitor = {
  addEventListener: (
    type: "downloadprogress",
    listener: (event: DownloadProgressEvent) => void
  ) => void;
};

type TranslatorInstance = {
  translate: (input: string) => Promise<string>;
};

type TranslatorStatic = {
  availability: (options: {
    sourceLanguage: string;
    targetLanguage: string;
  }) => Promise<TranslatorAvailability>;
  create: (options: {
    sourceLanguage: string;
    targetLanguage: string;
    monitor?: (monitor: TranslatorMonitor) => void;
  }) => Promise<TranslatorInstance>;
};

const cache: Map<string, string> = new Map();
const MAX_CACHE_ENTRIES: number = 300;

let cachedTranslator: TranslatorInstance | null = null;
let cachedPair: string = "";

export function toChromeLanguageTag(code: string): string {
  if (code.startsWith("pt")) {
    return "pt";
  }
  if (code.startsWith("zh")) {
    return "zh";
  }
  return code;
}

function getTranslatorStatic(): TranslatorStatic | null {
  const value: unknown = Reflect.get(globalThis, "Translator");
  if (
    typeof value !== "object" ||
    value === null ||
    !("availability" in value) ||
    !("create" in value)
  ) {
    return null;
  }
  return value as TranslatorStatic;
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

export async function translateWithChrome(
  text: string,
  sourceLanguage: string,
  targetLanguage: string,
  onDownloadProgress?: (loaded: number) => void
): Promise<string> {
  const source: string = toChromeLanguageTag(sourceLanguage);
  const target: string = toChromeLanguageTag(targetLanguage);
  if (source === target) {
    return text;
  }

  const key: string = `${source}|${target}|${text}`;
  const cached: string | undefined = cache.get(key);
  if (cached !== undefined) {
    return cached;
  }

  const translatorApi: TranslatorStatic | null = getTranslatorStatic();
  if (translatorApi === null) {
    throw new Error(
      "O tradutor grátis do Chrome não está disponível. Atualize o Chrome (versão 138+) ou escolha OpenAI nas opções."
    );
  }

  const pair: string = `${source}|${target}`;
  if (cachedTranslator === null || cachedPair !== pair) {
    const availability: TranslatorAvailability =
      await translatorApi.availability({
        sourceLanguage: source,
        targetLanguage: target,
      });
    if (availability === "unavailable") {
      throw new Error(
        `O Chrome não traduz ${source} → ${target} neste dispositivo. Troque os idiomas ou use a OpenAI.`
      );
    }

    cachedTranslator = await translatorApi.create({
      sourceLanguage: source,
      targetLanguage: target,
      monitor: (monitor: TranslatorMonitor) => {
        monitor.addEventListener(
          "downloadprogress",
          (event: DownloadProgressEvent) => {
            onDownloadProgress?.(event.loaded);
          }
        );
      },
    });
    cachedPair = pair;
  }

  const translated: string = (await cachedTranslator.translate(text)).trim();
  if (!translated) {
    throw new Error("O tradutor do Chrome devolveu uma tradução vazia.");
  }
  remember(key, translated);
  return translated;
}

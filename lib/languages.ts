export type LanguageOption = {
  code: string;
  label: string;
  promptName: string;
};

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  { code: "en", label: "English", promptName: "English" },
  { code: "pt-BR", label: "Português (Brasil)", promptName: "Brazilian Portuguese" },
  { code: "pt-PT", label: "Português (Portugal)", promptName: "European Portuguese" },
  { code: "es", label: "Español", promptName: "Spanish" },
  { code: "fr", label: "Français", promptName: "French" },
  { code: "de", label: "Deutsch", promptName: "German" },
  { code: "it", label: "Italiano", promptName: "Italian" },
  { code: "ja", label: "日本語", promptName: "Japanese" },
  { code: "zh", label: "中文", promptName: "Chinese" },
];

export function languagePromptName(code: string): string {
  const match: LanguageOption | undefined = LANGUAGE_OPTIONS.find(
    (option: LanguageOption) => option.code === code
  );
  return match?.promptName ?? code;
}

const IGNORE_PATTERNS: RegExp[] = [
  /^you have turned on live transcription$/i,
  /^you have turned off live transcription$/i,
  /^live transcription is enabled$/i,
  /^captions will be shown in .+$/i,
  /^captions are shown in .+$/i,
  /^english \(us\)$/i,
  /^portuguese.+$/i,
  /^você ativou a transcrição ao vivo$/i,
  /^você desativou a transcrição ao vivo$/i,
  /^as legendas serão exibidas em .+$/i,
  /^connecting$/i,
  /^joining meeting/i,
  /^you have left the meeting$/i,
  /^you left the meeting$/i,
  /^meeting recording/i,
  /^local data storage/i,
  /^this meeting is being recorded/i,
];

export function normalizeCaption(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

export function shouldIgnoreCaption(text: string): boolean {
  const normalized: string = normalizeCaption(text);
  if (normalized.length < 2) {
    return true;
  }
  return IGNORE_PATTERNS.some((pattern: RegExp) => pattern.test(normalized));
}

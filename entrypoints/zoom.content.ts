import { CaptionPipeline, isTopLevelZoomShell } from "../lib/caption-observer";
import { TranslationOverlay } from "../lib/overlay";
import { getSettings, subscribeToSettings } from "../lib/settings";
import type { AppSettings } from "../lib/types";

export default defineContentScript({
  matches: ["*://zoom.us/*", "*://*.zoom.us/*"],
  allFrames: true,
  runAt: "document_idle",
  main() {
    if (isTopLevelZoomShell()) {
      return;
    }
    void boot();
  },
});

async function boot(): Promise<void> {
  const overlay: TranslationOverlay = new TranslationOverlay();
  const pipeline: CaptionPipeline = new CaptionPipeline(overlay);
  let running: boolean = false;

  const applySettings = async (settings: AppSettings): Promise<void> => {
    if (settings.enabled && !running) {
      running = true;
      await pipeline.start();
      pipeline.setSettings(settings);
      return;
    }
    if (!settings.enabled && running) {
      running = false;
      pipeline.stop();
      return;
    }
    if (running) {
      pipeline.setSettings(settings);
    }
  };

  const initial: AppSettings = await getSettings();
  await applySettings(initial);
  subscribeToSettings((settings: AppSettings) => {
    void applySettings(settings);
  });
}

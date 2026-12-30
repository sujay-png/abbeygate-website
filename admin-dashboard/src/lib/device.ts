/** iPhones and iPads install apps by hand and allow alerts only inside the installed app. */
export function isAppleMobile(): boolean {
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

export const isInstalledApp = () => window.matchMedia("(display-mode: standalone)").matches;

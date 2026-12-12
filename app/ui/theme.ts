const KEY = "speakcart:theme";
const OLD_KEY = "cartly:theme";

// Run in the head before the first paint, without loading the cart or chat history.
export const themeScript = `(() => {
  let theme;
  try { theme = localStorage.getItem("${KEY}") || localStorage.getItem("${OLD_KEY}"); } catch {}
  if (theme !== "light" && theme !== "dark") {
    theme = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  document.documentElement.dataset.theme = theme;
})();`;

export function toggleTheme() {
  const root = document.documentElement;
  const theme = root.dataset.theme === "dark" ? "light" : "dark";
  root.dataset.theme = theme;
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // The current page still switches when storage is unavailable.
  }
}

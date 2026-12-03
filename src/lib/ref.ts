/* Personal share links: vetta…/enter?ref=tolu. The ref is remembered on this device for 60 days
   and sent with the sign-up, so Admin can see which sharer brought each creator or brand. */
const KEY = "vetta-ref";
const OK = /^[a-z0-9][a-z0-9-]{1,29}$/;
export function captureRef() {
  try {
    const q = new URLSearchParams(location.search).get("ref") ?? new URLSearchParams(location.hash.split("?")[1] ?? "").get("ref");
    const s = (q ?? "").trim().toLowerCase();
    if (OK.test(s) && !getRef()) localStorage.setItem(KEY, JSON.stringify({ s, at: Date.now() })); // first link wins
  } catch {}
}
export function getRef(): string | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "null");
    if (!v || !OK.test(v.s) || Date.now() - v.at > 60 * 864e5) return null;
    return v.s;
  } catch { return null; }
}
export const slugifyRef = (s: string) => s.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30);

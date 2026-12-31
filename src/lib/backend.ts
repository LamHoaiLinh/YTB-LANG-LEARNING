let backendOrigin = "";
export function validateBackendOrigin(value: unknown) {
  if (typeof value !== "string") return "";
  try {
    const url = new URL(value);
    return url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      url.pathname === "/" &&
      !url.search &&
      !url.hash
      ? url.origin
      : "";
  } catch {
    return "";
  }
}
export function resolveApiUrl(path: string, pages: boolean, origin: string) {
  if (!path.startsWith("/api/")) throw Error("Đường dẫn API không hợp lệ.");
  if (!pages) return path;
  if (!origin) throw Error("Chưa kết nối máy chủ tự lấy phụ đề.");
  return origin + path;
}
export function isPages() {
  return (
    typeof location !== "undefined" &&
    location.pathname.toLowerCase().startsWith("/ytb-lang-learning/")
  );
}
export const hasPublicBackend = () => !!backendOrigin;
export function apiUrl(path: string) {
  return resolveApiUrl(path, isPages(), backendOrigin);
}
export async function loadBackend() {
  if (!isPages()) return;
  try {
    const url = new URL("./backend.json", location.href);
    const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(5000) });
    if (response.ok) backendOrigin = validateBackendOrigin((await response.json()).origin);
  } catch {
    /* allow local features without backend */
  }
}

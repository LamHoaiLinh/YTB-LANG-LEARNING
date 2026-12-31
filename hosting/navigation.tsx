export const page = (s: string) =>
  location.pathname.startsWith("/YTB-LANG-LEARNING/") && s.startsWith("/")
    ? "./?page=" +
      encodeURIComponent(s.split("?")[0]) +
      (s.includes("?") ? "&" + s.slice(s.indexOf("?") + 1) : "")
    : s;
import { useMemo, type AnchorHTMLAttributes } from "react";
const urlOf = (href: string | { pathname: string; query?: Record<string, string> }) =>
  typeof href === "string"
    ? href
    : href.pathname + (href.query ? "?" + new URLSearchParams(href.query) : "");
export function Link({
  href,
  children,
  ...rest
}: Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  href: string | { pathname: string; query?: Record<string, string> };
  locale?: string;
}) {
  const { locale: _, ...props } = rest;
  return (
    <a {...props} href={page(urlOf(href))}>
      {children}
    </a>
  );
}
export function useRouter() {
  return useMemo(
    () => ({
      push: (href: string) => location.assign(page(href)),
      replace: (href: string) => location.replace(page(href)),
      back: () => history.back(),
    }),
    [],
  );
}
export function useSearchParams() {
  return useMemo(() => new URLSearchParams(location.search), []);
}
export function usePathname() {
  return location.pathname;
}

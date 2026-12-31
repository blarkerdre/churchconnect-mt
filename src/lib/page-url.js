import { PUBLIC_SITE_URL } from "./growth-share";

/** The public address of a page: fixed site address plus its own path, without search or hash. */
export function pageUrl(pathname) {
  const path = `/${String(pathname || "").replace(/^\/+|\/+$/g, "")}`;
  return `${PUBLIC_SITE_URL}${path}`;
}

import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { pageUrl } from "@/lib/page-url";

function upsert(selector, create, attr, value) {
  let el = document.head.querySelector(selector);
  if (!el) {
    el = create();
    document.head.appendChild(el);
  }
  el.setAttribute(attr, value);
}

/** Keeps the canonical link and og:url pointing at the page being viewed. */
export default function PageUrlTags() {
  const { pathname } = useLocation();
  useEffect(() => {
    const url = pageUrl(pathname);
    upsert('link[rel="canonical"]', () => Object.assign(document.createElement("link"), { rel: "canonical" }), "href", url);
    upsert('meta[property="og:url"]', () => {
      const m = document.createElement("meta");
      m.setAttribute("property", "og:url");
      return m;
    }, "content", url);
  }, [pathname]);
  return null;
}

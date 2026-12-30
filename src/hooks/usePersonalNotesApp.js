import { useEffect } from "react";
import { keepPageForOffline } from "@/lib/app-sw";

function setHead(selector, create, attr, value) {
  let el = document.head.querySelector(selector);
  const previous = el ? el.getAttribute(attr) : null;
  if (!el) { el = create(); document.head.appendChild(el); }
  el.setAttribute(attr, value);
  return () => {
    if (previous === null) el.remove(); else el.setAttribute(attr, previous);
  };
}

function make(tag, attrs) {
  return () => {
    const el = document.createElement(tag);
    Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
    return el;
  };
}

/**
 * Makes the page installable as its own "My Sermon Notes" app (name, icon and
 * opening straight on the notes) and, when `offline` is set, keeps it openable
 * without internet.
 */
export default function usePersonalNotesApp({ offline = false } = {}) {
  useEffect(() => {
    const undo = [
      setHead('link[rel="manifest"]', make("link", { rel: "manifest" }), "href", "/notes-manifest.json"),
      setHead('link[rel="apple-touch-icon"]', make("link", { rel: "apple-touch-icon" }), "href", "/notes-icon-192.png"),
      setHead('meta[name="apple-mobile-web-app-title"]', make("meta", { name: "apple-mobile-web-app-title" }), "content", "Sermon Notes"),
    ];
    return () => undo.forEach((fn) => fn());
  }, []);

  useEffect(() => {
    if (offline) keepPageForOffline("/my-notes");
  }, [offline]);
}

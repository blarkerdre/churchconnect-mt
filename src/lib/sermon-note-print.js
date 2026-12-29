// Print / PDF export for sermon notes.
// Builds a clean print document in a hidden iframe and triggers the browser
// print dialog (where the user can choose "Save as PDF").
import DOMPurify from "dompurify";
import { toImageDataUrl } from "@/lib/logo-data-url";

export function escHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const PRINT_ALLOWED_TAGS = [
  "p", "br", "strong", "b", "em", "i", "u", "s", "span", "div",
  "h1", "h2", "h3", "h4", "ul", "ol", "li", "blockquote", "code", "pre",
  "hr", "img", "a", "mark", "sup", "sub",
];

/**
 * Whitelist-scrub note HTML for printing: drop unknown tags, all event
 * handlers, inline styles, and unsafe URLs via DOMPurify. Bible references
 * become plain text.
 */
export function sanitizeNoteHtml(html) {
  if (typeof document === "undefined") return "";
  const clean = DOMPurify.sanitize(String(html || ""), {
    ALLOWED_TAGS: PRINT_ALLOWED_TAGS,
    ALLOWED_ATTR: ["src", "href", "alt", "colspan", "rowspan", "class"],
    ALLOWED_URI_REGEXP: /^(?:https?:|mailto:|#)/i,
  });
  const root = document.createElement("div");
  root.innerHTML = clean;

  // Block SVG or non-raster data URLs on images (DOMPurify allows data: on <img> by default).
  root.querySelectorAll("img").forEach((img) => {
    const src = (img.getAttribute("src") || "").trim();
    if (src && !/^(?:https?:\/\/|data:image\/(?:png|jpeg|jpg|webp|gif);base64,)/i.test(src)) {
      img.removeAttribute("src");
    }
  });

  // Bible references / links print as plain text.
  root.querySelectorAll("a").forEach((anchor) => {
    const span = document.createElement("span");
    span.className = "ref";
    while (anchor.firstChild) span.appendChild(anchor.firstChild);
    anchor.replaceWith(span);
  });

  return root.innerHTML;
}

// Only inline raster pictures may be used as the print logo: anything else
// (scripts, SVG, text with quotes) is dropped before it reaches the print page.
const SAFE_LOGO = /^data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=]+$/;
export function safeLogoSrc(logo) {
  return typeof logo === "string" && SAFE_LOGO.test(logo) ? logo : null;
}

export function buildHtml({ note, logo, churchName }) {
  const meta = [
    note.speaker ? ["Speaker", note.speaker] : null,
    note.category ? ["Category", note.category] : null,
    note.folderName ? ["Folder", note.folderName] : null,
    note.serviceDate ? ["Service date", note.serviceDate] : null,
  ].filter(Boolean);

  const printedOn = new Date().toLocaleString();

  return `<!DOCTYPE html>
<html><head><meta charset="utf-8" />
<title>${escHtml(note.title || "Sermon Note")}</title>
<style>
  @page { size: A4; margin: 18mm 16mm 20mm; }
  * { box-sizing: border-box; }
  body { font-family: Georgia, "Times New Roman", serif; color: #111; font-size: 12pt; line-height: 1.55; margin: 0; }
  header { display: flex; align-items: center; gap: 12px; border-bottom: 2px solid #1e2a4a; padding-bottom: 10px; margin-bottom: 16px; }
  header img { max-height: 56px; max-width: 160px; object-fit: contain; }
  header .church { font-family: Arial, Helvetica, sans-serif; font-size: 13pt; font-weight: bold; color: #1e2a4a; letter-spacing: .3px; }
  h1 { font-size: 19pt; margin: 0 0 6px; color: #1e2a4a; }
  .meta { font-family: Arial, Helvetica, sans-serif; font-size: 10pt; color: #444; margin-bottom: 16px; }
  .meta span { margin-right: 14px; }
  .meta b { color: #111; }
  .body h1, .body h2, .body h3 { color: #1e2a4a; page-break-after: avoid; }
  .body h2 { font-size: 14pt; margin: 14px 0 6px; }
  .body p { margin: 0 0 8px; }
  .body ul, .body ol { margin: 0 0 8px 20px; }
  .body img { max-width: 100%; }
  .body .ref { font-weight: 600; color: #1e2a4a; text-decoration: none; }
  footer { margin-top: 22px; border-top: 1px solid #ccc; padding-top: 6px; font-family: Arial, Helvetica, sans-serif; font-size: 8.5pt; color: #666; }
</style></head>
<body>
  <header>
    ${safeLogoSrc(logo) ? `<img src="${escHtml(safeLogoSrc(logo))}" alt="" />` : ""}
    <div class="church">${escHtml(churchName || "")}</div>
  </header>
  <h1>${escHtml(note.title || "Untitled note")}</h1>
  ${meta.length ? `<div class="meta">${meta.map(([k, v]) => `<span><b>${escHtml(k)}:</b> ${escHtml(v)}</span>`).join("")}</div>` : ""}
  <div class="body">${sanitizeNoteHtml(note.content)}</div>
  <footer>Printed ${escHtml(printedOn)}</footer>
</body></html>`;
}

/**
 * Print a sermon note. `note` = { title, speaker, category, folderName,
 * serviceDate, content }.
 */
export async function printSermonNote(note, { logoUrl, churchName } = {}) {
  let logo = null;
  try {
    if (logoUrl) {
      const img = await toImageDataUrl(logoUrl);
      logo = img?.dataUrl || null;
    }
  } catch {
    logo = null;
  }

  const html = buildHtml({ note, logo, churchName });

  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  document.body.appendChild(iframe);

  const cleanup = () => {
    setTimeout(() => {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    }, 1000);
  };

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    cleanup();
    throw new Error("Unable to open the print view.");
  }
  doc.open();
  doc.write(html);
  doc.close();

  await new Promise((resolve) => setTimeout(resolve, 250));
  try {
    iframe.contentWindow.focus();
    iframe.contentWindow.print();
  } finally {
    cleanup();
  }
}

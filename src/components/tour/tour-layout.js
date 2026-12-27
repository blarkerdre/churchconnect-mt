// Use viewport coordinates throughout: the tour is a fixed overlay.
export function visibleTarget(selector, root = document) {
  if (!selector) return null;
  return Array.from(root.querySelectorAll(selector)).find((el) => {
    const style = getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    const sidebar = el.closest("aside");
    if (sidebar) {
      const bounds = sidebar.getBoundingClientRect();
      if (bounds.right <= 0 || bounds.left >= window.innerWidth) return false;
    }
    return !el.closest('[hidden], [aria-hidden="true"], [data-state="inactive"][role="tabpanel"]') &&
      style.display !== "none" && style.visibility !== "hidden" && rect.width > 0 && rect.height > 0;
  }) || null;
}

export function tooltipPosition(rect, width, height, viewportWidth, viewportHeight) {
  const margin = 12;
  const clamp = (n, max) => Math.max(margin, Math.min(n, max));
  if (!rect) return { left: clamp((viewportWidth - width) / 2, viewportWidth - width - margin), top: clamp((viewportHeight - height) / 2, viewportHeight - height - margin) };
  const below = rect.top + rect.height + margin;
  const above = rect.top - height - margin;
  return {
    left: clamp(rect.left + rect.width / 2 - width / 2, viewportWidth - width - margin),
    top: clamp(below + height <= viewportHeight - margin ? below : above, viewportHeight - height - margin),
  };
}

export const FILL_ID_ATTR = "data-sc-fill-id";

export const FIELD_NODES_SELECTOR =
  "input:not([type=hidden]):not([type=submit]):not([type=button]), textarea, select, [role='combobox'], [role='listbox'], [aria-haspopup='listbox'], [aria-haspopup='true'], button[aria-haspopup='listbox'], button[data-automation-id*='dropdown'], [data-automation-id*='select'], [contenteditable='true'], sr-select, oc-select, [data-test*='dropdown']";

/** Collect elements matching selector, piercing open shadow roots recursively. */
export function queryAllDeep(root: ParentNode, selector: string): Element[] {
  const seen = new Set<Element>();
  const results: Element[] = [];

  function walk(parent: ParentNode) {
    parent.querySelectorAll(selector).forEach((el) => {
      if (seen.has(el)) return;
      seen.add(el);
      results.push(el);
    });
    parent.querySelectorAll("*").forEach((el) => {
      if (el.shadowRoot) walk(el.shadowRoot);
    });
  }

  walk(root);
  return results;
}

export function queryDeep(root: ParentNode, selector: string): Element | null {
  return queryAllDeep(root, selector)[0] ?? null;
}

/** Pick the DOM subtree that contains the most form controls. */
export function bestFormRoot(): Element {
  const candidates = [
    ...document.querySelectorAll("form"),
    document.querySelector("main"),
    document.body,
  ].filter(Boolean) as Element[];

  let best: Element = document.body;
  let bestCount = 0;
  for (const candidate of candidates) {
    const count = queryAllDeep(candidate, "input, textarea, select").length;
    if (count > bestCount) {
      bestCount = count;
      best = candidate;
    }
  }
  return best;
}

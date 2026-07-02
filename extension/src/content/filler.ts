import type { FillPlan, FillResult, MatchedField } from "@shared/types";

const SUBMIT_SELECTOR = "button[type='submit'], input[type='submit'], [data-automation-id*='submit'], button[name*='submit' i]";

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function jitter(min = 50, max = 160): number {
  return Math.floor(min + Math.random() * (max - min));
}

function setNativeValue(el: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  const proto = el instanceof HTMLTextAreaElement
    ? HTMLTextAreaElement.prototype
    : HTMLInputElement.prototype;
  const desc = Object.getOwnPropertyDescriptor(proto, "value");
  el.focus();
  if (desc?.set) desc.set.call(el, value);
  else el.value = value;
  el.dispatchEvent(new InputEvent("input", { bubbles: true, cancelable: true, inputType: "insertText", data: value }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
  el.dispatchEvent(new Event("blur", { bubbles: true }));
}

async function fillText(el: Element, value: string): Promise<boolean> {
  const html = el as HTMLInputElement | HTMLTextAreaElement;
  if (!html || !value) return false;
  html.scrollIntoView({ block: "center", behavior: "instant" });
  await sleep(jitter(30, 80));
  setNativeValue(html, value);
  await sleep(jitter());
  return html.value === value || html.value.includes(value.slice(0, 4));
}

async function fillSelect(el: Element, value: string): Promise<boolean> {
  const sel = el as HTMLSelectElement;
  sel.scrollIntoView({ block: "center", behavior: "instant" });
  const options = [...sel.options];
  const want = value.toLowerCase();
  const target = options.find((o) => {
    const t = o.text.toLowerCase();
    return t.includes(want) || want.includes(t) || (want === "yes" && t === "yes") || (want === "no" && t === "no");
  });
  if (!target) return false;
  sel.value = target.value;
  sel.dispatchEvent(new Event("input", { bubbles: true }));
  sel.dispatchEvent(new Event("change", { bubbles: true }));
  await sleep(jitter());
  return sel.value === target.value;
}

async function fillReactSelect(near: Element, value: string): Promise<boolean> {
  const shell = near.closest(".field, .select-shell, .select__container, [class*='select']") ?? near.parentElement;
  const control = shell?.querySelector(".select__control, [class*='control']") as HTMLElement | null;
  if (!control) return false;
  control.scrollIntoView({ block: "center", behavior: "instant" });
  control.click();
  await sleep(jitter(120, 280));

  const comboInput = document.querySelector(
    ".select__input input, input[aria-autocomplete='list'], div.select__input input",
  ) as HTMLInputElement | null;
  if (comboInput) {
    setNativeValue(comboInput, value);
    await sleep(jitter(80, 150));
  }

  const options = [...document.querySelectorAll(
    ".select__option, [class*='select__option'], [role='option'], .select2-results__option",
  )];
  const want = value.toLowerCase();
  const option = options.find((o) => {
    const t = (o.textContent || "").toLowerCase().trim();
    return t.includes(want) || want.includes(t);
  });
  if (!option) {
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    return false;
  }
  (option as HTMLElement).click();
  await sleep(jitter());
  return true;
}

async function fillCustomDropdown(el: Element, value: string): Promise<boolean> {
  if (await fillReactSelect(el, value)) return true;
  const html = el as HTMLElement;
  html.click();
  await sleep(jitter(80, 220));
  const option = [...document.querySelectorAll("[role='option'], li, button")]
    .find((n) => n.textContent?.toLowerCase().includes(value.toLowerCase()));
  if (!option) return false;
  (option as HTMLElement).click();
  await sleep(jitter());
  return true;
}

function guardNoAutoSubmit(): void {
  document.querySelectorAll(SUBMIT_SELECTOR).forEach((btn) => {
    btn.setAttribute("data-sc-guarded", "1");
  });
}

function shouldAttemptFill(m: MatchedField): boolean {
  if (m.field.isFile) return false;
  if (m.bucket === "autofill") return true;
  if (m.bucket === "review" && !m.field.isTextarea && m.value) return true;
  return false;
}

async function fillOne(m: MatchedField): Promise<{ ok: boolean; message: string }> {
  const el = document.querySelector(m.field.selector);
  if (!el) return { ok: false, message: `element not found: ${m.field.selector}` };
  if (!shouldAttemptFill(m)) return { ok: false, message: "skipped (review/file/essay)" };

  try {
    if (m.field.isSelect) {
      const ok = await fillSelect(el, m.value);
      return { ok, message: ok ? "filled select" : `select option not found for "${m.value}"` };
    }
    if (m.field.isCustomDropdown) {
      const ok = await fillCustomDropdown(el, m.value);
      return { ok, message: ok ? "filled dropdown" : `dropdown option not found for "${m.value}"` };
    }
    if (m.field.isTextarea || m.field.tag === "input") {
      const ok = await fillText(el as HTMLInputElement, m.value);
      return { ok, message: ok ? "filled text" : `text fill failed for ${m.profileKey}` };
    }
    return { ok: false, message: "unsupported control" };
  } catch (e) {
    return { ok: false, message: String(e) };
  }
}

export async function executeFillPlan(plan: FillPlan): Promise<FillResult> {
  guardNoAutoSubmit();
  const details: FillResult["details"] = [];
  let filled = 0, failed = 0;

  const toFill = [...plan.matched, ...plan.review.filter(shouldAttemptFill)];

  for (const m of toFill) {
    const r = await fillOne(m);
    details.push({ fieldId: m.field.id, status: r.ok ? "filled" : "failed", message: r.message });
    if (r.ok) filled++;
    else failed++;
  }

  const skipped = plan.unmatched.length
    + plan.review.filter((r) => !shouldAttemptFill(r)).length
    + plan.matched.filter((m) => !toFill.includes(m)).length;

  return { filled, failed, skipped, review: plan.review.length, details };
}

export function observeFormChanges(onChange: () => void): MutationObserver {
  const root = document.querySelector("form, main, body") ?? document.body;
  const obs = new MutationObserver(() => onChange());
  obs.observe(root, { childList: true, subtree: true, attributes: true });
  return obs;
}

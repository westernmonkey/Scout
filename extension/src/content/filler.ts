import type { FillPlan, FillResult, MatchedField } from "@shared/types";

const SUBMIT_SELECTOR = "button[type='submit'], input[type='submit'], [data-automation-id*='submit'], button[name*='submit' i]";

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function jitter(min = 50, max = 160): number {
  return Math.floor(min + Math.random() * (max - min));
}

function normalize(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

function tokenOverlap(a: string, b: string): number {
  const ta = new Set(normalize(a).split(" ").filter(Boolean));
  const tb = new Set(normalize(b).split(" ").filter(Boolean));
  if (!ta.size || !tb.size) return 0;
  let inter = 0;
  for (const t of ta) if (tb.has(t)) inter++;
  return inter / Math.max(ta.size, tb.size);
}

function valueAliases(value: string): string[] {
  const v = normalize(value);
  const aliases = [v];
  if (v === "male") aliases.push("man");
  if (v === "man") aliases.push("male");
  if (v === "female") aliases.push("woman");
  if (v === "woman") aliases.push("female");
  if (v.includes("wish to answer")) aliases.push("prefer not to answer", "decline to answer", "i dont wish to answer");
  if (["yes", "true", "y"].includes(v)) {
    aliases.push("authorized", "i am authorized", "eligible", "legally authorized");
  }
  if (["no", "false", "n"].includes(v)) {
    aliases.push(
      "not authorized",
      "i am not authorized",
      "ineligible",
      "i am not a veteran",
      "not a protected veteran",
      "no i do not have a disability",
      "i do not have a disability",
      "not disabled",
      "not transgender",
    );
  }
  if (v.includes("authorized to work in the united states")) {
    aliases.push(
      "authorized to work in the us",
      "authorized to work in us",
      "currently authorized",
      "eligible to work in the united states",
      "us work authorized",
      "do not require sponsorship",
      "no sponsorship",
    );
  }
  if (v.includes("not currently authorized to work in the united states")) {
    aliases.push(
      "not authorized to work in the us",
      "not authorized to work in united states",
      "require visa sponsorship",
      "will require sponsorship",
      "need sponsorship",
    );
  }
  if (v.includes("will require sponsorship")) {
    aliases.push(
      "require sponsorship",
      "need sponsorship",
      "f1 visa",
      "work visa",
      "sponsorship required",
    );
  }
  if (v.includes("sponsorship") && (v.includes("no") || v.includes("not"))) {
    aliases.push("no", "do not require sponsorship", "will not require sponsorship");
  }
  if (v.includes("sponsorship") && (v.includes("yes") || v.includes("require"))) {
    aliases.push("yes", "require sponsorship", "will require sponsorship");
  }
  if (v === "asian" || v.includes("asian")) {
    aliases.push("asian", "asian (not hispanic or latino)", "asian or asian american");
  }
  if (v === "21-29" || v === "21 29") {
    aliases.push("21-29", "21 - 29", "21 to 29", "20-29", "18-29");
  }
  if (v === "united states" || v.includes("united states")) {
    aliases.push("united states", "united states of america", "usa", "us", "u.s.", "u.s.a.");
  }
  if (v === "wi" || v === "wisconsin") {
    aliases.push("wi", "wisconsin", "wis");
  }
  if (v === "madison") {
    aliases.push("madison", "madison wi", "madison, wi");
  }
  if (v === "18-20" || v === "18 20") {
    aliases.push("18-20", "18 - 20", "18 to 20", "18-24", "under 21");
  }
  return [...new Set(aliases)];
}

function optionScore(optionText: string, value: string): number {
  const text = normalize(optionText);
  if (!text) return 0;
  const aliases = valueAliases(value);
  let best = 0;
  for (const want of aliases) {
    if (!want) continue;
    if (text === want) {
      best = Math.max(best, 1);
    } else if (text.startsWith(want + " ") || text === want || want.startsWith(text + " ") || want === text) {
      best = Math.max(best, 0.98);
    } else if (text.startsWith(want) && text.length < want.length + 15) {
      best = Math.max(best, 0.95);
    } else if (want.startsWith(text) && want.length < text.length + 15) {
      best = Math.max(best, 0.95);
    } else if (text.includes(want) || want.includes(text)) {
      const lenRatio = Math.min(text.length, want.length) / Math.max(text.length, want.length);
      best = Math.max(best, 0.85 * lenRatio);
    } else {
      best = Math.max(best, tokenOverlap(text, want) * 0.7);
    }
  }
  return best;
}

function pickBestOption<T>(items: T[], label: (item: T) => string, value: string): T | null {
  let best: T | null = null;
  let bestScore = 0;
  for (const item of items) {
    const score = optionScore(label(item), value);
    if (score > bestScore) {
      best = item;
      bestScore = score;
    }
  }
  return bestScore >= 0.5 ? best : null;
}

function yesNoValue(value: string): "yes" | "no" | null {
  const v = normalize(value);
  if (!v) return null;
  if (/\b(no|not|none|never|without)\b/.test(v)) return "no";
  if (/\b(yes|authorized|eligible|able|agree|accept)\b/.test(v)) return "yes";
  return null;
}

function labelForInput(input: HTMLInputElement): string {
  const explicit = input.id
    ? document.querySelector(`label[for="${CSS.escape(input.id)}"]`)?.textContent
    : "";
  const parent = input.closest("label")?.textContent || "";
  const parentText = input.parentElement?.textContent || "";
  const nextElText = input.nextElementSibling?.textContent || "";
  const siblingText = input.nextSibling?.textContent || "";
  const aria = input.getAttribute("aria-label") || "";
  const itemRow = input.closest("li, [role='option'], .option, [data-automation-id*='option'], [data-automation-id*='promptOption']");
  const itemText = itemRow?.textContent || "";
  const nearby = input.closest("[role='group'], fieldset, .form-group, [data-automation-id*='field']")
    ?.querySelector("legend, [data-automation-id*='label'], label")?.textContent || "";
  return [explicit, parent, parentText, nextElText, siblingText, itemText, aria, nearby, input.value, input.name]
    .filter(Boolean)
    .join(" ")
    .trim();
}

function shouldCheckCheckbox(input: HTMLInputElement, value: string): boolean {
  const label = normalize(labelForInput(input));
  const v = normalize(value);

  if (/terms|conditions|privacy|consent|acknowledge|certify/.test(label)) return true;

  if (/ethnicity|race|ethnic/.test(label) || isEthnicityOption(label)) {
    if (/asian/.test(v)) {
      return /\basian\b/.test(label) && !/pacific|hawaiian/.test(label);
    }
    if (/hispanic|latino|spanish/.test(v)) {
      return /hispanic|latino|spanish/.test(label);
    }
    if (/white|caucasian/.test(v)) {
      return /white|caucasian/.test(label);
    }
    if (/black|african american/.test(v)) {
      return /black|african/.test(label);
    }
    if (/native american|american indian|alaska native/.test(v)) {
      return /native american|american indian|alaska|indigenous/.test(label);
    }
    if (/pacific islander|hawaiian/.test(v)) {
      return /pacific|hawaiian/.test(label);
    }
    if (/middle eastern|north african/.test(v)) {
      return /middle eastern|north african/.test(label);
    }
    if (/two or more|multiracial/.test(v)) {
      return /two or more|multiple|multiracial/.test(label);
    }
    if (/decline|prefer not/.test(v)) {
      return /decline|prefer not|other/.test(label);
    }
    return false;
  }

  const yn = yesNoValue(value);
  const score = optionScore(label, value);
  if (yn === "yes") {
    if (/yes|agree|accept|authorized|eligible|currently|i am|true/.test(label)) return true;
    return score >= 0.72;
  }
  if (yn === "no") {
    if (/\b(no|not|do not|without|decline|never)\b/.test(label)) return true;
    if (/yes|agree|accept/.test(label)) return false;
    return score >= 0.72;
  }
  return score >= 0.72;
}

function isEthnicityOption(label: string): boolean {
  return /asian|hispanic|latino|white|caucasian|black|african|native|pacific|hawaiian|middle eastern|indigenous|first nations/.test(label);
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
  const options = [...sel.options].filter((o) => !o.disabled);
  const target = pickBestOption(options, (o) => o.text || o.value, value);
  if (!target) return false;
  sel.focus();
  sel.value = target.value;
  sel.dispatchEvent(new Event("input", { bubbles: true }));
  sel.dispatchEvent(new Event("change", { bubbles: true }));
  sel.dispatchEvent(new Event("blur", { bubbles: true }));
  await sleep(jitter());
  return sel.value === target.value;
}

function selectOptionByPointer(option: HTMLElement): void {
  option.scrollIntoView({ block: "nearest", behavior: "instant" });
  // react-select commits selection on mousedown/pointerdown, NOT click.
  for (const type of ["pointerover", "pointerenter", "mouseover", "pointerdown", "mousedown", "pointerup", "mouseup", "click"]) {
    const isPointer = type.startsWith("pointer");
    const Ctor = isPointer && typeof PointerEvent !== "undefined" ? PointerEvent : MouseEvent;
    option.dispatchEvent(new Ctor(type, { bubbles: true, cancelable: true, button: 0 }));
  }
}

function optionsForReactSelect(input: HTMLInputElement | null, container: Element | null): HTMLElement[] {
  const selectors = ".select__option, [class*='select__option'], [role='option'], .select2-results__option";

  // Prefer the listbox this input actually controls (avoids grabbing another dropdown's menu).
  const listboxId = input?.getAttribute("aria-controls") || input?.getAttribute("aria-owns");
  if (listboxId) {
    const listbox = document.getElementById(listboxId);
    if (listbox) {
      const scoped = [...listbox.querySelectorAll<HTMLElement>(selectors)];
      if (scoped.length) return scoped;
      if (listbox.getAttribute("role") === "option") return [listbox];
    }
  }

  // Menu may render inline within the container.
  const inlineMenu = container?.querySelector(".select__menu, [class*='select__menu']");
  if (inlineMenu) {
    const scoped = [...inlineMenu.querySelectorAll<HTMLElement>(selectors)];
    if (scoped.length) return scoped;
  }

  // Fallback: any visible menu currently open in the document (portal-rendered).
  return [...document.querySelectorAll<HTMLElement>(selectors)].filter(
    (o) => o.textContent?.trim() && o.getClientRects().length > 0,
  );
}

async function fillReactSelect(near: Element, value: string): Promise<boolean> {
  const container =
    near.closest("[class*='select__container'], .select-shell, [class*='react-select'], .field") ??
    near.parentElement;
  const control =
    (container?.querySelector(".select__control, [class*='select__control']") as HTMLElement | null) ??
    (near.closest(".select__control, [class*='select__control']") as HTMLElement | null);
  if (!control && !container) return false;

  const input =
    (near.tagName === "INPUT" ? (near as HTMLInputElement) : null) ??
    (container?.querySelector<HTMLInputElement>("input.select__input, .select__input input, input[aria-autocomplete='list']")) ??
    null;

  (control ?? (near as HTMLElement)).scrollIntoView({ block: "center", behavior: "instant" });

  // Open the menu.
  (control ?? (near as HTMLElement)).dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 }));
  (control ?? (near as HTMLElement)).click?.();
  input?.focus();
  await sleep(jitter(120, 260));

  // Type to filter the option list.
  if (input) {
    setNativeValue(input, value);
    await sleep(jitter(140, 260));
  }

  let options = optionsForReactSelect(input, container);

  // Punctuation/apostrophe mismatch can filter out everything; retry with a simpler query.
  if (options.length === 0 && input) {
    const firstToken = normalize(value).split(" ")[0] ?? "";
    if (firstToken) {
      setNativeValue(input, firstToken);
      await sleep(jitter(140, 240));
      options = optionsForReactSelect(input, container);
    }
  }

  if (options.length === 0) {
    // Nudge the menu open via keyboard if typing didn't render options.
    (input ?? control ?? (near as HTMLElement)).dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    await sleep(jitter(120, 220));
    options = optionsForReactSelect(input, container);
  }

  const option = pickBestOption(options, (o) => o.textContent || "", value);
  if (option) {
    selectOptionByPointer(option as HTMLElement);
    await sleep(jitter());
    return true;
  }

  // Keyboard fallback: after typing, react-select highlights the first match; Enter commits it.
  if (input && options.length > 0) {
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    input.dispatchEvent(new KeyboardEvent("keyup", { key: "Enter", bubbles: true, cancelable: true }));
    await sleep(jitter());
    return true;
  }

  // Give up cleanly so the menu doesn't stay open and block the page.
  (input ?? control ?? document.body).dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  return false;
}

async function fillCustomDropdown(el: Element, value: string): Promise<boolean> {
  if (await fillReactSelect(el, value)) return true;
  const html = el as HTMLElement;
  const trigger =
    (html.closest("[role='combobox'], [aria-haspopup='listbox']") as HTMLElement | null)
    ?? (html.querySelector("[role='combobox'], [aria-haspopup='listbox']") as HTMLElement | null)
    ?? html;
  trigger.scrollIntoView({ block: "center", behavior: "instant" });
  trigger.focus();
  trigger.click();
  await sleep(jitter(90, 240));

  let candidates = [...document.querySelectorAll(
    "[role='listbox'] [role='option'], [role='option'], [data-automation-id='menuItem'], [data-automation-id='promptOption'], [role='listbox'] li",
  )].filter((n) => {
    const h = n as HTMLElement;
    return !!n.textContent?.trim() && h.getClientRects().length > 0;
  });

  if (candidates.length === 0) {
    trigger.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    trigger.dispatchEvent(new KeyboardEvent("keyup", { key: "ArrowDown", bubbles: true }));
    await sleep(jitter(80, 180));
    candidates = [...document.querySelectorAll(
      "[role='listbox'] [role='option'], [role='option'], [data-automation-id='menuItem'], [data-automation-id='promptOption'], [role='listbox'] li",
    )].filter((n) => {
      const h = n as HTMLElement;
      return !!n.textContent?.trim() && h.getClientRects().length > 0;
    });
  }

  const option = pickBestOption(candidates, (n) => n.textContent || "", value);
  if (!option) {
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    return false;
  }
  const optionEl = option as HTMLElement;
  optionEl.scrollIntoView({ block: "nearest", behavior: "instant" });
  optionEl.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
  optionEl.click();
  optionEl.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
  document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  await sleep(jitter());
  return true;
}

async function fillRadio(el: Element, value: string): Promise<boolean> {
  const input = el as HTMLInputElement;
  const group = input.name
    ? [...document.querySelectorAll(`input[type="radio"][name="${CSS.escape(input.name)}"]`)] as HTMLInputElement[]
    : [input];
  const candidates = group.filter((r) => !r.disabled && (r.offsetParent !== null || r.getClientRects().length > 0));
  if (candidates.length === 0) return false;
  const target = pickBestOption(candidates, (r) => labelForInput(r), value);
  if (!target) return false;
  target.scrollIntoView({ block: "center", behavior: "instant" });
  if (!target.checked) {
    target.focus();
    target.click();
    target.dispatchEvent(new Event("input", { bubbles: true }));
    target.dispatchEvent(new Event("change", { bubbles: true }));
  }
  await sleep(jitter());
  return target.checked;
}

async function fillCheckbox(el: Element, value: string): Promise<boolean> {
  const input = el as HTMLInputElement;
  if (input.disabled) return false;
  input.scrollIntoView({ block: "center", behavior: "instant" });
  const shouldCheck = shouldCheckCheckbox(input, value);
  if (input.checked !== shouldCheck) {
    input.focus();
    input.click();
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }
  await sleep(jitter());
  return input.checked === shouldCheck;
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
    if (m.field.inputType === "radio") {
      const ok = await fillRadio(el, m.value);
      return { ok, message: ok ? "filled radio" : `radio option not found for "${m.value}"` };
    }
    if (m.field.inputType === "checkbox") {
      const ok = await fillCheckbox(el, m.value);
      return { ok, message: ok ? "filled checkbox" : `checkbox fill failed for "${m.value}"` };
    }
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

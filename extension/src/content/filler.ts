import type { FillPlan, FillResult, MatchedField } from "@shared/types";
import type { StoredResumeFile } from "../lib/storage";
import { queryAllDeep, queryDeep } from "./dom-utils";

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
  if (v === "mobile" || v.includes("mobile")) {
    aliases.push("mobile", "cell", "cell phone", "cellular");
  }
  if (v === "landline") {
    aliases.push("landline", "home phone", "home");
  }
  if (
    v.includes("company website")
    || v.includes("careers page")
    || v.includes("career site")
    || v.includes("career page")
    || v === "website"
  ) {
    aliases.push(
      "company website",
      "careers page",
      "career page",
      "career site",
      "careers site",
      "company career page",
      "company careers page",
      "company careers site",
      "employer website",
      "our website",
      "website",
      "online",
      "internet",
    );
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

function isPlaceholderOption(text: string): boolean {
  const t = normalize(text);
  return !t || t === "select one" || t === "select" || t === "choose one" || t === "please select";
}

function closeOpenMenus(): void {
  document.activeElement?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
  document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
}

function listboxForTrigger(trigger: HTMLElement): Element | null {
  const controls = trigger.getAttribute("aria-controls") || trigger.getAttribute("aria-owns");
  if (controls) {
    const lb = document.getElementById(controls) ?? queryDeep(document, `#${CSS.escape(controls)}`);
    if (lb) return lb;
  }
  const labelledBy = trigger.getAttribute("aria-labelledby");
  if (labelledBy) {
    const lb = document.getElementById(labelledBy) ?? queryDeep(document, `#${CSS.escape(labelledBy)}`);
    if (lb?.getAttribute("role") === "listbox") return lb;
  }
  return (trigger.closest("[data-automation-id]")?.querySelector("[role='listbox']") as Element | null)
    ?? (trigger.parentElement?.querySelector("[role='listbox']") as Element | null)
    ?? null;
}

function dropdownOptions(trigger: HTMLElement): HTMLElement[] {
  const selectors = "[role='listbox'] [role='option'], [role='option'], [data-automation-id='menuItem'], [data-automation-id='promptOption'], [data-automation-id='promptLeafNode'], [role='listbox'] li";
  const listbox = listboxForTrigger(trigger);
  const root: ParentNode = listbox ?? document;
  const nodes = queryAllDeep(root, selectors) as HTMLElement[];
  return nodes.filter((n) => {
    const text = n.textContent?.trim() || "";
    return text && !isPlaceholderOption(text) && n.getClientRects().length > 0;
  });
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
  try {
    el.select();
  } catch {
    /* some ATS inputs reject select() */
  }

  // Prefer the browser editing pipeline — React/Workday controlled inputs commit this reliably.
  if (typeof document.execCommand === "function") {
    const inserted = document.execCommand("insertText", false, value);
    if (inserted && el.value === value) {
      el.dispatchEvent(new Event("change", { bubbles: true }));
      return;
    }
  }

  // React 16+ ignores synthetic input unless the value tracker sees a real change.
  const tracker = (el as HTMLInputElement & { _valueTracker?: { setValue: (v: string) => void } })._valueTracker;
  if (tracker) tracker.setValue(el.value);
  if (desc?.set) {
    desc.set.call(el, "");
    if (tracker) tracker.setValue("");
    desc.set.call(el, value);
  } else {
    el.value = value;
  }
  el.dispatchEvent(new InputEvent("input", { bubbles: true, cancelable: true, inputType: "insertFromPaste", data: value }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
  el.dispatchEvent(new KeyboardEvent("keyup", { bubbles: true, key: "Unidentified" }));
  // Do not blur here — immediate blur races ATS validation before React/Workday commits state.
}

function parseDateValue(value: string): Date | null {
  const trimmed = value.trim();
  if (!trimmed) return null;

  const iso = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (iso) {
    const d = new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
    return Number.isNaN(d.getTime()) ? null : d;
  }

  const us = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (us) {
    const d = new Date(Number(us[3]), Number(us[1]) - 1, Number(us[2]));
    return Number.isNaN(d.getTime()) ? null : d;
  }

  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function formatDateForInput(date: Date, inputType: string): string {
  const yyyy = String(date.getFullYear());
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return inputType === "date" ? `${yyyy}-${mm}-${dd}` : `${mm}/${dd}/${yyyy}`;
}

function looksLikeDateField(el: Element, value: string): boolean {
  const input = el as HTMLInputElement;
  const blob = [
    input.type,
    input.placeholder,
    input.getAttribute("aria-label"),
    input.getAttribute("name"),
    input.id,
    input.closest("[data-automation-id*='formField'], .field, .form-group")?.textContent,
    value,
  ].filter(Boolean).join(" ");
  if (/mm\s*\/?\s*yyyy/i.test(blob)) return false;
  return /date|mm\s*\/?\s*dd\s*\/?\s*yyyy|yyyy\s*-\s*mm\s*-\s*dd/i.test(blob);
}

function looksLikeMonthYearField(el: Element, value: string): boolean {
  const input = el as HTMLInputElement;
  const blob = [
    input.placeholder,
    input.getAttribute("aria-label"),
    input.closest("[data-automation-id*='formField'], .field, .form-group")?.textContent,
    value,
  ].filter(Boolean).join(" ");
  return /mm\s*\/?\s*yyyy|month\s*year/i.test(blob) || /^\d{2}\/\d{4}$/.test(value.trim());
}

function formatMonthYearValue(value: string): string {
  const trimmed = value.trim();
  const iso = trimmed.match(/^(\d{4})-(\d{2})$/);
  if (iso) return `${iso[2]}/${iso[1]}`;
  const slash = trimmed.match(/^(\d{1,2})\/(\d{4})$/);
  if (slash) return `${slash[1].padStart(2, "0")}/${slash[2]}`;
  return trimmed;
}

async function fillMonthYear(el: Element, value: string): Promise<boolean> {
  const input = el as HTMLInputElement;
  const formatted = formatMonthYearValue(value);
  if (!input || !formatted) return false;

  input.scrollIntoView({ block: "center", behavior: "instant" });
  await sleep(jitter(30, 80));
  setNativeValue(input, formatted);
  input.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true }));
  input.dispatchEvent(new KeyboardEvent("keyup", { key: "Tab", bubbles: true }));
  closeOpenMenus();
  await sleep(jitter(80, 160));

  if (input.value === formatted || input.value.includes(formatted)) return true;

  // Open calendar and try to pick month/year if direct typing didn't stick.
  const trigger = input.closest("[data-automation-id*='dateInput']")?.querySelector("button")
    ?? input.parentElement?.querySelector("button[aria-label*='calendar'], button[data-automation-id*='dateIcon']");
  if (trigger instanceof HTMLElement) {
    trigger.click();
    await sleep(jitter(120, 220));
    closeOpenMenus();
  }

  return input.value === formatted || input.value.includes(formatted.slice(0, 5));
}

function visibleDatePickerDay(date: Date): HTMLElement | null {
  const day = String(date.getDate());
  const candidates = [
    ...document.querySelectorAll<HTMLElement>(
      "[role='dialog'] button, [data-automation-id*='calendar'] button, [data-automation-id*='date'] button, .react-datepicker button",
    ),
  ].filter((el) => {
    const text = normalize(el.textContent || "");
    if (text !== day) return false;
    if (el.getAttribute("disabled") === "true" || el.hasAttribute("disabled")) return false;
    return el.getClientRects().length > 0;
  });
  return candidates[0] ?? null;
}

async function fillDate(el: Element, value: string): Promise<boolean> {
  const input = el as HTMLInputElement;
  const date = parseDateValue(value);
  if (!input || !date) return false;

  const formatted = formatDateForInput(date, input.type);
  input.scrollIntoView({ block: "center", behavior: "instant" });
  await sleep(jitter(30, 80));

  setNativeValue(input, formatted);
  input.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true }));
  input.dispatchEvent(new KeyboardEvent("keyup", { key: "Tab", bubbles: true }));
  closeOpenMenus();
  await sleep(jitter(80, 160));

  if (input.value === formatted || input.value.includes(formatted.slice(0, 5))) return true;

  const button = visibleDatePickerDay(date);
  if (button) {
    selectOptionByPointer(button);
    await sleep(jitter(80, 160));
    closeOpenMenus();
    return Boolean(input.value);
  }

  return false;
}

async function fillText(el: Element, value: string): Promise<boolean> {
  const html = el as HTMLInputElement | HTMLTextAreaElement;
  if (!html || !value) return false;
  html.scrollIntoView({ block: "center", behavior: "instant" });
  await sleep(jitter(30, 80));
  setNativeValue(html, value);
  await sleep(jitter(60, 120));

  if (html.value !== value) {
    // Slow path for stubborn Workday/React inputs: clear then type.
    html.focus();
    try {
      html.select();
    } catch {
      /* ignore */
    }
    document.execCommand?.("selectAll", false);
    document.execCommand?.("delete", false);
    for (const ch of value) {
      document.execCommand?.("insertText", false, ch);
      html.dispatchEvent(new InputEvent("input", { bubbles: true, cancelable: true, inputType: "insertText", data: ch }));
      await sleep(8);
    }
    html.dispatchEvent(new Event("change", { bubbles: true }));
    await sleep(jitter(40, 90));
  }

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
    const listbox = document.getElementById(listboxId) ?? queryDeep(document, `#${CSS.escape(listboxId)}`);
    if (listbox) {
      const scoped = queryAllDeep(listbox, selectors) as HTMLElement[];
      if (scoped.length) return scoped;
      if (listbox.getAttribute("role") === "option") return [listbox as HTMLElement];
    }
  }

  // Menu may render inline within the container.
  const inlineMenu = container?.querySelector(".select__menu, [class*='select__menu']");
  if (inlineMenu) {
    const scoped = queryAllDeep(inlineMenu, selectors) as HTMLElement[];
    if (scoped.length) return scoped;
  }

  // Fallback: any visible menu currently open in the document (portal-rendered).
  return (queryAllDeep(document, selectors) as HTMLElement[]).filter(
    (o) => o.textContent?.trim() && o.getClientRects().length > 0,
  );
}

function reactSelectHasValue(container: Element | null, value: string): boolean {
  if (!container) return false;
  const selected =
    container.querySelector(".select__single-value, [class*='select__single-value'], [class*='singleValue']") ??
    container.querySelector(".select__value-container, [class*='select__value-container'], [class*='ValueContainer']");
  const text = selected?.textContent?.trim() || "";
  return Boolean(text) && optionScore(text, value) >= 0.5;
}

async function waitForReactSelectValue(container: Element | null, value: string): Promise<boolean> {
  for (let attempt = 0; attempt < 5; attempt++) {
    if (reactSelectHasValue(container, value)) return true;
    await sleep(50);
  }
  return false;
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
    if (await waitForReactSelectValue(container, value)) return true;

    // Some React Select builds intermittently ignore a synthetic pointer chain.
    // Retry through HTMLElement.click(), but only report success after the value is rendered.
    if (option.isConnected) {
      (option as HTMLElement).click();
      if (await waitForReactSelectValue(container, value)) return true;
    }
  }

  // Keyboard fallback: after filtering, ArrowDown + Enter commits the first matching option.
  if (input && options.length > 0) {
    input.focus();
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", code: "ArrowDown", bubbles: true, cancelable: true }));
    input.dispatchEvent(new KeyboardEvent("keyup", { key: "ArrowDown", code: "ArrowDown", bubbles: true }));
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    input.dispatchEvent(new KeyboardEvent("keyup", { key: "Enter", bubbles: true, cancelable: true }));
    if (await waitForReactSelectValue(container, value)) return true;
  }

  // Give up cleanly instead of claiming success and leaving the menu over later fields.
  (input ?? control ?? document.body).dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  closeOpenMenus();
  return false;
}

async function fillCustomDropdown(el: Element, value: string): Promise<boolean> {
  if (await fillReactSelect(el, value)) return true;

  const html = el as HTMLElement;
  const trigger =
    (html.closest("[role='combobox'], [aria-haspopup='listbox'], button[data-automation-id*='dropdown']") as HTMLElement | null)
    ?? (html.querySelector("[role='combobox'], [aria-haspopup='listbox'], button") as HTMLElement | null)
    ?? html;

  trigger.scrollIntoView({ block: "center", behavior: "instant" });
  trigger.focus();
  trigger.click();
  await sleep(jitter(120, 280));

  // Workday multiselect / prompt search: type into the active search input.
  const searchInput =
    (document.activeElement instanceof HTMLInputElement ? document.activeElement : null)
    ?? (trigger instanceof HTMLInputElement ? trigger : null)
    ?? (trigger.querySelector("input") as HTMLInputElement | null)
    ?? (trigger.parentElement?.querySelector("input") as HTMLInputElement | null);

  if (searchInput) {
    setNativeValue(searchInput, value);
    await sleep(jitter(180, 320));
  }

  let candidates = dropdownOptions(trigger);

  if (candidates.length === 0) {
    trigger.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    trigger.dispatchEvent(new KeyboardEvent("keyup", { key: "ArrowDown", bubbles: true }));
    await sleep(jitter(100, 200));
    candidates = dropdownOptions(trigger);
  }

  const option = pickBestOption(candidates, (n) => n.textContent || "", value);
  if (!option) {
    closeOpenMenus();
    await sleep(jitter(60, 120));
    return false;
  }

  selectOptionByPointer(option);
  option.click();
  await sleep(jitter(100, 200));

  // Workday: Enter commits keyboard-highlighted option if click didn't stick.
  (searchInput ?? trigger).dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
  (searchInput ?? trigger).dispatchEvent(new KeyboardEvent("keyup", { key: "Enter", bubbles: true }));
  await sleep(jitter(80, 160));
  closeOpenMenus();
  await sleep(jitter(60, 120));
  return true;
}

/** Split "Computer Science and Statistics" into searchable Workday Field-of-Study candidates. */
function fieldOfStudyCandidates(value: string): string[] {
  const raw = value.trim();
  if (!raw) return [];
  const parts = raw
    .split(/\s*(?:,|&|\/|\band\b)\s*/i)
    .map((s) => s.trim())
    .filter((s) => s.length > 1);
  const out = [raw, ...parts];
  if (/computer science/i.test(raw)) out.push("Computer Science");
  if (/statistics/i.test(raw)) out.push("Statistics");
  if (/data science/i.test(raw)) out.push("Data Science");
  return [...new Set(out)];
}

async function fillFieldOfStudy(el: Element, value: string): Promise<boolean> {
  const candidates = fieldOfStudyCandidates(value);
  let anyOk = false;
  for (const candidate of candidates.slice(0, 4)) {
    const ok = await fillCustomDropdown(el, candidate);
    if (ok) {
      anyOk = true;
      // Workday often allows only one — stop after first success unless more are needed.
      // Try one additional major once; if it fails, keep the first.
      if (candidates.length > 1 && candidate === candidates[0] && candidates[1]) {
        const second = await fillCustomDropdown(el, candidates[1]!);
        if (second) return true;
      }
      return true;
    }
  }
  return anyOk;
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

function isResumeUploadField(m: MatchedField): boolean {
  if (!m.field.isFile) return false;
  const signals = normalize(
    `${m.field.label} ${m.field.name} ${m.field.ariaLabel} ${m.field.section} ${m.field.selector}`,
  );
  if (/cover letter|portfolio|photo|image|transcript|certificate/.test(signals)) return false;
  return /\bresume\b|\bcv\b|curriculum vitae/.test(signals);
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function fillFileUpload(el: Element, stored: StoredResumeFile): Promise<boolean> {
  const input = el as HTMLInputElement;
  if (input.type !== "file" || input.disabled) return false;
  const file = new File(
    [base64ToBytes(stored.base64)],
    stored.fileName,
    { type: stored.mimeType, lastModified: stored.lastModified },
  );
  const transfer = new DataTransfer();
  transfer.items.add(file);
  input.files = transfer.files;
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
  await sleep(jitter(100, 220));
  return input.files?.length === 1 && input.files[0]?.name === stored.fileName;
}

function shouldAttemptFill(m: MatchedField, resumeAvailable = false): boolean {
  if (m.field.isFile) return resumeAvailable && isResumeUploadField(m);
  if (m.bucket === "autofill") return true;
  if (m.bucket === "review" && !m.field.isTextarea && m.value) return true;
  return false;
}

async function fillOne(
  m: MatchedField,
  resumeFile: StoredResumeFile | null,
): Promise<{ ok: boolean; message: string }> {
  const el = queryDeep(document, m.field.selector);
  if (!el) return { ok: false, message: `element not found: ${m.field.selector}` };
  if (!shouldAttemptFill(m, Boolean(resumeFile))) return { ok: false, message: "skipped (review/file/essay)" };

  try {
    if (m.field.isFile && resumeFile) {
      const ok = await fillFileUpload(el, resumeFile);
      return { ok, message: ok ? `attached ${resumeFile.fileName}` : `resume attach failed for ${resumeFile.fileName}` };
    }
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
    if (m.field.isCustomDropdown || /field of study|discipline|major/i.test(m.field.label)) {
      const fos = /field of study|discipline|major|concentration/i.test(m.field.label);
      const ok = fos ? await fillFieldOfStudy(el, m.value) : await fillCustomDropdown(el, m.value);
      return { ok, message: ok ? "filled dropdown" : `dropdown option not found for "${m.value}"` };
    }
    if (m.field.tag === "input" && looksLikeMonthYearField(el, m.value)) {
      const ok = await fillMonthYear(el, m.value);
      return { ok, message: ok ? "filled month/year" : `month/year fill failed for ${m.profileKey}` };
    }
    if (m.field.tag === "input" && looksLikeDateField(el, m.value)) {
      const ok = await fillDate(el, m.value);
      return { ok, message: ok ? "filled date" : `date fill failed for ${m.profileKey}` };
    }
    if (m.field.isTextarea || m.field.tag === "input") {
      let ok = await fillText(el as HTMLInputElement, m.value);
      // Workday Company is often a search prompt — fall back to dropdown select.
      if (!ok && /\bcompany\b/i.test(m.field.label)) {
        ok = await fillCustomDropdown(el, m.value);
      }
      if (ok && /\bcompany\b/i.test(m.field.label)) {
        const input = el as HTMLInputElement;
        if (!input.value && !(el.textContent || "").includes(m.value.slice(0, 6))) {
          ok = await fillCustomDropdown(el, m.value);
        }
      }
      return { ok, message: ok ? "filled text" : `text fill failed for ${m.profileKey}` };
    }
    return { ok: false, message: "unsupported control" };
  } catch (e) {
    return { ok: false, message: String(e) };
  }
}

export async function executeFillPlan(
  plan: FillPlan,
  resumeFile: StoredResumeFile | null = null,
): Promise<FillResult> {
  guardNoAutoSubmit();
  const details: FillResult["details"] = [];
  let filled = 0, failed = 0;
  const resumeAvailable = Boolean(resumeFile);

  const toFill = [
    ...plan.matched.filter((m) => shouldAttemptFill(m, resumeAvailable)),
    ...plan.review.filter((m) => shouldAttemptFill(m, resumeAvailable)),
  ];

  for (const m of toFill) {
    closeOpenMenus();
    const r = await fillOne(m, resumeFile);
    details.push({ fieldId: m.field.id, status: r.ok ? "filled" : "failed", message: r.message });
    if (r.ok) filled++;
    else failed++;
  }

  const skipped = plan.unmatched.length
    + plan.review.filter((r) => !shouldAttemptFill(r, resumeAvailable)).length
    + plan.matched.filter((m) => !toFill.includes(m)).length;

  return { filled, failed, skipped, review: plan.review.length, details };
}

export function observeFormChanges(onChange: () => void): MutationObserver {
  const root = document.querySelector("form, main, body") ?? document.body;
  const obs = new MutationObserver(() => onChange());
  obs.observe(root, { childList: true, subtree: true, attributes: true });
  return obs;
}

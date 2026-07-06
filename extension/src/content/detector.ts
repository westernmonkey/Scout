import type { AtsPlatform, DetectedField } from "@shared/types";

export interface SiteAdapter {
  platform: AtsPlatform;
  matches(url: string): boolean;
  enhance?(fields: DetectedField[]): DetectedField[];
  formRoot?(): Element | null;
}

const FILL_ID_ATTR = "data-sc-fill-id";

function stampElement(el: Element): string {
  const html = el as HTMLElement;
  let id = html.getAttribute(FILL_ID_ATTR);
  if (!id) {
    id = crypto.randomUUID();
    html.setAttribute(FILL_ID_ATTR, id);
  }
  return id;
}

function labelFor(el: Element): string {
  const html = el as HTMLInputElement;
  const id = html.id;
  if (id) {
    const lbl = document.querySelector(`label[for="${CSS.escape(id)}"]`);
    if (lbl?.textContent) return lbl.textContent.replace(/\*/g, "").trim();
  }
  const aria = html.getAttribute("aria-label") || "";
  if (aria) return aria.replace(/\*/g, "").trim();
  const labelledby = html.getAttribute("aria-labelledby");
  if (labelledby) {
    const parts = labelledby.split(/\s+/).map((x) => document.getElementById(x)?.textContent?.trim() || "");
    const joined = parts.join(" ").replace(/\*/g, "").trim();
    if (joined) return joined;
  }
  const parentLabel = el.closest("label");
  if (parentLabel?.textContent) return parentLabel.textContent.replace(/\*/g, "").trim();
  const field = el.closest(".field, .form-group, [class*='field']");
  const lbl = field?.querySelector("label");
  if (lbl?.textContent) return lbl.textContent.replace(/\*/g, "").trim();
  const prev = el.previousElementSibling;
  if (prev?.textContent && prev.textContent.length < 120) return prev.textContent.replace(/\*/g, "").trim();
  return "";
}

function sectionFor(el: Element): string {
  const header = el.closest("section, fieldset, form, div")?.querySelector("h1,h2,h3,h4,legend");
  return header?.textContent?.trim().slice(0, 60) || "";
}

function workdayExperienceSection(el: Element): string {
  let node: Element | null = el;
  while (node) {
    const headings = node.querySelectorAll("h1,h2,h3,h4,[data-automation-id*='title']");
    for (const h of headings) {
      const text = h.textContent?.replace(/\*/g, "").trim() || "";
      if (/work experience\s*\d*|employment\s*\d*/i.test(text)) return text.slice(0, 60);
    }
    const automationId = node.getAttribute("data-automation-id") || "";
    if (/workExperience|work-experience|employmentHistory/i.test(automationId)) {
      const title = node.querySelector("h3,h4,[data-automation-id*='title']")?.textContent?.replace(/\*/g, "").trim();
      if (title) return title.slice(0, 60);
    }
    node = node.parentElement;
  }
  if (/my experience/i.test(document.title) || /my experience/i.test(document.body.innerText.slice(0, 500))) {
    return "My Experience";
  }
  return "";
}

function isVisible(el: Element): boolean {
  const html = el as HTMLElement;
  if (html.type === "file") return true;
  const style = window.getComputedStyle(html);
  if (style.display === "none" || style.visibility === "hidden") return false;
  const rect = html.getBoundingClientRect();
  return rect.width > 0 || rect.height > 0 || html.type === "hidden";
}

function selectorFor(el: Element): string {
  const fillId = stampElement(el);
  return `[${FILL_ID_ATTR}="${fillId}"]`;
}

export function scanDomFields(root: ParentNode = document): DetectedField[] {
  const nodes = root.querySelectorAll(
    "input:not([type=hidden]):not([type=submit]):not([type=button]), textarea, select, [role='combobox'], [aria-haspopup='listbox'], button[aria-haspopup='listbox'], button[data-automation-id*='dropdown'], [contenteditable='true']",
  );
  const out: DetectedField[] = [];
  nodes.forEach((el, idx) => {
    const html = el as HTMLInputElement;
    if (!isVisible(el)) return;
    const tag = el.tagName.toLowerCase();
    const inputType = html.type || tag;
    const isSelect = tag === "select";
    const isTextarea = tag === "textarea";
    const isFile = inputType === "file";
    const isReactSelect = !!el.closest(".select__container, .select-shell, [class*='react-select']");
    const role = el.getAttribute("role") || "";
    const hasListboxPopup = el.getAttribute("aria-haspopup") === "listbox";
    const isWorkdayDropdown = tag === "button" && !!el.getAttribute("data-automation-id")?.includes("dropdown");
    const isCustomDropdown = role === "combobox" || isReactSelect || hasListboxPopup || isWorkdayDropdown;
    out.push({
      id: stampElement(el),
      selector: selectorFor(el),
      tag,
      inputType,
      label: labelFor(el),
      placeholder: html.placeholder || "",
      autocomplete: html.autocomplete || "",
      section: sectionFor(el),
      name: html.name || html.id || "",
      ariaLabel: html.getAttribute("aria-label") || "",
      required: html.required || html.getAttribute("aria-required") === "true",
      isFile,
      isTextarea,
      isSelect,
      isCustomDropdown,
    });
  });
  return out;
}

const greenhouseAdapter: SiteAdapter = {
  platform: "greenhouse",
  matches: (url) => /greenhouse\.io/i.test(url),
  formRoot: () => document.querySelector("#application_form, form#application_form, form[action*='greenhouse'], .application--container, #main"),
  enhance(fields) {
    return fields.map((f) => ({
      ...f,
      section: f.section || (document.querySelector(".application--header")?.textContent?.trim() ?? ""),
    }));
  },
};

const leverAdapter: SiteAdapter = {
  platform: "lever",
  matches: (url) => /jobs\.lever\.co|lever\.co/i.test(url),
  formRoot: () => document.querySelector("form.postings-form, form.application-form, form"),
};

const workdayAdapter: SiteAdapter = {
  platform: "workday",
  matches: (url) => /myworkdayjobs\.com|workday\.com/i.test(url),
  formRoot: () => document.querySelector("[data-automation-id='jobApplicationContainer'], main"),
  enhance(fields) {
    return fields.map((f) => {
      const el = document.querySelector(f.selector);
      const row = el?.closest("[data-automation-id*='formField']");
      const rowLabel = row?.querySelector("[data-automation-id*='label'], label")?.textContent?.replace(/\*/g, "").trim();
      const expSection = el ? workdayExperienceSection(el) : "";
      return {
        ...f,
        label: rowLabel && (!f.label || f.label.length < 3) ? rowLabel : f.label,
        section: expSection || f.section,
      };
    });
  },
};

const genericAdapter: SiteAdapter = {
  platform: "generic",
  matches: () => true,
  formRoot: () => document.querySelector("form") || document.body,
};

const ADAPTERS: SiteAdapter[] = [greenhouseAdapter, leverAdapter, workdayAdapter, genericAdapter];

export function resolveAdapter(url: string): SiteAdapter {
  return ADAPTERS.find((a) => a.matches(url)) ?? genericAdapter;
}

export function detectFields(url: string): { fields: DetectedField[]; ats: AtsPlatform } {
  const adapter = resolveAdapter(url);
  const root = adapter.formRoot?.() ?? document;
  let fields = scanDomFields(root);
  if (adapter.enhance) fields = adapter.enhance(fields);
  return { fields, ats: adapter.platform };
}

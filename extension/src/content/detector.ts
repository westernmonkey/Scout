import type { AtsPlatform, DetectedField } from "@shared/types";
import {
  bestFormRoot,
  FILL_ID_ATTR,
  FIELD_NODES_SELECTOR,
  queryAllDeep,
  queryDeep,
} from "./dom-utils";

export interface SiteAdapter {
  platform: AtsPlatform;
  matches(url: string): boolean;
  enhance?(fields: DetectedField[]): DetectedField[];
  formRoot?(): Element | null;
}

function stampElement(el: Element): string {
  const html = el as HTMLElement;
  let id = html.getAttribute(FILL_ID_ATTR);
  if (!id) {
    id = crypto.randomUUID();
    html.setAttribute(FILL_ID_ATTR, id);
  }
  return id;
}

function resolveLabelledBy(labelledby: string): string {
  const parts = labelledby
    .split(/\s+/)
    .map((x) => queryDeep(document, `#${CSS.escape(x)}`)?.textContent?.trim() || document.getElementById(x)?.textContent?.trim() || "");
  return parts.join(" ").replace(/\*/g, "").trim();
}

function labelFromComposedAncestors(el: Element): string {
  let node: Element | null = el;
  while (node) {
    const field = node.closest(
      ".field, .form-group, [class*='field'], [class*='Field'], oc-field, sr-field, [data-test*='field']",
    );
    const lbl =
      field?.querySelector("label, [slot='label'], [class*='label']")?.textContent?.replace(/\*/g, "").trim() ||
      field?.querySelector("legend")?.textContent?.replace(/\*/g, "").trim();
    if (lbl && lbl.length < 120) return lbl;

    const heading = field?.querySelector("h1,h2,h3,h4,h5")?.textContent?.replace(/\*/g, "").trim();
    if (heading && heading.length < 120) return heading;

    if (node.parentElement) {
      node = node.parentElement;
    } else {
      const root = node.getRootNode();
      if (root instanceof ShadowRoot) node = root.host;
      else break;
    }
  }
  return "";
}

function labelFor(el: Element): string {
  const html = el as HTMLInputElement;
  const id = html.id;
  if (id) {
    const lbl = queryDeep(document, `label[for="${CSS.escape(id)}"]`);
    if (lbl?.textContent) return lbl.textContent.replace(/\*/g, "").trim();
  }
  const aria = html.getAttribute("aria-label") || "";
  if (aria) return aria.replace(/\*/g, "").trim();
  const labelledby = html.getAttribute("aria-labelledby");
  if (labelledby) {
    const joined = resolveLabelledBy(labelledby);
    if (joined) return joined;
  }
  const parentLabel = el.closest("label");
  if (parentLabel?.textContent) return parentLabel.textContent.replace(/\*/g, "").trim();
  const field = el.closest(".field, .form-group, [class*='field']");
  const lbl = field?.querySelector("label");
  if (lbl?.textContent) return lbl.textContent.replace(/\*/g, "").trim();
  const prev = el.previousElementSibling;
  if (prev?.textContent && prev.textContent.length < 120) return prev.textContent.replace(/\*/g, "").trim();
  return labelFromComposedAncestors(el);
}

function sectionFor(el: Element): string {
  let node: Element | null = el;
  while (node) {
    const header = node.querySelector(":scope > h1, :scope > h2, :scope > h3, :scope > h4, :scope > legend");
    if (header?.textContent) return header.textContent.trim().slice(0, 60);
    if (node.parentElement) node = node.parentElement;
    else {
      const root = node.getRootNode();
      if (root instanceof ShadowRoot) node = root.host;
      else break;
    }
  }
  return "";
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

export function scanDomFields(root: ParentNode = document, deep = false): DetectedField[] {
  const nodes = deep
    ? queryAllDeep(root, FIELD_NODES_SELECTOR)
    : [...root.querySelectorAll(FIELD_NODES_SELECTOR)];
  const out: DetectedField[] = [];
  nodes.forEach((el) => {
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
      const el = queryDeep(document, f.selector);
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

const smartRecruitersAdapter: SiteAdapter = {
  platform: "smartrecruiters",
  matches: (url) => /smartrecruiters\.com/i.test(url),
  formRoot: () =>
    document.querySelector(
      "sr-application-form, oc-oneclick-form, oc-application-form, [data-test='application-form'], main",
    ) || bestFormRoot(),
  enhance(fields) {
    return fields.map((f) => {
      const el = queryDeep(document, f.selector);
      const composedLabel = el ? labelFromComposedAncestors(el) : "";
      const section =
        f.section ||
        (el ? sectionFor(el) : "") ||
        document.querySelector("h1,h2")?.textContent?.trim().slice(0, 60) ||
        "Application";
      return {
        ...f,
        label: composedLabel && (!f.label || f.label.length < 3) ? composedLabel : f.label,
        section,
      };
    });
  },
};

const genericAdapter: SiteAdapter = {
  platform: "generic",
  matches: () => true,
  formRoot: () => bestFormRoot(),
};

const ADAPTERS: SiteAdapter[] = [
  greenhouseAdapter,
  leverAdapter,
  workdayAdapter,
  smartRecruitersAdapter,
  genericAdapter,
];

export function resolveAdapter(url: string): SiteAdapter {
  return ADAPTERS.find((a) => a.matches(url)) ?? genericAdapter;
}

export function detectFields(url: string): { fields: DetectedField[]; ats: AtsPlatform } {
  const adapter = resolveAdapter(url);
  const root = adapter.formRoot?.() ?? document;
  const useDeep = adapter.platform === "smartrecruiters" || adapter.platform === "generic";
  let fields = scanDomFields(root, useDeep);
  if (adapter.enhance) fields = adapter.enhance(fields);
  return { fields, ats: adapter.platform };
}

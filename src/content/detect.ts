import type { AtsPlatform, DetectedField } from "../core/types";
import {
  bestFormRoot,
  FILL_ID_ATTR,
  FIELD_NODES_SELECTOR,
  queryAllDeep,
  queryDeep,
} from "./dom";
import { detectAts, pageLooksLikeGreenhouseEmbed, pageLooksLikePaycor } from "./site";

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

function isNumericOnlyLabel(text: string): boolean {
  return /^\d+$/.test(text.trim());
}

function cleanPrompt(text: string): string {
  return text
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/&quot;/g, "\"")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function newtonQuestionPrompt(el: Element): string {
  const parent = el.closest(".gnewtonQuestionInputClass, .gnewtonFieldInputClass");
  const hidden = parent?.querySelector(
    "input[type='hidden'][name*='question_']:not([name$='_answer']):not([name*='desclaimerText'])",
  ) as HTMLInputElement | null;
  const value = cleanPrompt(hidden?.value || "");
  return value.replace(/^[^A-Za-z0-9(]+/, "");
}

function newtonSubsection(el: Element): string {
  const section = el.closest(".gnewtonSectionClass");
  if (!section) return "";
  let node: Element | null = el.closest("div");
  while (node && node !== section) {
    let prev: Element | null = node.previousElementSibling;
    while (prev) {
      const hidden = prev.querySelector?.("input[type='hidden'][name*='desclaimerText']") as HTMLInputElement | null;
      const bold = prev.querySelector?.("p b, b, strong");
      const text = cleanPrompt(hidden?.value || bold?.textContent || "");
      if (text) return text.replace(/:$/, "");
      prev = prev.previousElementSibling;
    }
    node = node.parentElement;
  }
  return "";
}

function choiceQuestionFor(el: Element): string {
  const newtonPrompt = newtonQuestionPrompt(el);
  if (newtonPrompt && newtonPrompt.length < 220 && !/^(yes|no)$/i.test(newtonPrompt)) return newtonPrompt;

  const fieldset = el.closest("fieldset");
  const legend = fieldset?.querySelector("legend")?.textContent?.replace(/\*/g, "").trim();
  if (legend && legend.length > 3 && legend.length < 220 && !/^(yes|no)$/i.test(legend)) return legend;

  const row = el.closest("tr");
  if (row) {
    const cells = [...row.querySelectorAll("td, th")];
    for (const cell of cells) {
      if (cell.contains(el)) continue;
      const cellText = cell.textContent?.replace(/\*/g, "").replace(/\s+/g, " ").trim() || "";
      if (cellText.length > 5 && cellText.length < 220 && !/^(yes|no)$/i.test(cellText)) return cellText;
    }
    const firstCell = row.querySelector("td, th");
    const firstText = firstCell?.textContent?.replace(/\*/g, "").replace(/\s+/g, " ").trim() || "";
    if (firstText.length > 5 && firstText.length < 220 && !/^(yes|no)$/i.test(firstText)) return firstText;
  }

  let prev: Element | null = el.parentElement?.previousElementSibling ?? null;
  for (let i = 0; i < 4 && prev; i++) {
    const text = prev.textContent?.replace(/\*/g, "").replace(/\s+/g, " ").trim() || "";
    if (text.length > 10 && text.length < 220 && (/\?/.test(text) || /are you|will you|have you|how did/i.test(text))) {
      return text;
    }
    prev = prev.previousElementSibling;
  }

  const container = el.closest(
    ".form-group, .field, tr, [class*='question'], [class*='Question'], [class*='form-row'], [class*='FormRow']",
  );
  const rowLabel = container?.querySelector("label, .label, [class*='label'], b, strong, th")?.textContent
    ?.replace(/\*/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (rowLabel && rowLabel.length > 5 && rowLabel.length < 220 && !/^(yes|no)$/i.test(rowLabel)) return rowLabel;

  return "";
}

function paycorRowLabel(el: Element): string {
  const row = el.closest("tr");
  if (!row) return choiceQuestionFor(el);
  const labelCell = row.querySelector("td:first-child, th:first-child, label");
  const text = labelCell?.textContent?.replace(/\*/g, "").replace(/\s+/g, " ").trim() || "";
  if (text.length > 2 && text.length < 120 && !isNumericOnlyLabel(text)) return text;
  return choiceQuestionFor(el);
}

function labelFor(el: Element): string {
  const html = el as HTMLInputElement;
  const inputType = html.type || el.tagName.toLowerCase();
  const id = html.id;
  let result = "";
  if (id) {
    const lbl = queryDeep(document, `label[for="${CSS.escape(id)}"]`);
    if (lbl?.textContent) result = lbl.textContent.replace(/\*/g, "").trim();
  }
  if (!result) {
    const aria = html.getAttribute("aria-label") || "";
    if (aria) result = aria.replace(/\*/g, "").trim();
  }
  if (!result) {
    const labelledby = html.getAttribute("aria-labelledby");
    if (labelledby) {
      const joined = resolveLabelledBy(labelledby);
      if (joined) result = joined;
    }
  }
  if (!result) {
    const parentLabel = el.closest("label");
    if (parentLabel?.textContent) result = parentLabel.textContent.replace(/\*/g, "").trim();
  }
  if (!result) {
    const field = el.closest(".field, .form-group, [class*='field'], [data-automation-id*='formField']");
    const lbl = field?.querySelector("label, [data-automation-id*='label']");
    if (lbl?.textContent) result = lbl.textContent.replace(/\*/g, "").trim();
  }
  if (!result) {
    const autoId = html.getAttribute("data-automation-id") || "";
    if (/address.?line.?1|address1|addressLine1|street/i.test(autoId) || /address.?line.?1|address1|street/i.test(html.name || "")) {
      result = "Address Line 1";
    } else if (/address.?line.?2|address2|addressLine2/i.test(autoId) || /address.?line.?2|address2/i.test(html.name || "")) {
      result = "Address Line 2";
    } else if (/\bcity\b/i.test(autoId) || /\bcity\b/i.test(html.name || "")) {
      result = "City";
    } else if (/\bstate\b|province|region/i.test(autoId) || /\bstate\b|province/i.test(html.name || "")) {
      result = "State";
    } else if (/postal|zip/i.test(autoId) || /postal|zip/i.test(html.name || "")) {
      result = "Postal Code";
    }
  }
  if (!result) {
    const placeholder = (html.placeholder || "").replace(/\*/g, "").trim();
    if (placeholder && placeholder.length < 80) result = placeholder;
  }
  if (!result) {
    const legend = el.closest("fieldset")?.querySelector("legend")?.textContent?.replace(/\*/g, "").trim();
    const genericSection = /^(address|contact|personal|personal information|education|experience|employment|additional information|application)$/i;
    if (legend && legend.length < 120 && !genericSection.test(legend)) result = legend;
  }
  if (!result) {
    const prev = el.previousElementSibling;
    if (prev?.textContent && prev.textContent.length < 120) result = prev.textContent.replace(/\*/g, "").trim();
  }
  if (!result) result = labelFromComposedAncestors(el);

  if (isNumericOnlyLabel(result)) result = paycorRowLabel(el) || choiceQuestionFor(el) || "";
  if (
    (inputType === "radio" || inputType === "checkbox") &&
    (/^(yes|no)$/i.test(result.trim()) || result.length < 4)
  ) {
    const q = choiceQuestionFor(el);
    if (q) result = q;
  }
  return result;
}

function sectionFor(el: Element): string {
  let node: Element | null = el;
  while (node) {
    const header = node.querySelector(":scope > h1, :scope > h2, :scope > h3, :scope > h4, :scope > legend");
    if (header?.textContent) return header.textContent.trim().slice(0, 60);
    const newtonSection = node.querySelector(":scope > dl > dt.gnewtonSectionTitleClass, :scope > dt.gnewtonSectionTitleClass");
    if (newtonSection?.textContent) return newtonSection.textContent.replace(/\s+/g, " ").trim().slice(0, 60);
    const paycorHeading = [...node.querySelectorAll("b, strong, h3, h4, legend")].find((h) => {
      const t = h.textContent?.replace(/\*/g, "").trim() || "";
      return /employer|college or university|high school|graduate school|employment history|education\/training/i.test(t);
    });
    if (paycorHeading?.textContent) return paycorHeading.textContent.replace(/\*/g, "").trim().slice(0, 60);
    if (node.parentElement) node = node.parentElement;
    else {
      const root = node.getRootNode();
      if (root instanceof ShadowRoot) node = root.host;
      else break;
    }
  }
  return "";
}

const EXP_HEADING_RE =
  /work experience\s*(\d*)|employment\s*(\d*)|work history\s*(\d*)|job history\s*(\d*)|experience\s+(\d+)|current\s+or\s+most\s+recent|most\s+recent\s+employer|(2nd|second)\s+previous|(3rd|third)\s+previous|(\d+)(?:st|nd|rd|th)\s+previous/i;

function paycorExperienceIndex(text: string): number | null {
  if (/current\s+or\s+most\s+recent|most\s+recent\s+employer/i.test(text)) return 0;
  if (/(?:^|\s)(2nd|second)\s+previous/i.test(text)) return 1;
  if (/(?:^|\s)(3rd|third)\s+previous/i.test(text)) return 2;
  const ord = text.match(/(\d+)(?:st|nd|rd|th)\s+previous/i);
  if (ord?.[1]) {
    const n = Number(ord[1]);
    if (Number.isFinite(n) && n >= 2 && n <= 10) return n - 1;
  }
  return null;
}

function findExperienceHeading(el: Element): { text: string; index: number | null } | null {
  let node: Element | null = el;
  while (node) {
    const headings = node.querySelectorAll(
      "h1,h2,h3,h4,h5,legend,[data-automation-id*='title'],[class*='section-title'],[class*='SectionTitle'],b,strong",
    );
    for (const h of headings) {
      const text = h.textContent?.replace(/\*/g, "").trim() || "";
      const paycorIdx = paycorExperienceIndex(text);
      if (paycorIdx != null) {
        return { text: text.slice(0, 60), index: paycorIdx };
      }
      const m = text.match(EXP_HEADING_RE);
      if (m) {
        const num = Number(m[1] || m[2] || m[3] || m[4] || m[5] || "");
        return {
          text: text.slice(0, 60),
          index: Number.isFinite(num) && num > 0 ? num - 1 : null,
        };
      }
    }
    const automationId = node.getAttribute("data-automation-id") || node.getAttribute("id") || "";
    if (/workExperience|work-experience|employmentHistory|work_history|jobHistory/i.test(automationId)) {
      const title = node.querySelector("h3,h4,[data-automation-id*='title']")?.textContent?.replace(/\*/g, "").trim();
      const m = title?.match(/(\d+)/);
      return {
        text: (title || "Work Experience").slice(0, 60),
        index: m ? Number(m[1]) - 1 : null,
      };
    }
    if (node.parentElement) node = node.parentElement;
    else {
      const root = node.getRootNode();
      if (root instanceof ShadowRoot) node = root.host;
      else break;
    }
  }
  return null;
}

/** Assign experienceIndex by shared block ancestor when headings lack numbers. */
function stampExperienceIndexes(fields: DetectedField[]): DetectedField[] {
  const blockKeys = new Map<Element, number>();
  let nextOrdinal = 0;

  function experienceBlockFor(el: Element | null): Element | null {
    if (!el) return null;
    let node: Element | null = el;
    while (node) {
      const heading = findExperienceHeading(node);
      if (heading) {
        // Prefer a titled container if one exists nearby.
        const container =
          node.closest(
            "[data-automation-id*='workExperience'], [data-automation-id*='employment'], [class*='experience'], [class*='Experience'], fieldset, section, article",
          ) ?? node;
        return container;
      }
      if (/workExperience|employmentHistory|work.history/i.test(node.getAttribute("data-automation-id") || "")) {
        return node;
      }
      if (node.parentElement) node = node.parentElement;
      else {
        const root = node.getRootNode();
        if (root instanceof ShadowRoot) node = root.host;
        else break;
      }
    }
    return null;
  }

  return fields.map((f) => {
    const el = queryDeep(document, f.selector);
    if (!el) return f;

    const heading = findExperienceHeading(el);
    if (!heading && !/work experience|employment|my experience|job history|work history|employment history|previous employer|most recent employer|current or most recent/i.test(f.section)) {
      return f;
    }

    let experienceIndex = heading?.index ?? f.experienceIndex;
    const block = experienceBlockFor(el);
    if (experienceIndex == null && block) {
      if (!blockKeys.has(block)) {
        blockKeys.set(block, nextOrdinal++);
      }
      experienceIndex = blockKeys.get(block);
    } else if (experienceIndex == null && heading) {
      // Single unlabeled "My Experience" block → first entry only.
      experienceIndex = 0;
    }

    const section =
      heading?.text ||
      (typeof experienceIndex === "number" ? `Work Experience ${experienceIndex + 1}` : f.section);

    return {
      ...f,
      section: section || f.section,
      experienceIndex,
    };
  });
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

export function scanDomFields(root: ParentNode = document, deep = true): DetectedField[] {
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
    const isCustomControl =
      /^(SR-|OC-)/i.test(el.tagName) ||
      !!el.closest("sr-field, oc-field, [data-test*='dropdown']");
    const isCustomDropdown =
      role === "combobox" || isReactSelect || hasListboxPopup || isWorkdayDropdown || isCustomControl;
    out.push({
      id: stampElement(el),
      selector: selectorFor(el),
      tag,
      inputType,
      label: labelFor(el),
      placeholder: html.placeholder || "",
      autocomplete: html.autocomplete || "",
      section: [sectionFor(el), newtonSubsection(el)].filter(Boolean).join(" > "),
      name: html.name || html.id || "",
      ariaLabel: html.getAttribute("aria-label") || "",
      required: html.required || html.getAttribute("aria-required") === "true",
      isFile,
      isTextarea,
      isSelect,
      isCustomDropdown,
    });
  });
  return stampExperienceIndexes(out);
}

function dedupeRadioGroups(fields: DetectedField[]): DetectedField[] {
  const seen = new Set<string>();
  return fields.filter((f) => {
    if (f.inputType !== "radio" || !f.name) return true;
    if (seen.has(f.name)) return false;
    seen.add(f.name);
    return true;
  });
}

const greenhouseAdapter: SiteAdapter = {
  platform: "greenhouse",
  matches: (url) => /greenhouse\.io|[?&]gh_jid=|[?&]gh_src=/i.test(url),
  formRoot: () =>
    document.querySelector(
      "#application_form, form#application_form, form[action*='greenhouse'], .application--container, #main_fields, #main, [data-provides='jobboardApplicationForm']",
    ),
  enhance(fields) {
    return fields.map((f) => {
      const el = queryDeep(document, f.selector);
      if (!el) {
        return {
          ...f,
          section: f.section || (document.querySelector(".application--header")?.textContent?.trim() ?? ""),
        };
      }
      const inReactSelect = Boolean(
        el.closest(".select__container, .select-shell, [class*='react-select'], [class*='select__control']"),
      );
      const hasListbox = el.getAttribute("aria-autocomplete") === "list"
        || el.getAttribute("role") === "combobox"
        || Boolean(el.closest("[aria-haspopup='listbox']"));
      let label = f.label;
      // Phone dial-code Country sits next to Phone — keep label "Country" but mark as dropdown.
      const phoneWrap = el.closest("[class*='phone'], [data-qa*='phone'], .field");
      if (/^country$/i.test(label.trim()) && phoneWrap?.querySelector("input[type='tel'], input[name*='phone' i], [class*='phone']")) {
        label = "Phone Country";
      }
      if (/^select\.{0,3}$/i.test(label.trim()) || !label) {
        const fieldLabel = el.closest(".field, .select, [class*='field']")
          ?.querySelector("label, .label, legend, [class*='label']")
          ?.textContent?.replace(/\*/g, "")
          .replace(/\s+/g, " ")
          .trim();
        if (fieldLabel) label = fieldLabel;
      }
      return {
        ...f,
        label: label || f.label,
        isCustomDropdown: f.isCustomDropdown || inReactSelect || hasListbox,
        section: f.section || (document.querySelector(".application--header")?.textContent?.trim() ?? ""),
      };
    });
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
      const row = el?.closest("[data-automation-id*='formField'], [data-automation-id*='FormField']");
      const rowLabel = row
        ?.querySelector("[data-automation-id*='label'], label, legend")
        ?.textContent?.replace(/\*/g, "")
        .replace(/\s+/g, " ")
        .trim();
      const placeholderLabel = /^(select one|select|choose one|please select|type to add|search)$/i.test(
        (f.label || "").trim(),
      );
      const nextLabel =
        rowLabel && (placeholderLabel || !f.label || f.label.length < 3 || rowLabel.length > f.label.length + 10)
          ? rowLabel
          : f.label;
      const looksLikePrompt =
        Boolean(el?.closest("[data-automation-id*='multiSelect'], [data-automation-id*='promptIcon'], [data-automation-id*='searchBox']"))
        || Boolean(el?.getAttribute("data-automation-id")?.match(/multiselect|prompt|search/i));
      return {
        ...f,
        label: nextLabel,
        isCustomDropdown: f.isCustomDropdown || looksLikePrompt || /field of study|company/i.test(nextLabel),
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
      return {
        ...f,
        label: composedLabel && (!f.label || f.label.length < 3) ? composedLabel : f.label,
      };
    });
  },
};

const paycorAdapter: SiteAdapter = {
  platform: "paycor",
  matches: (url) =>
    /recruitingbypaycor\.com|applytojob\.com|paycor/i.test(url) || pageLooksLikePaycor(),
  formRoot: () =>
    document.querySelector("#gnewtonForm, #gnewtonResumeFormTable, form[action*='ApplyJob'], form[action*='SubmitResume'], form[action*='apply'], form[action*='paycor'], form#application, main form, main") ||
    bestFormRoot(),
  enhance(fields) {
    return fields.map((f) => {
      const el = queryDeep(document, f.selector);
      if (!el) return f;
      let label = f.label;
      const prompt = newtonQuestionPrompt(el);
      if ((!label || /^(yes|no)$/i.test(label.trim()) || label.length < 4) && prompt) label = prompt;
      if (isNumericOnlyLabel(label)) label = paycorRowLabel(el) || choiceQuestionFor(el) || f.placeholder;
      if (f.isSelect && /please select/i.test(label)) {
        const q = choiceQuestionFor(el) || paycorRowLabel(el);
        if (q) label = q;
      }
      if ((f.inputType === "radio" || f.inputType === "checkbox") && (/^(yes|no)$/i.test(label.trim()) || label.length < 4)) {
        const q = choiceQuestionFor(el);
        if (q) label = q;
      }
      const section = [f.section || sectionFor(el), newtonSubsection(el)].filter(Boolean).join(" > ");
      return { ...f, label: label || f.label, section };
    });
  },
};

const ashbyAdapter: SiteAdapter = {
  platform: "ashby",
  matches: (url) => /ashbyhq\.com/i.test(url),
  formRoot: () => bestFormRoot(),
};

const icimsAdapter: SiteAdapter = {
  platform: "icims",
  matches: (url) => /icims\.com/i.test(url),
  formRoot: () => bestFormRoot(),
};

const workableAdapter: SiteAdapter = {
  platform: "workable",
  matches: (url) => /workable\.com/i.test(url),
  formRoot: () => bestFormRoot(),
};

const bambooHrAdapter: SiteAdapter = {
  platform: "bamboohr",
  matches: (url) => /bamboohr\.com/i.test(url),
  formRoot: () => bestFormRoot(),
};

const taleoAdapter: SiteAdapter = {
  platform: "taleo",
  matches: (url) => /taleo\.net/i.test(url),
  formRoot: () => bestFormRoot(),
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
  paycorAdapter,
  ashbyAdapter,
  icimsAdapter,
  workableAdapter,
  bambooHrAdapter,
  taleoAdapter,
  genericAdapter,
];

export function resolveAdapter(url: string): SiteAdapter {
  const byUrl = ADAPTERS.find((a) => a.matches(url));
  if (byUrl && byUrl.platform !== "generic") return byUrl;
  // Company-site Greenhouse embeds (Veracyte-style) often have generic host URLs.
  if (pageLooksLikeGreenhouseEmbed() || detectAts(url) === "greenhouse") return greenhouseAdapter;
  if (pageLooksLikePaycor() || detectAts(url) === "paycor") return paycorAdapter;
  return byUrl ?? genericAdapter;
}

function isJunkChromeField(field: DetectedField): boolean {
  const blob = [field.label, field.name, field.placeholder, field.ariaLabel, field.section]
    .join(" ")
    .toLowerCase();
  return /search|newsletter|subscribe|cookie|sign.?in|log.?in|password|promo|mailing list/.test(blob);
}

/** Prefer real application containers; drop site chrome when Greenhouse markers exist on a thin parent page. */
function filterParentChromeFields(fields: DetectedField[]): DetectedField[] {
  const hasAppRoot = Boolean(
    document.querySelector("#application_form, form[action*='greenhouse'], .application--container, #main_fields"),
  );
  if (hasAppRoot) {
    return fields.filter((f) => !isJunkChromeField(f));
  }
  // Parent page that only hosts an iframe: return empty so bridge can prefer the iframe frame.
  if (pageLooksLikeGreenhouseEmbed() && document.querySelector("iframe[src*='greenhouse'], #grnhse_iframe")) {
    const identity = fields.filter((f) => {
      const blob = `${f.label} ${f.name} ${f.inputType}`.toLowerCase();
      return /first.?name|last.?name|email|phone|first_name|last_name/.test(blob) || f.inputType === "email";
    });
    // If we somehow already see identity fields (same-document GH), keep those; else yield empty.
    return identity.length ? identity.filter((f) => !isJunkChromeField(f)) : [];
  }
  return fields.filter((f) => !isJunkChromeField(f));
}

export function detectFields(url: string): { fields: DetectedField[]; ats: AtsPlatform } {
  const adapter = resolveAdapter(url);
  const root = adapter.formRoot?.() ?? document;
  let fields = scanDomFields(root, true);
  // If adapter form root was too narrow / empty, fall back to full document then filter junk.
  if (fields.length < 2 && root !== document) {
    fields = scanDomFields(document, true);
  }
  if (adapter.enhance) fields = adapter.enhance(fields);
  fields = stampExperienceIndexes(fields);
  fields = dedupeRadioGroups(fields);
  fields = filterParentChromeFields(fields);
  const ats =
    adapter.platform !== "generic"
      ? adapter.platform
      : detectAts(url) !== "generic"
        ? detectAts(url)
        : pageLooksLikeGreenhouseEmbed()
          ? "greenhouse"
          : pageLooksLikePaycor()
            ? "paycor"
            : "generic";
  return { fields, ats };
}

export interface FormattedJobUrl {
  domain: string;
  display: string;
  href: string;
}

export function formatJobUrl(url: string, maxLen = 48): FormattedJobUrl {
  try {
    const parsed = new URL(url);
    const domain = parsed.hostname.replace(/^www\./, "");
    const path = parsed.pathname + parsed.search;
    const full = domain + path;
    const display =
      full.length <= maxLen ? full : full.slice(0, maxLen - 1) + "…";
    return { domain, display, href: url };
  } catch {
    const display =
      url.length <= maxLen ? url : url.slice(0, maxLen - 1) + "…";
    return { domain: "link", display, href: url };
  }
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

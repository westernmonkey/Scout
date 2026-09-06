import { defineManifest } from "@crxjs/vite-plugin";
import { ATS_CONTENT_MATCHES, QUEUE_HOST_PERMISSIONS, VERSION } from "./src/config";

export default defineManifest({
  manifest_version: 3,
  name: "Scout",
  version: VERSION,
  description: "Find internships, build your queue, and autofill applications. You click Submit.",
  homepage_url: "https://scout-extension.netlify.app",
  icons: {
    16: "src/assets/icons/icon-16.png",
    32: "src/assets/icons/icon-32.png",
    48: "src/assets/icons/icon-48.png",
    128: "src/assets/icons/icon-128.png",
  },
  permissions: ["activeTab", "storage", "unlimitedStorage", "scripting", "webNavigation"],
  host_permissions: [...ATS_CONTENT_MATCHES, ...QUEUE_HOST_PERMISSIONS],
  background: {
    service_worker: "src/background/index.ts",
    type: "module",
  },
  action: {
    default_title: "Scout",
    default_icon: {
      16: "src/assets/icons/icon-16.png",
      32: "src/assets/icons/icon-32.png",
    },
    default_popup: "src/ui/popup/index.html",
  },
  options_page: "src/ui/options/index.html",
  content_scripts: [
    {
      matches: ATS_CONTENT_MATCHES,
      js: ["src/content/index.ts"],
      run_at: "document_idle",
      all_frames: true,
    },
  ],
  web_accessible_resources: [
    {
      resources: ["pdf.worker.min.mjs"],
      matches: ["<all_urls>"],
    },
  ],
});

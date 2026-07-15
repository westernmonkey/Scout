import { defineManifest } from "@crxjs/vite-plugin";

const ATS_HOSTS = ["http://*/*", "https://*/*"];

const QUEUE_HOSTS = [
  "http://127.0.0.1:8400/*",
  "http://localhost:8400/*",
  "http://127.0.0.1:8787/*",
  "http://localhost:8787/*",
  "https://raw.githubusercontent.com/*",
  "https://jobright.ai/*",
  "https://api.lever.co/*",
  "https://boards-api.greenhouse.io/*",
  "https://api.ashbyhq.com/*",
  "https://api.smartrecruiters.com/*",
  "https://*.myworkdayjobs.com/*",
  "https://apply.workable.com/*",
  "https://*.bamboohr.com/*",
  "https://wellfound.com/*",
  "https://*.icims.com/*",
  "https://www.ziprecruiter.com/*",
  "https://ziprecruiter.com/*",
];

export default defineManifest({
  manifest_version: 3,
  name: "Scout",
  version: "0.1.0",
  description: "Find internships, build your queue, and autofill applications. You click Submit.",
  icons: {
    16: "src/assets/icons/icon-16.png",
    32: "src/assets/icons/icon-32.png",
    48: "src/assets/icons/icon-48.png",
    128: "src/assets/icons/icon-128.png",
  },
  permissions: ["activeTab", "storage", "unlimitedStorage", "scripting", "webNavigation"],
  host_permissions: [...ATS_HOSTS, ...QUEUE_HOSTS],
  background: {
    service_worker: "src/background/service-worker.ts",
    type: "module",
  },
  action: {
    default_title: "Scout",
    default_icon: {
      16: "src/assets/icons/icon-16.png",
      32: "src/assets/icons/icon-32.png",
    },
    default_popup: "src/popup/index.html",
  },
  options_page: "src/options/index.html",
  content_scripts: [
    {
      matches: ATS_HOSTS,
      js: ["src/content/index.ts"],
      run_at: "document_idle",
      all_frames: true,
    },
  ],
});

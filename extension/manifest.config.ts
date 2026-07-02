import { defineManifest } from "@crxjs/vite-plugin";

const ATS_HOSTS = [
  "*://*.greenhouse.io/*",
  "*://*.lever.co/*",
  "*://*.myworkdayjobs.com/*",
  "*://*.workday.com/*",
  "*://*.icims.com/*",
  "*://*.taleo.net/*",
  "*://*.smartrecruiters.com/*",
  "*://*.bamboohr.com/*",
  "*://www.linkedin.com/*",
  "*://www.indeed.com/*",
];

const QUEUE_HOSTS = [
  "http://127.0.0.1:8400/*",
  "http://localhost:8400/*",
  "https://raw.githubusercontent.com/*",
];

export default defineManifest({
  manifest_version: 3,
  name: "Simplify Clone",
  version: "0.1.0",
  description: "Autofill job application forms on ATS platforms. You click Submit.",
  permissions: ["activeTab", "storage", "scripting"],
  host_permissions: [...ATS_HOSTS, ...QUEUE_HOSTS],
  background: {
    service_worker: "src/background/service-worker.ts",
    type: "module",
  },
  action: {
    default_title: "Simplify Clone",
    default_popup: "src/popup/index.html",
  },
  options_page: "src/options/index.html",
  content_scripts: [
    {
      matches: ATS_HOSTS,
      js: ["src/content/index.ts"],
      run_at: "document_idle",
    },
  ],
});

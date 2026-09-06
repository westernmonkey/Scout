/**
 * Capture Chrome Web Store screenshots from a loaded Scout build (dist/).
 * Usage: npm run screenshots
 */
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFileSync, mkdirSync, copyFileSync, existsSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");
const dist = join(root, "dist");
const outDir = join(root, "store", "screenshots");
const websiteAssets = join(root, "website", "assets");

mkdirSync(outDir, { recursive: true });
mkdirSync(websiteAssets, { recursive: true });

function demoProfile() {
  return {
    schemaVersion: 1,
    personal: {
      firstName: "Alex",
      lastName: "Rivera",
      preferredName: "Alex",
      email: "alex.rivera@example.com",
      phone: "+1 (608) 555-0142",
      addressLine1: "123 State St",
      addressLine2: "",
      city: "Madison",
      state: "WI",
      zip: "53703",
      country: "United States",
      linkedin: "https://linkedin.com/in/example",
      portfolio: "",
      website: "https://github.com/example",
      dateOfBirth: "",
      ageRange: "18-20",
    },
    workAuthorization: {
      authorized: "Yes",
      requiresSponsorship: "No",
      willingToRelocate: "Yes",
      startDate: "2026-05",
      salaryExpectation: "",
      howDidYouHear: "Company website",
    },
    eeo: {
      enabled: false,
      raceEthnicity: "",
      gender: "",
      veteranStatus: "",
      disabilityStatus: "",
      pronouns: "",
    },
    workHistory: [
      {
        id: "work-1",
        company: "Campus Tech Lab",
        title: "Software Engineering Intern",
        location: "Madison, WI",
        startDate: "2025-06",
        endDate: "2025-08",
        description: "Built internal tools in TypeScript.",
        current: false,
      },
    ],
    education: [
      {
        id: "edu-1",
        school: "University of Wisconsin-Madison",
        degree: "Bachelor's Degree",
        major: "Data Science",
        gpa: "3.85",
        startDate: "2023-09",
        endDate: "2027-05",
      },
    ],
    skills: ["TypeScript", "React", "Python", "SQL"],
    customAnswers: {},
    resume: {
      fileName: "alex-rivera-resume.pdf",
      parsedText: "Alex Rivera\nUniversity of Wisconsin-Madison\nData Science",
      parsedAt: new Date().toISOString(),
    },
    updatedAt: new Date().toISOString(),
  };
}

function demoQueue() {
  const now = new Date().toISOString();
  const items = [
    ["Acme", "Software Engineering Intern", "pending", false],
    ["Northwind", "Data Science Intern", "opened", false],
    ["Contoso", "Product Management Intern", "pending", false],
    ["Fabrikam", "Software Engineering Intern", "filled", true],
    ["Tailwind Labs", "Frontend Intern", "pending", false],
    ["Globex", "ML Intern", "opened", false],
    ["Initech", "Backend Intern", "skipped", false],
    ["Umbrella", "Analytics Intern", "pending", false],
  ];
  return {
    items: items.map(([company, role, status, submitted], i) => ({
      id: `demo-${i}`,
      source: i % 2 === 0 ? "simplify" : "jobright-swe",
      company,
      role,
      url: `https://boards.greenhouse.io/example/jobs/${1000 + i}`,
      status,
      createdAt: now,
      openedAt: status === "opened" || status === "filled" ? now : undefined,
      locations: i % 3 === 0 ? "Remote, USA" : "Madison, WI",
      submitted: Boolean(submitted),
      notApplied: status === "skipped",
    })),
    activeItemId: "demo-1",
    builtAt: now,
  };
}

function startStaticServer(dir) {
  return new Promise((resolve) => {
    const server = createServer((req, res) => {
      const file = join(dir, decodeURIComponent((req.url ?? "/").split("?")[0]).replace(/^\//, "") || "index.html");
      try {
        const body = readFileSync(file);
        const type = file.endsWith(".html")
          ? "text/html"
          : file.endsWith(".css")
            ? "text/css"
            : file.endsWith(".png")
              ? "image/png"
              : file.endsWith(".svg")
                ? "image/svg+xml"
                : "application/octet-stream";
        res.writeHead(200, { "Content-Type": type });
        res.end(body);
      } catch {
        res.writeHead(404);
        res.end("not found");
      }
    });
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolve({ server, port });
    });
  });
}

async function getExtensionId(context) {
  let worker = context.serviceWorkers()[0];
  if (!worker) worker = await context.waitForEvent("serviceworker", { timeout: 30000 });
  const url = worker.url();
  const id = url.split("/")[2];
  if (!id) throw new Error(`Could not parse extension id from ${url}`);
  return id;
}

async function seedStorage(page, profile, queue) {
  await page.evaluate(
    async ({ profile, queue }) => {
      await chrome.storage.local.set({
        userProfile: profile,
        internshipQueue: queue,
        scoutSettings: {
          includeKeywords: [],
          excludeKeywords: [],
          usOnly: false,
        },
      });
    },
    { profile, queue },
  );
}

async function capturePromo(page, outPath, iconDataUrl) {
  await page.setViewportSize({ width: 440, height: 280 });
  await page.setContent(`<!doctype html>
<html><head><style>
  @import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@700;800&display=swap');
  html, body { margin: 0; width: 440px; height: 280px; overflow: hidden; }
  .tile {
    width: 440px; height: 280px;
    background: linear-gradient(135deg, #34d399 0%, #059669 100%);
    display: flex; flex-direction: column; align-items: center; justify-content: center;
    gap: 14px; font-family: 'Plus Jakarta Sans', sans-serif; color: #fff;
  }
  img { width: 88px; height: 88px; border-radius: 20px; box-shadow: 0 8px 24px rgba(0,0,0,.2); }
  h1 { margin: 0; font-size: 36px; font-weight: 800; letter-spacing: -0.02em; }
  p { margin: 0; font-size: 14px; opacity: .92; font-weight: 700; text-align: center; max-width: 320px; }
</style></head>
<body>
  <div class="tile">
    <img src="${iconDataUrl}" alt="" />
    <h1>Scout</h1>
    <p>Find internships. Build your queue. You click Submit.</p>
  </div>
</body></html>`);
  await page.waitForTimeout(400);
  await page.screenshot({ path: outPath, type: "png" });
}

async function main() {
  if (!existsSync(join(dist, "manifest.json"))) {
    throw new Error("dist/ missing — run npm run build first");
  }

  const userDataDir = join(tmpdir(), `scout-screenshots-${Date.now()}`);
  const context = await chromium.launchPersistentContext(userDataDir, {
    headless: false,
    args: [
      `--disable-extensions-except=${dist}`,
      `--load-extension=${dist}`,
      "--no-default-browser-check",
    ],
    viewport: { width: 1280, height: 800 },
  });

  try {
    const extensionId = await getExtensionId(context);
    console.log("extension id:", extensionId);

    const seedPage = await context.newPage();
    await seedPage.goto(`chrome-extension://${extensionId}/src/ui/options/index.html`, {
      waitUntil: "domcontentloaded",
    });
    await seedStorage(seedPage, demoProfile(), demoQueue());
    await seedPage.reload({ waitUntil: "networkidle" });
    await seedPage.waitForTimeout(800);

    // Education section
    await seedPage.evaluate(() => {
      document.getElementById("education")?.scrollIntoView({ block: "start" });
    });
    await seedPage.waitForTimeout(400);
    await seedPage.screenshot({
      path: join(outDir, "02-education.png"),
      type: "png",
      clip: { x: 0, y: 0, width: 1280, height: 800 },
    });

    const queuePage = await context.newPage();
    await queuePage.setViewportSize({ width: 1280, height: 800 });
    await queuePage.goto(`chrome-extension://${extensionId}/src/ui/queue/index.html`, {
      waitUntil: "networkidle",
    });
    await queuePage.waitForTimeout(900);
    await queuePage.screenshot({ path: join(outDir, "01-queue.png"), type: "png" });

    // Popup: capture real popup page, then composite into 1280x800 frame via file://
    const popupCapture = await context.newPage();
    await popupCapture.setViewportSize({ width: 380, height: 600 });
    await popupCapture.goto(`chrome-extension://${extensionId}/src/ui/popup/index.html`, {
      waitUntil: "networkidle",
    });
    await popupCapture.waitForTimeout(800);
    const popupFrameDir = join(tmpdir(), `scout-popup-frame-${Date.now()}`);
    mkdirSync(popupFrameDir, { recursive: true });
    const popupRawPath = join(popupFrameDir, "popup.png");
    await popupCapture.screenshot({ path: popupRawPath, type: "png" });
    writeFileSync(
      join(popupFrameDir, "frame.html"),
      `<!doctype html>
<html><head><style>
  html, body { margin: 0; width: 1280px; height: 800px; }
  .stage {
    width: 1280px; height: 800px;
    display: flex; align-items: center; justify-content: center;
    background:
      radial-gradient(circle at 20% 20%, rgba(16,185,129,.18), transparent 40%),
      radial-gradient(circle at 80% 70%, rgba(5,150,105,.12), transparent 35%),
      #f6faf8;
  }
  .phone {
    width: 380px; height: 600px;
    border-radius: 16px; overflow: hidden;
    box-shadow: 0 16px 48px rgba(15,46,34,.18);
    border: 1px solid #e7ece9; background: #fff;
  }
  .phone img { display: block; width: 380px; height: auto; }
</style></head>
<body><div class="stage"><div class="phone"><img src="popup.png" alt="" /></div></div></body></html>`,
    );

    const framePage = await context.newPage();
    await framePage.setViewportSize({ width: 1280, height: 800 });
    await framePage.goto(`file://${join(popupFrameDir, "frame.html")}`, { waitUntil: "networkidle" });
    await framePage.waitForTimeout(300);
    await framePage.screenshot({ path: join(outDir, "03-popup.png"), type: "png" });
    copyFileSync(join(outDir, "03-popup.png"), join(websiteAssets, "03-popup.png"));

    // Fill demo (local HTML; content scripts cannot run on arbitrary hosts)
    const fixtures = join(__dirname, "fixtures");
    const { server, port } = await startStaticServer(fixtures);
    const fillPage = await context.newPage();
    await fillPage.setViewportSize({ width: 1280, height: 800 });
    await fillPage.goto(`http://127.0.0.1:${port}/fill-demo.html`, { waitUntil: "networkidle" });
    await fillPage.waitForTimeout(300);
    await fillPage.screenshot({ path: join(outDir, "04-fill.png"), type: "png" });
    server.close();

    // Promo tile
    const iconPath = join(root, "src/assets/icons/icon-512.png");
    const iconB64 = readFileSync(iconPath).toString("base64");
    const promoPage = await context.newPage();
    await capturePromo(
      promoPage,
      join(root, "store", "promo-440x280.png"),
      `data:image/png;base64,${iconB64}`,
    );

    // Copy assets for Netlify site
    const copies = [
      ["01-queue.png", join(outDir, "01-queue.png")],
      ["02-education.png", join(outDir, "02-education.png")],
      ["03-popup.png", join(outDir, "03-popup.png")],
      ["04-fill.png", join(outDir, "04-fill.png")],
      ["icon-128.png", join(root, "src/assets/icons/icon-128.png")],
      ["icon-512.png", join(root, "src/assets/icons/icon-512.png")],
      ["mascot.svg", join(root, "src/ui/popup/mascot.svg")],
    ];
    for (const [name, src] of copies) {
      copyFileSync(src, join(websiteAssets, name));
    }
    copyFileSync(join(root, "store", "promo-440x280.png"), join(websiteAssets, "marquee-promo.png"));

    console.log("Wrote screenshots to store/screenshots and website/assets");
  } finally {
    await context.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

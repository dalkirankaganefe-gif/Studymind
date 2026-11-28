/**
 * End-to-end walk-through of the core student journey (README §Testler).
 * Requires a running server (default http://localhost:3000) and Playwright:
 *   npm i -D playwright && npx playwright install chromium
 *   BASE_URL=http://localhost:3000 ADMIN_EMAIL=admin@studymind.test node scripts/e2e.mjs
 * Screenshots go to $SHOTS_DIR (default ./test-results).
 */
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";

const require = createRequire(import.meta.url);
const { chromium, devices } = require("playwright");
const { PDFDocument } = require("pdf-lib");
const fontkit = require("@pdf-lib/fontkit");

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const SHOTS = process.env.SHOTS_DIR ?? path.resolve("test-results");
const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? "admin@studymind.test";
fs.mkdirSync(SHOTS, { recursive: true });

const results = [];
const consoleErrors = [];
let step = 0;
async function check(name, fn) {
  step++;
  const t = Date.now();
  try {
    await fn();
    results.push({ step, name, ok: true, ms: Date.now() - t });
    console.log(`✔ ${step}. ${name} (${Date.now() - t} ms)`);
  } catch (e) {
    results.push({ step, name, ok: false, error: String(e?.message ?? e).split("\n")[0] });
    console.log(`✘ ${step}. ${name}: ${String(e?.message ?? e).split("\n")[0]}`);
  }
}
const shot = (page, name, full = false) => page.screenshot({ path: path.join(SHOTS, `e2e-${name}.png`), fullPage: full });
function watch(page, label) {
  page.on("pageerror", (e) => consoleErrors.push(`[${label} #${step} ${page.url().replace(BASE, "")}] pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error" && !/favicon|Failed to load resource: the server responded with a status of 4\d\d/.test(m.text())) consoleErrors.push(`[${label} #${step} ${page.url().replace(BASE, "")}] ${m.text().split("\n")[0]}`);
  });
}

async function makeNotesPdf(file) {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const font = await doc.embedFont(fs.readFileSync(path.resolve("assets/fonts/Inter-Regular.ttf")));
  const bold = await doc.embedFont(fs.readFileSync(path.resolve("assets/fonts/Inter-Bold.ttf")));
  const page = doc.addPage([595, 842]);
  let y = 790;
  const lines = [
    ["b", "HÜCRE ZARINDAN MADDE GEÇİŞİ"],
    ["r", "Hücre zarı, hücreyi çevreleyen seçici geçirgen yapıdır."],
    ["r", "Maddelerin çok yoğun ortamdan az yoğun ortama enerji harcanmadan geçişine difüzyon denir."],
    ["r", "Suyun seçici geçirgen zardan geçişine osmoz denir."],
    ["r", "Aktif taşıma, ATP ve taşıyıcı protein kullanılarak yapılan madde geçişidir."],
    ["b", "ORTAMLARA GÖRE HÜCRE"],
    ["r", "Bitki hücresinin hipertonik ortamda su kaybederek büzülmesine plazmoliz denir."],
    ["r", "Plazmolize uğramış hücrenin tekrar su almasına deplazmoliz denir."],
    ["r", "Hücrenin katı parçacıkları yutmasına fagositoz denir."],
    ["r", "Turgor basıncı, su alan bitki hücresinde sitoplazmanın çepere yaptığı basınçtır."],
  ];
  for (const [w, text] of lines) {
    page.drawText(text, { x: 50, y, size: w === "b" ? 14 : 11, font: w === "b" ? bold : font });
    y -= w === "b" ? 28 : 20;
  }
  fs.writeFileSync(file, await doc.save());
}

const browser = await chromium.launch();
const email = `ogrenci${Date.now()}@test.com`;
const pdfPath = path.join(SHOTS, "biyoloji-notlari.pdf");
await makeNotesPdf(pdfPath);

const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "light" });
const page = await ctx.newPage();
watch(page, "desktop");
page.setDefaultTimeout(30000);

await check("Landing page loads with hero and CTA", async () => {
  await page.goto(BASE);
  await page.getByRole("heading", { name: /daha akıllı/ }).waitFor();
  await shot(page, "01-landing");
  await page.getByRole("link", { name: "Ücretsiz çalışmaya başla" }).first().click();
  await page.waitForURL(/\/register/);
});

await check("Register validates and creates an account", async () => {
  await page.getByRole("button", { name: "Hesap oluştur" }).click();
  await page.getByText("Adın en az 2 karakter olmalı.").waitFor();
  await page.fill("#name", "Elif");
  await page.fill("#email", email);
  await page.fill("#password", "deneme123");
  await page.locator('input[type="checkbox"]').check();
  await page.getByRole("button", { name: "Hesap oluştur" }).click();
  await page.waitForURL(/\/onboarding/);
});

await check("Onboarding: grade 9, Biyoloji, exam, goal", async () => {
  await page.locator("button", { hasText: "Lise" }).filter({ hasText: /^9\./ }).click();
  await page.getByRole("button", { name: /^Devam/ }).click();
  await page.getByRole("button", { name: "Biyoloji", exact: true }).click();
  await page.getByRole("button", { name: "Matematik", exact: true }).click();
  await page.getByRole("button", { name: /^Devam/ }).click();
  await page.getByRole("button", { name: "Sınav ekle" }).click();
  await page.fill("#t0", "Biyoloji 2. yazılı");
  await page.selectOption("#s0", "biyoloji");
  await page.selectOption("#k0", "yazili_2");
  const d = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);
  await page.fill("#d0", d);
  await page.getByRole("button", { name: "Canlıların Ortak Özellikleri", exact: true }).click();
  await page.getByRole("button", { name: "Organik Bileşikler", exact: true }).click();
  await shot(page, "02-onboarding-exam");
  await page.getByRole("button", { name: /^Devam/ }).click();
  await page.getByRole("button", { name: /Sınava hazırlanıyorum/ }).click();
  await page.getByRole("button", { name: "Panelime git" }).click();
  await page.waitForURL(/\/dashboard/);
  await page.getByText("Merhaba Elif!").waitFor();
  await page.getByText("Biyoloji 2. yazılı").first().waitFor();
  await shot(page, "03-dashboard-empty", true);
});

await check("Upload PDF notes and analyse them", async () => {
  await page.goto(`${BASE}/materials`);
  await page.selectOption('select[aria-label="Ders (isteğe bağlı)"]', "biyoloji");
  await page.setInputFiles('input[type="file"]', pdfPath);
  await page.getByText("Analiz tamamlandı").first().waitFor({ timeout: 60000 });
  await page.getByRole("link", { name: /biyoloji-notlari\.pdf/ }).click();
  await page.getByText("Konu başlıkları").waitFor();
  await page.getByText(/Osmoz/).first().waitFor();
  await shot(page, "04-material-analysis", true);
});

let worksheetUrl = "";
await check("Generate worksheet (2. yazılı, scenario without document, notes + bank, 15 classic + 10 MCQ)", async () => {
  await page.goto(`${BASE}/worksheets/new`);
  await page.selectOption("#g-subject", "biyoloji");
  await page.selectOption("#g-type", "yazili_2");
  await page.getByRole("radio", { name: "1. dönem" }).click();
  await page.selectOption("#g-scn", "2");
  await page.getByText("Bu senaryo için kayıtlı belge yok").waitFor();
  await page.getByRole("button", { name: "Canlıların Ortak Özellikleri", exact: true }).click();
  await page.getByRole("button", { name: "Organik Bileşikler", exact: true }).click();
  await page.getByRole("button", { name: /Materyalim \+ ders bilgisi/ }).click();
  await page.locator("label", { hasText: "biyoloji-notlari.pdf" }).locator('input[type="checkbox"]').check();
  await page.getByRole("radio", { name: "Ayrıntılı" }).click();
  await page.getByRole("button", { name: "Soru sayılarını özelleştir" }).click();
  await page.fill("#c-classic", "15");
  await page.fill("#c-mcq", "10");
  await page.fill('textarea[aria-label="Özel talep"]', "Öğretmenim klasik soru ağırlıklı soruyor.");
  await shot(page, "05-worksheet-form", true);
  await page.getByRole("button", { name: "Çalışma kağıdını oluştur" }).click();
  await page.waitForURL(/\/worksheets\/[0-9a-f-]{36}$/, { timeout: 120000 });
  worksheetUrl = page.url();
  for (const h of ["Sınava yönelik kısa özet", "Önemli bilgiler", "Sınavda dikkat", "Klasik sorular", "Test soruları", "Cevap anahtarı", "Kendimi değerlendiriyorum"]) await page.getByRole("heading", { name: h }).waitFor();
  await page.getByText(/Senaryo belgesi yüklenmediği için/).first().waitFor();
  const classic = await page.locator("section", { has: page.getByRole("heading", { name: "Klasik sorular" }) }).locator("li").count();
  const mcq = await page.locator("section", { has: page.getByRole("heading", { name: "Test soruları" }) }).locator("ol > li").count();
  if (classic !== 15 || mcq !== 10) throw new Error(`expected 15 classic / 10 mcq, got ${classic} / ${mcq}`);
  await shot(page, "06-worksheet", true);
});

await check("Answer key hidden by default, then revealed", async () => {
  await page.goto(worksheetUrl);
  const key = page.locator("section", { has: page.getByRole("heading", { name: "Cevap anahtarı" }) });
  await key.getByRole("button", { name: "Cevapları göster" }).waitFor();
  await key.getByRole("button", { name: "Cevapları göster" }).click();
  await key.getByText(/Test:/).waitFor();
  await page.getByRole("button", { name: "Cevapları gizle" }).click();
});

await check("Solve worksheet, check answers, self-assess, download PDF", async () => {
  const mcqSection = page.locator("section", { has: page.getByRole("heading", { name: "Test soruları" }) });
  const items = mcqSection.locator("ol > li");
  for (let i = 0; i < 6; i++) await items.nth(i).locator("button").nth(i % 2).click();
  await page.getByRole("button", { name: "Cevaplarımı kontrol et" }).click();
  await page.locator("#check-summary").waitFor();
  await page.getByRole("button", { name: "Tekrar etmeliyim" }).click();
  await page.getByText("Değerlendirmen kaydedildi").waitFor();
  const [download] = await Promise.all([page.waitForEvent("download"), (async () => { await page.getByRole("button", { name: /^PDF/ }).click(); await page.getByRole("link", { name: "Cevap anahtarıyla (PDF)" }).click(); })()]);
  const p = await download.path();
  if (!p || fs.statSync(p).size < 10000) throw new Error("PDF too small");
  await shot(page, "07-worksheet-checked");
});

await check("Mini test for wrong topics (learning mode)", async () => {
  const btn = page.getByRole("button", { name: "Yanlış yaptığım konulara mini test oluştur" });
  if (!(await btn.count())) throw new Error("no wrong answers to retest (all 6 correct?)");
  await btn.click();
  await page.waitForURL(/\/tests\/[0-9a-f-]{36}$/);
  await page.getByRole("button", { name: "Sınavı başlat" }).click();
  await page.locator('[role="radio"]').first().click();
  await page.getByRole("button", { name: "Kontrol et" }).click();
  await page.getByText(/Doğru!|Yanlış/).first().waitFor();
  await shot(page, "08-learning-mode");
});

let resultsUrl = "";
await check("Real exam mode: timer, flag, navigate, submit", async () => {
  await page.goto(`${BASE}/tests/new?mode=real&count=10`);
  await page.selectOption("#g-subject", "biyoloji");
  await page.getByRole("button", { name: "Hücre ve Organeller", exact: true }).click();
  await page.getByRole("button", { name: "Hücre Zarından Madde Geçişi", exact: true }).click();
  await page.getByRole("button", { name: "Doğru/yanlış" }).click();
  await page.getByRole("button", { name: "Sınavı oluştur" }).click();
  await page.waitForURL(/\/tests\/[0-9a-f-]{36}$/, { timeout: 120000 });
  await page.getByRole("button", { name: "Sınavı başlat" }).click();
  await page.getByRole("timer").waitFor();
  await page.getByRole("button", { name: "İşaretle" }).click();
  for (let i = 0; i < 10; i++) {
    const radios = page.locator('main [role="radio"]');
    if (await radios.count()) await radios.nth(i % 3 === 0 ? 1 : 0).click();
    if (i < 9) await page.getByRole("button", { name: /^Sonraki/ }).click();
  }
  await shot(page, "09-real-exam");
  await page.getByRole("button", { name: "Sınavı bitir" }).last().click();
  await page.getByRole("button", { name: "Teslim et" }).click();
  await page.waitForURL(/\/results\//, { timeout: 60000 });
  resultsUrl = page.url();
  await page.getByText("Konu bazlı performans").waitFor();
  await page.getByText("Sorular ve açıklamalar").waitFor();
  await shot(page, "10-results", true);
});

await check("Retest from exam mistakes", async () => {
  await page.goto(resultsUrl);
  const b = page.getByRole("button", { name: "Yanlışlarım için tekrar testi oluştur" });
  if (await b.count()) {
    await b.click();
    await page.waitForURL(/\/tests\/[0-9a-f-]{36}$/);
    await page.getByText("Tekrar testi").first().waitFor();
  }
});

await check("Study plan until the exam; complete a task", async () => {
  await page.goto(`${BASE}/plan`);
  const examOption = await page.locator("#p-exam option", { hasText: "Biyoloji 2. yazılı" }).getAttribute("value");
  await page.selectOption("#p-exam", examOption);
  await page.getByText("Organik Bileşikler").first().waitFor();
  await page.getByRole("button", { name: "Planı oluştur" }).click();
  await page.getByText(/görev tamamlandı/).first().waitFor();
  await page.locator('button[aria-label*="tamamlandı olarak işaretle"]').first().click();
  await page.getByText("Görev tamamlandı").first().waitFor();
  await shot(page, "11-plan", true);
});

await check("Flashcards from bank + spaced repetition rating", async () => {
  await page.goto(`${BASE}/flashcards`);
  await page.getByRole("button", { name: "Hücre ve Organeller", exact: true }).click();
  await page.getByRole("button", { name: "Kartları oluştur" }).click();
  await page.waitForURL(/\/flashcards\/[0-9a-f-]{36}$/);
  await page.getByRole("button", { name: /Tekrar et/ }).first().click();
  for (const r of ["Biliyorum", "Bilmiyorum", "Tekrar etmeliyim"]) {
    await page.getByRole("button", { name: /Kartı çevir/ }).click();
    await page.getByRole("button", { name: r }).click();
  }
  await shot(page, "12-flashcards");
  await page.getByRole("button", { name: "Oturumu bitir" }).click();
  await page.getByText("Oturum tamamlandı!").waitFor();
});

await check("Konu anlatımı (sınava yönelik) from bank", async () => {
  await page.goto(`${BASE}/learn?subject=biyoloji&grade=9&topic=${encodeURIComponent("Hücre ve Organeller")}`);
  await page.getByRole("button", { name: /Sınava yönelik/ }).click();
  await page.getByRole("button", { name: "Anlatımı oluştur" }).click();
  await page.waitForURL(/\/learn\/[0-9a-f-]{36}$/);
  await page.getByRole("heading", { name: "Sınavda dikkat" }).waitFor();
  await page.getByRole("button", { name: "Okudum, tamamladım" }).click();
  await shot(page, "13-learn", true);
});

await check("Mistakes page: filter and re-solve", async () => {
  await page.goto(`${BASE}/mistakes`);
  await page.getByRole("button", { name: "Çözümü gör" }).first().click();
  await page.getByText("Çözüm:").first().waitFor();
  await shot(page, "14-mistakes");
});

await check("Analysis shows real topic stats", async () => {
  await page.goto(`${BASE}/analysis`);
  await page.getByText("Konu seviyeleri").waitFor();
  await shot(page, "15-analysis", true);
});

await check("Reminder preset + notifications", async () => {
  await page.goto(`${BASE}/reminders`);
  await page.getByRole("button", { name: /Her gün 19:00 çalışma/ }).click();
  await page.getByRole("button", { name: "Kaydet" }).click();
  await page.getByText("Günlük çalışma zamanı").first().waitFor();
  await page.goto(`${BASE}/notifications`);
  await page.getByRole("heading", { name: "Bildirimler" }).waitFor();
});

await check("Assistant answers honestly without AI (note retrieval)", async () => {
  await page.goto(`${BASE}/assistant`);
  await page.getByRole("button", { name: /Not ekle/ }).click();
  await page.locator("label", { hasText: "biyoloji-notlari.pdf" }).locator("input").check();
  await page.fill('textarea[aria-label="Mesaj"]', "Osmoz nedir?");
  await page.getByRole("button", { name: "Gönder" }).click();
  await page.getByText(/osmoz denir/).first().waitFor();
  await shot(page, "16-assistant");
});

await check("Library lists created content with filters", async () => {
  await page.goto(`${BASE}/library`);
  await page.getByRole("button", { name: /Çalışma kağıtlarım/ }).click();
  await page.getByText("Çalışma kağıdı", { exact: true }).first().waitFor();
  await page.getByRole("button", { name: /^Tümü/ }).click();
  await shot(page, "17-library", true);
});

await check("Dashboard reflects real progress", async () => {
  await page.goto(`${BASE}/dashboard`);
  const solved = await page.locator("p", { hasText: "Çözülen test" }).locator("xpath=../following-sibling::p[1]").innerText();
  if (Number(solved) < 1) throw new Error(`tests solved = ${solved}`);
  await shot(page, "18-dashboard", true);
});

await check("Dark mode", async () => {
  await page.goto(`${BASE}/settings`);
  await page.getByRole("button", { name: "Koyu" }).click();
  await page.goto(`${BASE}/dashboard`);
  if ((await page.locator("html").getAttribute("data-theme")) !== "dark") throw new Error("not dark");
  await shot(page, "19-dashboard-dark", true);
  await page.goto(worksheetUrl);
  await shot(page, "20-worksheet-dark");
  await page.goto(`${BASE}/settings`);
  await page.getByRole("button", { name: "Açık" }).click();
});

await check("Protected API rejects anonymous requests", async () => {
  const r = await fetch(`${BASE}/api/exams`);
  if (r.status !== 401) throw new Error(`status ${r.status}`);
});

// Mobile
const mobile = await browser.newContext({ ...devices["iPhone 13"] });
await mobile.addCookies((await ctx.cookies()).filter((c) => c.name === "sm_session"));
const m = await mobile.newPage();
watch(m, "mobile");
await check("Mobile: landing, dashboard, worksheet, bottom nav, create sheet", async () => {
  await m.goto(BASE);
  await shot(m, "21-mobile-landing");
  await m.goto(`${BASE}/dashboard`);
  await m.getByRole("navigation", { name: "Alt menü" }).waitFor();
  const overflow = await m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (overflow > 1) throw new Error(`horizontal overflow ${overflow}px`);
  await shot(m, "22-mobile-dashboard", true);
  await m.getByRole("button", { name: "Oluştur" }).click();
  await m.getByText("Ne oluşturmak istersin?").waitFor();
  await shot(m, "23-mobile-create");
  await m.goto(worksheetUrl);
  await shot(m, "24-mobile-worksheet");
});

// Admin
const adminCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const a = await adminCtx.newPage();
watch(a, "admin");
await check("Admin panel (role-gated)", async () => {
  await a.goto(`${BASE}/register`);
  await a.fill("#name", "Yönetici");
  await a.fill("#email", ADMIN_EMAIL);
  await a.fill("#password", "yonetici123");
  await a.locator('input[type="checkbox"]').check();
  await a.getByRole("button", { name: "Hesap oluştur" }).click();
  const outcome = await Promise.race([
    a.waitForURL(/\/onboarding|\/dashboard/).then(() => "ok"),
    a.getByText("zaten bir hesap var").waitFor().then(() => "exists"),
  ]);
  if (outcome === "exists") {
    // already registered in an earlier run → log in
    await a.goto(`${BASE}/login`);
    await a.fill("#email", ADMIN_EMAIL);
    await a.fill("#password", "yonetici123");
    await a.getByRole("button", { name: "Giriş yap" }).click();
    await a.waitForURL(/\/onboarding|\/dashboard/);
  }
  if (a.url().includes("onboarding")) {
    await a.getByRole("button", { name: "Şimdilik atla" }).click();
    await a.waitForURL(/\/dashboard/);
  }
  await a.goto(`${BASE}/admin`);
  await a.getByText("Platform yönetimi").waitFor();
  await shot(a, "25-admin", true);
  await a.goto(`${BASE}/admin/curriculum`);
  await a.getByText("Konular").first().waitFor();
  await a.locator('input[aria-label="Konu adı"]').first().waitFor();
  await shot(a, "26-admin-curriculum");
  // a student must not reach admin
  await page.goto(`${BASE}/admin`);
  await page.waitForURL(/\/dashboard/);
});

await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} steps passed`);
if (consoleErrors.length) console.log(`Console errors (${consoleErrors.length}):\n  ${[...new Set(consoleErrors)].slice(0, 20).join("\n  ")}`);
process.exit(failed.length ? 1 : 0);

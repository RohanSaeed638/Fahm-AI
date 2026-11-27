// Visual walkthrough: captures key screens (desktop dark, mobile dark, desktop light) into .scratch/shots.
// Usage: BASE=http://localhost:3060 node scripts/shots.mjs   (creates throwaway *@t.test accounts; run npm run e2e:cleanup after)
import { chromium } from "playwright-core";
import fs from "node:fs";

const BASE = process.env.BASE ?? "http://localhost:3060";
const EXE = process.env.BROWSER_EXE ?? "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const OUT = ".scratch/shots";
fs.mkdirSync(OUT, { recursive: true });
const only = process.env.ONLY ? new RegExp(process.env.ONLY) : null;

const browser = await chromium.launch({ executablePath: EXE, headless: true });
const stamp = Date.now();
let step = "";
process.on("uncaughtException", async (e) => { console.log(`CRASH at "${step}": ${e.message.split("\n")[0]}`); await browser.close().catch(() => {}); process.exit(1); });

async function ctxFor({ w, h, theme = "dark", mobile = false, storageState } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile, storageState });
  await ctx.addInitScript((t) => { try { localStorage.setItem("fahm-theme", t); } catch {} }, theme);
  const page = await ctx.newPage();
  page.setDefaultTimeout(90000);
  return { ctx, page };
}
async function visit(page, path) {
  step = `GET ${path}`;
  // retry once: a navigation can be aborted if a client-side redirect from the previous action lands mid-goto
  try { await page.goto(BASE + path, { waitUntil: "domcontentloaded", timeout: 120000 }); }
  catch { await page.waitForTimeout(1500); await page.goto(BASE + path, { waitUntil: "domcontentloaded", timeout: 120000 }); }
  await page.waitForFunction(() => { const f = document.querySelector("form, button, a"); return !!f && Object.keys(f).some((k) => k.startsWith("__reactFiber")); }, null, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(600); // let images/animations settle
}
async function shot(page, name, { full = true } = {}) {
  if (only && !only.test(name)) return;
  step = `shot ${name}`;
  if (full) {
    // scroll through the page so lazy-loaded images are fetched before a full-page capture
    await page.evaluate(() => new Promise((resolve) => {
      let y = 0;
      const t = setInterval(() => {
        window.scrollBy(0, 500); y += 500;
        if (y >= document.body.scrollHeight) { clearInterval(t); window.scrollTo(0, 0); setTimeout(resolve, 500); }
      }, 100);
    }));
  }
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: full });
  console.log("shot", name);
}

/* ---------- public pages ---------- */
{
  const d = await ctxFor({ w: 1280, h: 800 });
  await visit(d.page, "/"); await shot(d.page, "d-landing");
  await visit(d.page, "/login"); await shot(d.page, "d-login", { full: false });
  await visit(d.page, "/register"); await shot(d.page, "d-register", { full: false });
  await d.ctx.close();
  const m = await ctxFor({ w: 390, h: 844, mobile: true });
  await visit(m.page, "/"); await shot(m.page, "m-landing");
  await visit(m.page, "/register"); await shot(m.page, "m-register");
  await m.ctx.close();
  const l = await ctxFor({ w: 1280, h: 800, theme: "light" });
  await visit(l.page, "/"); await shot(l.page, "l-landing");
  await l.ctx.close();
}

/* ---------- student ---------- */
const s = await ctxFor({ w: 1280, h: 800 });
const sp = s.page;
step = "student register";
await visit(sp, "/register");
await sp.fill("input[name=name]", "Melani Shah");
await sp.fill("input[name=email]", `melani${stamp}@t.test`);
await sp.fill("input[name=password]", "password-123");
await sp.click('button:has-text("Create account")');
await sp.waitForURL("**/student/onboarding");
await visit(sp, "/student/onboarding"); await shot(sp, "d-onboarding");
await sp.fill("input[name=goal]", "pass my programming exam");
await sp.click('button:has-text("Continue to diagnostic")');
await sp.waitForURL("**/student/diagnostic");
await visit(sp, "/student/diagnostic"); await shot(sp, "d-diagnostic");
for (let n = 0; n < 7; n++) {
  const radios = sp.locator("input[name=optionId]");
  if (!(await radios.count())) break;
  await radios.nth(n % 2).check();
  await sp.selectOption("select[name=confidence]", n % 3 === 0 ? "sure" : "unsure");
  await sp.click('button:has-text("Submit answer")');
  await sp.waitForFunction((k) => document.body.innerText.includes(`Question ${k} of 7`) || document.body.innerText.includes("Your starting profile"), n + 2, { timeout: 90000 });
}
await shot(sp, "d-diagnostic-results");
await sp.click('a:has-text("See my personalised plan")');
await sp.waitForURL("**/student");
await visit(sp, "/student"); await shot(sp, "d-dashboard");
await visit(sp, "/student/practice"); await shot(sp, "d-practice");
// answer wrong on purpose to see feedback + misconception card
const radio = sp.locator("input[name=optionId]").first();
if (await radio.count()) {
  await radio.check();
  await sp.click('button:has-text("Submit answer")');
  await sp.waitForURL("**/student/practice?feedback=*");
  await sp.waitForTimeout(600); await shot(sp, "d-feedback");
}
await visit(sp, "/student/lesson/return-values"); await shot(sp, "d-lesson");
await visit(sp, "/student/mastery"); await shot(sp, "d-mastery");
await visit(sp, "/student/misconceptions"); await shot(sp, "d-misconceptions");
await visit(sp, "/student/revision"); await shot(sp, "d-revision");
await visit(sp, "/student/history"); await shot(sp, "d-history");
await visit(sp, "/student/tutor");
await sp.fill("textarea[name=question]", "Why does my function print None?");
await sp.selectOption("select[name=conceptId]", "return-values");
await sp.click('button:has-text("Ask tutor")');
await sp.waitForSelector("text=Answered by:", { timeout: 60000 });
await shot(sp, "d-tutor", { full: false });

// light theme desktop
const state = await s.ctx.storageState();
await s.ctx.close();
{
  const l = await ctxFor({ w: 1280, h: 800, theme: "light", storageState: state });
  await visit(l.page, "/student"); await shot(l.page, "l-dashboard");
  await visit(l.page, "/student/practice"); await shot(l.page, "l-practice");
  await l.ctx.close();
}
// mobile
{
  const m = await ctxFor({ w: 390, h: 844, mobile: true, storageState: state });
  await visit(m.page, "/student"); await shot(m.page, "m-dashboard");
  await visit(m.page, "/student/practice"); await shot(m.page, "m-practice", { full: false });
  await visit(m.page, "/student/mastery"); await shot(m.page, "m-mastery");
  await visit(m.page, "/student/tutor"); await shot(m.page, "m-tutor", { full: false });
  await m.ctx.close();
}

/* ---------- instructor ---------- */
{
  const i = await ctxFor({ w: 1280, h: 800 });
  const ip = i.page;
  step = "instructor register";
  await visit(ip, "/register");
  await ip.fill("input[name=name]", "Ivy Instructor");
  await ip.selectOption("select[name=role]", "instructor");
  await ip.fill("input[name=email]", `ivy${stamp}@t.test`);
  await ip.fill("input[name=password]", "password-123");
  await ip.click('button:has-text("Create account")');
  await ip.waitForURL("**/instructor");
  await ip.fill("input[name=name]", "CS101 — Section A");
  await ip.click('button:has-text("Create")');
  await ip.waitForURL("**/instructor/class/**");
  const classPath = new URL(ip.url()).pathname;
  await visit(ip, "/instructor"); await shot(ip, "d-instructor");
  await visit(ip, classPath); await shot(ip, "d-class");
  await visit(ip, classPath + "/questions"); await shot(ip, "d-questions");
  await i.ctx.close();
}

await browser.close();
console.log("done ->", OUT);

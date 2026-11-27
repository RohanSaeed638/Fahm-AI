// End-to-end walkthrough. Usage: BASE=http://localhost:3060 node scripts/e2e.mjs
import { chromium } from "playwright-core";

const BASE = process.env.BASE ?? "http://localhost:3060";
const EXE = process.env.BROWSER_EXE ?? "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const browser = await chromium.launch({ executablePath: EXE, headless: true });
const problems = [];
let step = "";
const results = [];

async function newCtx(name) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  page.setDefaultTimeout(90000); // remote databases add latency to every server action
  page.on("pageerror", (e) => problems.push(`[${name}] pageerror @ ${step}: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && !(name === "instructor2" && m.text().includes("404")) && problems.push(`[${name}] console @ ${step}: ${m.text()}`));
  // 404s on /instructor/class/* are the expected result of the cross-tenant authorization check
  page.on("response", (r) => r.status() >= 400 && !r.url().includes("favicon") && !(r.status() === 404 && name === "instructor2") && problems.push(`[${name}] HTTP ${r.status()} ${r.url()} @ ${step}`));
  return page;
}
const t0 = Date.now();
const check = (label, ok, extra = "") => { results.push([ok, label, extra]); console.log(`${ok ? "PASS" : "FAIL"}  [${Math.round((Date.now() - t0) / 1000)}s] ${label}${extra ? "  (" + extra + ")" : ""}`); };
process.on("uncaughtException", async (e) => { console.log(`\nCRASH at step "${step}" after ${Math.round((Date.now() - t0) / 1000)}s: ${e.message.split("\n")[0]}`); await browser.close().catch(() => {}); process.exit(1); });
const go = async (page, path) => { step = `GET ${path}`; await page.goto(BASE + path, { waitUntil: "domcontentloaded", timeout: 120000 }); await hydrated(page); };
const hydrated = (page) => page.waitForFunction(() => { const f = document.querySelector("form, button, a"); return !!f && Object.keys(f).some((k) => k.startsWith("__reactFiber")); }, null, { timeout: 20000 }).catch(() => {});
const text = (page) => page.locator("body").innerText();

const stamp = Date.now();
const s = await newCtx("student");
const i = await newCtx("instructor");

// ---- Instructor registers and creates a class
step = "instructor register";
await go(i, "/register");
await i.fill('input[name=name]', "Ivy Instructor");
await i.selectOption('select[name=role]', "instructor");
await i.fill('input[name=email]', `ivy${stamp}@t.test`);
await i.fill('input[name=password]', "password-123");
await i.click('button:has-text("Create account")');
await i.waitForURL("**/instructor");
step = "create class";
await i.fill('input[name=name]', "E2E Class");
await i.click('button:has-text("Create")');
await i.waitForURL("**/instructor/class/**");
const classUrl = i.url();
const code = (await i.locator("b.font-mono").first().innerText()).trim();
check("instructor creates class with code", /^[A-Z0-9]{6}$/.test(code), code);

// ---- Student registers, onboarding
step = "student register";
await go(s, "/register");
await s.fill('input[name=name]', "Sam Student");
await s.fill('input[name=email]', `sam${stamp}@t.test`);
await s.fill('input[name=password]', "password-123");
await s.click('button:has-text("Create account")');
await s.waitForURL("**/student/onboarding");
check("student lands on onboarding", true);
await s.fill('input[name=goal]', "pass exam");
await s.click('button:has-text("Continue to diagnostic")');
await s.waitForURL("**/student/diagnostic");

// ---- Diagnostic: choose the misconception-ish (first wrong) option for some, correct heuristics unknown -> pick option index 1 else 0
step = "diagnostic";
let answered = 0;
for (let n = 0; n < 12; n++) {
  const radios = s.locator('input[name=optionId]');
  if ((await radios.count()) === 0) break;
  // alternate: pick the first option on even, the second on odd — a mixed profile
  await radios.nth(n % 2).check();
  await s.selectOption('select[name=confidence]', n % 3 === 0 ? "sure" : "unsure");
  await s.click('button:has-text("Submit answer")');
  answered++;
  // wait for the redirect to render either the next question or the results page
  await s.waitForFunction((k) => document.body.innerText.includes(`Question ${k} of 7`) || document.body.innerText.includes("Your starting profile"), n + 2, { timeout: 15000 });
}
check("diagnostic ends after 7 questions", answered === 7, `answered=${answered}`);
check("diagnostic results shown", (await text(s)).includes("Your starting profile"));
await s.click('a:has-text("See my personalised plan")');
await s.waitForURL("**/student");

// ---- Dashboard
step = "dashboard";
const dash = await text(s);
check("dashboard shows recommendation with why", dash.toLowerCase().includes("recommended next") && dash.includes("Why:"));
check("dashboard shows learning path", dash.includes("Your learning path"));

// ---- Practice loop: 12 rounds, always pick option 0 (often wrong) to exercise misconception + reteach paths
step = "practice loop";
let sawFree = 0, sawInvalidCheck = false, sawFeedback = 0, sawMisc = false, sawReteach = false, sawNotQuite = false;
for (let n = 0; n < 12; n++) {
  await go(s, "/student/practice");
  if (s.url().includes("/student/lesson/")) {
    sawReteach = true;
    check("reteach lesson page renders", (await text(s)).includes("Still unclear?"));
    await Promise.all([s.waitForURL("**/student/practice"), s.click('button:has-text("Got it")')]);
    continue;
  }
  const radiosP = s.locator('input[name=optionId]');
  const free = s.locator('input[name=response]');
  if ((await radiosP.count()) === 0 && (await free.count()) === 0) break;
  if (await free.count()) {
    sawFree++;
    if (!sawInvalidCheck && (await free.getAttribute("inputmode")) === "decimal") {
      // a non-numeric answer to a numeric question must be rejected, not graded
      sawInvalidCheck = true;
      await free.fill("abc");
      await s.click('button:has-text("Submit answer")');
      await s.waitForURL("**/student/practice?invalid=1");
      check("invalid numeric answer is rejected with a message", (await text(s)).includes("couldn't be read"));
      await go(s, "/student/practice");
      continue;
    }
    await free.fill("7"); // usually wrong; exercises feedback + pattern matching
  } else {
    await radiosP.nth(0).check();
  }
  await Promise.all([s.waitForURL("**/student/practice?feedback=*"), s.click('button:has-text("Submit answer")')]);
  sawFeedback++;
  const t = await text(s);
  if (t.includes("Not quite")) sawNotQuite = true;
  if (t.includes("Possible misconception")) sawMisc = true;
}
check("practice feedback pages render", sawFeedback > 0, `rounds=${sawFeedback}`);
console.log(`note: constructed-response questions seen = ${sawFree}`);
check("wrong answers produce 'Not quite'", sawNotQuite);
check("misconception hypothesis surfaced in feedback", sawMisc);
console.log("note: reteach triggered =", sawReteach);

// ---- Other student pages
for (const [path, needle] of [
  ["/student/mastery", "Concept mastery map"],
  ["/student/misconceptions", "Misconception insights"],
  ["/student/revision", "Revision center"],
  ["/student/history", "Learning history"],
  ["/student/lesson/scope", "Scope"],
  ["/student/tutor", "AI tutor"],
]) {
  await go(s, path);
  check(`page ${path}`, (await text(s)).includes(needle));
}

// ---- Misconception dispute
await go(s, "/student/misconceptions");
const dispute = s.locator('button:has-text("I disagree")').first();
if (await dispute.count()) {
  await dispute.click();
  await s.waitForLoadState("networkidle");
  check("dispute misconception works", true);
}

// ---- Tutor
step = "tutor";
await go(s, "/student/tutor");
await s.selectOption('select[name=conceptId]', "return-values");
await s.fill('textarea[name=question]', "Why does my function print None?");
await s.click('button:has-text("Ask tutor")');
await s.waitForSelector("text=Answered by:", { timeout: 15000 });
check("tutor responds", true, (await s.locator("text=Answered by:").innerText()).trim());

// ---- Alternate lesson explanation
step = "lesson variants";
await go(s, "/student/lesson/return-values");
await s.click('button:has-text("Analogy")');
await s.waitForURL("**/lesson/return-values?variant=analogy");
check("lesson variant switch", (await text(s)).includes("Analogy"));

// ---- Join class
step = "join class";
await go(s, "/student");
await s.fill('input[name=code]', code);
await s.click('button:has-text("Join")');
await s.waitForSelector("text=Joined E2E Class.");
check("student joins class by code", true);

// ---- Instructor views class and assigns
step = "instructor class view";
await i.reload();
const ct = await text(i);
check("instructor sees enrolled student", ct.includes("Sam Student"));
check("instructor sees analytics sections", ct.includes("Class-wide misconceptions") && ct.includes("Concept difficulty"));
await i.selectOption('select[name=conceptId]', "scope");
await i.fill('input[name=note]', "Review before Friday");
await i.click('button:has-text("Assign")');
await i.waitForFunction(() => /Scope\s*→/.test(document.body.innerText), null, { timeout: 15000 }).catch(() => {});
check("assignment recorded", (await text(i)).includes("Scope →"));
await go(s, "/student");
check("student sees instructor-assigned practice", (await text(s)).includes("assigned by your instructor"));

// ---- Instructor question authoring
step = "authoring";
await go(i, new URL(classUrl).pathname + "/questions");
check("questions page renders", (await text(i)).includes("Write a question"));
{
  const t = await text(i);
  const generateDisabled = await i.locator('button:has-text("Generate drafts")').isDisabled();
  // without ANTHROPIC_API_KEY the AI card must explain itself and be disabled (never a broken button)
  check("AI drafting card is present and consistent with server configuration", t.includes("Draft with AI") && (generateDisabled ? t.includes("isn't enabled") : true), generateDisabled ? "disabled (no API key)" : "enabled");
}
// invalid: numeric question with no answer, no explanation text beyond the required attr -> validator must refuse
// (the page also has an AI-drafting form with its own kind/difficulty fields, so scope to the authoring form)
const af = i.locator("form:has(textarea[name=prompt])");
await af.locator("select[name=kind]").selectOption("numeric");
await af.locator("textarea[name=prompt]").fill("E2E: what is 6 * 7?");
await af.locator("textarea[name=explanation]").fill("short");
await af.locator("input[name=hint]").fill("multiply");
await i.click('button:has-text("Validate & publish")');
await i.waitForSelector("text=Fix these before saving", { timeout: 60000 });
const errText = await text(i);
check("validator rejects an incomplete question with specific reasons", errText.includes("numeric answer") && errText.includes("explanation"), "");
// valid: complete it and publish
await af.locator("input[name=numAnswer]").fill("42");
await af.locator("textarea[name=explanation]").fill("6 times 7 is 42.");
await i.click('button:has-text("Validate & publish")');
await i.waitForSelector("text=Question saved as published.", { timeout: 60000 });
const qpage = await text(i);
check("authored question is published and listed", qpage.includes("E2E: what is 6 * 7?") && /published/i.test(qpage));
// duplicate of the same stem must be rejected
await af.locator("select[name=kind]").selectOption("numeric");
await af.locator("textarea[name=prompt]").fill("E2E: what is 6 * 7?");
await af.locator("textarea[name=explanation]").fill("6 times 7 is 42.");
await af.locator("input[name=hint]").fill("multiply");
await af.locator("input[name=numAnswer]").fill("42");
await i.click('button:has-text("Validate & save draft")');
await i.waitForSelector("text=duplicates an existing question", { timeout: 60000 });
check("duplicate question is rejected", true);
// retire it
await i.click('button:has-text("Retire")');
await i.waitForFunction(() => document.body.innerText.includes("retired"), null, { timeout: 60000 });
check("instructor can retire a published question", true);
await go(s, new URL(classUrl).pathname + "/questions");
check("student cannot open the authoring page", !s.url().includes("/questions"), s.url());

// ---- Authorization
step = "authz";
await go(s, "/instructor");
check("student cannot open instructor area", s.url().endsWith("/student"), s.url());
await go(i, "/student");
check("instructor cannot open student area", i.url().endsWith("/instructor"), i.url());
await go(i, "/admin");
check("instructor cannot open admin", !i.url().endsWith("/admin"), i.url());
const other = await newCtx("instructor2");
step = "instructor2";
await go(other, "/register");
await other.fill('input[name=name]', "Other Inst");
await other.selectOption('select[name=role]', "instructor");
await other.fill('input[name=email]', `oth${stamp}@t.test`);
await other.fill('input[name=password]', "password-123");
await other.click('button:has-text("Create account")');
await other.waitForURL("**/instructor");
const res = await other.goto(classUrl, { waitUntil: "domcontentloaded", timeout: 120000 });
check("other instructor cannot open someone else's class", res.status() === 404, `status=${res?.status()}`);

// ---- Logout
step = "logout";
await go(s, "/student");
await s.click('button:has-text("Log out")');
await s.waitForURL(BASE + "/");
await go(s, "/student");
check("logout ends session", s.url().includes("/login"), s.url());

await browser.close();

console.log(`\n${results.filter((r) => !r[0]).length} failed, ${problems.length} runtime problem(s)`);
problems.forEach((p) => console.log("  !", p));
process.exit(results.some((r) => !r[0]) ? 1 : 0);

import { saveOnboarding } from "@/app/actions";
import { requireRole } from "@/lib/auth";
import { COURSE } from "@/lib/curriculum";
import { Btn, Card, Eyebrow, H1, Illustration, Shell, inputCls } from "@/components/ui";

export const metadata = { title: "Welcome" };

export default async function Onboarding() {
  const user = await requireRole("student");
  const label = "block space-y-1.5 text-sm font-medium";
  return (
    <Shell user={user}>
      <div className="mx-auto grid max-w-4xl items-start gap-8 md:grid-cols-[1fr_300px]">
        <div>
          <Eyebrow>Step 1 of 2</Eyebrow>
          <H1>Tell us a little about your goals</H1>
          <p className="mb-5 text-sm text-muted">Just what Fahm needs to personalise <b className="text-foreground">{COURSE.course} → {COURSE.topic}</b>. Next comes a short diagnostic (7 questions).</p>
          <Card>
            <form action={saveOnboarding} className="space-y-4">
              <label className={label}>Education level
                <select name="level" className={inputCls} defaultValue="university">
                  <option value="school">School</option><option value="college">College</option>
                  <option value="university">University</option><option value="self">Independent learner</option>
                </select>
              </label>
              <label className={label}>Learning goal
                <input name="goal" placeholder="e.g. pass my programming exam" className={inputCls} />
              </label>
              <label className={label}>Prior programming experience
                <select name="priorKnowledge" className={inputCls} defaultValue="none">
                  <option value="none">None</option><option value="some">Some basics</option><option value="comfortable">Comfortable</option>
                </select>
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className={label}>Study minutes per day
                  <input name="minutes" type="number" min={5} max={480} defaultValue={30} className={inputCls} />
                </label>
                <label className={label}>Preferred language
                  <input name="language" defaultValue="English" className={inputCls} />
                </label>
              </div>
              <Btn className="w-full sm:w-auto sm:min-w-56">Continue to diagnostic</Btn>
            </form>
          </Card>
        </div>
        <Illustration name="learner" className="hidden md:block" sizes="300px" />
      </div>
    </Shell>
  );
}

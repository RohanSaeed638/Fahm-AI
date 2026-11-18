import { saveOnboarding } from "@/app/actions";
import { requireRole } from "@/lib/auth";
import { COURSE } from "@/lib/curriculum";
import { Btn, Card, H1, Shell, inputCls } from "@/components/ui";

export default async function Onboarding() {
  const user = await requireRole("student");
  const label = "block space-y-1 text-sm font-medium";
  return (
    <Shell user={user}>
      <div className="mx-auto max-w-xl">
        <H1>Tell us a little about your goals</H1>
        <p className="mb-4 text-sm text-muted">Just what Fahm needs to personalise <b>{COURSE.course} → {COURSE.topic}</b>. Next comes a short diagnostic (7 questions).</p>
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
            <label className={label}>Study minutes per day
              <input name="minutes" type="number" min={5} max={480} defaultValue={30} className={inputCls} />
            </label>
            <label className={label}>Preferred language
              <input name="language" defaultValue="English" className={inputCls} />
            </label>
            <Btn>Continue to diagnostic</Btn>
          </form>
        </Card>
      </div>
    </Shell>
  );
}

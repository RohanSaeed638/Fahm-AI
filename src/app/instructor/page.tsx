import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { readDB } from "@/lib/store";
import { createClass } from "@/app/actions";
import { Btn, Card, H1, H2, Shell, inputCls } from "@/components/ui";

export default async function InstructorHome() {
  const user = await requireRole("instructor");
  const classes = readDB().classes.filter((c) => c.instructorId === user.id);
  return (
    <Shell user={user}>
      <H1>Your classes</H1>
      <div className="grid gap-4 sm:grid-cols-2">
        {classes.map((c) => (
          <Link key={c.id} href={`/instructor/class/${c.id}`}>
            <Card className="hover:border-brand">
              <h2 className="font-semibold">{c.name}</h2>
              <p className="text-sm text-muted">{c.studentIds.length} student(s) · join code <b className="font-mono">{c.code}</b></p>
            </Card>
          </Link>
        ))}
        <Card>
          <H2>Create a class</H2>
          <form action={createClass} className="flex gap-2">
            <input name="name" placeholder="e.g. CS101 – Section A" required className={inputCls} />
            <Btn>Create</Btn>
          </form>
        </Card>
      </div>
      <p className="mt-4 text-sm text-muted">Share the join code with students. They enter it on their dashboard.</p>
    </Shell>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { NotFoundError } from "@/core/rbac/permissions";
import { listPositions, listTeachingDisciplines } from "@/modules/catalogs/service";
import { getPersonnelDetail } from "@/modules/personnel/personnel-service";
import { requirePageUser } from "../../../access";
import { requestIp } from "../../../request-ip";
import { PersonnelForm } from "../../personnel-form";

export default async function EditPersonnelPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePageUser("personnel:edit");
  const { id } = await params;

  let person;
  try {
    person = await getPersonnelDetail(user, id, await requestIp());
  } catch (err) {
    if (err instanceof NotFoundError) {
      notFound();
    }
    throw err;
  }

  const [positions, disciplines] = await Promise.all([
    listPositions(user),
    listTeachingDisciplines(user),
  ]);

  return (
    <main className="mx-auto w-full max-w-5xl space-y-4">
      <Link
        href={`/personnel/${person.id}`}
        className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 transition-colors hover:text-slate-800"
      >
        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        بازگشت به پرونده {person.firstName} {person.lastName}
      </Link>

      <header className="space-y-0.5">
        <h1 className="text-lg font-bold text-slate-900">ویرایش مشخصات</h1>
        <p className="text-xs text-slate-500">
          تغییرات در پرونده و تاریخچه ممیزی ثبت می‌شود.
        </p>
      </header>

      <PersonnelForm
        mode="edit"
        person={person}
        positions={positions.map((position) => ({
          id: position.id,
          title: position.title,
        }))}
        disciplines={disciplines.map((discipline) => ({
          id: discipline.id,
          name: discipline.name,
        }))}
      />
    </main>
  );
}

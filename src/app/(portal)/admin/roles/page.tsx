import { ShieldCheck } from "lucide-react";
import { listRoles } from "@/modules/admin/service";
import { requirePageUser } from "../../access";
import { PERMISSION_LABELS } from "../permission-labels";
import { RoleFormDialog } from "./role-form-dialog";

const numberFa = new Intl.NumberFormat("fa-IR");

export default async function AdminRolesPage() {
  const user = await requirePageUser("admin:manage_users_roles");
  const roles = await listRoles(user);

  return (
    <main className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <h1 className="text-lg font-bold text-slate-900">مدیریت سامانه</h1>
          <p className="text-xs text-slate-500">
            {numberFa.format(roles.length)} نقش تعریف‌شده
          </p>
        </div>
        <RoleFormDialog />
      </header>

      <section
        aria-label="نقش‌ها و دسترسی‌ها"
        className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3"
      >
        {roles.map((role) => (
          <article
            key={role.id}
            className="glass-panel flex flex-col gap-3 rounded-2xl p-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-0.5">
                <h2 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                  <ShieldCheck
                    className="h-4 w-4 text-sky-700"
                    aria-hidden="true"
                  />
                  {role.title}
                </h2>
                <p dir="ltr" className="w-fit text-[11px] text-slate-500">
                  {role.key}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {role.isSystem ? (
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200">
                    سیستمی
                  </span>
                ) : null}
                <RoleFormDialog role={role} />
              </div>
            </div>

            {role.description ? (
              <p className="text-xs leading-5 text-slate-600">
                {role.description}
              </p>
            ) : null}

            <ul className="flex flex-wrap gap-1.5">
              {role.permissions.map((permission) => (
                <li
                  key={permission}
                  className="rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-700 ring-1 ring-sky-200/70"
                >
                  {PERMISSION_LABELS[permission] ?? permission}
                </li>
              ))}
            </ul>
          </article>
        ))}
      </section>
    </main>
  );
}

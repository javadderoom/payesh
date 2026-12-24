import {
  ResponsiveDataView,
  type DataColumn,
} from "@/components/ui/responsive-data-view";
import { listRoles, listUsers } from "@/modules/admin/service";
import { requirePageUser } from "../../access";
import { CreateUserForm } from "./create-user-form";
import { ToggleUserButton } from "./toggle-user-button";
import { UserRowActions } from "./user-row-actions";

const numberFa = new Intl.NumberFormat("fa-IR");

type UserRow = Awaited<ReturnType<typeof listUsers>>[number];

function RoleChips({ titles }: { titles: readonly string[] }) {
  if (titles.length === 0) {
    return <span className="text-[11px] text-slate-400">بدون نقش</span>;
  }
  return (
    <span className="flex flex-wrap gap-1">
      {titles.map((title) => (
        <span
          key={title}
          className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700 ring-1 ring-indigo-200/70"
        >
          {title}
        </span>
      ))}
    </span>
  );
}

function UserStatus({ user }: { user: UserRow }) {
  return (
    <span className="flex flex-wrap gap-1">
      <span
        className={`rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ${
          user.isActive
            ? "bg-emerald-50 text-emerald-700 ring-emerald-200/70"
            : "bg-slate-100 text-slate-500 ring-slate-200"
        }`}
      >
        {user.isActive ? "فعال" : "غیرفعال"}
      </span>
      {user.mustChangePassword ? (
        <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700 ring-1 ring-amber-200/70">
          تغییر رمز در ورود بعدی
        </span>
      ) : null}
    </span>
  );
}

export default async function AdminUsersPage() {
  const user = await requirePageUser("admin:manage_users_roles");

  const [users, roles] = await Promise.all([listUsers(user), listRoles(user)]);
  const activeUsers = users.filter((row) => row.isActive).length;

  const columns: DataColumn<UserRow>[] = [
    {
      key: "fullName",
      header: "نام و نام خانوادگی",
      render: (row) => (
        <span className="font-medium text-slate-800">{row.fullName}</span>
      ),
    },
    {
      key: "username",
      header: "نام کاربری",
      render: (row) => (
        <span dir="ltr" className="inline-block text-slate-600">
          {row.username}
        </span>
      ),
    },
    {
      key: "nationalCode",
      header: "کد ملی",
      render: (row) => (
        <span dir="ltr" className="inline-block text-slate-600">
          {row.nationalCode}
        </span>
      ),
    },
    {
      key: "mobile",
      header: "همراه",
      render: (row) => (
        <span dir="ltr" className="inline-block text-slate-600">
          {row.mobile}
        </span>
      ),
    },
    {
      key: "roles",
      header: "نقش‌ها",
      render: (row) => <RoleChips titles={row.roleTitles} />,
    },
    {
      key: "status",
      header: "وضعیت",
      render: (row) => <UserStatus user={row} />,
    },
    {
      key: "actions",
      header: "عملیات",
      render: (row) => (
        <div className="flex flex-wrap items-center gap-3">
          <UserRowActions
            userId={row.id}
            fullName={row.fullName}
            roleIds={row.roleIds}
            allRoles={roles}
          />
          <ToggleUserButton userId={row.id} isActive={row.isActive} />
        </div>
      ),
    },
  ];

  return (
    <main className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <h1 className="text-lg font-bold text-slate-900">مدیریت سامانه</h1>
          <p className="text-xs text-slate-500">
            {numberFa.format(activeUsers)} کاربر فعال از{" "}
            {numberFa.format(users.length)} کاربر
          </p>
        </div>
        <CreateUserForm roles={roles} />
      </header>

      <section aria-label="فهرست کاربران" className="min-w-0">
        <ResponsiveDataView
          columns={columns}
          rows={users}
          cardListLabel="کاربران سامانه"
          getRowKey={(row) => row.id}
          emptyState="کاربری ثبت نشده است."
          renderCard={(row) => (
            <article className="glass-panel space-y-2 rounded-2xl p-4">
              <div className="flex items-start justify-between gap-2">
                <p className="font-semibold text-slate-900">{row.fullName}</p>
                <UserStatus user={row} />
              </div>
              <p className="text-xs text-slate-500" dir="ltr">
                {row.username} · {row.nationalCode}
              </p>
              <RoleChips titles={row.roleTitles} />
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
                <UserRowActions
                  userId={row.id}
                  fullName={row.fullName}
                  roleIds={row.roleIds}
                  allRoles={roles}
                />
                <ToggleUserButton userId={row.id} isActive={row.isActive} />
              </div>
            </article>
          )}
        />
      </section>
    </main>
  );
}

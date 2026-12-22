import { requirePageUser } from "../../access";
import { PersonnelImportForm } from "./personnel-import-form";

export default async function PersonnelImportPage() {
  await requirePageUser("personnel:edit");

  return (
    <main className="mx-auto w-full max-w-4xl space-y-4">
      <header className="space-y-0.5">
        <h1 className="text-lg font-bold text-slate-900">ورود گروهی کارمندان</h1>
        <p className="text-xs text-slate-500">
          خروجی سامانه وزارتی (CSV، XLS یا XLSX) را بدهید؛ ابتدا پیش‌نمایش
          می‌گیرید و بعد با تایید خودتان وارد می‌شود.
        </p>
      </header>

      <PersonnelImportForm />
    </main>
  );
}

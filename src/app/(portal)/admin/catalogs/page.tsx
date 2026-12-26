import { redirect } from "next/navigation";
import { requirePageUser } from "../../access";

export default async function AdminCatalogsIndexPage() {
  await requirePageUser("admin:manage_catalogs");
  redirect("/admin/catalogs/years");
}

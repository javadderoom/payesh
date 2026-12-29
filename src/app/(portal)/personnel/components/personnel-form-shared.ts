import { parseJalaliDate } from "@/core/jalali";
import {
  normalizeDigits,
  validateIranianMobile,
  validateIranianNationalCode,
} from "@/core/normalization";

/** The master fields the edit page prefills from a personnel profile. */
export interface PersonnelFormPerson {
  id: string;
  nationalCode: string;
  personnelCode: string | null;
  firstName: string;
  lastName: string;
  fatherName: string | null;
  gender: string | null;
  birthDate: Date | null;
  hireDate?: Date | null;
  retirementDate?: Date | null;
  mobile: string | null;
  phone: string | null;
  email?: string | null;
  postalCode?: string | null;
  address?: string | null;
  destinationOrgUnit?: string | null;
  staffCategory: string;
  employmentType: string | null;
  employmentStatus: string;
  currentStatus: string | null;
  employmentState: string | null;
  payrollStatus: string | null;
  degree: string | null;
  studyField: string | null;
  occupationalCategory: string | null;
  primaryJobFamily: string | null;
  currentJobFamily: string | null;
  teachingJobFamily: string | null;
  primaryPostTitle: string | null;
  educationalPostTitle: string | null;
  primaryPositionId: string | null;
  primaryDisciplineId: string | null;
  currentDisciplineId: string | null;
  defaultObligatedHours: string | null;
  serviceYears: number | null;
  serviceMonths: number | null;
  serviceDays: number | null;
  qualifiedRoles?: readonly string[];
  qualifiedDisciplines?: readonly { id: string; name: string }[];
}

export interface PersonnelCatalogOptions {
  staff_category?: readonly { value: string; label: string }[];
  person_gender?: readonly { value: string; label: string }[];
  employment_status?: readonly { value: string; label: string }[];
  employment_type?: readonly { value: string; label: string }[];
  degree?: readonly { value: string; label: string }[];
  current_status?: readonly { value: string; label: string }[];
  employment_state?: readonly { value: string; label: string }[];
  payroll_status?: readonly { value: string; label: string }[];
  occupational_category?: readonly { value: string; label: string }[];
  job_family?: readonly { value: string; label: string }[];
  post_title?: readonly { value: string; label: string }[];
}

export interface PersonnelFormProps {
  mode: "create" | "edit";
  person?: PersonnelFormPerson;
  positions: readonly { id: string; title: string }[];
  disciplines: readonly { id: string; name: string }[];
  catalogOptions?: PersonnelCatalogOptions;
  canManageCatalogs?: boolean;
}

export function validatePersonnelForm(data: FormData): Record<string, string> {
  const errors: Record<string, string> = {};
  const str = (key: string) => {
    const v = data.get(key);
    return typeof v === "string" ? v.trim() : "";
  };

  if (!str("firstName")) errors.firstName = "نام الزامی است.";
  if (!str("lastName")) errors.lastName = "نام خانوادگی الزامی است.";

  const nationalCode = str("nationalCode");
  if (!nationalCode) {
    errors.nationalCode = "کد ملی الزامی است.";
  } else if (!validateIranianNationalCode(nationalCode).valid) {
    errors.nationalCode = "کد ملی معتبر نیست؛ ۱۰ رقم صحیح وارد کنید.";
  }

  const mobile = str("mobile");
  if (mobile && !validateIranianMobile(mobile).valid) {
    errors.mobile = "شماره همراه معتبر نیست؛ نمونه درست: 09121234567";
  }

  const email = str("email");
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = "نشانی ایمیل معتبر نیست.";
  }

  const rawPostal = str("postalCode");
  if (rawPostal && !/^\d{10}$/.test(normalizeDigits(rawPostal).replace(/\D/g, ""))) {
    errors.postalCode = "کد پستی باید دقیقاً ۱۰ رقم باشد.";
  }

  for (const [key, label] of [
    ["birthDate", "تاریخ تولد"],
    ["hireDate", "تاریخ استخدام"],
    ["retirementDate", "تاریخ بازنشستگی"],
  ] as const) {
    const val = str(key);
    if (val) {
      try {
        parseJalaliDate(val);
      } catch {
        errors[key] = `${label} شمسی معتبر نیست؛ نمونه درست: 1405/01/01`;
      }
    }
  }

  const checkRange = (key: string, label: string, max: number, integer = false) => {
    const raw = normalizeDigits(str(key));
    if (!raw) return;
    const n = Number(raw);
    if (
      Number.isNaN(n) ||
      n < 0 ||
      n > max ||
      (integer && !Number.isInteger(n))
    ) {
      errors[key] = integer
        ? `${label} باید عدد صحیح بین ۰ تا ${max} باشد.`
        : `${label} باید بین ۰ تا ${max} باشد.`;
    }
  };
  checkRange("defaultObligatedHours", "موظفی پیش‌فرض", 60);
  checkRange("serviceYears", "سال سابقه", 60, true);
  checkRange("serviceMonths", "ماه سابقه", 11, true);
  checkRange("serviceDays", "روز سابقه", 31, true);

  return errors;
}

export function mapServerPersonnelError(message: string): Record<string, string> {
  if (message.includes("تاریخ تولد")) return { birthDate: message };
  if (message.includes("تاریخ استخدام")) return { hireDate: message };
  if (message.includes("تاریخ بازنشستگی")) return { retirementDate: message };
  if (message.includes("ایمیل")) return { email: message };
  if (message.includes("کد پستی")) return { postalCode: message };
  if (message.includes("کد ملی")) return { nationalCode: message };
  if (message.includes("شماره پرسنلی")) return { personnelCode: message };
  if (message.includes("همراه")) return { mobile: message };
  return {};
}

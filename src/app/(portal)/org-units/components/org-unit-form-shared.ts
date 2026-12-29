import { normalizeDigits } from "@/core/normalization";

export interface OrgUnitFormData {
  id: string;
  unitCode: string;
  parentUnitCode: string | null;
  parentSchoolId?: string | null;
  name: string;
  unitType: "school" | "admin_unit";
  unitSubtype: string | null;
  province: string | null;
  district: string | null;
  educationLevel: string | null;
  modality: string | null;
  subModality?: string | null;
  genderType: string | null;
  shiftType: string | null;
  subShiftType: string | null;
  locationType: string | null;
  annexStatus: string | null;
  governanceType: string | null;
  schoolGrade: number | null;
  complexType: string | null;
  activityStatus: string | null;
  isActive: boolean;
  isPoolUnit?: boolean | null;
  postalCode: string | null;
  phone: string | null;
  address: string | null;
  studentCountTotal: number;
  studentCount: number;
  dormStudentCount: number;
  inclusiveStudentCount: number;
  labCount: number;
  workshopCount: number;
  siteComputerCount: number;
  kitchenCount: number;
  diningHallCount: number;
  janitorRoomCount: number;
  classroomCount?: number;
  computerRoomCount?: number;
  isShahed?: boolean;
  isQuranic?: boolean;
}

export interface OrgUnitCatalogOptions {
  unit_type?: readonly { value: string; label: string }[];
  unit_subtype?: readonly { value: string; label: string }[];
  education_level?: readonly { value: string; label: string }[];
  modality?: readonly { value: string; label: string }[];
  sub_modality?: readonly { value: string; label: string }[];
  governance_type?: readonly { value: string; label: string }[];
  gender_type?: readonly { value: string; label: string }[];
  shift_type?: readonly { value: string; label: string }[];
  sub_shift_type?: readonly { value: string; label: string }[];
  location_type?: readonly { value: string; label: string }[];
  annex_status?: readonly { value: string; label: string }[];
  complex_type?: readonly { value: string; label: string }[];
  activity_status?: readonly { value: string; label: string }[];
}

export interface OrgUnitFormProps {
  mode: "create" | "edit";
  unit?: OrgUnitFormData;
  catalogOptions?: OrgUnitCatalogOptions;
  parentSchoolOptions?: readonly { id: string; name: string; unitCode: string }[];
  canManageCatalogs?: boolean;
}

export const ACTIVE_ITEMS = [
  { value: "true", label: "فعال" },
  { value: "false", label: "غیرفعال" },
];

export const POOL_UNIT_ITEMS = [
  { value: "auto", label: "تشخیص خودکار (بر اساس نیاز و ابلاغ)" },
  { value: "true", label: "استخر نیرو (دستی)" },
  { value: "false", label: "واحد عادی (غیراستخر دستی)" },
];

export const COUNT_FIELDS: ReadonlyArray<readonly [string, string, number]> = [
  ["studentCount", "دانش‌آموز واحد", 100000],
  ["studentCountTotal", "دانش‌آموز کل", 100000],
  ["dormStudentCount", "دانش‌آموز خوابگاهی", 100000],
  ["inclusiveStudentCount", "دانش‌آموز تلفیقی", 100000],
  ["classroomCount", "تعداد کلاس", 10000],
  ["computerRoomCount", "تعداد اتاق رایانه", 1000],
  ["labCount", "تعداد آزمایشگاه", 100000],
  ["workshopCount", "تعداد کارگاه", 100000],
  ["siteComputerCount", "تعداد کامپیوتر سایت", 100000],
  ["kitchenCount", "تعداد آشپزخانه", 100000],
  ["diningHallCount", "تعداد سلف سرویس", 100000],
  ["janitorRoomCount", "تعداد اتاق سرایداری", 100000],
  ["schoolGrade", "درجه مدرسه", 10],
];

export function validateOrgUnitForm(data: FormData): Record<string, string> {
  const errors: Record<string, string> = {};
  const str = (key: string) => {
    const v = data.get(key);
    return typeof v === "string" ? v.trim() : "";
  };

  const name = str("name");
  if (!name) {
    errors.name = "نام واحد سازمانی الزامی است.";
  } else if (name.length < 2) {
    errors.name = "نام واحد سازمانی باید حداقل ۲ کاراکتر باشد.";
  }

  const unitType = str("unitType") || "school";
  const unitCode = str("unitCode");
  if (unitType === "school" && !unitCode) {
    errors.unitCode = "کد رسمی واحد برای مدارس الزامی است.";
  }

  const postalCode = normalizeDigits(str("postalCode")).replace(/\D/g, "");
  if (str("postalCode") && !/^\d{10}$/.test(postalCode)) {
    errors.postalCode = "کد پستی باید دقیقاً ۱۰ رقم باشد.";
  }

  for (const [key, label, max] of COUNT_FIELDS) {
    const raw = normalizeDigits(str(key));
    if (!raw) continue;
    const num = Number(raw);
    if (!Number.isInteger(num) || num < 0 || num > max) {
      errors[key] = `${label} باید عدد صحیح بین ۰ تا ${max} باشد.`;
    }
  }

  return errors;
}

export function mapServerOrgUnitError(message: string): Record<string, string> {
  if (message.includes("کد پستی")) return { postalCode: message };
  if (message.includes("نام واحد")) return { name: message };
  if (message.includes("کد")) return { unitCode: message };
  return {};
}

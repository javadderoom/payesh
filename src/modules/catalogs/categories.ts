export const CATALOG_CATEGORY_KEYS = [
  "unit_type",
  "governance_type",
  "gender_type",
  "location_type",
  "education_level",
  "modality",
  "sub_modality",
  "shift_type",
  "sub_shift_type",
  "annex_status",
  "complex_type",
  "unit_subtype",
  "activity_status",
  "staff_category",
  "person_gender",
  "employment_status",
  "employment_type",
  "degree",
  "current_status",
  "employment_state",
  "payroll_status",
  "occupational_category",
  "job_family",
  "post_title",
  "reduction_reason",
  "teaching_hour_type",
] as const;

export type CatalogCategoryKey = (typeof CATALOG_CATEGORY_KEYS)[number];

export interface CatalogCategoryMeta {
  key: CatalogCategoryKey;
  label: string;
  description: string;
  entity: "org_unit" | "personnel" | "assignment";
  /** System categories map to DB enums: their code is fixed, but their label is editable. */
  lockCode?: boolean;
}

export const CATALOG_CATEGORIES: readonly CatalogCategoryMeta[] = [
  {
    key: "unit_type",
    label: "نوع واحد سازمانی",
    description: "تفکیک مدرسه و واحد اداری (برچسب نمایشی قابل ویرایش است)",
    entity: "org_unit",
    lockCode: true,
  },
  {
    key: "governance_type",
    label: "نوع اداره واحد",
    description: "مانند دولتی و غیردولتی",
    entity: "org_unit",
  },
  {
    key: "gender_type",
    label: "جنسیت واحد",
    description: "پسرانه، دخترانه یا مختلط",
    entity: "org_unit",
  },
  {
    key: "location_type",
    label: "محل استقرار واحد",
    description: "داخلی-شهری، داخلی-روستایی و ...",
    entity: "org_unit",
  },
  {
    key: "education_level",
    label: "دوره تحصیلی",
    description: "مقاطع و دوره‌های آموزشی واحدها",
    entity: "org_unit",
  },
  {
    key: "modality",
    label: "شیوه / زیرنظام مدرسه",
    description: "عادی، نمونه دولتی، راه دور، حمایتی و ...",
    entity: "org_unit",
  },
  {
    key: "sub_modality",
    label: "زیرشیوه مدرسه",
    description: "زیرمجموعه شیوه اداره مدرسه (مثلاً در مدارس استثنایی و خاص)",
    entity: "org_unit",
  },
  {
    key: "activity_status",
    label: "وضعیت فعالیت واحد",
    description: "فعال، غیرفعال، منحل‌شده، در حال راه‌اندازی و ...",
    entity: "org_unit",
  },
  {
    key: "shift_type",
    label: "نوبت کاری",
    description: "نوبت اول، دوم و ...",
    entity: "org_unit",
  },
  {
    key: "sub_shift_type",
    label: "زیرنوبت",
    description: "ثابت صبح، ثابت بعدازظهر، چرخشی، دو وقته",
    entity: "org_unit",
  },
  {
    key: "annex_status",
    label: "وضعیت ضمیمه",
    description: "مستقل، ضمیمه، ضمیمه دارد",
    entity: "org_unit",
  },
  {
    key: "complex_type",
    label: "نوع مجتمع",
    description: "مجتمع، مرکز مجتمع، غیر مجتمع",
    entity: "org_unit",
  },
  {
    key: "unit_subtype",
    label: "نوع فرعی واحد",
    description: "مدرسه، دارالقرآن، کانون، پژوهش‌سرا و ...",
    entity: "org_unit",
  },
  {
    key: "staff_category",
    label: "نوع کادر پرسنلی",
    description: "کادر مدرسه، کادر اداری یا هر دو (برچسب نمایشی قابل ویرایش است)",
    entity: "personnel",
    lockCode: true,
  },
  {
    key: "person_gender",
    label: "جنسیت پرسنل",
    description: "مرد، زن و ...",
    entity: "personnel",
  },
  {
    key: "employment_status",
    label: "وضعیت اشتغال",
    description: "شاغل، بازنشسته، غیرشاغل",
    entity: "personnel",
  },
  {
    key: "employment_type",
    label: "نوع استخدام",
    description: "رسمی، پیمانی، آزمایشی، حق‌التدریس و ...",
    entity: "personnel",
  },
  {
    key: "degree",
    label: "مدرک تحصیلی",
    description: "دیپلم، کارشناسی، کارشناسی ارشد، دکتری و ...",
    entity: "personnel",
  },
  {
    key: "current_status",
    label: "وضعیت جاری پرسنل",
    description: "حاضر در محل کار، مرخصی، دانشجو متعهد خدمت و ...",
    entity: "personnel",
  },
  {
    key: "employment_state",
    label: "حالت اشتغال",
    description: "عادی، انتقال موقت، مأمور به سازمان دیگر و ...",
    entity: "personnel",
  },
  {
    key: "payroll_status",
    label: "وضعیت حقوق‌بگیری",
    description: "حقوق بگیر، مزایا بگیر انتقالی و ...",
    entity: "personnel",
  },
  {
    key: "occupational_category",
    label: "رسته شغلی",
    description: "آموزشی و فرهنگی، اداری و مالی، خدمات و ...",
    entity: "personnel",
  },
  {
    key: "job_family",
    label: "رشته شغلی",
    description: "رشته‌های شغلی اصلی، فعلی و آموزشی پرسنل",
    entity: "personnel",
  },
  {
    key: "post_title",
    label: "عنوان پست سازمانی",
    description: "عناوین پست اصلی و پست آموزشی پرسنل",
    entity: "personnel",
  },
  {
    key: "reduction_reason",
    label: "علت کاهش موظفی",
    description: "دلایل کاهش ساعات موظفی سالانه پرسنل",
    entity: "personnel",
  },
  {
    key: "teaching_hour_type",
    label: "نوع ساعت تدریس",
    description: "انواع رسمی ساعت تدریس در احکام و ابلاغ‌ها (موظف، غیرموظف تئوری، تدریس عوامل اجرایی و ...)",
    entity: "assignment",
  },
];

export interface DefaultCatalogItem {
  category: CatalogCategoryKey;
  code: string;
  label: string;
  sortOrder: number;
  isSystem?: boolean;
}

/** Standard generic domain lookup options seeded idempotently (no real entity data). */
export const DEFAULT_CATALOG_ITEMS: readonly DefaultCatalogItem[] = [
  // Org unit types (system enum codes, editable labels)
  { category: "unit_type", code: "school", label: "مدرسه", sortOrder: 1, isSystem: true },
  { category: "unit_type", code: "admin_unit", label: "واحد اداری", sortOrder: 2, isSystem: true },
  // Governance
  { category: "governance_type", code: "دولتی", label: "دولتی", sortOrder: 1 },
  { category: "governance_type", code: "غیردولتی", label: "غیردولتی", sortOrder: 2 },
  // Org unit gender
  { category: "gender_type", code: "پسرانه", label: "پسرانه", sortOrder: 1 },
  { category: "gender_type", code: "دخترانه", label: "دخترانه", sortOrder: 2 },
  { category: "gender_type", code: "مختلط", label: "مختلط", sortOrder: 3 },
  // Location
  { category: "location_type", code: "داخلی-شهری", label: "داخلی-شهری", sortOrder: 1 },
  { category: "location_type", code: "داخلی-روستایی", label: "داخلی-روستایی", sortOrder: 2 },
  // Shift
  { category: "shift_type", code: "اول", label: "اول", sortOrder: 1 },
  { category: "shift_type", code: "دوم", label: "دوم", sortOrder: 2 },
  // Sub-shift
  { category: "sub_shift_type", code: "ثابت صبح", label: "ثابت صبح", sortOrder: 1 },
  { category: "sub_shift_type", code: "ثابت بعدازظهر", label: "ثابت بعدازظهر", sortOrder: 2 },
  { category: "sub_shift_type", code: "دو وقته", label: "دو وقته", sortOrder: 3 },
  { category: "sub_shift_type", code: "چرخشی", label: "چرخشی", sortOrder: 4 },
  // Annex
  { category: "annex_status", code: "مستقل", label: "مستقل", sortOrder: 1 },
  { category: "annex_status", code: "ضمیمه", label: "ضمیمه", sortOrder: 2 },
  { category: "annex_status", code: "ضمیمه دارد", label: "ضمیمه دارد", sortOrder: 3 },
  // Complex
  { category: "complex_type", code: "غیر مجتمع", label: "غیر مجتمع", sortOrder: 1 },
  { category: "complex_type", code: "مجتمع", label: "مجتمع", sortOrder: 2 },
  { category: "complex_type", code: "مرکز مجتمع", label: "مرکز مجتمع", sortOrder: 3 },
  // Staff category (system enum codes, editable labels)
  { category: "staff_category", code: "school_staff", label: "کادر مدرسه", sortOrder: 1, isSystem: true },
  { category: "staff_category", code: "admin_staff", label: "کادر اداری", sortOrder: 2, isSystem: true },
  { category: "staff_category", code: "both", label: "هر دو", sortOrder: 3, isSystem: true },
  // Person gender
  { category: "person_gender", code: "مرد", label: "مرد", sortOrder: 1 },
  { category: "person_gender", code: "زن", label: "زن", sortOrder: 2 },
  // Employment status
  { category: "employment_status", code: "شاغل", label: "شاغل", sortOrder: 1 },
  { category: "employment_status", code: "غیرشاغل", label: "غیرشاغل", sortOrder: 2 },
  { category: "employment_status", code: "بازنشسته", label: "بازنشسته", sortOrder: 3 },
  // Employment type
  { category: "employment_type", code: "رسمی", label: "رسمی", sortOrder: 1 },
  { category: "employment_type", code: "پیمانی", label: "پیمانی", sortOrder: 2 },
  { category: "employment_type", code: "آزمایشی", label: "آزمایشی", sortOrder: 3 },
  { category: "employment_type", code: "حق التدریس", label: "حق‌التدریس", sortOrder: 4 },
  // Degree
  { category: "degree", code: "دیپلم", label: "دیپلم", sortOrder: 1 },
  { category: "degree", code: "فوق دیپلم", label: "فوق دیپلم", sortOrder: 2 },
  { category: "degree", code: "کارشناسی", label: "کارشناسی", sortOrder: 3 },
  { category: "degree", code: "کارشناسی ارشد", label: "کارشناسی ارشد", sortOrder: 4 },
  { category: "degree", code: "دکتری", label: "دکتری", sortOrder: 5 },
  // Payroll
  { category: "payroll_status", code: "حقوق بگیر", label: "حقوق بگیر", sortOrder: 1 },
  { category: "payroll_status", code: "مزایابگیر انتقالی", label: "مزایا بگیر انتقالی", sortOrder: 2 },
  // Occupational category
  { category: "occupational_category", code: "آموزشی وفرهنگی", label: "آموزشی و فرهنگی", sortOrder: 1 },
  { category: "occupational_category", code: "اداری ومالی", label: "اداری و مالی", sortOrder: 2 },
  { category: "occupational_category", code: "خدمات", label: "خدمات", sortOrder: 3 },
  // Activity status
  { category: "activity_status", code: "فعال", label: "فعال", sortOrder: 1 },
  { category: "activity_status", code: "غیرفعال", label: "غیرفعال", sortOrder: 2 },
  // Teaching hour types (official 10-item HRM list)
  { category: "teaching_hour_type", code: "1", label: "موظف", sortOrder: 1, isSystem: true },
  { category: "teaching_hour_type", code: "2", label: "غیر موظف تئوری", sortOrder: 2, isSystem: true },
  { category: "teaching_hour_type", code: "4", label: "تدریس عوامل اجرایی", sortOrder: 3, isSystem: true },
  { category: "teaching_hour_type", code: "5", label: "تجمیعی", sortOrder: 4, isSystem: true },
  { category: "teaching_hour_type", code: "6", label: "غیر موظف اداری", sortOrder: 5, isSystem: true },
  { category: "teaching_hour_type", code: "9", label: "سرپرستی", sortOrder: 6, isSystem: true },
  { category: "teaching_hour_type", code: "11", label: "خرید خدمات", sortOrder: 7, isSystem: true },
  { category: "teaching_hour_type", code: "12", label: "برون سپاری", sortOrder: 8, isSystem: true },
  { category: "teaching_hour_type", code: "13", label: "کسرساعت موظف", sortOrder: 9, isSystem: true },
  { category: "teaching_hour_type", code: "20", label: "نوبت دوم", sortOrder: 10, isSystem: true },
];

export function getCatalogCategoryMeta(
  category: CatalogCategoryKey
): CatalogCategoryMeta | undefined {
  return CATALOG_CATEGORIES.find((item) => item.key === category);
}

/** Fallback labels for enum-backed catalog categories when a catalog row is missing. */
export const DEFAULT_UNIT_TYPE_LABELS: Record<string, string> = {
  school: "مدرسه",
  admin_unit: "واحد اداری",
};

export const DEFAULT_STAFF_CATEGORY_LABELS: Record<string, string> = {
  school_staff: "کادر مدرسه",
  admin_staff: "کادر اداری",
  both: "هر دو",
};

/**
 * Build a `code -> display label` map from active catalog options, falling back
 * to built-in defaults so legacy codes never render blank.
 */
export function buildCatalogLabelMap(
  options: readonly { value: string; label: string }[] | undefined,
  defaults: Record<string, string>
): Record<string, string> {
  const map: Record<string, string> = { ...defaults };
  for (const option of options ?? []) {
    if (option.value && option.label) {
      map[option.value] = option.label;
    }
  }
  return map;
}

/** Merge catalog options with an existing stored value so edits never drop a legacy value. */
export function buildSelectOptionsWithCurrent(
  options: readonly { value: string; label: string }[],
  currentValue?: string | null,
  emptyLabel?: string
): Array<{ value: string; label: string }> {
  const result: Array<{ value: string; label: string }> = [];
  if (emptyLabel !== undefined) {
    result.push({ value: "", label: emptyLabel });
  }
  const seen = new Set<string>(result.map((i) => i.value));
  for (const opt of options) {
    if (!seen.has(opt.value)) {
      result.push(opt);
      seen.add(opt.value);
    }
  }
  const trimmed = currentValue?.trim();
  if (trimmed && !seen.has(trimmed)) {
    result.push({ value: trimmed, label: trimmed });
  }
  return result;
}

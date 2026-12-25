/** Fixtures the E2E flow signs in with and looks at. */
export const E2E_ADMIN = {
  username: "e2e_admin",
  initialPassword: "E2eAdmin@1405",
  newPassword: "E2eAdmin@1406",
  nationalCode: "9000000001",
  mobile: "09120000001",
  fullName: "کاربر آزمون E2E",
};

export const E2E_UNIT_CODE = "E2E-SCHOOL";
export const E2E_UNIT_NAME = "مدرسه آزمون E2E";
export const E2E_PERSONNEL_NATIONAL_CODE = "9000000002";
export const E2E_PERSONNEL_NAME = "آزمون E2E";

/** Person created through the entry form in the browser, cleaned up by code. */
export const E2E_ENTRY_NATIONAL_CODE = "0012345679";
export const E2E_ENTRY_FULL_NAME = "ورود آزمون E2E";

/** Person merged by the bulk import screen, cleaned up by code. */
export const E2E_IMPORT_NATIONAL_CODE = "3456789017";
export const E2E_IMPORT_FULL_NAME = "گروهی آزمون E2E";

/** Rejected import row fixed with an operator correction before importing. */
export const E2E_IMPORT_CORRECTED_NATIONAL_CODE = "1234567891";
export const E2E_IMPORT_CORRECTED_FULL_NAME = "اصلاحی آزمون E2E";

/** Entities created by the full CRUD Playwright spec, cleaned up in fixtures. */
export const E2E_PARENT_UNIT_CODE = "E2E-PARENT-01";
export const E2E_PARENT_UNIT_NAME = "مدرسه مادر آزمون E2E";
export const E2E_ANNEX_UNIT_CODE = "E2E-ANNEX-01";
export const E2E_ANNEX_UNIT_NAME = "مدرسه ضمیمه آزمون E2E";
export const E2E_CRUD_PERSONNEL_NATIONAL_CODE = "0010350837";
export const E2E_CRUD_PERSONNEL_FULL_NAME = "چرخه آزمون E2E";

/** Entities created by the staffing workbench Playwright spec, cleaned up in fixtures. */
export const E2E_STAFFING_POOL_UNIT_CODE = "E2E-STF-POOL";
export const E2E_STAFFING_POOL_UNIT_NAME = "استخر آزمون جایابی E2E";
export const E2E_STAFFING_SCHOOL_CODE = "E2E-STF-SCHOOL";
export const E2E_STAFFING_SCHOOL_NAME = "دبیرستان پسرانه آزمون جایابی E2E";
export const E2E_STAFFING_TEACHER_NATIONAL_CODE = "9000000099";
export const E2E_STAFFING_TEACHER_FULL_NAME = "معلم جایابی E2E";
export const E2E_STAFFING_DISC_MATH_CODE = "E2E_STF_MATH";
export const E2E_STAFFING_DISC_ART_CODE = "E2E_STF_ART";

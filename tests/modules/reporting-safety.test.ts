import { Workbook } from "@cj-tech-master/excelts";
import { describe, expect, it } from "vitest";
import type { SessionUser } from "@/core/auth/types";
import { ValidationError } from "@/core/rbac/permissions";
import { getPermittedDatasets } from "@/modules/reporting/datasets";
import { neutralizeExcelCell } from "@/modules/reporting/excel-export";
import { validateReportSpec } from "@/modules/reporting/query-engine";

describe("reporting allowlist validation, permissions, and Excel injection safety", () => {
  it("neutralizes spreadsheet formula injection prefixes while preserving genuine JS numbers and RTL workbook structure", async () => {
    expect(neutralizeExcelCell("=CMD|' /C calc'!A0")).toBe(
      "'=CMD|' /C calc'!A0"
    );
    expect(neutralizeExcelCell("+1+2")).toBe("'+1+2");
    expect(neutralizeExcelCell("-1+2")).toBe("'-1+2");
    expect(neutralizeExcelCell("@SUM(A1:A2)")).toBe("'@SUM(A1:A2)");
    expect(neutralizeExcelCell("\t=1")).toBe("'\t=1");
    expect(neutralizeExcelCell("\r=1")).toBe("'\r=1");
    expect(neutralizeExcelCell("\n=1")).toBe("'\n=1");

    // Genuine numeric negative values remain numeric
    expect(neutralizeExcelCell(-12)).toBe(-12);
    expect(neutralizeExcelCell(0)).toBe(0);
    expect(neutralizeExcelCell(true)).toBe("بله");
    expect(neutralizeExcelCell(new Date("2026-03-21T00:00:00Z"))).toBe(
      "1405/01/01"
    );

    // Verify @cj-tech-master/excelts RTL + bold header + buffer round-trip cleanly
    const wb = new Workbook();
    const sheet = wb.addWorksheet("تست", {
      views: [{ rightToLeft: true, state: "frozen", ySplit: 1 }],
    });
    sheet.columns = [
      { header: "عنوان", key: "title", width: 20 },
      { header: "تراز", key: "balance", width: 12 },
    ];
    sheet.getRow(1).font = { bold: true };
    sheet.addRow({
      title: neutralizeExcelCell("=1+1"),
      balance: neutralizeExcelCell(-24),
    });

    const buf = Buffer.from(await wb.xlsx.writeBuffer());
    const reloaded = new Workbook();
    await reloaded.xlsx.load(buf);
    const loadedSheet = reloaded.worksheets[0];
    expect(loadedSheet.views[0]?.rightToLeft).toBe(true);
    expect(loadedSheet.getRow(1).font?.bold).toBe(true);
    expect(loadedSheet.getRow(2).getCell(1).value).toBe("'=1+1");
    expect(loadedSheet.getRow(2).getCell(2).value).toBe(-24);
  });

  it("rejects unregistered columns, SQL injection payloads, invalid UUIDs, reserved aliases, and empty contains", () => {
    expect(() =>
      validateReportSpec({
        dataset: "personnel",
        columns: ["1; DROP TABLE users--"],
      })
    ).toThrow(ValidationError);

    expect(() =>
      validateReportSpec({
        dataset: "personnel",
        columns: [{ field: "id", alias: "__total_count" }],
      })
    ).toThrow(ValidationError);

    expect(() =>
      validateReportSpec({
        dataset: "personnel",
        filters: [{ field: "first_name", operator: "contains", value: "   " }],
      })
    ).toThrow(ValidationError);

    expect(() =>
      validateReportSpec({
        dataset: "assignments",
        filters: [
          {
            field: "academic_year_id",
            operator: "eq",
            value: "not-a-uuid",
          },
        ],
      })
    ).toThrow(ValidationError);

    expect(() =>
      validateReportSpec({
        dataset: "assignments",
        columns: [{ field: "full_name", aggregate: "sum" }],
      })
    ).toThrow(ValidationError);

    expect(() =>
      validateReportSpec({
        dataset: "org_units",
        columns: [{ field: "name", alias: "bad alias;" }],
      })
    ).toThrow(ValidationError);

    // Non-aggregatable columns (ids, strings, arrays) must reject every aggregate.
    expect(() =>
      validateReportSpec({
        dataset: "assignments",
        columns: [{ field: "id", aggregate: "count" }],
      })
    ).toThrow(ValidationError);

    expect(() =>
      validateReportSpec({
        dataset: "personnel",
        columns: [{ field: "full_name", aggregate: "min" }],
      })
    ).toThrow(ValidationError);

    // HAVING value must be a real number, not coerced from empty string/null.
    expect(() =>
      validateReportSpec({
        dataset: "school_staffing_balance",
        having: [{ field: "balance_hours", operator: "lt", value: "" }],
      })
    ).toThrow(ValidationError);

    expect(() =>
      validateReportSpec({
        dataset: "school_staffing_balance",
        having: [{ field: "balance_hours", operator: "lt", value: null }],
      })
    ).toThrow(ValidationError);

    // Non-aggregate HAVING on a string GROUP BY column would fail SQL typing.
    expect(() =>
      validateReportSpec({
        dataset: "school_staffing_balance",
        columns: ["unit_code", "required_hours"],
        groupBy: ["unit_code"],
        having: [{ field: "unit_code", operator: "eq", value: 1 }],
      })
    ).toThrow(ValidationError);

    // Raw internal enum key columns must not be selectable or exposed.
    expect(() =>
      validateReportSpec({
        dataset: "assignments",
        columns: ["role_type"],
      })
    ).toThrow(ValidationError);
    expect(() =>
      validateReportSpec({
        dataset: "school_staffing_balance",
        columns: ["role_type"],
      })
    ).toThrow(ValidationError);
    expect(() =>
      validateReportSpec({
        dataset: "personnel",
        columns: ["qualified_roles"],
      })
    ).toThrow(ValidationError);
    expect(() =>
      validateReportSpec({
        dataset: "personnel_load_balance",
        columns: ["qualified_roles"],
      })
    ).toThrow(ValidationError);

    // Persian digits in HAVING are normalized and accepted.
    const parsedHaving = validateReportSpec({
      dataset: "personnel_load_balance",
      having: [{ field: "obligated_gap", operator: "lt", value: "۰" }],
    });
    expect(parsedHaving.spec.having?.[0]?.value).toBe(0);
  });

  it("exposes permitted datasets strictly based on underlying module permissions", () => {
    const partnerUser: SessionUser = {
      id: "u1",
      username: "partner",
      nationalCode: "0010350829",
      mobile: "09120000001",
      fullName: "کارشناس مالی",
      mustChangePassword: false,
      roleKeys: ["partner_viewer"],
      permissions: ["personnel:view", "reports:view"],
    };

    const partnerDatasets = getPermittedDatasets(partnerUser).map((d) => d.key);
    expect(partnerDatasets).toEqual([
      "personnel",
      "assignments",
      "personnel_load_balance",
    ]);
    expect(partnerDatasets).not.toContain("school_staffing_balance");
    expect(partnerDatasets).not.toContain("org_units");

    const allAdminUser: SessionUser = {
      ...partnerUser,
      permissions: ["reports:view", "org_units:view", "personnel:view"],
    };
    const allDatasets = getPermittedDatasets(allAdminUser);
    for (const ds of allDatasets) {
      const colKeys = ds.columns.map((c) => c.key);
      expect(colKeys).not.toContain("role_type");
      expect(colKeys).not.toContain("qualified_roles");
      expect(ds.defaultColumns).not.toContain("role_type");
    }
  });
});

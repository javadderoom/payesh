import { utils as xlsxUtils, write as writeWorkbook } from "@e965/xlsx";
import { describe, expect, it } from "vitest";
import { ValidationError } from "@/core/rbac/permissions";
import { parseHrIndexUpload } from "@/modules/hr-indexes/parser";
import { summarizeHrIndexes, type HrIndexRow } from "@/modules/hr-indexes/service";

describe("hr-indexes parser and summarizer", () => {
  it("parses JSON payload preserving zero rows and inferring unit from title", () => {
    const payload = JSON.stringify({
      rows: [
        {
          rowNumber: 1,
          districtCode: "9901",
          districtName: "منطقه آزمایشی",
          title: "مشاور مدارس (نفر)",
          allocatedValue: 8,
          usedValue: 7,
          changeRequestValue: 0,
        },
        {
          rowNumber: 2,
          districtCode: "9901",
          districtName: "منطقه آزمایشی",
          title: "کلاس تجمیعی (ساعت)",
          allocatedValue: 0,
          usedValue: 0,
          changeRequestValue: 0,
        },
        {
          rowNumber: 3,
          districtCode: "9901",
          districtName: "منطقه آزمایشی",
          title: "غیرموظف گروه معلم (ساعت)",
          allocatedValue: 120,
          usedValue: 130,
          changeRequestValue: 10,
        },
      ],
    });

    const parsed = parseHrIndexUpload(Buffer.from(payload, "utf8"), "indexes.json");
    expect(parsed.rows).toHaveLength(3);
    expect(parsed.rows[0]?.unit).toBe("person");
    expect(parsed.rows[1]).toMatchObject({
      unit: "hour",
      allocatedValue: 0,
      usedValue: 0,
    });
    expect(parsed.rows[2]).toMatchObject({
      unit: "hour",
      allocatedValue: 120,
      usedValue: 130,
      changeRequestValue: 10,
    });
  });

  it("parses Persian Excel workbook, skips summary row, and handles Persian digits", () => {
    const sheet = xlsxUtils.json_to_sheet([
      {
        "ردیف": "۱",
        "کد": "9901",
        "واحد": "آزمایشی",
        "شاخص": "مراقب سلامت (نفر)",
        "مقدار": "۴",
        "توزیع/استفاده شده": "۴",
        "درخواست تغییر": "",
      },
      {
        "ردیف": "۲",
        "کد": "9901",
        "واحد": "آزمایشی",
        "شاخص": "گروه‌های آموزشی بهداشت (ساعت)",
        "مقدار": "۰",
        "توزیع/استفاده شده": "",
        "درخواست تغییر": "",
      },
      {
        "ردیف": "",
        "کد": "",
        "واحد": "",
        "شاخص": "جمع",
        "مقدار": "۴",
        "توزیع/استفاده شده": "۴",
        "درخواست تغییر": "۰",
      },
    ]);
    const wb = xlsxUtils.book_new();
    xlsxUtils.book_append_sheet(wb, sheet, "Sheet1");
    const buf = writeWorkbook(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;

    const parsed = parseHrIndexUpload(buf, "indexes.xlsx");
    expect(parsed.rows).toHaveLength(2);
    expect(parsed.rows[0]).toMatchObject({
      rowNumber: 1,
      unit: "person",
      allocatedValue: 4,
      usedValue: 4,
      changeRequestValue: 0,
    });
    expect(parsed.rows[1]).toMatchObject({
      rowNumber: 2,
      unit: "hour",
      allocatedValue: 0,
      usedValue: 0,
    });
  });

  it("rejects invalid JSON and unsupported file extensions", () => {
    expect(() =>
      parseHrIndexUpload(Buffer.from("{not-json", "utf8"), "bad.json")
    ).toThrow(ValidationError);

    expect(() =>
      parseHrIndexUpload(Buffer.from("hello", "utf8"), "notes.txt")
    ).toThrow(ValidationError);

    expect(() =>
      parseHrIndexUpload(
        Buffer.from(
          JSON.stringify({
            rows: [
              {
                title: "مشاور مدارس (نفر)",
                allocatedValue: "نامعتبر",
                usedValue: 0,
                changeRequestValue: 0,
              },
            ],
          }),
          "utf8"
        ),
        "bad-num.json"
      )
    ).toThrow(ValidationError);
  });

  it("summarizes person and hour totals separately without mixing units", () => {
    const now = new Date();
    const rows: HrIndexRow[] = [
      {
        id: "1",
        academicYearId: "y1",
        rowNumber: 1,
        districtCode: "9901",
        districtName: "آزمایشی",
        title: "مشاور مدارس (نفر)",
        unit: "person",
        allocatedValue: 8,
        usedValue: 7,
        remainingValue: 1,
        changeRequestValue: 0,
        utilizationPercent: 87.5,
        status: "available",
        notes: null,
        updatedAt: now,
      },
      {
        id: "2",
        academicYearId: "y1",
        rowNumber: 2,
        districtCode: "9901",
        districtName: "آزمایشی",
        title: "مرکز یادگیری (نفر)",
        unit: "person",
        allocatedValue: 0,
        usedValue: 0,
        remainingValue: 0,
        changeRequestValue: 0,
        utilizationPercent: null,
        status: "zero",
        notes: null,
        updatedAt: now,
      },
      {
        id: "3",
        academicYearId: "y1",
        rowNumber: 3,
        districtCode: "9901",
        districtName: "آزمایشی",
        title: "غیرموظف گروه معلم (ساعت)",
        unit: "hour",
        allocatedValue: 100,
        usedValue: 112,
        remainingValue: -12,
        changeRequestValue: 12,
        utilizationPercent: 112,
        status: "exceeded",
        notes: null,
        updatedAt: now,
      },
      {
        id: "4",
        academicYearId: "y1",
        rowNumber: 4,
        districtCode: "9901",
        districtName: "آزمایشی",
        title: "تربیت بدنی (ساعت)",
        unit: "hour",
        allocatedValue: 6,
        usedValue: 6,
        remainingValue: 0,
        changeRequestValue: 0,
        utilizationPercent: 100,
        status: "full",
        notes: null,
        updatedAt: now,
      },
    ];

    const summary = summarizeHrIndexes(rows);
    expect(summary).toMatchObject({
      totalRows: 4,
      nonZeroRows: 3,
      zeroRows: 1,
      availableRows: 1,
      fullRows: 1,
      exceededRows: 1,
      changeRequestRows: 1,
      person: {
        rowCount: 2,
        nonZeroRowCount: 1,
        allocated: 8,
        used: 7,
        remaining: 1,
      },
      hour: {
        rowCount: 2,
        nonZeroRowCount: 2,
        allocated: 106,
        used: 118,
        remaining: -12,
        changeRequest: 12,
      },
    });
  });
});

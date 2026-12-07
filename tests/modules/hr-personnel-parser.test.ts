import { describe, expect, it } from "vitest";
import { parseHrPersonnelCsv } from "@/modules/ingestion/parsers/hr-personnel";

const SAMPLE_HR_CSV = `نام ,نام خانوادگي ,نام پدر ,جنسيت ,شماره پرسنلي ,کد ملي ,شماره مستخدم ,تاريخ تولد ,ايثارگري ,نسبت با ايثارگر ,درصد ايثارگري ,مدت رزمندگي ,مدت اسارت ,رشته شغلي اصلي ,رسته ,رشته شغلي آموزشي ,پست اصلي ,پست آموزشي ,مدرک تحصيلي ,رشته تحصيلي ,واحد سازماني ,منطقه ,سابقه سال بازنشستگي  ,سابقه ماه بازنشستگي  ,سابقه روز بازنشستگي  ,وضعيت جاري ,وضعيت اشتغال ,حالت اشتغال ,وضعيت حقوق بگيري ,رشته تدريس ,کد نوع استخدام ,شماره تلفن ,شماره موبایل
رقيه ,آريا ,اکبر ,2.0,20982435.0,6259927894.0,0.0,13620622.0,  , ,0.0,0.0,0.0,آموزگاري,آموزشی وفرهنگی , ,آموزگار ,نامشخص ,ليسانس ,جغرافيا و برنامه  ريزي  شهري , ,چمستان  ,4.0,1.0,0.0,حاضردرمحل کار ,شاغل ,1 عادي ,حقوق بگير ,پايه  چهارم ابتدايي  ,پيماني ,9117376546.0,1144635445.0
ركن  الدين ,آقاخاني ,عزالدين ,1.0,41840011.0,0.0,0.0,13330102.0,  , ,0.0,0.0,0.0, , , ,نامشخص ,نامشخص , , , ,چمستان  ,35.0,5.0,16.0,حاضردرمحل کار ,غيرشاغل ,1 عادي , , ,رسمي , ,0.0
سيده آمنه ,موسوي ,سيدرمضانعلي ,2.0,89114031.0,65392027.0,29101920.0,13580127.0,  , ,0.0,0.0,0.0,مديريت واحد آموزشي ,آموزشی وفرهنگی , ,معاون دبیر ,نامشخص ,ليسانس ,دبيري  تربيت  بدني ,عترت   ورازده ,چمستان  ,26.0,6.0,0.0,حاضردرمحل کار ,شاغل ,1 عادي ,حقوق بگير , ,رسمي ,5224744.0,0.0
جهانفر ,اعظمي ,علي ,1.0,41890413.0,1111111111.0,0.0,13530530.0,  , ,0.0,0.0,0.0, , , ,نامشخص ,نامشخص , , , ,چمستان  ,9.0,0.0,0.0,حاضردرمحل کار ,شاغل ,1 عادي , , ,پرسنل وظيفه , ,0.0
قهرمان ,كپج ,ستار ,1.0,21507443.0,2229136194.0,28810843.0,13560630.0,  , ,0.0,0.0,0.0,هنرآموزي,آموزشی وفرهنگی , ,مدیر هنرستان کارودانش ,نامشخص ,ليسانس ,مهندسي   عمران ,شهيد تقوي ,چمستان  ,23.0,9.0,3.0,حاضردرمحل کار ,شاغل ,1 عادي ,حقوق بگير , ,رسمي ,09115690583پدر ,9118893564.0
آقاسي ,كلاشي ,غفار ,1.0,96119418.0,6259601476.0,20010375298.0,13590501.0,  , ,0.0,0.0,0.0,مديريت واحد آموزشي ,آموزشی وفرهنگی ,دبيري   ,معاون آموزشی مدرسه ,دبیردرس تربیت بدنی ,فوق ليسانس  ,مديريت ورزشي , ,چمستان  ,17.0,2.0,0.0,حاضردرمحل کار ,شاغل ,1 عادي ,حقوق بگير , ,رسمي ,1133422314.0,9113256381.0
رضا ,عليزاده ,محسن ,1.0,20041205.0,6250063552.0,0.0,13800328.0,  , ,0.0,0.0,0.0,دبيري   ,آموزشی وفرهنگی , ,دبیر ,نامشخص ,ليسانس ,مطالعات   اجتماعي , ,چمستان  ,1.0,0.0,0.0,حاضردرمحل کار ,شاغل ,1 عادي ,حقوق بگير ,قرآن ومعارف (متوسطه اول ) ,پيماني , ,9000000000.0`;

describe("HR personnel CSV parser", () => {
  it("normalizes .0 floats, zero-pads national codes, swaps misfiled phone/mobile, and rejects missing national codes", () => {
    const parsed = parseHrPersonnelCsv(SAMPLE_HR_CSV);

    // 2 rejected rows (nationalCode 0.0 and 1111111111.0), 5 valid records
    expect(parsed.records).toHaveLength(5);
    expect(parsed.rejectedRows).toHaveLength(2);
    expect(parsed.rejectedRows.map((r) => r.personnelCode)).toEqual([
      "41840011",
      "41890413",
    ]);

    // Swapped mobile & landline recovered cleanly
    const aria = parsed.records.find((r) => r.personnelCode === "20982435")!;
    expect(aria.nationalCode).toBe("6259927894");
    expect(aria.gender).toBe("زن");
    expect(aria.mobile).toBe("09117376546");
    expect(aria.phone).toBe("01144635445");
    expect(aria.serviceYears).toBe(4);
    expect(aria.serviceMonths).toBe(1);
    expect(aria.serviceDays).toBe(0);
    expect(aria.birthDate?.toISOString()).toBe("1983-09-13T00:00:00.000Z");

    // 8-digit national code zero-padded to 10 digits & validated
    const ameneh = parsed.records.find((r) => r.personnelCode === "89114031")!;
    expect(ameneh.nationalCode).toBe("0065392027");
    expect(ameneh.warnings).toContain("صفرهای ابتدایی کد ملی بازیابی شد");

    // Dual job-family & post preservation (primary vs educational)
    const aghasi = parsed.records.find((r) => r.personnelCode === "96119418")!;
    expect(aghasi.occupationalCategory).toBe("آموزشی وفرهنگی");
    expect(aghasi.primaryJobFamily).toBe("مدیریت واحد آموزشی");
    expect(aghasi.teachingJobFamily).toBe("دبیری");
    expect(aghasi.primaryPostTitle).toBe("معاون آموزشی مدرسه");
    expect(aghasi.educationalPostTitle).toBe("دبیردرس تربیت بدنی");

    // Text noise stripped from phone & dummy 9000000000 rejected cleanly
    const kapaj = parsed.records.find((r) => r.personnelCode === "21507443")!;
    expect(kapaj.mobile).toBe("09118893564");
    expect(kapaj.phone).toBe("09115690583");

    const dummyMob = parsed.records.find((r) => r.personnelCode === "20041205")!;
    expect(dummyMob.mobile).toBeNull();
    expect(dummyMob.warnings).toContain("شماره تماس ساختگی است");
    expect(dummyMob.currentJobFamily).toBe(dummyMob.primaryJobFamily);

    // Rejects short numeric stub ("19.0" -> must NOT become "0000000019") & intra-file duplicates
    const withShortStubAndDup = parseHrPersonnelCsv(
      SAMPLE_HR_CSV +
        `\nتست ,کدکوتاه ,علی ,1.0,20099991.0,19.0,0.0,13700101.0,  , ,0.0,0.0,0.0,دبيري,آموزشی وفرهنگی , ,دبیر ,نامشخص ,ليسانس ,رياضي , ,چمستان ,1.0,0.0,0.0,حاضردرمحل کار ,شاغل ,1 عادي ,حقوق بگير ,رياضي ,پيماني , ,0.0\nرقيه ,آريا ,اکبر ,2.0,20982435.0,6259927894.0,0.0,13620622.0,  , ,0.0,0.0,0.0,آموزگاري,آموزشی وفرهنگی , ,آموزگار ,نامشخص ,ليسانس ,جغرافيا , ,چمستان ,4.0,1.0,0.0,حاضردرمحل کار ,شاغل ,1 عادي ,حقوق بگير ,پايه چهارم ,پيماني , ,0.0`
    );
    expect(withShortStubAndDup.records).toHaveLength(5);
    expect(withShortStubAndDup.rejectedRows).toHaveLength(4);
    expect(withShortStubAndDup.rejectedRows[2]?.personnelCode).toBe("20099991");
    expect(withShortStubAndDup.rejectedRows[3]?.reason).toContain("تکراری");
  });
});

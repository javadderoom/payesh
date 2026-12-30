"use client";

import { useState } from "react";
import { Input } from "glisse";
import { FORM_LABEL_CLASS, FormSection } from "@/components/ui/form-fields";
import { ROLE_TYPE_LABELS, ROLE_TYPES } from "@/core/domain-constants";
import { normalizePersianText } from "@/core/normalization";

export interface PersonnelQualificationsSectionProps {
  disciplines: readonly { id: string; name: string }[];
  selectedRoles: string[];
  onToggleRole: (role: string) => void;
  selectedDisciplines: string[];
  onToggleDiscipline: (id: string) => void;
}

export function PersonnelQualificationsSection({
  disciplines,
  selectedRoles,
  onToggleRole,
  selectedDisciplines,
  onToggleDiscipline,
}: PersonnelQualificationsSectionProps) {
  const [disciplineFilter, setDisciplineFilter] = useState("");
  const normalizedFilter = normalizePersianText(disciplineFilter).toLowerCase();
  const visibleDisciplines = normalizedFilter
    ? disciplines.filter((d) =>
        normalizePersianText(d.name).toLowerCase().includes(normalizedFilter)
      )
    : disciplines;

  return (
    <FormSection title="صلاحیت‌های تدریس و نقش‌ها">
      <div className="space-y-3">
        <div className="space-y-1.5">
          <p className={FORM_LABEL_CLASS}>نقش‌های دارای صلاحیت</p>
          <div className="flex flex-wrap gap-2">
            {ROLE_TYPES.map((role) => {
              const checked = selectedRoles.includes(role);
              return (
                <label
                  key={role}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-xs ring-1 transition-colors ${
                    checked
                      ? "bg-sky-50 font-medium text-sky-800 ring-sky-300"
                      : "bg-white/60 text-slate-600 ring-slate-200/80 hover:bg-white"
                  }`}
                >
                  <input
                    type="checkbox"
                    name="qualifiedRoles"
                    value={role}
                    checked={checked}
                    onChange={() => onToggleRole(role)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-sky-700"
                  />
                  {ROLE_TYPE_LABELS[role] ?? role}
                </label>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className={FORM_LABEL_CLASS}>
              رشته‌های تدریس دارای صلاحیت ({selectedDisciplines.length})
            </p>
            <div className="w-56">
              <Input
                value={disciplineFilter}
                onValueChange={setDisciplineFilter}
                placeholder="فیلتر نام رشته…"
                size="sm"
              />
            </div>
          </div>
          {selectedDisciplines.map((id) => (
            <input
              key={`hidden-${id}`}
              type="hidden"
              name="qualifiedDisciplineIds"
              value={id}
            />
          ))}
          <div className="grid max-h-48 grid-cols-1 gap-1.5 overflow-y-auto rounded-xl border border-white/60 bg-white/40 p-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {visibleDisciplines.length === 0 ? (
              <p className="col-span-full text-xs text-slate-500">
                رشته‌ای مطابق جستجو پیدا نشد.
              </p>
            ) : (
              visibleDisciplines.map((disc) => {
                const checked = selectedDisciplines.includes(disc.id);
                return (
                  <label
                    key={disc.id}
                    className={`flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-xs transition-colors ${
                      checked
                        ? "bg-sky-50 font-medium text-sky-800"
                        : "text-slate-700 hover:bg-white/70"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => onToggleDiscipline(disc.id)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-sky-700"
                    />
                    <span className="truncate">{disc.name}</span>
                  </label>
                );
              })
            )}
          </div>
        </div>
      </div>
    </FormSection>
  );
}

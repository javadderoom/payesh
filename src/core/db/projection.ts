import type { SelectedFields } from "drizzle-orm/pg-core";

/** Build an allowlisted Drizzle column projection containing only requested fields plus `id`. */
export function pickColumns<
  TMap extends SelectedFields,
  TKey extends keyof TMap & string,
>(
  columnMap: TMap,
  requestedFields: readonly TKey[] | undefined,
  defaultFields: readonly TKey[]
): SelectedFields {
  const keysToPick =
    requestedFields && requestedFields.length > 0
      ? requestedFields
      : defaultFields;

  const uniqueKeys = Array.from(
    new Set(["id" as TKey, ...keysToPick.filter((k) => k in columnMap)])
  );

  const projection: SelectedFields = {};
  for (const key of uniqueKeys) {
    projection[key] = columnMap[key];
  }
  return projection;
}

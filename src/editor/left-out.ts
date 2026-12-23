// What a workbook hides stays out of the page. The maker has to hear of it,
// because a filter that somebody forgot in Excel hides rows as well.
import { plural } from "@/i18n";
import type { Sheet } from "@/portal/types";

export const leftOut = ({ left }: Sheet): string[] => [
  ...(left?.rows ? [plural(left.rows, "{count} row is hidden in the workbook and stays out.", "{count} rows are hidden in the workbook and stay out.")] : []),
  ...(left?.columns ? [plural(left.columns, "{count} column is hidden in the workbook and stays out.", "{count} columns are hidden in the workbook and stay out.")] : []),
];

export const guide = {
  kind: "Interactive directories",
  input: "CSV, TSV, XLS, XLSX, ODS",
  output: "HTML",
  steps: [
    "Use a header row with a short name for each column.",
    "Choose a title and filter, then hide any columns that should stay private.",
    "Test a search in the preview. Download the directory and open it in a browser.",
  ],
  question: "Does filtering remove rows from the download?",
  answer:
    "No. Preview filters only change what you see. Use Publish rows to choose which rows to export, then check the downloaded directory.",
} as const;

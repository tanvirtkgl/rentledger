export function currency(value) {
  const amount = Number(value || 0);
  return `Tk ${amount.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
}

export function humanDate(value) {
  if (!value) return "";
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric"
  });
}

export function monthInputToLabel(value) {
  if (!value) return "";
  const [year, month] = value.split("-").map(Number);
  const date = new Date(year, month - 1, 1);
  return date.toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

export function labelToMonthInput(label) {
  if (!label) return "";
  const date = new Date(`${label} 1`);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export function addOneMonthToLabel(label) {
  const input = labelToMonthInput(label);
  if (!input) return "";
  const [year, month] = input.split("-").map(Number);
  const date = new Date(year, month, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export function addOneMonthToDate(value) {
  const date = value ? new Date(`${value}T00:00:00`) : new Date();
  date.setMonth(date.getMonth() + 1);
  return date.toISOString().slice(0, 10);
}

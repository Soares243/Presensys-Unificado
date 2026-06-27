export function formatDateTime(value?: string) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

export function todayInput() {
  return new Date().toISOString().slice(0, 10);
}

export function startOfDay(date: string) {
  return `${date}T00:00:00.000`;
}

export function endOfDay(date: string) {
  return `${date}T23:59:59.999`;
}

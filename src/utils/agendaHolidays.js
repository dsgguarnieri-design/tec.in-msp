const NATIONAL_HOLIDAYS = [
  { monthDay: "01-01", name: "Confraternização Universal" },
  { monthDay: "04-21", name: "Tiradentes" },
  { monthDay: "05-01", name: "Dia Mundial do Trabalho" },
  { monthDay: "09-07", name: "Independência do Brasil" },
  { monthDay: "10-12", name: "Nossa Senhora Aparecida" },
  { monthDay: "11-02", name: "Finados" },
  { monthDay: "11-15", name: "Proclamação da República" },
  { monthDay: "11-20", name: "Dia Nacional de Zumbi e da Consciência Negra" },
  { monthDay: "12-25", name: "Natal" },
];

const TYPE_LABELS = {
  national: "Nacional",
  state: "Estadual",
  municipal: "Municipal",
};

function pad(value) {
  return String(value).padStart(2, "0");
}

export function agendaDateKey(value) {
  if (!value) return "";
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function nationalHolidaysForYear(year) {
  return NATIONAL_HOLIDAYS.map((holiday) => ({
    id: `national:${year}-${holiday.monthDay}`,
    name: holiday.name,
    date: `${year}-${holiday.monthDay}`,
    holiday_type: "national",
    source: "system",
    recurs_annually: true,
    color: "#d97706",
  }));
}

export function buildAgendaHolidays(manualHolidays = [], rangeStart = new Date(), rangeEnd = rangeStart) {
  const start = new Date(rangeStart);
  const end = new Date(rangeEnd);
  const startYear = Number.isFinite(start.getTime()) ? start.getFullYear() : new Date().getFullYear();
  const endYear = Number.isFinite(end.getTime()) ? end.getFullYear() : startYear;
  const holidays = [];

  for (let year = startYear; year <= endYear; year += 1) {
    holidays.push(...nationalHolidaysForYear(year));
  }

  for (const holiday of manualHolidays) {
    const storedDate = agendaDateKey(holiday.date);
    if (!storedDate) continue;
    if (holiday.recurs_annually === false) {
      holidays.push({ ...holiday, date: storedDate, source: "manual", color: holiday.color || "#7c3aed" });
      continue;
    }
    const monthDay = storedDate.slice(5);
    for (let year = startYear; year <= endYear; year += 1) {
      holidays.push({ ...holiday, id: `${holiday.id}:${year}`, source_id: holiday.id, date: `${year}-${monthDay}`, source: "manual", color: holiday.color || "#7c3aed" });
    }
  }

  return holidays.sort((left, right) => left.date.localeCompare(right.date) || left.name.localeCompare(right.name));
}

export function holidaysForDate(holidays = [], value) {
  const key = agendaDateKey(value);
  return key ? holidays.filter((holiday) => holiday.date === key) : [];
}

export function holidayTypeLabel(type) {
  return TYPE_LABELS[type] || "Feriado";
}

export function holidayScopeLabel(holiday) {
  if (holiday.holiday_type === "state") return holiday.state_code ? `Estadual · ${holiday.state_code}` : "Estadual";
  if (holiday.holiday_type === "municipal") return ["Municipal", holiday.city, holiday.state_code].filter(Boolean).join(" · ");
  return "Nacional";
}

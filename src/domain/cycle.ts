export type Day = `${number}-${number}-${number}`;
export interface PeriodRecord {
  id: string;
  startDate: Day;
  endDate: Day | null;
  createdAt: string;
  updatedAt: string;
}
export interface IntimacyRecord {
  id: string;
  date: Day;
  createdAt: string;
  updatedAt: string;
}
export interface UserProfile {
  id: 'owner';
  name: string;
  address: string;
  greeting: string;
  createdAt: string;
  updatedAt: string;
}
export interface UserSettings {
  id: 'owner';
  theme: 'dark' | 'light';
  animationsEnabled: boolean;
  initialCycleLength: number | null;
  initialPeriodLength: number | null;
  irregularOrUnknownCycle: boolean;
  remindersEnabled: boolean;
  reminderDaysBefore: number;
  onboardingCompleted: boolean;
  createdAt: string;
  updatedAt: string;
}
export interface ReminderState {
  id: string;
  reminderKey: string;
  dismissedAt: string | null;
  lastShownAt: string | null;
}
const dayMs = 86400000;
export function toNumber(day: Day): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!m) throw Error('Некорректная дата');
  const y = +m[1],
    mo = +m[2],
    d = +m[3];
  const value = Date.UTC(y, mo - 1, d);
  const date = new Date(value);
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d)
    throw Error('Некорректная дата');
  return value / dayMs;
}
export function fromNumber(n: number): Day {
  return new Date(n * dayMs).toISOString().slice(0, 10) as Day;
}
export const addDays = (day: Day, n: number) => fromNumber(toNumber(day) + n);
export const daysBetween = (a: Day, b: Day) => toNumber(b) - toNumber(a);
export const today = (): Day => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` as Day;
};
export const formatDay = (day: Day) =>
  new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(toNumber(day) * dayMs));
export const median = (values: number[]): number | null => {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  return (s[Math.floor((s.length - 1) / 2)] + s[Math.floor(s.length / 2)]) / 2;
};
export const sorted = (records: PeriodRecord[]) =>
  [...records].sort((a, b) => a.startDate.localeCompare(b.startDate));
export function validatePeriod(candidate: PeriodRecord, records: PeriodRecord[], current = today()): void {
  toNumber(candidate.startDate);
  if (candidate.startDate > current) throw Error('Будущую дату записать нельзя');
  if (candidate.endDate) {
    toNumber(candidate.endDate);
    if (candidate.endDate < candidate.startDate) throw Error('Окончание раньше начала');
    if (candidate.endDate > current) throw Error('Будущую дату записать нельзя');
  }
  for (const r of records) {
    if (r.id === candidate.id) continue;
    if (r.startDate === candidate.startDate) throw Error('Запись с этой датой начала уже есть');
    if (
      (candidate.endDate ?? candidate.startDate) >= r.startDate &&
      (r.endDate ?? r.startDate) >= candidate.startDate
    )
      throw Error('Периоды менструации пересекаются');
  }
}
export const cycleLengths = (records: PeriodRecord[]) => {
  const s = sorted(records);
  return s.slice(1).map((r, i) => daysBetween(s[i].startDate, r.startDate));
};
export const periodLengths = (records: PeriodRecord[]) =>
  sorted(records)
    .filter((r) => r.endDate)
    .map((r) => daysBetween(r.startDate, r.endDate!) + 1);
export interface Prediction {
  cycleLength: number | null;
  periodLength: number | null;
  nextStart: Day | null;
  range: [Day, Day] | null;
  ovulation: Day | null;
  fertile: [Day, Day] | null;
  uncertain: boolean;
  overdue: boolean;
  source: 'history' | 'manual' | 'none';
  lastStart: Day | null;
}
export const UNCERTAIN_SPREAD_DAYS = 7;
const validEstimate = (value: number | null, maximum: number) =>
  value !== null && Number.isInteger(value) && value >= 1 && value <= maximum ? value : null;
export function predict(
  records: PeriodRecord[],
  settings: Pick<UserSettings, 'initialCycleLength' | 'initialPeriodLength' | 'irregularOrUnknownCycle'>,
  current = today(),
): Prediction {
  const s = sorted(records),
    last = s.at(-1),
    lengths = cycleLengths(s).slice(-6),
    periods = periodLengths(s).slice(-6);
  const cycleLength = lengths.length
    ? Math.round(median(lengths)!)
    : settings.irregularOrUnknownCycle
      ? null
      : validEstimate(settings.initialCycleLength, 120);
  const periodLength = periods.length
    ? Math.round(median(periods)!)
    : validEstimate(settings.initialPeriodLength, 60);
  const nextStart = last && cycleLength ? addDays(last.startDate, cycleLength) : null;
  const spread = lengths.length >= 2 ? Math.max(...lengths) - Math.min(...lengths) : 0;
  const uncertain =
    lengths.length < 2 || spread >= UNCERTAIN_SPREAD_DAYS || !!settings.irregularOrUnknownCycle;
  const overdue = !!nextStart && nextStart < current;
  const range =
    last && lengths.length >= 2
      ? ([addDays(last.startDate, Math.min(...lengths)), addDays(last.startDate, Math.max(...lengths))] as [
          Day,
          Day,
        ])
      : null;
  const ovulation = nextStart && !uncertain && !overdue ? addDays(nextStart, -14) : null;
  return {
    cycleLength: cycleLength ?? null,
    periodLength: periodLength ?? null,
    nextStart,
    range,
    ovulation,
    fertile: ovulation ? [addDays(ovulation, -5), addDays(ovulation, 1)] : null,
    uncertain,
    overdue,
    source: lengths.length ? 'history' : cycleLength ? 'manual' : 'none',
    lastStart: last?.startDate ?? null,
  };
}
export function actualPeriod(day: Day, records: PeriodRecord[]): PeriodRecord | undefined {
  const s = sorted(records);
  return s.find(
    (r, i) => r.startDate <= day && (r.endDate ?? (i === s.length - 1 ? today() : r.startDate)) >= day,
  );
}
export function phase(day: Day, records: PeriodRecord[], p: Prediction): string {
  if (actualPeriod(day, records)) return 'Менструальная';
  if (!p.lastStart || day < p.lastStart || !p.nextStart || p.uncertain || p.overdue) return 'Неизвестна';
  if (p.fertile && day >= p.fertile[0] && day <= p.fertile[1]) return 'Предполагаемый овуляторный период';
  if (day < p.fertile![0]) return 'Предполагаемая фолликулярная';
  return 'Предполагаемая лютеиновая';
}
export const average = (values: number[]) =>
  values.length ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10 : null;

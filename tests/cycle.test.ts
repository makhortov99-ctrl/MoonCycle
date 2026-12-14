import { describe, it, expect } from 'vitest';
import {
  addDays,
  daysBetween,
  median,
  cycleLengths,
  periodLengths,
  predict,
  validatePeriod,
  actualPeriod,
  phase,
  type PeriodRecord,
  type UserSettings,
  type Day,
} from '../src/domain/cycle';
const settings = {
  initialCycleLength: 28,
  initialPeriodLength: 5,
  irregularOrUnknownCycle: false,
} as UserSettings;
const record = (startDate: Day, endDate: Day | null = null, id = startDate): PeriodRecord => ({
  id,
  startDate,
  endDate,
  createdAt: '',
  updatedAt: '',
});
describe('calendar arithmetic', () => {
  it('uses calendar days across leap years and year boundaries', () => {
    expect(daysBetween('2024-02-28', '2024-03-01')).toBe(2);
    expect(addDays('2025-12-31', 1)).toBe('2026-01-01');
    expect(periodLengths([record('2024-02-28', '2024-03-01')])).toEqual([3]);
  });
  it('counts calendar dates across daylight-saving changes without clock offsets', () => {
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2);
    expect(daysBetween('2026-10-24', '2026-10-26')).toBe(2);
  });
  it('rejects impossible dates and future events', () => {
    expect(() => daysBetween('2025-02-29', '2025-03-01')).toThrow();
    expect(() => validatePeriod(record('2026-12-15'), [], '2026-12-14')).toThrow();
  });
  it('rejects duplicate and overlapping records, allows unknown ends', () => {
    const old = record('2026-01-01', null);
    expect(() => validatePeriod(record('2026-01-01', null, 'another'), [old], '2026-12-14')).toThrow();
    expect(() =>
      validatePeriod(record('2026-01-04', '2026-01-07'), [record('2026-01-06', '2026-01-09')], '2026-12-14'),
    ).toThrow();
    expect(() => validatePeriod(record('2026-02-01'), [old], '2026-12-14')).not.toThrow();
  });
});
describe('prediction', () => {
  it('does not invent observations', () => {
    expect(predict([], settings, '2026-12-14').nextStart).toBeNull();
    expect(cycleLengths([])).toEqual([]);
  });
  it('uses manual estimate with one start', () => {
    const p = predict([record('2026-01-01')], settings, '2026-01-10');
    expect(p.nextStart).toBe('2026-01-29');
    expect(p.source).toBe('manual');
    expect(p.uncertain).toBe(true);
  });
  it('uses median of actual cycles and recomputes after edits', () => {
    const records = [record('2026-01-01'), record('2026-01-29'), record('2026-02-28'), record('2026-03-27')];
    expect(cycleLengths(records)).toEqual([28, 30, 27]);
    expect(median([28, 30, 27])).toBe(28);
    expect(predict(records, settings, '2026-04-01').nextStart).toBe('2026-04-24');
    expect(predict(records.slice(0, 3), settings, '2026-03-01').nextStart).toBe('2026-03-29');
  });
  it('keeps the current cycle open when forecast passes', () => {
    const p = predict([record('2026-01-01')], settings, '2026-02-15');
    expect(p.overdue).toBe(true);
    expect(p.lastStart).toBe('2026-01-01');
    expect(p.ovulation).toBeNull();
  });
  it('suppresses ovulation when cycle lengths vary widely', () => {
    const p = predict(
      [record('2026-01-01'), record('2026-01-25'), record('2026-03-06')],
      settings,
      '2026-03-10',
    );
    expect(p.uncertain).toBe(true);
    expect(p.ovulation).toBeNull();
    expect(p.range).toEqual(['2026-03-30', '2026-04-15']);
  });
  it('prioritizes actual bleeding and does not extend old unknown records', () => {
    const records = [record('2026-01-01'), record('2026-02-01')];
    expect(actualPeriod('2026-01-20', records)).toBeUndefined();
    expect(phase('2026-02-01', records, predict(records, settings, '2026-02-01'))).toBe('Менструальная');
  });
});

import Dexie, { type Table } from 'dexie';
import type {
  UserProfile,
  UserSettings,
  PeriodRecord,
  IntimacyRecord,
  ReminderState,
  Day,
} from '../domain/cycle';
import { today, toNumber, validatePeriod } from '../domain/cycle';
export class MoonDatabase extends Dexie {
  profiles!: Table<UserProfile, string>;
  settings!: Table<UserSettings, string>;
  periods!: Table<PeriodRecord, string>;
  intimacy!: Table<IntimacyRecord, string>;
  reminders!: Table<ReminderState, string>;
  constructor() {
    super('MoonCycle');
    this.version(1).stores({
      profiles: 'id',
      settings: 'id',
      periods: 'id,&startDate',
      intimacy: 'id,&date',
      reminders: 'id,&reminderKey',
    });
  }
}
export const db = new MoonDatabase();
export const stamp = () => new Date().toISOString();
export async function savePeriod(startDate: Day, endDate: Day | null, id?: string) {
  await db.transaction('rw', db.periods, async () => {
    const existing = await db.periods.toArray(),
      old = id ? existing.find((r) => r.id === id) : undefined;
    const record: PeriodRecord = {
      id: id ?? crypto.randomUUID(),
      startDate,
      endDate,
      createdAt: old?.createdAt ?? stamp(),
      updatedAt: stamp(),
    };
    validatePeriod(record, existing);
    await db.periods.put(record);
  });
}
export async function toggleIntimacy(date: Day) {
  toNumber(date);
  if (date > today()) throw Error('Будущую дату записать нельзя');
  await db.transaction('rw', db.intimacy, async () => {
    const old = await db.intimacy.where('date').equals(date).first();
    if (old) await db.intimacy.delete(old.id);
    else await db.intimacy.add({ id: crypto.randomUUID(), date, createdAt: stamp(), updatedAt: stamp() });
  });
}
export async function moveIntimacy(from: Day, to: Day) {
  toNumber(to);
  if (to > today()) throw Error('Будущую дату записать нельзя');
  await db.transaction('rw', db.intimacy, async () => {
    const existing = await db.intimacy.where('date').equals(from).first();
    if (!existing) throw Error('Отметка не найдена');
    if (from !== to && (await db.intimacy.where('date').equals(to).count()))
      throw Error('На новую дату отметка уже есть');
    await db.intimacy.put({ ...existing, date: to, updatedAt: stamp() });
  });
}
export async function clearData() {
  await db.transaction('rw', db.profiles, db.settings, db.periods, db.intimacy, db.reminders, async () => {
    await Promise.all([
      db.profiles.clear(),
      db.settings.clear(),
      db.periods.clear(),
      db.intimacy.clear(),
      db.reminders.clear(),
    ]);
  });
}

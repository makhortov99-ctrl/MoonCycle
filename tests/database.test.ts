import 'fake-indexeddb/auto';
import { beforeEach, describe, it, expect } from 'vitest';
import { MoonDatabase, moveIntimacy } from '../src/database/db';
describe('IndexedDB schema', () => {
  let db: MoonDatabase;
  beforeEach(async () => {
    db = new MoonDatabase();
    await db.open();
    await db.profiles.clear();
    await db.settings.clear();
    await db.periods.clear();
    await db.intimacy.clear();
    await db.reminders.clear();
  });
  it('persists records through reopen and enforces unique dates', async () => {
    await db.periods.add({ id: 'a', startDate: '2026-01-01', endDate: null, createdAt: '', updatedAt: '' });
    await expect(
      db.periods.add({ id: 'b', startDate: '2026-01-01', endDate: null, createdAt: '', updatedAt: '' }),
    ).rejects.toThrow();
    db.close();
    db = new MoonDatabase();
    await db.open();
    expect((await db.periods.toArray()).length).toBe(1);
  });
  it('clears all personal tables in one transaction', async () => {
    await db.settings.add({
      id: 'owner',
      theme: 'dark',
      animationsEnabled: true,
      initialCycleLength: null,
      initialPeriodLength: null,
      irregularOrUnknownCycle: true,
      remindersEnabled: false,
      reminderDaysBefore: 2,
      onboardingCompleted: true,
      createdAt: '',
      updatedAt: '',
    });
    await db.transaction('rw', db.profiles, db.settings, db.periods, db.intimacy, db.reminders, async () => {
      await Promise.all([
        db.profiles.clear(),
        db.settings.clear(),
        db.periods.clear(),
        db.intimacy.clear(),
        db.reminders.clear(),
      ]);
    });
    expect(await db.settings.count()).toBe(0);
  });
  it('moves an intimacy mark without creating a duplicate event', async () => {
    await db.intimacy.add({ id: 'a', date: '2026-01-01', createdAt: '', updatedAt: '' });
    await moveIntimacy('2026-01-01', '2026-01-02');
    expect(await db.intimacy.where('date').equals('2026-01-01').count()).toBe(0);
    expect(await db.intimacy.where('date').equals('2026-01-02').count()).toBe(1);
  });
});

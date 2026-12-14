import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { AnimatePresence, motion } from 'motion/react';
import { AreaChart, Area, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import {
  Moon,
  Settings as SettingsIcon,
  House,
  CalendarDays,
  ChartNoAxesCombined,
  ChevronLeft,
  ChevronRight,
  Heart,
  Plus,
  Check,
  Trash2,
  Pencil,
  X,
  Sun,
  ArrowLeft,
  RotateCcw,
} from 'lucide-react';
import { db, savePeriod, toggleIntimacy, moveIntimacy, clearData, stamp } from '../database/db';
import {
  type Day,
  type PeriodRecord,
  type UserSettings,
  type UserProfile,
  today,
  addDays,
  daysBetween,
  formatDay,
  cycleLengths,
  periodLengths,
  predict,
  phase,
  actualPeriod,
  average,
  sorted,
} from '../domain/cycle';

type Tab = 'home' | 'calendar' | 'analytics' | 'settings';
const defaultSettings = (): UserSettings => ({
  id: 'owner',
  theme: 'dark',
  animationsEnabled: true,
  initialCycleLength: 28,
  initialPeriodLength: 5,
  irregularOrUnknownCycle: false,
  remindersEnabled: false,
  reminderDaysBefore: 2,
  onboardingCompleted: false,
  createdAt: stamp(),
  updatedAt: stamp(),
});
const defaultProfile = (): UserProfile => ({
  id: 'owner',
  name: '',
  address: '',
  greeting: 'Привет!',
  createdAt: stamp(),
  updatedAt: stamp(),
});
const short = (d: Day | null) => (d ? formatDay(d) : 'Нет данных');
function Logo({ large = false }: { large?: boolean }) {
  return (
    <span className={'logo ' + (large ? 'logo-large' : '')}>
      <span className="logo-mark">
        <Moon size={large ? 38 : 25} strokeWidth={1.7} />
        <i>✦</i>
      </span>
      <span>MoonCycle</span>
    </span>
  );
}
function Button({
  children,
  onClick,
  secondary = false,
  disabled = false,
  className = '',
}: {
  children: React.ReactNode;
  onClick: () => void;
  secondary?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      disabled={disabled}
      onClick={onClick}
      className={'button ' + (secondary ? 'secondary ' : '') + className}
    >
      {children}
    </button>
  );
}
function CycleRing({
  records,
  prediction,
  current,
}: {
  records: PeriodRecord[];
  prediction: ReturnType<typeof predict>;
  current: Day;
}) {
  const n = prediction.lastStart ? daysBetween(prediction.lastStart, current) + 1 : null;
  const total = Math.max(prediction.cycleLength ?? n ?? 1, n ?? 0, 1);
  const radius = 116,
    c = 2 * Math.PI * radius;
  const points = prediction.lastStart
    ? Array.from({ length: total }, (_, i) => {
        const day = addDays(prediction.lastStart!, i);
        return {
          day,
          i,
          actual: !!actualPeriod(day, records),
          future:
            prediction.nextStart &&
            prediction.periodLength &&
            day >= prediction.nextStart &&
            day < addDays(prediction.nextStart, prediction.periodLength),
          fertile: prediction.fertile && day >= prediction.fertile[0] && day <= prediction.fertile[1],
          ovulation: day === prediction.ovulation,
        };
      })
    : [];
  return (
    <div className="ring-wrap">
      <svg
        className="ring"
        viewBox="0 0 300 300"
        role="img"
        aria-label={
          n ? `День цикла ${n}. ${phase(current, records, prediction)}` : 'Нет зарегистрированного цикла'
        }
      >
        <circle cx="150" cy="150" r={radius} fill="none" stroke="var(--ring-track)" strokeWidth="15" />
        {points.map(({ day, i, actual, future, fertile, ovulation }) => {
          const color = actual
            ? 'var(--period)'
            : future
              ? 'var(--prediction)'
              : ovulation
                ? 'var(--gold)'
                : fertile
                  ? 'var(--lavender)'
                  : 'var(--ring-base)';
          return (
            <circle
              key={day}
              cx="150"
              cy="150"
              r={radius}
              fill="none"
              stroke={color}
              strokeWidth={actual ? 17 : 13}
              strokeDasharray={`${Math.max(c / total - 2, 1)} ${c}`}
              strokeDashoffset={(-i * c) / total}
              transform="rotate(-90 150 150)"
              opacity={future ? 0.72 : 1}
            />
          );
        })}
        {n && <circle cx="150" cy="34" r="0" />}
        {n && (
          <circle
            cx={150 + radius * Math.sin(((n - 1) * 2 * Math.PI) / total)}
            cy={150 - radius * Math.cos(((n - 1) * 2 * Math.PI) / total)}
            r="8"
            fill="var(--text)"
            stroke="var(--background)"
            strokeWidth="4"
          />
        )}
      </svg>
      <div className="ring-center">
        <span className="ring-moon">☾</span>
        <b>{n ? `${n}-й день` : '—'}</b>
        <small>{phase(current, records, prediction)}</small>
      </div>
    </div>
  );
}
function Onboarding({
  finish,
}: {
  finish: (profile: UserProfile, settings: UserSettings, start: Day | null, end: Day | null) => Promise<void>;
}) {
  const [step, setStep] = useState(0),
    [p, setP] = useState(defaultProfile),
    [s, setS] = useState(defaultSettings),
    [start, setStart] = useState<Day | null>(null),
    [end, setEnd] = useState<Day | null>(null),
    [error, setError] = useState('');
  const next = async () => {
    setError('');
    if (step < 5) {
      setStep(step + 1);
      return;
    }
    try {
      await finish(p, s, start, end);
    } catch {
      setError('Не удалось сохранить настройку. Проверь даты и попробуй снова.');
    }
  };
  return (
    <main className={'onboarding theme-' + s.theme}>
      <div className="stars" />
      <div className="onboard-card">
        <div className="step-top">
          <Logo />
          <span>{step + 1} / 6</span>
        </div>
        <div className="progress">
          <span style={{ width: `${((step + 1) / 6) * 100}%` }} />
        </div>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={step}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: s.animationsEnabled ? 0.2 : 0 }}
            className="step-body"
          >
            {step === 0 && (
              <>
                <div className="hero-moon">☾</div>
                <p className="eyebrow">ТВОЁ ЛИЧНОЕ ПРОСТРАНСТВО</p>
                <h1>Следуй своему ритму</h1>
                <p>
                  Записывай цикл, смотри календарь и замечай закономерности. Всё остаётся на твоём устройстве.
                </p>
                <div className="soft-note">Без аккаунта, подписки и рекламы.</div>
              </>
            )}
            {step === 1 && (
              <>
                <p className="eyebrow">ШАГ 01 · ПЕРСОНАЛИЗАЦИЯ</p>
                <h1>Как к тебе обращаться?</h1>
                <p>Все поля можно оставить пустыми.</p>
                <label>
                  Имя или псевдоним
                  <input
                    value={p.name}
                    maxLength={40}
                    onChange={(e) => setP({ ...p, name: e.target.value })}
                    placeholder="Например, Луна"
                  />
                </label>
                <label>
                  Обращение
                  <input
                    value={p.address}
                    maxLength={40}
                    onChange={(e) => setP({ ...p, address: e.target.value })}
                    placeholder="Например, солнышко"
                  />
                </label>
                <label>
                  Приветствие
                  <input
                    value={p.greeting}
                    maxLength={80}
                    onChange={(e) => setP({ ...p, greeting: e.target.value })}
                    placeholder="Привет!"
                  />
                </label>
              </>
            )}
            {step === 2 && (
              <>
                <p className="eyebrow">ШАГ 02 · ЦИКЛ</p>
                <h1>Начнём с того, что известно</h1>
                <p>Ориентиры можно изменить позже. Они не считаются фактическими наблюдениями.</p>
                <label>
                  Начало последних месячных
                  <input
                    type="date"
                    max={today()}
                    value={start ?? ''}
                    onChange={(e) => setStart((e.target.value as Day) || null)}
                  />
                </label>
                <label>
                  Окончание, если известно
                  <input
                    type="date"
                    max={today()}
                    value={end ?? ''}
                    onChange={(e) => setEnd((e.target.value as Day) || null)}
                  />
                </label>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={s.irregularOrUnknownCycle}
                    onChange={(e) =>
                      setS({
                        ...s,
                        irregularOrUnknownCycle: e.target.checked,
                        initialCycleLength: e.target.checked ? null : 28,
                      })
                    }
                  />{' '}
                  Длительность цикла неизвестна или нерегулярна
                </label>
                {!s.irregularOrUnknownCycle && (
                  <label>
                    Ориентир цикла, дней
                    <input
                      type="number"
                      min="1"
                      max="120"
                      value={s.initialCycleLength ?? ''}
                      onChange={(e) =>
                        setS({ ...s, initialCycleLength: e.target.value ? +e.target.value : null })
                      }
                    />
                  </label>
                )}
                <label>
                  Ориентир менструации, дней
                  <input
                    type="number"
                    min="1"
                    max="60"
                    value={s.initialPeriodLength ?? ''}
                    onChange={(e) =>
                      setS({ ...s, initialPeriodLength: e.target.value ? +e.target.value : null })
                    }
                  />
                </label>
              </>
            )}
            {step === 3 && (
              <>
                <p className="eyebrow">ШАГ 03 · ОФОРМЛЕНИЕ</p>
                <h1>Выбери настроение</h1>
                <p>Тему можно сменить в настройках.</p>
                <div className="theme-picks">
                  <button
                    className={'theme-pick dark-pick ' + (s.theme === 'dark' ? 'chosen' : '')}
                    onClick={() => setS({ ...s, theme: 'dark' })}
                  >
                    <Moon /> Лунная ночь {s.theme === 'dark' && <Check />}
                  </button>
                  <button
                    className={'theme-pick light-pick ' + (s.theme === 'light' ? 'chosen' : '')}
                    onClick={() => setS({ ...s, theme: 'light' })}
                  >
                    <Sun /> Светлый день {s.theme === 'light' && <Check />}
                  </button>
                </div>
              </>
            )}
            {step === 4 && (
              <>
                <p className="eyebrow">ШАГ 04 · НАПОМИНАНИЯ</p>
                <h1>Мягкое напоминание</h1>
                <p>
                  MoonCycle покажет подсказку при открытии приложения незадолго до предполагаемой даты. При
                  закрытом приложении уведомления не приходят.
                </p>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={s.remindersEnabled}
                    onChange={(e) => setS({ ...s, remindersEnabled: e.target.checked })}
                  />{' '}
                  Включить напоминание внутри приложения
                </label>
                {s.remindersEnabled && (
                  <label>
                    За сколько дней до прогноза
                    <input
                      type="number"
                      min="0"
                      max="14"
                      value={s.reminderDaysBefore}
                      onChange={(e) => setS({ ...s, reminderDaysBefore: +e.target.value })}
                    />
                  </label>
                )}
              </>
            )}
            {step === 5 && (
              <>
                <p className="eyebrow">ШАГ 05 · ПРИВАТНОСТЬ</p>
                <h1>Только твоё пространство</h1>
                <div className="privacy-list">
                  <p>
                    Записи остаются на этом устройстве и не отправляются на сервер. Рекламных трекеров нет.
                  </p>
                  <p>
                    Резервного копирования пока нет. Удаление приложения, очистка хранилища или потеря
                    устройства могут удалить историю.
                  </p>
                  <p>
                    Прогнозы приблизительны. Приложение не предназначено для контрацепции или диагностики.
                    Доступ к данным зависит от защиты устройства.
                  </p>
                </div>
              </>
            )}
          </motion.div>
        </AnimatePresence>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <div className="onboard-actions">
          {step > 0 && (
            <Button secondary onClick={() => setStep(step - 1)}>
              <ArrowLeft size={18} /> Назад
            </Button>
          )}
          <Button onClick={next}>
            {step === 0 ? 'Начать' : step === 5 ? 'Открыть MoonCycle' : 'Продолжить'}{' '}
            <ChevronRight size={18} />
          </Button>
        </div>
      </div>
    </main>
  );
}
function PeriodDialog({ record, day, close }: { record?: PeriodRecord; day: Day; close: () => void }) {
  const [start, setStart] = useState<Day>(record?.startDate ?? day),
    [end, setEnd] = useState<Day | null>(record?.endDate ?? null),
    [error, setError] = useState('');
  const save = async () => {
    try {
      await savePeriod(start, end, record?.id);
      close();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось сохранить запись');
    }
  };
  return (
    <div
      className="overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div role="dialog" aria-modal="true" aria-label="Запись менструации" className="dialog">
        <button className="icon-button close" onClick={close} aria-label="Закрыть">
          <X />
        </button>
        <p className="eyebrow">ЗАПИСЬ ЦИКЛА</p>
        <h2>{record ? 'Изменить запись' : 'Отметить менструацию'}</h2>
        <label>
          Начало
          <input type="date" max={today()} value={start} onChange={(e) => setStart(e.target.value as Day)} />
        </label>
        <label>
          Окончание, если известно
          <input
            type="date"
            min={start}
            max={today()}
            value={end ?? ''}
            onChange={(e) => setEnd((e.target.value as Day) || null)}
          />
        </label>
        <p className="muted">
          Если менструация продолжается или дата окончания неизвестна, оставь поле пустым.
        </p>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <Button onClick={save}>Сохранить</Button>
        {record && (
          <Button
            secondary
            className="danger"
            onClick={async () => {
              if (confirm('Удалить эту запись менструации?')) {
                await db.periods.delete(record.id);
                close();
              }
            }}
          >
            <Trash2 size={17} /> Удалить запись
          </Button>
        )}
      </div>
    </div>
  );
}
function Calendar({
  records,
  intimacy,
  prediction,
  edit,
  editIntimacy,
}: {
  records: PeriodRecord[];
  intimacy: Day[];
  prediction: ReturnType<typeof predict>;
  edit: (day: Day, record?: PeriodRecord) => void;
  editIntimacy: (day: Day) => void;
}) {
  const current = today();
  const [month, setMonth] = useState(current.slice(0, 7)),
    [selected, setSelected] = useState<Day>(current);
  const first = `${month}-01` as Day;
  const offset = (new Date(first + 'T12:00:00').getDay() + 6) % 7;
  const days = Array.from({ length: 42 }, (_, i) => addDays(first, i - offset));
  const changeMonth = (n: number) => {
    const d = new Date(+month.slice(0, 4), +month.slice(5) - 1 + n, 1);
    setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  };
  const active = records.find((r) => r.startDate === selected || r.endDate === selected);
  const selectedPeriod = actualPeriod(selected, records);
  const isPredicted =
    prediction.nextStart &&
    prediction.periodLength &&
    selected >= prediction.nextStart &&
    selected < addDays(prediction.nextStart, prediction.periodLength);
  const touch = useState<number | null>(null);
  return (
    <section>
      <div className="section-heading">
        <div>
          <p className="eyebrow">ТВОЯ ИСТОРИЯ</p>
          <h1>Календарь</h1>
        </div>
        <Button
          secondary
          onClick={() => {
            setMonth(current.slice(0, 7));
            setSelected(current);
          }}
        >
          Сегодня
        </Button>
      </div>
      <div
        className="card calendar-card"
        onTouchStart={(e) => touch[1](e.touches[0].clientX)}
        onTouchEnd={(e) => {
          if (touch[0] != null) {
            const delta = e.changedTouches[0].clientX - touch[0];
            if (Math.abs(delta) > 65) changeMonth(delta > 0 ? -1 : 1);
            touch[1](null);
          }
        }}
      >
        <div className="month-row">
          <button className="icon-button" onClick={() => changeMonth(-1)} aria-label="Предыдущий месяц">
            <ChevronLeft />
          </button>
          <h2>
            {new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric' }).format(
              new Date(first + 'T12:00:00'),
            )}
          </h2>
          <button className="icon-button" onClick={() => changeMonth(1)} aria-label="Следующий месяц">
            <ChevronRight />
          </button>
        </div>
        <div className="calendar-grid weekdays">
          {['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map((x) => (
            <span key={x}>{x}</span>
          ))}
        </div>
        <div className="calendar-grid">
          {days.map((day) => {
            const actual = !!actualPeriod(day, records),
              future =
                prediction.nextStart &&
                prediction.periodLength &&
                day >= prediction.nextStart &&
                day < addDays(prediction.nextStart, prediction.periodLength),
              fertile = prediction.fertile && day >= prediction.fertile[0] && day <= prediction.fertile[1],
              ovulation = day === prediction.ovulation;
            return (
              <button
                key={day}
                aria-label={`${formatDay(day)}${actual ? ', менструация' : ''}${intimacy.includes(day) ? ', близость' : ''}`}
                aria-pressed={day === selected}
                onClick={() => setSelected(day)}
                className={`calendar-day ${day.slice(0, 7) === month ? '' : 'outside'} ${day === selected ? 'selected' : ''} ${day === current ? 'current' : ''} ${actual ? 'actual' : ''} ${future ? 'predicted' : ''} ${fertile ? 'fertile' : ''} ${ovulation ? 'ovulation' : ''}`}
              >
                <span>{+day.slice(8)}</span>
                <span className="day-symbols">
                  {actual ? '●' : future ? '◌' : ovulation ? '✦' : fertile ? '·' : ''}
                  {intimacy.includes(day) ? '♥' : ''}
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <div className="legend">
        <span>● Менструация</span>
        <span>◌ Прогноз</span>
        <span>✦ Овуляция*</span>
        <span>♥ Близость</span>
      </div>
      <div className="card selected-card">
        <p className="eyebrow">ВЫБРАННЫЙ ДЕНЬ</p>
        <h2>{formatDay(selected)}</h2>
        <p>
          {selectedPeriod
            ? 'Фактическая менструация'
            : isPredicted
              ? 'Предполагаемая менструация'
              : prediction.fertile && selected >= prediction.fertile[0] && selected <= prediction.fertile[1]
                ? 'Предполагаемое фертильное окно'
                : 'Записей менструации нет'}
        </p>
        {intimacy.includes(selected) && (
          <p>
            <Heart size={16} /> Отметка близости
          </p>
        )}
        <div className="action-grid">
          <Button
            secondary
            disabled={selected > current}
            onClick={() => edit(selected, active ?? selectedPeriod)}
          >
            <Plus size={17} /> {selectedPeriod ? 'Изменить запись' : 'Отметить начало'}
          </Button>
          {selectedPeriod && !selectedPeriod.endDate && (
            <Button
              secondary
              disabled={selected > current}
              onClick={async () => {
                try {
                  await savePeriod(selectedPeriod.startDate, selected, selectedPeriod.id);
                } catch {
                  alert('Не удалось отметить окончание');
                }
              }}
            >
              <Check size={17} /> Отметить окончание
            </Button>
          )}
          <Button
            secondary
            disabled={selected > current}
            onClick={async () => {
              try {
                await toggleIntimacy(selected);
              } catch {
                alert('Не удалось сохранить отметку');
              }
            }}
          >
            <Heart size={17} /> {intimacy.includes(selected) ? 'Убрать близость' : 'Отметить близость'}
          </Button>
          {intimacy.includes(selected) && (
            <Button secondary onClick={() => editIntimacy(selected)}>
              <Pencil size={17} /> Изменить дату близости
            </Button>
          )}
        </div>
      </div>
      <p className="footnote">* Календарная оценка, не подтверждение овуляции.</p>
    </section>
  );
}
function Analytics({
  records,
  prediction,
  edit,
}: {
  records: PeriodRecord[];
  prediction: ReturnType<typeof predict>;
  edit: (day: Day, record?: PeriodRecord) => void;
}) {
  const lengths = cycleLengths(records),
    periods = periodLengths(records),
    s = sorted(records),
    cycleData = lengths.map((n, i) => ({ name: String(i + 1), days: n })),
    periodData = periods.map((n, i) => ({ name: String(i + 1), days: n }));
  return (
    <section>
      <div className="section-heading">
        <div>
          <p className="eyebrow">ЗАМЕЧАЙ ЗАКОНОМЕРНОСТИ</p>
          <h1>Аналитика</h1>
        </div>
      </div>
      <div className="stat-grid">
        <div className="card stat">
          <span>Средний цикл</span>
          <b>{average(lengths) ?? '—'}</b>
          <small>дней</small>
        </div>
        <div className="card stat">
          <span>Средняя менструация</span>
          <b>{average(periods) ?? '—'}</b>
          <small>дней</small>
        </div>
        <div className="card stat">
          <span>Завершённых циклов</span>
          <b>{lengths.length}</b>
        </div>
        <div className="card stat">
          <span>Текущий цикл</span>
          <b>{prediction.lastStart ? daysBetween(prediction.lastStart, today()) + 1 : '—'}</b>
          <small>дней</small>
        </div>
      </div>
      {lengths.length > 0 ? (
        <>
          <div className="card">
            <h2>Продолжительность циклов</h2>
            <p className="muted">
              От {Math.min(...lengths)} до {Math.max(...lengths)} дней · диапазон{' '}
              {Math.max(...lengths) - Math.min(...lengths)} дней
            </p>
            <div className="chart">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={cycleData}>
                  <XAxis dataKey="name" stroke="var(--muted)" />
                  <YAxis stroke="var(--muted)" width={30} />
                  <Tooltip />
                  <Bar dataKey="days" fill="#a68add" radius={[7, 7, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="card">
            <h2>Изменение циклов</h2>
            <div className="chart">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={cycleData}>
                  <XAxis dataKey="name" stroke="var(--muted)" />
                  <YAxis stroke="var(--muted)" width={30} />
                  <Tooltip />
                  <Area dataKey="days" stroke="#b69aef" fill="#7656b544" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </>
      ) : (
        <div className="card empty">
          <Moon />
          <h2>История только начинается</h2>
          <p>После двух фактических начал появится статистика завершённого цикла.</p>
        </div>
      )}
      {periods.length > 0 && (
        <div className="card">
          <h2>Продолжительность менструаций</h2>
          <div className="chart">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={periodData}>
                <XAxis dataKey="name" stroke="var(--muted)" />
                <YAxis stroke="var(--muted)" width={30} />
                <Tooltip />
                <Bar dataKey="days" fill="#cf7eaa" radius={[7, 7, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
      <div className="card">
        <h2>История записей</h2>
        {s.length ? (
          s
            .slice()
            .reverse()
            .map((r, i) => (
              <button className="history-row" key={r.id} onClick={() => edit(r.startDate, r)}>
                <span>
                  <b>{formatDay(r.startDate)}</b>
                  <small>
                    {r.endDate
                      ? `Менструация ${daysBetween(r.startDate, r.endDate) + 1} дн.`
                      : 'Окончание не указано'}
                    {i > 0
                      ? ` · цикл до ${formatDay(addDays(s[s.length - i].startDate, -1))}, ${daysBetween(r.startDate, s[s.length - i].startDate)} дн.`
                      : ' · текущий цикл'}
                  </small>
                </span>
                <Pencil size={17} />
              </button>
            ))
        ) : (
          <p className="muted">Записей пока нет.</p>
        )}
      </div>
    </section>
  );
}
function Home({
  records,
  prediction,
  profile,
  settings,
  edit,
  markEnd,
  markIntimacy,
}: {
  records: PeriodRecord[];
  prediction: ReturnType<typeof predict>;
  profile: UserProfile;
  settings: UserSettings;
  edit: (day: Day, record?: PeriodRecord) => void;
  markEnd: () => void;
  markIntimacy: () => void;
}) {
  const current = today(),
    last = sorted(records).at(-1),
    ongoing = last && !last.endDate,
    remaining = prediction.nextStart ? daysBetween(current, prediction.nextStart) : null;
  return (
    <section>
      <p className="eyebrow">{formatDay(current).toUpperCase()}</p>
      <h1 className="greeting">
        {profile.greeting || 'Привет!'}
        {profile.address ? ` ${profile.address}` : profile.name ? ` ${profile.name}` : ''}
      </h1>
      <p className="subtitle">Твой цикл. Твой ритм. Твоё пространство.</p>
      <div className="hero-card card">
        <div className="glow" />
        <CycleRing records={records} prediction={prediction} current={current} />
        <div className="prediction-summary">
          {prediction.nextStart ? (
            <>
              <p>Следующая менструация предположительно</p>
              <h2>{short(prediction.nextStart)}</h2>
              <span>
                {prediction.overdue
                  ? 'Ожидаемая дата прошла. Проверь, все ли записи внесены.'
                  : remaining === 0
                    ? 'Предположительно сегодня'
                    : remaining! > 0
                      ? `Примерно через ${remaining} дн.`
                      : 'Ожидаемая дата прошла'}
              </span>
              {prediction.range && (
                <small>
                  Исторический диапазон: {short(prediction.range[0])} — {short(prediction.range[1])}
                </small>
              )}
              {prediction.uncertain && (
                <small>Данных пока мало или циклы различаются — прогноз особенно приблизителен.</small>
              )}
            </>
          ) : (
            <>
              <h2>Пока нет прогноза</h2>
              <p>Добавь начало менструации и ориентир длительности цикла.</p>
            </>
          )}
        </div>
      </div>
      <div className="quick-actions">
        <Button onClick={ongoing ? markEnd : () => edit(current)}>
          <Plus size={19} />
          {ongoing ? 'Отметить окончание месячных' : 'Отметить начало месячных'}
        </Button>
        <Button secondary onClick={markIntimacy}>
          <Heart size={18} /> Отметить близость
        </Button>
      </div>
      <div className="info-grid">
        <div className="card info">
          <span>✦ Предполагаемая овуляция</span>
          <b>{short(prediction.ovulation)}</b>
        </div>
        <div className="card info">
          <span>◌ Фертильное окно</span>
          <b>
            {prediction.fertile
              ? `${short(prediction.fertile[0])} — ${short(prediction.fertile[1])}`
              : 'Нет оценки'}
          </b>
        </div>
        <div className="card info">
          <span>☾ Текущая фаза</span>
          <b>{phase(current, records, prediction)}</b>
        </div>
        <div className="card info">
          <span>◷ Предыдущий цикл</span>
          <b>{cycleLengths(records).at(-1) ? `${cycleLengths(records).at(-1)} дней` : 'Нет данных'}</b>
        </div>
      </div>
      <p className="footnote">Календарные оценки не подходят для контрацепции и диагностики.</p>
      {settings.remindersEnabled &&
        prediction.nextStart &&
        !prediction.overdue &&
        remaining !== null &&
        remaining >= 0 &&
        remaining <= settings.reminderDaysBefore && <Reminder date={prediction.nextStart} />}
    </section>
  );
}
function Reminder({ date }: { date: Day }) {
  const key = `period-${date}`;
  const state = useLiveQuery(() => db.reminders.where('reminderKey').equals(key).first(), [key]);
  if (state?.dismissedAt) return null;
  return (
    <div className="card reminder">
      <Moon />
      <div>
        <b>Мягкое напоминание</b>
        <p>Предполагаемая менструация приближается. Ориентир — {short(date)}.</p>
      </div>
      <button
        className="icon-button"
        aria-label="Скрыть напоминание"
        onClick={() =>
          db.reminders.put({ id: key, reminderKey: key, dismissedAt: stamp(), lastShownAt: stamp() })
        }
      >
        <X />
      </button>
    </div>
  );
}
function SettingsPage({
  settings,
  profile,
  onBack,
}: {
  settings: UserSettings;
  profile: UserProfile;
  onBack: () => void;
}) {
  const [s, setS] = useState(settings),
    [p, setP] = useState(profile),
    [saved, setSaved] = useState(false);
  const save = async () => {
    try {
      await db.transaction('rw', db.profiles, db.settings, async () => {
        await db.profiles.put({ ...p, updatedAt: stamp() });
        await db.settings.put({ ...s, updatedAt: stamp() });
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch {
      alert('Не удалось сохранить настройки');
    }
  };
  return (
    <section>
      <div className="section-heading">
        <div>
          <p className="eyebrow">ТВОЁ ПРОСТРАНСТВО</p>
          <h1>Настройки</h1>
        </div>
        <button className="icon-button" onClick={onBack} aria-label="Назад">
          <X />
        </button>
      </div>
      <div className="card settings-card">
        <h2>Личное</h2>
        <label>
          Имя или псевдоним
          <input value={p.name} maxLength={40} onChange={(e) => setP({ ...p, name: e.target.value })} />
        </label>
        <label>
          Обращение
          <input value={p.address} maxLength={40} onChange={(e) => setP({ ...p, address: e.target.value })} />
        </label>
        <label>
          Приветствие
          <input
            value={p.greeting}
            maxLength={80}
            onChange={(e) => setP({ ...p, greeting: e.target.value })}
          />
        </label>
      </div>
      <div className="card settings-card">
        <h2>Оформление</h2>
        <div className="segmented">
          <button
            className={s.theme === 'dark' ? 'active' : ''}
            onClick={() => setS({ ...s, theme: 'dark' })}
          >
            <Moon size={17} /> Тёмная
          </button>
          <button
            className={s.theme === 'light' ? 'active' : ''}
            onClick={() => setS({ ...s, theme: 'light' })}
          >
            <Sun size={17} /> Светлая
          </button>
        </div>
        <label className="check">
          <input
            type="checkbox"
            checked={s.animationsEnabled}
            onChange={(e) => setS({ ...s, animationsEnabled: e.target.checked })}
          />{' '}
          Анимации
        </label>
      </div>
      <div className="card settings-card">
        <h2>Параметры цикла</h2>
        <label className="check">
          <input
            type="checkbox"
            checked={s.irregularOrUnknownCycle}
            onChange={(e) =>
              setS({
                ...s,
                irregularOrUnknownCycle: e.target.checked,
                initialCycleLength: e.target.checked ? null : 28,
              })
            }
          />{' '}
          Длительность неизвестна или нерегулярна
        </label>
        {!s.irregularOrUnknownCycle && (
          <label>
            Исходный ориентир цикла, дней
            <input
              type="number"
              min="1"
              max="120"
              value={s.initialCycleLength ?? ''}
              onChange={(e) => setS({ ...s, initialCycleLength: e.target.value ? +e.target.value : null })}
            />
          </label>
        )}
        <label>
          Исходный ориентир менструации, дней
          <input
            type="number"
            min="1"
            max="60"
            value={s.initialPeriodLength ?? ''}
            onChange={(e) => setS({ ...s, initialPeriodLength: e.target.value ? +e.target.value : null })}
          />
        </label>
        <p className="muted">Изменение ориентиров не меняет фактические записи.</p>
      </div>
      <div className="card settings-card">
        <h2>Напоминания</h2>
        <label className="check">
          <input
            type="checkbox"
            checked={s.remindersEnabled}
            onChange={(e) => setS({ ...s, remindersEnabled: e.target.checked })}
          />{' '}
          Показывать в приложении
        </label>
        {s.remindersEnabled && (
          <label>
            За сколько дней
            <input
              type="number"
              min="0"
              max="14"
              value={s.reminderDaysBefore}
              onChange={(e) => setS({ ...s, reminderDaysBefore: +e.target.value })}
            />
          </label>
        )}
        <p className="muted">При закрытом приложении уведомления не приходят.</p>
      </div>
      <Button onClick={save}>
        <Check size={17} /> {saved ? 'Сохранено' : 'Сохранить настройки'}
      </Button>
      <div className="card settings-card">
        <h2>Приватность и данные</h2>
        <p>
          История хранится только на этом устройстве. Резервного копирования нет; при очистке хранилища она
          может быть потеряна. Доступ зависит от защиты устройства.
        </p>
        <Button
          secondary
          className="danger"
          onClick={async () => {
            if (confirm('Удалить все записи и настройки MoonCycle? Это действие нельзя отменить.')) {
              try {
                await clearData();
                try {
                  localStorage.removeItem('mooncycle-tab');
                } catch {}
                onBack();
              } catch {
                alert('Не удалось удалить данные');
              }
            }
          }}
        >
          <Trash2 size={17} /> Удалить все данные
        </Button>
      </div>
      <div className="card settings-card">
        <h2>О MoonCycle</h2>
        <p>
          Версия 1.0.0. Личный календарь цикла без аккаунта и рекламы. Прогнозы приблизительны, не
          предназначены для контрацепции и диагностики.
        </p>
      </div>
    </section>
  );
}
export default function App() {
  const settings = useLiveQuery(async () => (await db.settings.get('owner')) ?? null);
  const profile = useLiveQuery(async () => (await db.profiles.get('owner')) ?? null);
  const loadedRecords = useLiveQuery(() => db.periods.toArray());
  const records = useMemo(() => loadedRecords ?? [], [loadedRecords]);
  const intimacyRecords = useLiveQuery(() => db.intimacy.toArray()) ?? [];
  const [tab, setTab] = useState<Tab>(() => {
      try {
        const value = localStorage.getItem('mooncycle-tab');
        return value === 'calendar' || value === 'analytics' ? value : 'home';
      } catch {
        return 'home';
      }
    }),
    [previousTab, setPreviousTab] = useState<Tab>('home'),
    [dialog, setDialog] = useState<{ day: Day; record?: PeriodRecord } | null>(null),
    [intimacyDialog, setIntimacyDialog] = useState(false),
    [intimacyOriginal, setIntimacyOriginal] = useState<Day | null>(null),
    [intimacyDay, setIntimacyDay] = useState<Day>(today()),
    [now, setNow] = useState(today());
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();
  useEffect(() => {
    if (tab !== 'settings')
      try {
        localStorage.setItem('mooncycle-tab', tab);
      } catch {}
  }, [tab]);
  useEffect(() => {
    const onFocus = () => setNow(today());
    document.addEventListener('visibilitychange', onFocus);
    const interval = setInterval(onFocus, 60000);
    return () => {
      document.removeEventListener('visibilitychange', onFocus);
      clearInterval(interval);
    };
  }, []);
  useEffect(() => {
    if (settings?.onboardingCompleted) navigator.storage?.persist?.().catch(() => {});
  }, [settings?.onboardingCompleted]);
  useEffect(() => {
    document.documentElement.dataset.theme = settings?.theme ?? 'dark';
    document.documentElement.dataset.motion = settings?.animationsEnabled ? 'on' : 'off';
  }, [settings]);
  const prediction = useMemo(
    () => predict(records, settings ?? defaultSettings(), now),
    [records, settings, now],
  );
  if (settings === undefined || profile === undefined)
    return (
      <div className="loading">
        <Logo large />
        <p>Открываем твоё пространство…</p>
      </div>
    );
  const finish = async (p: UserProfile, s: UserSettings, start: Day | null, end: Day | null) => {
    if (end && !start) throw Error('Сначала укажи начало');
    await db.transaction('rw', db.profiles, db.settings, db.periods, async () => {
      if (start) await savePeriod(start, end);
      await db.profiles.put({ ...p, updatedAt: stamp() });
      await db.settings.put({ ...s, onboardingCompleted: true, updatedAt: stamp() });
    });
    setTab('home');
  };
  if (!settings?.onboardingCompleted) return <Onboarding finish={finish} />;
  const edit = (day: Day, record?: PeriodRecord) => setDialog({ day, record });
  const openSettings = () => {
    setPreviousTab(tab);
    setTab('settings');
  };
  const last = sorted(records).at(-1);
  return (
    <div className="app-shell">
      <div className="stars" />
      <header className="app-header">
        <Logo />
        <button className="icon-button" onClick={openSettings} aria-label="Настройки">
          <SettingsIcon size={21} />
        </button>
      </header>
      <main className="content" key={tab}>
        {tab === 'home' && (
          <Home
            records={records}
            prediction={prediction}
            profile={profile ?? defaultProfile()}
            settings={settings}
            edit={edit}
            markEnd={() => last && edit(last.startDate, last)}
            markIntimacy={() => {
              setIntimacyDay(today());
              setIntimacyOriginal(null);
              setIntimacyDialog(true);
            }}
          />
        )}
        {tab === 'calendar' && (
          <Calendar
            records={records}
            intimacy={intimacyRecords.map((r) => r.date)}
            prediction={prediction}
            edit={edit}
            editIntimacy={(day) => {
              setIntimacyOriginal(day);
              setIntimacyDay(day);
              setIntimacyDialog(true);
            }}
          />
        )}
        {tab === 'analytics' && <Analytics records={records} prediction={prediction} edit={edit} />}
        {tab === 'settings' && (
          <SettingsPage
            settings={settings}
            profile={profile ?? defaultProfile()}
            onBack={() => setTab(previousTab)}
          />
        )}
      </main>
      {tab !== 'settings' && (
        <nav className="bottom-nav" aria-label="Основная навигация">
          {(
            [
              ['home', House, 'Главная'],
              ['calendar', CalendarDays, 'Календарь'],
              ['analytics', ChartNoAxesCombined, 'Аналитика'],
            ] as const
          ).map(([id, Icon, label]) => (
            <button
              key={id}
              className={tab === id ? 'active' : ''}
              aria-current={tab === id ? 'page' : undefined}
              onClick={() => setTab(id)}
            >
              <Icon size={22} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
      )}
      {dialog && (
        <PeriodDialog
          key={dialog.record?.id ?? dialog.day}
          day={dialog.day}
          record={dialog.record}
          close={() => setDialog(null)}
        />
      )}
      {intimacyDialog && (
        <div
          className="overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setIntimacyDialog(false);
          }}
        >
          <div className="dialog" role="dialog" aria-modal="true" aria-label="Отметить близость">
            <button
              className="icon-button close"
              onClick={() => setIntimacyDialog(false)}
              aria-label="Закрыть"
            >
              <X />
            </button>
            <h2>{intimacyOriginal ? 'Изменить дату близости' : 'Отметить близость'}</h2>
            <label>
              Дата
              <input
                type="date"
                max={today()}
                value={intimacyDay}
                onChange={(e) => setIntimacyDay(e.target.value as Day)}
              />
            </label>
            <Button
              onClick={async () => {
                try {
                  if (intimacyOriginal) await moveIntimacy(intimacyOriginal, intimacyDay);
                  else await toggleIntimacy(intimacyDay);
                  setIntimacyDialog(false);
                } catch {
                  alert('Не удалось сохранить отметку');
                }
              }}
            >
              {intimacyOriginal
                ? 'Сохранить новую дату'
                : intimacyRecords.some((r) => r.date === intimacyDay)
                  ? 'Убрать отметку'
                  : 'Сохранить отметку'}
            </Button>
          </div>
        </div>
      )}
      {needRefresh && (
        <div className="update-banner">
          <span>Доступна новая версия MoonCycle.</span>
          <Button onClick={() => updateServiceWorker(true)}>
            <RotateCcw size={16} /> Обновить
          </Button>
          <button className="icon-button" onClick={() => setNeedRefresh(false)} aria-label="Позже">
            <X />
          </button>
        </div>
      )}
    </div>
  );
}

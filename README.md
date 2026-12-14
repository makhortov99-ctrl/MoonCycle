# MoonCycle 1.0.0

Личный календарь менструального цикла для iPhone в формате PWA. Интерфейс на русском языке, все записи в IndexedDB на устройстве. Нет аккаунта, рекламы, серверной части и аналитики.

## Запуск на Windows

Нужны Node.js и pnpm. В PowerShell из корня проекта:

```powershell
pnpm install --frozen-lockfile
pnpm dev
```

Откройте адрес, показанный Vite (обычно `http://localhost:5173`). Production-проверка:

```powershell
pnpm test
pnpm build
pnpm preview
```

Для E2E: `pnpm exec playwright install chromium webkit`, затем `pnpm test:e2e`. Тесты используют только синтетические даты.

Папка `dist` содержит статический сайт. Для установки на iPhone нужен стабильный HTTPS-адрес. Подробности в [инструкции по размещению](docs/DEPLOYMENT.md). `localhost` на Windows не является адресом iPhone.

## Структура

- `src/domain` — модели, даты, проверка записей, прогноз;
- `src/database` — Dexie и IndexedDB;
- `src/app` — onboarding и экраны;
- `src/styles.css` — темы и дизайн-система;
- `public` — локальные иконки;
- `tests` — логика, база и E2E;
- `docs` — спецификация, алгоритмы, приватность и инструкции.

Прогнозы являются календарными ориентирами, не подходят для контрацепции и диагностики. Резервного копирования в этой версии нет: очистка данных приложения может уничтожить историю.

# Статус проекта: на паузе с 18 декабря 2026

## Почему

Telegram закрыл отправку HTML-виджетов обычным ботам. Наш `sendWidget` получает
`400 INPUT_MEDIA_WIDGET_NOT_ALLOWED` — не из-за кода, размера или параметров.

Хронология:

- **9 ноября 2026** — Bot API 10.4: виджеты в сообщениях запущены.
- **13 ноября 2026** — контрибьютор Bot API `levlam`: обычные боты виджеты отправлять не могут,
  включая личные чаты.
- **14–15 ноября 2026** — Telegram подтвердил ограничение; причина — спор об уязвимостях
  песочницы QuickJS.

Источники: gramnews.org/articles/telegram-bot-api-10-4 ·
tekmono.com/news/security/telegram-blocks-bots-from-sending-html-widgets-amid/ ·
binance.com/en/square/post/11-15-2026-telegram-restricts-bots-from-sending-html-widgets-388357518368202

Официальная документация метода ограничение не описывает — она по-прежнему говорит только про
личные чаты и защищённый контент. Подробности и таблица параметров — в
[docs/telegram-widget-limitations.md](docs/telegram-widget-limitations.md).

## Что было проверено перед паузой

Пять вариантов `sendWidget` в личный чат: с `allow_queries` true/false, с размерами `0×0` и
`320×480`, минимальным набором полей, с `protect_content` и без `width/height` вовсе —
все дали один и тот же отказ. Право висит на боте, параметрами не лечится.

## В каком состоянии всё осталось

| что | состояние |
|---|---|
| репозиторий | https://github.com/umpu/flappy-widget, публичный, MIT |
| бот | **на паузе**: вебхук снят (`deleteWebhook`), `pending_update_count: 0`, сообщения не обрабатываются |
| Worker | задеплоен, `https://flappy-widget-bot.a73912618.workers.dev`; `/healthz` жив, `/play` отдаёт игру страницей |
| состояние получателей | KV `SENT` пуст — ни одного успешного виджета через Worker |
| секреты | `BOT_TOKEN` и `WEBHOOK_SECRET` в Cloudflare, токен — в `~/.config/flappy-bot/token` (0600) |
| старая машина | python-бот не нужен, ничего не запущено |

## Как возобновить, когда виджеты вернут

1. Проверить право одним вызовом (токен и адрес — из файлов, не печатать):

   ```sh
   cd worker
   S=$(cat ~/.config/flappy-bot/webhook-secret)
   curl -s -X POST https://flappy-widget-bot.a73912618.workers.dev/setup \
     -H "X-Setup-Token: $S" -H 'Content-Type: application/json' \
     -d '{"action":"sendTest","chat_id":1132627809}'
   ```

   `ok: true` — право вернулось; `INPUT_MEDIA_WIDGET_NOT_ALLOWED` — ещё закрыто.

2. Вернуть вебхук:

   ```sh
   curl -s -X POST https://flappy-widget-bot.a73912618.workers.dev/setup \
     -H "X-Setup-Token: $S" -H 'Content-Type: application/json' \
     -d '{"action":"setWebhook"}'
   ```

3. Отправить боту сообщение, проверить приход виджета.

Больше ничего делать не нужно: код, тесты, KV и секреты на месте. Токен стоит сменить в BotFather
(`/revoke`) и заново загрузить в Worker — старый попал в переписку при настройке.

# flappy-widget — игра-Flappy в Telegram-виджете

Бот `@…` отвечает на любое сообщение HTML-виджетом: `sendWidget` с игрой Flappy Bird.
Виджет — один самодостаточный HTML-файл без внешних зависимостей (`src`/`href` в нём нет).
Каждому чату виджет уходит один раз: `bot/sent.json` хранит `chat_id → message_id`.

## Что где живёт

| что | путь |
|---|---|
| бот (live) | `~/flappy-bot.py` — запущен LaunchAgent, токен вшит в код |
| виджет (live) | `~/flappy-bot-widget.html` — именно это уходит людям |
| состояние | `~/flappy-bot-sent.json` (chat_id → message_id) |
| журнал | `~/flappy-bot.log` |
| запуск | `~/Library/LaunchAgents/com.gorbunovcore.flappybot.plist`, KeepAlive |

Бот при старте берёт `offset` последнего обновления и пропускает накопленное, поэтому перезапуск
не пересылает старые сообщения. Рассылки нет: виджет уходит только в ответ на входящее.

## Раскладка проекта

```
widget/flappy-bird-widget.html       исходник (читаемый, с комментариями)
widget/flappy-bird-widget.min.html   минифицированная версия — то, что отправляется людям
widget/early/                        ранние итерации: counter-widget и responsive-game-widget
docs/                                AGENT_PROMPT.md, гайд и ограничения Telegram-виджетов, скриншоты
bot/flappy-bot.py                    копия бота; токен читается из FLAPPY_BOT_TOKEN или ~/.config/flappy-bot/token
bot/sent.json.example                формат состояния
bot/deploy-widget.sh                 положить min.html в live и перезапустить бота
bot/stats.sh                         статистика живого бота (только чтение: файлы и getMe/getWebhookInfo)
```

## Статистика

`bot/stats.sh` (есть `--no-net`): состояние LaunchAgent и pid, uptime, совпадает ли live-виджет с
проектом, получателей из `sent.json` с именами (имя и `@username` берутся живым `getChat`), сколько
отправок и ошибок в журнале, `@username` бота и вебхук. Скрипт ничего не отправляет и не вызывает `getUpdates` — он забрал бы обновления у работающего
бота. Telegram сам аналитику не отдаёт: кроме `getMe`/`getWebhookInfo` цифры есть только там, где бот
их записал (`sent.json`, журнал).

## Обновить виджет

1. Править `widget/flappy-bird-widget.html`.
2. Собрать `widget/flappy-bird-widget.min.html` (минификация вручную или любым инструментом).
3. `bot/deploy-widget.sh` — делает бэкап live-файла в `~/GorbunCore/backups`, кладёт новый виджет и
   перезапускает бота (`launchctl kickstart -k`). Без перезапуска новая версия не уйдёт: бот читает
   HTML один раз при старте. `--no-restart` — только подменить файл.

## Чего не делать

- Не удалять и не перемещать live-файлы при живом LaunchAgent (KeepAlive будет перезапускать бота на ошибку).
- Не рассылать виджет повторно: `sent.json` для этого и существует; удаление записи = повторная отправка чату.
- Токен не класть в проект: он живёт в `~/.config/flappy-bot/token` (0600) или в окружении.

## Происхождение

Файлы забраны 2026-11-11 с ноутбука Air (там они лежали в `~/` и `~/Downloads`); после сверки
sha256 копии на Air больше не нужны — в работе они не участвуют, бот живёт и работает на сервере.

Что изменено при переносе: в `docs/AGENT_PROMPT.md` токен заменён на `9136484113:<TOKEN>` (в оригинале
на Air он был открытым текстом — ещё один повод убрать те файлы); в `bot/flappy-bot.py` токен читается
из окружения или `~/.config/flappy-bot/token`, live-копия пока со вшитым токеном.

# flappy-widget — Flappy Bird в Telegram-виджете

> **Статус: на паузе с 18.12.2026.** Telegram закрыл отправку HTML-виджетов обычным ботам
> (`INPUT_MEDIA_WIDGET_NOT_ALLOWED`). Код готов, бот снят с вебхука. Что случилось и как
> возобновить — в [STATUS.md](STATUS.md).

Бот отвечает на любое сообщение HTML-виджетом: `sendWidget` с игрой Flappy Bird прямо в чате.
Виджет — один самодостаточный HTML-файл без внешних зависимостей (`src`/`href` в нём нет),
поэтому работает без CDN, сборки и интернета на стороне клиента.

Каждому чату виджет уходит один раз: `bot/sent.json` хранит `chat_id → message_id`.

![Геймплей](docs/pics/Flappy_Bird_gameplay.png)

## Поставить себе

1. Создать бота у [@BotFather](https://t.me/BotFather) и включить у него HTML-виджеты
   (Bot API 10.4, метод `sendWidget`, только личные чаты).
2. Положить токен вне проекта:
   ```sh
   mkdir -p ~/.config/flappy-bot && chmod 700 ~/.config/flappy-bot
   printf '%s' '<BOT_ID>:<TOKEN>' > ~/.config/flappy-bot/token && chmod 600 ~/.config/flappy-bot/token
   ```
   Альтернатива — переменная окружения `FLAPPY_BOT_TOKEN`.
3. Положить виджет туда, откуда его читает бот (у автора это `~/flappy-bot-widget.html`):
   ```sh
   cp widget/flappy-bird-widget.min.html ~/flappy-bot-widget.html
   ```
4. Запустить бота: `python3 bot/flappy-bot.py`. Требуется только stdlib, зависимостей нет.
5. Автозапуск на macOS — LaunchAgent с `KeepAlive` (у автора `com.gorbunovcore.flappybot.plist`),
   на Linux — systemd-юнит с `Restart=always`.

Бот при старте берёт `offset` последнего обновления и пропускает накопленное, поэтому перезапуск
не пересылает старые сообщения. Рассылки нет: виджет уходит только в ответ на входящее.

## Раскладка проекта

```
widget/flappy-bird-widget.html       исходник (читаемый, с комментариями)
widget/flappy-bird-widget.min.html   минифицированная версия — то, что отправляется людям
widget/early/                        ранние итерации: counter-widget и responsive-game-widget
docs/                                AGENT_PROMPT.md, гайд и ограничения Telegram-виджетов, скриншоты
bot/flappy-bot.py                    бот; токен читается из FLAPPY_BOT_TOKEN или ~/.config/flappy-bot/token
bot/sent.json.example                формат состояния
bot/deploy-widget.sh                 положить min.html в live и перезапустить бота
bot/stats.sh                         статистика живого бота (только чтение: файлы и getMe/getWebhookInfo)
worker/                              тот же бот на Cloudflare Workers: вебхук + KV, без своей машины
```

## Два способа держать бота

| | `bot/flappy-bot.py` | `worker/` |
|---|---|---|
| где живёт | своя машина, LaunchAgent | Cloudflare Workers |
| как узнаёт о сообщении | `getUpdates` в цикле | вебхук от Telegram |
| состояние | `~/flappy-bot-sent.json` | KV (`SENT`) |
| токен | файл `0600` или окружение | `wrangler secret` |
| если машина выключена | бот молчит | работает |

Переезд описан в [worker/README.md](worker/README.md). Оба варианта взаимоисключающие: пока стоит
вебхук, `getUpdates` у python-бота не получает апдейтов, и наоборот.


## Как это живёт у автора

| что | путь |
|---|---|
| бот (live) | `~/flappy-bot.py` — запущен LaunchAgent |
| виджет (live) | `~/flappy-bot-widget.html` — именно это уходит людям |
| состояние | `~/flappy-bot-sent.json` (chat_id → message_id) |
| журнал | `~/flappy-bot.log` |
| запуск | `~/Library/LaunchAgents/com.gorbunovcore.flappybot.plist`, KeepAlive |

Репозиторий — копия того, что работает на сервере. Публикация его ничего не меняет в живом боте:
адрес и поведение бота прежние, имя бота в файлах намеренно скрыто.

## Обновить виджет

1. Править `widget/flappy-bird-widget.html`.
2. Собрать `widget/flappy-bird-widget.min.html` (минификация вручную или любым инструментом).
3. `bot/deploy-widget.sh` — делает бэкап live-файла (`FLAPPY_BACKUP_DIR`, по умолчанию
   `~/.local/share/flappy-bot/backups`), кладёт новый виджет и перезапускает бота
   (`launchctl kickstart -k`). Без перезапуска новая версия не уйдёт: бот читает HTML один раз
   при старте. `--no-restart` — только подменить файл.

## Статистика

`bot/stats.sh` (есть `--no-net`): состояние LaunchAgent и pid, uptime, совпадает ли live-виджет с
проектом, получателей из `sent.json` с именами (имя и `@username` берутся живым `getChat`), сколько
отправок и ошибок в журнале, `@username` бота и вебхук. Скрипт ничего не отправляет и не вызывает
`getUpdates` — он забрал бы обновления у работающего бота. Telegram сам аналитику не отдаёт: кроме
`getMe`/`getWebhookInfo` цифры есть только там, где бот их записал (`sent.json`, журнал).

## Чего не делать

- Не удалять и не перемещать live-файлы при живом LaunchAgent (KeepAlive будет перезапускать бота на ошибку).
- Не рассылать виджет повторно: `sent.json` для этого и существует; удаление записи = повторная отправка чату.
- Токен не класть в проект: он живёт в `~/.config/flappy-bot/token` (0600) или в окружении.

## Ограничения Telegram-виджетов

Что вообще можно и нельзя в HTML-виджете — `docs/telegram-widget-limitations.md` и
`docs/telegram-widget-guide.md`.

## Происхождение

Файлы собраны 2026-11-11 и затем перенесены в этот репозиторий. При переносе из публикуемых файлов
убраны токен, имя бота, его id и личный `chat_id`; в `bot/flappy-bot.py` токен читается из окружения
или `~/.config/flappy-bot/token`.

# Бот на Cloudflare Workers

Тот же бот, что `bot/flappy-bot.py`, но без своей машины: Telegram присылает апдейт вебхуком,
Worker отвечает `sendWidget`, а кто уже получил виджет — помнит KV.

```
src/index.js    обработчик: проверка секрета → отправка виджета → запись chat_id в KV
build.mjs       вставляет widget/flappy-bird-widget.min.html в src/widget.js и проверяет лимиты
test/           node:test, Telegram и KV подменены заглушками
wrangler.toml   привязка KV, путь вебхука
```

## Что нужно один раз

```sh
cd worker && npm install
npx wrangler login                       # откроет браузер, вход в аккаунт Cloudflare
npx wrangler kv namespace create SENT    # напечатает id — вставить в wrangler.toml
npx wrangler secret put BOT_TOKEN        # токен из BotFather
openssl rand -hex 32                     # придумать секрет вебхука
npx wrangler secret put WEBHOOK_SECRET   # вставить то, что выдал openssl
```

`HOOK_PATH` и размеры пузыря (`WIDGET_WIDTH`, `WIDGET_HEIGHT`) — обычные переменные в
`wrangler.toml`; секреты в файл не пишутся.

## Деплой

```sh
npm run deploy        # build.mjs + wrangler deploy, печатает https://flappy-widget-bot.<аккаунт>.workers.dev
```

Затем подключить вебхук (подставьте свой токен, адрес и секрет):

```sh
curl -s "https://api.telegram.org/bot$BOT_TOKEN/deleteWebhook"
curl -s "https://api.telegram.org/bot$BOT_TOKEN/setWebhook" \
  --data-urlencode "url=https://flappy-widget-bot.<аккаунт>.workers.dev/hook" \
  --data-urlencode "secret_token=$WEBHOOK_SECRET" \
  --data-urlencode 'allowed_updates=["message"]'
```

После `setWebhook` старый поллинг на машине перестаёт получать апдейты — его надо погасить
(`launchctl bootout gui/$(id -u)/com.gorbunovcore.flappybot`), иначе два потребителя будут
конфликтовать. Вернуться назад: `deleteWebhook` и запустить python-бота.

## Проверка

```sh
npm test              # юнит-тесты обработчика, сеть не нужна
npx wrangler tail     # живые логи: сюда попадёт ответ Telegram, если sendWidget не прошёл
```

`wrangler tail` — главный инструмент для разбора «widget unavailable»: в логе видно
`sendWidget failed <код> {…описание…}`. Причина, которую Telegram называет `description`,
и есть ответ: размер, невалидный HTML или что-то в параметрах.

## Состояние

`sent.json` в KV: ключ — `chat_id`, значение — `message_id`. Посмотреть и почистить:

```sh
npx wrangler kv key list --binding SENT
npx wrangler kv key delete --binding SENT <chat_id>
```

# Telegram HTML-виджеты: полное руководство по подключению

> **Версия Bot API:** 10.4 (ноябрь 2026).  
> **Суть:** виджет — это самодостаточный HTML-документ (до 32 КБ, после сжатия — до 4 КБ), который бот отправляет прямо в сообщение. Виджет живёт в песочнице QuickJS, **без доступа к сети**, и общается с ботом только через `TelegramWidget.request()`.

---

## 1. Чем виджет отличается от Mini App

| Параметр | Mini App | HTML-виджет |
|---|---|---|
| Где живёт | Отдельный WebView, открывается по кнопке/ссылке | Внутри пузыря сообщения, всегда на виду |
| Код | Страница на твоём сервере (HTTPS) | HTML встроен в сообщение, задаётся при отправке |
| Сеть | Полный доступ | **Запрещён** (`fetch`, XHR, WebSocket бросают `NetworkDisabledError`) |
| Хостинг | Обязателен | **Не нужен** — HTML передаётся в `sendWidget` |
| Размер | Не ограничен | ≤ 32 768 байт HTML, ≤ 4 096 байт после zlib-9 |
| Связь с ботом | Свой бэкенд + `initData` | `TelegramWidget.request()` → `widget_query` |
| Состояние | Твой бэкенд / CloudStorage | `chat_data` (на сообщение) и `public_data` (общее), пишет только бот |
| Доступность (production) | Везде | **Только личный чат с ботом** |

---

## 2. Шаг 1 — Создай бота и получи токен

1. Открой Telegram и найди **@BotFather**.
2. Отправь команду `/newbot`.
3. Задай **имя** бота (отображается в чате) и **username**, заканчивающийся на `bot` (например, `my_widget_bot`).
4. BotFather пришлёт **токен** вида `123456789:AAExampleTokenHere`.
5. Сохрани токен — это ключ для вызовов Bot API.

> Токен даёт полный доступ к боту. Не публикуй его.

---

## 3. Шаг 2 — Подготовь HTML-виджет

Виджет — это один HTML-файл. Внутри разрешены только:
- инлайновые `<style>` и `<script>`;
- изображения в виде `data:` URL или inline SVG;
- **никаких** внешних скриптов, шрифтов, картинок по URL.

Пример минимального счётчика (файл `counter-widget.html` уже лежит в `/Users/macbookair`):

```html
<div id="n" style="font-size:3em;text-align:center">0</div>
<button id="inc">+1</button>
<script>
  let count = 0;
  const n = document.getElementById('n');
  const inc = document.getElementById('inc');
  inc.onclick = () => { n.textContent = ++count; };
</script>
```

Проверь размер **до сжатия** и **после zlib-9**:

```bash
wc -c counter-widget.html
gzip -9 -c counter-widget.html | wc -c
```

Оба числа должны быть ≤ 32768 и ≤ 4096 соответственно.

---

## 4. Шаг 3 — Отправь виджет через `sendWidget`

Метод Bot API: `POST https://api.telegram.org/bot<TOKEN>/sendWidget`

### Обязательные параметры
- `chat_id` — ID личного чата с пользователем (в production — только private).
- `html` — строка с HTML-кодом виджета.

### Полезные опциональные параметры
- `caption` — подпись под виджетом (если есть, время сообщения уходит в подпись).
- `allow_queries` — `true`, если виджету разрешено отправлять запросы боту.
- `width` / `height` — якоря размера в CSS-пикселях (`0` = авто).

### Пример curl

```bash
curl -X POST "https://api.telegram.org/bot<TOKEN>/sendWidget" \
  -H "Content-Type: application/json" \
  -d '{
    "chat_id": 123456789,
    "html": "<div id=\"n\" style=\"font-size:3em;text-align:center\">0</div><button id=\"inc\">+1</button><script>let c=0;const n=document.getElementById(\"n\");document.getElementById(\"inc\").onclick=()=>{n.textContent=++c}<\/script>",
    "caption": "Мой первый виджет",
    "allow_queries": true
  }'
```

> **Важно:** в JSON-строке экранируй кавычки и `</script>` (пиши `<\/script>`), иначе JSON может сломаться.

---

## 5. Шаг 4 — Обрабатывай запросы от виджета

Если виджет вызывает `TelegramWidget.request(...)`, бот получает апдейт **`widget_query`**.

Чтобы ответить, используй метод **`answerWidgetQuery`**:

```bash
curl -X POST "https://api.telegram.org/bot<TOKEN>/answerWidgetQuery" \
  -H "Content-Type: application/json" \
  -d '{
    "widget_query_id": "QUERY_ID_ИЗ_АПДЕЙТА",
    "data": "ответ для виджета"
  }'
```

Ответ вернётся в виджет как результат `request()`.

---

## 6. Шаг 5 — Тестируй

### Production
- Виджеты работают **только в личном чате с ботом**.
- Пересылка, группы и inline-режим в production **отключены**.

### Test server
- Зарегистрируй **отдельного тестового бота** через тестового @BotFather (доступен на тестовом сервере Telegram).
- Используй тестовый токен и базовый URL тестового сервера.
- На тестовом сервере доступны группы, inline-режим и пересылка.

---

## 7. Пошаговый чек-лист

- [ ] Создать бота через @BotFather (`/newbot`) и сохранить токен.
- [ ] Написать HTML-виджет (инлайновые CSS/JS, без сети).
- [ ] Проверить размер: ≤ 32 768 байт и ≤ 4 096 байт после gzip -9.
- [ ] Узнать свой `chat_id` (например, через `getUpdates` или сторонний бот).
- [ ] Отправить виджет методом `sendWidget` с `allow_queries: true`.
- [ ] Проверить, что виджет отрисовался в личном чате.
- [ ] Если нужны запросы — настроить обработку `widget_query` и `answerWidgetQuery`.
- [ ] Для групп/inline/пересылки — переключиться на тестовый сервер.

---

## 8. Полезные ссылки

- Официальная документация по виджетам: https://core.telegram.org/bots/widgets
- Bot API (общая страница): https://core.telegram.org/bots/api
- `@puregram/widgets` (примеры на TypeScript): https://github.com/puregram/puregram/tree/master/packages/widgets

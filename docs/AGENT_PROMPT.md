# Задача для агента: Telegram HTML-виджет «Flappy Bird»

## Что за приложение
Telegram HTML-виджет (Bot API 10.4) — мини-игра Flappy Bird, которая рендерится прямо в сообщении личного чата с ботом. Управление одним тапом. Нужно повторить внешний вид оригинального Flappy Bird (пиксель-арт) по скриншоту


## Где находится
- Файл виджета: `<путь>/flappy-bird-widget.html` (текущая версия — неудачная, можно переписать с нуля).
- Рабочая папка: `<рабочая папка>`.

## Доступы
- Бот: **@your_bot**, id `<BOT_ID>`.
- Токен: `<BOT_ID>:<TOKEN>` — в репозиторий не попадает, живёт в `~/.config/flappy-bot/token`.
- chat_id пользователя: `<CHAT_ID>`.
- Токен валиден (getMe ok), пользователь уже нажимал /start.

## Как отправить виджет
Метод `sendWidget` (только для личного чата). Отправка через Python:

```python
import json, urllib.request, gzip
html = open('flappy-bird-widget.html').read()
print('gz9', len(gzip.compress(html.encode(), 9)))
payload = {'chat_id': <CHAT_ID>, 'html': html, 'caption': 'Flappy Bird',
           'allow_queries': True, 'width': 288, 'height': 512}
req = urllib.request.Request(
  'https://api.telegram.org/bot<BOT_ID>:<TOKEN>/sendWidget',
  data=json.dumps(payload).encode(), headers={'Content-Type': 'application/json'})
print(urllib.request.urlopen(req).read().decode())
```

## Жёсткие ограничения
- HTML должен весить **≤ 4096 байт после `gzip -9`** (исходник может быть больше). Проверять перед каждой отправкой.
- **Нет доступа к сети**: никаких fetch/XHR/CDN/внешних картинок и шрифтов. Только инлайновые CSS/JS и `data:`/canvas.
- Работает только в личном чате с ботом; пересылка/группы в production недоступны.
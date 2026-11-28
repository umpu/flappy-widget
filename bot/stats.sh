#!/bin/bash
# Статистика живого бота flappy: состояние, кто получил виджет, отправки и ошибки, вебхук.
#   bot/stats.sh [--no-net]
# Только чтение: файлы бота и два read-only метода Telegram (getMe, getWebhookInfo).
# getUpdates не вызывается никогда: он забрал бы обновления у работающего бота (409 Conflict,
# сообщения пользователей потерялись бы). Ничего не отправляет и не перезапускает.
set -u
H=$HOME
LABEL=com.gorbunovcore.flappybot
BOT=$H/flappy-bot.py
WIDGET=$H/flappy-bot-widget.html
SENT=$H/flappy-bot-sent.json
LOG=$H/flappy-bot.log
root=$(cd "$(dirname "$0")/.." && pwd)
net=1; [ "${1:-}" = --no-net ] && net=0

token=""
if [ -n "${FLAPPY_BOT_TOKEN:-}" ]; then token=$FLAPPY_BOT_TOKEN
elif [ -f "$H/.config/flappy-bot/token" ]; then token=$(cat "$H/.config/flappy-bot/token" 2>/dev/null)
elif [ -f "$BOT" ]; then token=$(sed -n 's/^TOKEN = "\([^"]*\)".*/\1/p' "$BOT" 2>/dev/null | head -1)
fi

echo "Flappy-бот ($LABEL)"
ln=$(launchctl list 2>/dev/null | awk -v l="$LABEL" '$3==l {print $1"\t"$2}')
if [ -n "$ln" ]; then
  pid=${ln%%	*}; st=${ln##*	}
  up=""; [ "$pid" != "-" ] && up=$(ps -o etime= -p "$pid" 2>/dev/null | tr -d ' ')
  echo "  состояние: запущен, pid $pid, работает ${up:-?}, код выхода $st"
else
  echo "  состояние: НЕ запущен (нет в launchctl list)"
fi

if [ -f "$WIDGET" ]; then
  live=$(shasum -a 256 "$WIDGET" | cut -c1-12)
  src="$root/widget/flappy-bird-widget.min.html"
  same="нет проекта"; [ -f "$src" ] && { [ "$(shasum -a 256 "$src" | cut -c1-12)" = "$live" ] && same="да" || same="НЕТ (live отличается от проекта)"; }
  echo "  виджет:    $(wc -c < "$WIDGET" | tr -d ' ') Б, sha256 $live, совпадает с проектом: $same"
else
  echo "  виджет:    файла $WIDGET нет"
fi

if [ -f "$SENT" ]; then
  echo "  получатели: $(jq 'length' "$SENT" 2>/dev/null || echo '?') (имя — getChat, порядок — доставка)"
  while read -r id mid; do
    [ -n "$id" ] || continue
    name=""
    if [ -n "$token" ] && [ "$net" = 1 ]; then
      ch=$(curl -s --max-time 6 "https://api.telegram.org/bot$token/getChat?chat_id=$id" 2>/dev/null)
      name=$(printf '%s' "$ch" | jq -r 'if .ok then ((.result | [.first_name, .last_name] | map(select(. != null)) | join(" ")) + (if .result.username then " @" + .result.username else "" end)) else "" end' 2>/dev/null)
    fi
    [ -n "$name" ] || name="(имя не получено)"
    echo "    - $name · id $id · сообщение $mid"
  done < <(jq -r 'to_entries|sort_by(.value)|.[]|"\(.key) \(.value)"' "$SENT" 2>/dev/null)
else
  echo "  получатели: файла $SENT нет"
fi

if [ -f "$LOG" ]; then
  cnt() { local n; n=$(grep -c -- "$1" "$LOG" 2>/dev/null); echo "${n:-0}"; }  # grep -c печатает 0 и при ненайденном
  echo "  отправки:   успешно $(cnt '^sent '), заблокировал пользователь (403) $(cnt 'HTTP 403'), таймаутов getUpdates $(cnt 'ERR getUpdates'), ошибок цикла $(cnt 'loop err')" 
  echo "  журнал:     $(wc -c < "$LOG" | tr -d ' ') Б, последняя запись $(stat -f '%Sm' -t '%d.%m %H:%M' "$LOG" 2>/dev/null), старт: $(grep -m1 '^started' "$LOG" 2>/dev/null || echo 'не записан')"
else
  echo "  журнал:     файла $LOG нет"
fi

if [ -z "$token" ]; then
  echo "  telegram:   токена нет (FLAPPY_BOT_TOKEN, ~/.config/flappy-bot/token или $BOT)"
elif [ "$net" = 1 ]; then
  me=$(curl -s --max-time 6 "https://api.telegram.org/bot$token/getMe" 2>/dev/null)
  if [ "$(printf '%s' "$me" | jq -r '.ok // false' 2>/dev/null)" = true ]; then
    printf '%s' "$me" | jq -r '"  telegram:   @" + .result.username + ", id " + (.result.id|tostring) + ", can_read_all_group_messages=" + (.result.can_read_all_group_messages|tostring)'
    wh=$(curl -s --max-time 6 "https://api.telegram.org/bot$token/getWebhookInfo" 2>/dev/null)
    printf '%s' "$wh" | jq -r '.result | if (.url // "") == "" then "  вебхук:     нет (бот работает опросом getUpdates), в очереди " + (.pending_update_count|tostring) else "  вебхук:     " + .url + ", в очереди " + (.pending_update_count|tostring) end' 2>/dev/null
  else
    echo "  telegram:   getMe не ответил (сеть или токен): $(printf '%s' "$me" | head -c 120)"
  fi
else
  echo "  telegram:   пропущено (--no-net)"
fi

echo "  подробные данные: $SENT (кто получил), $LOG (события), ${BOT%/flappy-bot.py}/flappy-bot-widget.html (что отправляется)"

#!/bin/bash
# Положить виджет из проекта в live-копию бота и перезапустить его.
# Бот читает HTML один раз при старте, поэтому без перезапуска новая версия не уйдёт.
# Перезапуск уведомлений не даёт: бот при старте берёт offset последнего обновления и старые сообщения не обрабатывает.
#   bot/deploy-widget.sh [--no-restart]
set -eu
root=$(cd "$(dirname "$0")/.." && pwd)
src=$root/widget/flappy-bird-widget.min.html
live=$HOME/flappy-bot-widget.html
label=com.gorbunovcore.flappybot
[ -f "$src" ] || { echo "нет $src" >&2; exit 1; }
mkdir -p "$HOME/GorbunCore/backups"
cp -p "$live" "$HOME/GorbunCore/backups/flappy-bot-widget.html.bak-$(date +%Y%m%d-%H%M%S)" 2>/dev/null || true
install -m 644 "$src" "$live"
echo "виджет обновлён: $live"
[ "${1:-}" = --no-restart ] && exit 0
launchctl kickstart -k "gui/$(id -u)/$label"
echo "бот перезапущен: $label"

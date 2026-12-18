import { WIDGET } from './widget.js';

const API = 'https://api.telegram.org';

function equal(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function size(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/healthz') return new Response('ok');

    if (env.HOOK_PATH && url.pathname !== env.HOOK_PATH) return new Response('not found', { status: 404 });
    if (request.method !== 'POST') return new Response('method not allowed', { status: 405 });

    const secret = request.headers.get('X-Telegram-Bot-Api-Secret-Token');
    if (!equal(secret, env.WEBHOOK_SECRET)) return new Response('forbidden', { status: 403 });

    const update = await request.json().catch(() => null);
    if (!update) return new Response('bad request', { status: 400 });

    const message = update.message;
    if (!message || message.chat?.type !== 'private') return new Response('ok');

    const chatId = String(message.chat.id);
    if (await env.SENT.get(chatId)) return new Response('ok');

    const res = await fetch(`${API}/bot${env.BOT_TOKEN}/sendWidget`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: message.chat.id,
        html: WIDGET,
        allow_queries: false,
        width: size(env.WIDGET_WIDTH, 0),
        height: size(env.WIDGET_HEIGHT, 0),
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (res.ok && data.ok) {
      await env.SENT.put(chatId, String(data.result.message_id));
    } else {
      console.log('sendWidget failed', res.status, JSON.stringify(data).slice(0, 400));
    }
    return new Response('ok');
  },
};

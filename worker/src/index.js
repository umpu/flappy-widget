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

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });

// Служебные вызовы к Telegram из самого Worker: с машины разработчика api.telegram.org
// может быть недоступен, а Cloudflare до него дотягивается всегда.
async function setup(request, env, url) {
  if (request.method !== 'POST') return json({ error: 'method not allowed' }, 405);
  if (!equal(request.headers.get('X-Setup-Token'), env.WEBHOOK_SECRET)) return json({ error: 'forbidden' }, 403);

  const { action } = await request.json().catch(() => ({}));
  const body = {};

  switch (action) {
    case 'getMe':
    case 'getWebhookInfo':
      break;
    case 'deleteWebhook':
      body.drop_pending_updates = false;
      break;
    case 'setWebhook':
      body.url = `${url.origin}${env.HOOK_PATH || '/hook'}`;
      body.secret_token = env.WEBHOOK_SECRET;
      body.allowed_updates = ['message'];
      break;
    default:
      return json({ error: 'unknown action' }, 400);
  }

  const res = await fetch(`${API}/bot${env.BOT_TOKEN}/${action}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return json(await res.json().catch(() => ({ ok: false, status: res.status })), res.status);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/healthz') return new Response('ok');
    if (url.pathname === '/setup') return setup(request, env, url);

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

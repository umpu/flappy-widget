import { WIDGET } from './widget.js';

const API = 'https://api.telegram.org';

function equal(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function payload(chatId, env, overrides = {}) {
  const body = { chat_id: chatId, html: WIDGET, allow_queries: false };
  // По докам width/height необязательны: 0 вне диапазона клампа (200.. и 50..600).
  const w = Number(env.WIDGET_WIDTH);
  const h = Number(env.WIDGET_HEIGHT);
  if (Number.isFinite(w) && w > 0) body.width = w;
  if (Number.isFinite(h) && h > 0) body.height = h;
  return { ...body, ...overrides };
}

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });

// Служебные вызовы к Telegram из самого Worker: с машины разработчика api.telegram.org
// может быть недоступен, а Cloudflare до него дотягивается всегда.
async function setup(request, env, url) {
  if (request.method !== 'POST') return json({ error: 'method not allowed' }, 405);
  if (!equal(request.headers.get('X-Setup-Token'), env.WEBHOOK_SECRET)) return json({ error: 'forbidden' }, 403);

  const req = await request.json().catch(() => ({}));
  const { action } = req;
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
    case 'sendTest': {
      const { chat_id, overrides } = req;
      if (!chat_id) return json({ error: 'chat_id required' }, 400);
      const r = await fetch(`${API}/bot${env.BOT_TOKEN}/sendWidget`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload(chat_id, env, overrides || {})),
      });
      return json(await r.json().catch(() => ({ ok: false, status: r.status })), r.status);
    }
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

// Документация Telegram: с машины разработчика недоступна, из Worker — доступна.
const DOC_HOSTS = new Set(['core.telegram.org']);

async function fetchDoc(request, env) {
  if (request.method !== 'POST') return json({ error: 'method not allowed' }, 405);
  if (!equal(request.headers.get('X-Setup-Token'), env.WEBHOOK_SECRET)) return json({ error: 'forbidden' }, 403);

  const req = await request.json().catch(() => ({}));
  const { target, from = 0, len = 400000 } = req;
  let parsed;
  try {
    parsed = new URL(String(target));
  } catch {
    return json({ error: 'bad url' }, 400);
  }
  if (!DOC_HOSTS.has(parsed.hostname)) return json({ error: 'host not allowed' }, 400);

  const res = await fetch(parsed.toString());
  const text = await res.text();
  const start = Math.max(0, Number(from) || 0);
  const size = Math.min(400000, Math.max(1, Number(len) || 400000));
  return new Response(text.slice(start, start + size), {
    status: res.status,
    headers: {
      'Content-Type': res.headers.get('Content-Type') || 'text/plain',
      'X-Total-Length': String(text.length),
    },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/healthz') return new Response('ok');
    if (url.pathname === '/play') {
      return new Response(WIDGET, {
        headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=300' },
      });
    }
    if (url.pathname === '/setup') return setup(request, env, url);
    if (url.pathname === '/fetch') return fetchDoc(request, env);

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
      body: JSON.stringify(payload(message.chat.id, env)),
    });

    const data = await res.json().catch(() => ({}));
    if (res.ok && data.ok) {
      await env.SENT.put(chatId, String(data.result.message_id));
    } else {
      console.log('sendWidget failed', res.status, 'chat', chatId, JSON.stringify(data).slice(0, 400));
    }
    return new Response('ok');
  },
};

import { test } from 'node:test';
import assert from 'node:assert/strict';
import handler from '../src/index.js';

const SECRET = 's3cret';
const url = 'https://bot.example.workers.dev/hook';

function kv() {
  const store = new Map();
  return {
    store,
    get: async (k) => (store.has(k) ? store.get(k) : null),
    put: async (k, v) => void store.set(k, v),
  };
}

function env(over = {}) {
  return { BOT_TOKEN: '123:abc', WEBHOOK_SECRET: SECRET, HOOK_PATH: '/hook', SENT: kv(), ...over };
}

function hook(body, { secret = SECRET, path = '/hook', method = 'POST' } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (secret !== null) headers['X-Telegram-Bot-Api-Secret-Token'] = secret;
  return new Request(`https://bot.example.workers.dev${path}`, {
    method,
    headers,
    body: method === 'POST' ? JSON.stringify(body) : undefined,
  });
}

const privateMessage = (id = 42) => ({ update_id: 1, message: { chat: { id, type: 'private' }, text: 'hi' } });

function stubFetch(response = { ok: true, result: { message_id: 777 } }) {
  const calls = [];
  globalThis.fetch = async (input, init) => {
    calls.push({ url: String(input), body: JSON.parse(init.body) });
    return { ok: true, status: 200, json: async () => response };
  };
  return calls;
}

test('/healthz отвечает ok без секрета', async () => {
  const res = await handler.fetch(new Request('https://bot.example.workers.dev/healthz'), env());
  assert.equal(res.status, 200);
  assert.equal(await res.text(), 'ok');
});

test('чужой секрет — 403 и никаких запросов к Telegram', async () => {
  const calls = stubFetch();
  const res = await handler.fetch(hook(privateMessage(), { secret: 'wrong' }), env());
  assert.equal(res.status, 403);
  assert.equal(calls.length, 0);
});

test('без секрета в заголовке — 403', async () => {
  const calls = stubFetch();
  const res = await handler.fetch(hook(privateMessage(), { secret: null }), env());
  assert.equal(res.status, 403);
  assert.equal(calls.length, 0);
});

test('новый чат получает виджет, chat_id сохраняется в KV', async () => {
  const calls = stubFetch();
  const e = env();
  const res = await handler.fetch(hook(privateMessage(42)), e);
  assert.equal(res.status, 200);
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /\/sendWidget$/);
  assert.equal(calls[0].body.chat_id, 42);
  assert.equal(calls[0].body.allow_queries, false);
  assert.ok(calls[0].body.html.includes('<'), 'HTML виджета попал в тело запроса');
  assert.equal('width' in calls[0].body, false, 'без WIDGET_WIDTH размеры не отправляются');
  assert.equal('height' in calls[0].body, false, 'без WIDGET_HEIGHT размеры не отправляются');
  assert.equal(e.SENT.store.get('42'), '777');
});

test('повторное сообщение тому же чату не отправляет виджет второй раз', async () => {
  const calls = stubFetch();
  const e = env();
  e.SENT.store.set('42', '777');
  const res = await handler.fetch(hook(privateMessage(42)), e);
  assert.equal(res.status, 200);
  assert.equal(calls.length, 0);
});

test('сообщение в группе игнорируется', async () => {
  const calls = stubFetch();
  const res = await handler.fetch(
    hook({ update_id: 2, message: { chat: { id: -100, type: 'group' }, text: 'hi' } }),
    env(),
  );
  assert.equal(res.status, 200);
  assert.equal(calls.length, 0);
});

test('ошибка Telegram не пишется в KV, вебхуку всё равно отвечаем 200', async () => {
  const calls = stubFetch({ ok: false, description: 'WIDGET_INVALID' });
  const e = env();
  const res = await handler.fetch(hook(privateMessage(7)), e);
  assert.equal(calls.length, 1);
  assert.equal(res.status, 200);
  assert.equal(e.SENT.store.has('7'), false);
});

test('чужой путь — 404, не POST — 405', async () => {
  const calls = stubFetch();
  const wrongPath = await handler.fetch(hook(privateMessage(), { path: '/other' }), env());
  assert.equal(wrongPath.status, 404);
  const getUnknown = await handler.fetch(hook(null, { method: 'GET', path: '/nope' }), env());
  assert.equal(getUnknown.status, 404);
  const wrongMethod = await handler.fetch(hook(null, { method: 'GET' }), env());
  assert.equal(wrongMethod.status, 405);
  assert.equal(calls.length, 0);
});

test('размеры пузыря берутся из окружения', async () => {
  const calls = stubFetch();
  await handler.fetch(hook(privateMessage(9)), env({ WIDGET_WIDTH: '320', WIDGET_HEIGHT: '480' }));
  assert.equal(calls[0].body.width, 320);
  assert.equal(calls[0].body.height, 480);
});

function setupRequest(body, { token = SECRET } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token !== null) headers['X-Setup-Token'] = token;
  return new Request('https://bot.example.workers.dev/setup', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
}

test('/setup без секрета — 403', async () => {
  const calls = stubFetch();
  const res = await handler.fetch(setupRequest({ action: 'getMe' }, { token: null }), env());
  assert.equal(res.status, 403);
  assert.equal(calls.length, 0);
});

test('/setup setWebhook строит адрес хука и секрет из окружения', async () => {
  const calls = stubFetch({ ok: true, result: true });
  const res = await handler.fetch(setupRequest({ action: 'setWebhook' }), env());
  assert.equal(res.status, 200);
  assert.match(calls[0].url, /\/setWebhook$/);
  assert.equal(calls[0].body.url, 'https://bot.example.workers.dev/hook');
  assert.equal(calls[0].body.secret_token, SECRET);
  assert.deepEqual(calls[0].body.allowed_updates, ['message']);
  assert.equal(await res.text(), '{"ok":true,"result":true}');
});

test('/setup getMe не подставляет тело и не отдаёт токен в ответе', async () => {
  const calls = stubFetch({ ok: true, result: { username: 'flappy_bot' } });
  const res = await handler.fetch(setupRequest({ action: 'getMe' }), env());
  assert.match(calls[0].url, /\/getMe$/);
  assert.deepEqual(calls[0].body, {});
  const text = await res.text();
  assert.ok(!text.includes('123:abc'), 'ответ не должен содержать токен');
  assert.match(text, /flappy_bot/);
});

test('/setup неизвестное действие — 400, без обращения к Telegram', async () => {
  const calls = stubFetch();
  const res = await handler.fetch(setupRequest({ action: 'purge' }), env());
  assert.equal(res.status, 400);
  assert.equal(calls.length, 0);
});

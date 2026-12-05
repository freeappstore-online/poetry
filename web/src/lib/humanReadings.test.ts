import { createHash } from 'node:crypto';
import { afterEach, expect, it, vi } from 'vitest';
const auth = vi.hoisted(() => ({ token: 'test-session', handleUnauthorized: vi.fn() }));
vi.mock('../fas', () => ({ fas: { auth } }));
import { myReadings, submitReading } from './humanReadings';
afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });

it('binds a submission to the exact reader text and publication permission', async () => {
  const fetcher = vi.fn(async () => new Response('{"id":"reading","status":"pending"}', { status: 201 }));
  vi.stubGlobal('fetch', fetcher);
  const text = 'Белеет парус одинокой\nВ тумане моря голубом!..';
  await submitReading('ru-parus', new Blob(['audio'], { type: 'audio/wav' }), '  My credit  ', text);
  const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
  const form = init.body as FormData;
  expect(url).toMatch(/\/readings\/ru-parus\/submissions$/);
  expect(init.headers).toMatchObject({ Authorization: 'Bearer test-session' });
  expect(form.get('consent')).toBe('CC-BY-4.0');
  expect(form.get('reader')).toBe('My credit');
  expect(form.get('textHash')).toBe(createHash('sha256').update(text).digest('hex'));
});

it('drops the rejected session so the contributor can sign in again', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 401 })));
  await expect(myReadings()).rejects.toThrow(/Sign in again/);
  expect(auth.handleUnauthorized).toHaveBeenCalledWith('test-session');
});

it('keeps an interrupted upload retry explicit because the server may already have received it', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
  const draft = new Blob(['recorded audio'], { type: 'audio/wav' });
  await expect(submitReading('ru-parus', draft, 'My credit', 'Exact poem text')).rejects.toThrow(
    /Your draft is still here.*Refresh status.*upload may already have arrived/,
  );
  expect(await draft.text()).toBe('recorded audio');
  expect(auth.handleUnauthorized).not.toHaveBeenCalled();
});

it('explains a disconnected status check without claiming the submission failed', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
  await expect(myReadings()).rejects.toThrow(/Refresh the latest status before retrying/);
  expect(auth.handleUnauthorized).not.toHaveBeenCalled();
});

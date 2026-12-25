import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { download } from './download.mjs';

const TAR_URL = 'https://example.test/normals.tar.gz';
let dir;
let dest;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'eric-download-'));
  dest = join(dir, 'normals.tar.gz');
});
afterEach(() => rmSync(dir, { recursive: true }));

/** Stands in for `https.get`: answers each URL with what `responses` makes for it. */
function server(responses) {
  const asked = [];
  const get = (url, onResponse) => {
    asked.push(url);
    const { statusCode = 200, headers = {}, body = [] } = responses[url]();
    onResponse(Object.assign(Readable.from(body), { statusCode, headers }));
    return { on: () => {} };
  };
  return { get, asked };
}

async function* cutOff() {
  yield 'x'.repeat(2_000_000);
  throw new Error('connection lost');
}

it('writes the whole file under its own name, and nothing else', async () => {
  const { get } = server({ [TAR_URL]: () => ({ body: ['whole ', 'file'] }) });
  await download(TAR_URL, dest, get);
  expect(readFileSync(dest, 'utf8')).toBe('whole file');
  expect(readdirSync(dir)).toEqual(['normals.tar.gz']);
});

it('leaves nothing to reuse when the connection drops partway', async () => {
  const { get } = server({ [TAR_URL]: () => ({ body: cutOff() }) });
  await expect(download(TAR_URL, dest, get)).rejects.toThrow('connection lost');
  expect(readdirSync(dir)).toEqual([]);
});

it('starts over from a part left by a run that was stopped', async () => {
  writeFileSync(`${dest}.part`, 'a longer part than the file itself');
  const { get } = server({ [TAR_URL]: () => ({ body: ['whole file'] }) });
  await download(TAR_URL, dest, get);
  expect(readFileSync(dest, 'utf8')).toBe('whole file');
  expect(readdirSync(dir)).toEqual(['normals.tar.gz']);
});

it('says which URL failed, and keeps the file already there', async () => {
  writeFileSync(dest, 'old');
  const { get } = server({ [TAR_URL]: () => ({ statusCode: 503 }) });
  await expect(download(TAR_URL, dest, get)).rejects.toThrow(`HTTP 503 for ${TAR_URL}`);
  expect(readFileSync(dest, 'utf8')).toBe('old');
});

it('fails when the request does', async () => {
  const get = () => ({
    on: (event, listener) => event === 'error' && queueMicrotask(() => listener(new Error('DNS'))),
  });
  await expect(download(TAR_URL, dest, get)).rejects.toThrow('DNS');
  expect(existsSync(dest)).toBe(false);
});

it('follows redirects, relative ones too', async () => {
  const { get, asked } = server({
    [TAR_URL]: () => ({ statusCode: 302, headers: { location: '/moved' } }),
    'https://example.test/moved': () => ({ body: ['moved'] }),
  });
  await download(TAR_URL, dest, get);
  expect(asked).toEqual([TAR_URL, 'https://example.test/moved']);
  expect(readFileSync(dest, 'utf8')).toBe('moved');
});

it('gives up on a redirect loop', async () => {
  const { get } = server({
    [TAR_URL]: () => ({ statusCode: 302, headers: { location: TAR_URL } }),
  });
  await expect(download(TAR_URL, dest, get)).rejects.toThrow('too many redirects');
});

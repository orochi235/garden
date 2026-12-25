import { createWriteStream } from 'node:fs';
import { rename, rm } from 'node:fs/promises';
import { get as httpsGet } from 'node:https';
import { pipeline } from 'node:stream/promises';

const MAX_REDIRECTS = 5;

/**
 * Downloads `url` to `destPath`, which appears only once it is whole, so a file found there can be
 * reused. `get` stands in for `https.get` in tests.
 */
export async function download(url, destPath, get = httpsGet) {
  const response = await follow(url, get);
  const part = `${destPath}.part`;
  try {
    // Rejects if the connection drops before the end.
    await pipeline(response, createWriteStream(part));
    await rename(part, destPath);
  } catch (error) {
    await rm(part, { force: true });
    throw error;
  }
}

async function follow(url, get) {
  let at = url;
  for (let hops = 0; hops <= MAX_REDIRECTS; hops++) {
    const response = await new Promise((resolve, reject) => {
      get(at, resolve).on('error', reject);
    });
    const { statusCode, headers } = response;
    if (statusCode === 200) return response;
    response.resume();
    if (statusCode < 300 || statusCode >= 400 || !headers.location) {
      throw new Error(`HTTP ${statusCode} for ${at}`);
    }
    at = new URL(headers.location, at).href;
  }
  throw new Error(`too many redirects from ${url}`);
}

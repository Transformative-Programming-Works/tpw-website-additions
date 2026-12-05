import { InputError } from './validation.js';

export class PayloadTooLarge extends InputError {}

export async function readJson(request) {
  // The Next adapter supplies a stream, but callers/tests may provide an object.
  if (request.body && typeof request.body === 'object') return request.body;
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += bytes.length;
    if (size > 1048576) throw new PayloadTooLarge('Submission is too large.');
    chunks.push(bytes);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw new InputError('Invalid JSON.'); }
}

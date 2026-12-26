import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/** A name for this very version of the rules. A page and a server may play together only when theirs are the same. */
export function rules(dir: string): string {
  const h = createHash('sha256'); for (const f of readdirSync(dir).filter((q) => q.endsWith('.ts')).sort()) h.update(f).update(readFileSync(join(dir, f), 'utf8').replaceAll('\r', ''));
  return h.digest('hex').slice(0, 12);
}

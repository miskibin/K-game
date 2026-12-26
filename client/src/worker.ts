import { desk, type Told } from './desk.ts';

const here = globalThis as unknown as { postMessage(m: unknown): void; onmessage: ((e: MessageEvent<Told>) => void) | null }, d = desk((m) => here.postMessage(m));
here.onmessage = (e) => d.hear(e.data);

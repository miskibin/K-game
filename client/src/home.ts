/** What the installed game tells its page (`desktop/preload.cjs`). In a browser there is nothing. */
declare global { interface Window { kaptury?: { server: string; confineCursor?: (on: boolean) => void } } }
export const APP = typeof window !== 'undefined' && !!window.kaptury;
/** Where the tables are: the server this page came from, or the one that the installed game knows. */
export const site = () => window.kaptury?.server ?? location.href.split(/[?#]/)[0];
export const socket = (path: string) => new URL(path, site()).href.replace(/^http/, 'ws');

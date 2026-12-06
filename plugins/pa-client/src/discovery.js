import { lstat, open } from 'node:fs/promises';
import { constants } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { PAClient } from './index.js';

export async function discover({
  home = process.env.DS_DOT_HOME ?? join(homedir(), '.ds-dot'),
  accountId = 'default',
  botId = 'main',
  platform = process.platform,
} = {}) {
  if (![accountId, botId].every(v => /^[a-zA-Z0-9_-]{1,80}$/.test(v))) throw new Error('invalid_owner');
  const filePath = join(home, 'accounts', accountId, 'bots', botId, 'gateway.json');
  const isWin = platform === 'win32';
  if (isWin) {
    const linkStat = await lstat(filePath);
    if (linkStat.isSymbolicLink()) throw new Error('unsafe_discovery');
  }
  const flags = constants.O_RDONLY | (isWin ? 0 : (constants.O_NOFOLLOW ?? 0));
  const file = await open(filePath, flags);
  let info;
  try {
    const stat = await file.stat();
    const posixUnsafe = !isWin && ((stat.mode & 0o077) || (process.getuid && stat.uid !== process.getuid()));
    if (!stat.isFile() || stat.size > 8192 || posixUnsafe) throw new Error('unsafe_discovery');
    info = JSON.parse(await file.readFile('utf8'));
  } finally { await file.close(); }
  const url = new URL(info.url);
  if (info.version !== 1 || url.protocol !== 'http:' || url.hostname !== '127.0.0.1' || !url.port || url.username || url.password || url.pathname !== '/' || url.search || url.hash
    || !/^[a-zA-Z0-9_-]{43}$/.test(info.token) || info.account_id !== accountId || info.bot_id !== botId) throw new Error('invalid_discovery');
  const client = new PAClient(info); const health = await client.health({ signal: AbortSignal.timeout(3000) });
  if (health.session_id !== info.session_id || health.pid !== info.pid) throw new Error('stale_discovery');
  return client;
}

import { open } from 'node:fs/promises';
import { constants } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { PAClient } from './index.js';
export async function discover({ home = process.env.DS_DOT_HOME ?? join(homedir(), '.ds-dot'), accountId = 'default', botId = 'main' } = {}) {
  if (![accountId, botId].every(v => /^[a-zA-Z0-9_-]{1,80}$/.test(v))) throw new Error('invalid_owner');
  const file = await open(join(home, 'accounts', accountId, 'bots', botId, 'gateway.json'), constants.O_RDONLY | constants.O_NOFOLLOW);
  let info;
  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.size > 8192 || (stat.mode & 0o077) || (process.getuid && stat.uid !== process.getuid())) throw new Error('unsafe_discovery');
    info = JSON.parse(await file.readFile('utf8'));
  } finally { await file.close(); }
  const url = new URL(info.url);
  if (info.version !== 1 || url.protocol !== 'http:' || url.hostname !== '127.0.0.1' || !url.port || url.username || url.password || url.pathname !== '/' || url.search || url.hash
    || !/^[a-zA-Z0-9_-]{43}$/.test(info.token) || info.account_id !== accountId || info.bot_id !== botId) throw new Error('invalid_discovery');
  const client = new PAClient(info); const health = await client.health({ signal: AbortSignal.timeout(3000) });
  if (health.session_id !== info.session_id || health.pid !== info.pid) throw new Error('stale_discovery');
  return client;
}

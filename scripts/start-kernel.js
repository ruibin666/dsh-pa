#!/usr/bin/env node
import { startKernel } from './kernel.js';
let kernel;
try {
  kernel = await startKernel({ port: Number(process.env.PA_PORT ?? 0), accountId: process.env.PA_ACCOUNT_ID, botId: process.env.PA_BOT_ID });
  console.log(JSON.stringify({ event: 'kernel.ready', url: kernel.gateway.discovery.url, discovery: kernel.gateway.discoveryPath, session_id: kernel.core.sessionId }));
} catch (error) {
  console.error(JSON.stringify({ event: 'kernel.failed', code: error.code ?? error.message }));
  process.exitCode = 1;
}
let stopping = false;
async function stop() {
  if (stopping || !kernel) return;
  stopping = true;
  try { await kernel.close(); }
  catch (error) { console.error(JSON.stringify({ event: 'kernel.shutdown_failed', code: error.code ?? 'shutdown_failed' })); process.exitCode = 1; }
}
process.once('SIGINT', stop); process.once('SIGTERM', stop);

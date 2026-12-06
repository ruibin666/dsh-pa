#!/usr/bin/env node
import { createInterface } from 'node:readline/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { discover } from '@personal-agent/client/discovery';

const action = process.argv[2] ?? 'status';
const platform = process.argv[3] ?? 'weixin';

async function api(client, path, { method = 'GET', body } = {}) {
  const res = await fetch(`${client.url}${path}`, {
    method,
    headers: {
      authorization: `Bearer ${client.token}`,
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error ?? `http_${res.status}`);
  return data;
}

async function readPin() {
  const rl = createInterface({ input: process.stdin, output: process.stderr });
  try {
    return (await rl.question('WeChat verification code (PIN): ')).trim();
  } finally {
    rl.close();
  }
}

async function main() {
  const client = await discover();
  if (action === 'status') {
    const data = await api(client, '/api/v1/channels');
    console.log(JSON.stringify(data, null, 2));
    return;
  }
  if (action === 'unbind' || action === 'enable' || action === 'disable' || action === 'verify') {
    const data = await api(client, `/api/v1/channels/${platform}/${action}`, { method: 'POST', body: {} });
    console.log(JSON.stringify(data, null, 2));
    return;
  }
  if (action !== 'login') {
    console.error('Usage: node scripts/im-login.js <login|status|verify|enable|disable|unbind> [weixin]');
    process.exit(1);
  }

  let started = await api(client, `/api/v1/channels/${platform}/pairing/start`, { method: 'POST', body: {} });
  console.log('\nScan this QR URL with WeChat to link Personal Agent:');
  console.log(started.qr_url);
  console.log(`(Expires at ${started.expires_at})\n`);

  let pin;
  let scanned = false;
  while (true) {
    const res = await api(client, `/api/v1/channels/${platform}/pairing/poll`, {
      method: 'POST',
      body: { pairing_id: started.pairing_id, ...(pin ? { pin } : {}) },
    });
    pin = undefined;
    if (res.status === 'confirmed') {
      console.log('WeChat linked successfully!');
      console.log(JSON.stringify(res.channel, null, 2));
      return;
    }
    if (res.status === 'scanned' && !scanned) {
      scanned = true;
      console.log('Scanned. Confirm the connection in WeChat...');
    } else if (res.status === 'pin_required') {
      pin = await readPin();
      continue;
    } else if (res.status === 'expired' || res.status === 'blocked') {
      console.log(`Pairing ${res.status}. Requesting a fresh QR code...`);
      started = await api(client, `/api/v1/channels/${platform}/pairing/start`, { method: 'POST', body: {} });
      scanned = false;
      console.log(started.qr_url);
      continue;
    } else if (res.status === 'already_bound') {
      throw new Error('QR code is already bound. Run login again.');
    }
    await delay(1000);
  }
}

main().catch(err => {
  console.error('IM CLI failed:', err?.message ?? err);
  process.exit(1);
});

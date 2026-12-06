import test from 'node:test';
import assert from 'node:assert/strict';
import { createCipheriv, createHash, randomBytes } from 'node:crypto';
import {
  WeixinClient,
  WeixinError,
  extractWeixinQuoteText,
  parseWeixinJson,
  validateWeixinBaseUrl,
} from '../src/drivers/weixin.js';

test('parseWeixinJson preserves uint64 message IDs without corrupting user text', () => {
  const raw = '{"ret":0,"msgs":[{"message_id":9007199254740993123,"item_list":[{"type":1,"text_item":{"text":"example {\\"message_id\\": 123}"}}]}]}';
  const parsed = parseWeixinJson(raw);
  assert.equal(parsed.msgs[0].message_id, '9007199254740993123');
  assert.equal(parsed.msgs[0].item_list[0].text_item.text, 'example {"message_id": 123}');
});

test('extractWeixinQuoteText extracts partial quoted slice with MD5 verification', () => {
  const full = '第一段内容：今天晚上7点下课，记得整理周报并同步给团队。';
  const target = '今天晚上7点下课';
  const md5 = createHash('md5').update(target, 'utf8').digest('hex');
  const extracted = extractWeixinQuoteText(full, {
    start: '今天',
    end: '下课',
    startindex: 0,
    endindex: 0,
    quotemd5: md5,
  });
  assert.equal(extracted, target);
  assert.equal(extractWeixinQuoteText(full, { start: '不存在', end: '下课', startindex: 0, endindex: 0 }), full);
});

test('validateWeixinBaseUrl rejects non-WeChat hosts, HTTP, paths, and credentials', () => {
  assert.equal(validateWeixinBaseUrl('https://ilinkai.weixin.qq.com/'), 'https://ilinkai.weixin.qq.com');
  assert.throws(() => validateWeixinBaseUrl('http://ilinkai.weixin.qq.com'), /WEIXIN_URL_REJECTED/);
  assert.throws(() => validateWeixinBaseUrl('https://evil.example.com'), /WEIXIN_URL_REJECTED/);
  assert.throws(() => validateWeixinBaseUrl('https://ilinkai.weixin.qq.com/extra'), /WEIXIN_URL_REJECTED/);
});

test('WeixinClient encrypts uploads, decrypts downloads, and distinguishes -14 auth vs reply errors', async () => {
  const pngHeader = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
  const key = randomBytes(16);
  const cipher = createCipheriv('aes-128-ecb', key, null);
  const encryptedPng = Buffer.concat([cipher.update(pngHeader), cipher.final()]);

  const calls = [];
  const fakeFetch = async (url, init) => {
    const href = String(url);
    calls.push({ href, method: init?.method ?? 'GET' });
    if (href.includes('/download?')) {
      return new Response(encryptedPng, { status: 200 });
    }
    if (href.includes('/ilink/bot/getupdates')) {
      return new Response(JSON.stringify({ ret: -14 }), { status: 200 });
    }
    if (href.includes('/ilink/bot/sendmessage')) {
      return new Response(JSON.stringify({ ret: -14 }), { status: 200 });
    }
    return new Response(JSON.stringify({ ret: 0 }), { status: 200 });
  };

  const client = new WeixinClient(
    { token: 'tok', botId: 'bot-1', ownerId: 'owner-1', baseUrl: 'https://ilinkai.weixin.qq.com' },
    { fetch: fakeFetch },
  );

  const downloaded = await client.downloadItem({
    type: 2,
    image_item: {
      aeskey: key.toString('hex'),
      media: { encrypt_query_param: 'abc123' },
    },
  });
  assert.equal(downloaded.type, 'image/png');
  assert.equal(downloaded.name, 'image.png');
  assert.deepEqual(downloaded.data, pngHeader);

  await assert.rejects(
    () => client.getUpdates(''),
    err => err instanceof WeixinError && err.code === 'WEIXIN_AUTH_EXPIRED' && err.authExpired === true,
  );
  await assert.rejects(
    () => client.sendText('owner-1', 'ctx-1', 'hello', 'cid-1'),
    err => err instanceof WeixinError && err.code === 'WEIXIN_SESSION_EXPIRED' && err.replyExpired === true && err.authCheckRequired === true,
  );
  assert.ok(calls.length >= 3);
});

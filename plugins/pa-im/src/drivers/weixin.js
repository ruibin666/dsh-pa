import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

// Wire contract: https://github.com/Tencent/openclaw-weixin/blob/main/docs/protocol.md
const API_ORIGIN = 'https://ilinkai.weixin.qq.com';
const CDN_ORIGIN = 'https://novac2c.cdn.weixin.qq.com/c2c';
const VERSION = '3.0.1/personal-agent-0.1.0';
const APP_VERSION = String((3 << 16) | 1);
const JSON_LIMIT = 2 * 1024 * 1024;
export const WEIXIN_MAX_MEDIA_BYTES = 20 * 1024 * 1024;

export function extractWeixinQuoteText(text, partial) {
  if (
    !text || !partial?.start || !partial.end
    || !Number.isInteger(partial.startindex) || !Number.isInteger(partial.endindex)
    || partial.startindex < 0 || partial.endindex < 0
  ) return text;
  // Indices count non-overlapping occurrences of the boundary strings, not character offsets.
  const nthIndex = (value, occurrence, from = 0) => {
    let position = from;
    for (let current = 0; current <= occurrence; current++) {
      position = text.indexOf(value, position);
      if (position < 0) return -1;
      if (current < occurrence) position += value.length;
    }
    return position;
  };
  const start = nthIndex(partial.start, partial.startindex);
  if (start < 0) return text;
  // Tencent supports global and start-relative end occurrence counts; the hash disambiguates them.
  for (const end of [
    nthIndex(partial.end, partial.endindex),
    nthIndex(partial.end, partial.endindex, start + partial.start.length),
  ]) {
    if (end < start) continue;
    const selected = text.slice(start, end + partial.end.length);
    if (!partial.quotemd5 || createHash('md5').update(selected, 'utf8').digest('hex') === String(partial.quotemd5).toLowerCase()) {
      return selected;
    }
  }
  return text;
}

export class WeixinError extends Error {
  constructor(
    code,
    outcome = 'failed',
    authExpired = false,
    replyExpired = false,
    authCheckRequired = false,
  ) {
    super(code);
    this.name = 'WeixinError';
    this.code = code;
    this.outcome = outcome;
    this.authExpired = authExpired;
    this.replyExpired = replyExpired;
    this.authCheckRequired = authCheckRequired;
  }
}

function allowedUrl(value, kind) {
  let url;
  try { url = new URL(value); } catch { throw new WeixinError('WEIXIN_URL_REJECTED'); }
  const suffix = kind === 'api' ? '.weixin.qq.com' : '.cdn.weixin.qq.com';
  if (
    url.protocol !== 'https:'
    || !url.hostname.endsWith(suffix)
    || url.username || url.password
    || (url.port && url.port !== '443')
    || url.hash
  ) throw new WeixinError('WEIXIN_URL_REJECTED');
  return url;
}

export function validateWeixinBaseUrl(value) {
  const url = allowedUrl(value, 'api');
  if (url.pathname !== '/' || url.search) throw new WeixinError('WEIXIN_URL_REJECTED');
  return url.origin;
}

function headers(token, json = true) {
  return {
    'iLink-App-Id': 'bot',
    'iLink-App-ClientVersion': APP_VERSION,
    ...(json ? {
      'Content-Type': 'application/json',
      AuthorizationType: 'ilink_bot_token',
      'X-WECHAT-UIN': Buffer.from(String(randomBytes(4).readUInt32BE())).toString('base64'),
    } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

// Tokenize strings as complete units first, so a quoted JSON example in user text is untouched.
// JSON.parse would otherwise round uint64 IDs before a reviver sees them.
export function parseWeixinJson(text) {
  let idValue = false;
  const lossless = text.replace(/"(?:\\.|[^"\\])*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g, (token, offset) => {
    if (token.startsWith('"')) {
      idValue = ['message_id', 'msg_id', 'svr_id'].includes(JSON.parse(token)) && /^\s*:/.test(text.slice(offset + token.length));
      return token;
    }
    const quote = idValue;
    idValue = false;
    return quote && /^\d+$/.test(token) ? JSON.stringify(token) : token;
  });
  const value = JSON.parse(lossless);
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new WeixinError('WEIXIN_INVALID_RESPONSE');
  return value;
}

async function request(options, url, init, { timeoutMs = 15_000, limit = JSON_LIMIT, sending = false } = {}) {
  if (options.signal?.aborted) throw new WeixinError('WEIXIN_ABORTED');
  const timeout = AbortSignal.timeout(timeoutMs);
  const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
  try {
    const response = await (options.fetch ?? fetch)(url, { ...init, signal, redirect: 'error' });
    if (!response.ok) {
      await response.body?.cancel();
      throw new WeixinError(
        `WEIXIN_HTTP_${response.status}`,
        sending && response.status >= 500 ? 'unknown' : 'failed',
        response.status === 401,
      );
    }
    const reader = response.body?.getReader();
    const chunks = [];
    let length = 0;
    if (reader) {
      try {
        while (true) {
          const chunk = await reader.read();
          if (chunk.done) break;
          length += chunk.value.length;
          if (length > limit) {
            await reader.cancel();
            throw new WeixinError('WEIXIN_RESPONSE_TOO_LARGE', sending ? 'unknown' : 'failed');
          }
          chunks.push(chunk.value);
        }
      } finally { reader.releaseLock(); }
    }
    signal.throwIfAborted();
    return { response, data: Buffer.concat(chunks, length) };
  } catch (error) {
    if (error instanceof WeixinError) throw error;
    const code = options.signal?.aborted
      ? 'WEIXIN_ABORTED'
      : timeout.aborted || (error instanceof Error && error.name === 'TimeoutError')
        ? 'WEIXIN_TIMEOUT'
        : 'WEIXIN_NETWORK_ERROR';
    // Do not include fetch causes, URLs, response bodies, PINs or credentials in errors.
    throw new WeixinError(code, sending ? 'unknown' : 'failed');
  }
}

async function jsonRequest(options, url, init, timeoutMs = 15_000, sending = false) {
  const { data } = await request(options, url, init, { timeoutMs, sending });
  let result;
  try { result = parseWeixinJson(data.toString('utf8')); }
  catch { throw new WeixinError('WEIXIN_INVALID_RESPONSE', sending ? 'unknown' : 'failed'); }
  const codes = [result.ret, result.errcode];
  const code = codes.includes(-14) ? -14 : codes.find(value => typeof value === 'number' && value !== 0);
  if (typeof code === 'number') {
    // A send rejection does not distinguish expired bot authentication from reply context.
    // Hold that delivery, and let the sole getupdates consumer establish account health.
    if (code === -14) throw new WeixinError(sending ? 'WEIXIN_SESSION_EXPIRED' : 'WEIXIN_AUTH_EXPIRED', 'failed', !sending, sending, sending);
    throw new WeixinError(code === -2 ? 'WEIXIN_RATE_LIMITED' : `WEIXIN_API_${code}`);
  }
  return result;
}

export async function startWeixinPairing(options = {}) {
  const result = await jsonRequest(options, new URL('/ilink/bot/get_bot_qrcode?bot_type=3', API_ORIGIN), {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ local_token_list: (options.localTokens ?? []).slice(0, 10) }),
  });
  if (typeof result.qrcode !== 'string' || !result.qrcode || typeof result.qrcode_img_content !== 'string' || !result.qrcode_img_content) {
    throw new WeixinError('WEIXIN_INVALID_QR_RESPONSE');
  }
  return { qrCode: result.qrcode, qrUrl: result.qrcode_img_content, baseUrl: API_ORIGIN };
}

export async function pollWeixinPairing(pairing, options = {}) {
  const url = new URL('/ilink/bot/get_qrcode_status', validateWeixinBaseUrl(pairing.baseUrl));
  url.searchParams.set('qrcode', pairing.qrCode);
  if (options.pin) {
    if (!/^\d{1,32}$/.test(options.pin)) throw new WeixinError('WEIXIN_INVALID_PIN');
    url.searchParams.set('verify_code', options.pin);
  }
  const result = await jsonRequest(options, url, { headers: headers(undefined, false) }, 35_000);
  const status = result.status;
  if (typeof status === 'string' && status.includes('need_verifycode')) return { status: 'pin_required' };
  switch (status) {
    case 'wait': return { status: 'waiting' };
    case 'scaned': return { status: 'scanned' };
    case 'expired': return { status: 'expired' };
    case 'verify_code_blocked': return { status: 'blocked' };
    case 'binded_redirect': return { status: 'already_bound' };
    case 'scaned_but_redirect':
      if (typeof result.redirect_host !== 'string' || !/^[a-zA-Z0-9.-]+$/.test(result.redirect_host)) throw new WeixinError('WEIXIN_URL_REJECTED');
      return { status: 'redirect', baseUrl: validateWeixinBaseUrl(`https://${result.redirect_host}`) };
    case 'confirmed': {
      if (![result.bot_token, result.ilink_bot_id, result.ilink_user_id].every(value => typeof value === 'string' && value.trim())) {
        throw new WeixinError('WEIXIN_INCOMPLETE_CREDENTIALS');
      }
      return {
        status: 'confirmed',
        credentials: {
          token: result.bot_token,
          botId: result.ilink_bot_id,
          ownerId: result.ilink_user_id,
          baseUrl: validateWeixinBaseUrl(typeof result.baseurl === 'string' && result.baseurl ? result.baseurl : API_ORIGIN),
        },
      };
    }
    default: throw new WeixinError('WEIXIN_UNKNOWN_PAIRING_STATUS');
  }
}

function filename(name) {
  return (String(name ?? '').split(/[\\/]/).pop() ?? '').replace(/[\x00-\x1f\x7f]/g, '').slice(0, 240) || 'attachment';
}

function mediaKey(rawHex, encoded) {
  if (rawHex) {
    if (!/^[a-fA-F0-9]{32}$/.test(rawHex)) throw new WeixinError('WEIXIN_INVALID_MEDIA_KEY');
    return Buffer.from(rawHex, 'hex');
  }
  if (!encoded) return null;
  const decoded = Buffer.from(encoded, 'base64');
  if (decoded.length === 16) return decoded;
  if (decoded.length === 32 && /^[a-fA-F0-9]{32}$/.test(decoded.toString())) return Buffer.from(decoded.toString(), 'hex');
  throw new WeixinError('WEIXIN_INVALID_MEDIA_KEY');
}

function imageType(data) {
  if (data.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return { name: 'image.png', type: 'image/png' };
  if (data[0] === 0xff && data[1] === 0xd8) return { name: 'image.jpg', type: 'image/jpeg' };
  if (/^GIF8[79]a$/.test(data.subarray(0, 6).toString())) return { name: 'image.gif', type: 'image/gif' };
  if (data.subarray(0, 4).toString() === 'RIFF' && data.subarray(8, 12).toString() === 'WEBP') return { name: 'image.webp', type: 'image/webp' };
  return { name: 'image.bin', type: 'application/octet-stream' };
}

export class WeixinClient {
  constructor(credentials, options = {}) {
    this.credentials = { ...credentials, baseUrl: validateWeixinBaseUrl(credentials.baseUrl) };
    this.options = options;
    this.pollTimeoutMs = 35_000;
  }

  post(path, body, sending = false, timeoutMs = 15_000) {
    return jsonRequest(this.options, new URL(`/ilink/bot/${path}`, this.credentials.baseUrl), {
      method: 'POST',
      headers: headers(this.credentials.token),
      body: JSON.stringify({ ...body, base_info: { channel_version: VERSION, bot_agent: 'PersonalAgent/0.1.0' } }),
    }, timeoutMs, sending);
  }

  async getUpdates(cursor) {
    // Allow the server's long poll to complete before the client deadline, including transit time.
    const response = await this.post('getupdates', { get_updates_buf: cursor }, false, this.pollTimeoutMs + 5000);
    if (!Array.isArray(response.msgs)) throw new WeixinError('WEIXIN_INVALID_RESPONSE');
    for (const message of response.msgs) {
      if (!message || typeof message !== 'object' || typeof message.message_id !== 'string' || !/^\d+$/.test(message.message_id)) {
        throw new WeixinError('WEIXIN_INVALID_MESSAGE_ID');
      }
    }
    const suggested = response.longpolling_timeout_ms;
    if (typeof suggested === 'number' && Number.isFinite(suggested) && suggested > 0) {
      this.pollTimeoutMs = Math.min(120_000, Math.max(5_000, suggested));
    }
    return {
      cursor: typeof response.get_updates_buf === 'string' && response.get_updates_buf ? response.get_updates_buf : cursor,
      messages: response.msgs,
      pollTimeoutMs: this.pollTimeoutMs,
    };
  }

  async sendItem(peer, contextToken, item, clientId) {
    if (!peer || !clientId) throw new WeixinError('WEIXIN_INVALID_SEND_TARGET');
    if (!contextToken) throw new WeixinError('WEIXIN_REPLY_CONTEXT_REQUIRED', 'failed', false, true);
    const response = await this.post('sendmessage', {
      msg: {
        from_user_id: '',
        to_user_id: peer,
        client_id: clientId,
        message_type: 2,
        message_state: 2,
        context_token: contextToken,
        item_list: [item],
      },
    }, true);
    return { clientId, ...(typeof response.message_id === 'string' ? { messageId: response.message_id } : {}) };
  }

  sendText(peer, contextToken, text, clientId) {
    if (!String(text ?? '').trim()) return Promise.reject(new WeixinError('WEIXIN_EMPTY_TEXT'));
    return this.sendItem(peer, contextToken, { type: 1, text_item: { text } }, clientId);
  }

  async downloadItem(item, timeoutMs = 60_000) {
    const part = item.type === 2 ? item.image_item
      : item.type === 3 ? item.voice_item
        : item.type === 4 ? item.file_item
          : item.type === 5 ? item.video_item : null;
    if (!part) return null;
    const media = part.media;
    const key = mediaKey(item.type === 2 ? item.image_item?.aeskey : undefined, media?.aes_key);
    if (!key && item.type !== 2) throw new WeixinError('WEIXIN_MEDIA_KEY_REQUIRED');
    const source = media?.full_url
      || (item.type === 2 ? item.image_item?.url : undefined)
      || (media?.encrypt_query_param ? `${CDN_ORIGIN}/download?encrypted_query_param=${encodeURIComponent(media.encrypt_query_param)}` : '');
    if (!source) throw new WeixinError('WEIXIN_MEDIA_URL_REQUIRED');
    const { data: downloaded } = await request(this.options, allowedUrl(source, 'cdn'), {}, { timeoutMs, limit: WEIXIN_MAX_MEDIA_BYTES + 16 });
    let data = downloaded;
    if (key) {
      try {
        const decipher = createDecipheriv('aes-128-ecb', key, null);
        data = Buffer.concat([decipher.update(downloaded), decipher.final()]);
      } catch { throw new WeixinError('WEIXIN_MEDIA_DECRYPT_FAILED'); }
    }
    if (data.length > WEIXIN_MAX_MEDIA_BYTES) throw new WeixinError('WEIXIN_MEDIA_TOO_LARGE');
    if (item.type === 2) return { ...imageType(data), data };
    if (item.type === 5) return { name: 'video.mp4', type: 'video/mp4', data };
    if (item.type === 3) {
      const formats = {
        1: { name: 'voice.pcm', type: 'audio/L16' },
        2: { name: 'voice.adpcm', type: 'audio/adpcm' },
        4: { name: 'voice.spx', type: 'audio/speex' },
        5: { name: 'voice.amr', type: 'audio/amr' },
        6: { name: 'voice.silk', type: 'audio/silk' },
        7: { name: 'voice.mp3', type: 'audio/mpeg' },
        8: { name: 'voice.ogg', type: 'audio/ogg' },
      };
      const format = formats[item.voice_item?.encode_type ?? 6] ?? { name: 'voice.bin', type: 'application/octet-stream' };
      return { ...format, data };
    }
    return { name: filename(item.file_item?.file_name ?? 'attachment'), type: 'application/octet-stream', data };
  }

  async sendFile(peer, contextToken, file, clientId) {
    if (!contextToken) throw new WeixinError('WEIXIN_REPLY_CONTEXT_REQUIRED', 'failed', false, true);
    if (!peer || !clientId) throw new WeixinError('WEIXIN_INVALID_SEND_TARGET');
    if (!file.data.length || file.data.length > WEIXIN_MAX_MEDIA_BYTES) throw new WeixinError('WEIXIN_MEDIA_TOO_LARGE');
    const kind = file.type.startsWith('image/') ? 1 : file.type.startsWith('video/') ? 2 : 3;
    const key = randomBytes(16);
    const filekey = randomBytes(16).toString('hex');
    const cipher = createCipheriv('aes-128-ecb', key, null);
    const encrypted = Buffer.concat([cipher.update(file.data), cipher.final()]);
    const upload = await this.post('getuploadurl', {
      filekey,
      media_type: kind,
      to_user_id: peer,
      rawsize: file.data.length,
      rawfilemd5: createHash('md5').update(file.data).digest('hex'),
      filesize: encrypted.length,
      no_need_thumb: true,
      aeskey: key.toString('hex'),
    });
    const source = typeof upload.upload_full_url === 'string' && upload.upload_full_url
      ? upload.upload_full_url
      : typeof upload.upload_param === 'string' && upload.upload_param
        ? `${CDN_ORIGIN}/upload?encrypted_query_param=${encodeURIComponent(upload.upload_param)}&filekey=${filekey}`
        : '';
    if (!source) throw new WeixinError('WEIXIN_UPLOAD_URL_REQUIRED');
    // Uploading is not delivery: failures here can be retried without duplicating a chat message.
    const { response } = await request(this.options, allowedUrl(source, 'cdn'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: new Uint8Array(encrypted),
    }, { timeoutMs: 60_000 });
    const param = response.headers.get('x-encrypted-param');
    if (response.status !== 200 || !param) throw new WeixinError('WEIXIN_UPLOAD_INCOMPLETE');
    const media = { encrypt_query_param: param, aes_key: Buffer.from(key.toString('hex')).toString('base64'), encrypt_type: 1 };
    const item = kind === 1
      ? { type: 2, image_item: { media, mid_size: encrypted.length } }
      : kind === 2
        ? { type: 5, video_item: { media, video_size: encrypted.length } }
        : { type: 4, file_item: { media, file_name: filename(file.name), len: String(file.data.length) } };
    return this.sendItem(peer, contextToken, item, clientId);
  }

  async notifyStart() { await this.post('msg/notifystart', {}); }
  async notifyStop() { await this.post('msg/notifystop', {}); }
}

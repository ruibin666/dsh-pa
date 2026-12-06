import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { parse } from 'yaml';

// Read the native managed credential reference; never copy tokens into PA storage.
export async function modelFromEnvironment(env = process.env) {
  const baseURL = env.PA_MODEL_BASE_URL ?? 'https://api.deepseek.com';
  const url = new URL(baseURL);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname))) throw new Error('model_endpoint_requires_https');
  const ref = env.PA_CREDENTIAL_REF ?? 'DEEPSEEK_API_KEY';
  const file = env.PA_CREDENTIALS_FILE ?? join(homedir(), '.dsh', '.credentials.yaml');
  let managed;
  try { managed = parse(await readFile(file, 'utf8'))?.refs?.[ref]; }
  catch (error) { if (error.code !== 'ENOENT') throw new Error('credential_store_unreadable'); }
  const apiKey = env.PA_MODEL_API_KEY ?? managed ?? env[ref];
  if (typeof apiKey !== 'string' || !apiKey.trim()) throw new Error('model_credential_missing');
  const model = env.PA_MODEL ?? 'deepseek-flash';
  return {
    name: model,
    async complete(messages, tools, signal, options = {}) {
      const payload = {
        model,
        messages,
        stream: false,
        max_tokens: options.maxTokens ?? 2048,
        ...(tools?.length ? { tools } : {}),
        ...(options.thinking === false ? { thinking: { type: 'disabled' } } : {}),
      };
      const response = await fetch(baseURL.replace(/\/$/, '') + '/chat/completions', {
        method: 'POST', headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
        body: JSON.stringify(payload), signal,
      });
      if (!response.ok) { await response.body?.cancel(); throw new Error(`model_http_${response.status}`); }
      const body = await response.json();
      const message = body.choices?.[0]?.message;
      if (!message || message.role !== 'assistant') throw new Error('invalid_model_response');
      return message;
    },
  };
}

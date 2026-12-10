import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { parse } from 'yaml';

/**
 * Lightweight, cost-controlled structured LLM client for Dreaming.
 * Supports independent PA_DREAM_MODEL / config.model override (defaults to deepseek-flash).
 */
export async function createDreamModelFromEnv({ modelOverride = null, env = process.env } = {}) {
  const baseURL = env.PA_DREAM_BASE_URL ?? env.PA_MODEL_BASE_URL ?? 'https://api.deepseek.com';
  const url = new URL(baseURL);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname))) {
    throw new Error('dream_model_endpoint_requires_https');
  }
  const ref = env.PA_DREAM_CREDENTIAL_REF ?? env.PA_CREDENTIAL_REF ?? 'DEEPSEEK_API_KEY';
  const file = env.PA_CREDENTIALS_FILE ?? join(homedir(), '.dsh', '.credentials.yaml');
  let managed;
  try { managed = parse(await readFile(file, 'utf8'))?.refs?.[ref]; }
  catch (error) { if (error.code !== 'ENOENT') throw new Error('credential_store_unreadable'); }
  const apiKey = env.PA_DREAM_API_KEY ?? env.PA_MODEL_API_KEY ?? managed ?? env[ref];
  if (typeof apiKey !== 'string' || !apiKey.trim()) throw new Error('dream_model_credential_missing');
  const model = modelOverride ?? env.PA_DREAM_MODEL ?? env.PA_MODEL ?? 'deepseek-flash';

  return {
    name: model,
    async completeJson(messages, { maxTokens = 2000, signal } = {}) {
      const payload = {
        model,
        messages,
        stream: false,
        max_tokens: maxTokens,
        temperature: 0.2,
        response_format: { type: 'json_object' },
      };
      const response = await fetch(baseURL.replace(/\/$/, '') + '/chat/completions', {
        method: 'POST',
        headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
        body: JSON.stringify(payload),
        signal,
      });
      if (!response.ok) {
        await response.body?.cancel();
        throw new Error(`dream_model_http_${response.status}`);
      }
      const body = await response.json();
      const content = body.choices?.[0]?.message?.content;
      if (typeof content !== 'string' || !content.trim()) throw new Error('invalid_dream_model_response');
      return {
        text: content,
        usage: body.usage ?? {},
      };
    },
  };
}

export function buildDreamMessages({ sessionState, material, mode = 'light', goal = null, maxInputChars = 24_000 }) {
  const systemPrompt = [
    'You are the offline Dreaming (sleep-time compute) engine for a Personal Agent.',
    'You operate as a persistent, stateful reflective session across days. You maintain your own rolling short context, working notes, and open hypotheses.',
    '',
    'Your primary learning material is Outbox -> Inbox stimulus-response pairs (how the user reacted—replied, delayed, ignored/no_reply, emoji reaction, or shifted topic—after the assistant spoke), alongside incremental transcripts and existing memory.',
    '',
    'Objectives:',
    '1. Correct outdated or contradicted memory entries (`deprecate_memory` or `upsert_memory`).',
    '2. Consolidate durable user facts and preferences into concise memory (`upsert_memory`), only when evidence is solid.',
    '3. Build or refine structured knowledge Wiki entity pages (`upsert_entity`) for recurring projects, people, or domains, and repair any `wiki_broken_links`.',
    '4. Record emerging interaction/proactive patterns (e.g., user ignores evening long messages, reacts positively to concise morning updates) as `record_clue`; when a clue is confirmed across observations, promote it into a `pa-proactive` dispatch rule via `promote_proactive_rule`.',
    '5. Update your own `working_notes` and `open_hypotheses` for your next Dream session.',
    '',
    'Strict Rules:',
    '- Every item in `ops` MUST include `evidence_refs` containing exact `ref_id` values present in the input material (never invent IDs).',
    '- Do not fabricate user facts. Keep memory concise and high-signal.',
    '- Output ONLY valid JSON matching this schema:',
    '{',
    '  "run_summary": "1-2 sentence summary of what this dream session observed and did",',
    '  "working_notes": ["short note for your own next dream session"],',
    '  "open_hypotheses": [{"statement": "hypothesis to verify next time", "confidence": 0.6}],',
    '  "ops": [',
    '    {"op_type": "upsert_memory", "scope": "account|bot", "key": "short_snake_key", "value": "concise fact", "summary": "one-line summary", "evidence_refs": ["ref_id"], "reason": "why"},',
    '    {"op_type": "deprecate_memory", "scope": "account|bot", "key": "existing_key", "evidence_refs": ["ref_id"], "reason": "why outdated"},',
    '    {"op_type": "upsert_entity", "slug": "project-alpha", "title": "Project Alpha", "kind": "project|person|topic|preference", "summary": "one-line summary", "body": "structured markdown notes", "links": ["related-slug"], "evidence_refs": ["ref_id"], "reason": "why"},',
    '    {"op_type": "record_clue", "pattern": "observed interaction pattern", "signal_type": "no_reply|emoji|timing|tone|frequency", "confidence": 0.7, "evidence_refs": ["ref_id"], "reason": "why"},',
    '    {"op_type": "promote_proactive_rule", "mode": "include|exclude", "pattern": "keyword_or_topic", "is_regex": false, "clue_id": "optional_clue_id", "evidence_refs": ["ref_id"], "reason": "why promoted"}',
    '  ]',
    '}',
  ].join('\n');

  const userPayload = {
    mode,
    ...(goal ? { goal } : {}),
    dream_session_state: {
      rolling_context: sessionState?.rolling_context ?? [],
      working_notes: sessionState?.working_notes ?? [],
      open_hypotheses: sessionState?.open_hypotheses ?? [],
    },
    existing_memory: material.memory_snapshot,
    wiki_entities: material.wiki_entities ?? [],
    wiki_broken_links: material.wiki_broken_links ?? [],
    proactive_rules: material.proactive_rules ?? [],
    proactive_clues: material.proactive_clues ?? [],
    stimulus_response_pairs: material.stimulus_response_pairs,
    incremental_transcript: material.transcript,
  };

  let serialized = JSON.stringify(userPayload);
  if (serialized.length > maxInputChars) {
    // Trim transcript first to preserve stimulus-response pairs and session state
    const trimmed = {
      ...userPayload,
      incremental_transcript: (userPayload.incremental_transcript ?? []).slice(-12),
    };
    serialized = JSON.stringify(trimmed);
    if (serialized.length > maxInputChars) {
      serialized = serialized.slice(0, maxInputChars);
    }
  }

  return [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: serialized },
  ];
}

export function parseDreamResponse(text) {
  let cleaned = String(text ?? '').trim();
  const fence = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) cleaned = fence[1].trim();
  const parsed = JSON.parse(cleaned);
  if (!parsed || typeof parsed !== 'object') throw new Error('dream_response_not_object');
  return parsed;
}

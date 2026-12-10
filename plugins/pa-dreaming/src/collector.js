function parseTimeMs(iso) {
  if (!iso) return null;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : null;
}

function truncate(text, max = 280) {
  const s = typeof text === 'string' ? text.trim() : '';
  if (s.length <= max) return s;
  return s.slice(0, max - 1) + '…';
}

function localTimeBucket(iso) {
  const ms = parseTimeMs(iso);
  if (ms === null) return 'unknown';
  const h = new Date(ms).getHours();
  if (h >= 0 && h < 6) return 'late_night';
  if (h >= 6 && h < 12) return 'morning';
  if (h >= 12 && h < 18) return 'afternoon';
  return 'evening';
}

/**
 * Build Outbox -> Inbox stimulus-response pairs from core history + outbox + reactions.
 * Strictly uses public core/memory APIs (never reads foreign SQLite directly).
 */
export function collectDreamMaterial(core, memory, watermark, { now = new Date(), noReplyWindowMs = 30 * 60 * 1000, maxPairs = 30, maxTranscript = 40, proactive = null, existingClues = [] } = {}) {
  const nowMs = now.getTime();
  const history = typeof core?.history === 'function' ? core.history() : [];
  const reactionsMap = typeof core?.reactionsMap === 'function' ? core.reactionsMap() : {};
  const lastMsgSeq = Number(watermark?.last_message_seq ?? 0);
  const lastOutSeq = Number(watermark?.last_outbox_seq ?? 0);

  // Filter incremental messages since last watermark
  const newMessages = history.filter(m => Number(m.seq ?? 0) > lastMsgSeq);
  const maxMessageSeq = history.reduce((max, m) => Math.max(max, Number(m.seq ?? 0)), lastMsgSeq);

  // Also read outbox records since lastOutSeq (for accurate outbox seq tracking)
  const outboxRows = typeof core?.outboxSince === 'function' ? core.outboxSince(lastOutSeq, 200) : [];
  const maxOutboxSeq = outboxRows.reduce((max, o) => Math.max(max, Number(o.seq ?? 0)), lastOutSeq);

  // Build Outbox -> Inbox stimulus-response pairs over recent window
  // Include a small lookback (up to 6 messages before watermark) so a prior outbox that just got a reply is captured.
  const startIdx = Math.max(0, history.findIndex(m => Number(m.seq ?? 0) > lastMsgSeq) - 6);
  const windowMsgs = newMessages.length > 0 ? history.slice(startIdx) : history.slice(-12);

  const pairs = [];
  const validEvidenceIds = new Set();

  for (let i = 0; i < windowMsgs.length; i++) {
    const msg = windowMsgs[i];
    if (msg.id) validEvidenceIds.add(String(msg.id));
    if (msg.seq != null) validEvidenceIds.add(`msg:${msg.seq}`);

    if (msg.role !== 'assistant') continue;
    if (msg.kind === 'holding') continue; // skip transient holding ack

    const sentAtMs = parseTimeMs(msg.created_at);
    const lookupKey = msg.seq != null ? String(msg.seq) : (msg.id != null ? String(msg.id) : null);
    const rawReactions = Array.isArray(msg.reactions)
      ? msg.reactions
      : (lookupKey ? (reactionsMap instanceof Map ? reactionsMap.get(lookupKey) : reactionsMap[lookupKey]) : null);
    const reactions = Array.isArray(rawReactions) ? rawReactions : [];

    // Find the first subsequent user message before the next assistant final message
    let nextUser = null;
    for (let j = i + 1; j < windowMsgs.length; j++) {
      const candidate = windowMsgs[j];
      if (candidate.role === 'user') {
        nextUser = candidate;
        break;
      }
      if (candidate.role === 'assistant' && candidate.kind !== 'holding') {
        break; // another assistant message sent without user reply
      }
    }

    const refId = msg.id ? String(msg.id) : `msg:${msg.seq ?? i}`;
    validEvidenceIds.add(refId);

    let reactionType = 'pending';
    let replyLatencyMs = null;
    let userSnippet = null;
    let userRefId = null;

    if (nextUser) {
      const replyMs = parseTimeMs(nextUser.created_at);
      if (sentAtMs !== null && replyMs !== null) {
        replyLatencyMs = Math.max(0, replyMs - sentAtMs);
      }
      userSnippet = truncate(nextUser.content, 200);
      userRefId = nextUser.id ? String(nextUser.id) : `msg:${nextUser.seq ?? ''}`;
      validEvidenceIds.add(userRefId);
      reactionType = replyLatencyMs !== null && replyLatencyMs > noReplyWindowMs ? 'delayed_reply' : 'replied';
    } else if (sentAtMs !== null && (nowMs - sentAtMs) >= noReplyWindowMs) {
      reactionType = reactions.length > 0 ? 'emoji_only' : 'no_reply';
    } else if (reactions.length > 0) {
      reactionType = 'emoji_only';
    }

    pairs.push({
      ref_id: refId,
      outbox: {
        kind: msg.kind ?? 'final',
        text: truncate(msg.content, 260),
        char_len: (msg.content ?? '').length,
        time_bucket: localTimeBucket(msg.created_at),
        created_at: msg.created_at ?? null,
      },
      inbox_reaction: {
        type: reactionType,
        reply_latency_ms: replyLatencyMs,
        reply_ref_id: userRefId,
        reply_text: userSnippet,
        reply_char_len: nextUser ? (nextUser.content ?? '').length : 0,
        emoji_reactions: reactions.map(r => r.emoji ?? r),
      },
    });
  }

  // Snapshot current memory (account + bot) + Wiki entities + broken links
  const memSnapshot = { account: {}, bot: {} };
  let wikiEntities = [];
  let wikiBrokenLinks = [];
  if (memory && typeof memory.read === 'function') {
    const all = memory.read({ scope: 'all' }) ?? {};
    memSnapshot.account = all.account ?? {};
    memSnapshot.bot = all.bot ?? {};
    for (const k of Object.keys(memSnapshot.account)) validEvidenceIds.add(`mem:account:${k}`);
    for (const k of Object.keys(memSnapshot.bot)) validEvidenceIds.add(`mem:bot:${k}`);
  }
  if (memory && typeof memory.listEntities === 'function') {
    wikiEntities = memory.listEntities().slice(0, 30).map(e => {
      validEvidenceIds.add(`wiki:${e.slug}`);
      return { slug: e.slug, title: e.title, kind: e.kind, summary: e.summary, links: e.links ?? [] };
    });
  }
  if (memory && typeof memory.findBrokenLinks === 'function') {
    wikiBrokenLinks = memory.findBrokenLinks().slice(0, 30);
  }

  // Snapshot existing proactive dispatch rules & accumulated clues
  let proactiveRules = [];
  if (proactive && typeof proactive.manageDispatchRule === 'function') {
    try {
      proactiveRules = proactive.manageDispatchRule({ action: 'list' })?.rules ?? [];
    } catch {}
  }
  const cluesSnapshot = Array.isArray(existingClues)
    ? existingClues.slice(0, 20).map(c => {
      if (c.id) validEvidenceIds.add(String(c.id));
      return { id: c.id, pattern: c.pattern, signal_type: c.signal_type, confidence: c.confidence, evidence_count: c.evidence_count, promoted_rule_id: c.promoted_rule_id ?? null };
    })
    : [];

  // Recent incremental transcript slice
  const transcript = newMessages.slice(-maxTranscript).map(m => {
    const id = m.id ? String(m.id) : `msg:${m.seq ?? ''}`;
    validEvidenceIds.add(id);
    return {
      ref_id: id,
      role: m.role,
      kind: m.kind ?? 'final',
      text: truncate(m.content, 300),
      created_at: m.created_at ?? null,
    };
  });

  // Compute last user activity timestamp for idle detection
  let lastActivityMs = null;
  for (let i = history.length - 1; i >= 0; i--) {
    const ms = parseTimeMs(history[i].created_at);
    if (ms !== null) {
      lastActivityMs = ms;
      break;
    }
  }

  return {
    new_message_count: newMessages.length,
    max_message_seq: maxMessageSeq,
    max_outbox_seq: maxOutboxSeq,
    last_activity_ms: lastActivityMs,
    stimulus_response_pairs: pairs.slice(-maxPairs),
    transcript,
    memory_snapshot: memSnapshot,
    wiki_entities: wikiEntities,
    wiki_broken_links: wikiBrokenLinks,
    proactive_rules: proactiveRules,
    proactive_clues: cluesSnapshot,
    valid_evidence_ids: validEvidenceIds,
  };
}

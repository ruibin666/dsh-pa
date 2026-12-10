const ALLOWED_OP_TYPES = new Set([
  'upsert_memory',
  'deprecate_memory',
  'upsert_entity',
  'record_clue',
  'promote_proactive_rule',
]);

/**
 * Programmatically verify LLM-generated DreamPatch before applying to pa-memory / pa-proactive.
 * Enforces:
 * 1. Schema validity
 * 2. Evidence provenance (every mutation must cite at least one real ref_id)
 * 3. Destructive change circuit-breaker (> destructiveThreshold of existing keys => staged)
 */
export function verifyDreamPatch(patch, { validEvidenceIds = new Set(), memorySnapshot = { account: {}, bot: {} }, destructiveThreshold = 0.2 } = {}) {
  const accepted = [];
  const rejected = [];
  const rawOps = Array.isArray(patch?.ops) ? patch.ops : [];

  for (const op of rawOps) {
    if (!op || typeof op !== 'object') {
      rejected.push({ op, reason: 'invalid_op_object' });
      continue;
    }
    if (!ALLOWED_OP_TYPES.has(op.op_type)) {
      rejected.push({ op, reason: `unsupported_op_type:${String(op.op_type)}` });
      continue;
    }

    const refs = Array.isArray(op.evidence_refs) ? op.evidence_refs.map(String) : [];
    const validRefs = refs.filter(r => validEvidenceIds.has(r));
    if (validRefs.length === 0) {
      rejected.push({ op, reason: 'missing_valid_evidence_refs' });
      continue;
    }

    if (op.op_type === 'upsert_memory') {
      const scope = op.scope === 'account' ? 'account' : 'bot';
      const key = typeof op.key === 'string' ? op.key.trim() : '';
      const value = typeof op.value === 'string' ? op.value.trim() : '';
      if (!key || !value) {
        rejected.push({ op, reason: 'missing_key_or_value' });
        continue;
      }
      accepted.push({
        op_type: 'upsert_memory',
        target_plugin: 'pa-memory',
        scope,
        key,
        value,
        summary: typeof op.summary === 'string' && op.summary.trim() ? op.summary.trim().slice(0, 160) : value.slice(0, 120),
        evidence_refs: validRefs,
        reason: typeof op.reason === 'string' ? op.reason.trim().slice(0, 200) : '',
      });
    } else if (op.op_type === 'deprecate_memory') {
      const scope = op.scope === 'account' ? 'account' : 'bot';
      const key = typeof op.key === 'string' ? op.key.trim() : '';
      if (!key) {
        rejected.push({ op, reason: 'missing_key' });
        continue;
      }
      const bucket = scope === 'account' ? (memorySnapshot.account ?? {}) : (memorySnapshot.bot ?? {});
      if (!Object.prototype.hasOwnProperty.call(bucket, key)) {
        rejected.push({ op, reason: 'target_key_not_found' });
        continue;
      }
      accepted.push({
        op_type: 'deprecate_memory',
        target_plugin: 'pa-memory',
        scope,
        key,
        evidence_refs: validRefs,
        reason: typeof op.reason === 'string' ? op.reason.trim().slice(0, 200) : 'outdated_or_contradicted',
      });
    } else if (op.op_type === 'record_clue') {
      const pattern = typeof op.pattern === 'string' ? op.pattern.trim() : '';
      const signalType = typeof op.signal_type === 'string' ? op.signal_type.trim() : 'interaction_pattern';
      if (!pattern) {
        rejected.push({ op, reason: 'missing_clue_pattern' });
        continue;
      }
      const conf = Number.isFinite(Number(op.confidence)) ? Math.min(1, Math.max(0.1, Number(op.confidence))) : 0.5;
      accepted.push({
        op_type: 'record_clue',
        target_plugin: 'pa-dreaming',
        pattern: pattern.slice(0, 240),
        signal_type: signalType.slice(0, 64),
        confidence: conf,
        evidence_refs: validRefs,
        reason: typeof op.reason === 'string' ? op.reason.trim().slice(0, 200) : '',
      });
    } else if (op.op_type === 'upsert_entity') {
      const slug = typeof op.slug === 'string' ? op.slug.trim().toLowerCase().replace(/[^a-z0-9_\-:.]/g, '-') : '';
      const body = typeof op.body === 'string' ? op.body.trim() : '';
      if (!slug || !body) {
        rejected.push({ op, reason: 'missing_entity_slug_or_body' });
        continue;
      }
      accepted.push({
        op_type: 'upsert_entity',
        target_plugin: 'pa-memory-wiki',
        slug,
        title: typeof op.title === 'string' && op.title.trim() ? op.title.trim().slice(0, 120) : slug,
        kind: typeof op.kind === 'string' && op.kind.trim() ? op.kind.trim().slice(0, 32) : 'topic',
        summary: typeof op.summary === 'string' && op.summary.trim() ? op.summary.trim().slice(0, 160) : body.slice(0, 120),
        body: body.slice(0, 8000),
        links: Array.isArray(op.links) ? op.links.map(l => String(l ?? '').trim().toLowerCase()).filter(Boolean).slice(0, 30) : [],
        evidence_refs: validRefs,
        reason: typeof op.reason === 'string' ? op.reason.trim().slice(0, 200) : '',
      });
    } else if (op.op_type === 'promote_proactive_rule') {
      const mode = op.mode === 'include' || op.mode === 'exclude' ? op.mode : null;
      const pattern = typeof op.pattern === 'string' ? op.pattern.trim() : '';
      if (!mode || !pattern || pattern.length > 120) {
        rejected.push({ op, reason: 'invalid_proactive_rule' });
        continue;
      }
      accepted.push({
        op_type: 'promote_proactive_rule',
        target_plugin: 'pa-proactive',
        mode,
        pattern,
        is_regex: Boolean(op.is_regex),
        source: typeof op.source === 'string' && op.source.trim() ? op.source.trim().slice(0, 64) : 'dreaming',
        clue_id: typeof op.clue_id === 'string' && op.clue_id.trim() ? op.clue_id.trim() : null,
        evidence_refs: validRefs,
        reason: typeof op.reason === 'string' ? op.reason.trim().slice(0, 200) : '',
      });
    }
  }

  // Circuit-breaker: if deprecations exceed destructiveThreshold of total existing memory keys, stage them instead of auto-applying
  const totalExistingKeys = Object.keys(memorySnapshot.account ?? {}).length + Object.keys(memorySnapshot.bot ?? {}).length;
  const deleteCount = accepted.filter(o => o.op_type === 'deprecate_memory').length;
  const requiresReview = totalExistingKeys > 0 && (deleteCount / totalExistingKeys) > destructiveThreshold;

  return {
    accepted,
    rejected,
    requires_review: requiresReview,
  };
}

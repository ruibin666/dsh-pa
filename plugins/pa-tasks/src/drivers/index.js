import { CoreError } from '@personal-agent/core';

export const PLANNED_ENGINES = Object.freeze([
  { id: 'dsh', label: 'DeepSeek Harness', description: 'Native DSH workspace session' },
  { id: 'codex', label: 'Codex', description: 'OpenAI Codex CLI native session' },
  { id: 'claude', label: 'Claude Code', description: 'Anthropic Claude Code native session' },
  { id: 'antigravity', label: 'Antigravity', description: 'Antigravity native conversation' },
]);

const KNOWN_ENGINE_IDS = new Set(PLANNED_ENGINES.map(e => e.id));

export class TaskDriverRegistry {
  constructor() {
    this.drivers = new Map();
  }
  register(driver) {
    if (!driver || typeof driver.id !== 'string' || !driver.id.trim() || typeof driver.run !== 'function') {
      throw new CoreError('invalid_task_driver');
    }
    const id = driver.id.trim().toLowerCase();
    this.drivers.set(id, { ...driver, id });
    return () => {
      if (this.drivers.get(id)?.run === driver.run) this.drivers.delete(id);
    };
  }
  has(engine) {
    return this.drivers.has(String(engine ?? '').trim().toLowerCase());
  }
  get(engine) {
    const id = String(engine ?? 'dsh').trim().toLowerCase();
    const driver = this.drivers.get(id);
    if (driver) return driver;
    if (KNOWN_ENGINE_IDS.has(id)) {
      throw new CoreError(`task_engine_not_available:${id}`, 400);
    }
    throw new CoreError('invalid_task_engine', 400);
  }
  registeredIds() {
    return [...this.drivers.keys()];
  }
  list() {
    const seen = new Set();
    const items = [];
    for (const planned of PLANNED_ENGINES) {
      seen.add(planned.id);
      const driver = this.drivers.get(planned.id);
      items.push({
        id: planned.id,
        label: driver?.label ?? planned.label,
        description: driver?.description ?? planned.description,
        available: Boolean(driver),
        ...(typeof driver?.status === 'function' ? driver.status() : {}),
      });
    }
    for (const [id, driver] of this.drivers.entries()) {
      if (seen.has(id)) continue;
      items.push({
        id,
        label: driver.label ?? id,
        description: driver.description ?? '',
        available: true,
        ...(typeof driver.status === 'function' ? driver.status() : {}),
      });
    }
    return items;
  }
}

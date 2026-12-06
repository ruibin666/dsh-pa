import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { Core } from '../../pa-core/src/core.js';
import { resolveAutoHandoffMs } from '../../pa-foreground/src/dsh-runner.js';

const source = readFileSync(new URL('../src/client/index.js', import.meta.url), 'utf8');
const code = source.slice(
  source.indexOf('        const PA_SETTINGS_CSS = `'),
  source.indexOf("        ctx.slots.inject('sidebar.panellist'"),
);

function loadSettingsModule({ apiMock = async () => ({}) } = {}) {
  const effects = [];
  const h = (type, props, ...children) => {
    const flat = children.flat(Infinity).filter(c => c !== null && c !== undefined && c !== false);
    if (typeof type === 'function') return type({ ...(props || {}), children: flat });
    return { type, props: props || {}, children: flat };
  };
  const exportsObj = vm.runInNewContext(
    code + '\n({ formatSettingsTimestamp, channelStatusBadge, normalizeProactiveForm, buildProactivePatch, PersonalAgentSettingsPage })',
    {
      h,
      useState: v => [typeof v === 'function' ? v() : v, () => {}],
      useRef: v => ({ current: v }),
      useCallback: fn => fn,
      useEffect: fn => { effects.push(fn); },
      ActivitySvgIcon: ({ name }) => ({ type: 'svg-icon', props: { name }, children: [] }),
      settingsLabel: () => '小D 设置',
      syncName: () => {},
      botName: '小D',
      t: (k, params) => `${k}:${params?.botName ?? ''}`,
      api: apiMock,
      navigator: { clipboard: { writeText: () => {} } },
      setTimeout,
      clearTimeout,
    },
  );
  return { ...exportsObj, effects };
}

function collectText(node, out = []) {
  if (typeof node === 'string' || typeof node === 'number') {
    out.push(String(node));
    return out;
  }
  if (!node || typeof node !== 'object') return out;
  for (const child of node.children || []) collectText(child, out);
  return out;
}

test('channelStatusBadge maps channel states accurately', () => {
  const { channelStatusBadge } = loadSettingsModule();
  assert.deepEqual(JSON.parse(JSON.stringify(channelStatusBadge(null))), { tone: 'muted', text: '未绑定' });
  assert.deepEqual(JSON.parse(JSON.stringify(channelStatusBadge({ enabled: false }))), { tone: 'muted', text: '已停用' });
  assert.deepEqual(JSON.parse(JSON.stringify(channelStatusBadge({ enabled: true, authState: 'auth_required' }))), { tone: 'warn', text: '需要验证' });
  assert.deepEqual(JSON.parse(JSON.stringify(channelStatusBadge({ enabled: true, authState: 'verified', transportState: 'online' }))), { tone: 'ok', text: '在线' });
  assert.deepEqual(JSON.parse(JSON.stringify(channelStatusBadge({ enabled: true, authState: 'verified', transportState: 'offline', lastError: 'timeout' }))), { tone: 'err', text: '异常' });
});

test('normalizeProactiveForm and buildProactivePatch clamp and round-trip fields', () => {
  const { normalizeProactiveForm, buildProactivePatch } = loadSettingsModule();
  const form = normalizeProactiveForm({
    dispatch_rules: {
      enabled: false,
      quietHours: { enabled: true, start: '22:30', end: '06:30', timeZone: 'Asia/Shanghai' },
      max_daily_proactive: 8,
      sweep_interval_minutes: 90,
      note: '  only urgent  ',
      rules: [{ id: 'r1', mode: 'include', pattern: 'NVDA' }],
    },
  });
  assert.equal(form.enabled, false);
  assert.equal(form.quietStart, '22:30');
  assert.equal(form.maxDailyProactive, 8);

  const patch = buildProactivePatch({ ...form, maxDailyProactive: 99, sweepIntervalMinutes: 5 });
  assert.equal(patch.max_daily_proactive, 50);
  assert.equal(patch.sweep_interval_minutes, 15);
  assert.equal(patch.note, 'only urgent');
  assert.equal(patch.quietHours.start, '22:30');
});

test('PersonalAgentSettingsPage renders simplified sections in priority order with Advanced collapsed by default', async () => {
  assert.match(source, /const\s*\{[^}]*\buseCallback\b[^}]*\}\s*=\s*require\('react'\)/, 'useCallback must be imported from react');
  const calledPaths = [];
  const { PersonalAgentSettingsPage, effects } = loadSettingsModule({
    apiMock: async (path) => {
      calledPaths.push(path);
      return {};
    },
  });
  const tree = PersonalAgentSettingsPage();
  const allText = collectText(tree).join('\n');
  const idxWeixin = allText.indexOf('微信连接');
  const idxProactive = allText.indexOf('主动提醒与免打扰');
  const idxAdvanced = allText.indexOf('高级设置');
  assert.ok(idxWeixin >= 0 && idxProactive > idxWeixin && idxAdvanced > idxProactive, 'sections should be ordered: 微信连接 -> 主动提醒与免打扰 -> 高级设置');
  assert.doesNotMatch(allText, /消息分发规则|批量汇总间隔|快捷占位回复超时|长任务自动转后台/);

  for (const eff of effects) eff();
  await new Promise(r => setTimeout(r, 10));
  for (const expected of ['/api/v1/proactive', '/api/v1/channels', '/api/v1/preferences', '/api/v1/memory/dream', '/api/v1/tasks/engines', '/health', '/api/v1/profile']) {
    assert.ok(calledPaths.includes(expected), `expected mount fetch to ${expected}`);
  }
});

test('Core runtimePreferences persists, validates, and feeds resolveAutoHandoffMs', () => {
  const home = mkdtempSync(join(tmpdir(), 'pa-prefs-'));
  const core = new Core({ home, accountId: 'acc', botId: 'bot' });
  try {
    assert.deepEqual(core.runtimePreferences(), {
      autoHandoffMs: 30000,
      quickResponseTimeoutMs: 8000,
      taskReasoningEffort: '',
    });
    const updated = core.updateRuntimePreferences({
      autoHandoffMs: 60000,
      quickResponseTimeoutMs: 12000,
      taskReasoningEffort: 'high',
    });
    assert.deepEqual(updated, {
      autoHandoffMs: 60000,
      quickResponseTimeoutMs: 12000,
      taskReasoningEffort: 'high',
    });
    assert.equal(core.quickResponseTimeoutMs(), 12000);
    assert.equal(resolveAutoHandoffMs(undefined, {}, core.runtimePreferences().autoHandoffMs), 60000);
    assert.equal(resolveAutoHandoffMs(undefined, { PA_FOREGROUND_AUTO_HANDOFF_MS: '15000' }, core.runtimePreferences().autoHandoffMs), 15000);

    assert.throws(() => core.updateRuntimePreferences({ autoHandoffMs: 1000 }), /invalid_preferences/);
    assert.throws(() => core.updateRuntimePreferences({ taskReasoningEffort: 'turbo' }), /invalid_preferences/);
  } finally {
    core.close();
    rmSync(home, { recursive: true, force: true });
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../src/client/index.js', import.meta.url), 'utf8');
const code = source.slice(
  source.indexOf('        function formatActivityDayGroup('),
  source.indexOf('        function ProfileDialog('),
);

function loadActivityHelpers() {
  return vm.runInNewContext(
    code + '\n({ formatActivityDayGroup, formatActivityNextRun, activityStatusPrefix, activityCardVisual, activityActionIcon, groupHistoryByDate, ActivityCard })',
    {
      h: (type, props, ...children) => ({ type, props: props || {}, children: children.flat().filter(Boolean) }),
      useState: v => [v, () => {}],
      useRef: v => ({ current: v }),
      useEffect: () => {},
      t: k => k,
    },
  );
}

function findAll(node, predicate, out = []) {
  if (!node || typeof node !== 'object') return out;
  if (predicate(node)) out.push(node);
  for (const child of node.children || []) findAll(child, predicate, out);
  return out;
}

test('groupHistoryByDate groups items into 今天, 昨天, and M月D日 preserving order', () => {
  const { groupHistoryByDate } = loadActivityHelpers();
  const now = new Date('2026-12-06T14:00:00+08:00');
  const groups = groupHistoryByDate([
    { id: 'e1', occurred_at: '2026-12-06T10:00:00+08:00' },
    { id: 'e2', occurred_at: '2026-12-06T09:00:00+08:00' },
    { id: 'e3', occurred_at: '2026-12-05T18:00:00+08:00' },
    { id: 'e4', occurred_at: '2026-12-01T08:00:00+08:00' },
  ], now);
  assert.deepEqual(
    JSON.parse(JSON.stringify(groups.map(g => [g.label, g.items.map(i => i.id)]))),
    [
      ['今天', ['e1', 'e2']],
      ['昨天', ['e3']],
      ['12月1日', ['e4']],
    ],
  );
});

test('ActivityCard renders left SVG icon, center title/desc, and right overflow popover menu with SVG action icons', () => {
  const { ActivityCard, activityStatusPrefix, activityCardVisual, activityActionIcon } = loadActivityHelpers();
  const item = {
    id: 'proactive:p1',
    source: 'proactive',
    category: 'proactive',
    bucket: 'scheduled',
    status: 'scheduled',
    title: '每日 GitHub 十选',
    summary: '已发出 10 个项目',
    next_run_at: new Date(Date.now() + 20 * 60_000).toISOString(),
    actions: [
      { id: 'scan_now', label: '立即巡检' },
      { id: 'resolve', label: '关闭', danger: true },
    ],
  };

  assert.equal(activityStatusPrefix(item), '正在跟踪');
  assert.equal(activityCardVisual(item).icon, 'magnifying-glass');
  assert.equal(activityActionIcon('scan_now'), 'arrows-clockwise');
  assert.equal(activityActionIcon('resolve'), 'check-circle');

  // Closed menu state: left icon + center content + right more button, no menu rendered
  const closedTree = ActivityCard({
    item,
    menuOpen: false,
    busyAction: '',
    confirmKey: '',
    onAction: () => {},
  });
  assert.equal(closedTree.children[0].props.className.includes('dot-activity-card-icon'), true);
  assert.equal(closedTree.children[1].props.className, 'dot-activity-card-main');
  assert.equal(closedTree.children[2].props.className, 'dot-activity-more-wrap');
  assert.equal(findAll(closedTree, n => n.props.role === 'menu').length, 0);

  // Open menu state: menu renders items with left SVG icon + label (with danger confirm state)
  const openTree = ActivityCard({
    item,
    menuOpen: true,
    busyAction: '',
    confirmKey: 'proactive:p1:resolve',
    onAction: () => {},
  });
  const titleNode = findAll(openTree, n => n.props.className === 'dot-activity-card-title')[0];
  assert.equal(titleNode.children[0], '每日 GitHub 十选');

  const descNode = findAll(openTree, n => n.props.className === 'dot-activity-card-desc')[0];
  assert.match(descNode.children[0], /^正在跟踪 · 下次 /);
  assert.match(descNode.children[0], /已发出 10 个项目/);

  const menuItems = findAll(openTree, n => n.props.role === 'menuitem');
  assert.equal(menuItems.length, 2);
  assert.deepEqual(
    menuItems.map(m => findAll(m, n => n.props.className === 'dot-activity-menu-label')[0].children[0]),
    ['立即巡检', '确认关闭？'],
  );
  assert.equal(findAll(menuItems[0], n => n.props.className === 'dot-activity-menu-icon').length, 1);
});

const element = (id) => document.getElementById(id);
const mode = new URLSearchParams(location.search).get('mode') === 'fault' ? 'fault' : 'normal';
const endpoint = `/api/workflow?mode=${mode}`;
const actions = {
  analyze: 'analyze',
  'generate-direction': 'direction',
  confirm: 'confirm',
  reset: 'reset',
};

const stageLabels = {
  idle: '待分析',
  'analysis-complete': '分析已完成，方向卡未生成',
  'awaiting-confirmation': '等待人工确认',
  completed: '方案已保存',
};

const eventLabels = {
  analysis_completed: '分析完成',
  direction_requested: '点击生成方向卡',
  direction_created: '方向卡生成',
  direction_confirmed: '人工确认方向',
  plan_generated: '方案生成',
  plan_saved: '方案保存',
};

element(`${mode}-mode`).setAttribute('aria-current', 'page');
element('record-url').href = endpoint;

function setBusy(busy) {
  for (const id of Object.keys(actions)) {
    element(id).disabled = busy;
  }
}

function renderEvents(events) {
  element('events-empty').hidden = events.length > 0;
  const items = events.map(({ type, at }) => {
    const item = document.createElement('li');
    const name = document.createElement('span');
    const key = document.createElement('code');
    const timestamp = document.createElement('time');
    name.textContent = eventLabels[type] ?? type;
    key.textContent = type;
    timestamp.dateTime = at;
    timestamp.textContent = at;
    item.append(name, key, timestamp);
    return item;
  });
  element('event-list').replaceChildren(...items);
}

function render({ build, record }) {
  element('status').textContent = stageLabels[record.stage];
  element('record-id').textContent = record.id;
  element('build-fingerprint').textContent = build;
  element('confirmation-status').textContent = record.confirmation
    ? `已确认 · ${record.confirmation.actor}`
    : '未确认';

  element('analysis-status').textContent = record.analysisCompletedAt
    ? '分析已完成。'
    : '从当前预约需求启动分析。';
  element('analyze').hidden = record.stage !== 'idle';
  element('analysis').dataset.active = String(record.stage === 'idle');

  element('direction-status').textContent = record.direction
    ? (record.confirmation ? '方向已确认。' : '方向尚未确认。')
    : '当前没有方向卡。';
  element('direction-card').hidden = !record.direction;
  element('direction-title').textContent = record.direction?.title ?? '';
  element('direction-detail').textContent = record.direction?.detail ?? '';
  element('generate-direction').hidden = record.stage !== 'analysis-complete';
  element('confirm').hidden = record.stage !== 'awaiting-confirmation';
  element('direction').dataset.active = String(['analysis-complete', 'awaiting-confirmation'].includes(record.stage));

  element('plan-status').textContent = record.plan
    ? '方案已保存，可刷新后回读。'
    : '当前没有已保存方案。';
  element('plan-card').hidden = !record.plan;
  element('plan-title').textContent = record.plan?.title ?? '';
  element('plan-detail').textContent = record.plan?.detail ?? '';
  element('plan').dataset.active = String(record.stage === 'completed');

  renderEvents(record.events);
}

async function update(action) {
  setBusy(true);
  element('error').hidden = true;
  element('status').textContent = action ? '正在处理' : '正在读取样本记录';

  try {
    const target = action ? `${endpoint}&action=${action}` : endpoint;
    const response = await fetch(target, { method: action ? 'POST' : 'GET' });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error);
    render(payload);

    if (action) {
      const heading = { analyze: 'direction-heading', confirm: 'plan-heading', direction: 'plan-heading', reset: 'analysis-heading' };
      element(heading[action]).focus({ preventScroll: true });
    }
  } catch (error) {
    element('error').textContent = `${error.message} 可刷新页面重新读取。`;
    element('error').hidden = false;
    element('status').textContent = '工作台读取或操作失败';
  } finally {
    setBusy(false);
  }
}

for (const [id, action] of Object.entries(actions)) {
  element(id).addEventListener('click', () => update(action));
}

update();

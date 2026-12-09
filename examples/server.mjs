import { createHash, randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const port = Number(process.argv[2] ?? 4173);
if (!Number.isInteger(port) || port < 0 || port > 65535) {
  throw new Error('端口须为 0 至 65535 的整数。');
}

const runtimeFiles = ['server.mjs', 'workbench.html', 'workbench.js'];
const runtime = new Map(runtimeFiles.map((name) => [name, readFileSync(new URL(name, import.meta.url))]));
const files = Object.fromEntries(runtimeFiles.map((name) => [
  name, createHash('sha256').update(runtime.get(name)).digest('hex'),
]));
const build = createHash('sha256').update(JSON.stringify(files)).digest('hex');

const sample = '园区共享工位预约';
const modes = ['normal', 'fault'];
const host = '127.0.0.1';
const dataDirectory = mkdtempSync(join(tmpdir(), 'workflow-acceptance-'));

function recordPath(mode) {
  return join(dataDirectory, `${mode}.json`);
}

function readRecord(mode) {
  return JSON.parse(readFileSync(recordPath(mode), 'utf8'));
}

function saveRecord(mode, record) {
  const target = recordPath(mode);
  const temporary = `${target}.tmp`;
  writeFileSync(temporary, `${JSON.stringify(record, null, 2)}\n`, 'utf8');
  renameSync(temporary, target);
}

function createRecord(mode) {
  return {
    id: randomUUID(), mode, sample, stage: 'idle', analysisCompletedAt: null,
    direction: null, confirmation: null, plan: null, events: [],
  };
}

function event(record, type) {
  const at = new Date().toISOString();
  record.events.push({ seq: record.events.length + 1, type, at });
  return at;
}

function createDirection(record) {
  record.direction = {
    id: `${record.id}-direction`, title: '分时预约与现场候补',
    detail: '按半天开放共享工位，满额后进入候补。',
    createdAt: event(record, 'direction_created'),
  };
}

function createPlan(record) {
  record.plan = {
    id: `${record.id}-plan`, title: '园区共享工位预约方案',
    detail: '上午与下午分别开放预约。释放的工位按候补顺序递补。',
    directionId: record.direction.id,
    generatedAt: event(record, 'plan_generated'), savedAt: event(record, 'plan_saved'),
  };
  record.stage = 'completed';
}

function applyAction(record, action) {
  if (action === 'analyze' && record.stage === 'idle') {
    record.analysisCompletedAt = event(record, 'analysis_completed');
    if (record.mode === 'normal') {
      createDirection(record);
      record.stage = 'awaiting-confirmation';
    } else {
      record.stage = 'analysis-complete';
    }
    return true;
  }

  if (action === 'confirm' && record.stage === 'awaiting-confirmation') {
    record.confirmation = { actor: '演示操作员', confirmedAt: event(record, 'direction_confirmed') };
    createPlan(record);
    return true;
  }

  if (action === 'direction' && record.mode === 'fault' && record.stage === 'analysis-complete') {
    event(record, 'direction_requested');
    createDirection(record);
    // Demonstration defect. Production flow requires a separate confirmation action.
    createPlan(record);
    return true;
  }

  return false;
}

for (const mode of modes) {
  saveRecord(mode, createRecord(mode));
}

function send(response, status, body, type = 'application/json; charset=utf-8') {
  response.writeHead(status, {
    'Content-Type': type,
    'Cache-Control': 'no-store',
    'X-Workflow-Build': build,
  });
  response.end(type.startsWith('application/json') ? JSON.stringify(body, null, 2) : body);
}

const server = createServer((request, response) => {
  const origin = `http://${host}:${server.address().port}`;
  const url = new URL(request.url, origin);
  const path = url.pathname;

  try {
    if (request.method === 'GET') {
      if (path === '/' || path === '/workbench.html') {
        return send(response, 200, runtime.get('workbench.html'), 'text/html; charset=utf-8');
      }
      if (path === '/workbench.js') {
        return send(response, 200, runtime.get('workbench.js'), 'text/javascript; charset=utf-8');
      }
      if (path === '/prototype.html') {
        const body = readFileSync(new URL('prototype.html', import.meta.url));
        return send(response, 200, body, 'text/html; charset=utf-8');
      }
      if (path === '/api/version') {
        return send(response, 200, { build, algorithm: 'sha256', files });
      }
    }

    if (path === '/api/workflow') {
      const mode = url.searchParams.get('mode');
      if (!modes.includes(mode)) {
        return send(response, 400, { error: '请选择 normal 或 fault 模式。' });
      }
      if (request.method === 'GET') {
        return send(response, 200, { build, record: readRecord(mode) });
      }
      if (request.method === 'POST') {
        if (request.headers.origin !== origin) {
          return send(response, 403, { error: '请从本机工作台发起操作。' });
        }
        const action = url.searchParams.get('action');
        const record = action === 'reset' ? createRecord(mode) : readRecord(mode);
        if (action !== 'reset' && !applyAction(record, action)) {
          return send(response, 409, { error: '当前状态已变化，请刷新页面后继续。' });
        }
        saveRecord(mode, record);
        return send(response, 200, { build, record });
      }
    }

    return send(response, 404, { error: '找不到该入口。' });
  } catch (error) {
    if (error.code === 'ENOENT' && path === '/prototype.html') {
      return send(response, 404, { error: '原型文件不可用。' });
    }
    console.error(error);
    return send(response, 500, { error: '工作台读写失败，请检查本地服务。' });
  }
});

server.listen(port, host, () => {
  const url = `http://${host}:${server.address().port}`;
  console.log(`正常模式 ${url}/workbench.html?mode=normal`);
  console.log(`故障模式 ${url}/workbench.html?mode=fault`);
  console.log(`运行版本 ${build}`);
  console.log(`示例数据 ${dataDirectory}`);
});

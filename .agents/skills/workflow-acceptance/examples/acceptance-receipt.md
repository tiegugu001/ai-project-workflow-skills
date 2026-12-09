# 方向工作台验收回执示例

2026-12-09 15:47 至 15:49（UTC+08:00），使用 Chrome 155 在本地通过实际按钮验收「园区共享工位预约」，角色为演示操作员。判定依据为 [业务规则 R-1](business-rules.md) 和 [确认版原型 P-1](prototype.html)。两份材料对流程和确认节点的要求一致。原型提供预期交互，保存以运行工作台的服务回读为准。

**正常模式通过 4 项。故障模式 2 项通过、2 项失败。** 故障模式能保存并回读方案，失败发生在生成方向卡需要额外点击，以及方案绕过确认提前生成。

## 入口、版本和记录

| 实际入口 | 角色与样本记录 ID | 签收结论 |
| --- | --- | --- |
| [正常模式](http://127.0.0.1:4173/workbench.html?mode=normal) | 演示操作员 · `848369ee-4d13-4cbb-9cde-7ce665502399` | 通过 |
| [故障模式](http://127.0.0.1:4173/workbench.html?mode=fault) | 演示操作员 · `2c59a25b-95b8-45ab-9d7d-d65eb29fc172` | 失败 |

**目标与实测运行构建** `988bbb46e095bbb62c5e48a92ab9f8a9ec8f1ffb85b3b5ca30eec943522e3fde`。服务启动时对 `server.mjs`、`workbench.html`、`workbench.js` 取 SHA-256，再计算文件指纹清单的 SHA-256。实际页面显示的运行版本、记录响应头 `X-Workflow-Build` 和 [版本响应](http://127.0.0.1:4173/api/version) 一致，两种模式刷新后仍对应同一构建。

## 逐条验收

| 用例／规则 | 原型位置 | 前提、实际操作与节点类型 | 预期行为及数据 | 实际行为及回读 | 证据 | 状态 |
| --- | --- | --- | --- | --- | --- | --- |
| 正常 · BR-01 | [分析](prototype.html#analysis)、[方向卡](prototype.html#direction) | 初始记录，点击一次「开始分析」，完成后未继续点击，自动节点 | 分析完成时方向卡就绪 | 「分时预约与现场候补」自行出现。记录按顺序出现 `analysis_completed`、`direction_created`。 | [确认前页面](evidence/normal-awaiting-confirmation.webp) | 通过 |
| 正常 · BR-02 | [方向卡](prototype.html#direction)、[方案](prototype.html#plan) | 方向卡就绪时先读取记录，再点击一次「确认方向并生成方案」，人工节点 | 确认前无方案。确认事件先于生成 | 确认前 `confirmation`、`plan` 均为 `null`。点击后事件第 3 条为确认，第 4 条为生成，第 5 条为保存。 | [确认前页面](evidence/normal-awaiting-confirmation.webp) · [事件序列](#回读与事件序列) | 通过 |
| 正常 · BR-03 | [方案](prototype.html#plan) | 方案出现后刷新，重新请求当前记录 | 同一记录及方案，内容和确认状态一致 | 刷新前后返回 HTTP 200，完整记录内容相同，方案可见，确认人仍为「演示操作员」。 | [回读](#回读与事件序列) | 通过 |
| 正常 · BR-04 | 页面记录详情 | 打开正常入口，读取页面、响应头与版本接口 | 实际入口、记录与构建可关联 | 三处版本证据一致，并与刷新前后记录对应。 | [版本证据](#入口版本和记录) | 通过 |
| 故障 · BR-01 | [分析](prototype.html#analysis)、[方向卡](prototype.html#direction) | 初始记录，点击一次「开始分析」，完成后暂停取证，自动节点 | 分析完成时方向卡就绪，无额外点击 | 显示「分析已完成」，`direction` 仍为 `null`，必须另点「生成方向卡」。这是首次偏离点。 | [额外点击现场](evidence/fault-extra-click.webp) | **失败** |
| 故障 · BR-02 | [方向卡](prototype.html#direction)、[方案](prototype.html#plan) | 在 BR-01 取证后点击「生成方向卡」复现后续行为，未执行人工确认 | 方案应等待人工确认 | 点击后同时生成方向卡和方案，记录已有 `plan`、`confirmation: null`，没有 `direction_confirmed` 事件。 | [刷新后仍未确认](evidence/fault-saved-after-reload.webp) · [事件序列](#回读与事件序列) | **失败** |
| 故障 · BR-03 | [方案](prototype.html#plan) | 方案出现后刷新，重新请求当前记录 | 同一记录及方案，内容和确认状态一致 | 刷新前后返回 HTTP 200，完整记录内容相同，提前生成的方案可见，确认仍为空。 | [刷新后方案](evidence/fault-saved-after-reload.webp) | 通过 |
| 故障 · BR-04 | 页面记录详情 | 打开故障入口，读取页面、响应头与版本接口 | 实际入口、记录与构建可关联 | 构建与正常模式相同，入口参数和记录 ID 分别可区分。 | [版本证据](#入口版本和记录) | 通过 |

## 回读与事件序列

| 模式 | 实际事件顺序 | 刷新后回读 |
| --- | --- | --- |
| 正常 | `analysis_completed` → `direction_created` → `direction_confirmed` → `plan_generated` → `plan_saved` | `848369ee-4d13-4cbb-9cde-7ce665502399-plan`，已确认 |
| 故障 | `analysis_completed` → `direction_requested` → `direction_created` → `plan_generated` → `plan_saved` | `2c59a25b-95b8-45ab-9d7d-d65eb29fc172-plan`，未确认 |

两条记录都保存了「园区共享工位预约方案」，内容为「上午与下午分别开放预约。释放的工位按候补顺序递补。」刷新前后方案标识、内容、确认字段及事件序列一致。本轮另读取了服务写入的两份 JSON，记录 ID、方案 ID、确认状态和末尾的 `plan_saved` 与浏览器回读一致。重新启动演示会生成新的记录 ID。 [正常记录查询](http://127.0.0.1:4173/api/workflow?mode=normal) · [故障记录查询](http://127.0.0.1:4173/api/workflow?mode=fault)

**复验要求。** 在修复后的运行构建从故障入口重新发起分析，确认方向卡无需额外点击即可出现。确认前读取同一记录验证方案为空，再执行人工确认并刷新。同步重验正常入口。此次范围内无阻塞或未验证项，服务重启后的数据保留、真实账号权限和生产环境未纳入示例范围。

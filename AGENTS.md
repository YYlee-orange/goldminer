# Duel Miner · Agent 工作约定

从 [当前状态](docs/CURRENT_STATE.md) 开始，先确认阶段和验证基线，再按任务查 [架构与入口](docs/ARCHITECTURE.md) 或 [跨模块契约](docs/CONTRACTS.md)。玩家操作见 [README](README.md)。

## 开发边界

- 先核对当前代码，再读 [项目技术架构与目录规范](docs/01-项目技术架构与目录规范.md) 和 [分阶段任务书](docs/02-Codex分阶段开发任务书.md)。规范中含未来规划。每次只做用户指定的阶段，先说明实施计划，完成后报告验证结果、未完成项与已知问题。
- 两个本地玩家共用一个会话和一份世界。赛程、库存、收益、碰撞与权限判定归纯 TypeScript 的 game-core；Phaser 和 DOM 负责采集输入与表现。
- 在线房间在服务端复用同一套核心。身份来自连接绑定的席位，时间由服务端推进，快照按玩家权限投影。同屏测试指令只允许在本地会话使用。
- 已确认规则与试验数值分开管理。沿用 game-config 中的 `EFFECT_RULES`、`PROTOTYPE_ONLY`、`PROTOTYPE_ONLY_CATALOG`，正式数值待确认时保留试验标记。
- 美术以当前原型为准，任务书早期的占位美术条款已被用户定稿取代。矿场铺满视口，使用早期 Flash 2D 卡通轮廓、克制的渐变和简洁造型。地表使用仙人掌、丝兰和矮灌木。保留矿场与地表比例、矿工帽檐遮眼、袖口随前臂和握柄运动。道具与场景使用同一绘画语言。
- 后续美术任务应用 `gamedev-skills/awesome-gamedev-agent-skills` 的 `create-game-assets`，并按任务查阅 `game-ui-ux` 或 `phaser-core`。在实际游戏尺寸检查轮廓、图层和阅读顺序。
- De Stijl 配色和粗黑直角边框限定在 UI 组件。按钮沿用「放钩」按压反馈。保留居中时间、轻量现金显示、按阶段过滤且空时仍可见的统一道具栏、图标与数量分列、人物旁透明底被动图标。移动端默认横屏，竖屏提示期间暂停本地输入与计时。

## 在根目录运行

使用 Node 24 与锁定的 pnpm 11.25.0。Windows PowerShell 可用 `pnpm.cmd`。

```sh
pnpm install --frozen-lockfile
pnpm dev
pnpm typecheck
pnpm test
pnpm build
```

`dev` 同时运行客户端和联机服务，在另一终端执行检查。修改规则时跑核心测试，修改联机协议、房间或权限时跑 Socket.IO 集成测试。修改输入、相机或美术时另外走浏览器实机流程。

# 当前架构

正式游戏入口是 [apps/client/index.html](../apps/client/index.html)。[main.ts](../apps/client/src/main.ts) 创建本地会话、网络会话、输入控制、HTML HUD 和一个 Phaser.CANVAS 实例。[StartScreen.ts](../apps/client/src/ui/StartScreen.ts) 提供快速匹配、房间码和同屏双人入口。选择同屏时，两个相机观察同一个 MiningScene。联机时只开启本席位的全屏相机和 HUD，已有的对阵及结算组件按席位复用。独立美术预览 [flash-art-prototype/index.html](../flash-art-prototype/index.html) 有自己的演示循环。

## 工作区与依赖

根目录 [package.json](../package.json) 和 [pnpm-workspace.yaml](../pnpm-workspace.yaml) 管理两个应用和三个共享包。客户端用 TypeScript、Vite 8、Phaser 3.90，服务端用 Node.js、TypeScript 和 Socket.IO，两者共用规则与协议，测试使用 Vitest。

- [packages/protocol/src/index.ts](../packages/protocol/src/index.ts) 定义玩家、命令、快照及其联合类型，另导出运行时玩家 ID 列表。
- [packages/game-config/src/index.ts](../packages/game-config/src/index.ts) 导出道具目录、规则常量、试验参数和键位。
- [packages/game-core/src/index.ts](../packages/game-core/src/index.ts) 实现 GameSession 和本地比赛，依赖上述两包。核心可在无浏览器的测试进程中运行。
- [apps/client/src](../apps/client/src) 依赖三个共享包。逻辑状态走 GameSession，界面可读取目录与配置以显示名称、图标、热键或放置范围。
- [apps/server/src/gateway.ts](../apps/server/src/gateway.ts) 持有房间、席位、联机时钟和接收操作的边界。每间房内运行一个共享核心的 LocalGameSession。玩家掉线期间，房间时钟停止推进。
- [NetworkGameSession.ts](../apps/client/src/NetworkGameSession.ts) 实现 GameSession 适配层。接收的快照直接供渲染使用，拖放落点复用共享规则预览，真实操作通过 Socket.IO 发送。

## 一帧如何运行

1. DOM 的按钮、键盘或 Phaser 指针事件进入 [InputAdapter.ts](../apps/client/src/input/InputAdapter.ts)。普通放钩输入由会话判定能否发射。道具拖动由 [ObstacleDrag.ts](../apps/client/src/input/ObstacleDrag.ts) 捕获指针、预览合法性，释放时提交命令。开采期间的即时道具预览经双方相机换算到同步位置。
2. [MiningScene.update](../apps/client/src/scenes/MiningScene.ts) 把帧间隔从毫秒转为秒，调用一次 session.advance。同屏会话由此推进。联机会话仅消费服务端每秒约 30 次的包。粗指针设备竖屏时，本机暂停输入，联机比赛继续使用服务端时钟。
3. LocalGameSession 推进倒计时和当前子系统。挖矿按 effects.step 分步，商店自有 simulationStep。时间归零走 nextPhase；大时间步可以跨阶段。场景每帧读取一个快照供两台相机、特效与两套 HUD 共用。
4. [MineRenderer.ts](../apps/client/src/rendering/MineRenderer.ts) 在布局改变时绘制地形，每帧依种子和物体 ID 同步精灵、绘制钩子与矿工。[EffectRenderer.ts](../apps/client/src/rendering/EffectRenderer.ts) 绘制空间特效与雷达标签。闪光和眩晕重影由挖矿方的 HUD 合成。部署时给矿物层设置 cameraFilter，仅阻挠方能看到矿物。[LocalHud.ts](../apps/client/src/ui/LocalHud.ts) 用同一快照分别更新两个玩家视口的 HUD、商店和结算弹窗。模板在客户端 index.html，样式在 [style.css](../apps/client/src/style.css)。

## 按机制定位

- **赛程与地图**　LocalGameSession 管理轮、局、玩家换边、商店与加时。[guess.ts](../packages/game-core/src/guess.ts) 负责猜拳，[mining-world.ts](../packages/game-core/src/mining-world.ts) 从种子生成矿场。每轮两局，各生成新图。
- **部署与库存**　[deployment.ts](../packages/game-core/src/deployment.ts) 共用一套预览与提交判定，处理边界、重叠、颜料和特殊袋。部署成功先预留，进入挖矿时统一扣除。[economy.ts](../packages/game-core/src/economy.ts) 中的 Wallet 持有现金和道具，stock 生成货架。
- **钩子与交付**　[hook.ts](../packages/game-core/src/hook.ts) 中的 HookController 管理摆动、伸出、夹持、返回。firstContact 求钩尖本步扫过线段与物体扩张圆的最早交点。返回速度按载荷中最重物体计算；到达初始绳长才调用交付回调。
- **道具**　[turn-effects.ts](../packages/game-core/src/turn-effects.ts) 连接道具权限、钩子和奖励。[mining-buffs.ts](../packages/game-core/src/mining-buffs.ts) 管增益、下一发、变形和收益，[obstacle-effects.ts](../packages/game-core/src/obstacle-effects.ts) 管接触、爆炸和载荷损失，[field-effects.ts](../packages/game-core/src/field-effects.ts) 管移动动物、区域、磁力、雷达和闪光状态。显示层只消费效果快照。
- **商店**　[mining-shop.ts](../packages/game-core/src/mining-shop.ts) 复用 HookController，在同一商品列表上驱动两只钩子。按接触时间排序，同步命中时由本轮猜拳胜者优先。阻挠商店直接由 LocalGameSession 按玩家查询独立货架并购买。

接口、单位、可见性与资产入口见 [CONTRACTS.md](CONTRACTS.md)。

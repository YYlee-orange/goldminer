# 跨模块契约

## 会话与输入

[GameSession](../packages/game-core/src/index.ts) 是客户端与规则层的边界。当前采用同步调用，每帧拉取状态；仓库中的公共协议是 [GameCommand 与 GameSnapshot](../packages/protocol/src/index.ts)。

```ts
advance(seconds: number): void
dispatch(command: GameCommand): boolean
canPlaceObstacle(playerId: PlayerId, itemId: string, x: number, y: number): boolean
canUseTarget(playerId: PlayerId, itemId: string, x: number, y: number): boolean
getSnapshot(): GameSnapshot
```

- 两个 can 方法用于无副作用的落点预览。真正执行时 dispatch 重新检查角色、阶段、库存及目标。返回值表示命令是否被接受。InputAdapter.suspended 会在本地拒绝输入。
- 所有命令带 playerId（p1 或 p2）。流程命令包括 start_match、continue、begin_mining、end_shop 和受开关控制的 test_skip_phase。只有阻挠方可在部署时发出 begin_mining。动作命令包括 launch_hook、move_miner 和 pull_hook。move_miner 携带目标世界 x，仅在挖矿方钩爪摆动且可操作时接受，并限制在钩爪的横移区间。pull_hook 仅在开采时由可操作的挖矿方提交，钩爪需要带货并处在抓合或回收阶段。核心按点击累积并随模拟时间衰减，最多在当前回收速度上增加 50%。新发射会清空加速积累。
- 放置使用 `{ type: "place_obstacle", playerId, itemId, x, y }`；挖矿中使用道具走 `{ type: "use_item", playerId, itemId, target? }`，其中 target 是世界坐标点。私有货架购买以 buy_offer 携带数字 offerId，由会话在该玩家的货架中查找。共享商店通过放钩与交付购买。
- 浏览器事件入口有 window.keydown、Phaser POINTER_DOWN / RESIZE、DOM click 与指针捕获。pointercancel、失去捕获、阶段失效、联机中断或旋转到竖屏会取消拖动。

## 在线房间

- [network.ts](../packages/protocol/src/network.ts) 定义入房、退出、准备、操作意图、联机快照和事件。服务端从当前连接绑定的席位补入 playerId，并校验消息结构、阶段版本与连接状态。核心继续判定角色权限、库存、碰撞与结算。开始比赛由双方准备触发，跳过阶段只在同屏模式使用。
- [player-view.ts](../apps/server/src/player-view.ts) 在发包前按席位剔除对方库存、私有货架、部署阶段挖矿方不可见的矿物和安置特效、挖矿方不可见的地雷，以及权限外的雷达与闪光信息。挖矿方只收到颜料伪装后的物品造型和幸运袋通用标记。地图生成种子替换为独立的公开地图版本。在线即时道具拖动预览仅在服务端确认玩家、道具和落点后转发。
- 库存、价格、收益、角色及时间都取自权威快照或共享目录。room:frame 附带阶段、地图、钩爪、抓取、商品占用和击落、购买、道具、现金和结算事件。关键事件和阶段帧正常发送，纯运动帧允许丢弃，由后续快照补齐。阶段版本可拒绝过期操作。
- 房间码用于找到房间。每个席位有独立的随机重连令牌，浏览器用 sessionStorage 保存，可以在同一标签刷新后重连。断线后暂停比赛并保留席位，重连成功发送当前完整的可见快照。20 秒窗口到期后，服务端判仍在线的一方获胜。两人均掉线且无人及时返回时回收房间。服务端进程重启会清空房间。
- Pages 构建从 `VITE_GAME_SERVER_URL` 取得后端公开 HTTPS Origin，从 `PAGES_BASE_PATH` 取得静态资源的部署路径。单页入口调用后端的 `/socket.io/`。配置 `GAME_CLIENT_ORIGIN` 后，服务端用该站点的精确 Origin 设置轮询 CORS，并通过 `allowRequest` 校验带 Origin 的握手。仓库子路径只用于静态部署。本地开发沿用 Vite 同源代理。

## 状态归属与结算边界

- LocalGameSession 持有 phase、remainingSeconds 对应的计时、round（轮）、turn（轮内第几局）、miner、overtime 和当局累计收益。快照只读并缓存，有效命令或时间推进使缓存失效。调用方通过下一份快照观察变化。
- Wallet.cash 是已结算余额。HookController 的 deliver 只在载荷回到顶部触发。挖矿中，矿工的 HUD 显示 `players[id].cash + turnEarnings`；会话结束该局时把 turnEarnings 一次计入现金。加时倍率由会话乘入累计收益。结束或跳过阶段时尚在绳上的货物不产生收入。
- InventoryEntry.quantity 是当前可用量，reserved 是已部署且尚待扣账的量。进入开采，Deployment.commit 向阻挠方钱包扣账。收藏书留在库存；怀表、避雷针到持有者下一次开采各消耗一件。局内状态标记来自 effects.active，不应作为额外库存计数。
- world.hooks 是 Partial Record。普通开采读当前 miner 的钩子，共享商店同时有两只，阻挠商店为空。HookSnapshot.carrying 是第一件物体 ID 或 null，ID 可为 0；连携钩的全部载荷读 carriedIds。
- MineObjectSnapshot.id 标识当前世界内的实体，itemId 是目录键。kind 决定实际类型，appearance 只决定伪装。魔法钩按 kind 转换，并更新碰撞半径、价值、重量和外观。世界种子改变时渲染器清理旧精灵。
- TurnEffectsSnapshot 随局生灭，仅开采时存在。fields 是空间效果，revealed 是可见价值，active 是当前增益，disabledSeconds 是雷击控制剩余秒数。flash.serial 区分新一次闪光。诅咒字段以金币回到地表交付时的坐标为起点。curseTimeLost 记录当局累计扣掉的秒数，界面可据此播放扣时。雷击演出用高层画布渲染，原矿工与其余世界层在此期间分别隐藏和压暗。泥土字段先经过抛投时间，落地后才减速和遮挡。烟雾和闪光只改变观察，泥土和磁铁参与核心运动判定。爆炸和变形字段的 serial 标识独立触发，爆炸的 radius 用于表现烈度。部署时颜料成功放置会通过 world.placementEffects 提供短暂的变形字段，只在阻挠方画面显示。
- end_shop 只标记 finishedShopping。单方标记后仍可操作，双方完成或倒计时归零才换阶段。共享商品的 value 是售价，接触时查余额，成功拉回才扣钱并入库存。refresh_shop 仅刷新该玩家的阻挠柜台并扣除一次 shopRefreshes，货架使用新报价 ID。

## 坐标、视口与资源

[地图配置](../packages/game-config/src/mining.config.ts) 当前为 1800 × 540 世界单位，地表 y = 92，向右和向下为正。钩子的 x、y 是轴心，angle 用弧度，零角竖直向下。钩尖相对轴心的偏移为 `(-sin(angle), cos(angle)) × length`。物体碰撞使用世界半径。

[MiningScene.dropPoint](../apps/client/src/scenes/MiningScene.ts) 校验指针位于本玩家视口的画布上，拖放可穿过同视口的装饰性 HUD。客户端按设备像素密度和绘图预算调整画布缓冲区。输入从 CSS 像素换算到缓冲区，再经所属相机的 getWorldPoint 投影。pixelsPerUnit 保持为每世界单位对应的 CSS 像素数，用于拖放预览和 HUD。矿工被动图标、拖动热区及商店的「我」以同一矿工绘制比例定位。

即时道具预览经世界坐标投影到挖矿方视口。烟雾落点的上边界可越过地表半个烟雾半径。横屏镜头用统一 zoom 对准可达矿区，矿场底边贴近画面下缘。较窄的窗口可以裁掉可达范围以外的背景边缘。矿工绘制比例和钩子的碰撞尺度分别计算。相机遮罩负责本地视口的矿物和地雷可见性。在线快照另外由服务端按席位投影。

- [flash-art-prototype/art.js](../flash-art-prototype/art.js) 通过 globalThis.DuelMinerArt 公开 pivot、drawLandscape、drawRig、drawHook。[mine-art.ts](../apps/client/src/rendering/mine-art.ts) 提供 TS 适配。改签名时同步检查正式 MineRenderer 和 [原型调用方](../flash-art-prototype/game.js)；drawRig 的 effort 与秒数用于动作表现。
- [catalog.config.ts](../packages/game-config/src/catalog.config.ts) 的字符串键贯通抽取、商店、库存、效果和图标。新增道具要核对 category、passive、mode、对应处理器和图标；固定物体还需核对 MineKind 和部署判定。
- [item-icons.ts](../apps/client/src/rendering/item-icons.ts) 中 itemIconCanvas 生成缓存画布，itemIcon 供 HTML 面板、货架和拖动预览使用。[minerals.ts](../apps/client/src/rendering/minerals.ts) 与 MineRenderer 选择场内纹理。各类幸运袋共用外观，以免揭露内容；颜料伪装优先于原纹理。

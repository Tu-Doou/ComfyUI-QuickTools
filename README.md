# ComfyUI-QuickTools

纯前端的 ComfyUI 插件（无后端节点），提供五个画布操作。所有快捷键、间距都可在 ComfyUI 设置面板里改（搜索 `QuickTools`）。

## 功能

| 功能 | 操作 | 说明 |
| --- | --- | --- |
| 切割连线 | 修饰键（默认 `Ctrl`）+ 右键拖动 | 画白色虚线，扫过的连线实时变亮，松开右键后断开；兼容子图内部 |
| 收藏节点菜单 | `Q` | 黑色简约菜单，列出节点库里收藏的节点；选中后节点左上角跟随鼠标，左键放置，`Esc` 取消 |
| 快速连接 | 选中两个节点后按 `F` | 先按端口名称连，再按类型连；两个方向都试，取能连得更多的那个 |
| 对齐 | 按住 `Alt+Q` 并移动鼠标 | 已排成一竖条/一横条时沿该方向等间距排开；否则向该方向边缘对齐并「挤开」重叠；被完全盖住的节点跟随父节点 |
| 拉伸 | 按住 `Alt+S` 并移动鼠标 | 上下：统一到最高；左右：统一到最宽 |

## 设置项

| id | 默认值 | 作用 |
| --- | --- | --- |
| `QuickTools.Key.FavMenu` | `Q` | 收藏菜单快捷键 |
| `QuickTools.Key.QuickConnect` | `F` | 快速连接快捷键 |
| `QuickTools.Key.Align` | `Alt+Q` | 对齐手势快捷键 |
| `QuickTools.Key.Stretch` | `Alt+S` | 拉伸手势快捷键 |
| `QuickTools.Cut.Modifier` | `Ctrl` | 切割连线的修饰键（Ctrl / Alt / Shift） |
| `QuickTools.Align.Gap` | `10` | 对齐时节点间距（等间距排开 / 挤开） |
| `QuickTools.Align.Threshold` | `40` | 对齐 / 拉伸手势每触发一次所需的鼠标移动距离（px） |

快捷键格式：`Q`、`Alt+Q`、`Ctrl+Shift+E`；留空表示禁用。

## 目录结构

```
ComfyUI-QuickTools/
├─ __init__.py            只声明 WEB_DIRECTORY，让 ComfyUI 加载 web/
├─ web/
│  ├─ quick_tools.js      入口：按顺序安装各模块、汇总设置项
│  └─ qt/
│     ├─ core.js          公共：app 入口、设置读取、快捷键解析、鼠标位置、画布小工具
│     ├─ keys.js          统一的 keydown 分发（优先级见文件内注释）
│     ├─ gesture.js       「按住快捷键 + 移动鼠标」手势的公共实现（对齐/拉伸共用）
│     ├─ layout.js        纯几何计算：挤开、隐藏节点归组、一条判定、等间距排开、对齐计划
│     ├─ cutLinks.js      功能 1：切割连线
│     ├─ favMenu.js       功能 2：收藏菜单 + 跟随鼠标放置
│     ├─ quickConnect.js  功能 3：快速连接
│     ├─ align.js         功能 4：对齐（取数据 / 写回，计算在 layout.js）
│     └─ stretch.js       功能 5：拉伸
├─ tests/layout.test.mjs  layout.js 的单元测试
└─ package.json           仅用于 `npm test`
```

约定：
- 只有 `qt/core.js` 引用 ComfyUI 的 `scripts/app.js`，其它模块都从 `core.js` 取。
- 功能模块导出 `settings`（设置项）、`install()`（注册事件）、`onKeyDown(e)`（返回 `true` 表示已处理）。
- 不依赖 ComfyUI 的计算放进 `layout.js`，这样能直接用 node 测。

### 新增一个功能

1. 在 `web/qt/` 新建 `xxx.js`，导出 `settings` / `install` / `onKeyDown`。
2. 设置 id 加进 `core.js` 的 `K`。
3. `quick_tools.js` 里 `install()` 并把 `settings` 加进 `registerExtension`。
4. `keys.js` 里按优先级插入 `onKeyDown`。

## 开发

```bash
npm test      # 运行 layout.js 的单元测试（需要 Node 18+）
```

## 用补丁更新

收到 `.patch` 文件后，在插件目录（含 `__init__.py` 的那一层）执行：

```bash
git apply --check xxx.patch   # 先检查能否应用，不改动文件
git apply xxx.patch           # 应用
```

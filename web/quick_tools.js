/**
 * ComfyUI-QuickTools —— 入口文件：只负责把各功能模块装配起来。
 *
 *  1. cutLinks     修饰键 + 右键拖动：画切割线，切断沿途连线
 *  2. favMenu      Q：收藏节点菜单，选中后跟随鼠标放置
 *  3. quickConnect F：选中两个节点后快速连接
 *  4. align        按住 Alt+Q + 移动鼠标：对齐 / 等间距排开 / 挤开
 *  5. stretch      按住 Alt+S + 移动鼠标：统一高 / 宽
 *
 * 所有快捷键与间距都可在 ComfyUI 设置面板中修改（搜索 QuickTools）。
 * 目录说明见 README.md。
 */
import { app, installMouseTracker } from "./qt/core.js";
import * as align from "./qt/align.js";
import * as cutLinks from "./qt/cutLinks.js";
import * as favMenu from "./qt/favMenu.js";
import { gestureSettings } from "./qt/gesture.js";
import { installKeys } from "./qt/keys.js";
import * as quickConnect from "./qt/quickConnect.js";
import * as stretch from "./qt/stretch.js";

// 注意顺序：鼠标位置跟踪必须最先安装
installMouseTracker();
cutLinks.install();
favMenu.install();
align.install();
stretch.install();
installKeys();

app.registerExtension({
    name: "QuickTools.CutLinkFavMenuQuickConnect",
    settings: [
        ...favMenu.settings,
        ...quickConnect.settings,
        ...align.settings,
        ...stretch.settings,
        ...cutLinks.settings,
        ...gestureSettings,
    ],
});

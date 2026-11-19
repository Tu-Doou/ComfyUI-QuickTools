/**
 * 统一的键盘分发：所有 keydown 只在这里监听一次，按优先级交给各功能模块。
 * 各模块的 onKeyDown / onModalKey 返回 true 表示“已处理，不再往下分发”。
 */
import { isTyping } from "./core.js";
import * as align from "./align.js";
import * as favMenu from "./favMenu.js";
import * as quickConnect from "./quickConnect.js";
import * as stretch from "./stretch.js";

export function installKeys() {
    window.addEventListener(
        "keydown",
        (e) => {
            // 1. 放置中 / 菜单打开：键盘独占
            if (favMenu.onModalKey(e)) return;

            // 2. 在输入框里打字时不触发任何快捷键
            if (isTyping(e)) return;

            // 3. 手势类（按住 + 移动鼠标）
            if (align.onKeyDown(e)) return;
            if (stretch.onKeyDown(e)) return;

            // 4. 一次性快捷键
            if (favMenu.onKeyDown(e)) return;
            quickConnect.onKeyDown(e);
        },
        true
    );
}

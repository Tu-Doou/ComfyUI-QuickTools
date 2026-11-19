/**
 * “按住快捷键 + 移动鼠标”手势的公共实现（对齐 / 拉伸共用）。
 *
 * 用法：
 *   const g = createHoldGesture({ settingId, defaultCombo, onStep(dx, dy) {...} });
 *   g.install();                // 注册 pointermove / keyup / blur
 *   g.onKeyDown(e)              // 在统一的 keydown 分发里调用，命中返回 true
 */
import { K, getCombo, matchCombo, mouse, numSetting, selectedNodes, swallow } from "./core.js";

export function createHoldGesture({ settingId, defaultCombo, onStep }) {
    const st = { active: false, combo: null, code: "", ox: 0, oy: 0 };

    return {
        get active() {
            return st.active;
        },

        // 按下快捷键：至少选中两个节点才开始；按住期间屏蔽按键重复
        onKeyDown(e) {
            const combo = getCombo(settingId, defaultCombo);
            if (!matchCombo(e, combo)) return false;
            swallow(e);
            if (!e.repeat && !st.active && selectedNodes().length >= 2) {
                st.active = true;
                st.combo = combo;
                st.code = e.code;
                st.ox = mouse.x;
                st.oy = mouse.y;
            }
            return true;
        },

        onKeyUp(e) {
            if (!st.active) return;
            const c = st.combo;
            if (
                e.code === st.code ||
                e.altKey !== c.alt ||
                e.ctrlKey !== c.ctrl ||
                e.shiftKey !== c.shift ||
                e.metaKey !== c.meta
            ) {
                st.active = false;
                swallow(e); // 避免松开 Alt 时浏览器菜单栏获得焦点
            }
        },

        // 鼠标每移动超过阈值触发一次 onStep(dx, dy)
        onMove(e) {
            if (!st.active) return;
            const dx = e.clientX - st.ox;
            const dy = e.clientY - st.oy;
            if (Math.hypot(dx, dy) >= Math.max(5, numSetting(K.threshold, 40))) {
                st.ox = e.clientX;
                st.oy = e.clientY;
                onStep(dx, dy);
            }
        },

        cancel() {
            st.active = false;
        },

        install() {
            window.addEventListener("pointermove", (e) => this.onMove(e), true);
            window.addEventListener("keyup", (e) => this.onKeyUp(e), true);
            window.addEventListener("blur", () => this.cancel());
        },
    };
}

// 对齐 / 拉伸共用的设置项
export const gestureSettings = [
    {
        id: K.threshold,
        name: "QuickTools：对齐 / 拉伸手势触发所需的鼠标移动距离 (px)",
        type: "number",
        defaultValue: 40,
        attrs: { min: 5, max: 400, step: 5 },
    },
];

// 由鼠标位移得到方向 / 轴
export const dirOf = (dx, dy) => (Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? "left" : "right") : dy < 0 ? "up" : "down");
export const axisOf = (dx, dy) => (Math.abs(dx) >= Math.abs(dy) ? "w" : "h");

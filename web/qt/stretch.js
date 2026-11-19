/**
 * 功能 5：按住 Alt+S 并移动鼠标。
 *   - 上下：所有选中节点的高度统一到最高者
 *   - 左右：所有选中节点的宽度统一到最宽者
 * 折叠的节点会被跳过；比较的是节点主体尺寸（不含标题栏）。
 */
import { K, KEY_TIP, selectedNodes, withUndo } from "./core.js";
import { axisOf, createHoldGesture } from "./gesture.js";
import { stretchTarget } from "./layout.js";

export const settings = [
    {
        id: K.stretch,
        name: "QuickTools：拉伸手势快捷键（按住 + 移动鼠标：上下统一高，左右统一宽）",
        type: "text",
        defaultValue: "Alt+S",
        tooltip: KEY_TIP,
    },
];

// axis: "h" 统一高度（取最高者），"w" 统一宽度（取最宽者）
function stretchNodes(axis) {
    const idx = axis === "h" ? 1 : 0;
    const nodes = selectedNodes().filter((n) => n.size && !n.flags?.collapsed);
    if (nodes.length < 2) return;
    const target = stretchTarget(
        nodes.map((n) => n.size),
        idx
    );
    const todo = nodes.filter((n) => n.size[idx] !== target);
    if (!todo.length) return;
    withUndo(() => {
        for (const n of todo) {
            const size = [n.size[0], n.size[1]];
            size[idx] = target;
            if (typeof n.setSize === "function") n.setSize(size);
            else n.size = size;
        }
    });
}

export const gesture = createHoldGesture({
    settingId: K.stretch,
    defaultCombo: "Alt+S",
    onStep: (dx, dy) => stretchNodes(axisOf(dx, dy)),
});

export const install = () => gesture.install();
export const onKeyDown = (e) => gesture.onKeyDown(e);

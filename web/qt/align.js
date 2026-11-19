/**
 * 功能 4：按住 Alt+Q 并向某方向移动鼠标。
 *   - 已排成一竖条 / 一横条：沿该方向等间距排开
 *   - 否则：向该方向边缘对齐，重叠的节点自动「挤开」并留出间距
 *   - 被另一个选中节点完全盖住的节点，跟随盖住它的节点移动
 * 几何计算全部在 layout.js（纯函数），这里只负责取数据与写回。
 */
import { K, KEY_TIP, boundsOf, getGraph, numSetting, selectedNodes, withUndo } from "./core.js";
import { createHoldGesture, dirOf } from "./gesture.js";
import { planAlign } from "./layout.js";

export const settings = [
    {
        id: K.align,
        name: "QuickTools：对齐手势快捷键（按住 + 移动鼠标）",
        type: "text",
        defaultValue: "Alt+Q",
        tooltip: KEY_TIP,
    },
    {
        id: K.gap,
        name: "QuickTools：对齐时的节点间距 (px)（等间距排开 / 挤开）",
        type: "number",
        defaultValue: 10,
        attrs: { min: 0, max: 200, step: 1 },
    },
];

function alignNodes(dir) {
    const nodes = selectedNodes();
    if (nodes.length < 2) return;
    const gap = Math.max(0, numSetting(K.gap, 10));

    const zOrder = new Map();
    (getGraph()?._nodes || []).forEach((n, i) => zOrder.set(n, i));

    const all = nodes.map((n) => {
        const b = boundsOf(n);
        return { n, x: b.x, y: b.y, w: b.w, h: b.h, nx: b.x, ny: b.y };
    });

    const moves = planAlign(all, dir, gap, zOrder);
    if (!moves) return;
    for (const { n, dx, dy } of moves) {
        n.pos[0] += dx;
        n.pos[1] += dy;
    }
}

export const gesture = createHoldGesture({
    settingId: K.align,
    defaultCombo: "Alt+Q",
    onStep: (dx, dy) => withUndo(() => alignNodes(dirOf(dx, dy))),
});

export const install = () => gesture.install();
export const onKeyDown = (e) => gesture.onKeyDown(e);

/**
 * 公共基础：app / LiteGraph 入口、设置读取、快捷键解析、鼠标位置、画布小工具。
 * 这里是整个插件里唯一 import ComfyUI 的 app.js 的地方（路径深度只需改这一处）。
 */
import { app } from "../../../scripts/app.js";

export { app };
export const LG = () => globalThis.LiteGraph;

/* ------------------------------------------------------------------ */
/* 设置项 id                                                           */
/* ------------------------------------------------------------------ */

export const K = {
    fav: "QuickTools.Key.FavMenu",
    connect: "QuickTools.Key.QuickConnect",
    align: "QuickTools.Key.Align",
    stretch: "QuickTools.Key.Stretch",
    cutMod: "QuickTools.Cut.Modifier",
    gap: "QuickTools.Align.Gap",
    threshold: "QuickTools.Align.Threshold", // 对齐 / 拉伸手势共用
};

export function getSetting(id, def) {
    let v;
    try {
        v = app.extensionManager.setting.get(id);
    } catch {}
    if (v === undefined || v === null) {
        try {
            v = app.ui.settings.getSettingValue(id);
        } catch {}
    }
    return v === undefined || v === null ? def : v;
}

export function numSetting(id, def) {
    const n = Number(getSetting(id, def));
    return Number.isFinite(n) ? n : def;
}

/* ------------------------------------------------------------------ */
/* 快捷键解析                                                          */
/* ------------------------------------------------------------------ */

// "Alt+Q" -> { ctrl, alt, shift, meta, key }
export function parseCombo(str) {
    if (!str || typeof str !== "string") return null;
    const parts = str
        .split("+")
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
    const c = { ctrl: false, alt: false, shift: false, meta: false, key: "" };
    for (const p of parts) {
        if (p === "ctrl" || p === "control") c.ctrl = true;
        else if (p === "alt" || p === "option") c.alt = true;
        else if (p === "shift") c.shift = true;
        else if (["meta", "cmd", "command", "win"].includes(p)) c.meta = true;
        else c.key = p;
    }
    return c.key ? c : null;
}

export function matchCombo(e, c) {
    if (!c) return false;
    if (e.ctrlKey !== c.ctrl || e.altKey !== c.alt || e.shiftKey !== c.shift || e.metaKey !== c.meta) return false;
    const k = c.key;
    const code = (e.code || "").toLowerCase();
    if (k.length === 1) {
        if (/[a-z]/.test(k)) return code === "key" + k; // 用物理键位，避免 Mac 上 Alt+Q 变成 œ
        if (/[0-9]/.test(k)) return code === "digit" + k || code === "numpad" + k;
        return e.key === k;
    }
    return code === k || (e.key || "").toLowerCase() === k;
}

export const getCombo = (id, def) => parseCombo(getSetting(id, def));

export const KEY_TIP = "格式如 Q、F、Alt+Q、Ctrl+Shift+E；留空表示禁用";

/* ------------------------------------------------------------------ */
/* 鼠标位置                                                            */
/* ------------------------------------------------------------------ */

export const mouse = { x: window.innerWidth / 2, y: window.innerHeight / 2 };

// 必须最先安装，其他模块的 pointermove 才能读到最新位置
export function installMouseTracker() {
    window.addEventListener(
        "pointermove",
        (e) => {
            mouse.x = e.clientX;
            mouse.y = e.clientY;
        },
        true
    );
}

/* ------------------------------------------------------------------ */
/* 画布 / 节点小工具                                                    */
/* ------------------------------------------------------------------ */

export function getCanvasEl() {
    return app.canvas?.canvas;
}

export function getGraph() {
    return app.canvas?.graph ?? app.graph;
}

export function clientToGraph(cx, cy) {
    const c = app.canvas;
    const rect = c.canvas.getBoundingClientRect();
    const ds = c.ds;
    return [(cx - rect.left) / ds.scale - ds.offset[0], (cy - rect.top) / ds.scale - ds.offset[1]];
}

export function toast(detail, severity = "warn") {
    try {
        app.extensionManager.toast.add({ severity, summary: "QuickTools", detail, life: 2500 });
    } catch {
        console.log("[QuickTools]", detail);
    }
}

export function isTyping(e) {
    const t = e.target;
    if (!t || !t.tagName) return false;
    const tag = t.tagName;
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || t.isContentEditable;
}

export function swallow(e) {
    e.preventDefault();
    e.stopImmediatePropagation();
}

// 把一次修改包成一个撤销步骤
export function withUndo(fn) {
    const graph = getGraph();
    graph.beforeChange?.();
    try {
        fn();
    } finally {
        graph.afterChange?.();
        app.canvas.setDirty(true, true);
    }
}

export function selectedNodes() {
    return Object.values(app.canvas?.selected_nodes || {}).filter((n) => n && n.pos);
}

export function titleH(node) {
    const mode = node.constructor?.title_mode ?? node.title_mode;
    return mode === LG().NO_TITLE ? 0 : LG().NODE_TITLE_HEIGHT ?? 30;
}

// 节点的可视矩形（含标题栏）
export function boundsOf(node) {
    const th = titleH(node);
    const collapsed = !!node.flags?.collapsed;
    const w = collapsed ? node._collapsed_width || LG().NODE_COLLAPSED_WIDTH || 80 : node.size[0];
    const h = collapsed ? th : node.size[1] + th;
    return { x: node.pos[0], y: node.pos[1] - th, w, h };
}

/**
 * 功能 1：修饰键（默认 Ctrl）+ 右键拖动画切割线，松开后切断沿途连线。
 * 切割线扫过的连线会实时变亮；兼容子图内部（含子图输入 / 输出节点）。
 */
import { K, LG, app, clientToGraph, getCanvasEl, getGraph, getSetting, swallow, withUndo } from "./core.js";

// hits: 切割线扫过的连线 id -> { link, bright(高亮颜色) }
const cut = { active: false, pts: [], overlay: null, ctx: null, endedAt: 0, hits: new Map() };

export const settings = [
    {
        id: K.cutMod,
        name: "QuickTools：切割连线修饰键（+ 右键拖动）",
        type: "combo",
        options: ["Ctrl", "Alt", "Shift"],
        defaultValue: "Ctrl",
    },
];

function cutModHeld(e) {
    const m = getSetting(K.cutMod, "Ctrl");
    if (m === "Alt") return e.altKey;
    if (m === "Shift") return e.shiftKey;
    return e.ctrlKey;
}

/* ------------------------------------------------------------------ */
/* 切割线（屏幕上的白色虚线）                                             */
/* ------------------------------------------------------------------ */

function startOverlay() {
    const o = document.createElement("canvas");
    o.width = window.innerWidth;
    o.height = window.innerHeight;
    Object.assign(o.style, {
        position: "fixed",
        left: "0",
        top: "0",
        width: "100vw",
        height: "100vh",
        pointerEvents: "none",
        zIndex: "9999",
    });
    document.body.appendChild(o);
    cut.overlay = o;
    cut.ctx = o.getContext("2d");
}

function drawOverlay() {
    const { ctx, overlay, pts } = cut;
    if (!ctx) return;
    ctx.clearRect(0, 0, overlay.width, overlay.height);
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.shadowColor = "rgba(0,0,0,0.7)"; // 浅色背景下也能看清
    ctx.shadowBlur = 2;
    ctx.stroke();
}

/* ------------------------------------------------------------------ */
/* 几何：线段相交 / 估算连线折线（仅在拿不到 Path2D 时兜底）                */
/* ------------------------------------------------------------------ */

function segIntersect(p1, p2, p3, p4) {
    const rx = p2[0] - p1[0],
        ry = p2[1] - p1[1];
    const sx = p4[0] - p3[0],
        sy = p4[1] - p3[1];
    const d = rx * sy - ry * sx;
    if (d === 0) return false;
    const qx = p3[0] - p1[0],
        qy = p3[1] - p1[1];
    const t = (qx * sy - qy * sx) / d;
    const u = (qx * ry - qy * rx) / d;
    return t >= 0 && t <= 1 && u >= 0 && u <= 1;
}

// 按当前连线渲染模式，估算一条连线的折线路径（图坐标）
function linkPath(a, b, mode) {
    const lg = LG();
    if (mode === lg.LINEAR_LINK) {
        return [a, [a[0] + 15, a[1]], [b[0] - 15, b[1]], b];
    }
    if (mode === lg.STRAIGHT_LINK) {
        const mx = (a[0] + b[0]) / 2;
        return [a, [a[0] + 10, a[1]], [mx, a[1]], [mx, b[1]], [b[0] - 10, b[1]], b];
    }
    const dist = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const c1 = [a[0] + dist * 0.25, a[1]];
    const c2 = [b[0] - dist * 0.25, b[1]];
    const out = [];
    const N = 32;
    for (let i = 0; i <= N; i++) {
        const t = i / N,
            m = 1 - t;
        out.push([
            m * m * m * a[0] + 3 * m * m * t * c1[0] + 3 * m * t * t * c2[0] + t * t * t * b[0],
            m * m * m * a[1] + 3 * m * m * t * c1[1] + 3 * m * t * t * c2[1] + t * t * t * b[1],
        ]);
    }
    return out;
}

/* ------------------------------------------------------------------ */
/* 连线命中检测 / 高亮 / 断开（兼容子图的输入输出节点）                     */
/* ------------------------------------------------------------------ */

let scratchCtx = null;
function getScratch() {
    if (!scratchCtx) scratchCtx = document.createElement("canvas").getContext("2d");
    return scratchCtx;
}

// 当前画布上正在渲染的连线（子图内部同样适用，包括连到子图输入/输出的线）
function visibleLinks() {
    const out = [];
    const set = app.canvas?.renderedPaths;
    if (!set || typeof set[Symbol.iterator] !== "function") return out;
    for (const seg of set) {
        if (seg && seg.origin_id !== undefined && seg.target_id !== undefined) out.push(seg);
    }
    return out;
}

function liveLink(link) {
    const links = getGraph()?.links;
    if (!links) return false;
    return links instanceof Map ? links.get(link.id) === link : links[link.id] === link;
}

function parseColor(c) {
    if (typeof c !== "string") return null;
    let m = c.trim().match(/^#([0-9a-f]{3})$/i);
    if (m) return m[1].split("").map((h) => parseInt(h + h, 16));
    m = c.trim().match(/^#([0-9a-f]{6})/i);
    if (m) return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16));
    m = c.match(/rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i);
    if (m) return [+m[1], +m[2], +m[3]];
    return null;
}

function lighten(c) {
    const rgb = parseColor(c);
    if (!rgb) return "#ffffff";
    return "rgb(" + rgb.map((v) => Math.round(v + (255 - v) * 0.6)).join(",") + ")";
}

function markHit(link) {
    if (cut.hits.has(link.id)) return;
    const canvas = app.canvas;
    const typeColor = canvas.constructor?.link_type_colors?.[link.type];
    const base = link.color || typeColor || canvas.default_link_color;
    cut.hits.set(link.id, { link, bright: lighten(base) });
    canvas.setDirty(true, true);
}

function restoreHits() {
    app.canvas?.setDirty(true, true);
}

// 新版前端渲染连线时不读取 link.color，只认 renderLink 的 color 参数，
// 所以包一层 renderLink：被切割线扫到的连线用更亮的颜色绘制（仍在节点下方，无需改动数据）
function installLinkHook() {
    const canvas = app.canvas;
    if (!canvas || canvas.__qtLinkHook || typeof canvas.renderLink !== "function") return;
    const orig = canvas.renderLink;
    canvas.renderLink = function (ctx, a, b, link, skip_border, flow, color, ...rest) {
        if (link && cut.hits.size && (color === null || color === undefined)) {
            const h = cut.hits.get(link.id);
            if (h) color = h.bright;
        }
        return orig.call(this, ctx, a, b, link, skip_border, flow, color, ...rest);
    };
    canvas.__qtLinkHook = true;
}

// 兜底：没有 Path2D 时按两端节点位置估算折线（只适用于普通节点之间的线）
function fallbackHit(link, p, q) {
    const graph = getGraph();
    const o = graph.getNodeById(link.origin_id);
    const t = graph.getNodeById(link.target_id);
    if (!o || !t) return false;
    const a = o.getConnectionPos(false, link.origin_slot, [0, 0]);
    const b = t.getConnectionPos(true, link.target_slot, [0, 0]);
    if (!a || !b) return false;
    const path = linkPath([a[0], a[1]], [b[0], b[1]], app.canvas.links_render_mode);
    for (let i = 0; i < path.length - 1; i++) {
        if (segIntersect(path[i], path[i + 1], p, q)) return true;
    }
    return false;
}

// 检测图坐标系下线段 p→q 经过了哪些连线
function hitSegment(p, q) {
    const canvas = app.canvas;
    if (canvas.links_render_mode === LG().HIDDEN_LINK) return;
    const ctx = getScratch();
    ctx.lineWidth = (canvas.connections_width || 3) + 7;
    const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 3));

    for (const link of visibleLinks()) {
        if (cut.hits.has(link.id)) continue;
        let hit = false;
        if (link.path) {
            for (let i = 0; i <= n && !hit; i++) {
                const t = i / n;
                hit = ctx.isPointInStroke(link.path, p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t);
            }
        } else {
            hit = fallbackHit(link, p, q);
        }
        if (hit) markHit(link);
    }
}

function disconnectLink(graph, link) {
    const target = graph.getNodeById(link.target_id);
    if (target) {
        target.disconnectInput(link.target_slot); // 起点是子图输入时同样由它处理
        return;
    }
    // 目标是子图的输出节点
    const slot = graph.outputNode?.slots?.[link.target_slot];
    if (slot?.disconnect) {
        slot.disconnect();
        return;
    }
    graph.removeLink?.(link.id);
}

function endCut(doCut) {
    if (!cut.active) return;
    cut.active = false;
    cut.endedAt = performance.now();
    cut.overlay?.remove();
    cut.overlay = null;
    cut.ctx = null;
    cut.pts = [];

    const links = [...cut.hits.values()].map((h) => h.link);
    cut.hits.clear();
    restoreHits();

    if (!doCut || !links.length) return;
    const graph = getGraph();
    withUndo(() => {
        for (const link of links) {
            if (liveLink(link)) disconnectLink(graph, link);
        }
    });
}

/* ------------------------------------------------------------------ */
/* 事件注册                                                            */
/* ------------------------------------------------------------------ */

export function install() {
    window.addEventListener(
        "pointerdown",
        (e) => {
            if (e.button === 2 && cutModHeld(e) && e.target === getCanvasEl()) {
                swallow(e);
                cut.active = true;
                cut.pts = [[e.clientX, e.clientY]];
                cut.hits.clear();
                installLinkHook();
                startOverlay();
            }
        },
        true
    );

    window.addEventListener(
        "pointermove",
        (e) => {
            if (!cut.active) return;
            const last = cut.pts[cut.pts.length - 1];
            if (Math.hypot(e.clientX - last[0], e.clientY - last[1]) >= 3) {
                cut.pts.push([e.clientX, e.clientY]);
                drawOverlay();
                hitSegment(clientToGraph(last[0], last[1]), clientToGraph(e.clientX, e.clientY));
            }
        },
        true
    );

    window.addEventListener(
        "pointerup",
        (e) => {
            if (cut.active && e.button === 2) {
                swallow(e);
                endCut(true);
            }
        },
        true
    );

    window.addEventListener("pointercancel", () => endCut(false), true);
    window.addEventListener("blur", () => endCut(false));

    // 吞掉切割过程中产生的兼容鼠标事件和右键菜单
    for (const type of ["mousedown", "mouseup", "auxclick", "contextmenu"]) {
        window.addEventListener(
            type,
            (e) => {
                if (cut.active || performance.now() - cut.endedAt < 400) {
                    if (type === "contextmenu" || e.button === 2) swallow(e);
                }
            },
            true
        );
    }
}

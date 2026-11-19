/**
 * 纯几何计算（不依赖 ComfyUI / 浏览器，可直接用 node 单测）。
 *
 * item 约定：{ n, x, y, w, h, nx, ny }
 *   n      对应的节点对象（仅用来比较绘制顺序，可为任意对象）
 *   x,y,w,h 当前可视矩形（含标题栏）
 *   nx,ny  计算出的目标左上角
 */

/**
 * 一维“挤开”：items 沿 k 轴（尺寸为 sz）保持顺序，相邻至少间隔 gap，
 * 并使总位移最小（重叠的一组会向两侧各自就近分开）。
 */
export function separate(items, k, sz, gap) {
    const sorted = [...items].sort((a, b) => a[k] - b[k]);
    const clusters = [];
    const recalc = (c) => {
        const last = c.items[c.items.length - 1];
        c.total = last.off + last.it[sz];
        c.pos = c.items.reduce((s, e) => s + (e.it[k] - e.off), 0) / c.items.length;
    };
    for (const it of sorted) {
        const c = { items: [{ it, off: 0 }] };
        recalc(c);
        clusters.push(c);
        while (clusters.length > 1) {
            const cur = clusters[clusters.length - 1];
            const prev = clusters[clusters.length - 2];
            if (prev.pos + prev.total + gap <= cur.pos) break;
            for (const e of cur.items) {
                e.off += prev.total + gap;
                prev.items.push(e);
            }
            clusters.pop();
            recalc(prev);
        }
    }
    const result = new Map();
    for (const c of clusters) for (const e of c.items) result.set(e.it, c.pos + e.off);
    for (const [it, v] of result) it[k] = v;
}

/**
 * 找出被其他 item 完全盖住的“隐藏节点”。
 * zOrder: Map(节点 -> 绘制顺序)，两者完全重合时，后绘制（在上层）的算父节点。
 * 返回根 item 列表；每个 item 会得到 parent / root 字段。
 */
export function groupHidden(items, zOrder = new Map()) {
    const T = 1; // 容差，避免 1px 误差
    const inside = (a, b) => b.x >= a.x - T && b.y >= a.y - T && b.x + b.w <= a.x + a.w + T && b.y + b.h <= a.y + a.h + T;
    const covers = (a, b) => inside(a, b) && (!inside(b, a) || (zOrder.get(a.n) ?? 0) > (zOrder.get(b.n) ?? 0));

    for (const b of items) {
        let p = null;
        for (const a of items) {
            if (a === b || !covers(a, b)) continue;
            if (!p || a.w * a.h < p.w * p.h) p = a; // 选面积最小的盖住者
        }
        b.parent = p;
    }
    const roots = [];
    for (const b of items) {
        let r = b;
        for (let guard = 0; r.parent && guard < 1000; guard++) r = r.parent;
        b.root = r;
        if (r === b) roots.push(b);
    }
    return roots;
}

/** 是否排成“一条”：取最宽（竖条）/最高（横条）的 item，其余都落在它的范围内。 */
export function isStrip(roots, vertical) {
    const lo = vertical ? "x" : "y";
    const sz = vertical ? "w" : "h";
    const W = roots.reduce((m, i) => (i[sz] > m[sz] ? i : m));
    return roots.every((i) => i[lo] >= W[lo] - 1 && i[lo] + i[sz] <= W[lo] + W[sz] + 1);
}

/** 等间距排开：往 dir 方向靠，以该方向最靠边的 item 为起点依次贴紧。 */
export function packStrip(roots, dir, gap) {
    const vertical = dir === "up" || dir === "down";
    const pos = vertical ? "y" : "x";
    const sz = vertical ? "h" : "w";
    const k = vertical ? "ny" : "nx";
    const sorted = [...roots].sort((a, b) => a[pos] - b[pos]);
    if (dir === "up" || dir === "left") {
        let cur = sorted[0][pos];
        for (const it of sorted) {
            it[k] = cur;
            cur += it[sz] + gap;
        }
    } else {
        let cur = Math.max(...sorted.map((i) => i[pos] + i[sz]));
        for (let j = sorted.length - 1; j >= 0; j--) {
            const it = sorted[j];
            it[k] = cur - it[sz];
            cur = it[k] - gap;
        }
    }
}

/** 向 dir 方向的边缘对齐（以最靠该方向的 item 为基准）。 */
export function alignToEdge(items, dir) {
    if (dir === "left") {
        const t = Math.min(...items.map((i) => i.x));
        items.forEach((i) => (i.nx = t));
    } else if (dir === "right") {
        const t = Math.max(...items.map((i) => i.x + i.w));
        items.forEach((i) => (i.nx = t - i.w));
    } else if (dir === "up") {
        const t = Math.min(...items.map((i) => i.y));
        items.forEach((i) => (i.ny = t));
    } else {
        const t = Math.max(...items.map((i) => i.y + i.h));
        items.forEach((i) => (i.ny = t - i.h));
    }
}

/**
 * 对齐总入口。
 *  - 已排成一竖条/一横条（沿 dir 方向）：等间距排开
 *  - 否则：边缘对齐 + 挤开重叠
 *  - 被盖住的隐藏节点不参与计算，跟随父节点平移
 * 返回 [{ n, dx, dy }]（每个节点需要平移的量）；不足两个有效节点时返回 null。
 */
export function planAlign(all, dir, gap, zOrder) {
    const roots = groupHidden(all, zOrder);
    if (roots.length < 2) return null;

    const vertical = dir === "up" || dir === "down";
    if (isStrip(roots, vertical)) {
        packStrip(roots, dir, gap);
    } else {
        alignToEdge(roots, dir);
        // 左右对齐时在竖直方向挤开，上下对齐时在水平方向挤开
        if (vertical) separate(roots, "nx", "w", gap);
        else separate(roots, "ny", "h", gap);
    }

    return all.map((i) => ({ n: i.n, dx: i.root.nx - i.root.x, dy: i.root.ny - i.root.y }));
}

/**
 * 拉伸：把 sizes 里 idx 维度（0=宽 1=高）统一到最大值。
 * sizes: [[w,h], ...]；返回目标值。
 */
export function stretchTarget(sizes, idx) {
    return Math.max(...sizes.map((s) => s[idx]));
}

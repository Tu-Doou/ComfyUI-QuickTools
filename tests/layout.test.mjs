import test from "node:test";
import assert from "node:assert/strict";
import { groupHidden, isStrip, packStrip, planAlign, separate, stretchTarget } from "../web/qt/layout.js";

// 构造 item：n 是节点占位对象
const item = (x, y, w, h) => ({ n: { id: Math.random() }, x, y, w, h, nx: x, ny: y });
const apply = (all, moves) => moves.forEach(({ n, dx, dy }) => {
    const i = all.find((a) => a.n === n);
    i.x += dx;
    i.y += dy;
});
const pos = (all) => all.map((i) => [i.x, i.y]);

test("separate：重叠的一组向两侧就近分开，并保持间距", () => {
    const a = [{ ny: 0, h: 100 }, { ny: 60, h: 100 }];
    separate(a, "ny", "h", 10);
    assert.deepEqual(a.map((i) => i.ny), [-25, 85]);
});

test("groupHidden：被完全盖住的节点归到最外层父节点", () => {
    const A = item(0, 0, 200, 200);
    const B = item(10, 10, 100, 100);
    const C = item(20, 20, 20, 20);
    const D = item(500, 0, 50, 50);
    const roots = groupHidden([A, B, C, D]);
    assert.deepEqual(roots, [A, D]);
    assert.equal(C.root, A);
    assert.equal(B.root, A);
});

test("groupHidden：完全重合时，绘制在上层（顺序靠后）的是父节点", () => {
    const A = item(0, 0, 100, 100);
    const B = item(0, 0, 100, 100);
    const z = new Map([[A.n, 0], [B.n, 1]]);
    const roots = groupHidden([A, B], z);
    assert.deepEqual(roots, [B]);
    assert.equal(A.root, B);
});

test("isStrip：最宽节点盖住其余节点的水平范围 → 竖条；并排 → 不是", () => {
    const col = [item(0, 0, 200, 50), item(10, 100, 100, 50), item(150, 200, 40, 50)];
    assert.equal(isStrip(col, true), true);
    const row = [item(0, 0, 100, 50), item(300, 0, 100, 50)];
    assert.equal(isStrip(row, true), false);
    assert.equal(isStrip(row, false), true);
});

test("packStrip：往上从最上面起头往下贴；往下从最下面起头往上贴", () => {
    const mk = () => [item(0, 0, 100, 100), item(0, 300, 100, 80), item(0, 500, 100, 60)];
    const up = mk();
    packStrip(up, "up", 10);
    assert.deepEqual(up.map((i) => i.ny), [0, 110, 200]);
    const down = mk();
    packStrip(down, "down", 10);
    assert.equal(down[2].ny, 500);
    assert.equal(down[1].ny, 500 - 10 - 80);
    assert.equal(down[0].ny, 500 - 10 - 80 - 10 - 100);
});

test("planAlign：竖条里藏着的节点跟随父节点，且重复执行结果不变", () => {
    const A = item(0, 0, 200, 100);
    const B = item(10, 300, 150, 80);
    const H = item(20, 310, 50, 30); // 藏在 B 里面
    const C = item(0, 500, 200, 60);
    const all = [A, B, H, C];
    apply(all, planAlign(all, "up", 10, new Map()));
    assert.deepEqual(pos(all), [[0, 0], [10, 110], [20, 120], [0, 200]]);
    apply(all, planAlign(all, "up", 10, new Map()));
    assert.deepEqual(pos(all), [[0, 0], [10, 110], [20, 120], [0, 200]]);
});

test("planAlign：散乱节点先边缘对齐，再沿横条等间距排开", () => {
    const all = [item(0, 0, 100, 100), item(300, 50, 200, 100), item(600, 200, 100, 100)];
    apply(all, planAlign(all, "up", 10, new Map()));
    assert.deepEqual(all.map((i) => i.y), [0, 0, 0]);
    apply(all, planAlign(all, "right", 10, new Map()));
    assert.deepEqual(all.map((i) => i.x), [280, 390, 600]);
});

test("planAlign：错开重叠的节点，边缘对齐后挤开", () => {
    const all = [item(0, 0, 100, 100), item(50, 60, 100, 100)];
    apply(all, planAlign(all, "left", 10, new Map()));
    assert.deepEqual(pos(all), [[0, -25], [0, 85]]);
});

test("planAlign：根节点不足两个时返回 null", () => {
    const all = [item(0, 0, 100, 100), item(10, 10, 20, 20)];
    assert.equal(planAlign(all, "up", 10, new Map()), null);
});

test("stretchTarget：取最大的宽 / 高", () => {
    const sizes = [[200, 100], [300, 250], [150, 80]];
    assert.equal(stretchTarget(sizes, 0), 300);
    assert.equal(stretchTarget(sizes, 1), 250);
});

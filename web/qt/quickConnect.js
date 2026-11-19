/**
 * 功能 3：选中两个节点后按 F 快速连接（先按端口名称，再按类型）。
 */
import { K, KEY_TIP, LG, getCombo, matchCombo, selectedNodes, swallow, toast, withUndo } from "./core.js";

export const settings = [
    {
        id: K.connect,
        name: "QuickTools：快速连接快捷键（选中两个节点时）",
        type: "text",
        defaultValue: "F",
        tooltip: KEY_TIP,
    },
];

const typeOf = (s) => String(s?.type ?? "*");
const isWild = (t) => t === "*" || t === "";

function compatible(a, b) {
    const lg = LG();
    if (lg?.isValidConnection) return lg.isValidConnection(a, b);
    return a === b || isWild(a) || isWild(b);
}

// 计算 src → dst 的连接方案；score 用来比较两个方向哪个更合适
function planConnections(src, dst) {
    const outs = src.outputs || [];
    const ins = dst.inputs || [];
    const usedIn = new Set();
    const usedOut = new Set();
    const plan = [];
    let nameCnt = 0;
    let typeCnt = 0;
    const free = (i) => ins[i].link == null && !usedIn.has(i);

    // 第一轮：端口名称相同（忽略大小写）
    outs.forEach((o, oi) => {
        const on = String(o.name ?? "").toLowerCase();
        const ii = ins.findIndex(
            (inp, i) => free(i) && String(inp.name ?? "").toLowerCase() === on && compatible(typeOf(o), typeOf(inp))
        );
        if (ii >= 0) {
            plan.push([oi, ii]);
            usedIn.add(ii);
            usedOut.add(oi);
            nameCnt++;
        }
    });

    // 第二轮：类型相同，一对一依次连接
    outs.forEach((o, oi) => {
        if (usedOut.has(oi)) return;
        const ot = typeOf(o);
        if (isWild(ot)) return;
        const ii = ins.findIndex((inp, i) => free(i) && !isWild(typeOf(inp)) && compatible(ot, typeOf(inp)));
        if (ii >= 0) {
            plan.push([oi, ii]);
            usedIn.add(ii);
            usedOut.add(oi);
            typeCnt++;
        }
    });

    return { plan, score: nameCnt * 10 + typeCnt };
}

function getSelectedPair() {
    const nodes = selectedNodes().filter((n) => n.outputs !== undefined);
    return nodes.length === 2 ? nodes : null;
}

function quickConnect() {
    const pair = getSelectedPair();
    if (!pair) return;
    let [a, b] = pair;
    if (b.pos[0] < a.pos[0]) [a, b] = [b, a]; // 默认左边的作为源

    const ab = planConnections(a, b);
    const ba = planConnections(b, a);
    let src = a,
        dst = b,
        best = ab;
    if (ba.score > ab.score) {
        src = b;
        dst = a;
        best = ba;
    }

    if (!best.plan.length) {
        toast("没有找到可以连接的端口（已有连线的输入口会被跳过）");
        return;
    }
    withUndo(() => {
        for (const [oi, ii] of best.plan) src.connect(oi, dst, ii);
    });
}

export function onKeyDown(e) {
    if (!matchCombo(e, getCombo(K.connect, "F"))) return false;
    if (!getSelectedPair()) return false; // 仅在选中两个节点时覆盖默认的「专注模式」
    swallow(e);
    if (!e.repeat) quickConnect();
    return true;
}

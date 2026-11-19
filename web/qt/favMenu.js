/**
 * 功能 2：Q 键弹出「收藏节点」简约菜单；选择后节点左上角跟随鼠标，左键点击放置。
 */
import {
    K,
    KEY_TIP,
    LG,
    app,
    clientToGraph,
    getCombo,
    getGraph,
    matchCombo,
    mouse,
    swallow,
    titleH,
    toast,
} from "./core.js";

export const settings = [
    {
        id: K.fav,
        name: "QuickTools：收藏节点菜单快捷键",
        type: "text",
        defaultValue: "Q",
        tooltip: KEY_TIP,
    },
];

const placing = { node: null, pending: false };
let menuEl = null;
let menuItems = []; // { type, el }
let menuActive = 0;

/* ------------------------------------------------------------------ */
/* 收藏数据                                                            */
/* ------------------------------------------------------------------ */

function getBookmarks() {
    const keys = ["Comfy.NodeLibrary.Bookmarks.V2", "Comfy.NodeLibrary.Bookmarks"];
    for (const key of keys) {
        let v;
        try {
            v = app.extensionManager.setting.get(key);
        } catch {}
        if (!v) {
            try {
                v = app.ui.settings.getSettingValue(key);
            } catch {}
        }
        if (Array.isArray(v) && v.length) return v;
    }
    return [];
}

function collectFavorites() {
    const groups = new Map();
    const reg = LG().registered_node_types || {};
    for (const b of getBookmarks()) {
        if (typeof b !== "string" || b.endsWith("/")) continue; // 跳过文件夹条目
        const i = b.lastIndexOf("/");
        const folder = i >= 0 ? b.slice(0, i) : "";
        const type = i >= 0 ? b.slice(i + 1) : b;
        const cls = reg[type];
        if (!cls) continue; // 节点未安装
        const title = cls.title || cls.display_name || type;
        if (!groups.has(folder)) groups.set(folder, []);
        groups.get(folder).push({ type, title });
    }
    return [...groups.entries()].sort((a, b) => (a[0] === "" ? -1 : b[0] === "" ? 1 : 0));
}

/* ------------------------------------------------------------------ */
/* 菜单                                                                */
/* ------------------------------------------------------------------ */

function setActive(i) {
    if (!menuItems.length) return;
    menuActive = (i + menuItems.length) % menuItems.length;
    menuItems.forEach((it, idx) => {
        it.el.style.background = idx === menuActive ? "#262626" : "transparent";
    });
    menuItems[menuActive].el.scrollIntoView({ block: "nearest" });
}

function closeMenu() {
    menuEl?.remove();
    menuEl = null;
    menuItems = [];
}

function openMenu() {
    closeMenu();

    const el = document.createElement("div");
    Object.assign(el.style, {
        position: "fixed",
        zIndex: "10000",
        minWidth: "200px",
        maxWidth: "320px",
        maxHeight: "60vh",
        overflowY: "auto",
        background: "#000",
        border: "1px solid #333",
        borderRadius: "6px",
        padding: "4px",
        boxShadow: "0 6px 24px rgba(0,0,0,.6)",
        font: "13px/1.4 system-ui, sans-serif",
        color: "#ddd",
        userSelect: "none",
    });

    const groups = collectFavorites();
    if (!groups.length) {
        const empty = document.createElement("div");
        empty.textContent = "暂无收藏节点（在节点库中点星标/书签收藏）";
        Object.assign(empty.style, { padding: "8px 10px", color: "#888" });
        el.appendChild(empty);
    }

    for (const [folder, list] of groups) {
        if (folder) {
            const h = document.createElement("div");
            h.textContent = folder;
            Object.assign(h.style, { padding: "6px 10px 2px", fontSize: "11px", color: "#777" });
            el.appendChild(h);
        }
        for (const { type, title } of list) {
            const row = document.createElement("div");
            row.textContent = title;
            row.title = type;
            Object.assign(row.style, {
                padding: "5px 10px",
                borderRadius: "4px",
                cursor: "pointer",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
            });
            const idx = menuItems.length;
            row.addEventListener("mouseenter", () => setActive(idx));
            row.addEventListener("click", () => addNodeFromMenu(type));
            el.appendChild(row);
            menuItems.push({ type, el: row });
        }
    }

    document.body.appendChild(el);
    menuEl = el;

    const w = el.offsetWidth,
        h = el.offsetHeight;
    el.style.left = Math.max(8, Math.min(mouse.x, window.innerWidth - w - 8)) + "px";
    el.style.top = Math.max(8, Math.min(mouse.y, window.innerHeight - h - 8)) + "px";
    setActive(0);
}

/* ------------------------------------------------------------------ */
/* 放置：节点左上角跟随鼠标，左键放下                                      */
/* ------------------------------------------------------------------ */

// 让节点左上角（含标题栏）跟随鼠标
function followMouse(cx, cy) {
    const n = placing.node;
    if (!n) return;
    const [gx, gy] = clientToGraph(cx, cy);
    n.pos[0] = gx;
    n.pos[1] = gy + titleH(n);
    app.canvas.setDirty(true, true);
}

function startPlacing(node) {
    getGraph().add(node);
    placing.node = node;
    followMouse(mouse.x, mouse.y);
}

function finishPlacing(e) {
    const node = placing.node;
    if (!node) return;
    followMouse(e.clientX, e.clientY);
    placing.node = null;
    placing.pending = true;
    setTimeout(() => (placing.pending = false), 500);
    const canvas = app.canvas;
    canvas.deselectAll?.();
    if (canvas.selectNode) canvas.selectNode(node);
    else canvas.select?.(node);
    getGraph().afterChange?.();
    canvas.setDirty(true, true);
}

function cancelPlacing() {
    const node = placing.node;
    if (!node) return;
    placing.node = null;
    getGraph().remove(node);
    app.canvas.setDirty(true, true);
}

function addNodeFromMenu(type) {
    closeMenu();
    const node = LG().createNode(type);
    if (!node) {
        toast(`无法创建节点：${type}`);
        return;
    }
    startPlacing(node);
}

/* ------------------------------------------------------------------ */
/* 对外接口                                                            */
/* ------------------------------------------------------------------ */

/**
 * 菜单打开 / 放置中时，键盘由这里独占（Esc、方向键、回车等）。
 * 处于这两种状态时返回 true，调用方不再继续分发。
 */
export function onModalKey(e) {
    if (placing.node) {
        if (e.code === "Escape") {
            swallow(e);
            cancelPlacing();
        }
        return true;
    }
    if (menuEl) {
        if (e.code === "Escape" || matchCombo(e, getCombo(K.fav, "Q"))) {
            swallow(e);
            closeMenu();
        } else if (e.code === "ArrowDown") {
            swallow(e);
            setActive(menuActive + 1);
        } else if (e.code === "ArrowUp") {
            swallow(e);
            setActive(menuActive - 1);
        } else if (e.code === "Enter" || e.code === "NumpadEnter") {
            swallow(e);
            if (menuItems[menuActive]) addNodeFromMenu(menuItems[menuActive].type);
        }
        return true;
    }
    return false;
}

// 打开菜单的快捷键（覆盖默认的「队列侧边栏」快捷键）
export function onKeyDown(e) {
    if (!matchCombo(e, getCombo(K.fav, "Q"))) return false;
    swallow(e);
    if (!e.repeat) openMenu();
    return true;
}

export function install() {
    window.addEventListener(
        "pointermove",
        (e) => {
            if (placing.node) followMouse(e.clientX, e.clientY);
        },
        true
    );

    // 放置模式：左键按下即放置，并吞掉这次点击的后续事件
    window.addEventListener(
        "pointerdown",
        (e) => {
            if (placing.node && e.button === 0) {
                swallow(e);
                finishPlacing(e);
            }
        },
        true
    );
    for (const type of ["mousedown", "pointerup", "mouseup", "click"]) {
        window.addEventListener(
            type,
            (e) => {
                if (placing.pending && e.button === 0) {
                    swallow(e);
                    if (type === "click") placing.pending = false;
                }
            },
            true
        );
    }

    // 点击菜单外部关闭
    window.addEventListener(
        "pointerdown",
        (e) => {
            if (menuEl && !menuEl.contains(e.target)) closeMenu();
        },
        true
    );
}

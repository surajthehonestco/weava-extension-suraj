"use strict";
// ---- Notes cache (used by wrapper & tooltip) ----
let notesById = {};
// Track which highlight is currently showing a tooltip
let currentTipId = null;
let currentTipSpan = null;
// ========================== Get User Information ============================
// 1️⃣ Get auth token from cookie
function getAuthTokenFromCookie() {
    return new Promise((resolve) => {
        chrome.cookies.get({
            url: "https://weavadev.z10.web.core.windows.net",
            name: "authToken",
        }, (cookie) => resolve(cookie ? cookie.value : null));
    });
}
// 2️⃣ Parse JWT token
function parseJwt(token) {
    try {
        const base64Url = token.split(".")[1];
        const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
        const jsonPayload = decodeURIComponent(atob(base64)
            .split("")
            .map(c => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
            .join(""));
        return JSON.parse(jsonPayload);
    }
    catch (err) {
        console.error("JWT parsing error:", err);
        return null;
    }
}
// ✅ TEMP DEBUG VERSION using alert()
async function fetchFolderList(token) {
    try {
        const response = await fetch("https://weavadev1.azurewebsites.net/folders", {
            method: "GET",
            headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json",
            },
        });
        if (!response.ok) {
            const text = await response.text();
            const tree = document.getElementById("folderTree");
            if (tree)
                tree.innerHTML = `<div class="node static">Error: ${response.status}</div>`;
            return;
        }
        const data = await response.json();
        renderFolderList(data.folderList || []);
    }
    catch (error) {
        alert("🚨 Exception: " + error);
        const tree = document.getElementById("folderTree");
        if (tree)
            tree.innerHTML = `<div class="node static">Network error</div>`;
    }
}
// ============================
// 📁 Create Folder (POST API)
// ============================
function initCreateFolderHandler() {
    const form = document.getElementById("createFolderForm");
    if (!form) {
        console.warn("⚠️ CreateFolderForm not found in DOM yet.");
        return;
    }
    form.addEventListener("submit", async (e) => {
        e.preventDefault();
        e.stopPropagation(); // ✅ prevent sidebar collapse or page reload
        const input = document.getElementById("createFolderInput");
        let title = input?.value.trim();
        // ✅ Default folder name if input is empty
        if (!title) {
            title = "New Folder";
        }
        const token = await getAuthTokenFromCookie();
        if (!token) {
            alert("❌ User not logged in. Please sign in first.");
            return;
        }
        console.log("📁 Creating folder:", title);
        try {
            const response = await fetch("https://weavadev1.azurewebsites.net/folders/root", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({ title }),
            });
            const result = await response.json();
            console.log("📦 Folder creation response:", result);
            if (response.ok) {
                console.log(`✅ Folder "${result.title}" created successfully!`);
                input.value = "";
                // ✅ Instantly append new folder to UI without refetching everything
                const tree = document.getElementById("folderTree");
                if (tree) {
                    const newDiv = document.createElement("div");
                    newDiv.className = "folder";
                    newDiv.innerHTML = `
            <div class="folder-label child">
              <div class="caret empty"></div>
              <div class="folder-ico">📁</div>
              <span>${result.title || title}</span>
            </div>`;
                    tree.appendChild(newDiv);
                }
                // ✅ Or re-fetch all folders (if you prefer refreshing instead)
                // await fetchFolderList(token);
            }
            else {
                alert(`❌ Failed: ${result?.message || response.statusText}`);
            }
        }
        catch (err) {
            console.error("🚨 Error creating folder:", err);
            alert("⚠️ Network or API error while creating folder.");
        }
    });
}
// 4️⃣ Render folders into sidebar dynamically
function renderFolderList(folderList) {
    const tree = document.getElementById("folderTree");
    if (!tree)
        return;
    // Recursive renderer for folders + subfolders
    function renderFolders(list) {
        return list
            .map((folder) => {
            const hasSub = Array.isArray(folder.subfolders) && folder.subfolders.length > 0;
            return `
          <div class="folder">
            ${hasSub
                ? `
                <input class="folder-toggle" type="checkbox" id="f-${folder.id}" />
                <label class="folder-label" for="f-${folder.id}">
                  <div class="caret">▶</div>
                  <div class="folder-ico">📁</div>
                  <span>${folder.title || "Untitled Folder"}</span>
                </label>
                <div class="children">
                  ${renderFolders(folder.subfolders)}
                </div>`
                : `
                <div class="folder-label child">
                  <div class="caret empty"></div>
                  <div class="folder-ico">📁</div>
                  <span>${folder.title || "Untitled Folder"}</span>
                </div>`}
          </div>
        `;
        })
            .join("");
    }
    // Render main tree
    tree.innerHTML = folderList?.length
        ? renderFolders(folderList)
        : `<div class="node static">No folders available</div>`;
    console.log(`✅ Rendered ${folderList.length} folders successfully`);
}
// 5️⃣ Handle login vs logged-in state
async function checkUserLoginStatus() {
    const loginContainer = document.getElementById("loginContainer");
    const userContent = document.getElementById("userContent");
    const token = await getAuthTokenFromCookie();
    // 🟡 If no token found → show login
    if (!token) {
        console.warn("❌ No authToken found in cookies.");
        if (loginContainer)
            loginContainer.style.display = "flex";
        if (userContent)
            userContent.style.display = "none";
        return;
    }
    // ✅ Parse JWT to check expiry
    const user = parseJwt(token);
    if (!user) {
        console.warn("⚠️ Invalid JWT format.");
        if (loginContainer)
            loginContainer.style.display = "flex";
        if (userContent)
            userContent.style.display = "none";
        return;
    }
    const now = Math.floor(Date.now() / 1000); // current time in seconds
    const exp = user.exp; // JWT standard expiry field
    if (!exp || exp < now) {
        console.warn("⏰ Token expired! Please log in again.");
        if (loginContainer)
            loginContainer.style.display = "flex";
        if (userContent)
            userContent.style.display = "none";
        return;
    }
    // ✅ Valid token — show content, hide login
    console.log("✅ User authenticated:", user);
    if (loginContainer)
        loginContainer.style.display = "none";
    if (userContent)
        userContent.style.display = "block";
    // Fetch folders after successful login
    await fetchFolderList(token);
}
// ============ Utilities: XPath <-> Node, Range serialization ============
function getNodeXPath(node) {
    const parts = [];
    let n = node;
    while (n && n.nodeType !== Node.DOCUMENT_NODE) {
        let idx = 1;
        let sib = n.previousSibling;
        while (sib) {
            if (sib.nodeName === n.nodeName)
                idx++;
            sib = sib.previousSibling;
        }
        let name = n.nodeName.toLowerCase();
        if (n.nodeType === Node.TEXT_NODE)
            name = 'text()';
        parts.unshift(`${name}[${idx}]`);
        n = n.parentNode;
    }
    return '/' + parts.join('/');
}
function getNodeByXPath(xpath) {
    try {
        const result = document.evaluate(xpath, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null);
        return result.singleNodeValue;
    }
    catch {
        return null;
    }
}
function normalizeBoundary(range, isStart) {
    let node = (isStart ? range.startContainer : range.endContainer);
    let offset = (isStart ? range.startOffset : range.endOffset);
    if (node.nodeType === Node.ELEMENT_NODE) {
        const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT, null);
        let textNode = walker.nextNode();
        if (!textNode) {
            textNode = document.createTextNode('');
            node.appendChild(textNode);
        }
        node = textNode;
        offset = 0;
    }
    const txt = node;
    if (offset < 0)
        offset = 0;
    if (offset > txt.data.length)
        offset = txt.data.length;
    return { node: txt, offset };
}
function serializeSelectionRange(range) {
    const start = normalizeBoundary(range, true);
    const end = normalizeBoundary(range, false);
    return {
        startXPath: getNodeXPath(start.node),
        startOffset: start.offset,
        endXPath: getNodeXPath(end.node),
        endOffset: end.offset,
        quote: range.toString()
    };
}
function rangeFromSerialized(anchor) {
    const startNode = getNodeByXPath(anchor.startXPath);
    const endNode = getNodeByXPath(anchor.endXPath);
    if (!startNode || !endNode || startNode.nodeType !== 3 || endNode.nodeType !== 3)
        return null;
    const r = document.createRange();
    try {
        r.setStart(startNode, Math.min(anchor.startOffset, startNode.data.length));
        r.setEnd(endNode, Math.min(anchor.endOffset, endNode.data.length));
    }
    catch {
        return null;
    }
    return r;
}
function rangeFromQuote(quote) {
    if (!quote || !quote.trim())
        return null;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
    let node;
    while ((node = walker.nextNode())) {
        const t = node.data;
        const idx = t.indexOf(quote);
        if (idx >= 0) {
            const r = document.createRange();
            r.setStart(node, idx);
            r.setEnd(node, idx + quote.length);
            return r;
        }
    }
    return null;
}
// ================== Wrapping ==================
function wrapRangeWithSpan(range, color, id) {
    const span = document.createElement('span');
    span.style.backgroundColor = color;
    span.setAttribute('data-weava', 'highlight');
    span.setAttribute('data-weava-id', id);
    span.setAttribute('data-weava-color', color);
    // Set native tooltip from cache (updated on save & broadcast)
    const note = notesById[id];
    if (note)
        span.title = note;
    const contents = range.extractContents();
    span.appendChild(contents);
    range.insertNode(span);
}
// ================== Selection toolbar ==================
let toolbarHost = null;
let toolbarRoot = null;
const COLORS = ['#ffe564', '#a0e3a1', '#ffb3c7', '#a8d8ff', '#ffd59b'];
function ensureToolbar() {
    if (toolbarHost)
        return;
    toolbarHost = document.createElement('div');
    toolbarHost.style.position = 'fixed';
    toolbarHost.style.zIndex = '2147483647';
    toolbarHost.style.top = '-9999px';
    toolbarHost.style.left = '-9999px';
    toolbarHost.style.pointerEvents = 'none';
    document.documentElement.appendChild(toolbarHost);
    toolbarRoot = toolbarHost.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = `
    .bubble{display:flex;gap:8px;align-items:center;background:#111;color:#fff;border-radius:999px;padding:6px 8px;box-shadow:0 6px 18px rgba(0,0,0,.25);font-family:system-ui,-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;pointer-events:auto}
    .swatch{width:18px;height:18px;border-radius:50%;border:1px solid rgba(0,0,0,.2);cursor:pointer;box-shadow:inset 0 0 0 1px rgba(255,255,255,.45)}
    .divider{width:1px;height:18px;background:rgba(255,255,255,.2)}
    .btn{padding:2px 8px;border-radius:999px;background:#2a2a2a;cursor:pointer;font-size:12px;border:1px solid rgba(255,255,255,.15)}
    .btn:hover{background:#363636}
  `;
    const wrap = document.createElement('div');
    wrap.className = 'bubble';
    COLORS.forEach(c => {
        const d = document.createElement('div');
        d.className = 'swatch';
        d.style.background = c;
        d.title = c;
        d.addEventListener('mousedown', e => e.preventDefault());
        d.addEventListener('click', () => applyHighlight(c));
        wrap.appendChild(d);
    });
    const divider = document.createElement('div');
    divider.className = 'divider';
    wrap.appendChild(divider);
    const copyBtn = document.createElement('div');
    copyBtn.className = 'btn';
    copyBtn.textContent = 'Copy';
    copyBtn.addEventListener('mousedown', e => e.preventDefault());
    copyBtn.addEventListener('click', copySelection);
    wrap.appendChild(copyBtn);
    toolbarRoot.appendChild(style);
    toolbarRoot.appendChild(wrap);
}
function selectionRect() {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0)
        return null;
    const r = sel.getRangeAt(0);
    const rect = r.getBoundingClientRect();
    if (!rect || (rect.width === 0 && rect.height === 0))
        return null;
    return rect;
}
function showToolbarAt(rect) {
    ensureToolbar();
    if (!toolbarHost)
        return;
    const top = Math.max(8, rect.top + window.scrollY - 40);
    const left = Math.max(8, rect.left + window.scrollX + rect.width / 2 - 70);
    toolbarHost.style.top = `${top}px`;
    toolbarHost.style.left = `${left}px`;
}
function hideToolbar() { if (toolbarHost) {
    toolbarHost.style.top = '-9999px';
    toolbarHost.style.left = '-9999px';
} }
function copySelection() { const t = window.getSelection()?.toString() ?? ''; if (t)
    navigator.clipboard?.writeText(t).catch(() => { }); hideToolbar(); }
function onMouseUp() {
    const sel = window.getSelection();
    if (!sel || !sel.toString().trim()) {
        hideToolbar();
        return;
    }
    const r = selectionRect();
    if (r)
        showToolbarAt(r);
}
function onScrollOrResize() { hideToolbar(); }
// Apply highlight: serialize range first, ask BG to save, then wrap using returned id
function applyHighlight(color) {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || !sel.toString().trim()) {
        hideToolbar();
        return;
    }
    const userRange = sel.getRangeAt(0).cloneRange();
    const anchor = serializeSelectionRange(userRange);
    const payload = { text: sel.toString(), url: location.href, color, createdAt: Date.now(), anchor };
    chrome.runtime.sendMessage({ type: 'SAVE_HIGHLIGHT', highlight: payload }, (res) => {
        const id = res?.item?.id ?? String(Date.now());
        wrapRangeWithSpan(userRange, color, id);
        hideToolbar();
    });
}
// ================== Annotation editor ==================
let noteHost = null;
let noteRoot = null;
function ensureEditor() {
    if (noteHost)
        return;
    noteHost = document.createElement('div');
    noteHost.style.position = 'fixed';
    noteHost.style.zIndex = '2147483647';
    noteHost.style.top = '-9999px';
    noteHost.style.left = '-9999px';
    document.documentElement.appendChild(noteHost);
    noteRoot = noteHost.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = `
    .card{min-width:260px;max-width:360px;background:#111;color:#fff;border-radius:10px;padding:10px;box-shadow:0 10px 28px rgba(0,0,0,.35);font-family:system-ui,-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif}
    textarea{width:100%;min-height:80px;background:#1b1b1b;color:#eee;border:1px solid #333;border-radius:8px;padding:8px;resize:vertical}
    .row{display:flex;gap:8px;justify-content:flex-end;margin-top:8px}
    .btn{padding:6px 10px;border-radius:8px;border:1px solid #333;background:#222;color:#eee;cursor:pointer}
    .btn:hover{background:#2b2b2b}
    .danger{border-color:#5c2a2a;background:#2a1717}
  `;
    const card = document.createElement('div');
    card.className = 'card';
    const ta = document.createElement('textarea');
    ta.id = 'note-area';
    const row = document.createElement('div');
    row.className = 'row';
    const save = document.createElement('button');
    save.className = 'btn';
    save.textContent = 'Save';
    const del = document.createElement('button');
    del.className = 'btn danger';
    del.textContent = 'Delete';
    row.appendChild(del);
    row.appendChild(save);
    card.appendChild(ta);
    card.appendChild(row);
    noteRoot.appendChild(style);
    noteRoot.appendChild(card);
}
function showEditorForSpan(span, currentNote = '') {
    ensureEditor();
    if (!noteHost || !noteRoot)
        return;
    const r = span.getBoundingClientRect();
    const top = Math.min(window.innerHeight - 220, Math.max(8, r.bottom + window.scrollY + 8));
    const left = Math.min(window.innerWidth - 380, Math.max(8, r.left + window.scrollX));
    noteHost.style.top = `${top}px`;
    noteHost.style.left = `${left}px`;
    const ta = noteRoot.getElementById('note-area');
    ta.value = currentNote;
    const save = noteRoot.querySelector('button:not(.danger)');
    const del = noteRoot.querySelector('button.danger');
    const id = span.getAttribute('data-weava-id');
    save.onclick = () => {
        const note = ta.value.trim();
        // Optimistically update cache + DOM + open tooltip now
        notesById[id] = note;
        span.title = note;
        if (currentTipId === id && currentTipSpan === span) {
            if (note)
                showTooltip(note, lastMouseX, lastMouseY);
            else
                hideTooltip();
        }
        // Persist and notify others
        chrome.runtime.sendMessage({ type: 'UPDATE_HIGHLIGHT_NOTE', id, note });
        hideEditor();
    };
    del.onclick = () => {
        chrome.runtime.sendMessage({ type: 'DELETE_HIGHLIGHT', id });
        const parent = span.parentNode;
        while (span.firstChild)
            parent?.insertBefore(span.firstChild, span);
        parent?.removeChild(span);
        // If we were showing a tooltip for this id, hide it
        if (currentTipId === id) {
            hideTooltip();
            currentTipId = null;
            currentTipSpan = null;
        }
        hideEditor();
    };
}
function hideEditor() { if (!noteHost)
    return; noteHost.style.top = '-9999px'; noteHost.style.left = '-9999px'; }
// Click handler to open editor
document.addEventListener('click', (e) => {
    const t = e.target;
    const span = t?.closest?.('span[data-weava="highlight"]');
    if (!span)
        return;
    e.preventDefault();
    e.stopPropagation();
    const id = span.getAttribute('data-weava-id');
    chrome.storage.local.get(['highlights'], (data) => {
        const arr = Array.isArray(data?.highlights) ? data.highlights : [];
        const item = arr.find(x => x.id === id);
        showEditorForSpan(span, item?.note ?? '');
    });
}, true);
// ================== Re-apply highlights on page load ==================
function reapplyHighlightsForPage() {
    chrome.storage.local.get(['highlights'], (data) => {
        const arr = Array.isArray(data?.highlights) ? data.highlights : [];
        const here = arr.filter(x => x.url === location.href);
        here.forEach(h => {
            // Keep tooltip cache in sync
            if (h.id && typeof h.note === 'string' && h.note.trim())
                notesById[h.id] = h.note.trim();
            if (document.querySelector(`span[data-weava-id="${h.id}"]`))
                return;
            let r = null;
            if (h.anchor)
                r = rangeFromSerialized(h.anchor);
            if (!r && h.anchor?.quote)
                r = rangeFromQuote(h.anchor.quote);
            if (r) {
                wrapRangeWithSpan(r, h.color || '#ffe564', h.id);
                const inserted = document.querySelector(`span[data-weava-id="${h.id}"]`);
                if (inserted && h.note)
                    inserted.title = h.note; // Native tooltip on reapply
            }
        });
    });
}
// ================== Tooltip-on-hover (BLACK background) ==================
function refreshNotesCache() {
    chrome.storage.local.get(['highlights'], (data) => {
        const arr = Array.isArray(data?.highlights) ? data.highlights : [];
        notesById = {};
        for (const h of arr) {
            if (h?.id && typeof h.note === 'string' && h.note.trim())
                notesById[h.id] = h.note.trim();
        }
    });
}
// 6️⃣ Login popup open
function showLoginPopup() {
    chrome.runtime.sendMessage({ type: "OPEN_LOGIN_WINDOW" });
}
// Wait for DOM to be ready and attach listener
document.addEventListener("DOMContentLoaded", () => {
    const loginButton = document.getElementById("loginButton");
    if (loginButton) {
        loginButton.addEventListener("click", showLoginPopup);
        console.log("[Content] Login button listener attached");
    }
});
// Also refresh any open tooltip when storage changes
try {
    chrome.runtime.onMessage.addListener((msg) => {
        if (msg?.type === 'HIGHLIGHTS_UPDATED') {
            refreshNotesCache();
            if (currentTipId) {
                const latest = notesById[currentTipId] || '';
                if (currentTipSpan)
                    currentTipSpan.title = latest; // native tooltip sync
                if (latest)
                    showTooltip(latest, lastMouseX, lastMouseY);
                else
                    hideTooltip();
            }
        }
    });
}
catch { }
let tipHost = null;
let tipRoot = null;
let tipEl = null;
function ensureTooltip() {
    if (tipHost)
        return;
    tipHost = document.createElement('div');
    tipHost.style.position = 'fixed';
    tipHost.style.zIndex = '2147483647';
    tipHost.style.top = '-9999px';
    tipHost.style.left = '-9999px';
    tipHost.style.pointerEvents = 'none';
    document.documentElement.appendChild(tipHost);
    tipRoot = tipHost.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = `
    .tip {
      max-width: 360px;
      background: rgba(0, 0, 0, 0.92);
      color: #fff;
      padding: 8px 10px;
      border-radius: 8px;
      box-shadow: 0 10px 28px rgba(0,0,0,.35);
      font: 12.5px/1.45 system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif;
      white-space: pre-wrap;
      word-break: break-word;
      border: 1px solid rgba(255,255,255,.08);
    }
  `;
    tipEl = document.createElement('div');
    tipEl.className = 'tip';
    tipRoot.appendChild(style);
    tipRoot.appendChild(tipEl);
}
function showTooltip(text, x, y) {
    ensureTooltip();
    if (!tipHost || !tipEl)
        return;
    tipEl.textContent = text;
    const pad = 10;
    const left = Math.min(window.innerWidth - 380, x + pad);
    const top = Math.min(window.innerHeight - 200, y + pad);
    tipHost.style.left = `${left + window.scrollX}px`;
    tipHost.style.top = `${top + window.scrollY}px`;
}
function hideTooltip() {
    if (!tipHost)
        return;
    tipHost.style.top = '-9999px';
    tipHost.style.left = '-9999px';
}
let lastMouseX = 0, lastMouseY = 0;
document.addEventListener('mousemove', (e) => { lastMouseX = e.clientX; lastMouseY = e.clientY; }, { passive: true });
document.addEventListener('mouseover', (e) => {
    const span = e.target?.closest?.('span[data-weava="highlight"]');
    if (!span)
        return;
    const id = span.getAttribute('data-weava-id');
    const note = id ? notesById[id] : '';
    if (!note) {
        hideTooltip();
        currentTipId = null;
        currentTipSpan = null;
        return;
    }
    // Remember open tooltip target
    currentTipId = id;
    currentTipSpan = span;
    // Keep native tooltip in sync too
    span.title = note;
    showTooltip(note, lastMouseX, lastMouseY);
}, true);
document.addEventListener('mouseout', (e) => {
    const span = e.target?.closest?.('span[data-weava="highlight"]');
    if (!span)
        return;
    const rel = e.relatedTarget;
    if (rel && span.contains(rel))
        return;
    hideTooltip();
    currentTipId = null;
    currentTipSpan = null;
}, true);
window.addEventListener('scroll', () => hideTooltip(), { passive: true });
window.addEventListener('resize', () => hideTooltip());
// ================== Wire events & init ==================
document.addEventListener('mouseup', onMouseUp);
document.addEventListener('keyup', (e) => { if (e.key === 'Escape') {
    hideToolbar();
    hideEditor();
    hideTooltip();
} });
window.addEventListener('scroll', onScrollOrResize, { passive: true });
window.addEventListener('resize', onScrollOrResize);
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => { checkUserLoginStatus(); refreshNotesCache(); reapplyHighlightsForPage(); initCreateFolderHandler(); });
}
else {
    checkUserLoginStatus();
    refreshNotesCache();
    reapplyHighlightsForPage();
    initCreateFolderHandler();
}

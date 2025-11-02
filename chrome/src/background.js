"use strict";
// background.ts
chrome.runtime.onInstalled.addListener(() => {
    console.log('[BG] installed');
    // Enable side panel globally (Manifest V3 API)
    if (chrome.sidePanel) {
        chrome.sidePanel
            .setOptions({
            path: 'index.html',
            enabled: true,
        })
            .catch(err => console.warn('SidePanel init error:', err));
    }
});
// When the extension icon is clicked → open sidebar
if (chrome.sidePanel && chrome.action) {
    chrome.action.onClicked.addListener(async (tab) => {
        try {
            await chrome.sidePanel.open({ windowId: tab.windowId });
            console.log('[BG] side panel opened');
        }
        catch (err) {
            console.warn('SidePanel open failed:', err);
        }
    });
}
// -------------------------------
// Local Storage Utilities
// -------------------------------
function getAll(cb) {
    chrome.storage.local.get(['highlights'], (data) => {
        const arr = Array.isArray(data?.highlights) ? data.highlights : [];
        cb(arr);
    });
}
function setAll(arr, cb) {
    chrome.storage.local.set({ highlights: arr }, () => cb?.());
}
// -------------------------------
// Message Listener (CRUD actions)
// -------------------------------
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (!msg || !msg.type)
        return;
    switch (msg.type) {
        case 'SAVE_HIGHLIGHT':
            getAll(arr => {
                const item = { id: crypto.randomUUID?.() ?? String(Date.now()), ...msg.highlight };
                arr.push(item);
                setAll(arr, () => {
                    chrome.runtime.sendMessage({ type: 'HIGHLIGHTS_UPDATED' });
                    sendResponse({ ok: true, item });
                });
            });
            return true;
        case 'UPDATE_HIGHLIGHT_NOTE':
            const { id, note } = msg;
            getAll(arr => {
                const i = arr.findIndex((x) => x.id === id);
                if (i >= 0)
                    arr[i] = { ...arr[i], note };
                setAll(arr, () => {
                    chrome.runtime.sendMessage({ type: 'HIGHLIGHTS_UPDATED' });
                    sendResponse({ ok: true });
                });
            });
            return true;
        case 'DELETE_HIGHLIGHT':
            getAll(arr => {
                const out = arr.filter((x) => x.id !== msg.id);
                setAll(out, () => {
                    chrome.runtime.sendMessage({ type: 'HIGHLIGHTS_UPDATED' });
                    sendResponse({ ok: true });
                });
            });
            return true;
        case "OPEN_LOGIN_WINDOW": {
            const loginUrl = "https://weavadev.z10.web.core.windows.net/login";
            console.log("[BG] Opening login URL:", loginUrl);
            // Keep the service worker alive until the tab finishes opening
            chrome.tabs.create({ url: loginUrl })
                .then(tab => {
                console.log("[BG] Tab opened:", tab);
                sendResponse({ ok: true });
            })
                .catch(err => {
                console.error("[BG] Failed to open login tab:", err);
                sendResponse({ ok: false, error: err.message });
            });
            return true; // <-- keeps the worker alive
        }
    }
});

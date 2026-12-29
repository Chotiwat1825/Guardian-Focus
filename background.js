// background.js
importScripts('urlRules.js');

let webAppTabIds = new Set();
let webAppPorts = new Map();
let isBrowserFocused = true;
let cachedRptSubjects = [];

function broadcastToReadingTabs(message) {
    const deliveredTabIds = new Set();

    webAppPorts.forEach((port, tabId) => {
        try {
            port.postMessage(message);
            deliveredTabIds.add(tabId);
        } catch (e) {
            webAppPorts.delete(tabId);
        }
    });

    webAppTabIds.forEach(tabId => {
        if (deliveredTabIds.has(tabId)) return;
        chrome.tabs.sendMessage(tabId, message, () => {
            if (chrome.runtime.lastError) {
                // แท็บอาจจะปิดไปแล้ว สามารถละเว้น Error ได้
            }
        });
    });
}

// 🌟 อัปเดตและแจ้งเตือนสถานะเมื่อสลับแท็บ, เปลี่ยน URL, หรือพับหน้าต่างเบราว์เซอร์
function checkActiveTab() {
    chrome.tabs.query({ active: true, lastFocusedWindow: true }, (tabs) => {
        const activeTab = (tabs && tabs.length > 0) ? tabs[0] : null;

        chrome.storage.local.get([
            'isEnabled',
            'allowedSites',
            'isStrictMode',
            'isBreakMode',
            'isTimerRunning',
            'isReadingMode',
            'specialRecordMode',
            'activeStudyVideoId',
            'trackWindowBlur'
        ], (data) => {
            const isEnabled = data.isEnabled ?? true;
            const isBreakMode = data.isBreakMode || false;
            const isTimerRunning = data.isTimerRunning || false;
            const isReadingMode = data.isReadingMode ?? true;
            const rawAllowedSites = Array.isArray(data.allowedSites)
                ? data.allowedSites
                : ['reading-time.vercel.app', 'localhost', '127.0.0.1'];
            const allowedSites = rawAllowedSites.includes('reading-time.vercel.app')
                ? rawAllowedSites
                : ['reading-time.vercel.app', ...rawAllowedSites];
            const specialRecordMode = Boolean(data.specialRecordMode);
            const activeStudyVideoId = data.activeStudyVideoId || null;
            const trackWindowBlur = data.trackWindowBlur !== false;

            // ระบบป้องกันต้องทำงานและจับเวลาอยู่ และไม่ได้อยู่ในโหมดพักเบรก
            const shouldEnforce = isEnabled && isTimerRunning && isReadingMode && !isBreakMode;

            let isViolation = false;
            let domain = '';
            let path = '';
            let reason = 'OK';
            let title = activeTab ? (activeTab.title || '') : '';

            if (specialRecordMode) {
                if (!isBrowserFocused && trackWindowBlur) {
                    isViolation = true;
                    domain = 'external-app';
                    path = '';
                    reason = 'WINDOW_UNFOCUSED';
                } else if (activeTab && activeTab.url) {
                    const evalResult = evaluateSpecialFocusUrl(activeTab.url, activeStudyVideoId, allowedSites);
                    isViolation = evalResult.isViolation;
                    domain = evalResult.domain;
                    path = evalResult.path;
                    reason = evalResult.reason;
                }
            } else {
                if (!activeTab || !activeTab.url) return;
                // โหมดปกติ: ตรวจสอบผ่าน checkUrlViolation เดิม 100%
                isViolation = checkUrlViolation(activeTab.url, allowedSites);
                try {
                    const u = new URL(activeTab.url);
                    domain = u.hostname || '';
                    path = u.pathname || '';
                } catch (e) { }
                reason = isViolation ? 'BLOCKED_SITE' : 'OK';
            }

            const actualViolation = shouldEnforce && isViolation;

            // ส่งข้อมูลแจ้งเตือนไปยังแท็บเว็บจับเวลาทั้งหมดที่เปิดอยู่
            broadcastToReadingTabs({
                action: "EXTENSION_FOCUS_UPDATE",
                isViolation: actualViolation,
                domain,
                path,
                reason,
                title,
                windowFocused: isBrowserFocused,
                specialRecordMode
            });
        });
    });
}

// ตรวจจับการเชื่อมต่อ Port จาก content.js (แท็บเว็บจับเวลา)
chrome.runtime.onConnect.addListener((port) => {
    if (port.name === "reading-time" && port.sender && port.sender.tab) {
        const tabId = port.sender.tab.id;
        webAppTabIds.add(tabId);
        webAppPorts.set(tabId, port);

        // ส่งรายชื่อวิชาที่แคชไว้ให้เว็บจับเวลาทันทีเมื่อเชื่อมต่อ
        if (cachedRptSubjects.length > 0) {
            try {
                port.postMessage({ action: "RPT_TODOS_SYNC_UPDATE", subjects: cachedRptSubjects });
            } catch (e) { }
        }

        port.onDisconnect.addListener(() => {
            webAppTabIds.delete(tabId);
            webAppPorts.delete(tabId);
            if (webAppTabIds.size === 0) {
                // หากแท็บเว็บจับเวลาถูกปิดทั้งหมด ให้รีเซ็ตสถานะทันที ป้องกันการบล็อกค้าง
                chrome.storage.local.set({
                    isTimerRunning: false,
                    isReadingMode: false,
                    isBreakMode: false,
                    targetEndTime: null,
                    warningSeconds: null,
                    specialRecordMode: false,
                    activeStudyVideoId: null
                });
            }
        });
    }
});

// ฟังข้อความจาก content.js
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === "GET_STATUS") {
        chrome.storage.local.get(['isEnabled'], (data) => {
            sendResponse({ isEnabled: data.isEnabled ?? true });
        });
        return true; // ยอมรับการทำงานแบบ Async
    }

    if (request.action === "RPT_TELEMETRY_FORWARD" && request.payload) {
        broadcastToReadingTabs({
            action: "RPT_TELEMETRY_UPDATE",
            payload: request.payload
        });
        sendResponse({ success: true });
        return;
    }

    if (request.action === "RPT_TODOS_SYNC_FORWARD" && Array.isArray(request.subjects)) {
        cachedRptSubjects = request.subjects;
        chrome.storage.local.set({ cachedRptSubjects: request.subjects });
        broadcastToReadingTabs({
            action: "RPT_TODOS_SYNC_UPDATE",
            subjects: request.subjects
        });
        sendResponse({ success: true });
        return;
    }

    if (request.action === "GET_RPT_SUBJECTS") {
        if (cachedRptSubjects.length > 0) {
            sendResponse({ subjects: cachedRptSubjects });
            return;
        }
        chrome.storage.local.get(['cachedRptSubjects'], (data) => {
            sendResponse({ subjects: (data && Array.isArray(data.cachedRptSubjects)) ? data.cachedRptSubjects : [] });
        });
        return true;
    }

    if (request.action === "SET_DEEP_FOCUS_CONFIG") {
        chrome.storage.local.set({
            specialRecordMode: Boolean(request.specialRecordMode),
            activeStudyVideoId: request.activeVideoId || null,
            trackWindowBlur: request.trackWindowBlur !== false
        }, () => {
            checkActiveTab();
        });
        if (sender.tab) {
            webAppTabIds.add(sender.tab.id);
        }
        sendResponse({ success: true });
        return;
    }

    if (request.action === "SET_BREAK_MODE") {
        chrome.storage.local.set({ isBreakMode: request.isBreak }, () => {
            checkActiveTab();
        });
        sendResponse({ success: true });
    }

    if (request.action === "SET_TIMER_STATE") {
        const { isTimerRunning, isReadingMode, targetEndTime } = request;
        const isBreakMode = isTimerRunning ? !isReadingMode : false;

        chrome.storage.local.set({
            isTimerRunning,
            isReadingMode,
            isBreakMode,
            targetEndTime: targetEndTime || null
        }, () => {
            checkActiveTab();
        });
        
        if (sender.tab) {
            webAppTabIds.add(sender.tab.id);
        }
        sendResponse({ success: true });
    }

    if (request.action === "CLOSE_CURRENT_TAB") {
        if (sender.tab && sender.tab.id) {
            chrome.tabs.remove(sender.tab.id);
        }
        sendResponse({ success: true });
    }

    if (request.action === "SET_WARNING_SECONDS") {
        chrome.storage.local.set({
            warningSeconds: request.seconds !== undefined ? request.seconds : null
        });
        sendResponse({ success: true });
    }

    if (request.action === "SET_GAMEPAD_SETTINGS") {
        chrome.storage.local.set({
            gamepadSettings: request.settings || null
        });
        sendResponse({ success: true });
    }

    if (request.action === "SET_CHECKPOINT") {
        chrome.storage.local.set({
            readingActiveCheckpoint: request.checkpoint || null
        });
        sendResponse({ success: true });
    }

    if (request.action === "CLEAR_CHECKPOINT") {
        chrome.storage.local.remove('readingActiveCheckpoint');
        sendResponse({ success: true });
    }
});

// ตรวจจับเมื่อสลับหน้าต่างเบราว์เซอร์หรือพับจอไปแอปอื่นนอก Chrome
if (chrome.windows && chrome.windows.onFocusChanged) {
    chrome.windows.onFocusChanged.addListener((windowId) => {
        isBrowserFocused = (windowId !== chrome.windows.WINDOW_ID_NONE);
        checkActiveTab();
    });
}

// เมื่อผู้ใช้สลับแท็บ
chrome.storage.onChanged.addListener((changes, namespace) => {
    if (namespace === 'local') {
        checkActiveTab();
    }
});

chrome.tabs.onActivated.addListener(() => {
    checkActiveTab();
});

// เมื่อโหลดหน้าเว็บเสร็จ หรือมีการเปลี่ยน URL (รวมถึง SPA Navigation เช่น Facebook / YouTube)
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    if (changeInfo.status === 'complete' || changeInfo.url) {
        checkActiveTab();
        if (changeInfo.url) {
            chrome.tabs.sendMessage(tabId, {
                action: "URL_CHANGED",
                url: changeInfo.url
            }, () => {
                if (chrome.runtime.lastError) {
                    // ละเว้นหากแท็บไม่ได้โหลด content script
                }
            });
        }
    }
});

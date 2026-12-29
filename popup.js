document.addEventListener('DOMContentLoaded', () => {
    const masterToggle = document.getElementById('masterToggle');
    const strictModeToggle = document.getElementById('strictModeToggle');
    const currentDomainLabel = document.getElementById('currentDomainLabel');
    const siteStatusBox = document.getElementById('siteStatusBox');
    const siteStatusText = document.getElementById('siteStatusText');
    const toggleAllowBtn = document.getElementById('toggleAllowBtn');
    const siteList = document.getElementById('siteList');
    const countBadge = document.getElementById('countBadge');
    const statusText = document.getElementById('statusText');
    const statusDot = document.getElementById('statusDot');

    const DEFAULT_SITE = 'reading-time.vercel.app';
    const LOCAL_SITE = 'localhost';
    const LOCAL_IP_SITE = '127.0.0.1';

    let currentDomain = '';
    let currentUrlObj = null;

    chrome.storage.local.get(['isEnabled', 'allowedSites', 'isStrictMode', 'isBreakMode'], (data) => {
        const isEnabled = data.isEnabled ?? true;
        const isBreakMode = data.isBreakMode || false; // 🌟 ดึงค่าพักเบรก

        masterToggle.checked = isEnabled;
        updateMasterUI(isEnabled, isBreakMode);

        strictModeToggle.checked = data.isStrictMode || false;

        let allowedSites = Array.isArray(data.allowedSites)
            ? data.allowedSites
            : [DEFAULT_SITE, LOCAL_SITE, LOCAL_IP_SITE];
        if (!allowedSites.includes(DEFAULT_SITE)) {
            allowedSites = [DEFAULT_SITE, ...allowedSites];
            chrome.storage.local.set({ allowedSites });
        }
        renderSiteList(allowedSites);

        // ดักจับการเปลี่ยนแปลงแบบ Real-time เวลาหน้าเว็บเปลี่ยนโหมด
        chrome.storage.onChanged.addListener((changes, namespace) => {
            if (namespace === 'local' && changes.isBreakMode !== undefined) {
                updateMasterUI(masterToggle.checked, changes.isBreakMode.newValue);
            }
        });

        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            if (tabs.length > 0 && tabs[0].url) {
                try {
                    currentUrlObj = new URL(tabs[0].url);
                    currentDomain = currentUrlObj.hostname;
                    updateCurrentSiteUI(currentUrlObj, allowedSites);
                } catch (e) {
                    currentDomainLabel.textContent = "หน้าของระบบ / Chrome";
                    toggleAllowBtn.style.display = 'none';
                    siteStatusText.textContent = "ไม่สามารถบล็อกได้";
                }
            }
        });
    });

    // 🌟 อัปเดต UI ให้สอดคล้องกับโหมดพักเบรก
    function updateMasterUI(isOn, isBreakMode = false) {
        if (isBreakMode) {
            statusText.textContent = "☕️ พักเบรก (ปลดล็อก)";
            statusText.style.color = "#F59E0B"; // สีส้มอำพัน
            statusDot.style.backgroundColor = "#F59E0B";
        } else {
            statusText.textContent = isOn ? 'ระบบป้องกันเปิดอยู่' : 'ระบบป้องกันปิดอยู่';
            statusText.style.color = isOn ? 'var(--success)' : 'var(--text-sub)';
            statusDot.style.backgroundColor = isOn ? 'var(--success)' : 'var(--text-sub)';
        }
    }

    function updateCurrentSiteUI(urlObj, allowedSites) {
        if (!urlObj) return;
        const info = (typeof getSiteDisplayInfo === 'function')
            ? getSiteDisplayInfo(urlObj, allowedSites)
            : {
                type: 'general',
                domainLabel: currentDomain,
                statusText: allowedSites.includes(currentDomain) ? "เว็บนี้ปลอดภัย (Allowed) ✅" : "เว็บนี้ถูกบล็อก ❌",
                isAllowed: allowedSites.includes(currentDomain),
                isLocked: false
            };

        currentDomainLabel.textContent = info.domainLabel;
        siteStatusText.textContent = info.statusText;

        if (info.isAllowed) {
            siteStatusBox.style.background = '#DEF7EC';
            siteStatusBox.style.borderColor = '#31C48D';
            siteStatusBox.style.color = '#03543F';
            siteStatusText.style.color = '#03543F';
        } else {
            siteStatusBox.style.background = '#FDE8E8';
            siteStatusBox.style.borderColor = '#F98080';
            siteStatusBox.style.color = '#9B1C1C';
            siteStatusText.style.color = '#9B1C1C';
        }

        if (info.isLocked) {
            toggleAllowBtn.style.display = 'none';
        } else {
            toggleAllowBtn.style.display = 'inline-block';
            if (info.isAllowed) {
                toggleAllowBtn.textContent = "บล็อกเว็บนี้";
                toggleAllowBtn.style.color = "var(--danger)";
                toggleAllowBtn.style.border = "1px solid var(--danger)";
            } else {
                toggleAllowBtn.textContent = "+ อนุญาตเว็บนี้";
                toggleAllowBtn.style.color = "var(--success)";
                toggleAllowBtn.style.border = "1px solid var(--success)";
            }
        }
    }

    masterToggle.addEventListener('change', () => {
        const isOn = masterToggle.checked;
        chrome.storage.local.set({ isEnabled: isOn });

        chrome.storage.local.get(['isBreakMode'], (data) => {
            updateMasterUI(isOn, data.isBreakMode || false);
        });
    });

    strictModeToggle.addEventListener('change', () => {
        chrome.storage.local.set({ isStrictMode: strictModeToggle.checked });
    });

    toggleAllowBtn.addEventListener('click', () => {
        if (currentDomain === DEFAULT_SITE || currentDomain === LOCAL_SITE || currentDomain === LOCAL_IP_SITE) {
            alert('ไม่สามารถบล็อกเว็บไซต์หลักของระบบได้ครับ');
            return;
        }

        if (typeof isFacebookHost === 'function' && isFacebookHost(currentDomain)) {
            alert('สำหรับ Facebook ระบบจะบล็อกเฉพาะหน้า Feed และอนุญาตเนื้อหาย่อย (เช่น /reel/...) ให้อัตโนมัติแล้วครับ');
            return;
        }

        chrome.storage.local.get(['allowedSites'], (data) => {
            let allowedSites = data.allowedSites || [DEFAULT_SITE, LOCAL_SITE, LOCAL_IP_SITE];

            if (allowedSites.includes(currentDomain)) {
                allowedSites = allowedSites.filter(d => d !== currentDomain);
            } else {
                allowedSites.push(currentDomain);
            }

            chrome.storage.local.set({ allowedSites: allowedSites });
            updateCurrentSiteUI(currentUrlObj, allowedSites);
            renderSiteList(allowedSites);
        });
    });

    document.getElementById('clearAllBtn').addEventListener('click', () => {
        if (confirm('ต้องการล้างรายการทั้งหมด ยกเว้นเว็บไซต์หลักใช่หรือไม่?')) {
            const defaults = [DEFAULT_SITE, LOCAL_SITE, LOCAL_IP_SITE];
            chrome.storage.local.set({ allowedSites: defaults });
            renderSiteList(defaults);

            if (currentUrlObj) {
                updateCurrentSiteUI(currentUrlObj, defaults);
            }
        }
    });

    function renderSiteList(sites) {
        siteList.innerHTML = '';
        countBadge.textContent = `${sites.length} เว็บ`;

        if (sites.length === 0) {
            siteList.innerHTML = '<div class="empty-state">ยังไม่มีเว็บไซต์ที่อนุญาต</div>';
            return;
        }

        sites.forEach(domain => {
            const div = document.createElement('div');
            div.className = 'list-item';

            let displayName = domain;
            if (domain === DEFAULT_SITE || domain === LOCAL_SITE || domain === LOCAL_IP_SITE) {
                displayName = domain + ' (เว็บหลัก)';
            }

            div.innerHTML = `
                <div class="flex-center gap-2" style="overflow: hidden;">
                    <span>🌐</span>
                    <span class="domain-text" style="font-size:13px; font-weight:600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 200px;">
                        ${displayName}
                    </span>
                </div>
                <button class="delete-btn" title="ลบเว็บนี้">
                     <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6L6 18M6 6l12 12"></path></svg>
                </button>
            `;

            div.querySelector('.delete-btn').addEventListener('click', () => {
                if (domain === DEFAULT_SITE || domain === LOCAL_SITE || domain === LOCAL_IP_SITE) {
                    alert('ไม่สามารถลบเว็บไซต์หลักของระบบได้ครับ');
                    return;
                }
                const newSites = sites.filter(s => s !== domain);
                chrome.storage.local.set({ allowedSites: newSites });
                renderSiteList(newSites);

                if (currentUrlObj) {
                    updateCurrentSiteUI(currentUrlObj, newSites);
                }
            });

            siteList.appendChild(div);
        });
    }
});
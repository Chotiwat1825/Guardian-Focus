// urlRules.js - กฎการตรวจสอบ URL สำหรับ Guardian Focus

/**
 * ตรวจสอบว่าเป็นโดเมนของ Facebook หรือไม่
 * @param {string} hostname
 * @returns {boolean}
 */
function isFacebookHost(hostname) {
    if (!hostname) return false;
    const cleanHost = hostname.toLowerCase();
    return cleanHost === 'facebook.com' || cleanHost.endsWith('.facebook.com');
}

/**
 * ตรวจสอบว่าเป็นหน้าหลัก/หน้าฟีดของ Facebook หรือไม่
 * @param {URL} urlObj
 * @returns {boolean}
 */
function isFacebookFeed(urlObj) {
    if (!isFacebookHost(urlObj.hostname)) return false;
    const path = (urlObj.pathname || '').toLowerCase().trim();
    // หน้าฟีดหลักของ Facebook: /, '', /home.php, /index.php (รวมถึง Query String เช่น ?sk=h_chr)
    return path === '' || path === '/' || path === '/home.php' || path === '/index.php';
}

/**
 * ตรวจสอบว่า URL นี้เป็นการทำผิดกฎ (ต้องบล็อก) หรือไม่
 * @param {string} urlString 
 * @param {string[]} allowedSites 
 * @returns {boolean} true = ทำผิดกฎ (ต้องบล็อก), false = ปลอดภัย (อนุญาต)
 */
function checkUrlViolation(urlString, allowedSites = []) {
    try {
        const url = new URL(urlString);
        const host = (url.hostname || '').toLowerCase();

        // 1. หน้าภายในระบบเบราว์เซอร์และหน้าแท็บว่าง จะได้รับการละเว้นเสมอ
        if (!host || host === 'newtab' || url.protocol === 'chrome:' || url.protocol === 'edge:') {
            return false;
        }

        // 2. กฎเฉพาะสำหรับ Facebook:
        // - หน้าฟีดหลัก (เข้าเล่น/เลื่อนฟีด) -> บล็อกเสมอ (Violation = true)
        // - หน้าย่อยเฉพาะเจาะจง (Subpages เช่น /reel/..., /watch, /groups/...) -> อนุญาต (Violation = false)
        if (isFacebookHost(host)) {
            return isFacebookFeed(url);
        }

        // 3. กฎเว็บไซต์ทั่วไป: ตรวจสอบจากรายชื่อเว็บไซต์ที่อนุญาต (allowedSites)
        const isAllowed = allowedSites.some(site => {
            const cleanSite = (site || '').toLowerCase().trim();
            if (!cleanSite) return false;
            return host === cleanSite || host.endsWith('.' + cleanSite);
        });

        return !isAllowed;
    } catch (e) {
        return false;
    }
}

/**
 * ส่งคืนข้อมูลการแสดงผลสำหรับ Popup
 * @param {URL} urlObj 
 * @param {string[]} allowedSites 
 */
function getSiteDisplayInfo(urlObj, allowedSites = []) {
    const host = (urlObj.hostname || '').toLowerCase();

    if (!host || host === 'newtab' || urlObj.protocol === 'chrome:' || urlObj.protocol === 'edge:') {
        return {
            type: 'system',
            domainLabel: 'หน้าของระบบ / เบราว์เซอร์',
            statusText: 'ละเว้นการตรวจสอบ 🟢',
            isAllowed: true,
            isLocked: true,
            hint: 'หน้าระบบไม่จำเป็นต้องบล็อก'
        };
    }

    if (isFacebookHost(host)) {
        const isFeed = isFacebookFeed(urlObj);
        if (isFeed) {
            return {
                type: 'facebook_feed',
                domainLabel: 'facebook.com (หน้า Feed)',
                statusText: 'บล็อกหน้า Feed ถาวร ❌',
                isAllowed: false,
                isLocked: true,
                hint: 'หน้า Feed ถูกบล็อกเพื่อป้องกันการหลุดโฟกัส แต่ยังสามารถเปิดคลิป Reel หรือกลุ่มย่อยได้'
            };
        } else {
            // ดึงชื่อประเภทย่อย เช่น /reel/..., /watch, /groups/...
            let subType = 'เนื้อหาย่อย';
            const path = urlObj.pathname.toLowerCase();
            if (path.startsWith('/reel')) subType = 'Reel';
            else if (path.startsWith('/watch')) subType = 'Video';
            else if (path.startsWith('/groups')) subType = 'Group';
            else if (path.startsWith('/messages')) subType = 'Messenger';

            return {
                type: 'facebook_sub',
                domainLabel: `facebook.com (${subType})`,
                statusText: 'อนุญาตเนื้อหาย่อย ✅',
                isAllowed: true,
                isLocked: true,
                hint: 'อนุญาตให้เข้าศึกษาเนื้อหาย่อยของ Facebook ได้'
            };
        }
    }

    // เว็บไซต์อื่นๆ
    const isAllowed = allowedSites.some(site => {
        const cleanSite = (site || '').toLowerCase().trim();
        return host === cleanSite || host.endsWith('.' + cleanSite);
    });

    return {
        type: 'general',
        domainLabel: host,
        statusText: isAllowed ? 'เว็บนี้ปลอดภัย (Allowed) ✅' : 'เว็บนี้ถูกบล็อก ❌',
        isAllowed: isAllowed,
        isLocked: false,
        hint: isAllowed ? 'สามารถเข้าใช้งานได้' : 'อยู่นอกรายชื่อเว็บที่อนุญาต'
    };
}

/**
 * ตรวจสอบว่าเป็นโดเมนของ YouTube หรือไม่
 * @param {string} hostname
 * @returns {boolean}
 */
function isYouTubeHost(hostname) {
    if (!hostname) return false;
    const cleanHost = hostname.toLowerCase();
    return cleanHost === 'youtube.com' || cleanHost.endsWith('.youtube.com') || cleanHost === 'youtu.be';
}

/**
 * ดึงรหัสวิดีโอมาตรฐาน (fb:<id> หรือ yt:<id>) จาก URL
 * @param {string} urlString
 * @returns {string|null}
 */
function extractStudyVideoId(urlString) {
    if (!urlString) return null;
    try {
        const urlObj = new URL(urlString);
        const host = (urlObj.hostname || '').toLowerCase();

        if (isFacebookHost(host)) {
            const pathMatch = urlObj.pathname.match(/\/(?:videos|reel|reels)\/(\d+)/i);
            const vParam = urlObj.searchParams.get('v');
            const vid = pathMatch ? pathMatch[1] : (vParam && /^\d+$/.test(vParam) ? vParam : null);
            if (vid) return `fb:${vid}`;
        }

        if (isYouTubeHost(host)) {
            let yid = urlObj.searchParams.get('v');
            if (!yid && host === 'youtu.be') {
                yid = urlObj.pathname.replace(/^\/+/, '').split('/')[0];
            }
            if (!yid) {
                const sm = urlObj.pathname.match(/^\/(?:shorts|live|embed)\/([a-zA-Z0-9_-]+)/i);
                if (sm) yid = sm[1];
            }
            if (yid) return `yt:${yid}`;
        }
        return null;
    } catch (e) {
        return null;
    }
}

/**
 * ตรวจสอบ URL แบบละเอียดระดับ Task-Scoped Video ID สำหรับโหมดบันทึกขั้นสูง (Special Deep Focus Mode)
 * @param {string} urlString
 * @param {string|null} activeVideoId เช่น 'fb:123456' หรือ 'yt:abc123'
 * @param {string[]} allowedSites
 * @returns {{ isViolation: boolean, reason: string, domain: string, path: string, videoId: string|null }}
 */
function evaluateSpecialFocusUrl(urlString, activeVideoId = null, allowedSites = []) {
    try {
        const url = new URL(urlString);
        const host = (url.hostname || '').toLowerCase();
        const path = (url.pathname || '/').toLowerCase();
        const urlVid = extractStudyVideoId(urlString);
        const targetVid = activeVideoId ? String(activeVideoId).trim() : null;

        // 1. หน้าภายในระบบเบราว์เซอร์ ละเว้นเสมอ
        if (!host || host === 'newtab' || url.protocol === 'chrome:' || url.protocol === 'edge:' || url.protocol === 'about:') {
            return { isViolation: false, reason: 'SYSTEM', domain: host || url.protocol, path, videoId: urlVid };
        }

        // 2. ถ้า URL ตรงกับคลิปเรียนที่กำลังโฟกัสอยู่ -> อนุญาตทันที
        if (targetVid && urlVid && urlVid === targetVid) {
            return { isViolation: false, reason: 'ACTIVE_STUDY_VIDEO', domain: host, path, videoId: urlVid };
        }

        // 3. กฎเฉพาะสำหรับ Facebook ในโหมดบันทึกขั้นสูง
        if (isFacebookHost(host)) {
            if (isFacebookFeed(url)) {
                return { isViolation: true, reason: 'SOCIAL_FEED', domain: host, path, videoId: urlVid };
            }
            if (path.startsWith('/messages') || path.startsWith('/messenger')) {
                return { isViolation: true, reason: 'SOCIAL_CHAT', domain: host, path, videoId: urlVid };
            }
            if (path.startsWith('/stories') || path.startsWith('/marketplace') || path.startsWith('/gaming') || path.startsWith('/notifications') || path.startsWith('/friends')) {
                return { isViolation: true, reason: 'SOCIAL_FEED', domain: host, path, videoId: urlVid };
            }

            if (targetVid) {
                // รองรับกรณีคลิปเรียนอยู่ในโพสต์/กลุ่มที่มี numeric ID เดียวกันใน path
                const rawTargetNum = targetVid.startsWith('fb:') ? targetVid.slice(3) : null;
                if (rawTargetNum && path.includes(rawTargetNum)) {
                    return { isViolation: false, reason: 'ACTIVE_STUDY_VIDEO', domain: host, path, videoId: targetVid };
                }
                // คลิปอื่น / Reels อื่น / หน้า Watch ฟีดรวม
                if (urlVid && urlVid !== targetVid) {
                    return { isViolation: true, reason: 'UNRELATED_MEDIA', domain: host, path, videoId: urlVid };
                }
                if (path.startsWith('/reel') || path.startsWith('/watch') || path.startsWith('/videos')) {
                    return { isViolation: true, reason: 'UNRELATED_MEDIA', domain: host, path, videoId: urlVid };
                }
                return { isViolation: true, reason: 'SOCIAL_FEED', domain: host, path, videoId: urlVid };
            }

            // ยังไม่ล็อก videoId: บล็อกหน้า Watch/Reels ฟีดรวมที่ไม่มีเจาะจงคลิป แต่ยังอนุญาตหน้าคลิป/กลุ่มการเรียน
            const normalizedPath = path.replace(/\/+$/, '');
            if (!urlVid && (normalizedPath === '/watch' || normalizedPath === '/reel' || normalizedPath === '/reels')) {
                return { isViolation: true, reason: 'UNRELATED_MEDIA', domain: host, path, videoId: null };
            }
            return { isViolation: false, reason: 'STUDY_SUBPAGE', domain: host, path, videoId: urlVid };
        }

        // 4. กฎเฉพาะสำหรับ YouTube ในโหมดบันทึกขั้นสูง
        if (isYouTubeHost(host)) {
            if (path.startsWith('/shorts')) {
                return { isViolation: true, reason: 'UNRELATED_MEDIA', domain: host, path, videoId: urlVid };
            }
            if (targetVid) {
                // มีการล็อกคลิปเรียนแล้ว แต่เข้า YouTube หน้าอื่น/คลิปอื่น
                return { isViolation: true, reason: 'UNRELATED_MEDIA', domain: host, path, videoId: urlVid };
            }
        }

        // 5. รายชื่อเว็บไซต์ที่อนุญาตทั่วไป (เช่น เว็บ Reading Timer / reading-time.vercel.app / localhost)
        const isAllowed = allowedSites.some(site => {
            const cleanSite = (site || '').toLowerCase().trim();
            if (!cleanSite) return false;
            return host === cleanSite || host.endsWith('.' + cleanSite);
        });
        if (isAllowed) {
            return { isViolation: false, reason: 'ALLOWED_SITE', domain: host, path, videoId: urlVid };
        }

        // 6. โซเชียลมีเดียและเว็บนอกรายการที่อนุญาต
        const socialHosts = ['instagram.com', 'tiktok.com', 'twitter.com', 'x.com', 'threads.net', 'reddit.com', 'twitch.tv', 'netflix.com'];
        const isSocial = socialHosts.some(sh => host === sh || host.endsWith('.' + sh));
        return {
            isViolation: true,
            reason: isSocial ? 'SOCIAL_FEED' : 'BLOCKED_SITE',
            domain: host,
            path,
            videoId: urlVid
        };
    } catch (e) {
        return { isViolation: false, reason: 'PARSE_ERROR', domain: '', path: '', videoId: null };
    }
}

// รองรับการนำเข้าผ่าน CommonJS สำหรับ Automated Unit Test (Node.js)
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        isFacebookHost,
        isFacebookFeed,
        isYouTubeHost,
        extractStudyVideoId,
        checkUrlViolation,
        evaluateSpecialFocusUrl,
        getSiteDisplayInfo
    };
}

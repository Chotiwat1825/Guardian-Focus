// test_url_rules.js - Automated tests for Guardian Focus URL rules
const {
    isFacebookHost,
    isFacebookFeed,
    isYouTubeHost,
    extractStudyVideoId,
    checkUrlViolation,
    evaluateSpecialFocusUrl,
    getSiteDisplayInfo
} = require('./urlRules');

const allowedSites = ['reading-time.vercel.app', 'localhost', '127.0.0.1'];

let passed = 0;
let failed = 0;

function assert(condition, message) {
    if (condition) {
        console.log(`[PASS] ${message}`);
        passed++;
    } else {
        console.error(`[FAIL] ${message}`);
        failed++;
    }
}

console.log('========================================================');
console.log('  Testing Guardian Focus URL Rules');
console.log('========================================================\n');

// 1. Facebook Feed URLs (Must be blocked / Violation = true)
const feedUrls = [
    'https://www.facebook.com/',
    'https://www.facebook.com',
    'https://www.facebook.com/?sk=h_chr',
    'https://www.facebook.com/?ref=logo',
    'https://www.facebook.com/home.php',
    'https://www.facebook.com/index.php',
    'https://web.facebook.com/',
    'https://web.facebook.com/home.php',
    'https://m.facebook.com/',
    'https://m.facebook.com/home.php',
    'https://facebook.com/'
];

console.log('--- 1. Testing Facebook Feed URLs (Should be BLOCKED) ---');
feedUrls.forEach(url => {
    const isViolation = checkUrlViolation(url, allowedSites);
    assert(isViolation === true, `Feed blocked: ${url}`);
});

// 2. Facebook Subpages (Must NOT be blocked / Violation = false)
const subpageUrls = [
    'https://www.facebook.com/reel/1652091799234641',
    'https://www.facebook.com/reel/1652091799234641?s=yWDuG2&fs=e',
    'https://www.facebook.com/watch?v=12345678',
    'https://www.facebook.com/groups/codingthailand',
    'https://www.facebook.com/groups/1234567890/posts/987654321',
    'https://www.facebook.com/photo.php?fbid=987654',
    'https://www.facebook.com/messages/t/10001',
    'https://www.facebook.com/events/12345',
    'https://web.facebook.com/reel/1652091799234641'
];

console.log('\n--- 2. Testing Facebook Subpages (Should be ALLOWED) ---');
subpageUrls.forEach(url => {
    const isViolation = checkUrlViolation(url, allowedSites);
    assert(isViolation === false, `Subpage allowed: ${url}`);
});

// 3. Allowed System & Study Sites (Violation = false)
const systemAllowedUrls = [
    'https://reading-time.vercel.app',
    'https://reading-time.vercel.app/admin',
    'http://localhost:8080/reading',
    'http://127.0.0.1:5500/index.html'
];

console.log('\n--- 3. Testing Whitelisted Sites (Should be ALLOWED) ---');
systemAllowedUrls.forEach(url => {
    const isViolation = checkUrlViolation(url, allowedSites);
    assert(isViolation === false, `Whitelisted allowed: ${url}`);
});

// 4. Non-whitelisted Distracting Sites (Violation = true)
const distractingUrls = [
    'https://www.youtube.com/',
    'https://www.tiktok.com/@creator',
    'https://twitter.com/home',
    'https://x.com/explore',
    'https://www.instagram.com/'
];

console.log('\n--- 4. Testing External Sites (Should be BLOCKED) ---');
distractingUrls.forEach(url => {
    const isViolation = checkUrlViolation(url, allowedSites);
    assert(isViolation === true, `Distracting blocked: ${url}`);
});

// 5. Browser Internal Pages (Violation = false)
const internalUrls = [
    'chrome://extensions/',
    'edge://settings/',
    'about:blank'
];

console.log('\n--- 5. Testing Internal Browser Pages (Should be ALLOWED) ---');
internalUrls.forEach(url => {
    const isViolation = checkUrlViolation(url, allowedSites);
    assert(isViolation === false, `Internal allowed: ${url}`);
});

// 6. Popup Display Info helper tests
console.log('\n--- 6. Testing Popup Display Info Helper ---');
const fbFeedInfo = getSiteDisplayInfo(new URL('https://www.facebook.com/'), allowedSites);
assert(fbFeedInfo.type === 'facebook_feed' && fbFeedInfo.isAllowed === false && fbFeedInfo.isLocked === true, 'Popup info for FB Feed correctly locked & blocked');

const fbReelInfo = getSiteDisplayInfo(new URL('https://www.facebook.com/reel/1652091799234641'), allowedSites);
assert(fbReelInfo.type === 'facebook_sub' && fbReelInfo.isAllowed === true && fbReelInfo.isLocked === true, 'Popup info for FB Reel correctly locked & allowed');

const appInfo = getSiteDisplayInfo(new URL('https://reading-time.vercel.app/'), allowedSites);
assert(appInfo.type === 'general' && appInfo.isAllowed === true && appInfo.isLocked === false, 'Popup info for Reading Time Vercel app allowed');

// 7. Special Deep Focus Mode: Task-Scoped Video ID Allowlist
console.log('\n--- 7. Testing Special Deep Focus URL Evaluation ---');
assert(extractStudyVideoId('https://www.facebook.com/watch/?v=123456789') === 'fb:123456789', 'Extracts FB watch video ID');
assert(extractStudyVideoId('https://www.facebook.com/reel/987654321?s=abc') === 'fb:987654321', 'Extracts FB reel video ID');
assert(extractStudyVideoId('https://www.facebook.com/user/videos/555666777/') === 'fb:555666777', 'Extracts FB videos path ID');
assert(extractStudyVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=30') === 'yt:dQw4w9WgXcQ', 'Extracts YouTube watch ID');
assert(extractStudyVideoId('https://youtu.be/dQw4w9WgXcQ?t=10') === 'yt:dQw4w9WgXcQ', 'Extracts youtu.be short ID');
assert(extractStudyVideoId('https://www.youtube.com/shorts/abcDEF123_-') === 'yt:abcDEF123_-', 'Extracts YouTube shorts ID');

const activeFbVid = 'fb:123456789';
assert(evaluateSpecialFocusUrl('https://www.facebook.com/watch/?v=123456789', activeFbVid, allowedSites).isViolation === false, 'Allows matching active FB watch clip');
assert(evaluateSpecialFocusUrl('https://www.facebook.com/somepage/videos/123456789/', activeFbVid, allowedSites).isViolation === false, 'Allows matching active FB videos URL');
assert(evaluateSpecialFocusUrl('https://www.facebook.com/reel/999999999', activeFbVid, allowedSites).isViolation === true, 'Blocks unrelated FB Reel when study clip is locked');
assert(evaluateSpecialFocusUrl('https://www.facebook.com/reel/999999999', activeFbVid, allowedSites).reason === 'UNRELATED_MEDIA', 'Unrelated FB Reel reports UNRELATED_MEDIA');
assert(evaluateSpecialFocusUrl('https://www.facebook.com/', activeFbVid, allowedSites).isViolation === true, 'Blocks FB Feed in special mode');
assert(evaluateSpecialFocusUrl('https://www.facebook.com/messages/t/10001', activeFbVid, allowedSites).isViolation === true, 'Blocks FB Messenger in special mode');
assert(evaluateSpecialFocusUrl('https://www.facebook.com/messages/t/10001', activeFbVid, allowedSites).reason === 'SOCIAL_CHAT', 'FB Messenger reports SOCIAL_CHAT');
assert(evaluateSpecialFocusUrl('https://www.instagram.com/reels/', activeFbVid, allowedSites).isViolation === true, 'Blocks Instagram in special mode');
assert(evaluateSpecialFocusUrl('https://reading-time.vercel.app/admin', activeFbVid, allowedSites).isViolation === false, 'Allows whitelisted study app in special mode');

const activeYtVid = 'yt:mathLesson01';
assert(evaluateSpecialFocusUrl('https://www.youtube.com/watch?v=mathLesson01', activeYtVid, allowedSites).isViolation === false, 'Allows matching active YouTube lesson even if youtube.com not whitelisted');
assert(evaluateSpecialFocusUrl('https://www.youtube.com/watch?v=otherVideo99', activeYtVid, [...allowedSites, 'youtube.com']).isViolation === true, 'Blocks unrelated YouTube video even if youtube.com is whitelisted');
assert(evaluateSpecialFocusUrl('https://www.youtube.com/shorts/randomShort', activeYtVid, [...allowedSites, 'youtube.com']).isViolation === true, 'Blocks YouTube Shorts in special mode');
assert(evaluateSpecialFocusUrl('https://www.facebook.com/messages/t/10001', null, allowedSites).isViolation === true, 'Blocks FB Messenger in special mode even before video lock');
assert(evaluateSpecialFocusUrl('https://www.facebook.com/watch/?v=123456789', null, allowedSites).isViolation === false, 'Allows opening FB study clip before video lock');
assert(evaluateSpecialFocusUrl('https://www.facebook.com/watch/', null, allowedSites).isViolation === true, 'Blocks FB Watch endless feed in special mode before video lock');
assert(evaluateSpecialFocusUrl('https://www.facebook.com/reels/', null, allowedSites).isViolation === true, 'Blocks FB Reels endless feed in special mode before video lock');

console.log('\n========================================================');
console.log(`  Summary: ${passed} passed, ${failed} failed`);
console.log('========================================================');

if (failed > 0) {
    process.exit(1);
} else {
    process.exit(0);
}

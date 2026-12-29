import { App, applyDocumentTheme, applyHostStyleVariables } from '@modelcontextprotocol/ext-apps';

const app = new App({ name: 'Vestormer', version: typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '2.1.0' }, {});
const params = new URLSearchParams(location.search);
const isEmbedCliControl = params.get('embed') === 'cli-control';
const isGalaxyBackdrop = params.get('backdrop') === 'galaxy-glass';
function syncGlassMode() {
    const root = document.documentElement;
    const had = root.classList.contains('glass-mode');
    if (had) root.classList.remove('glass-mode');
    const bg = getComputedStyle(document.body).backgroundColor || '';
    const m = bg.match(/^rgba\([^)]+,\s*([\d.]+)\)$/i);
    const transparentHost = bg === 'transparent' || (m && parseFloat(m[1]) < 0.85);
    root.classList.toggle('glass-mode', isEmbedCliControl || isGalaxyBackdrop || transparentHost);
}
const isHttpMode = /^https?:$/i.test(location.protocol) && (location.hostname === 'localhost' || location.hostname === ['127', '0', '0', '1'].join('.'));
const $ = (id) => document.getElementById(id);

const ui = {
    liveDot: $('live-dot'),
    liveText: $('live-text'),
    updatedAt: $('updated-at'),
    errorBanner: $('error-banner'),
    langSelect: $('lang-select'),
    controls: $('controls'),
    popupToggleWrap: $('popup-toggle-wrap'),
    windowsContainer: $('windows-container'),
    proGate: $('pro-gate'),
    proGateDesc: $('pro-gate-desc'),
    proRetryBtn: $('pro-retry-btn'),
    popupToggle: $('popup-toggle-input'),
    opacityCtrl: $('opacity-ctrl'),
    bgOpacitySlider: $('bg-opacity-slider'),
    bgOpacityVal: $('bg-opacity-val'),
    intervalSelect: $('interval-select'),
    refreshBtn: $('refresh-btn'),
    historyWrap: $('history-wrap'),
    historyToggle: $('history-toggle'),
    historySummary: $('history-summary'),
    historyFilters: $('history-filters'),
    historyList: $('history-list'),
    runTooltip: $('run-tooltip'),
};

const STATUS_COLOR = {
    healthy: 'var(--color-text-success, #22c55e)',
    medium: '#38bdf8',
    warning: 'var(--color-text-warning, #f59e0b)',
    critical: 'var(--color-text-danger, #ef4444)',
    depleted: 'var(--color-text-danger, #ef4444)',
    unavailable: 'var(--color-text-tertiary, #94a3b8)',
};

const I18N = {
    en: {
        status: { healthy: 'High', medium: 'Medium', warning: 'Low', critical: 'Very Low', depleted: 'Depleted', unavailable: 'No data yet' },
        bgLabel: 'Bg',
        popupLabel: 'Popup', live: 'LIVE', na: 'N/A', units: [' days', ' hours', ' minutes', ' seconds'],
        weeklyTitle: 'Weekly Limit', fiveHTitle: '5-Hour Limit',
        remaining: 'Remaining', used: 'Used', resetsIn: 'Resets in', at: 'At',
        refresh: '⟳ Refresh', loading: '⟳ Loading...', refreshing: 'Refreshing...',
        checkAgain: '⟳ Check again', checking: '⟳ Checking...',
        offline: 'Disconnected', proBadge: 'Pro Required', err: 'Error',
        noProcess: 'Antigravity process not found.', connectFail: 'Local connection failed',
        readErr: 'Unable to read local quota data.', updated: 'Updated',
        histTitle: 'Session History (% Weekly)', histEmpty: 'No session history yet.',
        filterAll: 'All', hostOffline: 'Waiting for Antigravity', hostOfflineHint: 'Open Antigravity Desktop, IDE, or CLI for live % updates', histEmptyFiltered: 'No sessions match this filter.',
        histActive: 'Active', histReset: 'Weekly reset',
        dayToday: 'Today', dayYesterday: 'Yesterday', dayEarlier: 'Earlier',
        runConsuming: 'Consuming', runStopped: 'Stopped', runEmpty: 'No consumption runs yet.', runImg: '[Image]',
        zeroInfo: 'Small drop not recorded because this run used too little (< 0.01%), or because multiple Google servers hold quota data that isn\'t synced yet — each check may hit a different server, causing minor discrepancies.',
        proTitle: 'Google AI Pro Required',
        proDesc: 'Your current account does not support both quota windows (Weekly &amp; 5-Hour). Please upgrade to <strong>Google AI Pro</strong> to unlock full real-time tracking in <strong>Antigravity Token Live</strong>.',
        popupTip: 'Toggle Always-on-Top floating popup', bgTip: 'Popup opacity (0% = transparent, 100% = default)', intervalTip: 'Refresh interval', histTip: 'View Weekly % session history',
    },
    vi: {
        status: { healthy: 'Cao', medium: 'Trung bình', warning: 'Thấp', critical: 'Sắp cạn', depleted: 'Cạn', unavailable: 'Chưa nhận được dữ liệu' },
        bgLabel: 'Nền',
        popupLabel: 'Cửa sổ nổi', live: 'TRỰC TIẾP', na: 'Không có', units: [' ngày', ' giờ', ' phút', ' giây'],
        weeklyTitle: 'Giới hạn Tuần', fiveHTitle: 'Giới hạn 5 Giờ',
        remaining: 'Còn lại', used: 'Đã dùng', resetsIn: 'Đặt lại sau', at: 'Lúc',
        refresh: '⟳ Làm mới', loading: '⟳ Đang tải...', refreshing: 'Đang làm mới...',
        checkAgain: '⟳ Kiểm tra lại', checking: '⟳ Đang kiểm tra...',
        offline: 'Mất kết nối', proBadge: 'Cần gói Pro', err: 'Lỗi',
        noProcess: 'Không tìm thấy tiến trình Antigravity đang chạy.', connectFail: 'Không kết nối được tiến trình cục bộ',
        readErr: 'Không đọc được dữ liệu cục bộ.', updated: 'Cập nhật',
        histTitle: 'Lịch sử phiên (% Tuần)', histEmpty: 'Chưa có dữ liệu phiên nào.',
        filterAll: 'Tất cả', hostOffline: 'Chờ mở Antigravity', hostOfflineHint: 'Mở Antigravity Desktop, IDE hoặc CLI để cập nhật % trực tiếp', histEmptyFiltered: 'Không có phiên phù hợp bộ lọc.',
        histActive: 'Đang mở', histReset: 'Đã reset tuần',
        dayToday: 'Hôm nay', dayYesterday: 'Hôm qua', dayEarlier: 'Trước đó',
        runConsuming: 'Đang tiêu thụ', runStopped: 'Đã dừng', runEmpty: 'Chưa có hoạt động tiêu thụ nào.', runImg: '[Ảnh]',
        zeroInfo: 'Không đo được mức giảm nhỏ vì lệnh tốn quá ít (dưới 0.01%), hoặc do nhiều máy chủ Google cùng lưu hạn mức nhưng chưa kịp đồng bộ với nhau — mỗi lần kiểm tra có thể nhận số từ một máy chủ khác nhau nên phát sinh chênh lệch nhỏ.',
        proTitle: 'Cần gói Google AI Pro',
        proDesc: 'Tài khoản hiện tại chưa hỗ trợ đầy đủ 2 cửa sổ hạn mức (Tuần &amp; 5 Giờ). Vui lòng nâng cấp lên gói <strong>Google AI Pro</strong> để <strong>Antigravity Token Live</strong> hoạt động đầy đủ và theo dõi theo thời gian thực.',
        popupTip: 'Bật / Tắt cửa sổ nổi Always-on-Top', bgTip: 'Độ mờ nền (0% = trong suốt, 100% = mặc định)', intervalTip: 'Chu kỳ cập nhật', histTip: 'Xem lịch sử phiên dùng % Tuần',
    },
};

let lang = 'en';
let pollMs = 5000;
let pollTimer = null;
let isPolling = false;
let lastData = null;
let lastHistoryKey = '';
let lastLocalConfigAt = 0;
let isDraggingOpacity = false;
const expandedSessions = new Set();
let historyFilter = 'all';

const t = () => I18N[lang] || I18N.en;
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function applyLang(nextLang) {
    lang = nextLang === 'vi' ? 'vi' : 'en';
    const d = t();
    document.documentElement.lang = lang;
    ui.langSelect.value = lang;
    document.querySelectorAll('[data-i18n]').forEach((el) => {
        const k = el.getAttribute('data-i18n');
        if (d[k]) el.textContent = d[k];
    });
    ui.proGateDesc.innerHTML = d.proDesc;
    ui.popupToggleWrap.title = d.popupTip;
    ui.opacityCtrl.title = d.bgTip;
    ui.intervalSelect.title = d.intervalTip;
    ui.historyToggle.title = d.histTip;
    if (!isPolling) {
        ui.refreshBtn.textContent = d.refresh;
        ui.proRetryBtn.textContent = d.checkAgain;
    }
    lastHistoryKey = '';
}

function shortTime(str) {
    if (!str) return '--';
    const m = String(str).match(/^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}:\d{2})/);
    return m ? `${m[4]} ${m[3]}/${m[2]}/${m[1]}` : str;
}

function clockTime(str) {
    const m = String(str || '').match(/\s+(\d{2}:\d{2})/);
    return m ? m[1] : '--:--';
}

function runDuration(startStr, endStr) {
    const t1 = Date.parse(String(startStr || '').replace(' ', 'T'));
    const t2 = Date.parse(String(endStr || '').replace(' ', 'T'));
    if (Number.isNaN(t1) || Number.isNaN(t2) || t2 <= t1) return '0s';
    const sec = Math.floor((t2 - t1) / 1000);
    if (sec < 60) return `${sec}s`;
    const m = Math.floor(sec / 60);
    const h = Math.floor(m / 60);
    return h > 0 ? `${h}h ${m % 60}m` : `${m}m`;
}

function dayLabel(dateStr, d) {
    const m = String(dateStr || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return d.dayEarlier;
    const now = new Date();
    const yest = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    const fmt = (dt) => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    const ymd = `${m[1]}-${m[2]}-${m[3]}`;
    const dmy = `${m[3]}/${m[2]}/${m[1]}`;
    if (ymd === fmt(now)) return `${d.dayToday} · ${dmy}`;
    if (ymd === fmt(yest)) return `${d.dayYesterday} · ${dmy}`;
    return `${d.dayEarlier} · ${dmy}`;
}

function fmtPrompt(p, d) {
    return p === '__IMG__' ? d.runImg : p;
}

function renderRunRow(r, d) {
    const start = esc(clockTime(r.startAt));
    const consuming = r.status === 'consuming';
    const end = consuming ? '...' : esc(clockTime(r.endAt));
    const dur = esc(runDuration(r.startAt, r.endAt));
    const statusCls = consuming ? 'run-status consuming' : 'run-status stopped';
    const statusText = consuming ? d.runConsuming : d.runStopped;
    const prompts = (Array.isArray(r.prompts) ? r.prompts : []).map((p) => fmtPrompt(p, d)).filter(Boolean);
    let mid = '';
    if (prompts.length > 1) {
        const packed = esc(JSON.stringify(prompts));
        mid = `<span class="run-count-badge" data-prompts="${packed}">${prompts.length}</span>`;
    } else if (prompts.length === 1) {
        mid = `<span class="run-prompt" title="${esc(prompts[0])}">${esc(prompts[0])}</span>`;
    }
    const used = Number(r.usedWeekly) || 0;
    const endPct = Number(r.endWeekly);
    const startPct = endPct > Number(r.startWeekly) ? endPct : Number(r.startWeekly);
    const usedText = used > 0 ? `-${used.toFixed(2)}%` : '0.00%';
    const usedCls = used > 0 ? 'history-used' : 'history-used zero';
    const range = `${startPct.toFixed(2)}% → ${endPct.toFixed(2)}%`;
    const infoBtn = !consuming && used <= 0 ? '<button type="button" class="run-info-btn" aria-label="Info">i</button>' : '';
    return `<div class="history-run">
        <div class="run-left">
            <span class="run-time">${start} → ${end}</span>
            <span class="run-dur">(${dur})</span>
            ${mid}
            <span class="${statusCls}">${statusText}</span>
        </div>
        <span class="history-nums">${infoBtn}<span>${range}</span><span class="${usedCls}">${usedText}</span></span>
    </div>`;
}

function startMsOf(s) {
    const ms = Date.parse(String(s?.startAt || '').replace(' ', 'T'));
    return Number.isNaN(ms) ? 0 : ms;
}

function renderHistory(list) {
    const allItems = Array.isArray(list) ? list : [];
    const filtered = historyFilter === 'all' ? allItems : allItems.filter((s) => (s.source || 'desktop') === historyFilter);
    const activeItems = [];
    const closedItems = [];
    for (const s of filtered) (s?.active ? activeItems : closedItems).push(s);
    activeItems.sort((a, b) => startMsOf(a) - startMsOf(b));
    const items = activeItems.concat(closedItems);
    const d = t();
    const key = `${lang}|${historyFilter}|${JSON.stringify(items)}`;
    if (key === lastHistoryKey) return;
    lastHistoryKey = key;

    ui.historySummary.textContent = allItems.length
        ? (historyFilter === 'all' ? `${d.histTitle} · ${allItems.length}` : `${d.histTitle} · ${items.length}/${allItems.length}`)
        : d.histTitle;
    if (!items.length) {
        ui.historyList.innerHTML = `<div class="history-empty">${allItems.length ? d.histEmptyFiltered : d.histEmpty}</div>`;
        return;
    }

    const dayTotals = Object.create(null);
    for (const s of items) {
        const day = String(s.startAt || '').slice(0, 10);
        if (!day || Number(s.endWeekly) > Number(s.startWeekly) + 15) continue;
        dayTotals[day] = Number(((dayTotals[day] || 0) + Math.max(0, Number(s.usedWeekly) || 0)).toFixed(2));
    }

    let lastDay = '';
    ui.historyList.innerHTML = items.map((s) => {
        const day = String(s.startAt || '').slice(0, 10);
        let dayHdr = '';
        if (day && day !== lastDay) {
            const total = dayTotals[day] || 0;
            const totalText = total > 0 ? `-${total.toFixed(2)}%` : '0.00%';
            const totalCls = total > 0 ? 'history-day-total' : 'history-day-total zero';
            dayHdr = `<div class="history-day-label"><span>${esc(dayLabel(s.startAt, d))}</span><span class="${totalCls}">${totalText}</span></div>`;
        }
        lastDay = day;

        const sid = `${s.startAt || ''}|${s.lsPid ?? ''}|${s.source || 'desktop'}`;
        const isOpen = expandedSessions.has(sid);
        const start = esc(shortTime(s.startAt));
        const end = s.active ? `<span class="history-active">${d.histActive}</span>` : esc(shortTime(s.endAt));
        const used = Number(s.usedWeekly) || 0;
        const isReset = Number(s.endWeekly) > Number(s.startWeekly) + 15;
        const usedText = isReset ? d.histReset : (used > 0 ? `-${used.toFixed(2)}%` : '0.00%');
        const usedCls = used > 0 && !isReset ? 'history-used' : 'history-used zero';
        const range = `${Number(s.startWeekly).toFixed(2)}% → ${Number(s.endWeekly).toFixed(2)}%`;
        const runsHtml = Array.isArray(s.runs) && s.runs.length
            ? s.runs.map((r) => renderRunRow(r, d)).join('')
            : `<div class="run-empty">${d.runEmpty}</div>`;

        const srcBadge = s.source === 'ide'
            ? '<span class="history-source-ide" title="Antigravity IDE">IDE</span>'
            : s.source === 'cli'
                ? '<span class="history-source-cli" title="Antigravity CLI">CLI</span>'
                : '<span class="history-source-des" title="Antigravity Desktop">DES</span>';
        return `${dayHdr}<div class="history-group${isOpen ? ' expanded' : ''}" data-sid="${esc(sid)}">
            <div class="history-item">
                <span class="history-time">${srcBadge}${start} → ${end}</span>
                <span class="history-nums"><span>${range}</span><span class="${usedCls}">${usedText}</span></span>
            </div>
            <div class="history-runs">${runsHtml}</div>
        </div>`;
    }).join('');
    if (pinnedBtn && !pinnedBtn.isConnected) hideTooltip();
}

function formatCountdown(iso) {
    const d = t();
    if (!iso) return d.na;
    const diff = new Date(iso).getTime() - Date.now();
    if (Number.isNaN(diff)) return d.na;
    if (diff <= 0) return d.refreshing;
    const sec = Math.floor(diff / 1000);
    const [uD, uH, uM, uS] = d.units;
    const p = (n) => String(n).padStart(2, '0');
    const days = Math.floor(sec / 86400);
    const hrs = Math.floor((sec % 86400) / 3600);
    const mins = Math.floor((sec % 3600) / 60);
    const secs = sec % 60;
    if (days > 0) return `${p(days)}${uD} ${p(hrs)}${uH} ${p(mins)}${uM} ${p(secs)}${uS}`;
    if (hrs > 0) return `${p(hrs)}${uH} ${p(mins)}${uM} ${p(secs)}${uS}`;
    if (mins > 0) return `${p(mins)}${uM} ${p(secs)}${uS}`;
    return `${p(secs)}${uS}`;
}

function formatNote(prefix, pct, iso) {
    if (!iso) return '';
    const diff = Math.max(0, new Date(iso).getTime() - Date.now());
    const sec = Math.floor(diff / 1000);
    const d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600), m = Math.floor((sec % 3600) / 60);
    const span = lang === 'vi'
        ? (d > 0 ? `${d} ngày, ${h} giờ` : h > 0 ? `${h} giờ, ${m} phút` : `${Math.max(1, m)} phút`)
        : (d > 0 ? `${d} days, ${h} hours` : h > 0 ? `${h} hours, ${m} minutes` : `${Math.max(1, m)} minutes`);
    const scope = lang === 'vi' ? (prefix === 'weekly' ? 'tuần' : '5 giờ') : (prefix === 'weekly' ? 'weekly' : '5-hour');
    if (lang === 'vi') {
        if (pct >= 100) return `Bạn chưa dùng hạn mức ${scope}, chu kỳ sẽ làm mới sau ${span}.`;
        if (pct <= 0) return `Bạn đã dùng hết hạn mức ${scope}, sẽ hồi đầy sau ${span}.`;
        return `Bạn đã dùng một phần hạn mức ${scope}, sẽ hồi đầy sau ${span}.`;
    }
    if (pct >= 100) return `You have not used your ${scope} limit, it will refresh in ${span}.`;
    if (pct <= 0) return `You have used all of your ${scope} limit, it will fully refresh in ${span}.`;
    return `You have used some of your ${scope} limit, it will fully refresh in ${span}.`;
}

function patchCard(prefix, win) {
    const card = $(`card-${prefix}`);
    const badge = $(`${prefix}-badge`);
    const pctEl = $(`${prefix}-pct`);
    const bar = $(`${prefix}-bar`);
    const remEl = $(`${prefix}-rem`);
    const usedEl = $(`${prefix}-used`);
    const cdEl = $(`${prefix}-cd`);
    const atEl = $(`${prefix}-at`);
    const descEl = $(`${prefix}-desc`);
    const labels = t().status;

    if (!win?.available) {
        card.classList.add('unavailable');
        badge.textContent = labels.unavailable;
        badge.style.color = STATUS_COLOR.unavailable;
        badge.style.borderColor = STATUS_COLOR.unavailable;
        pctEl.textContent = '--.--%';
        pctEl.style.color = STATUS_COLOR.unavailable;
        bar.style.width = '0%';
        remEl.textContent = '--.--%';
        usedEl.textContent = '--.--%';
        cdEl.removeAttribute('data-reset-iso');
        cdEl.textContent = '--';
        atEl.textContent = t().na;
        descEl.textContent = '';
        return;
    }

    card.classList.remove('unavailable');
    const pct = Math.max(0, Math.min(100, Number(win.remainingPercentage) || 0));
    const used = Math.max(0, Math.min(100, Number(win.usedPercentage) ?? (100 - pct)));
    const color = STATUS_COLOR[win.status] || STATUS_COLOR.unavailable;
    const label = labels[win.status] || labels.unavailable;
    const pctStr = `${pct.toFixed(2)}%`;

    if (badge.textContent !== label) badge.textContent = label;
    badge.style.color = color;
    badge.style.borderColor = color;
    if (pctEl.textContent !== pctStr) pctEl.textContent = pctStr;
    pctEl.style.color = color;
    bar.style.width = pctStr;
    bar.style.background = color;
    if (remEl.textContent !== pctStr) remEl.textContent = pctStr;
    remEl.style.color = color;
    const usedStr = `${used.toFixed(2)}%`;
    if (usedEl.textContent !== usedStr) usedEl.textContent = usedStr;

    const iso = win.resetTimeIso || '';
    if (cdEl.getAttribute('data-reset-iso') !== iso) cdEl.setAttribute('data-reset-iso', iso);
    const cdText = iso ? formatCountdown(iso) : t().na;
    if (cdEl.textContent !== cdText) cdEl.textContent = cdText;
    const atText = win.resetTimeLocal && win.resetTimeLocal !== 'N/A' ? win.resetTimeLocal : t().na;
    if (atEl.textContent !== atText) atEl.textContent = atText;
    const note = formatNote(prefix, pct, iso) || win.description || '';
    if (descEl.textContent !== note) descEl.textContent = note;
}

function setProGate(blocked) {
    ui.proGate.classList.toggle('hidden', !blocked);
    ui.controls.classList.toggle('hidden', blocked);
    ui.windowsContainer.classList.toggle('hidden', blocked);
    ui.historyWrap.classList.toggle('hidden', blocked);
    ui.updatedAt.classList.toggle('hidden', blocked);
}

let cacheRefreshQueued = false;

function render(data, syncPopup = true) {
    if (!data) return;
    lastData = data;
    if (data.fromCache && !cacheRefreshQueued) {
        cacheRefreshQueued = true;
        setTimeout(() => void pollNow(false), 60);
    }

    if (syncPopup && data.popup) {
        if (data.popup.lang && data.popup.lang !== lang) applyLang(data.popup.lang);
        if (typeof data.popup.enabled === 'boolean') ui.popupToggle.checked = data.popup.enabled;
        if (typeof data.popup.bgOpacity === 'number' && !isDraggingOpacity) {
            ui.bgOpacitySlider.value = String(data.popup.bgOpacity);
            ui.bgOpacityVal.textContent = `${data.popup.bgOpacity}%`;
        }
        if (typeof data.popup.pollIntervalSec === 'number') {
            const s = String(data.popup.pollIntervalSec);
            if (ui.intervalSelect.value !== s) {
                ui.intervalSelect.value = s;
                pollMs = data.popup.pollIntervalSec * 1000;
                restartPolling();
            }
        }
    }
    const d = t();

    if (!data.connected) {
        setProGate(false);
        ui.liveDot.className = 'live-dot offline';
        if (data.offlineHost) {
            ui.liveDot.className = 'live-dot waiting';
            ui.liveText.textContent = d.hostOffline;
            ui.updatedAt.textContent = d.hostOfflineHint;
            ui.errorBanner.classList.add('hidden');
            if (data.history) renderHistory(data.history);
            return;
        }
        ui.liveText.textContent = d.offline;
        ui.errorBanner.classList.remove('hidden');
        ui.errorBanner.textContent = data.errorCode === 'NO_PROCESS'
            ? d.noProcess
            : (data.errorCode === 'CONNECT_FAILED' ? `${d.connectFail}: ${data.error || ''}` : (data.error || d.readErr));
        if (data.history) renderHistory(data.history);
        return;
    }

    if (data.requiresPro) {
        ui.liveDot.className = 'live-dot offline';
        ui.liveText.textContent = d.proBadge;
        ui.errorBanner.classList.add('hidden');
        setProGate(true);
        return;
    }

    setProGate(false);
    ui.liveDot.className = 'live-dot online';
    ui.liveText.textContent = d.live;
    ui.errorBanner.classList.add('hidden');
    ui.updatedAt.textContent = `${d.updated}: ${data.fetchedAtLocal || ''}`;
    patchCard('weekly', data.windows?.weekly);
    patchCard('fiveHour', data.windows?.fiveHour);
    if (data.history) renderHistory(data.history);
}

async function pollNow(manual = false) {
    if (isPolling) return;
    isPolling = true;
    if (manual) {
        const d = t();
        ui.refreshBtn.disabled = true;
        ui.refreshBtn.textContent = d.loading;
        ui.proRetryBtn.disabled = true;
        ui.proRetryBtn.textContent = d.checking;
    }
    try {
        const reqAt = Date.now();
        const sc = isHttpMode
            ? await fetch('/api/poll', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
            : (await app.callServerTool({ name: 'poll_gemini_quota', arguments: {} }))?.structuredContent;
        if (sc) render(sc, reqAt >= lastLocalConfigAt);
    } catch (err) {
        ui.liveDot.className = 'live-dot offline';
        ui.liveText.textContent = t().err;
        ui.errorBanner.classList.remove('hidden');
        ui.errorBanner.textContent = err?.message || String(err);
    } finally {
        isPolling = false;
        if (manual) {
            const d = t();
            ui.refreshBtn.disabled = false;
            ui.refreshBtn.textContent = d.refresh;
            ui.proRetryBtn.disabled = false;
            ui.proRetryBtn.textContent = d.checkAgain;
        }
    }
}

function restartPolling() {
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = setInterval(() => void pollNow(false), pollMs);
}

async function syncConfig(payload) {
    lastLocalConfigAt = Date.now();
    try {
        if (isHttpMode) {
            await fetch('/api/config', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
        } else {
            await app.callServerTool({ name: 'configure_popup', arguments: payload });
        }
    } catch { /* ignore */ }
}

ui.langSelect.addEventListener('change', (e) => {
    const next = String(e.target.value);
    applyLang(next);
    if (lastData?.popup) lastData.popup.lang = lang;
    if (lastData) render(lastData);
    void syncConfig({ lang });
});
ui.refreshBtn.addEventListener('click', () => { void syncConfig({ forceRefresh: true }); void pollNow(true); });
ui.proRetryBtn.addEventListener('click', () => void pollNow(true));
ui.historyToggle.addEventListener('click', () => ui.historyWrap.classList.toggle('open'));
ui.historyFilters?.addEventListener('click', (e) => {
    const btn = e.target.closest('.history-filter-btn');
    if (!btn) return;
    historyFilter = btn.getAttribute('data-source') || 'all';
    ui.historyFilters.querySelectorAll('.history-filter-btn').forEach((b) => b.classList.toggle('active', b === btn));
    lastHistoryKey = '';
    if (lastData?.history) renderHistory(lastData.history);
});
let pinnedBtn = null;
function promptsHtml(badge) {
    try {
        const arr = JSON.parse(badge.getAttribute('data-prompts') || '[]');
        return arr.length ? arr.map((p) => `<div>• ${esc(p)}</div>`).join('') : '';
    } catch { return ''; }
}
function showTooltip(anchor, html, isList = false) {
    ui.runTooltip.className = `run-tooltip${isList ? ' list' : ''}`;
    ui.runTooltip.innerHTML = html;
    const r = anchor.getBoundingClientRect();
    const tt = ui.runTooltip.getBoundingClientRect();
    const left = Math.max(8, Math.min(window.innerWidth - tt.width - 8, isList ? r.left : r.right - tt.width));
    const top = r.top - tt.height - 6 > 8 ? r.top - tt.height - 6 : r.bottom + 6;
    ui.runTooltip.style.left = `${left}px`;
    ui.runTooltip.style.top = `${top}px`;
}
function hideTooltip() {
    ui.runTooltip.classList.add('hidden');
    if (pinnedBtn) { pinnedBtn.classList.remove('active'); pinnedBtn = null; }
}

ui.historyList.addEventListener('click', (e) => {
    const infoBtn = e.target.closest('.run-info-btn');
    const badge = e.target.closest('.run-count-badge');
    const btn = infoBtn || badge;
    if (btn) {
        e.stopPropagation();
        const same = pinnedBtn === btn;
        hideTooltip();
        if (!same) {
            const html = infoBtn ? esc(t().zeroInfo) : promptsHtml(badge);
            if (!html) return;
            pinnedBtn = btn;
            btn.classList.add('active');
            showTooltip(btn, html, Boolean(badge));
        }
        return;
    }
    const item = e.target.closest('.history-item');
    if (!item) return;
    const grp = item.closest('.history-group');
    const sid = grp?.getAttribute('data-sid');
    if (!sid) return;
    if (expandedSessions.has(sid)) expandedSessions.delete(sid);
    else expandedSessions.add(sid);
    grp.classList.toggle('expanded');
});
ui.historyList.addEventListener('mouseover', (e) => {
    if (pinnedBtn) return;
    const badge = e.target.closest('.run-count-badge');
    if (!badge) return;
    const html = promptsHtml(badge);
    if (html) showTooltip(badge, html, true);
});
ui.historyList.addEventListener('mouseout', (e) => {
    if (e.target.closest('.run-count-badge') && !pinnedBtn) hideTooltip();
});
document.addEventListener('click', (e) => {
    if (pinnedBtn && !e.target.closest('.run-info-btn, .run-count-badge')) hideTooltip();
});
ui.popupToggle.addEventListener('change', (e) => void syncConfig({ enabled: Boolean(e.target.checked) }));
let opacityTimer = null;
ui.bgOpacitySlider.addEventListener('pointerdown', () => { isDraggingOpacity = true; });
window.addEventListener('pointerup', () => { isDraggingOpacity = false; });
window.addEventListener('pointercancel', () => { isDraggingOpacity = false; });
ui.bgOpacitySlider.addEventListener('input', (e) => {
    const val = Number(e.target.value);
    ui.bgOpacityVal.textContent = `${val}%`;
    clearTimeout(opacityTimer);
    opacityTimer = setTimeout(() => void syncConfig({ bgOpacity: val }), 120);
});
ui.bgOpacitySlider.addEventListener('change', (e) => {
    isDraggingOpacity = false;
    clearTimeout(opacityTimer);
    void syncConfig({ bgOpacity: Number(e.target.value) });
});
ui.intervalSelect.addEventListener('change', (e) => {
    const sec = Number(e.target.value);
    if (Number.isFinite(sec) && sec >= 1) {
        pollMs = sec * 1000;
        restartPolling();
        void syncConfig({ pollIntervalSec: sec });
    }
});

app.ontoolresult = (res) => { if (res?.structuredContent) render(res.structuredContent); };
app.onhostcontextchanged = (ctx) => {
    if (ctx?.theme) applyDocumentTheme(ctx.theme);
    if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
    syncGlassMode();
};

applyLang('en');
if (isEmbedCliControl) {
    document.body.classList.add('embed-cli-control');
    ui.historyWrap?.classList.add('open');
}
syncGlassMode();
if (!isHttpMode) {
    await app.connect();
    const ctx = app.getHostContext();
    if (ctx?.theme) applyDocumentTheme(ctx.theme);
    if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
    syncGlassMode();
}

setInterval(() => {
    document.querySelectorAll('.live-countdown').forEach((node) => {
        const iso = node.getAttribute('data-reset-iso');
        if (iso) {
            const text = formatCountdown(iso);
            if (node.textContent !== text) node.textContent = text;
        }
    });
}, 1000);

window.addEventListener('focus', () => void pollNow(false));
document.addEventListener('visibilitychange', () => { if (!document.hidden) void pollNow(false); });
document.addEventListener('contextmenu', (e) => e.preventDefault());
restartPolling();
if (!lastData) void pollNow(false);

import { App, applyDocumentTheme, applyHostStyleVariables } from '@modelcontextprotocol/ext-apps';

const app = new App({ name: 'Vestormer', version: '2.0.0' }, {});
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
    historyList: $('history-list'),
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
        histActive: 'Active', histReset: 'Weekly reset',
        proTitle: 'Google AI Pro Required',
        proDesc: 'Your current account does not support both quota windows (Weekly &amp; 5-Hour). Please upgrade to <strong>Google AI Pro</strong> to unlock full real-time tracking in <strong>Vestormer Token Live</strong>.',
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
        histActive: 'Đang mở', histReset: 'Đã reset tuần',
        proTitle: 'Cần gói Google AI Pro',
        proDesc: 'Tài khoản hiện tại chưa hỗ trợ đầy đủ 2 cửa sổ hạn mức (Tuần &amp; 5 Giờ). Vui lòng nâng cấp lên gói <strong>Google AI Pro</strong> để <strong>Vestormer Token Live</strong> hoạt động đầy đủ và theo dõi theo thời gian thực.',
        popupTip: 'Bật / Tắt cửa sổ nổi Always-on-Top', bgTip: 'Độ mờ nền (0% = trong suốt, 100% = mặc định)', intervalTip: 'Chu kỳ cập nhật', histTip: 'Xem lịch sử phiên dùng % Tuần',
    },
};

let lang = 'en';
let pollMs = 5000;
let pollTimer = null;
let isPolling = false;
let lastData = null;
let lastHistoryKey = '';

const t = () => I18N[lang] || I18N.en;
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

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

function renderHistory(list) {
    const items = Array.isArray(list) ? list : [];
    const d = t();
    const key = `${lang}|${JSON.stringify(items)}`;
    if (key === lastHistoryKey) return;
    lastHistoryKey = key;

    ui.historySummary.textContent = items.length ? `${d.histTitle} · ${items.length}` : d.histTitle;
    if (!items.length) {
        ui.historyList.innerHTML = `<div class="history-empty">${d.histEmpty}</div>`;
        return;
    }

    ui.historyList.innerHTML = items.map((s) => {
        const start = esc(shortTime(s.startAt));
        const end = s.active ? `<span class="history-active">${d.histActive}</span>` : esc(shortTime(s.endAt));
        const used = Number(s.usedWeekly) || 0;
        const isReset = Number(s.endWeekly) > Number(s.startWeekly) + 15;
        const usedText = isReset ? d.histReset : (used > 0 ? `-${used.toFixed(2)}%` : '0.00%');
        const usedCls = used > 0 && !isReset ? 'history-used' : 'history-used zero';
        const range = `${Number(s.startWeekly).toFixed(2)}% → ${Number(s.endWeekly).toFixed(2)}%`;
        return `<div class="history-item">
            <span class="history-time">${start} → ${end}</span>
            <span class="history-nums"><span>${range}</span><span class="${usedCls}">${usedText}</span></span>
        </div>`;
    }).join('');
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

function render(data) {
    if (!data) return;
    lastData = data;
    const d = t();

    if (data.popup) {
        if (data.popup.lang && data.popup.lang !== lang) applyLang(data.popup.lang);
        if (typeof data.popup.enabled === 'boolean') ui.popupToggle.checked = data.popup.enabled;
        if (typeof data.popup.bgOpacity === 'number' && document.activeElement !== ui.bgOpacitySlider) {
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

    if (!data.connected) {
        setProGate(false);
        ui.liveDot.className = 'live-dot offline';
        ui.liveText.textContent = d.offline;
        ui.errorBanner.classList.remove('hidden');
        ui.errorBanner.textContent = data.errorCode === 'NO_PROCESS'
            ? d.noProcess
            : (data.errorCode === 'CONNECT_FAILED' ? `${d.connectFail}: ${data.error || ''}` : (data.error || d.readErr));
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
        const res = await app.callServerTool({ name: 'poll_gemini_quota', arguments: {} });
        if (res?.structuredContent) render(res.structuredContent);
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
    try {
        await app.callServerTool({ name: 'configure_popup', arguments: payload });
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
ui.popupToggle.addEventListener('change', (e) => void syncConfig({ enabled: Boolean(e.target.checked) }));
let opacityTimer = null;
ui.bgOpacitySlider.addEventListener('input', (e) => {
    const val = Number(e.target.value);
    ui.bgOpacityVal.textContent = `${val}%`;
    clearTimeout(opacityTimer);
    opacityTimer = setTimeout(() => void syncConfig({ bgOpacity: val }), 120);
});
ui.bgOpacitySlider.addEventListener('change', (e) => {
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
};

applyLang('en');
await app.connect();
const ctx = app.getHostContext();
if (ctx?.theme) applyDocumentTheme(ctx.theme);
if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);

setInterval(() => {
    document.querySelectorAll('.live-countdown').forEach((node) => {
        const iso = node.getAttribute('data-reset-iso');
        if (iso) {
            const text = formatCountdown(iso);
            if (node.textContent !== text) node.textContent = text;
        }
    });
}, 1000);

restartPolling();
if (!lastData) void pollNow(false);

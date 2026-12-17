import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
    CallToolRequestSchema,
    ListResourcesRequestSchema,
    ListToolsRequestSchema,
    ReadResourceRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { fetchLiveGeminiQuota } from './quota.mjs';
import { ensureHistoryFile, finalizeActiveSession, getHistoryList, hasPendingRun, recordWeeklyTick } from './history.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_URI = 'ui://vestormer/app.html';
const APP_MIME = 'text/html;profile=mcp-app';
const STATE_FILE = path.join(os.homedir(), '.gemini', 'antigravity', 'vestormer-state.json');
const VALID_POLL = [1, 2, 5, 10, 30];
const VALID_LANG = ['en', 'vi'];

let lastAccountKey = null;
let lastLsPid = null;
let lastWeeklyPct = null;
let widgetLaunched = false;
let retryTimer = null;
let finalized = false;
let lastClientPollAt = 0;

function formatNow() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

const clampOpacity = (v) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : 100;
};

function readState() {
    const def = { enabled: true, blocked: false, collapsed: false, pollIntervalSec: 5, bgOpacity: 100, lang: 'en', refreshNonce: 0 };
    try {
        if (!fs.existsSync(STATE_FILE)) return def;
        const raw = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
        const legacyOp = raw.bgMode === 'transparent' ? 0 : (raw.bgMode === 'default' && raw.bgOpacity == null ? 100 : raw.bgOpacity);
        return {
            ...raw,
            enabled: typeof raw.enabled === 'boolean' ? raw.enabled : true,
            blocked: Boolean(raw.blocked),
            collapsed: Boolean(raw.collapsed),
            pollIntervalSec: VALID_POLL.includes(Number(raw.pollIntervalSec)) ? Number(raw.pollIntervalSec) : 5,
            bgOpacity: clampOpacity(legacyOp),
            lang: VALID_LANG.includes(raw.lang) ? raw.lang : 'en',
            refreshNonce: Number(raw.refreshNonce) || 0,
        };
    } catch {
        return def;
    }
}

function writeState(patch) {
    const next = { ...readState(), ...patch };
    delete next.bgMode;
    next.pollIntervalSec = VALID_POLL.includes(Number(next.pollIntervalSec)) ? Number(next.pollIntervalSec) : 5;
    next.bgOpacity = clampOpacity(next.bgOpacity);
    next.lang = VALID_LANG.includes(next.lang) ? next.lang : 'en';
    try {
        fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true });
        fs.writeFileSync(STATE_FILE, JSON.stringify(next), 'utf8');
    } catch { /* ignore */ }
    return { enabled: next.enabled, pollIntervalSec: next.pollIntervalSec, bgOpacity: next.bgOpacity, lang: next.lang };
}

function launchWidget() {
    if (process.platform !== 'win32') return;
    const vbsPath = path.join(__dirname, '..', 'widget', 'launch.vbs');
    if (!fs.existsSync(vbsPath)) return;
    try {
        spawn('wscript.exe', [vbsPath], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
    } catch { /* ignore */ }
}

function setRetryLoop(active) {
    if (active && !retryTimer) {
        retryTimer = setInterval(async () => {
            try { processQuota(await fetchLiveGeminiQuota()); } catch { /* ignore */ }
        }, 10000);
        retryTimer.unref();
    } else if (!active && retryTimer) {
        clearInterval(retryTimer);
        retryTimer = null;
    }
}

function processQuota(data) {
    if (!data?.connected) return getHistoryList(lastAccountKey);
    const key = data.accountKey || lastAccountKey || 'default';
    const timeStr = data.fetchedAtLocal || formatNow();

    if (lastAccountKey && lastAccountKey !== key) {
        finalizeActiveSession(lastAccountKey, lastLsPid, lastWeeklyPct, timeStr);
        lastWeeklyPct = null;
    }
    lastAccountKey = key;
    if (data.lsPid != null) lastLsPid = data.lsPid;

    const st = readState();
    const blocked = Boolean(data.requiresPro);
    if (st.blocked !== blocked) writeState({ blocked });
    setRetryLoop(blocked);
    if (blocked) {
        widgetLaunched = false;
        return [];
    }
    if (st.blocked) widgetLaunched = false;
    if (st.enabled && !widgetLaunched) {
        widgetLaunched = true;
        launchWidget();
    }

    const wPct = data.windows?.weekly?.available ? data.windows.weekly.remainingPercentage : null;
    if (typeof wPct === 'number') {
        lastWeeklyPct = wPct;
        return recordWeeklyTick(key, lastLsPid, wPct, timeStr, data.runningAgents);
    }
    return getHistoryList(key);
}

async function getQuotaPayload() {
    lastClientPollAt = Date.now();
    const st = readState();
    const popup = { enabled: st.enabled, pollIntervalSec: st.pollIntervalSec, bgOpacity: st.bgOpacity, lang: st.lang };
    try {
        const data = await fetchLiveGeminiQuota();
        const history = processQuota(data);
        const { accountKey: _, runningAgents: __, ...safeData } = data;
        return { ...safeData, popup, history };
    } catch (err) {
        return {
            connected: false,
            requiresPro: false,
            fetchedAtLocal: formatNow(),
            errorCode: err?.code || '',
            error: err?.detail || err?.message || String(err),
            windows: { weekly: { available: false }, fiveHour: { available: false } },
            popup,
            history: getHistoryList(lastAccountKey),
        };
    }
}

function formatSummary(data) {
    if (!data.connected) return `Vestormer: ${data.error}`;
    if (data.requiresPro) return 'Antigravity Token Live: Cần gói Google AI Pro để theo dõi đầy đủ 2 cửa sổ hạn mức (Tuần & 5 Giờ).';
    const fmt = (label, w) => w?.available
        ? `- ${label}: ${w.remainingPercentage.toFixed(2)}% còn lại (${w.timeUntilResetFormatted}, lúc ${w.resetTimeLocal})`
        : `- ${label}: Chưa nhận được dữ liệu`;
    return ['Antigravity Token Live', fmt('Weekly Limit', data.windows.weekly), fmt('5-Hour Limit', data.windows.fiveHour)].join('\n');
}

const server = new Server({ name: 'vestormer', version: typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.1.0' }, { capabilities: { tools: {}, resources: {} } });

server.setRequestHandler(ListResourcesRequestSchema, async () => ({
    resources: [{ uri: APP_URI, name: 'Antigravity Token Live', mimeType: APP_MIME, _meta: { ui: { prefersBorder: false } } }],
}));

server.setRequestHandler(ReadResourceRequestSchema, async (req) => {
    if (req.params.uri !== APP_URI) throw new Error(`Unknown resource: ${req.params.uri}`);
    const text = fs.readFileSync(path.join(__dirname, 'app.html'), 'utf8');
    return { contents: [{ uri: APP_URI, mimeType: APP_MIME, text, _meta: { ui: { prefersBorder: false } } }] };
});

server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: [
        {
            name: 'open_gemini_monitor',
            title: 'Antigravity Token Live',
            description: 'Mở bảng theo dõi hạn mức Gemini (Weekly & 5-Hour Limit) theo thời gian thực.',
            inputSchema: { type: 'object', properties: {}, additionalProperties: false },
            _meta: {
                ui: { resourceUri: APP_URI },
                'com.google.antigravity/ui': {
                    entrypoints: [
                        { type: 'aux_pane', title: 'Antigravity Token Live', hideFloatingComposer: true },
                        { type: 'global', title: 'Antigravity Token Live' },
                    ],
                },
            },
        },
        {
            name: 'poll_gemini_quota',
            title: 'Poll Gemini Quota',
            description: 'Lấy dữ liệu quota Gemini mới nhất (chỉ dùng nội bộ bởi app).',
            inputSchema: { type: 'object', properties: {}, additionalProperties: false },
            _meta: { ui: { visibility: ['app'] } },
        },
        {
            name: 'configure_popup',
            title: 'Configure Popup',
            description: 'Cấu hình Popup nổi (bật/tắt, nền, chu kỳ 1s/2s/5s/10s/30s).',
            inputSchema: {
                type: 'object',
                properties: {
                    enabled: { type: 'boolean' },
                    pollIntervalSec: { type: 'number' },
                    bgOpacity: { type: 'number' },
                    lang: { type: 'string' },
                    forceRefresh: { type: 'boolean' },
                },
                additionalProperties: false,
            },
            _meta: { ui: { visibility: ['app'] } },
        },
    ],
}));

server.setRequestHandler(CallToolRequestSchema, async (req) => {
    const { name, arguments: args } = req.params;
    if (name === 'configure_popup') {
        const cur = readState();
        const patch = {};
        if (typeof args?.enabled === 'boolean') patch.enabled = args.enabled;
        if (typeof args?.pollIntervalSec === 'number') patch.pollIntervalSec = args.pollIntervalSec;
        if (typeof args?.bgOpacity === 'number') patch.bgOpacity = args.bgOpacity;
        if (typeof args?.lang === 'string') patch.lang = args.lang;
        if (args?.forceRefresh === true) patch.refreshNonce = Date.now();
        const popup = writeState(patch);
        if (!popup.enabled) widgetLaunched = false;
        else if (!cur.blocked) {
            widgetLaunched = true;
            launchWidget();
        }
        return { content: [{ type: 'text', text: JSON.stringify(popup) }], structuredContent: { popup } };
    }
    if (name !== 'open_gemini_monitor' && name !== 'poll_gemini_quota') {
        throw new Error(`Unknown tool: ${name}`);
    }
    const data = await getQuotaPayload();
    return { content: [{ type: 'text', text: formatSummary(data) }], structuredContent: data };
});

async function initSessionTracking() {
    ensureHistoryFile();
    for (let i = 0; i < 3; i++) {
        try {
            processQuota(await fetchLiveGeminiQuota());
            return;
        } catch {
            await new Promise((r) => setTimeout(r, 3000));
        }
    }
}

async function shutdownSession(exitAfter = false) {
    if (finalized) return;
    finalized = true;
    try {
        const data = await Promise.race([
            fetchLiveGeminiQuota(),
            new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 1200)),
        ]);
        if (data?.accountKey && (!lastAccountKey || data.accountKey === lastAccountKey)) {
            lastAccountKey = data.accountKey;
            if (!data.requiresPro && data?.windows?.weekly?.available) {
                lastWeeklyPct = data.windows.weekly.remainingPercentage;
                if (data.lsPid != null) lastLsPid = data.lsPid;
            }
        }
    } catch { /* use last known value */ }
    finalizeActiveSession(lastAccountKey, lastLsPid, lastWeeklyPct, formatNow());
    if (exitAfter) process.exit(0);
}

await server.connect(new StdioServerTransport());
void initSessionTracking();

function scheduleBgPoll() {
    const delay = hasPendingRun(lastAccountKey) ? 2000 : 5000;
    const timer = setTimeout(async () => {
        try {
            if (Date.now() - lastClientPollAt >= 1800) {
                processQuota(await fetchLiveGeminiQuota());
            }
        } catch { /* ignore background poll errors */ }
        if (!finalized) scheduleBgPoll();
    }, delay);
    timer.unref();
}
scheduleBgPoll();

process.stdin.on('end', () => void shutdownSession(true));
process.stdin.on('close', () => void shutdownSession(true));
process.on('SIGTERM', () => void shutdownSession(true));
process.on('SIGINT', () => void shutdownSession(true));

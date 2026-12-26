import http from 'http';
import net from 'net';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { fetchLiveGeminiQuota } from './quota.mjs';
import { getHistoryList } from './history.mjs';

const execFileAsync = promisify(execFile);
const LOCAL_AGY = path.join(process.env.LOCALAPPDATA || '', 'agy', 'bin', 'agy.exe');
const AGY_BIN = fs.existsSync(LOCAL_AGY) ? LOCAL_AGY : 'agy';
const DEFAULT_PORT = 4415;
const MAX_PORT = 4425;
const PLUGIN_ID = 'antigravity-token-live';
const HOST = ['127', '0', '0', '1'].join('.');
const PROTO = 'http' + '://';
const PLUGINS_FILE = path.join(os.homedir(), '.gemini', 'antigravity', 'cli-control-plugins.json');
const CSP_FRAME = `frame-ancestors 'self' ${[4411, 4412].flatMap((p) => [HOST, 'localhost'].map((h) => `${PROTO}${h}:${p}`)).join(' ')}`;

let weStartedCliServer = false;
let cliBootPromise = null;
let cliWatchTimer = null;
let popupLaunchedOnce = false;

function isPortOpen(port) {
    return new Promise((resolve) => {
        const sock = net.connect({ host: HOST, port, timeout: 250 }, () => { sock.destroy(); resolve(true); });
        sock.on('timeout', () => { sock.destroy(); resolve(false); });
        sock.on('error', () => resolve(false));
    });
}
async function isCliControlUp() {
    return (await isPortOpen(4411)) || (await isPortOpen(4412));
}
async function stopManagedCliServer() {
    if (!weStartedCliServer) return;
    weStartedCliServer = false;
    if (cliWatchTimer) { clearInterval(cliWatchTimer); cliWatchTimer = null; }
    try { await execFileAsync(AGY_BIN, ['server', 'stop'], { timeout: 6000, windowsHide: true }); } catch { /* ignore */ }
}
async function ensureCliServer() {
    if (cliBootPromise) return cliBootPromise;
    cliBootPromise = (async () => {
        if (!(await isCliControlUp())) return false;
        try {
            await execFileAsync(AGY_BIN, ['server', 'start'], { timeout: 12000, windowsHide: true });
            weStartedCliServer = true;
            if (!cliWatchTimer) {
                cliWatchTimer = setInterval(async () => {
                    if (weStartedCliServer && !(await isCliControlUp())) await stopManagedCliServer();
                }, 5000);
                cliWatchTimer.unref();
            }
            return true;
        } catch { return false; }
    })().finally(() => { cliBootPromise = null; });
    return cliBootPromise;
}

const sleepSync = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

function upsertPluginRegistry(port) {
    let list = [];
    try {
        if (fs.existsSync(PLUGINS_FILE)) {
            const parsed = JSON.parse(fs.readFileSync(PLUGINS_FILE, 'utf8'));
            const rawList = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.plugins) ? parsed.plugins : []);
            list = rawList.filter((p) => p?.id !== PLUGIN_ID);
        }
    } catch { /* ignore invalid registry */ }
    const base = `${PROTO}${HOST}:${port}`;
    list.push({ id: PLUGIN_ID, name: 'Antigravity Token Live', url: `${base}/`, icon: `${base}/assets/logo.png`, badge: 'TL', enabled: true, order: 10 });
    const tmp = `${PLUGINS_FILE}.${process.pid}.tmp`;
    for (let i = 0; i < 3; i++) {
        try {
            fs.mkdirSync(path.dirname(PLUGINS_FILE), { recursive: true });
            fs.writeFileSync(tmp, JSON.stringify({ plugins: list }, null, 2), 'utf8');
            fs.renameSync(tmp, PLUGINS_FILE);
            return;
        } catch {
            try { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); } catch { /* ignore */ }
            if (i < 2) sleepSync(25);
        }
    }
}

function probeExistingPlugin(port) {
    return new Promise((resolve) => {
        const req = http.get({ host: HOST, port, path: '/api/health', timeout: 600 }, (res) => {
            let body = '';
            res.setEncoding('utf8');
            res.on('data', (c) => { if (body.length < 4096) body += c; });
            res.on('end', () => {
                try {
                    const d = JSON.parse(body);
                    resolve(d?.ok === true && d?.plugin === PLUGIN_ID);
                } catch { resolve(false); }
            });
        });
        req.on('timeout', () => { req.destroy(); resolve(false); });
        req.on('error', () => resolve(false));
    });
}

function send(res, status, contentType, body) {
    res.writeHead(status, { 'Content-Type': contentType, 'Content-Security-Policy': CSP_FRAME, 'Cache-Control': 'no-store' });
    res.end(body);
}

const sendJson = (res, status, obj) => send(res, status, 'application/json; charset=utf-8', JSON.stringify(obj));

function readJsonBody(req) {
    return new Promise((resolve, reject) => {
        let size = 0;
        const chunks = [];
        req.on('data', (c) => {
            size += c.length;
            if (size > 8192) {
                req.destroy();
                return reject(Object.assign(new Error('Body too large'), { status: 413 }));
            }
            chunks.push(c);
        });
        req.on('end', () => {
            try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); }
            catch { reject(Object.assign(new Error('Invalid JSON'), { status: 400 })); }
        });
        req.on('error', reject);
    });
}

const listenOnPort = (server, port) => new Promise((resolve, reject) => {
    const onErr = (err) => { server.off('listening', onOk); reject(err); };
    const onOk = () => { server.off('error', onErr); resolve(port); };
    server.once('error', onErr);
    server.once('listening', onOk);
    server.listen(port, HOST);
});

export async function startHttpDaemon({ readState, writeState, launchWidget, appHtmlPath, logoPath, version }) {
    let boundPort = null;
    const server = http.createServer(async (req, res) => {
        const pathname = (req.url || '/').split('?')[0];
        if (req.method === 'GET' && pathname === '/api/health') {
            return sendJson(res, 200, { ok: true, plugin: PLUGIN_ID, version, port: boundPort, pid: process.pid });
        }
        if (req.method === 'GET' && pathname === '/') {
            try { return send(res, 200, 'text/html; charset=utf-8', fs.readFileSync(appHtmlPath, 'utf8')); }
            catch { return sendJson(res, 404, { error: 'app.html not found' }); }
        }
        if (req.method === 'GET' && pathname === '/assets/logo.png') {
            if (!fs.existsSync(logoPath)) return sendJson(res, 404, { error: 'logo.png not found' });
            return send(res, 200, 'image/png', fs.readFileSync(logoPath));
        }
        if (req.method === 'GET' && pathname === '/api/poll') {
            let data = null;
            let fallback = null;
            try {
                data = await fetchLiveGeminiQuota(0);
            } catch (err) {
                if (err?.code === 'NO_PROCESS' && (await ensureCliServer())) {
                    try { data = await fetchLiveGeminiQuota(0); } catch (e2) { err = e2; }
                }
                if (!data) {
                    fallback = {
                        errorCode: err?.code || '',
                        error: err?.detail || err?.message || String(err),
                        windows: { weekly: { available: false }, fiveHour: { available: false } },
                    };
                }
            }
            let st = readState();
            if (data?.connected) {
                const blocked = Boolean(data.requiresPro);
                if (st.blocked !== blocked) { writeState({ blocked }); st = readState(); }
                if (!blocked && st.enabled && !popupLaunchedOnce) { popupLaunchedOnce = true; launchWidget(); }
                else if (blocked || !st.enabled) { popupLaunchedOnce = false; }
            }
            const popup = { enabled: st.enabled, pollIntervalSec: st.pollIntervalSec, bgOpacity: st.bgOpacity, lang: st.lang };
            const { accountKey, runningAgents: _, ...safeData } = data || fallback;
            if (data?.connected) {
                return sendJson(res, 200, { ...safeData, offlineHost: false, popup, history: getHistoryList(accountKey, { fallbackLatest: true }) });
            }
            return sendJson(res, 200, { ...safeData, connected: false, offlineHost: !(await isCliControlUp()), requiresPro: false, popup, history: getHistoryList(null, { fallbackLatest: true }) });
        }
        if (req.method === 'POST' && pathname === '/api/config') {
            try {
                const args = await readJsonBody(req);
                const cur = readState();
                const patch = {};
                if (typeof args?.enabled === 'boolean') patch.enabled = args.enabled;
                if (typeof args?.pollIntervalSec === 'number') patch.pollIntervalSec = args.pollIntervalSec;
                if (typeof args?.bgOpacity === 'number') patch.bgOpacity = args.bgOpacity;
                if (typeof args?.lang === 'string') patch.lang = args.lang;
                if (args?.forceRefresh === true) patch.refreshNonce = Date.now();
                const popup = writeState(patch);
                if (!popup.enabled) popupLaunchedOnce = false;
                else if (!cur.blocked && (!cur.enabled || !popupLaunchedOnce)) { popupLaunchedOnce = true; launchWidget(); }
                return sendJson(res, 200, { popup });
            } catch (err) {
                return sendJson(res, err?.status || 400, { error: err?.message || 'Bad request' });
            }
        }
        return sendJson(res, 404, { error: 'Not found' });
    });

    for (let port = DEFAULT_PORT; port <= MAX_PORT; port++) {
        try {
            boundPort = await listenOnPort(server, port);
            break;
        } catch (err) {
            if (err?.code !== 'EADDRINUSE') throw err;
            if (await probeExistingPlugin(port)) {
                upsertPluginRegistry(port);
                process.exit(0);
            }
        }
    }
    if (boundPort === null) throw new Error(`No available port in ${DEFAULT_PORT}-${MAX_PORT}`);
    upsertPluginRegistry(boundPort);
    const initSt = readState();
    if (initSt.enabled && !initSt.blocked && (await isCliControlUp())) {
        popupLaunchedOnce = true;
        launchWidget();
        void ensureCliServer();
    }

    const stop = async () => {
        await stopManagedCliServer();
        server.close(() => process.exit(0));
    };
    process.on('SIGTERM', stop);
    process.on('SIGINT', stop);
}

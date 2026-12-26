import fs from 'fs';
import os from 'os';
import path from 'path';

const STATE_FILE = path.join(os.homedir(), '.gemini', 'antigravity', 'vestormer-state.json');
const FALLBACK_HISTORY = path.join(os.homedir(), '.gemini', 'antigravity', 'History.json');
const SETTLE_MS = 6000;
const MAX_SESSIONS = 100;

const sleepSync = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const trackers = new Map();
let lastGoodStore = null;

const keyOf = (k) => (typeof k === 'string' && k.trim() ? k.trim() : 'default');

function isPidAlive(pid) {
    if (typeof pid !== 'number' || pid <= 0) return false;
    try {
        process.kill(pid, 0);
        return true;
    } catch (err) {
        return err?.code === 'EPERM';
    }
}

function withHistoryLock(filePath, fn) {
    const lockPath = `${filePath}.lock`;
    try { fs.mkdirSync(path.dirname(filePath), { recursive: true }); } catch { /* ignore */ }
    let fd = null;
    for (let i = 0; i < 25; i++) {
        try {
            fd = fs.openSync(lockPath, 'wx');
            break;
        } catch (err) {
            if (err?.code === 'EEXIST') {
                try {
                    if (Date.now() - fs.statSync(lockPath).mtimeMs > 5000) fs.unlinkSync(lockPath);
                } catch { /* ignore */ }
                if (i < 24) sleepSync(20);
            } else {
                break;
            }
        }
    }
    try {
        return fn();
    } finally {
        if (fd !== null) {
            try { fs.closeSync(fd); } catch { /* ignore */ }
            try { fs.unlinkSync(lockPath); } catch { /* ignore */ }
        }
    }
}

function getTracker(key, source = 'desktop') {
    const tk = `${key}|${source}`;
    let tr = trackers.get(tk);
    if (!tr) {
        tr = { idleSinceMs: null, idleEndAt: null, prevPct: null, activeAgents: new Map(), seenPrompts: new Set() };
        trackers.set(tk, tr);
    }
    return tr;
}

export function hasPendingRun(accountKey, source = 'desktop') {
    if (!accountKey) return false;
    const tr = trackers.get(`${keyOf(accountKey)}|${source}`);
    return Boolean(tr && (tr.activeAgents.size > 0 || tr.idleSinceMs != null));
}

export function resolveHistoryFilePath() {
    try {
        if (fs.existsSync(STATE_FILE)) {
            const st = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
            if (typeof st.historyFile === 'string' && st.historyFile.trim() && fs.existsSync(path.dirname(st.historyFile))) {
                return st.historyFile;
            }
        }
    } catch { /* fallback */ }
    return FALLBACK_HISTORY;
}

export function ensureHistoryFile() {
    const filePath = resolveHistoryFilePath();
    try {
        if (!fs.existsSync(filePath)) {
            fs.mkdirSync(path.dirname(filePath), { recursive: true });
            fs.writeFileSync(filePath, '{}', 'utf8');
        }
    } catch { /* ignore */ }
    return filePath;
}

function saveStore(filePath, store) {
    const tmp = `${filePath}.${process.pid}.tmp`;
    for (let i = 0; i < 3; i++) {
        try {
            fs.mkdirSync(path.dirname(filePath), { recursive: true });
            fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8');
            fs.renameSync(tmp, filePath);
            return;
        } catch {
            try { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); } catch { /* ignore */ }
            if (i < 2) sleepSync(25);
        }
    }
}

function readStore(filePath, migrateKey = null, strict = false) {
    if (!fs.existsSync(filePath)) return {};
    for (let i = 0; i < 3; i++) {
        try {
            const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
            if (Array.isArray(raw)) {
                if (!migrateKey) {
                    const legacy = { __legacy: raw };
                    lastGoodStore = legacy;
                    return legacy;
                }
                const migrated = raw.length ? { [migrateKey]: raw } : {};
                saveStore(filePath, migrated);
                lastGoodStore = migrated;
                return migrated;
            }
            const obj = raw && typeof raw === 'object' ? raw : {};
            lastGoodStore = obj;
            return obj;
        } catch {
            if (i < 2) sleepSync(25);
        }
    }
    return strict ? null : (lastGoodStore || {});
}

export function getHistoryList(accountKey, opts = {}) {
    const filePath = ensureHistoryFile();
    const key = typeof accountKey === 'string' && accountKey.trim() ? accountKey.trim() : null;
    const store = readStore(filePath, key);
    if (!key && Array.isArray(store.__legacy) && (store.__legacy.length > 0 || !opts?.fallbackLatest)) {
        return store.__legacy;
    }
    const direct = store[keyOf(key)];
    if (Array.isArray(direct) && direct.length > 0) return direct;
    if (!opts?.fallbackLatest) return Array.isArray(direct) ? direct : [];
    let best = [];
    let bestTs = -1;
    for (const arr of Object.values(store)) {
        if (!Array.isArray(arr) || arr.length === 0) continue;
        const raw = arr[0]?.endAt || arr[0]?.startAt;
        const ts = typeof raw === 'number' ? raw : (Date.parse(raw || '') || 0);
        if (ts > bestTs) {
            bestTs = ts;
            best = arr;
        }
    }
    return best;
}

function calcUsed(startPct, endPct) {
    if (typeof startPct !== 'number' || typeof endPct !== 'number') return 0;
    return endPct > startPct + 15 ? 0 : Number(Math.max(0, startPct - endPct).toFixed(2));
}

function sumRunsUsed(s) {
    if (!Array.isArray(s?.runs)) return 0;
    return Number(s.runs.reduce((acc, r) => acc + Math.max(0, Number(r?.usedWeekly) || 0), 0).toFixed(2));
}

function appendPrompts(run, agents, tr) {
    if (!Array.isArray(run.prompts)) run.prompts = [];
    let added = false;
    for (const ag of agents) {
        const p = typeof ag?.prompt === 'string' ? ag.prompt.trim() : '';
        if (!p) continue;
        const pKey = `${ag.id}:${ag.stepIdx ?? ''}:${p}`;
        if (tr.seenPrompts.has(pKey)) continue;
        tr.seenPrompts.add(pKey);
        if (!run.prompts.includes(p)) {
            run.prompts.push(p);
            added = true;
        }
    }
    return added;
}

function closeOpenRun(head, tr, endAt, endPct) {
    if (!Array.isArray(head?.runs)) return false;
    let closed = false;
    const hasPct = typeof endPct === 'number' && Number.isFinite(endPct);
    for (const run of head.runs) {
        if (run?.status !== 'consuming') continue;
        run.status = 'stopped';
        if (endAt) run.endAt = endAt;
        if (hasPct) {
            run.endWeekly = endPct;
            if (endPct > run.startWeekly) run.startWeekly = endPct;
            run.usedWeekly = calcUsed(run.startWeekly, endPct);
        }
        closed = true;
    }
    if (!closed) return false;
    tr.idleSinceMs = null;
    tr.idleEndAt = null;
    tr.activeAgents.clear();
    tr.seenPrompts.clear();
    return true;
}

function syncRuns(head, tk, weeklyPct, timeStr, runningAgents, fresherPct = null) {
    let tr = trackers.get(tk);
    if (!tr) {
        const sep = String(tk).lastIndexOf('|');
        tr = sep > 0 ? getTracker(tk.slice(0, sep), tk.slice(sep + 1)) : getTracker(tk);
    }
    const nowMs = Date.now();
    const agents = Array.isArray(runningAgents) ? runningAgents : [];
    let dirty = false;

    if (agents.length > 0) {
        const openRun = head.runs?.[0]?.status === 'consuming' ? head.runs[0] : null;
        const restartedAfterIdle = Boolean(openRun && tr.idleSinceMs != null);
        const instantNextCommand = Boolean(openRun && !tr.idleSinceMs && agents.some((ag) => {
            const prevStep = tr.activeAgents.get(ag.id);
            return prevStep != null && ag.stepIdx != null && ag.stepIdx > prevStep;
        }));

        if (restartedAfterIdle || instantNextCommand) {
            const closeAt = restartedAfterIdle ? tr.idleEndAt : timeStr;
            closeOpenRun(head, tr, closeAt, tr.prevPct ?? weeklyPct);
            dirty = true;
        }

        const currentOpen = head.runs?.[0]?.status === 'consuming' ? head.runs[0] : null;
        if (!currentOpen) {
            let startWeekly = tr.prevPct ?? weeklyPct;
            if (typeof fresherPct === 'number' && fresherPct < startWeekly && startWeekly - fresherPct <= 15) {
                startWeekly = fresherPct;
            }
            const newRun = {
                startAt: timeStr,
                endAt: timeStr,
                startWeekly,
                endWeekly: weeklyPct,
                usedWeekly: calcUsed(startWeekly, weeklyPct),
                status: 'consuming',
                prompts: [],
            };
            tr.idleSinceMs = null;
            tr.idleEndAt = null;
            tr.activeAgents.clear();
            tr.seenPrompts.clear();
            appendPrompts(newRun, agents, tr);
            for (const ag of agents) tr.activeAgents.set(ag.id, ag.stepIdx ?? null);
            if (!Array.isArray(head.runs)) head.runs = [];
            head.runs.unshift(newRun);
            dirty = true;
        } else {
            tr.idleSinceMs = null;
            tr.idleEndAt = null;
            currentOpen.endAt = timeStr;
            if (currentOpen.endWeekly !== weeklyPct) {
                currentOpen.endWeekly = weeklyPct;
                currentOpen.usedWeekly = calcUsed(currentOpen.startWeekly, weeklyPct);
                dirty = true;
            }
            if (appendPrompts(currentOpen, agents, tr)) dirty = true;
            for (const ag of agents) {
                const prev = tr.activeAgents.get(ag.id);
                if (prev == null || (ag.stepIdx != null && ag.stepIdx >= prev)) {
                    tr.activeAgents.set(ag.id, ag.stepIdx ?? null);
                }
            }
        }
    } else if (head.runs?.[0]?.status === 'consuming') {
        const openRun = head.runs[0];
        if (tr.idleSinceMs == null) {
            tr.idleSinceMs = nowMs;
            tr.idleEndAt = timeStr;
        }
        openRun.endAt = tr.idleEndAt;
        if (openRun.endWeekly !== weeklyPct) {
            openRun.endWeekly = weeklyPct;
            openRun.usedWeekly = calcUsed(openRun.startWeekly, weeklyPct);
            dirty = true;
        }
        if (nowMs - tr.idleSinceMs >= SETTLE_MS) {
            closeOpenRun(head, tr, tr.idleEndAt, weeklyPct);
            dirty = true;
        }
    }

    tr.prevPct = weeklyPct;
    return dirty;
}

export function recordWeeklyTick(accountKey, lsPid, weeklyPct, timeStr, runningAgents = [], source = 'desktop') {
    const filePath = ensureHistoryFile();
    const key = keyOf(accountKey);
    const tk = `${key}|${source}`;
    return withHistoryLock(filePath, () => {
        const store = readStore(filePath, key, true);
        if (store === null) return Array.isArray(lastGoodStore?.[key]) ? lastGoodStore[key] : [];
        const list = Array.isArray(store[key]) ? store[key] : [];
        if (typeof weeklyPct !== 'number' || !Number.isFinite(weeklyPct)) return list;

        const tr = getTracker(key, source);
        const hadUsage = list.some((s) => (s.startWeekly ?? 100) < 99.5 || (s.endWeekly ?? 100) < 99.5);
        if (weeklyPct >= 100 && (list.length > 1 || hadUsage)) {
            tr.idleSinceMs = null;
            tr.idleEndAt = null;
            tr.activeAgents.clear();
            tr.seenPrompts.clear();
            tr.prevPct = 100;
            store[key] = [{
                lsPid: lsPid ?? null,
                source,
                startAt: timeStr,
                endAt: timeStr,
                startWeekly: 100,
                endWeekly: 100,
                usedWeekly: 0,
                active: true,
            }];
            saveStore(filePath, store);
            return store[key];
        }

        let dirty = false;
        for (const s of list) {
            if (!s.active || (s.source || 'desktop') === source) continue;
            if (s.lsPid != null && !isPidAlive(s.lsPid)) {
                if (Array.isArray(s.runs)) {
                    const hasPct = typeof s.endWeekly === 'number' && Number.isFinite(s.endWeekly);
                    for (const r of s.runs) {
                        if (r?.status !== 'consuming') continue;
                        r.status = 'stopped';
                        r.endAt = s.endAt || timeStr;
                        if (hasPct) {
                            r.endWeekly = s.endWeekly;
                            if (s.endWeekly > r.startWeekly) r.startWeekly = s.endWeekly;
                            r.usedWeekly = calcUsed(r.startWeekly, s.endWeekly);
                        }
                    }
                }
                s.usedWeekly = sumRunsUsed(s);
                s.active = false;
                dirty = true;
            }
        }

        let head = null;
        if (source === 'cli') {
            const cliActive = list.filter((s) => s.active && (s.source || 'desktop') === 'cli');
            if (cliActive.length > 0) {
                head = cliActive.find((s) => Array.isArray(s.runs) && s.runs.length > 0 && (lsPid == null || s.lsPid === lsPid))
                    || cliActive.find((s) => lsPid != null && s.lsPid === lsPid)
                    || cliActive.find((s) => Array.isArray(s.runs) && s.runs.length > 0)
                    || cliActive.find((s) => s.lsPid != null && isPidAlive(s.lsPid))
                    || cliActive[0];
                for (let i = list.length - 1; i >= 0; i--) {
                    const s = list[i];
                    if (s === head || !s.active || (s.source || 'desktop') !== 'cli') continue;
                    const noUsage = !(s.runs?.length) && !(s.usedWeekly > 0) && Math.abs((s.endWeekly ?? 0) - (s.startWeekly ?? 0)) < 0.01;
                    if (noUsage) {
                        list.splice(i, 1);
                    } else {
                        closeOpenRun(s, tr, s.endAt || timeStr, s.endWeekly);
                        s.active = false;
                        s.usedWeekly = sumRunsUsed(s);
                    }
                    dirty = true;
                }
            }
        } else {
            head = list.find((s) => s.active && (s.source || 'desktop') === source && (lsPid == null || s.lsPid == null || s.lsPid === lsPid)) || null;
        }
        if (head) {
            if (head.source !== source) {
                head.source = source;
                dirty = true;
            }
            if (lsPid != null && (head.lsPid == null || (source === 'cli' && head.lsPid !== lsPid))) {
                head.lsPid = lsPid;
                dirty = true;
            }
            const prevEndAt = head.endAt || '';
            if (head.endWeekly !== weeklyPct || !head.endAt) {
                head.endWeekly = weeklyPct;
                head.endAt = timeStr;
                delete head.reset;
                dirty = true;
            }
            let fresherPct = null;
            for (const s of list) {
                if (s !== head && s.active && s.endAt && s.endAt > prevEndAt && typeof s.endWeekly === 'number') {
                    if (fresherPct === null || s.endWeekly < fresherPct) fresherPct = s.endWeekly;
                }
            }
            if (syncRuns(head, tk, weeklyPct, timeStr, runningAgents, fresherPct)) dirty = true;
            const nextUsed = sumRunsUsed(head);
            if (head.usedWeekly !== nextUsed) {
                head.usedWeekly = nextUsed;
                dirty = true;
            }
            store[key] = list;
            if (dirty) saveStore(filePath, store);
            return store[key];
        }

        for (const s of list) {
            if (s.active && (s.source || 'desktop') === source && (s.lsPid == null || !isPidAlive(s.lsPid))) {
                closeOpenRun(s, tr, timeStr, s.endWeekly);
                s.active = false;
                s.usedWeekly = sumRunsUsed(s);
            }
        }
        const newSession = {
            lsPid: lsPid ?? null,
            source,
            startAt: timeStr,
            endAt: timeStr,
            startWeekly: weeklyPct,
            endWeekly: weeklyPct,
            usedWeekly: 0,
            active: true,
        };
        tr.prevPct = weeklyPct;
        syncRuns(newSession, tk, weeklyPct, timeStr, runningAgents);
        newSession.usedWeekly = sumRunsUsed(newSession);
        list.unshift(newSession);
        for (let i = list.length - 1; i >= 0 && list.length > MAX_SESSIONS; i--) {
            if (!list[i]?.active) list.splice(i, 1);
        }
        store[key] = list;
        saveStore(filePath, store);
        return store[key];
    });
}

export function finalizeActiveSession(accountKey, lsPid, latestPct, timeStr, source = 'desktop', { callerPid = null } = {}) {
    if (!accountKey) return [];
    const filePath = ensureHistoryFile();
    const key = keyOf(accountKey);
    return withHistoryLock(filePath, () => {
        const store = readStore(filePath, key, true);
        if (store === null) return Array.isArray(lastGoodStore?.[key]) ? lastGoodStore[key] : [];
        const list = Array.isArray(store[key]) ? store[key] : [];
        const head = list.find((s) => s.active && (s.source || 'desktop') === source && (lsPid == null || s.lsPid == null || s.lsPid === lsPid))
            || list.find((s) => s.active && (s.source || 'desktop') === source);
        if (!head) return list;
        if (head.lsPid != null && lsPid != null && head.lsPid !== lsPid && isPidAlive(head.lsPid)) return list;
        if (source === 'cli' && head.lsPid != null && callerPid != null && head.lsPid !== callerPid && isPidAlive(head.lsPid)) return list;

        const tr = getTracker(key, source);
        const pct = typeof latestPct === 'number' && Number.isFinite(latestPct) ? latestPct : head.endWeekly;
        closeOpenRun(head, tr, tr.idleEndAt || timeStr, pct);

        head.active = false;
        head.endAt = timeStr;
        if (typeof latestPct === 'number' && Number.isFinite(latestPct)) {
            head.endWeekly = latestPct;
            delete head.reset;
        }
        head.usedWeekly = sumRunsUsed(head);
        store[key] = list;
        saveStore(filePath, store);
        return store[key];
    });
}

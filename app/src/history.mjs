import fs from 'fs';
import os from 'os';
import path from 'path';

const STATE_FILE = path.join(os.homedir(), '.gemini', 'antigravity', 'vestormer-state.json');
const FALLBACK_HISTORY = path.join(os.homedir(), '.gemini', 'antigravity', 'History.json');
const MAX_ENTRIES = 100;
const MAX_RUNS = 100;
const SETTLE_MS = 6000;

const trackers = new Map();

const keyOf = (k) => (typeof k === 'string' && k.trim() ? k.trim() : 'default');

function getTracker(key) {
    let tr = trackers.get(key);
    if (!tr) {
        tr = { idleSinceMs: null, idleEndAt: null, prevPct: null, activeAgents: new Map(), seenPrompts: new Set() };
        trackers.set(key, tr);
    }
    return tr;
}

export function hasPendingRun(accountKey) {
    if (!accountKey) return false;
    const tr = trackers.get(keyOf(accountKey));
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
    try {
        fs.mkdirSync(path.dirname(filePath), { recursive: true });
        fs.writeFileSync(filePath, JSON.stringify(store, null, 2), 'utf8');
    } catch { /* ignore */ }
}

function readStore(filePath, migrateKey = null) {
    try {
        const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        if (Array.isArray(raw)) {
            if (!migrateKey) return { __legacy: raw };
            const migrated = raw.length ? { [migrateKey]: raw.slice(0, MAX_ENTRIES) } : {};
            saveStore(filePath, migrated);
            return migrated;
        }
        return raw && typeof raw === 'object' ? raw : {};
    } catch {
        return {};
    }
}

export function getHistoryList(accountKey) {
    const filePath = ensureHistoryFile();
    const key = typeof accountKey === 'string' && accountKey.trim() ? accountKey.trim() : null;
    const store = readStore(filePath, key);
    if (!key && Array.isArray(store.__legacy)) return store.__legacy;
    return Array.isArray(store[keyOf(key)]) ? store[keyOf(key)] : [];
}

function calcUsed(startPct, endPct) {
    if (typeof startPct !== 'number' || typeof endPct !== 'number') return 0;
    return endPct > startPct + 15 ? 0 : Number(Math.max(0, startPct - endPct).toFixed(2));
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
    const run = head?.runs?.[0];
    if (!run || run.status !== 'consuming') return false;
    run.status = 'stopped';
    if (endAt) run.endAt = endAt;
    if (typeof endPct === 'number' && Number.isFinite(endPct)) {
        run.endWeekly = endPct;
        if (endPct > run.startWeekly) run.startWeekly = endPct;
        run.usedWeekly = calcUsed(run.startWeekly, endPct);
    }
    tr.idleSinceMs = null;
    tr.idleEndAt = null;
    tr.activeAgents.clear();
    tr.seenPrompts.clear();
    return true;
}

function syncRuns(head, key, weeklyPct, timeStr, runningAgents) {
    const tr = getTracker(key);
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
            const startWeekly = tr.prevPct ?? weeklyPct;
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
            if (head.runs.length > MAX_RUNS) head.runs.length = MAX_RUNS;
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

export function recordWeeklyTick(accountKey, lsPid, weeklyPct, timeStr, runningAgents = []) {
    const filePath = ensureHistoryFile();
    const key = keyOf(accountKey);
    const store = readStore(filePath, key);
    const list = Array.isArray(store[key]) ? store[key] : [];
    if (typeof weeklyPct !== 'number' || !Number.isFinite(weeklyPct)) return list;

    const tr = getTracker(key);
    const hadUsage = list.some((s) => (s.startWeekly ?? 100) < 99.5 || (s.endWeekly ?? 100) < 99.5);
    if (weeklyPct >= 100 && (list.length > 1 || hadUsage)) {
        tr.idleSinceMs = null;
        tr.idleEndAt = null;
        tr.activeAgents.clear();
        tr.seenPrompts.clear();
        tr.prevPct = 100;
        store[key] = [{
            lsPid: lsPid ?? null,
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

    const head = list[0];
    if (head && head.active && (lsPid == null || head.lsPid === lsPid)) {
        let dirty = false;
        if (head.endWeekly !== weeklyPct || !head.endAt) {
            head.endWeekly = weeklyPct;
            head.endAt = timeStr;
            delete head.reset;
            head.usedWeekly = calcUsed(head.startWeekly, weeklyPct);
            dirty = true;
        }
        if (syncRuns(head, key, weeklyPct, timeStr, runningAgents)) dirty = true;
        store[key] = list.slice(0, MAX_ENTRIES);
        if (dirty) saveStore(filePath, store);
        return store[key];
    }

    if (head?.active) {
        closeOpenRun(head, tr, timeStr, head.endWeekly);
        head.active = false;
    }
    const newSession = {
        lsPid: lsPid ?? null,
        startAt: timeStr,
        endAt: timeStr,
        startWeekly: weeklyPct,
        endWeekly: weeklyPct,
        usedWeekly: 0,
        active: true,
    };
    tr.prevPct = weeklyPct;
    syncRuns(newSession, key, weeklyPct, timeStr, runningAgents);
    list.unshift(newSession);
    store[key] = list.slice(0, MAX_ENTRIES);
    saveStore(filePath, store);
    return store[key];
}

export function finalizeActiveSession(accountKey, lsPid, latestPct, timeStr) {
    if (!accountKey) return [];
    const filePath = ensureHistoryFile();
    const key = keyOf(accountKey);
    const store = readStore(filePath, key);
    const list = Array.isArray(store[key]) ? store[key] : [];
    const head = list[0];
    if (!head || !head.active) return list;
    if (lsPid != null && head.lsPid != null && head.lsPid !== lsPid) return list;

    const tr = getTracker(key);
    const pct = typeof latestPct === 'number' && Number.isFinite(latestPct) ? latestPct : head.endWeekly;
    closeOpenRun(head, tr, tr.idleEndAt || timeStr, pct);

    head.active = false;
    head.endAt = timeStr;
    if (typeof latestPct === 'number' && Number.isFinite(latestPct)) {
        head.endWeekly = latestPct;
        delete head.reset;
        head.usedWeekly = calcUsed(head.startWeekly, latestPct);
    }
    store[key] = list.slice(0, MAX_ENTRIES);
    saveStore(filePath, store);
    return store[key];
}

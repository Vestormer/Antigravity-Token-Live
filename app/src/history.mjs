import fs from 'fs';
import os from 'os';
import path from 'path';

const STATE_FILE = path.join(os.homedir(), '.gemini', 'antigravity', 'vestormer-state.json');
const FALLBACK_HISTORY = path.join(os.homedir(), '.gemini', 'antigravity', 'History.json');
const MAX_ENTRIES = 100;

const keyOf = (k) => (typeof k === 'string' && k.trim() ? k.trim() : 'default');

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

export function recordWeeklyTick(accountKey, lsPid, weeklyPct, timeStr) {
    const filePath = ensureHistoryFile();
    const key = keyOf(accountKey);
    const store = readStore(filePath, key);
    const list = Array.isArray(store[key]) ? store[key] : [];
    if (typeof weeklyPct !== 'number' || !Number.isFinite(weeklyPct)) return list;

    const hadUsage = list.some((s) => (s.startWeekly ?? 100) < 99.5 || (s.endWeekly ?? 100) < 99.5);
    if (weeklyPct >= 100 && (list.length > 1 || hadUsage)) {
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
        if (head.endWeekly === weeklyPct && head.endAt) return list;
        head.endWeekly = weeklyPct;
        head.endAt = timeStr;
        delete head.reset;
        head.usedWeekly = calcUsed(head.startWeekly, weeklyPct);
        store[key] = list.slice(0, MAX_ENTRIES);
        saveStore(filePath, store);
        return store[key];
    }

    if (head?.active) head.active = false;
    list.unshift({
        lsPid: lsPid ?? null,
        startAt: timeStr,
        endAt: timeStr,
        startWeekly: weeklyPct,
        endWeekly: weeklyPct,
        usedWeekly: 0,
        active: true,
    });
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

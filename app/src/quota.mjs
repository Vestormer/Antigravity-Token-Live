import crypto from 'crypto';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';

let cachedEndpoint = null;

function hashAccount(email) {
    const clean = typeof email === 'string' ? email.trim().toLowerCase() : '';
    return clean ? crypto.createHash('sha256').update(clean).digest('hex').slice(0, 12) : null;
}

function isPidAlive(pid) {
    if (typeof pid !== 'number' || pid <= 0) return false;
    try {
        process.kill(pid, 0);
        return true;
    } catch (err) {
        return err?.code === 'EPERM';
    }
}

async function discoverEndpoints() {
    const list = cachedEndpoint ? [cachedEndpoint] : [];
    const daemonDir = path.join(os.homedir(), '.gemini', 'antigravity', 'daemon');
    try {
        const files = (await fs.readdir(daemonDir)).filter((f) => /^hub_.*\.json$/i.test(f));
        const metas = await Promise.all(files.map(async (name) => {
            const full = path.join(daemonDir, name);
            try {
                const [st, raw] = await Promise.all([fs.stat(full), fs.readFile(full, 'utf8')]);
                const data = JSON.parse(raw);
                return data?.httpPort && data?.csrfToken
                    ? { address: `127.0.0.1:${data.httpPort}`, csrfToken: data.csrfToken, pid: data.pid || null, alive: isPidAlive(data.pid), mtime: st.mtimeMs }
                    : null;
            } catch {
                return null;
            }
        }));
        const valid = metas.filter(Boolean).sort((a, b) => b.mtime - a.mtime);
        list.push(...valid.filter((x) => x.alive), ...valid.filter((x) => !x.alive).slice(0, 2));
    } catch { /* ignore */ }

    const seen = new Set();
    return list.filter((ep) => {
        const key = `${ep.address}|${ep.csrfToken}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });
}

function formatDuration(ms) {
    if (!Number.isFinite(ms) || ms <= 0) return 'Đang làm mới...';
    const sec = Math.floor(ms / 1000);
    const d = Math.floor(sec / 86400);
    const h = Math.floor((sec % 86400) / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    if (d > 0) return `${d}d ${h}h ${m}m`;
    if (h > 0) return `${h}h ${m}m ${s}s`;
    if (m > 0) return `${m}m ${s}s`;
    return `${s}s`;
}

function formatLocalTime(date) {
    const p = (n) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())} ${p(date.getHours())}:${p(date.getMinutes())}:${p(date.getSeconds())}`;
}

function getStatus(pct) {
    if (pct <= 0) return 'depleted';
    if (pct <= 10) return 'critical';
    if (pct <= 30) return 'warning';
    if (pct <= 60) return 'medium';
    return 'healthy';
}

function toWindow(bucket, now) {
    if (typeof bucket?.remainingFraction !== 'number') return null;
    const pct = Number((Math.max(0, Math.min(1, bucket.remainingFraction)) * 100).toFixed(2));
    const resetDate = bucket.resetTime ? new Date(bucket.resetTime) : null;
    const validReset = resetDate && !Number.isNaN(resetDate.getTime()) && resetDate.getTime() > now;
    return {
        available: true,
        remainingPercentage: pct,
        usedPercentage: Number((100 - pct).toFixed(2)),
        status: getStatus(pct),
        description: typeof bucket.description === 'string' ? bucket.description : '',
        resetTimeIso: resetDate && !Number.isNaN(resetDate.getTime()) ? resetDate.toISOString() : '',
        resetTimeLocal: resetDate && !Number.isNaN(resetDate.getTime()) ? formatLocalTime(resetDate) : 'N/A',
        timeUntilResetFormatted: validReset ? formatDuration(resetDate.getTime() - now) : 'N/A',
    };
}

export async function fetchLiveGeminiQuota() {
    const now = Date.now();
    const endpoints = await discoverEndpoints();
    if (!endpoints.length) {
        const err = new Error('Antigravity process not found.');
        err.code = 'NO_PROCESS';
        throw err;
    }

    let summary = null;
    let accountKey = null;
    let lastErr = null;
    for (const ep of endpoints) {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 5000);
        try {
            const hdr = { 'Content-Type': 'application/json', 'x-codeium-csrf-token': ep.csrfToken };
            const [res, statusData] = await Promise.all([
                fetch(`http://${ep.address}/exa.language_server_pb.LanguageServerService/RetrieveUserQuotaSummary`, {
                    method: 'POST', headers: hdr, body: '{"forceRefresh":true}', signal: ctrl.signal,
                }),
                fetch(`http://${ep.address}/exa.language_server_pb.LanguageServerService/GetUserStatus`, {
                    method: 'POST', headers: hdr,
                    body: '{"metadata":{"ideName":"antigravity","extensionName":"antigravity","locale":"en"}}',
                    signal: ctrl.signal,
                }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
            ]);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            summary = await res.json();
            accountKey = hashAccount(statusData?.userStatus?.email);
            cachedEndpoint = ep;
            break;
        } catch (err) {
            lastErr = err;
            if (cachedEndpoint?.address === ep.address) cachedEndpoint = null;
        } finally {
            clearTimeout(timer);
        }
    }

    if (!summary) {
        const err = new Error(`Local connection failed: ${lastErr?.message || 'unknown'}`);
        err.code = 'CONNECT_FAILED';
        err.detail = lastErr?.message || 'unknown';
        throw err;
    }

    let weekly = null;
    let fiveHour = null;
    for (const g of summary?.response?.groups || []) {
        const name = `${g?.displayName || ''} ${g?.name || ''}`.toLowerCase();
        if (/claude|gpt|openai|anthropic|\b3p\b/.test(name) || !/gemini|google/.test(name)) continue;
        for (const b of g?.buckets || []) {
            const id = String(b?.bucketId || '').toLowerCase();
            if (id.includes('argon')) continue;
            if ((id.includes('weekly') || b?.window === 'weekly') && !weekly) weekly = toWindow(b, now);
            if ((id.includes('5h') || b?.window === '5h') && !fiveHour) fiveHour = toWindow(b, now);
        }
    }

    return {
        connected: true,
        lsPid: cachedEndpoint?.pid || null,
        accountKey,
        requiresPro: !(weekly?.available && fiveHour?.available),
        fetchedAtLocal: formatLocalTime(new Date(now)),
        windows: {
            weekly: weekly || { available: false },
            fiveHour: fiveHour || { available: false },
        },
    };
}

import crypto from 'crypto';
import fs from 'fs/promises';
import net from 'net';
import os from 'os';
import path from 'path';

let cachedEndpoint = null;
let lockedPid = null;
const promptCache = new Map();
const CHUNK_BYTES = 65536;
const MAX_BACK_BYTES = 524288;

function clipWords(text, max = 6) {
    const clean = String(text || '').replace(/@\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!clean) return '';
    const words = clean.split(' ');
    return words.length > max ? `${words.slice(0, max).join(' ')}...` : clean;
}

function parseUserInputFromTail(tail) {
    const lines = tail.split('\n');
    for (let i = lines.length - 1; i >= 0; i--) {
        const line = lines[i].trim();
        if (!line || !line.includes('"USER_INPUT"')) continue;
        try {
            const row = JSON.parse(line);
            if (row?.type !== 'USER_INPUT' || typeof row.content !== 'string') continue;
            const stepIdx = typeof row.step_index === 'number' ? row.step_index : null;
            const reqMatch = row.content.match(/<USER_REQUEST>\s*([\s\S]*?)(?:<\/USER_REQUEST>|$)/);
            const rawReq = reqMatch ? reqMatch[1] : row.content;
            const prompt = clipWords(rawReq, 6) || (/uploaded \d+ image/i.test(row.content) ? '__IMG__' : '');
            return { stepIdx, prompt };
        } catch { /* ignore partial first line */ }
    }
    return null;
}

async function readLatestPrompt(convId, fallbackTitle) {
    const base = path.join(os.homedir(), '.gemini');
    let tPath = null;
    for (const dir of ['antigravity', 'antigravity-cli', 'antigravity-ide']) {
        const candidate = path.join(base, dir, 'brain', convId, '.system_generated', 'logs', 'transcript.jsonl');
        try { await fs.access(candidate); tPath = candidate; break; } catch { /* next */ }
    }
    if (!tPath) return { stepIdx: null, prompt: clipWords(fallbackTitle, 6) };
    try {
        const st = await fs.stat(tPath);
        const cached = promptCache.get(convId);
        if (cached && cached.mtimeMs === st.mtimeMs && cached.size === st.size) {
            return { stepIdx: cached.stepIdx, prompt: cached.prompt };
        }
        const maxSpan = cached?.prompt ? CHUNK_BYTES : Math.min(st.size, MAX_BACK_BYTES);
        const fh = await fs.open(tPath, 'r');
        let found = null;
        try {
            let offset = st.size;
            let carry = '';
            let scanned = 0;
            while (offset > 0 && scanned < maxSpan && !found) {
                const len = Math.min(CHUNK_BYTES, offset);
                offset -= len;
                scanned += len;
                const buf = Buffer.allocUnsafe(len);
                await fh.read(buf, 0, len, offset);
                const chunk = buf.toString('utf8') + carry;
                found = parseUserInputFromTail(chunk);
                const nl = chunk.indexOf('\n');
                carry = nl >= 0 ? chunk.slice(0, nl) : chunk;
            }
        } finally {
            await fh.close();
        }
        const result = found && (found.prompt || found.stepIdx != null)
            ? { stepIdx: found.stepIdx, prompt: found.prompt || clipWords(fallbackTitle, 6) }
            : (cached?.prompt ? { stepIdx: cached.stepIdx, prompt: cached.prompt } : { stepIdx: null, prompt: clipWords(fallbackTitle, 6) });
        promptCache.set(convId, { mtimeMs: st.mtimeMs, size: st.size, ...result });
        return result;
    } catch {
        return { stepIdx: null, prompt: clipWords(fallbackTitle, 6) };
    }
}

async function fetchRunningAgents(ep, signal) {
    try {
        const res = await fetch(`http://${ep.address}/product.v1.ConversationService/ListConversations`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Connect-Protocol-Version': '1',
                'x-antigravity-csrf-token': ep.csrfToken,
            },
            body: '{"pageSize":20,"includeArchived":false}',
            signal,
        });
        if (!res.ok) return [];
        const data = await res.json();
        const active = (data?.conversations || []).filter(
            (c) => c?.state?.runState === 'RUN_STATE_RUNNING' || c?.state?.runState === 'RUN_STATE_CANCELLING',
        );
        return Promise.all(active.map(async (c) => {
            const info = await readLatestPrompt(c.id, c?.annotations?.title || c?.state?.summary || '');
            return { id: c.id, stepIdx: info.stepIdx, prompt: info.prompt };
        }));
    } catch {
        return [];
    }
}

function hashAccount(email) {
    const clean = typeof email === 'string' ? email.trim().toLowerCase() : '';
    return clean ? crypto.createHash('sha256').update(clean).digest('hex').slice(0, 12) : null;
}

const LOOPBACK = ['127', '0', '0', '1'].join('.');

function isLocalPortOpen(port, timeoutMs = 250) {
    return new Promise((resolve) => {
        const sock = net.connect({ host: LOOPBACK, port, timeout: timeoutMs }, () => { sock.destroy(); resolve(true); });
        sock.on('timeout', () => { sock.destroy(); resolve(false); });
        sock.on('error', () => resolve(false));
    });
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

const HUB_DAEMON_ROOT = { dir: path.join(os.homedir(), '.gemini', 'antigravity', 'daemon'), re: /^hub_.*\.json$/i, tag: 'hub' };
const CLI_DAEMON_ROOT = { dir: path.join(os.homedir(), '.gemini', 'antigravity-cli', 'daemon'), re: /^(cli_|hub_).*\.json$/i, tag: 'cli' };

function rootsForSource(appSource) {
    if (appSource === 'cli') return [CLI_DAEMON_ROOT];
    if (appSource === 'desktop' || appSource === 'ide') return [HUB_DAEMON_ROOT];
    return [HUB_DAEMON_ROOT, CLI_DAEMON_ROOT];
}

export async function discoverEndpoints(preferredPid = process.ppid, appSource = null) {
    if (lockedPid && !isPidAlive(lockedPid)) lockedPid = null;
    if (cachedEndpoint && !isPidAlive(cachedEndpoint.pid)) cachedEndpoint = null;
    const roots = rootsForSource(appSource);
    const allowedTags = new Set(roots.map((r) => r.tag));
    const cacheOk = cachedEndpoint && allowedTags.has(cachedEndpoint.tag) && isPidAlive(cachedEndpoint.pid);
    let list = [];
    try {
        const metas = (await Promise.all(roots.map(async ({ dir, re, tag }) => {
            let files = [];
            try { files = (await fs.readdir(dir)).filter((f) => re.test(f)); } catch { return []; }
            return Promise.all(files.map(async (name) => {
                const full = path.join(dir, name);
                try {
                    const [st, raw] = await Promise.all([fs.stat(full), fs.readFile(full, 'utf8')]);
                    const data = JSON.parse(raw);
                    return data?.httpPort && data?.csrfToken
                        ? { address: `${LOOPBACK}:${data.httpPort}`, httpPort: Number(data.httpPort), csrfToken: data.csrfToken, pid: data.pid || null, alive: isPidAlive(data.pid), mtime: st.mtimeMs, tag, isCliFile: /^cli_/i.test(name) }
                        : null;
                } catch {
                    return null;
                }
            }));
        }))).flat();
        const aliveMetas = metas.filter((x) => x && x.alive && x.httpPort > 0);
        const openFlags = await Promise.all(aliveMetas.map((x) => isLocalPortOpen(x.httpPort)));
        const valid = aliveMetas
            .filter((_, idx) => openFlags[idx])
            .sort((a, b) => (appSource === 'cli' ? Number(Boolean(b.isCliFile)) - Number(Boolean(a.isCliFile)) : 0) || (b.mtime - a.mtime));
        const own = appSource === 'cli' ? [] : valid.filter((x) => preferredPid > 0 && x.pid === preferredPid);
        if (own.length > 0) lockedPid = preferredPid;
        if (lockedPid && lockedPid === preferredPid) {
            if (cacheOk && cachedEndpoint.pid === preferredPid) list.push(cachedEndpoint);
            list.push(...own);
        } else {
            const others = valid.filter((x) => appSource === 'cli' || !preferredPid || x.pid !== preferredPid);
            if (cacheOk && (!own.length || cachedEndpoint.pid === preferredPid)) list.push(cachedEndpoint);
            list.push(...own, ...others);
        }
    } catch {
        if (cacheOk && (!lockedPid || cachedEndpoint.pid === lockedPid)) list = [cachedEndpoint];
    }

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

export async function mergeRunningAgents(endpoints, signal) {
    const lists = await Promise.all(endpoints.slice(0, 4).map((ep) => fetchRunningAgents(ep, signal)));
    const byId = new Map();
    for (const ag of lists.flat()) {
        const prev = byId.get(ag.id);
        if (!prev || (ag.stepIdx ?? -1) > (prev.stepIdx ?? -1) || (!prev.prompt && ag.prompt)) {
            byId.set(ag.id, ag);
        }
    }
    return [...byId.values()];
}

export async function fetchLiveGeminiQuota(preferredPid = process.ppid, appSource = null, { forceRefresh = true } = {}) {
    const now = Date.now();
    const endpoints = await discoverEndpoints(preferredPid, appSource);
    if (!endpoints.length) {
        const err = new Error('Antigravity process not found.');
        err.code = 'NO_PROCESS';
        throw err;
    }

    let summary = null;
    let accountKey = null;
    let runningAgents = [];
    let lastErr = null;
    for (const ep of endpoints) {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 5000);
        try {
            const hdr = { 'Content-Type': 'application/json', 'x-codeium-csrf-token': ep.csrfToken };
            const [res, statusData, agents] = await Promise.all([
                fetch(`http://${ep.address}/exa.language_server_pb.LanguageServerService/RetrieveUserQuotaSummary`, {
                    method: 'POST', headers: hdr, body: JSON.stringify({ forceRefresh }), signal: ctrl.signal,
                }),
                fetch(`http://${ep.address}/exa.language_server_pb.LanguageServerService/GetUserStatus`, {
                    method: 'POST', headers: hdr,
                    body: '{"metadata":{"ideName":"antigravity","extensionName":"antigravity","locale":"en"}}',
                    signal: ctrl.signal,
                }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
                appSource === 'cli' ? mergeRunningAgents(endpoints, ctrl.signal) : fetchRunningAgents(ep, ctrl.signal),
            ]);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            summary = await res.json();
            accountKey = hashAccount(statusData?.userStatus?.email);
            runningAgents = Array.isArray(agents) ? agents : [];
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

    const lsPid = (appSource === 'cli' ? endpoints.find((x) => x.isCliFile && x.pid)?.pid : null) || cachedEndpoint?.pid || null;
    return {
        connected: true,
        lsPid,
        accountKey,
        runningAgents,
        requiresPro: !(weekly?.available && fiveHour?.available),
        fetchedAtLocal: formatLocalTime(new Date(now)),
        windows: {
            weekly: weekly || { available: false },
            fiveHour: fiveHour || { available: false },
        },
    };
}

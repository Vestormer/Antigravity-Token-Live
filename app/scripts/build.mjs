import esbuild from 'esbuild';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = path.join(rootDir, 'src');
const pluginDir = path.join(rootDir, 'plugin');
const { version } = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
const define = { __APP_VERSION__: JSON.stringify(version) };

fs.mkdirSync(path.join(pluginDir, 'server'), { recursive: true });
fs.mkdirSync(path.join(pluginDir, 'assets'), { recursive: true });

// 1. Bundle MCP Server (tự chứa 1 file, không cần node_modules khi cài đặt)
await esbuild.build({
    entryPoints: [path.join(srcDir, 'server.mjs')],
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node20',
    define,
    outfile: path.join(pluginDir, 'server', 'index.mjs'),
    banner: {
        js: "import { createRequire as __createRequire } from 'module'; const require = __createRequire(import.meta.url);",
    },
});

// 2. Bundle Client JS & nhúng vào app.html
const clientOut = await esbuild.build({
    entryPoints: [path.join(srcDir, 'client.js')],
    bundle: true,
    platform: 'browser',
    format: 'esm',
    target: 'es2022',
    define,
    minify: true,
    write: false,
});

const htmlTemplate = fs.readFileSync(path.join(srcDir, 'app.html'), 'utf8');
const bundledHtml = htmlTemplate.replace('/*__CLIENT_BUNDLE__*/', () => clientOut.outputFiles[0].text);
fs.writeFileSync(path.join(pluginDir, 'server', 'app.html'), bundledHtml, 'utf8');

// 3. Manifest & Config
fs.writeFileSync(path.join(pluginDir, 'plugin.json'), JSON.stringify({
    name: 'vestormer',
    displayName: 'Antigravity Token Live',
    version,
    author: 'Vestormer',
    description: 'Theo dõi hạn mức Gemini (Weekly & 5-Hour Limit) theo thời gian thực với bảng Side Pane và Popup nổi Always-on-Top.',
    logo: 'assets/logo.png',
    suggestedPrompts: [
        'Mở bảng theo dõi Antigravity Token Live',
        'Kiểm tra hạn mức Gemini tuần và 5 giờ hiện tại',
    ],
}, null, 2), 'utf8');

fs.writeFileSync(path.join(pluginDir, 'mcp_config.json'), JSON.stringify({
    mcpServers: {
        monitor: {
            command: 'node',
            args: ['${PLUGIN_ROOT}/server/index.mjs'],
        },
    },
}, null, 2), 'utf8');

const widgetPs1 = path.join(pluginDir, 'widget', 'widget.ps1');
if (fs.existsSync(widgetPs1)) {
    const buf = fs.readFileSync(widgetPs1);
    if (buf[0] !== 0xEF || buf[1] !== 0xBB || buf[2] !== 0xBF) {
        fs.writeFileSync(widgetPs1, Buffer.concat([Buffer.from([0xEF, 0xBB, 0xBF]), buf]));
    }
}

console.log('Built Vestormer plugin ->', pluginDir);

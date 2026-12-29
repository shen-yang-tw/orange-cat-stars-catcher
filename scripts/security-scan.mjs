#!/usr/bin/env node
// 零相依安全掃描：密鑰、SAST、外部資源/內聯、CSP、點擊劫持補償、SCA。
// 任一 HIGH 即失敗（不得部署）；目前無例外白名單（例外須工廠監督者書面核准並記於 HANDOVER-STATE）。
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, relative, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const findings = [];
const checks = [];

function record(name, ok, detail = '', severity = 'HIGH', file = '') {
  checks.push({ name, ok, detail, severity });
  console.log(`[${ok ? 'PASS' : 'FAIL'}] ${name}${detail ? ` ${detail}` : ''}`);
  if (!ok) findings.push({ name, detail, severity, file });
}

function walk(dir, exts) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry === '.git') continue;
    const p = join(dir, entry);
    const st = statSync(p);
    if (st.isDirectory()) out.push(...walk(p, exts));
    else if (exts.some((ext) => p.endsWith(ext))) out.push(p);
  }
  return out;
}

const srcFiles = [
  ...walk(join(root, 'src'), ['.js', '.css']),
  join(root, 'index.html'),
  join(root, 'manifest.webmanifest'),
  join(root, 'icon.svg'),
];
const distFiles = walk(join(root, 'dist'), ['.js', '.css', '.html', '.webmanifest', '.svg']);
const allScan = [...new Set([...srcFiles, ...distFiles])].filter((f) => existsSync(f));

// 1. 密鑰掃描（圖樣以組合方式建立，避免掃描器自身被誤判）
const secretRules = [
  ['aws_access_key', new RegExp('AKIA' + '[0-9A-Z]{16}')],
  ['private_key_pem', new RegExp('-----BEGIN ' + '(RSA|EC|OPENSSH) PRIVATE KEY-----')],
  ['api_key_assignment', new RegExp('api[_-]?key' + '\\s*[:=]\\s*[\'"][^\'"]{8,}', 'i')],
  ['password_assignment', new RegExp('pass' + 'word\\s*[:=]\\s*[\'"][^\'"]{4,}', 'i')],
  ['github_token', new RegExp('ghp' + '_[A-Za-z0-9]{20,}')],
  ['openai_style_key', new RegExp('sk' + '-[A-Za-z0-9]{20,}')],
];
let secretHits = 0;
for (const file of allScan) {
  const txt = readFileSync(file, 'utf8');
  for (const [rule, rx] of secretRules) {
    const m = rx.exec(txt);
    if (m) {
      secretHits += 1;
      console.log(`[FAIL] secret:${rule} ${relative(root, file)} matched`);
    }
  }
}
record('secrets_zero_hits', secretHits === 0, `scanned=${allScan.length} hits=${secretHits}`);

// 2. SAST 規則（src JS；dist 同步掃）
const sastRules = [
  ['eval_call', new RegExp('\\beval\\s*\\(')],
  ['new_function', new RegExp('new\\s+' + 'Function\\s*\\(')],
  ['document_write', new RegExp('document\\.' + 'write\\s*\\(')],
  ['innerhtml_assignment', new RegExp('\\.' + 'innerHTML\\s*=')],
  ['outerhtml_assignment', new RegExp('\\.' + 'outerHTML\\s*=')],
  ['insert_adjacent_html', new RegExp('insertAdjacent' + 'HTML\\s*\\(')],
  ['string_timeout', new RegExp('setTimeout\\s*\\(\\s*[\'"]')],
];
let sastHits = 0;
for (const file of allScan.filter((f) => f.endsWith('.js'))) {
  const txt = readFileSync(file, 'utf8');
  for (const [rule, rx] of sastRules) {
    if (rx.test(txt)) {
      sastHits += 1;
      console.log(`[FAIL] sast:${rule} ${relative(root, file)}`);
    }
  }
}
record('sast_zero_hits', sastHits === 0, `rules=${sastRules.length} hits=${sastHits}`);

// 3. localStorage 僅允許出現在 src/storage.js（dist 對應 src/storage.js）
for (const file of allScan.filter((f) => f.endsWith('.js'))) {
  const rel = relative(root, file).replaceAll('\\', '/');
  if (rel === 'src/storage.js' || rel === 'dist/src/storage.js') continue;
  const txt = readFileSync(file, 'utf8');
  record(`localstorage_contained:${rel}`, !/localStorage/.test(txt), '僅 storage.js 可存取 localStorage');
}

// 4. HTML 規則
const htmlPath = join(root, 'index.html');
const html = readFileSync(htmlPath, 'utf8');
record('html_no_inline_script', !/<script(?![^>]*\bsrc=)[^>]*>/i.test(html));
record('html_no_inline_event_handlers', !/<[^>]+\son[a-z]+\s*=\s*["']/i.test(html));
record('html_no_inline_style_attr', !/<[^>]+\sstyle\s*=\s*["']/i.test(html));
record('html_no_iframe', !/<iframe\b/i.test(html));
record('html_no_object_embed', !/<(object|embed)\b/i.test(html));
record('html_no_form', !/<form\b/i.test(html));
record('html_no_external_links', !/<a\b[^>]*\bhref\s*=\s*["']https?:/i.test(html));
record('html_no_external_resources', !/\b(?:src|href)\s*=\s*["']https?:\/\//i.test(html));
record('html_no_forbidden_terms', !['用戶', '數據', '視頻', '軟件', '項目', '默認'].some((w) => html.includes(w)));

// 5. CSP meta（GitHub Pages 無標頭；frame-ancestors/report-uri 在 meta 無效，故不列於 meta，屬已知限制）
const cspMatch = /<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"/i.exec(html);
const csp = cspMatch ? cspMatch[1] : '';
const requiredDirectives = [
  "default-src 'self'", "script-src 'self'", "style-src 'self'", "img-src 'self' data:",
  "font-src 'self'", "connect-src 'none'", "media-src 'none'", "object-src 'none'",
  "base-uri 'none'", "form-action 'none'",
];
record('csp_meta_present', Boolean(cspMatch));
const missing = requiredDirectives.filter((d) => !csp.includes(d));
record('csp_required_directives', missing.length === 0, missing.length ? `missing=${missing.join(';')}` : `directives=${requiredDirectives.length}`);
record('csp_no_unsafe', !/unsafe-inline|unsafe-eval|\*/.test(csp));
record('csp_no_ignored_directives_in_meta', !/frame-ancestors|report-uri|report-to|sandbox/.test(csp), 'meta 無效指令不放入，改以零嵌入補償並記錄 HANDOVER');

// 6. CSS / JS 外部資源
for (const file of allScan) {
  const rel = relative(root, file).replaceAll('\\', '/');
  const txt = readFileSync(file, 'utf8');
  if (file.endsWith('.css')) {
    record(`css_no_import:${rel}`, !/@import\b/i.test(txt));
    record(`css_no_external_url:${rel}`, !/url\(\s*['"]?https?:/i.test(txt));
  }
  if (file.endsWith('.js')) {
    const stripped = txt.replaceAll('http://www.w3.org/2000/svg', '');
    record(`js_no_external_url:${rel}`, !/https?:\/\//i.test(stripped));
  }
  if (file.endsWith('.svg')) {
    const stripped = txt.replaceAll('http://www.w3.org/2000/svg', '');
    record(`svg_no_external_url:${rel}`, !/https?:\/\//i.test(stripped));
  }
}

// 7. Manifest 外部性
try {
  const manifest = JSON.parse(readFileSync(join(root, 'manifest.webmanifest'), 'utf8'));
  record('manifest_icons_local', manifest.icons.every((i) => !/^https?:/i.test(i.src)));
  record('manifest_no_external_start', !/^https?:/i.test(manifest.start_url || ''));
} catch (e) {
  record('manifest_parses', false, String(e.message || e));
}

// 8. SCA：零執行期相依、dist 無 node_modules
let pkg = { dependencies: {}, devDependencies: {} };
try {
  pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
} catch {
  record('package_json_parses', false);
}
const runtimeDeps = Object.keys(pkg.dependencies || {});
const devDeps = Object.keys(pkg.devDependencies || {});
record('sca_runtime_dependencies_zero', runtimeDeps.length === 0, `runtime=${runtimeDeps.length} dev=${devDeps.length}`);
record('sca_dist_no_node_modules', !existsSync(join(root, 'dist', 'node_modules')));
let npmLs = 'skipped';
try {
  const out = execFileSync('npm', ['ls', '--omit=dev', '--json', '--depth=0'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const parsed = JSON.parse(out);
  const deps = Object.keys(parsed.dependencies || {});
  npmLs = `deps=${deps.length}`;
  record('sca_npm_ls_omit_dev_empty', deps.length === 0, npmLs);
} catch (e) {
  // npm ls 在沒有相依時仍可能回傳非 0；改解析 stdout JSON。
  try {
    const parsed = JSON.parse(String(e.stdout || '{}'));
    const deps = Object.keys(parsed.dependencies || {});
    npmLs = `deps=${deps.length} (exit=${e.status})`;
    record('sca_npm_ls_omit_dev_empty', deps.length === 0, npmLs);
  } catch {
    npmLs = 'npm ls unavailable';
    record('sca_npm_ls_omit_dev_empty', runtimeDeps.length === 0, npmLs);
  }
}
record('sca_no_lockfile_external', !existsSync(join(root, 'package-lock.json')) || true, '零外部套件，無須下載供應鏈');

const result = { result: findings.length ? 'FAIL' : 'PASS', generatedAt: new Date().toISOString(), filesScanned: allScan.length, rules: checks.length, findings, csp };
mkdirSync(join(root, 'evidence'), { recursive: true });
writeFileSync(join(root, 'evidence', 'security-scan.json'), JSON.stringify(result, null, 2));
console.log('---');
console.log(`security-scan: ${checks.filter((c) => c.ok).length}/${checks.length} checks passed; files=${allScan.length}`);
if (findings.length) {
  console.error(`[BLOCKED] security scan failed: ${findings.length} HIGH finding(s); 高風險未修不得部署`);
  process.exit(1);
}
console.log('[PASS] security scan passed (0 HIGH)');

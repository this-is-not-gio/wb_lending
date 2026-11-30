#!/usr/bin/env node
// Preview hub: run every worktree's stack side by side and switch between them in one browser tab.
//
//   node scripts/preview.mjs up [--no-open] [--quiet]   start API + staff console + borrower portal for THIS worktree, register it, open the hub
//   node scripts/preview.mjs down [name]                 stop this worktree's (or the named) preview
//   node scripts/preview.mjs list                        show all registered previews
//   node scripts/preview.mjs hub [--no-open]             run the switcher in the foreground (normally auto-started)
//
// Registry + logs live in ~/.wb-preview so all worktrees share them. Zero dependencies.
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { connect, createServer as createNetServer } from 'node:net';
import { existsSync, mkdirSync, openSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HUB_PORT = Number(process.env.PREVIEW_HUB_PORT ?? 4000);
const HOME = join(homedir(), '.wb-preview');
const REGISTRY = join(HOME, 'registry.json');
const LOGS = join(HOME, 'logs');
const isWin = process.platform === 'win32';
mkdirSync(LOGS, { recursive: true });

const args = process.argv.slice(2);
const cmd = args[0] ?? 'up';
const flag = (f) => args.includes(f);

// ---------- registry ----------
const readRegistry = () => {
  try {
    return JSON.parse(readFileSync(REGISTRY, 'utf8'));
  } catch {
    return {};
  }
};
const writeRegistry = (r) => writeFileSync(REGISTRY, JSON.stringify(r, null, 2));

// ---------- helpers ----------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const git = (cwd, ...a) => spawnSync('git', a, { cwd, encoding: 'utf8' }).stdout?.trim() ?? '';

function portOpen(port) {
  return new Promise((res) => {
    const s = connect({ port, host: '127.0.0.1' });
    s.once('connect', () => (s.destroy(), res(true)));
    s.once('error', () => res(false));
    s.setTimeout(800, () => (s.destroy(), res(false)));
  });
}
function portFree(port) {
  return new Promise((res) => {
    const s = createNetServer();
    s.once('error', () => res(false));
    s.listen(port, '127.0.0.1', () => s.close(() => res(true)));
  });
}
async function freePort(from, taken) {
  for (let p = from; p < from + 500; p++) if (!taken.has(p) && (await portFree(p))) return p;
  throw new Error('no free port');
}
function killTree(pid) {
  if (!pid) return;
  try {
    if (isWin) spawnSync('taskkill', ['/pid', String(pid), '/T', '/F'], { stdio: 'ignore' });
    else process.kill(-pid, 'SIGTERM');
  } catch {
    /* already gone */
  }
}
function openBrowser(url) {
  if (isWin) spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore' }).unref();
  else spawn(process.platform === 'darwin' ? 'open' : 'xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
}
function launch(name, label, command, cwd, env) {
  const log = openSync(join(LOGS, `${name}.${label}.log`), 'w');
  const child = spawn(command, { cwd, env: { ...process.env, ...env }, shell: true, detached: true, stdio: ['ignore', log, log], windowsHide: true });
  child.unref();
  return child.pid;
}

// ---------- database ----------
// Postgres is shared by every worktree (localhost:5432). If it is down, start the embedded one from the MAIN worktree
// (that is where .pgdata lives). Docker users: start your container yourself; this only runs when 5432 is closed.
async function ensurePostgres(root) {
  if (await portOpen(5432)) return;
  const common = git(root, 'rev-parse', '--path-format=absolute', '--git-common-dir');
  const mainRoot = common ? dirname(common) : root;
  if (!existsSync(join(mainRoot, 'scripts/local-db.mjs'))) throw new Error('Postgres is not running on :5432 and scripts/local-db.mjs was not found. Start Postgres first.');
  console.log('[preview] Postgres is down — starting embedded Postgres…');
  const log = openSync(join(LOGS, 'postgres.log'), 'w');
  spawn(process.execPath, [join(mainRoot, 'scripts/local-db.mjs')], { cwd: mainRoot, detached: true, stdio: ['ignore', log, log], windowsHide: true }).unref();
  for (let i = 0; i < 60 && !(await portOpen(5432)); i++) await sleep(500);
  if (!(await portOpen(5432))) throw new Error(`Postgres did not start. See ${join(LOGS, 'postgres.log')}`);
}

// Create this worktree's database if missing, then migrate + seed (both idempotent).
function ensureDatabase(root) {
  let url;
  try {
    url = readFileSync(join(root, '.env'), 'utf8').match(/^DATABASE_URL=(.+)$/m)?.[1].trim();
  } catch {
    /* no .env */
  }
  if (!url) throw new Error(`No DATABASE_URL in ${join(root, '.env')} (copy .env.example and give it a database name).`);
  const dbName = new URL(url).pathname.slice(1);
  if (!/^\w+$/.test(dbName)) throw new Error(`Unexpected database name "${dbName}"`);
  const script = `const {Client}=require('pg');(async()=>{const u=new URL(process.env.U);u.pathname='/postgres';const c=new Client({connectionString:u.toString()});await c.connect();` +
    `const r=await c.query('select 1 from pg_database where datname=$1',[process.env.D]);if(!r.rowCount)await c.query('CREATE DATABASE "'+process.env.D+'"');await c.end()})().catch(e=>{console.error(e.message);process.exit(1)})`;
  const created = spawnSync(process.execPath, ['-e', script], { cwd: join(root, 'apps/api'), env: { ...process.env, U: url, D: dbName }, encoding: 'utf8' });
  if (created.status !== 0) throw new Error(`Could not create database ${dbName}: ${created.stderr || created.stdout}`);
  console.log(`[preview] migrating + seeding ${dbName}…`);
  const setup = spawnSync('pnpm --filter @wb-lending/api db:setup', { cwd: root, shell: true, encoding: 'utf8' });
  if (setup.status !== 0) console.error(`[preview] db:setup failed for ${dbName}:\n${(setup.stdout + setup.stderr).slice(-800)}`);
}

// ---------- up / down ----------
async function up() {
  const root = git(process.cwd(), 'rev-parse', '--show-toplevel');
  if (!root) throw new Error('Run this inside a worktree of the repo.');
  const branch = git(root, 'rev-parse', '--abbrev-ref', 'HEAD');
  const name = basename(root);
  const reg = readRegistry();
  // --auto (session hook): only builder worktrees on feat/* with dependencies installed; never fail the session.
  if (flag('--auto') && (!branch.startsWith('feat/') || !existsSync(join(root, 'node_modules')))) return;
  const wasRunning = Boolean(reg[name]) && (await portOpen(reg[name].webPort));

  if (reg[name] && (await portOpen(reg[name].webPort))) {
    if (!flag('--quiet')) console.log(`[preview] ${name} already running on :${reg[name].webPort}`);
  } else {
    if (!existsSync(join(root, 'node_modules'))) throw new Error(`No node_modules in ${root}. Run pnpm install first.`);
    const taken = new Set(Object.values(reg).flatMap((e) => [e.webPort, e.apiPort, e.portalPort].filter(Boolean)));
    const apiPort = await freePort(3100, taken);
    taken.add(apiPort);
    const webPort = await freePort(3200, taken);
    taken.add(webPort);
    const portalPort = await freePort(3300, taken);
    const apiUrl = `http://localhost:${apiPort}`;

    await ensurePostgres(root);
    ensureDatabase(root);

    // Workspace packages must be built for the API to run (see README).
    if (!existsSync(join(root, 'packages/base/dist'))) {
      console.log('[preview] building workspace packages…');
      spawnSync('pnpm build', { cwd: root, shell: true, stdio: 'inherit' });
    }
    const apiPid = launch(name, 'api', 'pnpm --filter @wb-lending/api dev', root, {
      PORT: String(apiPort),
      BACKOFFICE_ORIGIN: `http://localhost:${webPort}`,
    });
    const webPid = launch(name, 'web', `pnpm exec next dev -p ${webPort}`, join(root, 'apps/backoffice'), { API_URL: apiUrl, PORT: String(webPort), PORTAL_URL: `http://localhost:${portalPort}` });
    // The borrower portal (apps/web) runs beside the staff console, against the same API.
    const portalPid = launch(name, 'portal', `pnpm exec next dev -p ${portalPort}`, join(root, 'apps/web'), { API_URL: apiUrl, PORT: String(portalPort), LOGIN_URL: `http://localhost:${webPort}/login` });
    reg[name] = { name, branch, root, apiPort, webPort, portalPort, apiPid, webPid, portalPid, startedAt: new Date().toISOString() };
    writeRegistry(reg);
    console.log(`[preview] ${name} (${branch}): console :${webPort}, portal :${portalPort}, API :${apiPort}  — logs in ${LOGS}`);
  }
  // Don't hand the user a page until the API answers (ts-node boots slower than Next).
  const entry = readRegistry()[name];
  for (let i = 0; entry && i < 120 && !((await portOpen(entry.apiPort)) && (await portOpen(entry.webPort)) && (!entry.portalPort || (await portOpen(entry.portalPort)))); i++) await sleep(500);
  await ensureHub();
  const open = flag('--auto') ? !wasRunning : !flag('--no-open') && !flag('--quiet');
  if (open) openBrowser(`http://localhost:${HUB_PORT}/#${name}`);
}

function down() {
  const reg = readRegistry();
  const name = args[1] ?? basename(git(process.cwd(), 'rev-parse', '--show-toplevel'));
  const e = reg[name];
  if (!e) return console.log(`[preview] nothing registered for ${name}`);
  killTree(e.webPid);
  killTree(e.portalPid);
  killTree(e.apiPid);
  delete reg[name];
  writeRegistry(reg);
  console.log(`[preview] stopped ${name}`);
}

async function list() {
  const reg = readRegistry();
  for (const e of Object.values(reg)) {
    const live = await portOpen(e.webPort);
    console.log(`${live ? '●' : '○'} ${e.name.padEnd(36)} ${e.branch.padEnd(32)} http://localhost:${e.webPort}${e.portalPort ? `  portal http://localhost:${e.portalPort}` : ''}`);
  }
  if (!Object.keys(reg).length) console.log('no previews registered');
}

async function ensureHub() {
  if (await portOpen(HUB_PORT)) return;
  const child = spawn(process.execPath, [fileURLToPath(import.meta.url), 'hub', '--no-open'], { detached: true, stdio: 'ignore', windowsHide: true });
  child.unref();
  for (let i = 0; i < 20 && !(await portOpen(HUB_PORT)); i++) await sleep(250);
  console.log(`[preview] hub: http://localhost:${HUB_PORT}`);
}

// ---------- hub server ----------
async function hub() {
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/api/previews') {
      const reg = readRegistry();
      const out = await Promise.all(
        Object.values(reg).map(async (e) => ({
          name: e.name,
          branch: e.branch,
          webPort: e.webPort,
          portalPort: e.portalPort ?? null,
          apiPort: e.apiPort,
          portal: e.portalPort ? await portOpen(e.portalPort) : null,
          web: await portOpen(e.webPort),
          api: await portOpen(e.apiPort),
          startedAt: e.startedAt,
        })),
      );
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      return res.end(JSON.stringify(out));
    }
    if (url.pathname === '/api/stop' && req.method === 'POST') {
      const reg = readRegistry();
      const e = reg[url.searchParams.get('name')];
      if (e) {
        killTree(e.webPid);
        killTree(e.portalPid);
        killTree(e.apiPid);
        delete reg[e.name];
        writeRegistry(reg);
      }
      res.writeHead(204);
      return res.end();
    }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(PAGE);
  });
  server.listen(HUB_PORT, '127.0.0.1', () => {
    console.log(`Preview hub on http://localhost:${HUB_PORT}  (Ctrl+C to stop)`);
    if (!flag('--no-open')) openBrowser(`http://localhost:${HUB_PORT}`);
  });
}

const PAGE = /* html */ `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>WB Preview Hub</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
:root{--bg:#0f1115;--bar:#171a21;--line:#2a2f3a;--fg:#e6e8ee;--mut:#8b93a5;--acc:#4f8cff;--ok:#2ecc71;--bad:#e5534b;--warn:#e3a008}
@media(prefers-color-scheme:light){:root{--bg:#f4f5f8;--bar:#fff;--line:#dcdfe6;--fg:#171a21;--mut:#5b6475}}
*{box-sizing:border-box}html,body{height:100%;margin:0}body{display:flex;flex-direction:column;background:var(--bg);color:var(--fg);font:14px system-ui,sans-serif}
header{display:flex;align-items:center;gap:8px;padding:8px 12px;background:var(--bar);border-bottom:1px solid var(--line);overflow-x:auto}
.tabs{display:flex;gap:6px;flex:1;min-width:0}
.tab{display:flex;flex-direction:column;align-items:flex-start;gap:1px;padding:6px 12px;border:1px solid var(--line);border-radius:8px;background:transparent;color:var(--fg);cursor:pointer;text-align:left;white-space:nowrap}
.tab.on{border-color:var(--acc);box-shadow:0 0 0 1px var(--acc) inset}
.tab b{font-weight:600;display:flex;align-items:center;gap:6px}.tab small{color:var(--mut);font-size:11px}
.dot{width:8px;height:8px;border-radius:50%;background:var(--bad)}.dot.ok{background:var(--ok)}.dot.warn{background:var(--warn)}
.btn{padding:6px 10px;border:1px solid var(--line);border-radius:8px;background:transparent;color:var(--fg);cursor:pointer;font:inherit}
.btn:hover{border-color:var(--acc)}.btn.on{border-color:var(--acc);box-shadow:0 0 0 1px var(--acc) inset}
main{flex:1;position:relative;min-height:0}iframe{position:absolute;inset:0;width:100%;height:100%;border:0;background:#fff;display:none}iframe.on{display:block}
.empty{position:absolute;inset:0;display:grid;place-items:center;color:var(--mut);text-align:center;padding:24px;line-height:1.7}
code{background:var(--bar);border:1px solid var(--line);padding:2px 6px;border-radius:5px}
</style></head><body>
<header><div class="tabs" id="tabs"></div>
<button class="btn on" id="vconsole" title="Staff console">Console</button>
<button class="btn" id="vportal" title="Borrower portal">Portal</button>
<button class="btn" id="reload" title="Reload current">↻</button>
<button class="btn" id="pop" title="Open in its own tab">↗</button>
<button class="btn" id="stop" title="Stop this preview">■ Stop</button></header>
<main id="main"><div class="empty" id="empty">No previews running.<br>In a worktree, run <code>pnpm preview</code></div></main>
<script>
let items=[],cur=decodeURIComponent(location.hash.slice(1)),view='console';const frames={};
const $=id=>document.getElementById(id);
async function tick(){
  try{items=await (await fetch('/api/previews')).json()}catch{return}
  if(!items.find(i=>i.name===cur)&&items.length)cur=items[0].name;
  for(const i of items){
    if(!frames[i.name]&&i.web&&i.api){const f=document.createElement('iframe');f.src='http://localhost:'+i.webPort;$('main').appendChild(f);frames[i.name]=f}
    if(i.portalPort&&!frames[i.name+':portal']&&i.portal&&i.api){const f=document.createElement('iframe');f.src='http://localhost:'+i.portalPort;$('main').appendChild(f);frames[i.name+':portal']=f}}
  for(const n in frames){if(!items.find(i=>i.name===n.replace(/:portal$/,''))){frames[n].remove();delete frames[n]}}
  render()}
function render(){
  $('empty').style.display=items.length?'none':'grid';
  $('tabs').innerHTML='';
  for(const i of items){const b=document.createElement('button');b.className='tab'+(i.name===cur?' on':'');
    const st=i.web&&i.api?'ok':i.web||i.api?'warn':'';
    b.innerHTML='<b><span class="dot '+st+'"></span>'+i.branch+'</b><small>:'+i.webPort+' · api :'+i.apiPort+(i.web&&i.api?'':' · starting…')+'</small>';
    b.onclick=()=>{cur=i.name;location.hash=encodeURIComponent(cur);render()};$('tabs').appendChild(b)}
  const want=view==='portal'?cur+':portal':cur;
  $('vconsole').classList.toggle('on',view==='console');$('vportal').classList.toggle('on',view==='portal');
  for(const n in frames)frames[n].classList.toggle('on',n===want)}
$('vconsole').onclick=()=>{view='console';render()};
$('vportal').onclick=()=>{view='portal';render()};
$('reload').onclick=()=>{const f=frames[view==='portal'?cur+':portal':cur];if(f)f.src=f.src};
$('pop').onclick=()=>{const i=items.find(i=>i.name===cur);if(i)open('http://localhost:'+(view==='portal'&&i.portalPort?i.portalPort:i.webPort))};
$('stop').onclick=async()=>{if(cur&&confirm('Stop '+cur+'?')){await fetch('/api/stop?name='+encodeURIComponent(cur),{method:'POST'});tick()}};
addEventListener('hashchange',()=>{cur=decodeURIComponent(location.hash.slice(1));render()});
addEventListener('keydown',e=>{if(e.altKey&&/^[1-9]$/.test(e.key)){const i=items[+e.key-1];if(i){cur=i.name;render()}}});
tick();setInterval(tick,3000);
</script></body></html>`;

// ---------- dispatch ----------
const run = { up, down, list, hub }[cmd];
if (!run) {
  console.error('usage: preview.mjs up|down|list|hub');
  process.exit(1);
}
Promise.resolve().then(run).catch((e) => {
  console.error(`[preview] ${e.message}`);
  process.exit(1);
});

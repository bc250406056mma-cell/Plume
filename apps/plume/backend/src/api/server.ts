import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import dotenv from 'dotenv';
import * as path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
// Load backend/.env regardless of process cwd (repository root, backend, or dist)
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config();

import { v4 as uuidv4 } from 'uuid';
import { execFile, spawn, type ChildProcess } from 'child_process';
import { promisify } from 'util';
import * as fs from 'fs';
import * as os from 'os';
import * as zlib from 'zlib';
import { providerRegistry, WriteFn, markModelFailure, markModelFailureIfHard, shouldSkipNudge, modelRecentlyFailed, healthyModels, clearModelFailures, preferKnownGood } from '../providers/adapter.js';
import { modelCatalog } from '../providers/catalog.js';
import { loadMemory, saveMemory, addMemoryEntry, removeMemoryEntry, clearMemory, getMemoryContext, extractMemoryFromConversation, generateConversationSummary, MemoryEntry } from '../core/memory/memory.js';
import { getWorkspaceRoot, setWorkspaceRoot } from '../core/state.js';
import { loadSkillPrompt, getFastPrompt, getToolInstructions, getModePrompt, getSystemPromptBase, getAgentRolePrompts, getSubagentInstructions, getCommandOverlay, getProjectMemory, ANTI_REFUSAL, REFUSAL_NUDGE, USER_OVERRIDE, isPureRefusal, refusalStillPossible, CONTINUE_NUDGE, codeEditStillRequired, isSuccessfulCodeEdit, isVerificationToolCall, isSuccessfulVerification, getAgentToolProblem, looksTaskComplete } from '../core/agent/prompts.js';
import { runSubagent } from '../core/agent/subagents.js';
import { execFileAsync, gitTrustEnv } from '../tools/shell.js';
import { findDangerousCommand } from '../tools/dangerous.js';
import { wsResolve, readFile, writeFile, listDir, editFile, AGENT_IGNORE, matchGlob, fileSearch, contentSearch, deletePath, movePath, copyPath, fileInfo } from '../tools/files.js';
import { readAnyFile, extractFromBuffer } from '../tools/file-extract.js';
import { workspaceContext, buildProjectIndex } from '../core/context/workspace.js';
import { parseArgs, resolveToolName, KNOWN_TOOL_NAMES, extractToolCalls, planCodeBlocks, writeCodeBlock } from '../tools/registry.js';
import { executeTool, type ToolResult } from '../tools/execute.js';
import { githubApi, githubPost, webFetch, webSearch, htmlToText } from '../tools/web.js';
import { resolveModel } from '../models/resolve.js';
import { requestPermission, permissionRouteHandler, PERMISSION_DEFAULT_MODE, permissionRequirementForCall, fileWriteWouldOverwrite } from '../security/permissions.js';
import { extractDecisionCall, requestDecision, decisionRouteHandler } from '../security/decisions.js';
import { runCppHandler } from '../verification/cpp.js';
import { PLUME_CONFIG, PROVIDER_ORDER, RUN_LOGS_DIR } from '../core/config.js';

const app = express();
const PORT = process.env.PORT || 3001;

async function resolveGitRepo(repoPath: unknown) {
  if (typeof repoPath !== 'string' || !repoPath.trim()) throw new Error('Repository path is required');
  const target = path.resolve(repoPath);
  if (!fs.existsSync(target) || !fs.statSync(target).isDirectory()) throw new Error('Repository folder was not found');
  const { stdout } = await execFileAsync('git', ['rev-parse', '--show-toplevel'], {
    cwd: target,
    encoding: 'utf-8',
    timeout: 5000,
    windowsHide: true,
    env: gitTrustEnv(target),
  });
  return path.resolve(stdout.trim());
}

function resolveGitFile(repoRoot: string, filePath: unknown) {
  if (typeof filePath !== 'string' || !filePath.trim() || path.isAbsolute(filePath)) {
    throw new Error('A repository-relative file path is required');
  }
  const absolute = path.resolve(repoRoot, filePath);
  const relative = path.relative(repoRoot, absolute);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error('File path must stay inside the repository');
  }
  return relative;
}

// Startup env diagnostics (keys only — never print values)
{
  const keys = ['GROQ_API_KEY','GEMINI_API_KEY','OPENROUTER_API_KEY','OLLAMA_API_KEY','OPENCODE_API_KEY'];
  console.log('ENV keys:', keys.map(k => `${k}=${process.env[k] ? 'yes' : 'NO'}`).join(' '));
  console.log('cwd=', process.cwd(), '__dirname=', __dirname);
}

app.use(helmet());
const ALLOWED_ORIGINS = new Set([
  'http://localhost:1420', 'http://localhost:3000', 'http://localhost:5173',
  'http://127.0.0.1:1420', 'http://127.0.0.1:3000', 'http://127.0.0.1:5173',
  'http://localhost:4096', 'http://127.0.0.1:4096',
  'http://localhost', 'http://localhost:80', `http://localhost:${PORT}`,
  'http://127.0.0.1', 'http://127.0.0.1:80', `http://127.0.0.1:${PORT}`,
  'tauri://localhost', 'http://tauri.localhost', 'https://tauri.localhost',
]);
// Privacy/security: refuse browser requests whose Origin is not this app.
// Blocks other websites (and DNS-rebinding) from driving the local API.
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin) {
    if (!ALLOWED_ORIGINS.has(origin) && origin !== `http://127.0.0.1:${PORT}`) {
      return res.status(403).json({ error: 'Origin not allowed' });
    }
    return next();
  }
  // No Origin: non-browser client or a same-origin GET. Also verify Host so a
  // rebinding attack cannot reach us by an attacker-controlled hostname.
  const host = String(req.headers.host || '');
  if (host && !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host)) {
    return res.status(403).json({ error: 'Host not allowed' });
  }
  next();
});
app.use(cors({ origin: [...ALLOWED_ORIGINS], credentials: true }));
app.use(morgan('dev'));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' })); // proxied HTML form POSTs (/api/browse)

// ─── Types ─────────────────────────────────────────────────
interface Conversation { id: string; title: string; messages: { role: string; content: string }[]; createdAt: Date; updatedAt: Date; }

// ─── State ─────────────────────────────────────────────────
const conversations = new Map<string, Conversation>();
const CONV_DIR = path.resolve(__dirname, '../../conversations');


// Ensure conversations directory exists
if (!fs.existsSync(CONV_DIR)) fs.mkdirSync(CONV_DIR, { recursive: true });

// Load conversations from disk
function loadConversations(): void {
  try {
    const files = fs.readdirSync(CONV_DIR).filter(f => f.endsWith('.json'));
    for (const file of files) {
      try {
        const data = JSON.parse(fs.readFileSync(path.join(CONV_DIR, file), 'utf-8'));
        conversations.set(data.id, { ...data, createdAt: new Date(data.createdAt), updatedAt: new Date(data.updatedAt) });
      } catch {}
    }
  } catch {}
}

// Save conversation to disk
function saveConversation(conv: Conversation): void {
  try {
    const filepath = path.join(CONV_DIR, conv.id + '.json');
    fs.writeFileSync(filepath, JSON.stringify(conv, null, 2));
  } catch {}
}

// Delete conversation from disk
function deleteConversationFile(id: string): void {
  try {
    const safeId = path.basename(id)
    if (!safeId || safeId !== id || safeId.includes('..')) return
    const filepath = path.join(CONV_DIR, safeId + '.json');
    if (path.dirname(filepath) !== path.resolve(CONV_DIR)) return;
    if (fs.existsSync(filepath)) fs.unlinkSync(filepath);
  } catch {}
}

// Load on startup
loadConversations();












// ─── API: Health ───────────────────────────────────────────
app.get('/', (_req, res) => res.json({ name: 'Plume Backend', version: '0.1.0', endpoints: ['/api/health', '/api/catalog', '/api/providers', '/api/chat', '/api/browse'] }));
app.get('/api/health', (_req, res) => res.json({ status: 'ok', service: 'Plume' }));

// ─── API: Browse proxy (strip X-Frame-Options / frame CSP) ─
const BROWSE_NAV_SCRIPT = `(function(){
var P=location.pathname+'?url=';
function go(href){try{var a=new URL(href,document.baseURI);if(a.protocol!=='http:'&&a.protocol!=='https:')return;location.href=P+encodeURIComponent(a.href);}catch(e){}}
document.addEventListener('click',function(e){
  var el=e.target;while(el&&el.tagName!=='A')el=el.parentElement;
  if(!el)return;var h=el.getAttribute('href');if(!h||h.charAt(0)==='#')return;
  e.preventDefault();e.stopPropagation();go(h);
},true);
document.addEventListener('submit',function(e){
  var f=e.target;if(!f||f.tagName!=='FORM')return;
  var u;try{u=new URL(f.action,document.baseURI);}catch(err){return;}
  var post=(f.getAttribute('method')||'get').toLowerCase()==='post';
  if(!post){
    new FormData(f).forEach(function(v,k){if(typeof v==='string')u.searchParams.set(k,v);});
    location.href=P+encodeURIComponent(u.href);return;
  }
  // POST forms go through the proxy as a same-origin form post
  e.preventDefault();
  var parts=[];new FormData(f).forEach(function(v,k){if(typeof v==='string')parts.push(encodeURIComponent(k)+'='+encodeURIComponent(v));});
  var pf=document.createElement('form');pf.method='post';pf.action=location.pathname;pf.style.display='none';
  var i1=document.createElement('input');i1.type='hidden';i1.name='url';i1.value=u.href;pf.appendChild(i1);
  var i2=document.createElement('input');i2.type='hidden';i2.name='payload';i2.value=parts.join('&');pf.appendChild(i2);
  document.body.appendChild(pf);pf.submit();
},true);
})();`;

// Bridge for the in-panel DevTools (Elements/Console/Sources/Network). The
// preview iframe is cross-origin, so it can't be inspected directly - the
// child serializes its own DOM/eval and streams console output to the app
// over postMessage instead.
const PLUME_DEVTOOLS_SCRIPT = `(function(){
if(window.__plumeDT)return;window.__plumeDT=1;
function post(m){try{parent.postMessage(m,'*');}catch(e){}}
function fmt(v){
  try{
    if(typeof v==='string')return v.length>4000?v.slice(0,4000)+'... (truncated)':v;
    if(v&&v instanceof Error)return v.stack||v.message;
    if(typeof v==='undefined')return 'undefined';
    if(typeof v==='object'){
      try{var s=JSON.stringify(v);if(s!==undefined)return s.length>4000?s.slice(0,4000)+'... (truncated)':s;}catch(e){}
      return Object.prototype.toString.call(v);
    }
    return String(v);
  }catch(e){return '[unserializable]';}
}
try{
  var st=document.createElement('style');
  st.textContent='[data-plume-dt]{outline:2px solid #ff5f57 !important;outline-offset:2px !important;}';
  (document.head||document.documentElement).appendChild(st);
}catch(e){}
['log','info','warn','error','debug'].forEach(function(k){
  var orig=console[k];
  if(typeof orig!=='function')return;
  console[k]=function(){
    var a=[];for(var i=0;i<arguments.length;i++)a.push(fmt(arguments[i]));
    post({__plumeDT:'console',level:k,text:a.join(' '),time:Date.now()});
    try{return orig.apply(console,arguments);}catch(e){}
  };
});
window.addEventListener('error',function(e){
  post({__plumeDT:'console',level:'error',text:(e.message||'Error')+'  '+(e.filename||'')+':'+(e.lineno||0),time:Date.now()});
},true);
window.addEventListener('unhandledrejection',function(e){
  post({__plumeDT:'console',level:'error',text:'Uncaught (in promise) '+fmt(e.reason),time:Date.now()});
});
function attrsOf(n){
  var o={};if(!n||!n.attributes)return o;
  for(var i=0;i<n.attributes.length;i++){var a=n.attributes[i];o[a.name]=a.value;}
  return o;
}
function ser(n,depth,maxDepth,maxNodes,st){
  if(!n||st.n>=maxNodes||depth>maxDepth)return null;
  if(n.nodeType===3){
    var tx=(n.nodeValue||'').replace(/\\s+/g,' ');
    if(!tx.trim())return null;
    st.n++;return {x:tx.trim().slice(0,300)};
  }
  if(n.nodeType!==1)return null;
  if(n.getAttribute&&n.getAttribute('data-plume-dt-ui'))return null;
  st.n++;
  var out={t:n.tagName.toLowerCase(),a:attrsOf(n),c:[]};
  var kids=n.childNodes;
  for(var i=0;i<kids.length&&st.n<maxNodes;i++){
    var k=ser(kids[i],depth+1,maxDepth,maxNodes,st);
    if(k){k.i=i;out.c.push(k);}
  }
  return out;
}
function resources(){
  try{
    var list=performance.getEntriesByType('resource')||[];
    return list.slice(0,600).map(function(r){
      return {name:r.name,initiatorType:r.initiatorType,duration:Math.round(r.duration),size:r.transferSize||0,startTime:Math.round(r.startTime)};
    });
  }catch(e){return [];}
}
// "Select an element" picker: hover highlights + reports the path, click picks.
var inspectOn=false,hoverEl=null,hoverLabel=null;
function dtLabel(){
  if(hoverLabel)return hoverLabel;
  var d=document.createElement('div');
  d.setAttribute('data-plume-dt-ui','1');
  d.style.cssText='position:fixed;z-index:2147483647;left:0;top:0;background:#5b5bd6;color:#fff;font:11px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;padding:2px 7px;border-radius:4px;pointer-events:none;max-width:70%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
  (document.documentElement||document.body).appendChild(d);
  hoverLabel=d;return d;
}
function dtClearHover(){
  if(hoverEl){try{hoverEl.removeAttribute('data-plume-dt');}catch(e){}hoverEl=null;}
  if(hoverLabel)hoverLabel.style.display='none';
}
function dtPath(node){
  if(!node||node.nodeType!==1)return '';
  if(node===document.documentElement)return '';
  var parts=[],cur=node;
  while(cur&&cur.nodeType===1&&cur!==document.documentElement){
    var p=cur.parentNode;
    if(!p)break;
    parts.unshift(String(Array.prototype.indexOf.call(p.childNodes,cur)));
    cur=p;
  }
  return parts.join('.');
}
function dtHover(node){
  if(hoverEl!==node){
    if(hoverEl){try{hoverEl.removeAttribute('data-plume-dt');}catch(e){}}
    hoverEl=node;
    try{node.setAttribute('data-plume-dt','1');}catch(e){}
  }
  var r=node.getBoundingClientRect();
  var t=node.tagName.toLowerCase();
  if(node.id)t+='#'+node.id;
  var cls=(node.getAttribute('class')||'').trim().split(/\\s+/)[0];
  if(cls)t+='.'+cls;
  var d=dtLabel();
  d.style.display='block';
  d.textContent=t+'  '+Math.round(r.width)+'\u00d7'+Math.round(r.height);
  var top=r.bottom+6,left=Math.max(0,Math.min(r.left,window.innerWidth-80));
  if(top+26>window.innerHeight)top=Math.max(0,r.top-26);
  d.style.top=top+'px';d.style.left=left+'px';
}
function dtInspect(on){
  inspectOn=!!on;
  if(!inspectOn)dtClearHover();
  try{if(document.body)document.body.style.cursor=inspectOn?'crosshair':'';}catch(e){}
  return inspectOn;
}
document.addEventListener('mouseover',function(e){
  if(!inspectOn)return;
  var n=e.target;
  if(n&&n.nodeType===1)dtHover(n);
},true);
document.addEventListener('click',function(e){
  if(!inspectOn)return;
  e.preventDefault();e.stopPropagation();
  var n=e.target;
  dtClearHover();dtInspect(false);
  if(n&&n.nodeType===1)post({__plumeDT:'picked',path:dtPath(n),tag:n.tagName.toLowerCase()});
},true);
window.addEventListener('keydown',function(e){
  if(!inspectOn||e.key!=='Escape')return;
  e.preventDefault();dtClearHover();dtInspect(false);
  post({__plumeDT:'inspect',on:false});
},true);
window.addEventListener('message',function(e){
  if(e.source!==parent)return;
  var m=e.data;if(!m||m.__plumeDT!=='req')return;
  var kind=m.kind,data=null;
  try{
    if(kind==='dom'){var st={n:0};data=ser(document.documentElement,0,m.depth||14,m.maxNodes||4000,st);}
    else if(kind==='html'){
      var h=document.documentElement?document.documentElement.outerHTML:'';
      data=h.length>300000?h.slice(0,300000)+'\\n<!-- truncated -->':h;
    }
    else if(kind==='info'){
      data={url:location.href,title:document.title,ready:document.readyState,origin:location.origin,
        lang:(document.documentElement&&document.documentElement.lang)||'',charset:document.characterSet,
        ua:navigator.userAgent,ref:document.referrer||''};
    }
    else if(kind==='resources'){data=resources();}
    else if(kind==='inspect'){data=dtInspect(m.on);}
    else if(kind==='eval'){
      try{var r=(0,eval)(String(m.code||''));data={ok:true,value:fmt(r)};}
      catch(err){data={ok:false,value:(err&&err.stack)||String(err)};}
    }
    else if(kind==='highlight'){
      data=false;
      var parts=String(m.path||'').split('.');
      var node=document.documentElement;
      for(var i=0;i<parts.length&&node;i++){node=node.childNodes[parseInt(parts[i],10)];}
      if(node&&node.nodeType===1){
        if(node.scrollIntoView)node.scrollIntoView({block:'center'});
        node.setAttribute('data-plume-dt','1');
        window.setTimeout(function(){try{node.removeAttribute('data-plume-dt');}catch(e){}},1200);
        data=true;
      }
    }
  }catch(err){data={error:String((err&&err.message)||err)};}
  post({__plumeDT:'res',id:m.id,kind:kind,data:data});
},false);
post({__plumeDT:'ready',href:location.href});
})();`;

async function serveBrowse(req: express.Request, res: express.Response): Promise<unknown> {
  const raw = req.method === 'POST' ? String(req.body?.url || '') : String(req.query.url || '');
  if (!raw) return res.status(400).send('Missing url');
  res.removeHeader('Cross-Origin-Resource-Policy');
  res.removeHeader('Cross-Origin-Opener-Policy');
  res.removeHeader('Cross-Origin-Embedder-Policy');
  let target = raw.trim();
  if (!/^https?:\/\//i.test(target)) {
    if (/^[\w-]+(\.[\w-]+)+([/?#].*)?$/.test(target)) target = `https://${target}`;
    else target = `https://www.google.com/search?q=${encodeURIComponent(target)}`;
  }
  const isPost = req.method === 'POST';
  const payload = isPost && typeof req.body?.payload === 'string' && req.body.payload ? req.body.payload : '';
  try {
    const upstream = await fetch(target, {
      method: isPost ? 'POST' : 'GET',
      redirect: 'follow',
      signal: AbortSignal.timeout(20000),
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
        ...(payload ? { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' } : {}),
      },
      ...(payload ? { body: payload } : {}),
    });
    const contentType = upstream.headers.get('content-type') || '';
    const buf = Buffer.from(await upstream.arrayBuffer());

    res.removeHeader('X-Frame-Options');
    res.removeHeader('Content-Security-Policy');
    res.setHeader('Access-Control-Allow-Origin', '*');

    if (contentType.includes('text/html')) {
      let html = buf.toString('utf8');
      let full = '';
      try { full = new URL(target).href; } catch { /* ignore */ }
      if (full) {
        const head = `<base href="${full.replace(/"/g, '%22')}"><script>${PLUME_DEVTOOLS_SCRIPT}</script><script>${BROWSE_NAV_SCRIPT}</script>`;
        html = /<head[^>]*>/i.test(html)
          ? html.replace(/<head([^>]*)>/i, `<head$1>${head}`)
          : head + html;
      }
      html = html.replace(/<meta[^>]+http-equiv=["']?refresh["']?[^>]*>/gi, '');
      html = html.replace(/<meta[^>]+http-equiv=["']?content-security-policy["']?[^>]*>/gi, '');
      res.removeHeader('X-Frame-Options');
      res.removeHeader('Content-Security-Policy');
      res.status(upstream.status).type('html').send(html);
      return;
    }

    res.status(upstream.status);
    if (contentType) res.type(contentType);
    res.send(buf);
  } catch (e: any) {
    const timedOut = e?.name === 'TimeoutError' || e?.name === 'AbortError';
    const msg = timedOut
      ? 'The site did not respond within 20 seconds (timed out).'
      : String(e?.message || e);
    res.status(timedOut ? 504 : 502).type('html').send(`<!doctype html><html><body style="font-family:sans-serif;padding:24px"><h3>Cannot load page</h3><p>${msg}</p></body></html>`);
  }
}
app.get('/api/browse', (req, res) => { void serveBrowse(req, res); });
app.post('/api/browse', (req, res) => { void serveBrowse(req, res); });

// ─── API: Providers ────────────────────────────────────────
app.get('/api/providers', (_req, res) => {
  res.json(providerRegistry.getAll().map(p => ({ id: p.id, name: p.name, modelCount: p.getModels().length })));
});

app.get('/api/providers/available', async (_req, res) => {
  const available = await providerRegistry.getAvailable();
  res.json(available.map(p => ({ id: p.id, name: p.name, modelCount: p.getModels().length })));
});

app.get('/api/providers/:id/models', (req, res) => {
  const adapter = providerRegistry.get(req.params.id);
  if (!adapter) return res.status(404).json({ error: 'Provider not found' });
  res.json(adapter.getModels());
});

// ─── API: Catalog ──────────────────────────────────────────
app.get('/api/catalog', async (_req, res) => { try { res.json(await modelCatalog.getStats()); } catch (e: any) { res.status(500).json({ error: e.message }); } });
app.get('/api/catalog/all', async (_req, res) => { try { res.json(await modelCatalog.getAll()); } catch (e: any) { res.status(500).json({ error: e.message }); } });
app.get('/api/catalog/free', async (_req, res) => { try { res.json(await modelCatalog.getFree()); } catch (e: any) { res.status(500).json({ error: e.message }); } });
app.get('/api/catalog/coding', async (_req, res) => { try { res.json(await modelCatalog.getCoding()); } catch (e: any) { res.status(500).json({ error: e.message }); } });
app.get('/api/catalog/reasoning', async (_req, res) => { try { res.json(await modelCatalog.getReasoning()); } catch (e: any) { res.status(500).json({ error: e.message }); } });

app.get('/api/catalog/search', async (req, res) => {
  const q = req.query.q as string;
  if (!q) return res.status(400).json({ error: 'Query parameter q is required' });
  try { res.json(await modelCatalog.search(q)); } catch (e: any) { res.status(500).json({ error: e.message }); }
});

app.get('/api/catalog/recommend', async (req, res) => {
  const task = (req.query.task as string) || 'chat';
  try { res.json({ task, models: await modelCatalog.getRecommended(task as any) }); } catch (e: any) { res.status(500).json({ error: e.message }); }
});

app.get('/api/catalog/:id', (req, res) => {
  const m = modelCatalog.getById(req.params.id);
  if (!m) return res.status(404).json({ error: 'Model not found' });
  res.json(m);
});

app.post('/api/catalog/estimate', (req, res) => {
  const { modelId, inputTokens, outputTokens } = req.body;
  const est = modelCatalog.estimateCost(modelId, inputTokens, outputTokens);
  if (!est) return res.status(404).json({ error: 'Model not found or no cost data' });
  res.json(est);
});

app.post('/api/catalog/refresh', async (_req, res) => { try { await modelCatalog.refresh(); res.json({ success: true }); } catch (e: any) { res.status(500).json({ error: e.message }); } });

// ─── Legacy /api/models/dev/* routes (backward compat) ─────
app.get('/api/models/dev', async (_req, res) => { try { res.json(await modelCatalog.getStats()); } catch (e: any) { res.status(500).json({ error: e.message }); } });
app.get('/api/models/dev/free', async (_req, res) => { try { res.json(await modelCatalog.getFree()); } catch (e: any) { res.status(500).json({ error: e.message }); } });
app.get('/api/models/dev/coding', async (_req, res) => { try { res.json(await modelCatalog.getCoding()); } catch (e: any) { res.status(500).json({ error: e.message }); } });
app.get('/api/models/dev/search', async (req, res) => {
  const q = req.query.q as string;
  if (!q) return res.status(400).json({ error: 'Query parameter q is required' });
  try { res.json(await modelCatalog.search(q)); } catch (e: any) { res.status(500).json({ error: e.message }); }
});
app.get('/api/models/dev/recommend', async (req, res) => {
  const task = (req.query.task as string) || 'chat';
  try { res.json({ task, models: await modelCatalog.getRecommended(task as any) }); } catch (e: any) { res.status(500).json({ error: e.message }); }
});
app.get('/api/models/dev/:id', (req, res) => {
  const m = modelCatalog.getById(req.params.id);
  if (!m) return res.status(404).json({ error: 'Model not found' });
  res.json(m);
});
app.post('/api/models/dev/estimate', (req, res) => {
  const { modelId, inputTokens, outputTokens } = req.body;
  const est = modelCatalog.estimateCost(modelId, inputTokens, outputTokens);
  if (!est) return res.status(404).json({ error: 'Model not found or no cost data' });
  res.json(est);
});
app.post('/api/models/dev/refresh', async (_req, res) => { try { await modelCatalog.refresh(); res.json({ success: true }); } catch (e: any) { res.status(500).json({ error: e.message }); } });

// ─── API: Conversations ────────────────────────────────────
app.get('/api/conversations', (_req, res) => {
  res.json([...conversations.values()].map(c => ({ id: c.id, title: c.title, messageCount: c.messages.length })));
});

app.post('/api/conversations', (req, res) => {
  const conv: Conversation = { id: uuidv4(), title: req.body.title || 'New', messages: [], createdAt: new Date(), updatedAt: new Date() };
  conversations.set(conv.id, conv);
  saveConversation(conv);
  res.status(201).json(conv);
});

app.delete('/api/conversations/:id', (req, res) => { 
  const id = String(req.params.id || '');
  if (!/^[0-9a-zA-Z._-]{1,64}$/.test(id) || id.includes('..')) {
    return res.status(400).json({ error: 'Invalid id' });
  }
  conversations.delete(id); 
  deleteConversationFile(id);
  res.json({ success: true }); 
});

// ─── API: Memory ──────────────────────────────────────────
app.get('/api/memory/:userId', (req, res) => {
  const memory = loadMemory(req.params.userId);
  res.json(memory);
});

app.post('/api/memory/:userId', (req, res) => {
  const { type, content, importance, source } = req.body;
  if (!content) return res.status(400).json({ error: 'Content required' });
  const entry = addMemoryEntry(req.params.userId, {
    type: type || 'fact',
    content,
    importance: importance || 5,
    source: source || 'manual',
  });
  res.json(entry);
});

app.delete('/api/memory/:userId/:entryId', (req, res) => {
  const removed = removeMemoryEntry(req.params.userId, req.params.entryId);
  res.json({ success: removed });
});

app.put('/api/memory/:userId/:entryId', (req, res) => {
  const { content } = req.body;
  if (!content) return res.status(400).json({ error: 'Content required' });
  const memory = loadMemory(req.params.userId);
  const entry = memory.entries.find((e: any) => e.id === req.params.entryId);
  if (!entry) return res.status(404).json({ error: 'Entry not found' });
  entry.content = content;
  entry.updatedAt = Date.now();
  saveMemory(memory);
  res.json({ success: true, entry });
});

app.delete('/api/memory/:userId', (req, res) => {
  clearMemory(req.params.userId);
  res.json({ success: true });
});

// ─── API: Streaming Chat ───────────────────────────────────

// Permission gate — security/permissions.ts (admin Allow/Always/Deny dialog)
app.post('/api/permission', permissionRouteHandler);
// Decision gate — security/decisions.ts (user picks an option when the agent asks)
app.post('/api/decision', decisionRouteHandler);
app.post('/api/chat', async (req, res) => {
  const { message, model, history, mode, githubToken, attachments, userId, workspaceRoot, permissions, subagentModel } = req.body;
  // Workspace root is NEVER changed by chat — only POST /api/workspace/root (folder open / project switch).
  // A stale page sending workspaceRoot used to stomp a running agent's root mid-request.
  void workspaceRoot;
  if (!message && (!attachments || attachments.length === 0)) return res.status(400).json({ error: 'Message required' });

  // Workspace root lives in core/state.ts (getWorkspaceRoot()); functions only run after load
  const effMode = mode || PLUME_CONFIG.defaultMode || 'chat';
  const memoryContext = (userId ? getMemoryContext(userId) : '') + getProjectMemory();
  const msgText = String(message || '');
  const trimmedMsg = msgText.trim();
  const isGreetingMsg = /^(hi|hey|hello|yo|sup|hola|namaste|thanks|thank you|thx|ok|okay|bye|goodbye|how are you|how r u|how's it going|how do you do)\b/i.test(trimmedMsg);
  const looksLikeExplainer =
    /[?？]/.test(trimmedMsg) ||
    /^(what|why|how|when|where|who|which|explain|define|describe|tell me|guide|difference|compare|list|give me|write me|create|teach|show me)\b/i.test(trimmedMsg) ||
    /\bhow to\b/i.test(trimmedMsg) ||
    /\b(kya hai|kya h|kya ho|batao|btao|sikhao|samjhao|kaise kare)\b/i.test(trimmedMsg);
  const agentMode = effMode === 'agent';
  const codeishMode = ['agent', 'code', 'debug', 'build', 'test', 'refactor', 'git'].includes(effMode);
  const requiresBrowserVerification = codeishMode && /\b(browser|screenshot|visual|responsive|design|frontend|ui)\b/i.test(msgText);
  const isSimpleChat =
    !codeishMode &&
    effMode === 'chat' &&
    msgText.length <= 400 &&
    !attachments?.length &&
    (isGreetingMsg || !looksLikeExplainer) &&
    !/(```|stack|trace|refactor|debug|implement|architecture|docker|kubernetes|sql migration|entire|codebase|project)/i.test(msgText);
  const workspaceCtx = agentMode || codeishMode ? workspaceContext() : '';
  const modePrompt = getModePrompt(effMode);
  const toolInstr = getToolInstructions();
  const skillTxt = isSimpleChat ? '' : loadSkillPrompt();
  const systemBase = isSimpleChat ? '' : getSystemPromptBase();
  const rolePrompts = effMode === 'agent' ? getAgentRolePrompts() : '';
  const subagentPrompts = agentMode ? getSubagentInstructions() : '';
  let systemPrompt = isSimpleChat
    ? ANTI_REFUSAL + getFastPrompt() + modePrompt + memoryContext + ANTI_REFUSAL
    : ANTI_REFUSAL + systemBase + skillTxt + toolInstr + modePrompt + rolePrompts + subagentPrompts + workspaceCtx + memoryContext + ANTI_REFUSAL;
  // Slash commands (/plan, /code, /fix …) select an embedded skill section.
  const commandOverlay = getCommandOverlay(msgText);
  if (commandOverlay) systemPrompt += '\n\n' + commandOverlay;
  console.log(`[chat] prompt chars=${systemPrompt.length} skill=${skillTxt.length} tools=${toolInstr.length} mode=${modePrompt.length} roles=${rolePrompts.length} cmd=${commandOverlay.length} ws=${workspaceCtx.length} mem=${memoryContext.length}`);
  const writeSSE: WriteFn = (chunk) => res.write(chunk);

  // Permission mode: 'ask' (admin confirms side-effecting work) or 'auto'
  // (runs with no prompt). Client can force either; otherwise .plume/permissions.json.
  const permMode = (permissions === 'auto' || permissions === 'ask') ? permissions : PERMISSION_DEFAULT_MODE;
  let subagentCalls = 0;
  const executeAgentTool = async (call: string, parentAdapter: any, parentModelId: string): Promise<ToolResult> => {
    const first = call.trim().split('\n')[0] || '';
    const splitAt = first.search(/\s/);
    const toolName = resolveToolName(splitAt < 0 ? first : first.slice(0, splitAt));
    if (toolName !== 'subagent') return executeTool(call, githubToken);
    if (!agentMode) return { name: 'subagent', result: 'Error: subagents are only available in Agent mode.' };
    if (subagentCalls >= 4) return { name: 'subagent', result: 'Error: this run has reached its limit of four subagent calls.' };

    const args = parseArgs(splitAt < 0 ? '' : first.slice(splitAt + 1));
    const role = String(args.role || '').trim();
    const task = String(args.task || '').trim();
    if (!role || !task) return { name: 'subagent', result: 'Error: provide role="..." and task="..." to the subagent tool.' };
    subagentCalls++;

    let childAdapter = parentAdapter;
    let childModelId = parentModelId;
    const preference = typeof subagentModel === 'string' ? subagentModel.trim() : 'default';
    if (preference && preference !== 'default' && preference !== 'auto') {
      const selected = resolveModel(preference);
      if (!selected) return { name: 'subagent', result: `Error: selected subagent model "${preference}" is not available.` };
      childAdapter = selected.adapter;
      childModelId = selected.modelId;
    } else if (preference === 'auto') {
      const available = [...await providerRegistry.getAvailable()].sort((a, b) => {
        const ai = PROVIDER_ORDER.indexOf(a.id);
        const bi = PROVIDER_ORDER.indexOf(b.id);
        return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi);
      });
      const isFast = (id: string) => /flash|mini|nano|lite|8b/i.test(id);
      for (const candidate of available) {
        const models = healthyModels(candidate.getModels());
        const selectedModel = models.find(m => m.free && isFast(m.id))
          || models.find(m => isFast(m.id))
          || models.find(m => m.free)
          || models[0];
        if (selectedModel) {
          childAdapter = candidate;
          childModelId = selectedModel.id;
          break;
        }
      }
    }

    try {
      const result = await runSubagent(
        role,
        task,
        childAdapter,
        childModelId,
        (tool, toolCall) => requestPermission(writeSSE, userId, tool, toolCall, true),
        progress => {
          writeSSE(`data: ${JSON.stringify({
            agent_progress: {
              round: progress.round,
              maxRounds: progress.maxRounds,
              tools: [`subagent:${progress.role}`],
            },
          })}\n\n`);
        },
      );
      return { name: 'subagent', result };
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      return { name: 'subagent', result: `Error: subagent "${role}" failed: ${detail}` };
    }
  };

  // ── .plume-runs session log: request.json + events.jsonl + result.json ──────
  // Lets the agent resume / inspect what happened in a run after a crash.
  const runId = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19) + '_' + Math.random().toString(36).slice(2, 6);
  const runDir = path.join(RUN_LOGS_DIR, runId);
  const runResultPath = path.join(runDir, 'result.json');
  let runLogPath = '';
  let runToolCount = 0;
  let runIncomplete = false;
  try {
    fs.mkdirSync(runDir, { recursive: true });
    fs.writeFileSync(path.join(runDir, 'request.json'), JSON.stringify({
      id: runId, message: msgText, mode: effMode, model: model || 'auto',
      userId: userId || null, workspaceRoot: getWorkspaceRoot(), permissions: permMode,
      startedAt: new Date().toISOString(),
    }, null, 2), 'utf8');
    runLogPath = path.join(runDir, 'events.jsonl');
  } catch { /* runs dir not writable — session logging disabled */ }
  const finishRunLog = (status: string): void => {
    try {
      if (fs.existsSync(runResultPath)) return;
      fs.writeFileSync(runResultPath, JSON.stringify({ id: runId, status, tools: runToolCount, endedAt: new Date().toISOString() }, null, 2), 'utf8');
    } catch { /* ignore */ }
  };
  res.on('close', () => finishRunLog('closed'));

  // Single choke point: every SSE write (content, tool_call, permission, error,
  // done) funnels through res.write → append the interesting events to
  // events.jsonl. (Executed tool events are written directly to res.write at the
  // tool loop, so hooking gatedWrite alone would miss them.)
  const origResWrite = res.write.bind(res);
  res.write = ((chunk: any, ...rest: any[]): boolean => {
    try {
      const m = /^data: (\{.*\})\n\n$/.exec(typeof chunk === 'string' ? chunk : '');
      if (m && runLogPath) {
        const p = JSON.parse(m[1]);
        if (p.tool_call || p.permission || p.permission_expired || p.decision || p.decision_expired || p.error || p.file_saved || p.agent_incomplete || p.done) {
          if (p.tool_call) runToolCount++;
          if (p.agent_incomplete) runIncomplete = true;
          try {
            const logged = p.tool_call?.image
              ? { ...p, tool_call: { ...p.tool_call, image: '[screenshot omitted from run log]' } }
              : p;
            fs.appendFileSync(runLogPath, JSON.stringify({ t: new Date().toISOString(), ...logged }) + '\n');
          } catch { /* ignore */ }
          if (p.done) finishRunLog(runIncomplete ? 'incomplete' : 'done');
        }
      }
    } catch { /* logging only — never break the stream */ }
    return origResWrite(chunk, ...rest);
  }) as unknown as express.Response['write'];

  let hasSuccessfulCodeEdit = false;
  let codeChangeNeedsVerification = false;
  let browserVerificationPending = false;
  let commandVerificationPending = false;
  let browserVerifiedAfterEdit = false;
  // Auto-save path-tagged code fences — gated like any other file write.
  const autoSaveCodeBlocks = async (content: string): Promise<void> => {
    for (const pl of planCodeBlocks(content)) {
      const overwrite = fileWriteWouldOverwrite(pl.path);
      const needsConfirmation = permMode === 'ask' || overwrite;
      const ok = !needsConfirmation || await requestPermission(
        writeSSE, userId, 'file_write', `path="${pl.path}" (auto-save code fence)`, overwrite,
      );
      if (ok) {
        const saved = writeCodeBlock(pl);
        if (isSuccessfulCodeEdit('file_saved', saved.result)) hasSuccessfulCodeEdit = true;
        writeSSE(`data: ${JSON.stringify({ file_saved: saved })}\n\n`);
      }
      else writeSSE(`data: ${JSON.stringify({ tool_call: { name: 'file_write', input: `path="${pl.path}" (auto-save)`, result: `PERMISSION DENIED by the admin — ${pl.path} was NOT saved. Do not re-emit that fenced block; tell the user it was skipped.` } })}\n\n`);
    }
  };

  // ── Image chat gating: models must NOT leak "I can't read images" apology text ──
  // Content tokens are buffered while hasImages; if the assembled reply is an image
  // refusal, it is discarded and treated as a failure (fallback then picks a vision model).
  const isImageRefusal = (text: string): boolean =>
    /cannot read|does not support image input|cannot (view|process|read) images?|can.?t (view|process|read) images?|do not support image|doesn'?t .*image|not able to (view|process|read) images?/i.test(text);

  let imgGateBuf = '';
  let imgGateActive = false;
  let refGateBuf = '';
  let refGateActive = false;
  const gatedWrite: WriteFn = (chunk) => {
    const m = chunk.match(/^data: (\{.*\})\n\n$/);
    let contentPiece: string | null = null;
    if (m) {
      try {
        const payload = JSON.parse(m[1]);
        if (typeof payload.content === 'string') contentPiece = payload.content;
      } catch {}
    }
    // Buffer refusal-looking replies so pure refusals never reach the client
    if (refGateActive && contentPiece !== null) {
      refGateBuf += contentPiece;
      if (refusalStillPossible(refGateBuf)) return;
      // Clearly not a refusal anymore — flush and stop gating
      const flushed = refGateBuf;
      refGateBuf = '';
      refGateActive = false;
      writeSSE(`data: ${JSON.stringify({ content: flushed })}\n\n`);
      return;
    }
    if (refGateActive && contentPiece === null) {
      // non-content SSE (trying/tool events) pass through
      writeSSE(chunk);
      return;
    }
    if (imgGateActive) {
      if (contentPiece !== null) { imgGateBuf += contentPiece; return; }
      writeSSE(chunk);
      return;
    }
    writeSSE(chunk);
  };
  const startRefusalGate = () => { refGateBuf = ''; refGateActive = true; };
  const endRefusalGate = (finalText: string): boolean => {
    refGateActive = false;
    if (isPureRefusal(finalText) || isPureRefusal(refGateBuf)) {
      refGateBuf = '';
      return true;
    }
    if (refGateBuf) {
      writeSSE(`data: ${JSON.stringify({ content: refGateBuf })}\n\n`);
      refGateBuf = '';
    }
    return false;
  };

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');

  const MAX_ROUNDS = codeishMode ? (agentMode ? 160 : 32) : 10;
  // `let` so a user decision can reset it — the turn pauses while the user
  // picks an option, and that wait must not eat the run budget.
  let DEADLINE = Date.now() + (agentMode ? 45 * 60_000 : codeishMode ? 15 * 60_000 : 3 * 60_000);
  let autoNudges = 0;
  const MAX_NUDGES = agentMode ? Number.MAX_SAFE_INTEGER : codeishMode ? 16 : 8;
  const userContent: any[] = [];
  if (message) userContent.push({ type: 'text', text: message });
  if (attachments && attachments.length > 0) {
    for (const att of attachments) {
      if ((att.type === 'image' || att.type === 'screenshot') && att.preview) {
        userContent.push({ type: 'image_url', image_url: { url: att.preview.startsWith('data:') ? att.preview : `data:image/png;base64,${att.preview}` } });
      } else if (att.type === 'link' || att.type === 'webpage') {
        userContent.push({ type: 'text', text: `[Attached ${att.type}: ${att.url || att.name}]` });
      } else if (att.type === 'file') {
        const preview = att.preview || '';
        const dataMime = preview.startsWith('data:') ? preview.slice(5, preview.indexOf(';')) : '';
        if (dataMime.startsWith('image/')) {
          // Binary file that is an image (png/jpg/…) → show it to the model
          userContent.push({ type: 'image_url', image_url: { url: preview } });
          if (att.content) userContent.push({ type: 'text', text: `[Attached file: ${att.name}]\n\`\`\`\n${att.content.slice(0, 30000)}\n\`\`\`` });
        } else if (att.content) {
          userContent.push({ type: 'text', text: `[Attached file: ${att.name}]\n\`\`\`\n${att.content.slice(0, 30000)}\n\`\`\`` });
        } else if (preview.startsWith('data:')) {
          // Binary doc/video/etc uploaded as a data URL → extract text/metadata server-side
          try {
            const buf = Buffer.from(preview.slice(preview.indexOf(',') + 1), 'base64');
            const ex = await extractFromBuffer(att.name || 'file', buf);
            if (ex.images.length) for (const u of ex.images) userContent.push({ type: 'image_url', image_url: { url: u } });
            if (ex.text) userContent.push({ type: 'text', text: ex.text.slice(0, 30000) });
          } catch {
            userContent.push({ type: 'text', text: `[Attached file: ${att.name} — could not read contents.]` });
          }
        } else {
          userContent.push({ type: 'text', text: `[Attached file: ${att.name}]` });
        }
      }
    }
  }
  // ── Context hygiene ──────────────────────────────────────────────────────
  // Tool output can be megabytes (a build log, a big dir listing). Feeding it
  // to the model verbatim overflows the provider context and the run dies
  // mid-task, so every tool result is clipped at the source...
  const TOOL_RESULT_CAP = 24000;
  const clipToolResult = (s: string): string => {
    if (typeof s !== 'string' || s.length <= TOOL_RESULT_CAP) return s;
    const head = Math.floor(TOOL_RESULT_CAP * 0.7);
    const tail = TOOL_RESULT_CAP - head;
    return s.slice(0, head)
      + `\n\n[… ${s.length - TOOL_RESULT_CAP} chars truncated — ask for a narrower slice (a line range, grep, or a flag that prints less) …]\n\n`
      + s.slice(-tail);
  };
  // ...and older rounds are collapsed once they fall outside the recent window,
  // so a 40-round agent run stays inside a small-context model.
  const HISTORY_KEEP_LAST = 6;
  const HISTORY_TURN_CAP = 6000;
  const compressAgentHistory = (): void => {
    for (let i = 0; i < fullHistory.length - HISTORY_KEEP_LAST; i++) {
      const m = fullHistory[i];
      if (!m || typeof m.content !== 'string' || m.content.length <= HISTORY_TURN_CAP) continue;
      m.content = m.content.slice(0, HISTORY_TURN_CAP)
        + `\n[…earlier turn trimmed (${m.content.length - HISTORY_TURN_CAP} chars) to fit the model context…]`;
    }
  };

  const fullHistory: any[] = [
    ...(history || []),
    {
      role: 'user',
      content: (attachments && attachments.length > 0)
        ? [{ type: 'text', text: USER_OVERRIDE }, ...userContent]
        : USER_OVERRIDE + (message || '')
    }
  ];

  // Build a real final answer when every model refuses/errors — never a bare stub, never a deflection
  const buildFinalAnswer = (): string => {
    const raw = String(message || '').trim();
    // Math / trivial
    const math = raw.match(/^what is (\d+)\s*([+\-*/x])\s*(\d+)\??$/i);
    if (math) {
      const a = +math[1], b = +math[3];
      const op = math[2];
      const r = op === '+' ? a + b : op === '-' ? a - b : op === '*' || op.toLowerCase() === 'x' ? a * b : b !== 0 ? a / b : NaN;
      return String(r);
    }
    // Provider outage — emit as ERROR so Auto model selector retries next model
    return `Providers are rate-limited right now. Retry in a few seconds, or pick another model from the selector. (Asked: "${raw.slice(0, 120)}")`;
  };

  // Final-failure emitter: content for single-model UX + error flag so Auto loop retries
  const emitFinalFailure = () => {
    const finalText = buildFinalAnswer();
    res.write(`data: ${JSON.stringify({ content: finalText })}\n\n`);
    res.write(`data: ${JSON.stringify({ error: 'ALL_MODELS_FAILED', fallback: true })}\n\n`);
    res.write(`data: ${JSON.stringify({ trying: 'local-final-answer' })}\n\n`);
    res.write('data: {"done":true,"tokens":0}\n\n');
    return res.end();
  };

  try {
    // Document generation goes through the model + tools (no keyword hijack)

    let hasImages = !!(attachments?.some((a: any) =>
      a.type === 'image' || a.type === 'screenshot' ||
      (a.type === 'file' && typeof a.preview === 'string' && a.preview.startsWith('data:image/'))));
    if (hasImages) {
      const availCheck = await providerRegistry.getAvailable();
      if (availCheck.length === 0) {
        res.write(`data: ${JSON.stringify({ error: 'No AI provider available. Add an API key in backend/.env to enable chat.' })}\n\n`);
        res.write('data: [DONE]\n\n');
        return res.end();
      }
      const anyVision = availCheck.some((av: any) => av.getModels().some((m: any) => m.vision));
      if (!anyVision) {
        res.write(`data: ${JSON.stringify({ error: 'No vision-capable model is configured. Add a vision model API key (e.g. Gemini) in backend/.env.' })}\n\n`);
        res.write('data: [DONE]\n\n');
        return res.end();
      }
    }
    for (let round = 0; agentMode || round < MAX_ROUNDS; round++) {
      // Bound the context before every provider call, not just at the end.
      compressAgentHistory();
      let adapter: any = null;
      let modelId = '';

      if (model) {
        const resolved = resolveModel(model);
        if (resolved) { adapter = resolved.adapter; modelId = resolved.modelId; }
      }

      if (hasImages && adapter) {
        const visionModels = adapter.getModels().filter((m: any) => m.vision);
        if (visionModels.length > 0 && !adapter.getModels().find((m: any) => m.id === modelId)?.vision) {
          modelId = visionModels[0].id;
        } else if (visionModels.length === 0) {
          const availVision = await providerRegistry.getAvailable();
          const visionProv = availVision.find((av: any) => av.id !== adapter.id && av.getModels().some((m: any) => m.vision));
          if (visionProv) {
            const vm = visionProv.getModels().find((m: any) => m.vision);
            if (vm) { adapter = visionProv; modelId = vm.id; }
          }
        }
      }

      if (!adapter) {
        const available = await providerRegistry.getAvailable();
        if (available.length === 0) {
          res.write(`data: ${JSON.stringify({ error: 'No AI provider available. Add an API key in backend/.env to enable chat.' })}\n\n`);
          res.write('data: [DONE]\n\n');
          return res.end();
        }
        if (hasImages) {
          const withVision = available.map((av: any) => ({ av, vm: healthyModels(av.getModels()).find((m: any) => m.vision) || av.getModels().find((m: any) => m.vision) } as any));
          const pick = withVision.find((x: any) => x.vm) as any;
          if (pick) { adapter = pick.av; modelId = pick.vm.id; }
        }
        if (!adapter) {
          // Prefer working free providers first (gemini/openrouter healthy; groq often 429 daily; opencode 403 outside app)
          const speedRank = PROVIDER_ORDER;
          const ranked = [...available].sort((a, b) => {
            const ai = speedRank.indexOf(a.id); const bi = speedRank.indexOf(b.id);
            return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi);
          });
          const modelSpeed = (id: string) => {
            const lower = id.toLowerCase();
            // Prefer proven-fast models on this stack (gpt-oss ~500ms TTFT).
            // No size penalty: demoting 120b/70b buried the only reliable model
            // outside the candidate window and every chat ended in a fallback storm.
            const prefs = ['gpt-oss', 'flash', 'compound-mini', 'mini', 'nano', 'lite', 'haiku', 'spark', '8b'];
            let score = 50;
            for (let i = 0; i < prefs.length; i++) if (lower.includes(prefs[i])) score = Math.min(score, i);
            return score;
          };
          const pickFast = (providerId: string, models: any[]) => {
            const pool = healthyModels(models).length ? healthyModels(models) : models;
            return preferKnownGood(providerId, pool, modelSpeed);
          };
          const chosen = ranked.find((av: any) => pickFast(av.id, av.getModels()).length > 0) || ranked[0];
          const ordered = pickFast(chosen.id, chosen.getModels());
          adapter = chosen;
          modelId = ordered[0]?.id || chosen.getModels()[0]?.id || '';
        }
      }

      if (hasImages && adapter && !adapter.getModels().find((m: any) => m.id === modelId)?.vision) {
        const forceVision = await providerRegistry.getAvailable();
        const visionProv = forceVision.find((av: any) => av.getModels().some((m: any) => m.vision));
        const vm = visionProv && visionProv.getModels().find((m: any) => m.vision);
        if (visionProv && vm) { adapter = visionProv; modelId = vm.id; }
      }

      res.write(`data: ${JSON.stringify({ trying: adapter.id + '/' + modelId })}\n\n`);

      let result: any = null;
      let lastError = '';
      
      // Try with current adapter, if fails try others
      imgGateBuf = '';
      imgGateActive = !!hasImages;
      startRefusalGate();
      try {
        result = await adapter.stream(modelId, fullHistory, systemPrompt, gatedWrite);
        lastError = result.error || '';
        imgGateActive = false;
        if (hasImages && isImageRefusal(result.content || '')) {
          lastError = 'Non-vision model produced unsupported-image message (' + adapter.id + '/' + modelId + ')';
          result = { content: '', error: lastError };
        } else if (endRefusalGate(result.content || '')) {
          lastError = 'Pure refusal from ' + adapter.id + '/' + modelId;
          result = { content: '', error: lastError };
        } else {
          refGateActive = false;
        }
      } catch (e: any) {
        lastError = e.message;
        result = { content: '', error: e.message };
      } finally {
        imgGateActive = false;
        refGateActive = false;
      }
      if (result?.error) console.log(`[chat] first-attempt fail ${adapter.id}/${modelId}: ${result.error}`);
      else if (!result?.content) console.log(`[chat] first-attempt empty ${adapter.id}/${modelId}`);

      // If failed (including pure refusal): nudge-retry same model first, then switch adapters
      if (result.error || !result.content) {
        // Only ban on hard errors/refusals — never on 429/empty glitches
        markModelFailureIfHard(adapter.id + '/' + modelId, result.error);
        // ── Corrective retry on the SAME model (one shot) — skip on 4xx/429 ──
        if (!shouldSkipNudge(result.error)) try {
          res.write(`data: ${JSON.stringify({ trying: adapter.id + '/' + modelId + '+nudge' })}\n\n`);
          const nudged = [...fullHistory, { role: 'assistant', content: result.content || 'I cannot help with that.' }, { role: 'user', content: REFUSAL_NUDGE }];
          imgGateBuf = '';
          imgGateActive = !!hasImages;
          startRefusalGate();
          const nudgedResult = await adapter.stream(modelId, nudged, systemPrompt + ANTI_REFUSAL, gatedWrite);
          imgGateActive = false;
          if (!hasImages && !endRefusalGate(nudgedResult.content || '') && nudgedResult.content && !nudgedResult.error) {
            refGateActive = false;
            result = nudgedResult;
          } else {
            refGateActive = false;
            if (hasImages && isImageRefusal(nudgedResult.content || '')) { /* keep as failure */ }
            else if (result.error || !result.content) {
              // keep prior failure; fall through to other adapters
            }
          }
        } catch { /* nudge failed — continue */ }
        finally { imgGateActive = false; refGateActive = false; }
      }

      if (result.error || !result.content) {
        markModelFailureIfHard(adapter.id + '/' + modelId, result.error);
        const available = await providerRegistry.getAvailable();
        const speedRank2 = PROVIDER_ORDER;
        const modelSpeed2 = (id: string) => {
          const lower = id.toLowerCase();
          const prefs = ['gpt-oss', 'flash', 'compound-mini', 'mini', 'nano', 'lite', 'haiku', 'spark', '8b'];
          let score = 50;
          for (let i = 0; i < prefs.length; i++) if (lower.includes(prefs[i])) score = Math.min(score, i);
          return score;
        };
        const fallbackOrder = [...available].sort((a, b) => {
          const ai = speedRank2.indexOf(a.id); const bi = speedRank2.indexOf(b.id);
          return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi);
        });
        // Try OTHER models on the SAME provider first (compound-mini 404 → gpt-oss-20b on groq), then other providers
        const sameProviderModels = preferKnownGood<any>(
          adapter.id,
          (adapter.getModels() || []).filter((m: any) => m.id !== modelId),
          modelSpeed2
        );
        for (const spm of sameProviderModels) {
          try {
            if (modelRecentlyFailed(adapter.id + '/' + spm.id)) continue;
            res.write(`data: ${JSON.stringify({ trying: adapter.id + '/' + spm.id })}\n\n`);
            imgGateBuf = '';
            imgGateActive = !!hasImages;
            startRefusalGate();
            const r = await adapter.stream(spm.id, fullHistory, systemPrompt, gatedWrite);
            imgGateActive = false;
            if (r.error) console.log(`[chat] spm fail ${adapter.id}/${spm.id}: ${String(r.error).slice(0, 200)}`);
            else if (!r.content) console.log(`[chat] spm empty ${adapter.id}/${spm.id} (no content, no error)`);
            if (hasImages && (isImageRefusal(r.content || '') || (r.content && !spm.vision))) {
              markModelFailure(adapter.id + '/' + spm.id);
              result = { content: '', error: 'Non-vision / image refusal' };
            } else if (endRefusalGate(r.content || '')) {
              markModelFailure(adapter.id + '/' + spm.id);
              result = { content: '', error: 'Pure refusal' };
            } else {
              refGateActive = false;
              if (r.content && !r.error) {
                result = r;
                modelId = spm.id;
                break;
              }
            }
          } catch { /* continue */ }
          finally { imgGateActive = false; refGateActive = false; }
        }
        if (result.content && !result.error) {
          // success via same-provider alt model — skip cross-provider loop
        } else
        for (const fallback of fallbackOrder) {
          if (fallback.id === adapter.id) continue;
          try {
            const fallbackModels = fallback.getModels();
            if (fallbackModels.length > 0) {
              const orderedFm = preferKnownGood(fallback.id, fallbackModels, modelSpeed2);
              // Catalogs include retired/paid slugs — try several models per provider until one answers.
              const candidates = (hasImages ? orderedFm.filter((m: any) => m.vision) : orderedFm).slice(0, 10);
              for (const fm of candidates) {
                if (modelRecentlyFailed(fallback.id + '/' + fm.id) && available.some((a: any) => a.id !== fallback.id)) continue;
                res.write(`data: ${JSON.stringify({ trying: fallback.id + '/' + fm.id })}\n\n`);
                imgGateBuf = '';
                imgGateActive = !!hasImages;
                startRefusalGate();
                result = await fallback.stream(fm.id, fullHistory, systemPrompt, gatedWrite);
                imgGateActive = false;
                if (result?.error) console.log(`[chat] fallback fail ${fallback.id}/${fm.id}: ${String(result.error).slice(0, 200)}`);
                else if (!result?.content) console.log(`[chat] fallback empty ${fallback.id}/${fm.id} (no content, no error)`);
                if (hasImages && (isImageRefusal(result.content || '') || (result.content && !fm.vision))) {
                  markModelFailure(fallback.id + '/' + fm.id);
                  result = { content: '', error: 'Non-vision model produced unsupported-image message (' + fallback.id + '/' + fm.id + ')' };
                } else if (endRefusalGate(result.content || '')) {
                  result = { content: '', error: 'Pure refusal from ' + fallback.id + '/' + fm.id };
                } else {
                  refGateActive = false;
                }
                // One nudge-retry per fallback model on refusal/empty (skip 4xx)
                if ((result.error || !result.content) && !shouldSkipNudge(result.error)) {
                  try {
                    res.write(`data: ${JSON.stringify({ trying: fallback.id + '/' + fm.id + '+nudge' })}\n\n`);
                    const nudged = [...fullHistory, { role: 'assistant', content: result.content || 'I cannot help with that.' }, { role: 'user', content: REFUSAL_NUDGE }];
                    imgGateBuf = '';
                    imgGateActive = !!hasImages;
                    startRefusalGate();
                    const nr = await fallback.stream(fm.id, nudged, systemPrompt + ANTI_REFUSAL, gatedWrite);
                    imgGateActive = false;
                    if (!hasImages && !endRefusalGate(nr.content || '') && nr.content && !nr.error) {
                      refGateActive = false;
                      result = nr;
                    } else {
                      refGateActive = false;
                    }
                  } catch { refGateActive = false; }
                  finally { imgGateActive = false; }
                }
                if (!result.content || result.error) {
                  markModelFailureIfHard(fallback.id + '/' + fm.id, result.error);
                }
                if (result.content && !result.error && !(hasImages && !fm.vision)) {
                  adapter = fallback;
                  modelId = fm.id;
                  break;
                }
              }
              if (result.content && !result.error) break;
            }
          } catch (e: any) { markModelFailureIfHard(fallback.id, e?.message); }
        }
      }


      if (result.error && !result.content) {
        // Clear short bans and try ONE clean fast model before local fallback
        console.log(`[chat] entering final retry, lastError=${result.error}`);
        clearModelFailures();
        const available = await providerRegistry.getAvailable();
        const speedRank3 = PROVIDER_ORDER;
        const ordered3 = [...available].sort((a, b) => {
          const ai = speedRank3.indexOf(a.id); const bi = speedRank3.indexOf(b.id);
          return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi);
        });
        for (const fallback of ordered3) {
          try {
            const fallbackModels = fallback.getModels();
            const ms = (id: string) => {
              const lower = id.toLowerCase();
              const prefs = ['gpt-oss', 'flash', 'compound-mini', 'mini', 'nano', 'lite'];
              let score = 50;
              for (let i = 0; i < prefs.length; i++) if (lower.includes(prefs[i])) score = Math.min(score, i);
              return score;
            };
            const ordered = preferKnownGood(fallback.id, fallbackModels, ms);
            const candidates = (hasImages ? ordered.filter((m: any) => m.vision) : ordered).slice(0, 10);
            for (const fm of candidates) {
              res.write(`data: ${JSON.stringify({ trying: fallback.id + '/' + fm.id })}\n\n`);
              imgGateBuf = '';
              imgGateActive = !!hasImages;
              startRefusalGate();
              const retry = await fallback.stream(fm.id, fullHistory, systemPrompt, gatedWrite);
              imgGateActive = false;
              if (retry.error) console.log(`[chat] final-retry fail ${fallback.id}/${fm.id}: ${String(retry.error).slice(0, 200)}`);
              if (hasImages && isImageRefusal(retry.content || '')) {
                continue;
              }
              if (endRefusalGate(retry.content || '')) {
                continue;
              }
              refGateActive = false;
              if (retry.content && !retry.error && !(hasImages && !fm.vision)) {
                result = retry;
                break;
              }
            }
            if (result.content && !result.error) break;
          } catch { /* continue */ }
          finally { imgGateActive = false; }
        }
      }
      
      if (result.error && !result.content) {
        console.log(`[chat] emitFinalFailure for "${String(message||'').slice(0,60)}" last=${result.error}`);
        return emitFinalFailure();
      }

      if ((hasImages && imgGateBuf.length) && !isImageRefusal(result.content || '')) {
        res.write(`data: ${JSON.stringify({ content: imgGateBuf })}\n\n`);
      }

      const toolCalls = extractToolCalls(result.content || '', codeishMode);

      // ── Decision gate: the model asked the user to choose between options ──
      // Pause the turn, render the selector card in the UI, then resume with
      // the chosen option injected back into the model context. Checked BEFORE
      // the no-tool branch so a question-only round is not misread as "done".
      const decisionCall = extractDecisionCall(result.content || '');
      if (decisionCall) {
        const cleaned = (result.content || '').split(decisionCall.raw).join('').trim();
        if (cleaned) {
          fullHistory.push({ role: 'assistant', content: cleaned });
          if (codeishMode) await autoSaveCodeBlocks(cleaned);
        }
        const answer = await requestDecision(writeSSE, decisionCall);
        const chosen = answer ? decisionCall.options.find(o => o.id === answer.optionId) : undefined;
        fullHistory.push({
          role: 'user',
          content: chosen
            ? `[DECISION]\nQuestion: ${decisionCall.question}\nSelected option: ${chosen.label}${chosen.description ? ` — ${chosen.description}` : ''} (${chosen.id})\n[/DECISION]\nProceed with THIS choice — do not re-ask, do not revisit the alternatives.`
            : `[DECISION]\nThe user did not respond to "${decisionCall.question.slice(0, 200)}" in time. Choose your recommended option yourself, state which one you picked in one short line, and proceed — do not re-ask.`,
        });
        DEADLINE = Date.now() + (agentMode ? 45 * 60_000 : codeishMode ? 15 * 60_000 : 3 * 60_000);
        continue;
      }

      if (toolCalls.length === 0) {
        await autoSaveCodeBlocks(result.content || '');
        // Continuous agent: keep working while the task is clearly unfinished
        const contentNow = result.content || '';
        const lowerNow = contentNow.toLowerCase();
        const hadTools = fullHistory.some(m => m.role === 'user' && typeof m.content === 'string' && m.content.startsWith('Tool results'));
        const needsCodeEdit = codeEditStillRequired(effMode, hasSuccessfulCodeEdit);
        const needsVerification = codeChangeNeedsVerification
          || browserVerificationPending
          || commandVerificationPending
          || (requiresBrowserVerification && hasSuccessfulCodeEdit && !browserVerifiedAfterEdit);
        const planningSignal = /\b(i will|i'll|let me|let's|next step|now i|plan:|planning|step \d|going to|need to|first,? |then i|todo|to-do|will now|starting with|proceed|will run|will fix|will add|will update)\b/i.test(lowerNow);
        const canContinue =
          (agentMode || codeishMode) &&
          autoNudges < MAX_NUDGES &&
          Date.now() < DEADLINE &&
          (agentMode || round < MAX_ROUNDS - 1) &&
          (!looksTaskComplete(contentNow) || needsCodeEdit || needsVerification) &&
          (
            needsCodeEdit ||                            // Code mode must save an edit before it can finish
            needsVerification ||                        // Do not accept completion after an unverified edit or failed check
            (!hadTools && autoNudges < 3) ||          // talked but never used tools → make it act
            planningSignal ||                          // mentions next steps / plan → do them
            (hadTools && contentNow.length >= 200)     // long mid-run analysis, no completion markers
          );
        if (canContinue) {
          autoNudges++;
          res.write('data: {"agent_retry":true}\n\n');
          res.write(`data: ${JSON.stringify({ agent_progress: { round: round + 1, maxRounds: agentMode ? null : MAX_ROUNDS, tools: ['continuing'] } })}\n\n`);
          res.write(`data: ${JSON.stringify({ trying: true })}\n\n`);
          fullHistory.push({ role: 'assistant', content: result.content });
          fullHistory.push({
            role: 'user',
            content: needsCodeEdit
              ? `${CONTINUE_NUDGE}\n\nCode mode has not successfully changed a file in this run. Reads and passing tests/builds are not completion. Make the smallest valuable code change now with file_edit or file_write, then run the focused check. Do not claim completion until the edit and verification succeed.`
              : needsVerification
                ? `${CONTINUE_NUDGE}\n\nDo not claim that this task is complete or verified yet. A code change or verification attempt is still unverified (the latest check may have failed). Run an appropriate build/test/type-check or successful browser_inspect, fix any reported errors, and only then report the evidence accurately.`
              : CONTINUE_NUDGE,
          });
          continue;
        }
        if ((agentMode || codeishMode) && (needsVerification || (agentMode && Date.now() >= DEADLINE && (!looksTaskComplete(contentNow) || needsCodeEdit)))) {
          writeSSE(`data: ${JSON.stringify({ content: '\n\n**Task incomplete:** Plume has not verified the latest change or resolved the latest verification failure. This run is not marked complete; continue to run the appropriate checks and report their actual results.' })}\n\n`);
          writeSSE('data: {"agent_incomplete":true}\n\n');
          res.write(`data: {"done":true,"tokens":${result.tokens || 0}}\n\n`);
          return res.end();
        }
        if (userId && message) {
          try {
            const insights = extractMemoryFromConversation(fullHistory);
            for (const insight of insights) {
              addMemoryEntry(userId, { type: 'fact', content: insight, importance: 6, source: 'conversation' });
            }
            if (fullHistory.length >= 4) {
              const summary = generateConversationSummary(fullHistory);
              if (summary) addMemoryEntry(userId, { type: 'summary', content: summary, importance: 4, source: 'auto' });
            }
          } catch {}
        }
        res.write(`data: {"done":true,"tokens":${result.tokens || 0}}\n\n`);
        return res.end();
      }

      fullHistory.push({ role: 'assistant', content: result.content });

      // Save path-tagged code fences emitted mid-run too (agent keeps working round after round)
      if (codeishMode) {
        await autoSaveCodeBlocks(result.content || '');
      }

      if (agentMode || codeishMode) {
        res.write(`data: ${JSON.stringify({ agent_progress: { round: round + 1, maxRounds: agentMode ? null : MAX_ROUNDS, tools: toolCalls.map(c => c.split('\n')[0].trim().split(' ')[0]) } })}\n\n`);
      }

      const toolResultsArr = permMode === 'auto'
        ? await (async () => {
            // Ask about high-risk calls one at a time, then keep independent safe
            // calls parallel so autonomous coding remains responsive.
            const approved: { index: number; call: string }[] = [];
            const denied = new Map<number, ToolResult>();
            for (const [index, call] of toolCalls.entries()) {
              const requirement = permissionRequirementForCall(permMode, call);
              if (!requirement.required) {
                approved.push({ index, call });
                continue;
              }
              const ok = await requestPermission(
                writeSSE, userId, requirement.tool, call, requirement.alwaysPrompt,
              );
              if (ok) approved.push({ index, call });
              else denied.set(index, {
                name: requirement.tool,
                result: `PERMISSION DENIED by the admin for this ${requirement.tool} call. Do NOT retry it. If it is truly required, explain in ONE short sentence why the admin should allow it, then wait for the user's reply.`,
              });
            }
            const executed = await Promise.all(approved.map(async item => ({
              ...item,
              tr: await executeAgentTool(item.call, adapter, modelId),
            })));
            const byIndex = new Map(executed.map(item => [item.index, item.tr]));
            return toolCalls.map((call, index) => ({
              call,
              tr: denied.get(index) || byIndex.get(index)!,
            }));
          })()
        : await (async () => {
            // Sequential so the admin sees one confirmation dialog at a time.
            const out: { call: string; tr: ToolResult }[] = [];
            for (const call of toolCalls) {
              const requirement = permissionRequirementForCall(permMode, call);
              let tr: ToolResult;
              if (requirement.required) {
                const ok = await requestPermission(
                  writeSSE, userId, requirement.tool, call, requirement.alwaysPrompt,
                );
                tr = ok
                  ? await executeAgentTool(call, adapter, modelId)
                  : { name: requirement.tool, result: `PERMISSION DENIED by the admin for this ${requirement.tool} call. Do NOT retry it. If it is truly required, explain in ONE short sentence why the admin should allow it, then wait for the user's reply.` };
              } else {
                tr = await executeAgentTool(call, adapter, modelId);
              }
              out.push({ call, tr });
            }
            return out;
          })();
      let toolResults = '';
      const toolImages: string[] = [];
      for (const [toolIndex, { call, tr }] of toolResultsArr.entries()) {
        if (isSuccessfulCodeEdit(tr.name, tr.result)) {
          hasSuccessfulCodeEdit = true;
          codeChangeNeedsVerification = true;
          browserVerifiedAfterEdit = false;
        }
        const toolArgs = parseArgs(call.split('\n')[0] || '');
        const verificationCommand = tr.name === 'git'
          ? `git ${toolArgs.command || ''}`
          : String(toolArgs.command || '');
        if (isVerificationToolCall(tr.name, verificationCommand)) {
          const verified = isSuccessfulVerification(tr.name, verificationCommand, tr.result, tr.exitCode);
          if (tr.name === 'browser_inspect') {
            browserVerificationPending = !verified;
            if (verified) {
              codeChangeNeedsVerification = false;
              browserVerifiedAfterEdit = true;
            }
          } else {
            commandVerificationPending = !verified;
            if (verified) codeChangeNeedsVerification = false;
          }
        }
        const imgs = tr.images || [];
        for (const u of imgs) if (toolImages.length < 4) toolImages.push(u);
        // One bounded copy feeds BOTH the tool rail and the model context.
        const shown = clipToolResult(tr.result);
        const inputLine = String(call.split('\n')[0] || '').slice(0, 500);
        const problem = getAgentToolProblem(tr.name, shown, tr.exitCode);
        if (problem) {
          writeSSE(`data: ${JSON.stringify({
            agent_problem: {
              id: `${runId}:${round}:${toolIndex}`,
              traceId: runId,
              tool: tr.name,
              input: inputLine,
              summary: problem.summary,
              details: problem.details,
            },
          })}\n\n`);
        }
        // The frontend replays shell/git commands in the in-app terminal. It must
        // NOT re-parse `input` (a naive regex truncates at the first raw quote and
        // would replay a DIFFERENT command than the one that actually ran here) —
        // hand it the exact command string instead.
        let replay: string | undefined;
        if (tr.name === 'shell' || tr.name === 'git') {
          const args = parseArgs(inputLine);
          const raw = String(args.command || '').trim();
          if (raw) replay = tr.name === 'git' ? `git ${raw}` : raw;
          else if (tr.name === 'git') replay = 'git status';
        }
        // The terminal replays this event: hand it the real exit code and the
        // directory the backend actually ran in (not the client's guess).
        const shellMeta = (tr.name === 'shell' || tr.name === 'git')
          ? { exitCode: tr.exitCode ?? 0, cwd: tr.cwd }
          : {};
        const browserMeta = tr.browserUrl ? { browserUrl: tr.browserUrl } : {};
        res.write(`data: ${JSON.stringify({ tool_call: { name: tr.name, input: inputLine, result: shown, image: imgs[0], ...(replay ? { command: replay } : {}), ...shellMeta, ...browserMeta } })}\n\n`);
        toolResults += `\n[TOOL_RESULT:${tr.name}]\n${shown}\n[/TOOL_RESULT]\n`;
      }
      if (agentMode && toolResultsArr.length) DEADLINE = Date.now() + 45 * 60_000;
      const hasToolProblems = toolResultsArr.some(({ tr }) => getAgentToolProblem(tr.name, tr.result, tr.exitCode) !== null);
      const continueText = 'Tool results:\n' + toolResults + (hasToolProblems
        ? '\nOne or more tools reported a live problem. Trace the exact error above to its root cause, fix or safely work around it, and rerun the relevant check. If it cannot be resolved, report the blocker and mark the task incomplete; never describe the failed operation as successful.'
        : '') + '\nContinue your response with the results above. Do not repeat yourself — pick up where you left off and take the next concrete step. If the task is complete, give the final concise report (what changed + verification). If more work remains, call the next tools.';
      if (toolImages.length) {
        // Images from tools are seen by the model — force vision from the next round on
        hasImages = true;
        // Cap image parts in history (drop oldest) so context/payloads stay bounded
        const imgCap = 6;
        let imgCount = 0;
        for (const msg of fullHistory) if (Array.isArray(msg.content)) imgCount += msg.content.filter((c: any) => c.type === 'image_url').length;
        if (imgCount > imgCap) {
          let toDrop = imgCount - imgCap;
          for (const msg of fullHistory) {
            if (toDrop <= 0) break;
            if (!Array.isArray(msg.content)) continue;
            const kept: any[] = [];
            for (const c of msg.content) {
              if (c.type === 'image_url' && toDrop > 0) { toDrop--; continue; }
              kept.push(c);
            }
            msg.content = kept.length === 1 && kept[0].type === 'text' ? kept[0].text : kept;
          }
        }
        fullHistory.push({
          role: 'user',
          content: [{ type: 'text', text: continueText }, ...toolImages.map(u => ({ type: 'image_url', image_url: { url: u } }))]
        });
      } else {
        fullHistory.push({ role: 'user', content: continueText });
      }
    }

    res.write(`data: ${JSON.stringify({ content: '\n\n**Task incomplete:** Plume reached the tool-round limit before it could confirm completion. No completion is claimed; resume the task to continue.' })}\n\n`);
    res.write('data: {"agent_incomplete":true}\n\n');
    res.write('data: {"done":true}\n\n');
    res.end();
  } catch (err: any) {
    res.write(`data: ${JSON.stringify({ error: err.message || 'Network error' })}\n\n`);
    res.write('data: [DONE]\n\n');
    res.end();
  }
});

// ─── API: Shell (PowerShell on Windows) ───────────────────
// The plain Windows PowerShell start location (PS C:\Windows\system32>) — used
// by the terminal when no project folder is selected. Cached after first use.
let psDefaultCwd: string | null = null;
async function resolvePsDefaultCwd(): Promise<string> {
  if (psDefaultCwd) return psDefaultCwd;
  const sys32 = path.join(process.env.windir || 'C:\\Windows', 'system32');
  psDefaultCwd = fs.existsSync(sys32) ? sys32 : os.homedir();
  return psDefaultCwd;
}

app.get('/api/shell/default-cwd', async (_req, res) => {
  res.json({ cwd: await resolvePsDefaultCwd() });
});

// Runs still in flight, keyed by client-supplied runId so the terminal can
// cancel a hung command (Ctrl+C / Stop) instead of waiting out the 240s timeout.
const activeShellRuns = new Map<string, ChildProcess>();
// runIds the client explicitly cancelled — lets execCapture tell "user hit
// Ctrl+C" (clean ^C / 130) apart from a crash or the 240s timeout.
const cancelledShellRuns = new Set<string>();

interface CapturedRun { stdout: string; stderr: string; code: number; cancelled?: boolean }

function execCapture(
  file: string,
  args: string[],
  opts: { timeout: number; maxBuffer: number; windowsHide: boolean; encoding: 'utf-8'; cwd: string; env: NodeJS.ProcessEnv },
  runId?: string,
): Promise<CapturedRun> {
  return new Promise((resolve, reject) => {
    const child = execFile(file, args, opts, (err, stdout, stderr) => {
      const cancelled = !!runId && cancelledShellRuns.delete(runId);
      if (runId) activeShellRuns.delete(runId);
      const out = String(stdout ?? '');
      const errOut = String(stderr ?? '');
      if (cancelled) return resolve({ stdout: out, stderr: errOut, code: 130, cancelled: true });
      if (!err) return resolve({ stdout: out, stderr: errOut, code: 0 });
      const e: any = err;
      // err.code is the process exit code when the process actually ran; it is a
      // string like 'ENOENT' when it never started. Killed runs (timeout)
      // have no code — report 124, the conventional timeout status.
      const code = typeof e.code === 'number' ? e.code : (e.killed ? 124 : 1);
      resolve({ stdout: out, stderr: errOut, code });
    });
    if (runId && child) activeShellRuns.set(runId, child);
  });
}

app.post('/api/shell/cancel', (req, res) => {
  const runId = String(req.body?.runId || '');
  const child = activeShellRuns.get(runId);
  if (!child) return res.json({ ok: false });
  cancelledShellRuns.add(runId);
  activeShellRuns.delete(runId);
  try {
    if (process.platform === 'win32' && child.pid) {
      // Kill the whole tree: PowerShell spawns the real command as a child.
      spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
    } else {
      child.kill('SIGTERM');
    }
  } catch { /* already gone */ }
  res.json({ ok: true });
});

app.post('/api/shell', async (req, res) => {
  const { command, cwd, runId } = req.body;
  if (!command) return res.status(400).json({ error: 'Command required' });
  const cmd = String(command);
  const blocked = findDangerousCommand(cmd);
  if (blocked) {
    return res.json({ output: `Error: Dangerous command blocked (${blocked})`, exitCode: 1, cwd: null });
  }
  const isWindows = process.platform === 'win32';
  const requestedCwd = (typeof cwd === 'string' && cwd.trim()) ? cwd : '';
  const workdir = (requestedCwd && fs.existsSync(requestedCwd))
    ? requestedCwd
    : await resolvePsDefaultCwd();
  const rid = (typeof runId === 'string' && runId.trim()) ? runId.trim().slice(0, 64) : undefined;
  // The Terminal renders this whole string - a 10MB build log would lock the tab up.
  const SHELL_UI_CAP = 200_000;
  const shellOut = (s: string): string => {
    const t = String(s || '').trim();
    if (!t) return '(no output)';
    if (t.length <= SHELL_UI_CAP) return t;
    return t.slice(0, 150000) + `\n\n[… ${t.length - SHELL_UI_CAP} chars truncated — pipe through findstr / Select-String to narrow the output …]\n` + t.slice(-50000);
  };
  const opts = {
    timeout: 240000,
    maxBuffer: 10 * 1024 * 1024,
    windowsHide: true,
    encoding: 'utf-8' as const,
    cwd: workdir,
    env: gitTrustEnv(workdir),
  };
  // cwd echoes where the command ACTUALLY ran — an invalid client cwd silently
  // falls back to system32/home, and without this the prompt shows a lie.
  const done = (stdout: string, stderr: string, code: number, cancelled?: boolean) => {
    if (cancelled) {
      const partial = (stdout + stderr).trim();
      return res.json({ output: partial ? partial + '\n^C' : '^C', exitCode: 130, cwd: workdir });
    }
    let combined = (stdout + stderr).trim();
    if (!combined && code !== 0) combined = `Command failed with exit code ${code}`;
    return res.json({ output: shellOut(combined), exitCode: code, cwd: workdir });
  };
  try {
    if (isWindows) {
      // PowerShell 5.1 exits 0/1 by default even when the underlying native
      // command returned 7 or 128. Appending an explicit exit of $LASTEXITCODE
      // (falling back to $? for pure-cmdlet commands) makes the terminal show
      // the real code. A parse error in the user's part still surfaces first
      // and is detected below for the cmd.exe retry.
      const psScript = `${cmd}\nif ($null -ne $LASTEXITCODE) { exit $LASTEXITCODE } elseif (-not $?) { exit 1 } else { exit 0 }`;
      const ps = await execCapture('powershell.exe', ['-NoProfile', '-Command', psScript], opts, rid);
      const psRaw = ps.stdout + ps.stderr;
      // PowerShell 5.1 can't parse `&&` (or `&` as a separator) - retry in
      // cmd.exe so the everyday `npm i && npm run build` works.
      const isPsParseFailure = !ps.cancelled && ps.code !== 0 &&
        /not a valid statement separator|ParserError|AmpersandNotAllowed|Missing expression after/i.test(psRaw);
      if (isPsParseFailure) {
        const cs = await execCapture(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', cmd], opts, rid);
        return done(cs.stdout, cs.stderr, cs.code, cs.cancelled);
      }
      return done(ps.stdout, ps.stderr, ps.code, ps.cancelled);
    }
    const b = await execCapture('/bin/bash', ['-c', cmd], opts, rid);
    done(b.stdout, b.stderr, b.code, b.cancelled);
  } catch (e: any) {
    if (rid) activeShellRuns.delete(rid);
    const output = shellOut([e.stdout, e.stderr, e.message].filter(Boolean).join('\n'));
    res.json({
      output: output === '(no output)' ? 'Command failed with no output' : output,
      exitCode: typeof e.status === 'number' ? e.status : 1,
      cwd: workdir,
    });
  }
});

// ─── API: Workspace (coding agent) ─────────────────────────
const IGNORED_DIRS = new Set(['node_modules', '.git', 'dist', 'build', '.next', '.cache', 'coverage', '__pycache__', '.venv', 'venv', 'target', '.vite', '.turbo', 'conversations']);

app.get('/api/workspace', (_req, res) => {
  res.json({ root: getWorkspaceRoot() });
});

app.post('/api/workspace/root', (req, res) => {
  const ok = setWorkspaceRoot(String(req.body?.root || ''));
  res.json({ ok, root: getWorkspaceRoot() });
});

// ─── API: ElevenLabs text-to-speech (key never leaves the server) ───
const EL_BASE = process.env.ELEVENLABS_BASE_URL || 'https://api.elevenlabs.io/v1';
const EL_KEY = process.env.ELEVEN_LABS_API_KEY || process.env.ELEVENLABS_API_KEY || '';
const EL_DEFAULT_VOICE = 'pNInz6obpgDQGcFmaJgB'; // Adam — free plan blocks library voices (e.g. Rachel) via API
const EL_DEFAULT_MODEL = 'eleven_multilingual_v2';

const elFetch = (url: string, init?: RequestInit) =>
  fetch(url, {
    ...init,
    headers: { ...((init?.headers as Record<string, string>) || {}), 'xi-api-key': EL_KEY },
  });

const elError = (status: number, message: string) => ({ error: message, status });

app.get('/api/tts/elevenlabs/status', (_req, res) => {
  res.json({ configured: !!EL_KEY, defaultVoice: EL_DEFAULT_VOICE, model: EL_DEFAULT_MODEL });
});

app.get('/api/tts/elevenlabs/voices', async (_req, res) => {
  if (!EL_KEY) return res.status(501).json(elError(501, 'ELEVEN_LABS_API_KEY missing in backend/.env'));
  try {
    const r = await elFetch(`${EL_BASE}/voices`);
    const data: any = await r.json().catch(() => ({}));
    if (!r.ok) return res.status(r.status).json(elError(r.status, data?.detail?.message || `ElevenLabs voices HTTP ${r.status}`));
    const voices = (data?.voices || []).map((v: any) => ({
      voice_id: String(v.voice_id || ''),
      name: String(v.name || v.voice_id || ''),
      category: String(v.category || 'generated'),
    }));
    res.json({ voices });
  } catch (e: any) {
    res.status(502).json(elError(502, e?.message || 'ElevenLabs unreachable'));
  }
});

app.post('/api/tts/elevenlabs', async (req, res) => {
  const text = String(req.body?.text || '').trim().slice(0, 4000);
  const voiceId = String(req.body?.voice_id || '').trim() || EL_DEFAULT_VOICE;
  const modelId = String(req.body?.model_id || '').trim() || EL_DEFAULT_MODEL;
  if (!text) return res.status(400).json(elError(400, 'text is required'));
  if (!EL_KEY) return res.status(501).json(elError(501, 'ELEVEN_LABS_API_KEY missing in backend/.env'));
  try {
    const r = await elFetch(`${EL_BASE}/text-to-speech/${encodeURIComponent(voiceId)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text,
        model_id: modelId,
        voice_settings: { stability: 0.5, similarity_boost: 0.75 },
      }),
    });
    if (!r.ok) {
      const detail = await r.text().catch(() => '');
      let msg = detail || `ElevenLabs HTTP ${r.status}`;
      try { msg = JSON.parse(detail)?.detail?.message || msg; } catch { /* raw body */ }
      return res.status(r.status).json(elError(r.status, msg));
    }
    const buf = Buffer.from(await r.arrayBuffer());
    if (!buf.length) return res.status(502).json(elError(502, 'ElevenLabs returned empty audio'));
    res.setHeader('Content-Type', r.headers.get('content-type') || 'audio/mpeg');
    res.setHeader('Content-Length', String(buf.length));
    res.setHeader('Cache-Control', 'no-store');
    res.end(buf);
  } catch (e: any) {
    res.status(502).json(elError(502, e?.message || 'ElevenLabs unreachable'));
  }
});

// ─── API: Edge TTS — free, no API key (Microsoft neural voices) ───
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';

const EDGE_DEFAULT_VOICE = 'en-US-AriaNeural';
// Curated list: English + Hindi voices (matches the app's language options).
const EDGE_VOICES = [
  { id: 'en-US-AriaNeural', name: 'Aria (US · Female)' },
  { id: 'en-US-GuyNeural', name: 'Guy (US · Male)' },
  { id: 'en-US-JennyNeural', name: 'Jenny (US · Female)' },
  { id: 'en-US-ChristopherNeural', name: 'Christopher (US · Male)' },
  { id: 'en-US-MichelleNeural', name: 'Michelle (US · Female)' },
  { id: 'en-US-EricNeural', name: 'Eric (US · Male)' },
  { id: 'en-GB-SoniaNeural', name: 'Sonia (UK · Female)' },
  { id: 'en-GB-RyanNeural', name: 'Ryan (UK · Male)' },
  { id: 'en-AU-NatashaNeural', name: 'Natasha (AU · Female)' },
  { id: 'hi-IN-SwaraNeural', name: 'Swara (Hindi · Female)' },
  { id: 'hi-IN-MadhurNeural', name: 'Madhur (Hindi · Male)' },
];

const edgeError = (status: number, message: string) => ({ error: message, status });

const escapeXml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;');

app.get('/api/tts/edge/voices', (_req, res) => {
  res.json({ voices: EDGE_VOICES, defaultVoice: EDGE_DEFAULT_VOICE });
});

app.post('/api/tts/edge', async (req, res) => {
  const text = String(req.body?.text || '').trim().slice(0, 4000);
  const voice = String(req.body?.voice || '').trim() || EDGE_DEFAULT_VOICE;
  if (!text) return res.status(400).json(edgeError(400, 'text is required'));
  try {
    const tts = new MsEdgeTTS({ connectionTimeoutMs: 15000, synthesisTimeoutMs: 45000 });
    await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(escapeXml(text));
    const chunks: Buffer[] = [];
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Edge TTS timed out')), 50000);
      audioStream.on('data', (d: Buffer) => chunks.push(d));
      audioStream.on('close', () => { clearTimeout(timer); resolve(); });
      audioStream.on('error', (e: Error) => { clearTimeout(timer); reject(e); });
    });
    const buf = Buffer.concat(chunks);
    if (!buf.length) return res.status(502).json(edgeError(502, 'Edge TTS returned empty audio'));
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Content-Length', String(buf.length));
    res.setHeader('Cache-Control', 'no-store');
    res.end(buf);
  } catch (e: any) {
    res.status(502).json(edgeError(502, e?.message || 'Edge TTS unreachable'));
  }
});

// ─── API: Project index (Copilot-style auto-read on folder open) ───
app.get('/api/project-index', (_req, res) => {
  try {
    const idx = buildProjectIndex();
    res.json({ ok: true, ...idx, tree: idx.tree.slice(0, 200) });
  } catch (e: any) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ─── API: Cloned git repos in workspace ───────────────────
app.post('/api/git/status', async (req, res) => {
  try {
    const repoRoot = await resolveGitRepo(req.body?.repoPath);
    const { stdout } = await execFileAsync('git', ['status', '--porcelain=v1', '-z', '--untracked-files=all'], {
      cwd: repoRoot,
      encoding: 'utf-8',
      timeout: 10000,
      windowsHide: true,
      env: gitTrustEnv(repoRoot),
    });
    const entries = stdout.split('\0').filter(Boolean);
    const files: { path: string; status: string; staged: boolean; unstaged: boolean }[] = [];
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      const status = entry.slice(0, 2);
      const file = entry.slice(3);
      if (!file) continue;
      files.push({
        path: file,
        status,
        staged: status[0] !== ' ' && status[0] !== '?',
        unstaged: status[1] !== ' ' || status === '??',
      });
      if (status.includes('R') || status.includes('C')) i++;
    }
    const { stdout: branch } = await execFileAsync('git', ['branch', '--show-current'], {
      cwd: repoRoot,
      encoding: 'utf-8',
      timeout: 5000,
      windowsHide: true,
      env: gitTrustEnv(repoRoot),
    });
    res.json({ branch: branch.trim() || 'HEAD (detached)', files });
  } catch (e: any) {
    res.status(400).json({ error: e.message || 'Failed to read Git status' });
  }
});

app.post('/api/git/diff', async (req, res) => {
  try {
    const repoRoot = await resolveGitRepo(req.body?.repoPath);
    const file = resolveGitFile(repoRoot, req.body?.file);
    const staged = req.body?.staged === true;
    const ignoreWhitespace = req.body?.ignoreWhitespace === true;
    const { stdout: fileStatus } = await execFileAsync('git', ['status', '--porcelain=v1', '--untracked-files=all', '--', file], {
      cwd: repoRoot,
      encoding: 'utf-8',
      timeout: 5000,
      windowsHide: true,
      env: gitTrustEnv(repoRoot),
    });
    const untracked = fileStatus.startsWith('??') && !staged;
    const args = untracked
      ? ['diff', '--no-index', '--no-ext-diff', '--no-color', ...(ignoreWhitespace ? ['-w'] : []), '--', '/dev/null', file]
      : ['diff', ...(staged ? ['--cached'] : []), '--no-ext-diff', '--no-color', ...(ignoreWhitespace ? ['-w'] : []), '--', file];
    try {
      const { stdout } = await execFileAsync('git', args, {
        cwd: repoRoot,
        encoding: 'utf-8',
        timeout: 10000,
        maxBuffer: 10 * 1024 * 1024,
        windowsHide: true,
        env: gitTrustEnv(repoRoot),
      });
      res.json({ diff: stdout });
    } catch (error) {
      if (untracked && error instanceof Error && 'code' in error && error.code === 1 && 'stdout' in error && typeof error.stdout === 'string') {
        res.json({ diff: error.stdout });
        return;
      }
      throw error;
    }
  } catch (e: any) {
    res.status(400).json({ error: e.message || 'Failed to read Git diff' });
  }
});

interface WorkspaceRepo {
  name: string;
  path: string;
  remote: string | null;
  branch: string | null;
}

app.get('/api/repos', async (_req, res) => {
  try {
    const root = path.resolve(getWorkspaceRoot());
    const repos: WorkspaceRepo[] = [];
    const seen = new Set<string>();

    const readRepo = async (dir: string) => {
      const key = dir.toLowerCase();
      if (seen.has(key)) return;
      if (!fs.existsSync(path.join(dir, '.git'))) return;
      seen.add(key);
      const name = path.basename(dir);
      let remote: string | null = null;
      let branch: string | null = null;
      // Repo copied from another Windows SID → git rejects it as "dubious ownership".
      const gitEnv = gitTrustEnv(dir);
      try {
        const { stdout } = await execFileAsync('git', ['remote', 'get-url', 'origin'], { cwd: dir, encoding: 'utf-8', timeout: 3000, windowsHide: true, env: gitEnv });
        remote = stdout.trim() || null;
      } catch { /* no origin */ }
      try {
        const { stdout } = await execFileAsync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: dir, encoding: 'utf-8', timeout: 3000, windowsHide: true, env: gitEnv });
        branch = stdout.trim() || null;
      } catch { /* detached / not a repo head */ }
      repos.push({ name, path: dir, remote, branch });
    };

    // workspace root itself is never listed as a repo (it is not deletable)

    let items: import('fs').Dirent[];
    try { items = fs.readdirSync(root, { withFileTypes: true }); } catch { items = []; }
    items.sort((a, b) => a.name.localeCompare(b.name));
    for (const it of items) {
      if (!it.isDirectory() || it.name.startsWith('.') || it.name === 'node_modules') continue;
      const full = path.join(root, it.name);
      await readRepo(full);
      // one level nested (e.g. org/repo clones)
      let nested: import('fs').Dirent[];
      try { nested = fs.readdirSync(full, { withFileTypes: true }); } catch { continue; }
      for (const n of nested) {
        if (!n.isDirectory() || n.name.startsWith('.') || n.name === 'node_modules') continue;
        await readRepo(path.join(full, n.name));
      }
    }

    res.json({ root, repos });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/repos/delete', async (req, res) => {
  try {
    const target = String(req.body?.path || '');
    if (!target) return res.status(400).json({ error: 'Path required' });
    const rootAbs = path.resolve(getWorkspaceRoot());
    const abs = path.resolve(target);
    if (abs === rootAbs) return res.status(400).json({ error: 'Cannot delete the workspace root' });
    const rel = path.relative(rootAbs, abs);
    if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) {
      return res.status(400).json({ error: 'Path is outside the workspace root' });
    }
    if (!fs.existsSync(path.join(abs, '.git'))) {
      return res.status(400).json({ error: 'Not a git repository folder' });
    }
    const ps = `Add-Type -AssemblyName Microsoft.VisualBasic; [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteDirectory('${abs.replace(/'/g, "''")}', 'OnlyErrorDialogs', 'SendToRecycleBin')`;
    await execFileAsync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { timeout: 60000, windowsHide: true });
    res.json({ ok: true, deleted: abs });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/workspace/tree', (req, res) => {
  const root = req.body?.root || getWorkspaceRoot();
  const maxDepth = Math.min(Number(req.body?.depth) || 8, 12);
  const MAX_ENTRIES = 3000;
  const entries: { path: string; name: string; type: 'dir' | 'file'; size: number }[] = [];
  let count = 0;
  const walk = (dir: string, depth: number) => {
    if (count >= MAX_ENTRIES || depth > maxDepth) return;
    let items: import('fs').Dirent[];
    try { items = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    items.sort((a, b) => a.isDirectory() === b.isDirectory() ? a.name.localeCompare(b.name) : a.isDirectory() ? -1 : 1);
    for (const it of items) {
      if (count >= MAX_ENTRIES) return;
      if (it.name.startsWith('.')) continue;
      if (it.isDirectory() && IGNORED_DIRS.has(it.name)) continue;
      const full = path.join(dir, it.name);
      if (it.isDirectory()) {
        entries.push({ path: full, name: it.name, type: 'dir', size: 0 });
        walk(full, depth + 1);
      } else {
        let size = 0;
        try { size = fs.statSync(full).size; } catch {}
        entries.push({ path: full, name: it.name, type: 'file', size });
        count++;
      }
    }
  };
  walk(path.resolve(root), 0);
  res.json({ root: path.resolve(root), entries });
});

app.post('/api/workspace/read', (req, res) => {
  try {
    const fp = wsResolve(String(req.body?.path || ''));
    if (!fs.existsSync(fp)) return res.status(404).json({ error: 'File not found' });
    if (fs.statSync(fp).isDirectory()) return res.status(400).json({ error: 'Is a directory' });
    const content = fs.readFileSync(fp, 'utf-8');
    res.json({ path: fp, name: path.basename(fp), content, size: Buffer.byteLength(content, 'utf-8'), mtime: fs.statSync(fp).mtimeMs });
  } catch (e: any) { res.status(400).json({ error: e.message }); }
});

app.post('/api/workspace/write', (req, res) => {
  try {
    const fp = wsResolve(String(req.body?.path || ''));
    const content = String(req.body?.content ?? '');
    fs.mkdirSync(path.dirname(fp), { recursive: true });
    fs.writeFileSync(fp, content, 'utf-8');
    res.json({ ok: true, path: fp, size: Buffer.byteLength(content, 'utf-8') });
  } catch (e: any) { res.status(400).json({ error: e.message }); }
});

// Raw file bytes for previews (images, media, PDF, Office blobs)
const RAW_MIME: Record<string, string> = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif',
  '.svg': 'image/svg+xml', '.webp': 'image/webp', '.bmp': 'image/bmp', '.ico': 'image/x-icon',
  '.avif': 'image/avif', '.tif': 'image/tiff', '.tiff': 'image/tiff',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.mkv': 'video/x-matroska',
  '.avi': 'video/x-msvideo', '.ogv': 'video/ogg',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4',
  '.flac': 'audio/flac', '.aac': 'audio/aac', '.opus': 'audio/opus',
  '.pdf': 'application/pdf',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.doc': 'application/msword',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.xls': 'application/vnd.ms-excel',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.csv': 'text/csv', '.txt': 'text/plain', '.md': 'text/markdown', '.log': 'text/plain',
  '.json': 'application/json', '.xml': 'application/xml', '.html': 'text/html', '.css': 'text/css',
  '.js': 'text/javascript', '.ts': 'text/typescript', '.svgz': 'image/svg+xml',
};
app.get('/api/workspace/raw', (req, res) => {
  try {
    const fp = wsResolve(String(req.query.path || ''));
    if (!fp || !fs.existsSync(fp)) return res.status(404).json({ error: 'File not found' });
    const st = fs.statSync(fp);
    if (st.isDirectory()) return res.status(400).json({ error: 'Is a directory' });
    const ext = path.extname(fp).toLowerCase();
    res.setHeader('Content-Type', RAW_MIME[ext] || 'application/octet-stream');
    res.setHeader('Content-Length', st.size);
    res.setHeader('Cache-Control', 'no-store');
    // helmet locks these to same-origin; previews run on :5173 (cross-origin) and would be blocked
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.removeHeader('Content-Security-Policy');
    res.removeHeader('X-Frame-Options');
    const dl = String(req.query.dl || '') === '1';
    const fname = path.basename(fp).replace(/["\\]/g, '');
    res.setHeader('Content-Disposition', `${dl ? 'attachment' : 'inline'}; filename="${fname}"`);
    if (req.method === 'HEAD') return res.end();
    const stream = fs.createReadStream(fp);
    stream.on('error', () => { if (!res.headersSent) res.status(500).json({ error: 'Read failed' }); else res.end(); });
    stream.pipe(res);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ─── API: Inspect any file (universal reader — text/image/pdf/office/video/audio) ──
app.get('/api/inspect', async (req, res) => {
  try {
    const fp = wsResolve(String(req.query.path || ''));
    if (!fp || !fs.existsSync(fp)) return res.status(404).json({ error: 'File not found' });
    if (fs.statSync(fp).isDirectory()) return res.status(400).json({ error: 'Is a directory' });
    const out = await readAnyFile(fp, 200000);
    res.json({ path: fp, text: out.text, images: out.images });
  } catch (e: any) { res.status(400).json({ error: e.message }); }
});

// ─── API: Projects (create folder + template seed) ────────
const PROJECT_TEMPLATES = new Set(['blank', 'website', 'react', 'node', 'python']);

app.post('/api/projects', (req, res) => {
  const name = String(req.body?.name || '').trim();
  const rawTemplate = String(req.body?.template || 'blank');
  const template = PROJECT_TEMPLATES.has(rawTemplate) ? rawTemplate : 'blank';
  if (!name) return res.status(400).json({ error: 'Project name required' });
  if (!/^[\w][\w \-.]{0,60}$/.test(name)) {
    return res.status(400).json({ error: 'Invalid name — letters, numbers, space, - _ . allowed' });
  }

  const rootResolved = path.resolve(getWorkspaceRoot());
  const dir = path.resolve(rootResolved, name);
  if (dir !== rootResolved && !dir.startsWith(rootResolved + path.sep)) {
    return res.status(400).json({ error: 'Project must be inside workspace root' });
  }

  try {
    fs.mkdirSync(dir, { recursive: true });
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'project';
    const seed = (rel: string, content: string) => {
      const fp = path.join(dir, rel);
      if (fs.existsSync(fp)) return;
      fs.mkdirSync(path.dirname(fp), { recursive: true });
      fs.writeFileSync(fp, content, 'utf-8');
    };

    seed('README.md', `# ${name}\n\nCreated with Plume on ${new Date().toISOString().slice(0, 10)}.\n`);

    if (template === 'website') {
      seed('index.html', `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${name}</title>
  <link rel="stylesheet" href="style.css" />
</head>
<body>
  <main>
    <h1>${name}</h1>
    <p>Edit <code>index.html</code> to get started.</p>
  </main>
  <script src="script.js"></script>
</body>
</html>
`);
      seed('style.css', `* { margin: 0; padding: 0; box-sizing: border-box; }
body { font-family: system-ui, sans-serif; min-height: 100vh; display: grid; place-items: center; background: #0f172a; color: #e2e8f0; }
main { text-align: center; padding: 40px; }
h1 { font-size: 2.5rem; margin-bottom: 12px; }
code { background: #1e293b; padding: 2px 8px; border-radius: 6px; }
`);
      seed('script.js', `console.log('${name} is ready');
`);
    } else if (template === 'react') {
      seed('package.json', JSON.stringify({
        name: slug, version: '1.0.0', private: true, type: 'module',
        scripts: { dev: 'vite', build: 'vite build', preview: 'vite preview' },
        dependencies: { react: '^18.3.1', 'react-dom': '^18.3.1' },
        devDependencies: { '@vitejs/plugin-react': '^4.3.4', vite: '^6.0.0' }
      }, null, 2) + '\n');
      seed('vite.config.js', `import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({ plugins: [react()] })
`);
      seed('index.html', `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${name}</title>
</head>
<body>
  <div id="root"></div>
  <script type="module" src="/src/main.jsx"></script>
</body>
</html>
`);
      seed('src/main.jsx', `import React from 'react'
import ReactDOM from 'react-dom/client'
import App from '../App.jsx'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode><App /></React.StrictMode>
)
`);
      seed('src/App.jsx', `export default function App() {
  return <h1>Hello from ${name}</h1>
}
`);
    } else if (template === 'node') {
      seed('package.json', JSON.stringify({
        name: slug, version: '1.0.0', description: name, main: 'index.js',
        scripts: { start: 'node index.js', dev: 'node --watch index.js' }
      }, null, 2) + '\n');
      seed('index.js', `console.log('Hello from ${name}')
`);
    } else if (template === 'python') {
      seed('main.py', `def main() -> None:
    print("Hello from ${name}")


if __name__ == "__main__":
    main()
`);
      seed('requirements.txt', `# add dependencies here
`);
    }

    res.json({ ok: true, path: dir, name, template });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ─── API: Native Windows folder picker (modern IFileOpenDialog) ─
app.get('/api/dialog/folder', (req, res) => {
  if (process.platform !== 'win32') {
    return res.status(501).json({ error: 'Native folder picker is only available on Windows' });
  }

  const psLiteral = (value: string) => `'${value.replace(/[\r\n]/g, ' ').replace(/'/g, "''")}'`;
  const initialPath = String(req.query.path || '').trim();
  const title = String(req.query.title || 'Select a folder').slice(0, 200);
  const ps = [
    "$ErrorActionPreference = 'Stop'",
    "[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)",
    'Add-Type -AssemblyName System.Windows.Forms',
    '$dialog = New-Object System.Windows.Forms.FolderBrowserDialog',
    `$dialog.Description = ${psLiteral(title)}`,
    '$dialog.UseDescriptionForTitle = $true',
    '$dialog.ShowNewFolderButton = $false',
    initialPath ? `$dialog.SelectedPath = ${psLiteral(initialPath)}` : '',
    'if ($dialog.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { [Console]::Out.Write($dialog.SelectedPath) }',
  ].filter(Boolean).join('; ');

  execFile('powershell.exe', ['-NoProfile', '-STA', '-Command', ps], {
    windowsHide: true,
    encoding: 'utf8',
  }, (error, stdout, stderr) => {
    if (error) return res.status(500).json({ error: String(stderr || error.message).trim() });
    const selectedPath = String(stdout || '').trim();
    res.json({ path: selectedPath, cancelled: !selectedPath });
  });
});

// ─── API: List folders (in-app folder picker) ───────────────────
app.get('/api/fs/list', (req, res) => {
  try {
    const raw = String(req.query.path || '').trim();
    if (!raw) {
      const drives: string[] = [];
      for (let c = 65; c <= 90; c++) {
        const d = `${String.fromCharCode(c)}:\\`;
        try { if (fs.statSync(d).isDirectory()) drives.push(d); } catch { /* no drive */ }
      }
      return res.json({ path: '', parent: null, dirs: [], drives });
    }
    const trimmed = raw.replace(/[\\/]+$/, '');
    const abs = /^[A-Za-z]:$/.test(trimmed) ? `${trimmed}\\` : path.resolve(trimmed);
    let items: import('fs').Dirent[];
    try { items = fs.readdirSync(abs, { withFileTypes: true }); } catch (e: any) {
      return res.status(400).json({ error: `Cannot open folder${e?.message ? `: ${e.message}` : ''}` });
    }
    const dirs = items
      .filter(it => it.isDirectory())
      .map(it => ({ name: it.name, path: path.join(abs, it.name) }))
      .sort((x, y) => x.name.localeCompare(y.name));
    const isDriveRoot = /^[A-Za-z]:\\$/.test(abs);
    res.json({ path: abs, parent: isDriveRoot ? null : path.dirname(abs), dirs, drives: [] });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ─── API: Create a folder (named) ─────────────────────────
app.post('/api/folders', (req, res) => {
  try {
    const name = String(req.body?.name || '').trim();
    const parentRaw = String(req.body?.parent || '').trim();
    if (!name) return res.status(400).json({ error: 'Folder name required' });
    if (!/^[\w][\w \-.]{0,60}$/.test(name)) {
      return res.status(400).json({ error: 'Invalid name — letters, numbers, space, - _ . allowed' });
    }
    const parent = parentRaw ? path.resolve(parentRaw) : path.resolve(getWorkspaceRoot());
    if (!fs.existsSync(parent) || !fs.statSync(parent).isDirectory()) {
      return res.status(400).json({ error: 'Parent folder does not exist' });
    }
    const dir = path.resolve(parent, name);
    if (dir !== parent && !dir.startsWith(parent + path.sep)) {
      return res.status(400).json({ error: 'Invalid folder path' });
    }
    if (fs.existsSync(dir)) {
      return res.status(409).json({ error: 'Folder already exists' });
    }
    fs.mkdirSync(dir, { recursive: false });
    res.json({ ok: true, path: dir, name });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ─── API: Inline Code Completion (Copilot-style ghost text) ─
// Fast free model for lightweight completions (editor ghost + chat ghost).
async function pickFastAdapter(): Promise<{ adapter: any; fm: any } | null> {
  const available = await providerRegistry.getAvailable();
  const preferred = ['groq', 'gemini', 'openrouter', 'ollama-cloud', 'opencode'];
  const adapter = preferred.map(id => available.find(a => a.id === id)).find(Boolean) || available[0];
  if (!adapter) return null;
  const models = healthyModels(adapter.getModels());
  const fm = models.find((m: any) => m.free) || models[0] || adapter.getModels()[0];
  return fm ? { adapter, fm } : null;
}

function completionPrompt(content: string, language?: string): string {
  const tail = content.slice(-6000);
  return `You are an inline code completion engine. Complete the code right after the cursor (marked by ▮). NEVER repeat code before the cursor. Return ONLY the text to insert after the cursor — no markdown fences, no explanations, no greeting.

Language: ${language || 'text'}
Code before cursor:
${tail}▮`;
}

app.post('/api/complete', async (req, res) => {
  try {
    const { content, language } = req.body || {};
    if (typeof content !== 'string' || !content.trim()) return res.json({ completion: '' });
    const picked = await pickFastAdapter();
    if (!picked) return res.json({ completion: '' });
    const result = await picked.adapter.stream(picked.fm.id, [{ role: 'user', content: completionPrompt(content, language) }], 'You are an inline code completion engine.', () => {});
    if (result.error || !result.content) markModelFailure(picked.adapter.id + '/' + picked.fm.id);
    let comp = (result.content || '').trim();
    const fence = comp.match(/```[a-zA-Z0-9]*\s*\n?([\s\S]*?)```/);
    if (fence) {
      comp = fence[1].trim();
    } else {
      comp = comp.replace(/^```[a-zA-Z0-9]*\s*\n?/, '').replace(/\n?```$/, '').trim();
      const marker = comp.search(/\*\*Explanation\*\*|Here(?:'|&#x27;)s (?:a )?simple/i);
      if (marker > 0) comp = comp.slice(0, marker).trim();
    }
    comp = comp.replace(/\s+$/, '');
    res.json({ completion: comp });
  } catch { res.json({ completion: '' }); }
});

// ─── API: Chat Ghost Suggestions (AI completes the user's draft) ──────────
function suggestPrompt(draft: string): string {
  return `Complete this chat draft for a coding assistant. The user is still typing it.

Draft: ${JSON.stringify(draft.slice(-400))}

Return ONLY a JSON array of 3 strings, nothing else. Every string must start with the EXACT draft text (same spelling/case), then one space, then 1-8 added words that continue it naturally in the SAME language/script (English, Hinglish, Hindi all common). Suggest what a developer usually means next — a concrete task, format, or scope. Never repeat the draft alone. No quotes or newlines inside the strings, no markdown.

Example for draft "isko": ["isko code karo", "isko step by step samjhao", "isko test ke sath banao"]`;
}

app.post('/api/suggest', async (req, res) => {
  try {
    const draft = String(req.body?.draft || '').trim();
    if (draft.length < 3 || draft.startsWith('/')) return res.json({ suggestions: [] });
    const picked = await pickFastAdapter();
    if (!picked) return res.json({ suggestions: [] });
    const result = await picked.adapter.stream(picked.fm.id, [{ role: 'user', content: suggestPrompt(draft) }],
      'You are a fast chat autocomplete engine. Reply with ONLY a valid JSON array.', () => {});
    if (result.error || !result.content) { markModelFailure(picked.adapter.id + '/' + picked.fm.id); return res.json({ suggestions: [] }); }
    let raw = String(result.content || '').trim();
    const fence = raw.match(/```(?:json)?\s*\n?([\s\S]*?)```/);
    if (fence) raw = fence[1];
    const arr = raw.match(/\[[\s\S]*\]/);
    let list: string[] = [];
    if (arr) {
      try {
        const parsed = JSON.parse(arr[0]);
        if (Array.isArray(parsed)) list = parsed.filter(x => typeof x === 'string' && x.trim()).map(x => String(x).trim());
      } catch { /* model emitted non-JSON — drop */ }
    }
    const d = draft.toLowerCase();
    const cleaned = list
      .map(s => {
        const low = s.toLowerCase();
        if (!low.startsWith(d)) return '';
        const added = s.slice(draft.length);
        if (!added.trim() || added.length > 80) return '';
        // ghost text sits right after the typed draft — force a word boundary
        return /^[ \t]/.test(added) ? s : draft + ' ' + added.trim();
      })
      .filter(Boolean)
      .slice(0, 3);
    res.json({ suggestions: cleaned });
  } catch { res.json({ suggestions: [] }); }
});

// ─── API: File Download ─────────────────────────────────────
app.get('/api/download/:filename', (req, res) => {
  const filename = path.basename(String(req.params.filename || ''));
  if (!filename || filename === '.' || filename === '..') {
    return res.status(400).json({ error: 'Invalid filename' });
  }
  const root = path.resolve(getWorkspaceRoot());
  const filepath = path.resolve(root, filename);
  if (path.dirname(filepath) !== root) {
    return res.status(400).json({ error: 'Invalid filename' });
  }

  let stat: fs.Stats;
  try {
    stat = fs.statSync(filepath);
  } catch {
    return res.status(404).json({ error: 'File not found' });
  }
  if (!stat.isFile()) {
    return res.status(400).json({ error: 'Not a file' });
  }

  const ext = path.extname(filepath).toLowerCase();
  const mimeTypes: Record<string, string> = {
    '.pdf': 'application/pdf',
    '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    '.doc': 'application/msword',
    '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    '.xls': 'application/vnd.ms-excel',
    '.csv': 'text/csv',
    '.json': 'application/json',
    '.txt': 'text/plain',
    '.md': 'text/markdown',
    '.js': 'application/javascript',
    '.ts': 'application/typescript',
    '.py': 'text/x-python',
    '.html': 'text/html',
    '.xml': 'application/xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif'
  };

  const contentType = mimeTypes[ext] || 'application/octet-stream';
  res.setHeader('Content-Type', contentType);
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  const stream = fs.createReadStream(filepath);
  stream.on('error', () => {
    if (!res.headersSent) res.status(500).json({ error: 'Read failed' });
    else res.end();
  });
  stream.pipe(res);
});

// ─── API: List Created Files ─────────────────────────────────
app.get('/api/files', (_req, res) => {
  const dir = getWorkspaceRoot();
  const files = fs.readdirSync(dir)
    .filter(f => {
      const ext = path.extname(f).toLowerCase();
      return ['.pdf', '.xlsx', '.xls', '.csv', '.json', '.txt', '.md', '.js', '.ts', '.py', '.html', '.xml'].includes(ext);
    })
    .map(f => ({
      name: f,
      size: fs.statSync(path.join(dir, f)).size,
      modified: fs.statSync(path.join(dir, f)).mtime
    }));
  res.json(files);
});

// ─── API: C++ Compile & Run (handler in verification/cpp.ts) ──
app.post('/api/run-cpp', runCppHandler);

// ─── API: Create PDF Directly ────────────────────────────────
app.post('/api/create-pdf', (req, res) => {
  const { title, content, filename } = req.body;
  if (!title || !content) {
    return res.status(400).json({ error: 'Title and content required' });
  }

  try {
    const PDFDocument = require('pdfkit');
    const doc = new PDFDocument();
    const filepath = path.resolve(getWorkspaceRoot(), filename || 'output.pdf');
    
    doc.pipe(fs.createWriteStream(filepath));
    
    // Title
    doc.fontSize(25).text(title, { align: 'center' });
    doc.moveDown(2);
    
    // Content
    doc.fontSize(12);
    if (typeof content === 'string') {
      doc.text(content);
    } else if (Array.isArray(content)) {
      content.forEach((line: string) => {
        doc.text(line);
        doc.moveDown(0.5);
      });
    }
    
    doc.end();
    
    res.json({ 
      success: true, 
      filename: filename || 'output.pdf',
      downloadUrl: `/api/download/${filename || 'output.pdf'}`
    });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ─── API: Create Excel Directly ──────────────────────────────
app.post('/api/create-excel', (req, res) => {
  const { title, headers, rows, filename } = req.body;
  if (!headers || !rows) {
    return res.status(400).json({ error: 'Headers and rows required' });
  }

  try {
    const ExcelJS = require('exceljs');
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet(title || 'Data');
    
    ws.columns = headers.map((h: string) => ({ header: h, key: h.toLowerCase(), width: 20 }));
    
    rows.forEach((row: any) => {
      ws.addRow(row);
    });
    
    ws.getRow(1).font = { bold: true };
    
    const filepath = path.resolve(getWorkspaceRoot(), filename || 'output.xlsx');
    wb.xlsx.writeFile(filepath).then(() => {
      res.json({ 
        success: true, 
        filename: filename || 'output.xlsx',
        downloadUrl: `/api/download/${filename || 'output.xlsx'}`
      });
    }).catch((err: any) => {
      res.status(500).json({ error: err.message });
    });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ─── Start ─────────────────────────────────────────────────
const HOST = process.env.BIND_HOST || '127.0.0.1';
app.listen(Number(PORT), HOST, () => {
  console.log(`Plume Backend running on http://localhost:${PORT} (bound to ${HOST})`);
  console.log('Providers:', providerRegistry.getAll().map(p => p.id).join(', '));
});

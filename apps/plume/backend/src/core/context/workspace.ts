import * as fs from 'fs';
import * as path from 'path';
import { getWorkspaceRoot } from '../state.js';
import { AGENT_IGNORE } from '../../tools/files.js';

export function workspaceContext(): string {
  try {
    const root = path.resolve(getWorkspaceRoot());
    const entries = fs.readdirSync(root, { withFileTypes: true })
      .filter(e => !e.name.startsWith('.') && !AGENT_IGNORE.has(e.name))
      .slice(0, 40)
      .map(e => (e.isDirectory() ? '[DIR] ' : '      ') + e.name)
      .join('\n');
    const git = fs.existsSync(path.join(root, '.git')) ? '\ngit: yes' : '';
    const idx = buildProjectIndex();
    const treeBlock = idx.tree.length
      ? `\nProject tree (depth<=4${idx.files >= 500 ? ', truncated' : ''}):\n` + idx.tree.slice(0, 90).join('\n')
      : '';
    const manifestBlock = idx.manifest.length ? `\nManifest:\n` + idx.manifest.map(l => '- ' + l).join('\n') : '';
    return `\n\n## Workspace\nRoot: ${root}${git}\nAll relative tool paths (file_read/file_write/file_edit/file_list/search/shell) and \`&&\`/dir commands resolve inside this root; save new files here.\nProject: ${idx.name} (${idx.projectType}) — ${idx.files} files, ${idx.dirs} dirs. Read relevant files before editing; the tree below is the codebase you work in.\nTop-level:\n${entries || '(empty)'}${treeBlock}${manifestBlock}\n`;
  } catch { return ''; }
}

export function buildProjectIndex() {
  const root = path.resolve(getWorkspaceRoot());
  const name = path.basename(root);
  const filePaths: string[] = [];
  let dirCount = 0;
  const tree: string[] = [];
  const walk = (dir: string, rel: string, depth: number) => {
    if (depth > 4 || filePaths.length >= 500) return;
    let items: import('fs').Dirent[];
    try { items = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    items
      .filter(e => !e.name.startsWith('.') && !AGENT_IGNORE.has(e.name))
      .sort((a, b) => (Number(b.isDirectory()) - Number(a.isDirectory())) || a.name.localeCompare(b.name))
      .forEach(it => {
        if (filePaths.length >= 500) return;
        const r = rel ? `${rel}/${it.name}` : it.name;
        if (it.isDirectory()) {
          dirCount++;
          if (tree.length < 200) tree.push(r + '/');
          walk(path.join(dir, it.name), r, depth + 1);
        } else {
          filePaths.push(r);
          if (tree.length < 200) tree.push(r);
        }
      });
  };
  walk(root, '', 0);
  let projectType = '';
  const manifest: string[] = [];
  try {
    const pj = path.join(root, 'package.json');
    if (fs.existsSync(pj)) {
      const j = JSON.parse(fs.readFileSync(pj, 'utf-8'));
      projectType = 'node';
      if (j.name) manifest.push(`name: ${j.name}`);
      const scripts = Object.keys(j.scripts || {});
      if (scripts.length) manifest.push(`scripts: ${scripts.slice(0, 10).join(', ')}`);
      const deps = Object.keys({ ...(j.dependencies || {}), ...(j.devDependencies || {}) });
      if (deps.length) manifest.push(`deps: ${deps.slice(0, 15).join(', ')}`);
    }
  } catch { /* malformed package.json */ }
  if (!projectType) {
    if (fs.existsSync(path.join(root, 'tsconfig.json'))) projectType = 'typescript';
    else if (fs.existsSync(path.join(root, 'requirements.txt')) || fs.existsSync(path.join(root, 'pyproject.toml'))) projectType = 'python';
    else if (fs.existsSync(path.join(root, 'Cargo.toml'))) projectType = 'rust';
    else if (fs.existsSync(path.join(root, 'pom.xml'))) projectType = 'java';
    else if (filePaths.some(f => /\.(tsx|jsx)$/.test(f))) projectType = 'react';
    else projectType = filePaths.length ? 'files' : 'empty';
  }
  return { root, name, files: filePaths.length, dirs: dirCount, tree, projectType, manifest };
}

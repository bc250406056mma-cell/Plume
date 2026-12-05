import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { executeTool } from '../../backend/src/tools/execute';
import { setWorkspaceRoot, getWorkspaceRoot } from '../../backend/src/core/state';

const ORIGINAL_ROOT = getWorkspaceRoot();
const TEST_ROOT = path.join(os.tmpdir(), `plume-exec-test-${process.pid}`);

let pass = 0;
let fail = 0;
function check(name: string, ok: boolean, detail = '') {
  if (ok) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (detail ? ' — ' + detail : '')); }
}

async function main() {
  fs.rmSync(TEST_ROOT, { recursive: true, force: true });
  fs.mkdirSync(TEST_ROOT, { recursive: true });
  if (!setWorkspaceRoot(TEST_ROOT)) { console.log('could not set test root'); process.exit(1); }
  try {
    // 1. multi-line body, content=" left open on line 1, trailing quote on last line
    const w1 = await executeTool('file_write path="a/lines.txt" content="{\n  \"name\": \"x\",\n  \"version\": \"1.0.0\"\n}"');
    const got1 = fs.readFileSync(path.join(TEST_ROOT, 'a/lines.txt'), 'utf8');
    check('multi-line content with unclosed opener is fully written',
      got1 === '{\n  "name": "x",\n  "version": "1.0.0"\n}',
      w1.result + ' | got=' + JSON.stringify(got1));

    // 2. single-line content that itself starts with a brace must stay as-is
    await executeTool('file_write path="b/one.txt" content="{"');
    const got2 = fs.readFileSync(path.join(TEST_ROOT, 'b/one.txt'), 'utf8');
    check('closed single-line content is untouched', got2 === '{', JSON.stringify(got2));

    // 3. escaped \n in a closed value still unescapes to newlines
    await executeTool('file_write path="c/esc.txt" content="one\\ntwo"');
    const got3 = fs.readFileSync(path.join(TEST_ROOT, 'c/esc.txt'), 'utf8');
    check('escaped newlines in closed value', got3 === 'one\ntwo', JSON.stringify(got3));

    // 4. file_edit: unclosed old=" on line 1 + ---NEW--- body
    fs.writeFileSync(path.join(TEST_ROOT, 'd.txt'), 'alpha\nbeta\ngamma', 'utf8');
    const e1 = await executeTool('file_edit path="d.txt" old="alpha\nbeta\n---NEW---\nALPHA\nBETA');
    const got4 = fs.readFileSync(path.join(TEST_ROOT, 'd.txt'), 'utf8');
    check('file_edit keeps line-1 fragment of unclosed old=',
      got4 === 'ALPHA\nBETA\ngamma', JSON.stringify(got4) + ' | ' + e1.result);

    // 5. file_edit: unclosed new=" with no ---NEW--- separator
    fs.writeFileSync(path.join(TEST_ROOT, 'e.txt'), 'OLDTEXT', 'utf8');
    const e2 = await executeTool('file_edit path="e.txt" old="OLDTEXT" new="line one\nline two"');
    const got5 = fs.readFileSync(path.join(TEST_ROOT, 'e.txt'), 'utf8');
    check('file_edit rebuilds multi-line new= without separator',
      got5 === 'line one\nline two', JSON.stringify(got5) + ' | ' + e2.result);

    // 6. content that is genuinely empty stays empty
    await executeTool('file_write path="f/empty.txt" content=""');
    const got6 = fs.readFileSync(path.join(TEST_ROOT, 'f/empty.txt'), 'utf8');
    check('empty content writes an empty file', got6 === '', JSON.stringify(got6));

    // 7. escape-style multi-line body (what models emit for JSON): quotes as \",
    //    zero raw quotes → unescaped to real quotes
    await executeTool('file_write path="g/esc.json" content="{\n  \\"name\\": \\"x\\"' + '\n}"');
    const got7 = fs.readFileSync(path.join(TEST_ROOT, 'g/esc.json'), 'utf8');
    check('escape-style multi-line body unescapes quotes',
      got7 === '{\n  "name": "x"\n}', JSON.stringify(got7));

    // 8. raw-style body containing both raw quotes and \" stays verbatim
    const call8 = [
      "file_write path=\"h/mix.js\" content=\"const a = \"x\";",
      "const b = 'say \\\"hi\\\"';\"",
    ].join("\n");
    await executeTool(call8);
    const got8 = fs.readFileSync(path.join(TEST_ROOT, 'h/mix.js'), 'utf8');
    check('raw body with quotes is never unescaped',
      got8 === "const a = \"x\";\nconst b = 'say \\\"hi\\\"';", JSON.stringify(got8));

    // 9. escape-style body keeps literal \n (code strings) — only \\ and \" unescape
    await executeTool('file_write path="i/nl.js" content="{\n  \\"msg\\": \\"a\\nb\\"' + '\n}"');
    const got9 = fs.readFileSync(path.join(TEST_ROOT, 'i/nl.js'), 'utf8');
    check('escape-style body preserves literal backslash-n',
      got9 === '{\n  "msg": "a\\nb"\n}', JSON.stringify(got9));
  } finally {
    setWorkspaceRoot(ORIGINAL_ROOT);
    fs.rmSync(TEST_ROOT, { recursive: true, force: true });
  }
  console.log(`\n${pass} passed, ${fail} failed | root restored=${getWorkspaceRoot()}`);
  process.exit(fail ? 1 : 0);
}

void main();

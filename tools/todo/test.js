#!/usr/bin/env node
"use strict";
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const assert = require('assert');
const DATA = path.resolve(__dirname, 'todos.json');

function run(args, opts={}) {
    // Use execFileSync with an array to avoid shell word splitting
    const command = [process.execPath, path.resolve(__dirname, 'todo.js'), ...args];
    try {
        const out = execFileSync(command[0], command.slice(1), {encoding:'utf8', ...opts});
        return {stdout:out, stderr:'', code:0};
    } catch (e) {
        return {stdout:e.stdout||'', stderr:e.stderr||'', code:e.status||1};
    }
}

function clean() {
    if (fs.existsSync(DATA)) fs.unlinkSync(DATA);
}

// Test 1: add
clean();
let res = run(['add', 'Task 1']);
assert(res.code===0, `add exit code ${res.code}`);
assert(/Added task \[1\]: Task 1/.test(res.stdout), `add output ${res.stdout}`);

// Test 2: list
res = run(['list']);
assert(res.code===0, `list exit code ${res.code}`);
assert(/No tasks found/.test(res.stdout)===false, `list should show tasks, got ${res.stdout}`);
assert(/Task 1/.test(res.stdout), `list contains added task`);

// Test 3: done
res = run(['done', '1']);
assert(res.code===0, `done exit code ${res.code}`);
assert(/Marked task \[1\] as done/.test(res.stdout), `done output ${res.stdout}`);

// Test 4: list after done
res = run(['list']);
assert(/\[1\] \[x\] Task 1/.test(res.stdout), `list after done ${res.stdout}`);

// Test 5: rm
res = run(['rm', '1']);
assert(res.code===0, `rm exit code ${res.code}`);
assert(/Deleted task \[1\]./.test(res.stdout), `rm output ${res.stdout}`);

// Test 6: list after rm
res = run(['list']);
assert(/No tasks found/.test(res.stdout), `list after rm ${res.stdout}`);

// Test 7: unknown command
res = run(['foo']);
assert(res.code!==0, `unknown command exit code ${res.code}`);
assert(/Unknown command 'foo'/.test(res.stderr), `unknown command stderr ${res.stderr}`);

// Test 8: add missing arg
res = run(['add']);
assert(res.code!==0, `add missing arg exit code ${res.code}`);
assert(/Missing task text/.test(res.stderr), `add missing arg stderr ${res.stderr}`);

// Test 9: done bad id
res = run(['done', '999']);
assert(res.code!==0, `done bad id exit code ${res.code}`);
assert(/Task with id 999 not found/.test(res.stderr), `done bad id stderr ${res.stderr}`);

// Test10: rm bad id
res = run(['rm', '999']);
assert(res.code!==0, `rm bad id exit code ${res.code}`);
assert(/Task with id 999 not found/.test(res.stderr), `rm bad id stderr ${res.stderr}`);

console.log('All tests passed.');

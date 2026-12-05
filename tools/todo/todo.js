#!/usr/bin/env node
"use strict";
const fs = require('fs');
const path = require('path');
const DATA = path.resolve(__dirname, 'todos.json');

// Load existing todos or initialize empty array
let todos = [];
if (fs.existsSync(DATA)) {
    try {
        const raw = fs.readFileSync(DATA, 'utf8');
        todos = JSON.parse(raw);
    } catch (e) {
        // If parse error, start fresh
        todos = [];
    }
}

function save() {
    fs.writeFileSync(DATA, JSON.stringify(todos, null, 2), 'utf8');
}

function nextId() {
    return todos.reduce((max, t) => (t.id > max ? t.id : max), 0) + 1;
}

function addTask(text) {
    if (!text) {
        console.error("Error: Missing task text for 'add' command");
        process.exit(1);
    }
    const id = nextId();
    todos.push({ id, text, done: false });
    save();
    console.log(`Added task [${id}]: ${text}`);
}

function listTasks() {
    if (todos.length === 0) {
        console.log('No tasks found.');
        return;
    }
    todos.sort((a, b) => a.id - b.id);
    for (const t of todos) {
        console.log(`[${t.id}] [${t.done ? 'x' : ' '}] ${t.text}`);
    }
}

function markDone(idStr) {
    const id = parseInt(idStr, 10);
    if (isNaN(id)) {
        console.error("Error: Invalid ID for 'done' command");
        process.exit(1);
    }
    const task = todos.find(t => t.id === id);
    if (!task) {
        console.error(`Error: Task with id ${id} not found`);
        process.exit(1);
    }
    if (!task.done) {
        task.done = true;
        save();
        console.log(`Marked task [${id}] as done.`);
    } else {
        console.log(`Task [${id}] already done.`);
    }
}

function removeTask(idStr) {
    const id = parseInt(idStr, 10);
    if (isNaN(id)) {
        console.error("Error: Invalid ID for 'rm' command");
        process.exit(1);
    }
    const index = todos.findIndex(t => t.id === id);
    if (index === -1) {
        console.error(`Error: Task with id ${id} not found`);
        process.exit(1);
    }
    todos.splice(index, 1);
    save();
    console.log(`Deleted task [${id}].`);
}

const args = process.argv.slice(2);
const cmd = args[0];
if (cmd === 'add') {
    const text = args[1];
    addTask(text);
} else if (cmd === 'list') {
    listTasks();
} else if (cmd === 'done') {
    const id = args[1];
    if (!id) {
        console.error("Error: Missing ID for 'done' command");
        process.exit(1);
    }
    markDone(id);
} else if (cmd === 'rm') {
    const id = args[1];
    if (!id) {
        console.error("Error: Missing ID for 'rm' command");
        process.exit(1);
    }
    removeTask(id);
} else {
    console.error(`Error: Unknown command '${cmd}'`);
    process.exit(1);
}

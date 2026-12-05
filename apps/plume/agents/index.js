'use strict'

const path = require('node:path')

const ROLE_NAME_PATTERN = /^[a-z][a-z0-9_-]*$/

function loadAgentPrompt(name) {
  if (typeof name !== 'string' || !ROLE_NAME_PATTERN.test(name)) return null

  const entryPath = path.join(__dirname, name, 'index.js')
  try {
    const resolvedPath = require.resolve(entryPath)
    delete require.cache[resolvedPath]
    const agent = require(resolvedPath)
    if (agent.id !== name || typeof agent.prompt !== 'string' || !agent.prompt.trim()) return null
    return { id: name, prompt: agent.prompt.trim() }
  } catch (error) {
    if (error.code === 'MODULE_NOT_FOUND') return null
    throw error
  }
}

function loadAgentPrompts(names) {
  return names.map(loadAgentPrompt).filter(Boolean)
}

module.exports = { loadAgentPrompts }
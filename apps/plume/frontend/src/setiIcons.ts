import themeJson from './theme/seti/icons/vs-seti-icon-theme.json'

export interface SetiIconInfo { char: string; color: string }

interface SetiDef { fontCharacter?: string; fontColor?: string }
interface SetiTheme {
  file?: string
  fileNames?: Record<string, string>
  fileExtensions?: Record<string, string>
  languageIds?: Record<string, string>
  iconDefinitions?: Record<string, SetiDef>
  light?: {
    file?: string
    fileNames?: Record<string, string>
    fileExtensions?: Record<string, string>
    languageIds?: Record<string, string>
  }
}

const T = themeJson as unknown as SetiTheme

const EXT_LANG: Record<string, string> = {
  js: 'javascript', mjs: 'javascript', cjs: 'javascript', es: 'javascript', es5: 'javascript', es6: 'javascript', es7: 'javascript', ets: 'javascript',
  jsx: 'javascriptreact',
  ts: 'typescript', cts: 'typescript', mts: 'typescript', tsx: 'typescriptreact',
  json: 'json', jsonc: 'json', json5: 'json', map: 'json',
  md: 'markdown', markdown: 'markdown', mdx: 'markdown',
  css: 'css', scss: 'scss', sass: 'sass', less: 'less', styl: 'stylus',
  html: 'html', htm: 'html', hbs: 'handlebars',
  py: 'python', pyw: 'python', pyi: 'python',
  rb: 'ruby', erb: 'erb', rake: 'ruby',
  go: 'go',
  rs: 'rust',
  java: 'java', jsp: 'java',
  kt: 'kotlin', kts: 'kotlin',
  c: 'c', h: 'c',
  cc: 'cpp', cpp: 'cpp', cxx: 'cpp', 'c++': 'cpp', hh: 'cpp', hpp: 'cpp', hxx: 'cpp', 'h++': 'cpp', inl: 'cpp', ipp: 'cpp',
  cs: 'csharp', csx: 'csharp',
  php: 'php', phtml: 'php', php3: 'php', php4: 'php', php5: 'php',
  sh: 'shellscript', bash: 'shellscript', zsh: 'shellscript', fish: 'shellscript', ksh: 'shellscript',
  ps1: 'powershell', psm1: 'powershell', psd1: 'powershell',
  yml: 'yaml', yaml: 'yaml',
  xml: 'xml', xsd: 'xml', xsl: 'xml', xslt: 'xml', plist: 'xml',
  sql: 'sql',
  swift: 'swift',
  dart: 'dart',
  ex: 'elixir', exs: 'elixir', eex: 'elixir', heex: 'elixir', leex: 'elixir',
  hs: 'haskell', lhs: 'haskell',
  lua: 'lua',
  pl: 'perl', pm: 'perl', pod: 'perl',
  r: 'r', rmd: 'r',
  vue: 'vue', svelte: 'svelte',
  graphql: 'graphql', gql: 'graphql', graphqls: 'graphql',
  prisma: 'prisma',
  gradle: 'gradle',
  groovy: 'groovy', gvy: 'groovy',
  clj: 'clojure', cljs: 'clojure', cljc: 'clojure', edn: 'clojure',
  mm: 'objective-cpp', m: 'objective-c',
  zig: 'zig', nim: 'nim', nims: 'nim',
  elm: 'elm', purs: 'purescript', res: 'rescript', resi: 'rescript',
  tf: 'terraform', tfvars: 'terraform', hcl: 'terraform',
  sol: 'ethereum',
  wasm: 'wasm', wat: 'wasm',
  csv: 'csv',
  tex: 'tex', cls: 'tex', sty: 'tex', bbl: 'tex',
  bat: 'bat', cmd: 'bat',
  asm: 'asm', s: 'asm',
  fs: 'fsharp', fsi: 'fsharp', fsx: 'fsharp',
  v: 'verilog', sv: 'verilog', svh: 'verilog', vhdl: 'vhdl',
  jl: 'julia',
  erl: 'erlang', hrl: 'erlang',
  sln: 'xml', csproj: 'xml', vbproj: 'xml', props: 'xml', targets: 'xml',
  ini: 'properties', cfg: 'properties', conf: 'properties', env: 'dotenv', properties: 'properties',
  txt: 'plaintext', log: 'plaintext',
  dockerignore: 'ignore', gitignore: 'ignore', npmignore: 'ignore', ignore: 'ignore',
  gitattributes: 'ignore', gitmodules: 'git-commit', gitconfig: 'git-commit', gitkeep: 'git-commit',
}

interface Hit { cat: 'names' | 'exts' | 'langs'; key: string }

let names: Record<string, string> = {}
let exts: Record<string, string> = {}
let langs: Record<string, string> = {}
let namesL: Record<string, string> = {}
let extsL: Record<string, string> = {}
let langsL: Record<string, string> = {}
let extKeys: string[] = []
let inited = false

function init() {
  if (inited) return
  inited = true
  const map = (src?: Record<string, string>, dst?: Record<string, string>) => {
    if (!src || !dst) return
    for (const k of Object.keys(src)) dst[k.toLowerCase()] = src[k]
  }
  names = {}; exts = {}; langs = {}; namesL = {}; extsL = {}; langsL = {}
  map(T.fileNames, names)
  map(T.fileExtensions, exts)
  map(T.languageIds, langs)
  map(T.light?.fileNames, namesL)
  map(T.light?.fileExtensions, extsL)
  map(T.light?.languageIds, langsL)
  extKeys = Object.keys(exts).sort((a, b) => b.length - a.length)
}

const hitCache = new Map<string, Hit | null>()
const outCache = new Map<string, SetiIconInfo | null>()

function resolveHit(lower: string): Hit | null {
  const cached = hitCache.get(lower)
  if (cached !== undefined) return cached
  let hit: Hit | null = null
  if (names[lower]) hit = { cat: 'names', key: lower }
  else {
    for (const e of extKeys) {
      if (lower.length > e.length + 1 && lower.endsWith('.' + e)) { hit = { cat: 'exts', key: e }; break }
    }
    if (!hit) {
      const dot = lower.lastIndexOf('.')
      const ext = dot > 0 ? lower.slice(dot + 1) : dot === -1 ? lower : ''
      const lang = (ext && EXT_LANG[ext]) || (dot === -1 ? EXT_LANG[lower] : undefined)
      if (lang && langs[lang]) hit = { cat: 'langs', key: lang }
    }
  }
  hitCache.set(lower, hit)
  return hit
}

export function getSetiIcon(fileName: string, light = false): SetiIconInfo | null {
  if (!fileName) return null
  init()
  const lower = fileName.toLowerCase()
  const ck = (light ? 'L|' : 'D|') + lower
  const cached = outCache.get(ck)
  if (cached !== undefined) return cached

  const hit = resolveHit(lower)
  let defKey: string
  if (!hit) defKey = (light && T.light?.file) || T.file || ''
  else {
    const darkDef =
      hit.cat === 'names' ? names[lower] :
      hit.cat === 'exts' ? exts[hit.key] :
      langs[hit.key]
    const lightDef =
      hit.cat === 'names' ? namesL[lower] :
      hit.cat === 'exts' ? extsL[hit.key] :
      langsL[hit.key]
    defKey = (light && lightDef) || darkDef || ''
  }

  const def = defKey ? T.iconDefinitions?.[defKey] : undefined
  const out: SetiIconInfo | null =
    def && def.fontCharacter && def.fontColor
      ? { char: String.fromCodePoint(parseInt(def.fontCharacter.replace(/^\\/, ''), 16)), color: def.fontColor }
      : null
  outCache.set(ck, out)
  return out
}

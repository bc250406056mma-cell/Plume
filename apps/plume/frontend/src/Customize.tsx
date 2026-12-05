import { useState } from 'react'
import { Search, ChevronRight, SlidersHorizontal, Package, Plus, Globe } from 'lucide-react'
import './Customize.css'

const MARKET_CATEGORIES = [
  'All', 'Plugins', 'MCPs', 'Skills', 'Subagents', 'Rules', 'Commands', 'Hooks',
] as const

type MarketCategory = typeof MARKET_CATEGORIES[number]

interface AttentionItem {
  id: string
  name: string
  kind: string
  detail: string
  needsAuth: boolean
  statusDot: string
  letter: string
  letterBg: string
}

const INITIAL_ATTENTION: AttentionItem[] = [
  { id: 'datadog', name: 'datadog', kind: 'Plugin', detail: 'Needs attention in Local, Cloud', needsAuth: false, statusDot: '#e5484d', letter: 'D', letterBg: '#7b2fbe' },
  { id: 'figma', name: 'figma', kind: 'Plugin', detail: 'Needs Authentication in Local', needsAuth: true, statusDot: '#f5a524', letter: 'F', letterBg: '#1a1a1a' },
  { id: 'notion', name: 'notion', kind: 'Plugin', detail: 'Needs Authentication in Local, Cloud', needsAuth: true, statusDot: '#f5a524', letter: 'N', letterBg: '#111113' },
]

export default function Customize() {
  const [mktSearch, setMktSearch] = useState('')
  const [mktCat, setMktCat] = useState<MarketCategory>('All')
  const [mktAuthenticated, setMktAuthenticated] = useState<string[]>([])
  const [mktAttention] = useState<AttentionItem[]>(INITIAL_ATTENTION)

  return (
    <div className="customize-page">
      <div className="placeholder-page">
        <h1>Customize</h1>
        <p>Extend Plume with plugins, skills, MCPs, and more.</p>
      </div>

      <div className="mkt-body">
        <div className="mkt-toolbar">
          <div className="mkt-search-wrap">
            <Search size={14} className="mkt-search-icon" />
            <input id="search-plugins-skills-mcps" name="search-plugins-skills-mcps"
              className="mkt-search"
              placeholder="Search Plugins, Skills, MCPs..."
              value={mktSearch}
              onChange={e => setMktSearch(e.target.value)}
            />
          </div>
          <button type="button" className="mkt-browse-btn">Browse Marketplace</button>
        </div>

        <div className="mkt-filters">
          <button type="button" className="mkt-filter-all" title="Scope">
            <Globe size={12} /> All <ChevronRight size={11} className="mkt-filter-all-caret" />
          </button>
          <div className="mkt-chips">
            {MARKET_CATEGORIES.filter(c => c !== 'All').map(c => (
              <button
                key={c}
                type="button"
                className={`mkt-chip ${mktCat === c ? 'active' : ''}`}
                onClick={() => setMktCat(mktCat === c ? 'All' : c)}
              >
                {c}
              </button>
            ))}
          </div>
          <button type="button" className="mkt-filter-icon" title="Filter">
            <SlidersHorizontal size={14} />
          </button>
        </div>

        {(mktCat === 'All' || mktCat === 'Plugins' || mktCat === 'MCPs') && mktAttention.length > 0 && (
          <>
            <div className="mkt-section-label">
              Needs Attention <span className="mkt-section-count">{mktAttention.length}</span>
            </div>
            <div className="mkt-list">
              {mktAttention
                .filter(item => !mktSearch || item.name.includes(mktSearch.toLowerCase()))
                .filter(item => {
                  if (mktCat === 'All') return true
                  if (mktCat === 'Plugins') return item.kind === 'Plugin'
                  return item.kind === 'MCP'
                })
                .map(item => (
                  <div key={item.id} className="mkt-item">
                    <div className="mkt-item-icon" style={{ background: item.letterBg }}>
                      <span>{item.letter}</span>
                      <i className="mkt-item-dot" style={{ background: mktAuthenticated.includes(item.id) ? '#30a46c' : item.statusDot }} />
                    </div>
                    <div className="mkt-item-body">
                      <div className="mkt-item-head">
                        <span className="mkt-item-name">{item.name}</span>
                        <span className="mkt-item-kind">{item.kind}</span>
                      </div>
                      <div className="mkt-item-detail">
                        {mktAuthenticated.includes(item.id) ? 'Authenticated in Local, Cloud' : item.detail}
                      </div>
                    </div>
                    {item.needsAuth && !mktAuthenticated.includes(item.id) && (
                      <button
                        type="button"
                        className="mkt-auth-btn"
                        onClick={() => setMktAuthenticated(prev => [...prev, item.id])}
                      >
                        Authenticate
                      </button>
                    )}
                  </div>
                ))}
            </div>
          </>
        )}

        {(mktCat === 'All' || mktCat === 'MCPs') && (
          <button type="button" className="mkt-new-mcp">
            <span className="mkt-new-mcp-plus"><Plus size={16} /></span>
            <span className="mkt-new-mcp-text">
              <span className="mkt-new-mcp-title">New MCP Server</span>
              <span className="mkt-new-mcp-desc">Add a Custom MCP Server</span>
            </span>
          </button>
        )}

        {mktCat !== 'All' && mktCat !== 'Plugins' && mktCat !== 'MCPs' && (
          <div className="mkt-empty">
            <Package size={28} />
            <div className="mkt-empty-title">No {mktCat} installed</div>
            <div className="mkt-empty-desc">Browse the marketplace to add {mktCat.toLowerCase()}</div>
            <button type="button" className="mkt-browse-btn">Browse Marketplace</button>
          </div>
        )}
      </div>
    </div>
  )
}

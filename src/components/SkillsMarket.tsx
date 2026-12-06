import { useMemo, useState } from 'react';
import {
  Check,
  Download,
  LayoutGrid,
  List,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  MARKET_SKILLS,
  SKILL_BY_ID,
  type CustomSkill,
  type SkillDef,
} from '../data/skills';

type Props = {
  installed: string[];
  setInstalled: (ids: string[]) => void;
  enabled: string[];
  setEnabled: (ids: string[]) => void;
  custom: CustomSkill[];
  setCustom: (list: CustomSkill[]) => void;
};

type Filter = 'all' | 'installed' | 'market';
type View = 'grid' | 'list';

export default function SkillsMarket({
  installed,
  setInstalled,
  enabled,
  setEnabled,
  custom,
  setCustom,
}: Props) {
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [view, setView] = useState<View>(
    () => (localStorage.getItem('plume-skills-view') as View) || 'grid',
  );
  const [formOpen, setFormOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');

  const setV = (v: View) => {
    setView(v);
    localStorage.setItem('plume-skills-view', v);
  };

  const customDefs: SkillDef[] = useMemo(
    () =>
      custom.map((c) => ({
        id: c.id,
        label: c.label,
        desc: c.desc,
        icon: Sparkles,
        author: 'You',
        category: 'Custom',
        downloads: '—',
      })),
    [custom],
  );

  const all = useMemo(() => [...customDefs, ...MARKET_SKILLS], [customDefs]);

  const isInstalled = (id: string) => installed.includes(id) || id.startsWith('custom:');
  const isOn = (id: string) => enabled.includes(id);

  const visible = useMemo(() => {
    const term = q.trim().toLowerCase();
    return all.filter((s) => {
      if (filter === 'installed' && !isInstalled(s.id)) return false;
      if (filter === 'market' && isInstalled(s.id)) return false;
      if (!term) return true;
      return (
        s.label.toLowerCase().includes(term) ||
        s.desc.toLowerCase().includes(term) ||
        s.author.toLowerCase().includes(term) ||
        s.category.toLowerCase().includes(term)
      );
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all, q, filter, installed, custom]);

  const install = (s: SkillDef) => {
    setInstalled([...installed, s.id]);
    if (!enabled.includes(s.id)) setEnabled([...enabled, s.id]);
  };

  const remove = (id: string) => {
    setInstalled(installed.filter((x) => x !== id));
    setEnabled(enabled.filter((x) => x !== id));
  };

  const toggle = (id: string) => {
    setEnabled(
      enabled.includes(id) ? enabled.filter((x) => x !== id) : [...enabled, id],
    );
  };

  const deleteCustom = (id: string) => {
    setCustom(custom.filter((c) => c.id !== id));
    setEnabled(enabled.filter((x) => x !== id));
  };

  const addCustom = () => {
    const label = newName.trim();
    if (!label) return;
    const id = `custom:${Date.now().toString(36)}`;
    setCustom([...custom, { id, label, desc: newDesc.trim() || 'Custom skill' }]);
    setEnabled([...enabled, id]);
    setNewName('');
    setNewDesc('');
    setFormOpen(false);
    setFilter('installed');
  };

  const installedCount = all.filter((s) => isInstalled(s.id)).length;

  const actions = (s: SkillDef) => {
    const inst = isInstalled(s.id);
    const on = isOn(s.id);
    const customItem = s.id.startsWith('custom:');
    return (
      <div className="skill-actions">
        {inst ? (
          <>
            <button
              className={`switch${on ? ' on' : ''}`}
              type="button"
              role="switch"
              aria-checked={on}
              aria-label={`Enable ${s.label}`}
              title={on ? 'Enabled — click to disable' : 'Disabled — click to enable'}
              onClick={() => toggle(s.id)}
            >
              <span className="switch-thumb" />
            </button>
            {customItem ? (
              <button
                className="icon-btn skill-del"
                type="button"
                title="Delete skill"
                onClick={() => deleteCustom(s.id)}
              >
                <Trash2 />
              </button>
            ) : (
              <button
                className="settings-btn"
                type="button"
                onClick={() => remove(s.id)}
              >
                Remove
              </button>
            )}
          </>
        ) : (
          <button className="install-btn" type="button" onClick={() => install(s)}>
            <Plus />
            Add
          </button>
        )}
      </div>
    );
  };

  const card = (s: SkillDef) => {
    const Icon = s.icon;
    const inst = isInstalled(s.id);
    return (
      <div className={`skill-card${inst ? ' installed' : ''}`} key={s.id}>
        <div className="skill-card-top">
          <span className={`skill-icon${isOn(s.id) ? ' on' : ''}`}>
            <Icon />
          </span>
          <div className="skill-card-title">
            <span className="skill-card-name">
              {s.label}
              {s.id.startsWith('custom:') && <span className="skill-badge">Yours</span>}
            </span>
            <span className="skill-card-author">{s.author}</span>
          </div>
          {inst && <Check className="skill-card-check" />}
        </div>
        <p className="skill-card-desc">{s.desc}</p>
        <div className="skill-card-meta">
          <span className="skill-tag">{s.category}</span>
          <span className="skill-dl">
            <Download />
            {s.downloads}
          </span>
        </div>
        {actions(s)}
      </div>
    );
  };

  const row = (s: SkillDef) => {
    const Icon = s.icon;
    const inst = isInstalled(s.id);
    return (
      <div className={`skill-row${inst ? ' installed' : ''}`} key={s.id}>
        <span className={`skill-icon${isOn(s.id) ? ' on' : ''}`}>
          <Icon />
        </span>
        <div className="skill-row-main">
          <span className="skill-card-name">
            {s.label}
            {s.id.startsWith('custom:') && <span className="skill-badge">Yours</span>}
          </span>
          <span className="skill-row-desc">{s.desc}</span>
        </div>
        <span className="skill-tag hide-sm">{s.category}</span>
        <span className="skill-dl hide-sm">
          <Download />
          {s.downloads}
        </span>
        {actions(s)}
      </div>
    );
  };

  return (
    <>
      <h2 className="settings-heading">Skills</h2>
      <p className="settings-sub">
        {installedCount} of {all.length} installed — enabled skills are added to Plume’s
        instructions.
      </p>

      {formOpen && (
        <div className="skill-form">
          <input
            className="settings-input"
            placeholder="Skill name (e.g. Regex pro)"
            value={newName}
            maxLength={40}
            autoFocus
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && addCustom()}
          />
          <input
            className="settings-input"
            placeholder="What does it do?"
            value={newDesc}
            maxLength={90}
            onChange={(e) => setNewDesc(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && addCustom()}
          />
          <div className="skill-form-actions">
            <button className="settings-btn" type="button" onClick={addCustom}>
              Add
            </button>
            <button
              className="settings-btn"
              type="button"
              onClick={() => {
                setFormOpen(false);
                setNewName('');
                setNewDesc('');
              }}
            >
              <X />
            </button>
          </div>
        </div>
      )}

      <div className="skills-toolbar">
        <div className="skills-search">
          <Search />
          <input
            placeholder="Search skills…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <div className="skills-filters">
          {(
            [
              ['all', 'All'],
              ['installed', 'Installed'],
              ['market', 'Marketplace'],
            ] as [Filter, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              className={`filter-pill${filter === id ? ' on' : ''}`}
              type="button"
              onClick={() => setFilter(id)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="view-toggle">
          <button
            className={`view-btn${view === 'grid' ? ' on' : ''}`}
            type="button"
            title="Grid view"
            onClick={() => setV('grid')}
          >
            <LayoutGrid />
          </button>
          <button
            className={`view-btn${view === 'list' ? ' on' : ''}`}
            type="button"
            title="List view"
            onClick={() => setV('list')}
          >
            <List />
          </button>
        </div>
        <button
          className="settings-btn skill-new"
          type="button"
          onClick={() => setFormOpen((v) => !v)}
        >
          <Plus />
          New skill
        </button>
      </div>

      {visible.length === 0 ? (
        <div className="search-empty">No skills match “{q}”</div>
      ) : (
        <div className={view === 'grid' ? 'skills-grid' : 'skills-list'}>
          {visible.map(view === 'grid' ? card : row)}
        </div>
      )}
    </>
  );
}

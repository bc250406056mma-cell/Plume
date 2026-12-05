import React, { useState } from 'react';

interface Couplet {
  id: number;
  sher: string;
  poet: string;
  transliteration: string;
  meaning: string;
  category: string;
}

const sampleCouplets: Couplet[] = [
  {
    id: 1,
    sher: `हज़ारों ख्वाहिशें ऐसी कि हर ख्वाहिश पे दम निकले,
بہت نکلے مرے अरमान लेकिन फिर भी कम निकले।`,
    poet: 'Mirza Ghalib',
    transliteration: 'Hazaaron khwahishein aisi ke har khwahish pe dam nikle',
    meaning: 'Thousands of desires, each worth dying for... many of them were fulfilled, yet I yearn for more.',
    category: 'Classical'
  },
  {
    id: 2,
    sher: `محبت करने वाले कम न होंगे,
तेरी محفل में लेकिन हम न होंगे।`,
    poet: 'Hafeez Jalandhari',
    transliteration: 'Mohabbat karne wale kam na honge',
    meaning: 'There will be no shortage of lovers, but in your gathering, I will no longer be there.',
    category: 'Romance'
  },
  {
    id: 3,
    sher: `خودی کو کر बुलंद इतना कि हर تقدیر से पहले,
خدا بندے سے خود پوچھے بتا تیری رضا کیا ہے۔`,
    poet: 'Allama Iqbal',
    transliteration: 'Khudi ko kar buland itna ke har taqdeer se pehle',
    meaning: 'Elevate your self-respect so high that before every decree, God Himself asks you: \'What is your desire?\'',
    category: 'Philosophical'
  }
];

export function RekhtaApp() {
  const [couplets, setCouplets] = useState<Couplet[]>(sampleCouplets);
  const [searchTerm, setSearchTerm] = useState('');
  const [activePoet, setActivePoet] = useState<string>('All');
  const [newSher, setNewSher] = useState('');
  const [newPoet, setNewPoet] = useState('');
  const [newMeaning, setNewMeaning] = useState('');

  const filteredCouplets = couplets.filter(c => {
    const matchesSearch = c.sher.toLowerCase().includes(searchTerm.toLowerCase()) || 
                          c.poet.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          c.meaning.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesPoet = activePoet === 'All' || c.poet === activePoet;
    return matchesSearch && matchesPoet;
  });

  const addCouplet = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSher || !newPoet) return;
    const item: Couplet = {
      id: Date.now(),
      sher: newSher,
      poet: newPoet,
      transliteration: '',
      meaning: newMeaning || 'No translation provided.',
      category: 'User Added'
    };
    setCouplets([item, ...couplets]);
    setNewSher('');
    setNewPoet('');
    setNewMeaning('');
  };

  return (
    <div style={styles.container}>
      <header style={styles.header}>
        <h1 style={styles.title}>Rekhta TSX GUI</h1>
        <p style={styles.subtitle}>Urdu Poetry & Sher-o-Shayari Desktop Workspace</p>
      </header>

      <div style={styles.toolbar}>
        <input 
          type="text" 
          placeholder="Search poetry, poet, meaning..." 
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          style={styles.searchInput}
        />
        <select 
          value={activePoet} 
          onChange={(e) => setActivePoet(e.target.value)}
          style={styles.select}
        >
          <option value="All">All Poets</option>
          <option value="Mirza Ghalib">Mirza Ghalib</option>
          <option value="Hafeez Jalandhari">Hafeez Jalandhari</option>
          <option value="Allama Iqbal">Allama Iqbal</option>
          <option value="User Added">User Added</option>
        </select>
      </div>

      <div style={styles.grid}>
        <div style={styles.feedColumn}>
          {filteredCouplets.map(c => (
            <div key={c.id} style={styles.card}>
              <div style={styles.sherText}>{c.sher}</div>
              <div style={styles.poetName}>— {c.poet}</div>
              <div style={styles.meaningBox}>
                <strong>Meaning:</strong> {c.meaning}
              </div>
              <div style={styles.tag}>{c.category}</div>
            </div>
          ))}
          {filteredCouplets.length === 0 && (
            <p style={styles.empty}>No couplets found matching your criteria.</p>
          )}
        </div>

        <div style={styles.formColumn}>
          <form onSubmit={addCouplet} style={styles.form}>
            <h3 style={styles.formTitle}>Add New Sher</h3>
            <textarea 
              placeholder="Enter Urdu / Hindi Sher..."
              value={newSher}
              onChange={(e) => setNewSher(e.target.value)}
              style={styles.textarea}
              rows={3}
              required
            />
            <input 
              type="text" 
              placeholder="Poet Name (e.g. Faiz Ahmad Faiz)"
              value={newPoet}
              onChange={(e) => setNewPoet(e.target.value)}
              style={styles.input}
              required
            />
            <textarea 
              placeholder="English Meaning / Context..."
              value={newMeaning}
              onChange={(e) => setNewMeaning(e.target.value)}
              style={styles.textarea}
              rows={2}
            />
            <button type="submit" style={styles.button}>Publish Sher</button>
          </form>
        </div>
      </div>
    </div>
  );
}

const styles = {
  container: {
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    backgroundColor: '#0f172a',
    color: '#f8fafc',
    minHeight: '100vh',
    padding: '24px',
    boxSizing: 'border-box' as const,
  },
  header: {
    marginBottom: '24px',
    borderBottom: '1px solid #334155',
    paddingBottom: '16px',
  },
  title: {
    margin: 0,
    fontSize: '28px',
    fontWeight: 700,
    color: '#38bdf8',
  },
  subtitle: {
    margin: '4px 0 0 0',
    color: '#94a3b8',
    fontSize: '14px',
  },
  toolbar: {
    display: 'flex',
    gap: '12px',
    marginBottom: '24px',
  },
  searchInput: {
    flex: 1,
    padding: '10px 16px',
    borderRadius: '8px',
    border: '1px solid #334155',
    backgroundColor: '#1e293b',
    color: '#f8fafc',
    fontSize: '14px',
  },
  select: {
    padding: '10px 16px',
    borderRadius: '8px',
    border: '1px solid #334155',
    backgroundColor: '#1e293b',
    color: '#f8fafc',
    fontSize: '14px',
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: '2fr 1fr',
    gap: '24px',
  },
  feedColumn: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '16px',
  },
  card: {
    backgroundColor: '#1e293b',
    borderRadius: '12px',
    padding: '20px',
    border: '1px solid #334155',
    boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)',
  },
  sherText: {
    fontSize: '18px',
    lineHeight: '1.6',
    whiteSpace: 'pre-line' as const,
    fontFamily: 'Georgia, serif',
    color: '#e2e8f0',
    marginBottom: '12px',
  },
  poetName: {
    fontSize: '14px',
    fontWeight: 600,
    color: '#38bdf8',
    textAlign: 'right' as const,
    marginBottom: '12px',
  },
  meaningBox: {
    fontSize: '13px',
    backgroundColor: '#0f172a',
    padding: '10px',
    borderRadius: '6px',
    color: '#94a3b8',
    borderLeft: '3px solid #38bdf8',
  },
  tag: {
    display: 'inline-block',
    marginTop: '10px',
    fontSize: '11px',
    backgroundColor: '#334155',
    color: '#cbd5e1',
    padding: '2px 8px',
    borderRadius: '4px',
  },
  empty: {
    color: '#64748b',
    textAlign: 'center' as const,
    padding: '40px',
  },
  formColumn: {
    backgroundColor: '#1e293b',
    borderRadius: '12px',
    padding: '20px',
    border: '1px solid #334155',
    height: 'fit-content',
  },
  form: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '14px',
  },
  formTitle: {
    margin: '0 0 8px 0',
    fontSize: '18px',
    color: '#f8fafc',
  },
  textarea: {
    padding: '10px',
    borderRadius: '8px',
    border: '1px solid #334155',
    backgroundColor: '#0f172a',
    color: '#f8fafc',
    fontSize: '14px',
    resize: 'vertical' as const,
  },
  input: {
    padding: '10px',
    borderRadius: '8px',
    border: '1px solid #334155',
    backgroundColor: '#0f172a',
    color: '#f8fafc',
    fontSize: '14px',
  },
  button: {
    backgroundColor: '#0284c7',
    color: '#ffffff',
    border: 'none',
    padding: '12px',
    borderRadius: '8px',
    fontWeight: 600,
    cursor: 'pointer',
    transition: 'background 0.2s',
  }
};

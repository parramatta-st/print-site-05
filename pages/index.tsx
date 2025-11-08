import { useEffect, useMemo, useState } from 'react';
import type { Material, Health } from '../lib/types';
import { fetchJson } from '../utils/http';

type Step = 'year' | 'subject' | 'topic' | 'items';
type Group = { subject: string; topic: string; year: string; items: Material[] };

const TYPE_ORDER: Record<string, number> = { Lesson: 1, Revision: 2, Homework: 3, Assessment: 4 };
const KNOWN_TYPES = new Set(['Lesson','Revision','Homework','Assessment'] as const);

function s(x: any) { return typeof x === 'string' ? x : x == null ? '' : String(x); }
function num(x: any, d = 0) { const n = Number(x); return Number.isFinite(n) ? n : d; }

function normalizeCatalog(raw: any[]): Material[] {
  return raw.map((m, i) => {
    const type = s(m?.type);
    return {
      id: num(m?.id, i + 1),
      subject: s(m?.subject),
      topic: s(m?.topic),
      year: s(m?.year),
      type: (KNOWN_TYPES.has(type as any) ? (type as any) : 'Lesson'),
      path: s(m?.path) || undefined,
    };
  });
}

function sortMaterials(a: Material, b: Material) {
  const ao = TYPE_ORDER[a.type] ?? 99;
  const bo = TYPE_ORDER[b.type] ?? 99;
  if (ao !== bo) return ao - bo;
  const ap = s(a.path);
  const bp = s(b.path);
  const p = ap.localeCompare(bp);
  if (p !== 0) return p;
  return a.id - b.id;
}

function basename(p?: string) {
  if (!p) return '';
  const name = p.split(/[/\\]/).pop() || '';
  return name.replace(/\.(pdf|PDF)$/,'').trim();
}

function displayName(item: Material, indexInGroup: number) {
  const base = basename(item.path);
  if (base) return base;
  // Fallback: "Lesson #3" etc
  return `${item.type} #${indexInGroup + 1}`;
}

// Icons
function IconFolder() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden>
      <path fill="currentColor" d="M10 4l2 2h6a2 2 0 012 2v1H4V6a2 2 0 012-2h4z" opacity=".6"/>
      <path fill="currentColor" d="M3 9h18v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z"/>
    </svg>
  );
}
function IconBook(){return(<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden><path fill="currentColor" d="M6 4h10a2 2 0 012 2v12a1 1 0 01-1 1H7a3 3 0 00-3 3V6a2 2 0 012-2z"/><path fill="currentColor" d="M6 4a2 2 0 00-2 2v13a3 3 0 013-3h10V6a2 2 0 00-2-2H6z" opacity=".5"/></svg>);}
function IconMath(){return(<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden><path fill="currentColor" d="M5 5h14v2H5zM5 11h6v2H5zM13 17h6v2h-6zM15 11h4v2h-4z"/></svg>);}
function IconArrowLeft(){return(<svg width="18" height="18" viewBox="0 0 24 24"><path fill="currentColor" d="M14 7l-5 5 5 5V7z"/></svg>);}

function Tile({ label, sublabel, onClick, icon }: { label: string; sublabel?: string; onClick: () => void; icon?: JSX.Element; }) {
  return (
    <button className="tile" onClick={onClick}>
      <div className="tileIcon">{icon || <IconFolder/>}</div>
      <div className="tileText">
        <div className="tileLabel">{label}</div>
        {sublabel ? <div className="tileSub">{sublabel}</div> : null}
      </div>
    </button>
  );
}

export default function Home() {
  const [health, setHealth] = useState<Health | null>(null);
  const [catalog, setCatalog] = useState<Material[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [normalizedCount, setNormalizedCount] = useState(0);

  const [step, setStep] = useState<Step>('year');
  const [year, setYear] = useState<string>('');
  const [subject, setSubject] = useState<string>('');
  const [topic, setTopic] = useState<string>('');
  const [qty, setQty] = useState<number>(1);

  const [student, setStudent] = useState<string>('');
  const [tutor, setTutor] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  // Clear status message after 4s
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(null), 4000);
    return () => clearTimeout(t);
  }, [message]);

  // Restore student/tutor
  useEffect(() => {
    const st = localStorage.getItem('st_student') || '';
    const tt = localStorage.getItem('st_tutor') || '';
    setStudent(st); setTutor(tt);
  }, []);
  useEffect(() => { localStorage.setItem('st_student', student || ''); }, [student]);
  useEffect(() => { localStorage.setItem('st_tutor', tutor || ''); }, [tutor]);

  async function loadAll() {
    setLoading(true); setError(null); setNormalizedCount(0);
    try {
      const h = await fetchJson('/api/print-proxy?action=health', { timeoutMs: 8000 });
      setHealth(h);
    } catch { setHealth(null); setError('Health check failed. Is the print service reachable?'); }
    try {
      const c = await fetchJson('/api/print-proxy?action=catalog', { timeoutMs: 12000 });
      const raw: any[] = Array.isArray(c) ? c : (Array.isArray(c?.items) ? c.items : []);
      const items = normalizeCatalog(raw);
      const normalized = raw.filter((m) => {
        const t = s(m?.type);
        return !KNOWN_TYPES.has(t as any) || m?.id == null;
      }).length;
      setNormalizedCount(normalized);
      setCatalog(items);
    } catch { setCatalog([]); setError('Failed to load catalog.'); }
    finally { setLoading(false); }
  }
  useEffect(() => { loadAll(); }, []);

  const years = useMemo(() => Array.from(new Set(catalog.map(x => x.year))).sort(), [catalog]);
  const subjects = useMemo(() => Array.from(new Set(catalog.filter(x => !year || x.year === year).map(x => x.subject))).sort(), [catalog, year]);
  const topicStats = useMemo(() => {
    // Compute per-topic counts for current year+subject
    const stats: Record<string, { Lesson: number; Revision: number; Homework: number; Assessment: number }> = {};
    for (const m of catalog) {
      if (year && m.year !== year) continue;
      if (subject && m.subject !== subject) continue;
      const s = (stats[m.topic] ||= { Lesson:0, Revision:0, Homework:0, Assessment:0 });
      (s as any)[m.type]++;
    }
    return stats;
  }, [catalog, year, subject]);
  const topics = useMemo(() => Array.from(new Set(catalog
    .filter(x => (!year || x.year === year) && (!subject || x.subject === subject))
    .map(x => x.topic))).sort(), [catalog, year, subject]);

  const groups: Group[] = useMemo(() => {
    const map = new Map<string, Group>();
    for (const m of catalog) {
      if (year && m.year !== year) continue;
      if (subject && m.subject !== subject) continue;
      if (topic && m.topic !== topic) continue;
      const key = `${m.subject}||${m.topic}||${m.year}`;
      const g = map.get(key) || { subject: m.subject, topic: m.topic, year: m.year, items: [] };
      g.items.push(m);
      map.set(key, g);
    }
    return Array.from(map.values()).sort((a, b) => (a.subject + a.topic + a.year).localeCompare(b.subject + b.topic + b.year));
  }, [catalog, year, subject, topic]);

  function goHome() { setYear(''); setSubject(''); setTopic(''); setStep('year'); setMessage(null); }
  function goBack() {
    setMessage(null);
    if (step === 'items') setStep('topic');
    else if (step === 'topic') setStep('subject');
    else if (step === 'subject') setStep('year');
  }

  async function logPrint(payload: any) {
    try { await fetch('/api/log-print', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }); } catch {}
  }

  async function printMaterial(id: number) {
    if (!student.trim()) { setMessage('Please enter a student before printing.'); return; }
    setBusy(true); setMessage(null);
    try {
      const r = await fetchJson('/api/print-proxy?action=print', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ material_id: id, qty, student, tutor }), timeoutMs: 20000
      });
      setMessage(r?.ok ? 'Sent to printer.' : `Error: ${r?.error || 'Unknown'}`);
      await logPrint({ when: new Date().toISOString(), kind: 'single', student, tutor, year, subject, topic, material_id: id, qty, printer: health?.printer, ok: !!r?.ok });
    } catch {
      setMessage('Failed to print item.');
      await logPrint({ when: new Date().toISOString(), kind: 'single', student, tutor, year, subject, topic, material_id: id, qty, printer: health?.printer, ok: false });
    } finally { setBusy(false); }
  }

  async function printSelectedTopic(g: Group) {
    if (!student.trim()) { setMessage('Please enter a student before printing.'); return; }
    setBusy(true); setMessage(null);
    try {
      const r = await fetchJson('/api/print-proxy?action=print-topic', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subject: g.subject, topic: g.topic, year: g.year, qty, student, tutor }), timeoutMs: 40000
      });
      setMessage(r?.ok ? 'Topic sent to printer.' : `Error: ${r?.error || 'Unknown'}`);
      const types = g.items.map(i => i.type);
      await logPrint({ when: new Date().toISOString(), kind: 'topic', student, tutor, year: g.year, subject: g.subject, topic: g.topic, types, qty, printer: health?.printer, ok: !!r?.ok });
    } catch {
      setMessage('Failed to print topic.');
      const types = g.items.map(i => i.type);
      await logPrint({ when: new Date().toISOString(), kind: 'topic', student, tutor, year: g.year, subject: g.subject, topic: g.topic, types, qty, printer: health?.printer, ok: false });
    } finally { setBusy(false); }
  }

  return (
    <div className="container">
      {/* HEADER */}
      <div className="header">
        <h1 className="title" style={{display:'flex',alignItems:'center',gap:12}}>
          <img src="/favicon.svg" alt="" width={24} height={24}/>
          Success Tutoring <span className="orange">Print Portal</span>
        </h1>
        <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
          <button className="btn secondary" onClick={goHome} title="Home">Home</button>
          {step !== 'year' && <button className="btn secondary icon-left" onClick={goBack} title="Back"><IconArrowLeft/>Back</button>}
          {health?.ok ? <span className="badge ok">Connected {health?.printer ? `· ${health.printer}` : ''}</span> : <span className="badge warn">Not Connected</span>}
        </div>
      </div>

      {/* STATUS */}
      <div className="card">
        <div className="grid">
          <div>
            <h3>Status</h3>
            <p className="small">
              {health?.ok ? <>Printer <b>{health?.printer || 'Unknown'}</b>{typeof health?.materials === 'number' ? <> · Catalog: <b>{health.materials}</b> items</> : null}</> : <>Service is not reachable. Ensure the local Mac service and tunnel are running.</>}
            </p>
            <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
              <button className="btn secondary" onClick={loadAll} disabled={loading}>Refresh</button>
            </div>
            {normalizedCount > 0 && <p className="small" style={{marginTop:8}}>⚠ Normalized {normalizedCount} item(s) (defaulted missing/unknown type to <b>Lesson</b>).</p>}
          </div>
          <div>
            <h3>Quantity</h3>
            <input className="input" type="number" min={1} max={50} value={qty} onChange={e => setQty(Math.min(50, Math.max(1, parseInt(e.target.value || '1', 10))))} />
            <p className="small">1–50 copies per request.</p>
          </div>
        </div>
      </div>

      {/* BREADCRUMBS */}
      <div className="card" style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:12}}>
        <div className="crumbs small">
          <span className="crumb" onClick={goHome}>All Years</span>
          {year && <> <span>›</span> <span className="crumb" onClick={()=>{setStep('subject'); setSubject(''); setTopic('');}}>{year}</span> </>}
          {subject && <> <span>›</span> <span className="crumb" onClick={()=>{setStep('topic'); setTopic('');}}>{subject}</span> </>}
          {topic && <> <span>›</span> <span className="crumb current">{topic}</span> </>}
        </div>
        {message && <div className="small">{message}</div>}
      </div>

      {/* STEP PANELS */}
      {step === 'year' && (
        <div className="card"><h3>Select a Year</h3>
          <div className="tiles">
            {years.map(y => (
              <Tile key={y} label={y || 'Unknown year'} icon={<IconFolder/>}
                onClick={()=>{setYear(y); setSubject(''); setTopic(''); setStep('subject');}} />
            ))}
          </div>
        </div>
      )}

      {step === 'subject' && (
        <div className="card"><h3>Select a Subject</h3>
          <div className="tiles">
            {subjects.map(su => (
              <Tile key={su} label={su} icon={su.toLowerCase().includes('math') ? <IconMath/> : <IconBook/>}
                onClick={()=>{setSubject(su); setTopic(''); setStep('topic');}} />
            ))}
          </div>
        </div>
      )}

      {step === 'topic' && (
        <div className="card"><h3>Select a Topic</h3>
          <div className="tiles">
            {topics.map(to => {
              const st = topicStats[to] || { Lesson:0, Revision:0, Homework:0, Assessment:0 };
              const counts = [`L:${st.Lesson}`, `R:${st.Revision}`, `H:${st.Homework}`].filter(x => !x.endsWith(':0')).join(' · ');
              return (
                <Tile key={to} label={to} sublabel={counts} icon={<IconFolder/>}
                  onClick={()=>{setTopic(to); setStep('items');}} />
              );
            })}
          </div>
        </div>
      )}

      {step === 'items' && (
        <div className="card">
          <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:8,flexWrap:'wrap'}}>
            <div>
              <h3>{subject} · {topic} · {year}</h3>
              {/* Type chips */}
              {groups.length === 1 && (() => {
                const c = { Lesson:0, Revision:0, Homework:0, Assessment:0 };
                for (const it of groups[0].items) (c as any)[it.type]++;
                return <div className="chips small" style={{marginTop:6}}>
                  {Object.entries(c).filter(([,v]) => v>0).map(([k,v]) => <span key={k} className="chip">{k[0]}:{v}</span>)}
                </div>;
              })()}
            </div>
            {groups.length === 1 && (
              <button className="btn" onClick={() => printSelectedTopic(groups[0])} disabled={busy || !health?.ok}>Print Topic (L+R+H)</button>
            )}
          </div>
          {groups.map((g, gi) => (
            <div key={`${g.subject}-${g.topic}-${g.year}-${gi}`} style={{ marginTop: 8 }}>
              <table className="table">
                <thead>
                  <tr>
                    <th style={{ width: 140 }}>Type</th>
                    <th>Name</th>
                    <th style={{ width: 140 }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {g.items.slice().sort(sortMaterials).map((item, idx) => (
                    <tr key={`${item.id}-${item.type}-${item.path || ''}`}>
                      <td data-label="Type">{item.type}</td>
                      <td data-label="Name">{displayName(item, idx)}</td>
                      <td data-label="Action"><button className="btn" onClick={() => printMaterial(item.id)} disabled={busy || !health?.ok}>Print</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <hr className="sep" />
            </div>
          ))}
        </div>
      )}

      {/* STICKY FOOTER BAR */}
      <div className="stickyBar">
        <div style={{display:'flex',gap:8,alignItems:'center',flexWrap:'wrap'}}>
          <span className="small">Before printing, enter:</span>
          <input className="input" placeholder="Student (required)" value={student} onChange={e=>setStudent(e.target.value)} style={{minWidth:220}}/>
          <input className="input" placeholder="Tutor (optional)" value={tutor} onChange={e=>setTutor(e.target.value)} style={{minWidth:180}}/>
          <span className="small" style={{opacity:.8}}>{student ? `Will tag jobs: “for ${student}”` : 'Student is required to print'}</span>
        </div>
      </div>

      <div className="footer">© Success Tutoring Print Portal · Built for Toshiba e‑STUDIO6525AC · Theme: dark/orange</div>
    </div>
  );
}

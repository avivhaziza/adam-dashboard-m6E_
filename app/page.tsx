"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Power, Activity, Zap, Brain, Settings, List,
  RefreshCw, CheckCircle, XCircle, AlertCircle, ChevronDown,
  ChevronUp, Save, Plus, Trash2, Play, Clock, Users, Shield, Pencil,
} from "lucide-react";

// ── Types ──────────────────────────────────────────────────────────────────────

type Tab = "overview" | "contacts" | "schedules" | "skills" | "memory" | "logs" | "persona" | "integrations";

interface Permissions {
  calendar: boolean;
  trello: boolean;
  whatsapp: boolean;
  web_search: boolean;
  memory: boolean;
  images: boolean;
}

interface ContactConfig {
  name: string;
  enabled: boolean;
  memory: boolean;
  persona_override: string;
  context: string;
  permissions: Permissions;
}

interface Schedule {
  id: string;
  name: string;
  cron: string;
  one_time?: boolean;
  run_at?: string;
  chat_id: string;
  prompt: string;
  enabled: boolean;
}

interface AgentStatus {
  active: boolean;
  messages_today: number;
  last_seen: string | null;
  model: string;
  integrations: Record<string, boolean>;
}

interface Skill {
  name: string;
  description: string;
  enabled: boolean;
  content?: string;
}

// ── Constants ──────────────────────────────────────────────────────────────────

const DAYS_HE = ["א׳", "ב׳", "ג׳", "ד׳", "ה׳", "ו׳", "ש׳"];
const DAYS_EN = ["0", "1", "2", "3", "4", "5", "6"]; // Sun=0

const SCHEDULE_PRESETS = [
  { label: "בוקר יומי — יומן + משימות", prompt: "תסכם לי את האירועים היום ואת המשימות הפתוחות ב-Trello" },
  { label: "סיכום שבועי", prompt: "תסכם לי את השבוע שעבר — מה הושג, מה נשאר פתוח, ומה ממתין לשבוע הבא" },
  { label: "תזכורת משימות", prompt: "תזכיר לי את כל המשימות הפתוחות שלי" },
  { label: "צ׳ק-אין ערב", prompt: "מה עשיתי היום? תשאל אותי שלוש שאלות לסיכום יום" },
  { label: "מותאם אישית", prompt: "" },
];

const PERMISSION_LABELS: Record<keyof Permissions, string> = {
  calendar: "יומן Google",
  trello: "Trello",
  whatsapp: "שליחת WhatsApp",
  web_search: "חיפוש באינטרנט",
  memory: "זיכרון שיחה",
  images: "יצירת תמונות",
};

const integrationLabels: Record<string, string> = {
  google_calendar: "Google Calendar", trello: "Trello",
  whatsapp: "WhatsApp", github: "GitHub", gemini: "Gemini", email: "Email",
};

const DEFAULT_PERMISSIONS: Permissions = {
  calendar: false, trello: false, whatsapp: false,
  web_search: false, memory: true, images: false,
};

const FULL_PERMISSIONS: Permissions = {
  calendar: true, trello: true, whatsapp: true,
  web_search: true, memory: true, images: true,
};

// ── Helpers ────────────────────────────────────────────────────────────────────

const timeAgo = (iso: string | null) => {
  if (!iso) return "לא ידוע";
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "עכשיו";
  if (m < 60) return `לפני ${m} דקות`;
  const h = Math.floor(m / 60);
  if (h < 24) return `לפני ${h} שעות`;
  return `לפני ${Math.floor(h / 24)} ימים`;
};

// Convert day checkboxes + hour/minute → cron expression
function buildCron(days: string[], hour: string, minute: string): string {
  const d = days.length === 7 || days.length === 0 ? "*" : days.join(",");
  return `${minute} ${hour} * * ${d}`;
}

// Parse cron → { days, hour, minute }
function parseCron(cron: string): { days: string[]; hour: string; minute: string } {
  const parts = cron.trim().split(/\s+/);
  if (parts.length < 5) return { days: [], hour: "8", minute: "0" };
  const [minute, hour, , , dayPart] = parts;
  const days = dayPart === "*" ? DAYS_EN.slice() : dayPart.split(",");
  return { days, hour, minute };
}

// ── Shared UI ──────────────────────────────────────────────────────────────────

const inputStyle: React.CSSProperties = {
  width: "100%", padding: "8px 12px", borderRadius: 8,
  background: "#0a0a0f", border: "1px solid #1e1e2e",
  color: "#e8e8f0", fontSize: 13, outline: "none",
};
const labelStyle: React.CSSProperties = {
  display: "block", fontSize: 12, color: "#8888a8", marginBottom: 6,
};

function Card({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ background: "#111118", border: "1px solid #1e1e2e", borderRadius: 12, padding: 20 }}>
      {children}
    </div>
  );
}

function Toggle({ value, onChange, disabled = false }: { value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button onClick={() => onChange(!value)} disabled={disabled} style={{ width: 44, height: 24, borderRadius: 12, flexShrink: 0, background: value ? "#6366f1" : "#2a2a3a", border: "none", cursor: disabled ? "not-allowed" : "pointer", position: "relative", transition: "background 0.2s", opacity: disabled ? 0.5 : 1 }}>
      <span style={{ position: "absolute", top: 3, right: value ? 22 : 3, width: 18, height: 18, borderRadius: "50%", background: "#fff", transition: "right 0.2s", display: "block" }} />
    </button>
  );
}

function Btn({ onClick, disabled, danger, secondary, small, children }: { onClick: () => void; disabled?: boolean; danger?: boolean; secondary?: boolean; small?: boolean; children: React.ReactNode }) {
  return (
    <button onClick={onClick} disabled={disabled} style={{ display: "flex", alignItems: "center", gap: 6, padding: small ? "6px 12px" : "8px 16px", borderRadius: 8, border: "none", cursor: disabled ? "not-allowed" : "pointer", fontSize: small ? 12 : 13, fontWeight: 500, background: danger ? "#ef444422" : secondary ? "#1e1e2e" : "#6366f1", color: danger ? "#ef4444" : secondary ? "#8888a8" : "#fff", opacity: disabled ? 0.6 : 1 }}>
      {children}
    </button>
  );
}

function StatusPill({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span style={{ fontSize: 11, padding: "2px 8px", borderRadius: 20, background: ok ? "#22c55e22" : "#ef444422", color: ok ? "#22c55e" : "#ef4444" }}>
      {label}
    </span>
  );
}

// ── Day + Time Picker ──────────────────────────────────────────────────────────

function DayTimePicker({ cron, onChange }: { cron: string; onChange: (cron: string) => void }) {
  const parsed = parseCron(cron);
  const [days, setDays] = useState<string[]>(parsed.days);
  const [hour, setHour] = useState(parsed.hour);
  const [minute, setMinute] = useState(parsed.minute);

  const toggleDay = (d: string) => {
    const next = days.includes(d) ? days.filter(x => x !== d) : [...days, d];
    setDays(next);
    onChange(buildCron(next, hour, minute));
  };

  return (
    <div style={{ display: "grid", gap: 10 }}>
      <div>
        <label style={labelStyle}>ימים</label>
        <div style={{ display: "flex", gap: 6 }}>
          {DAYS_HE.map((label, i) => {
            const val = DAYS_EN[i];
            const active = days.includes(val);
            return (
              <button key={val} onClick={() => toggleDay(val)} style={{ width: 36, height: 36, borderRadius: 8, border: `1px solid ${active ? "#6366f1" : "#1e1e2e"}`, background: active ? "#6366f133" : "#0a0a0f", color: active ? "#6366f1" : "#8888a8", cursor: "pointer", fontSize: 13, fontWeight: 600 }}>
                {label}
              </button>
            );
          })}
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <div>
          <label style={labelStyle}>שעה</label>
          <select value={hour} onChange={e => { setHour(e.target.value); onChange(buildCron(days, e.target.value, minute)); }} style={inputStyle}>
            {Array.from({ length: 24 }, (_, i) => <option key={i} value={String(i)}>{String(i).padStart(2, "0")}:00</option>)}
          </select>
        </div>
        <div>
          <label style={labelStyle}>דקה</label>
          <select value={minute} onChange={e => { setMinute(e.target.value); onChange(buildCron(days, hour, e.target.value)); }} style={inputStyle}>
            {["0", "15", "30", "45"].map(m => <option key={m} value={m}>{m.padStart(2, "0")}</option>)}
          </select>
        </div>
      </div>
      <div style={{ fontSize: 11, color: "#4444a0" }}>cron: <code style={{ background: "#1a1a28", padding: "1px 6px", borderRadius: 4 }}>{buildCron(days, hour, minute)}</code></div>
    </div>
  );
}

// ── Permissions Editor ─────────────────────────────────────────────────────────

function PermissionsEditor({ perms, onChange }: { perms: Permissions; onChange: (p: Permissions) => void }) {
  return (
    <div style={{ display: "grid", gap: 8 }}>
      {(Object.keys(PERMISSION_LABELS) as Array<keyof Permissions>).map(key => (
        <div key={key} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 12px", borderRadius: 8, background: "#0a0a0f", border: "1px solid #1e1e2e" }}>
          <span style={{ fontSize: 13, color: "#e8e8f0" }}>{PERMISSION_LABELS[key]}</span>
          <Toggle value={perms[key]} onChange={v => onChange({ ...perms, [key]: v })} />
        </div>
      ))}
    </div>
  );
}

// ── Overview Tab ───────────────────────────────────────────────────────────────

function OverviewTab({ status, onToggle, loading }: { status: AgentStatus | null; onToggle: () => void; loading: boolean }) {
  if (!status) return <Card><div style={{ textAlign: "center", padding: 40, color: "#8888a8" }}><AlertCircle size={32} style={{ margin: "0 auto 12px" }} /><div>לא מצליח להתחבר לאדם</div></div></Card>;
  return (
    <div style={{ display: "grid", gap: 16 }}>
      <Card>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div>
            <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 4 }}>{status.active ? "אדם פעיל" : "אדם כבוי"}</div>
            <div style={{ fontSize: 13, color: "#8888a8" }}>{status.active ? `נראה לאחרונה ${timeAgo(status.last_seen)}` : "לא מגיב להודעות"}</div>
          </div>
          <button onClick={onToggle} disabled={loading} style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 20px", borderRadius: 8, border: "none", cursor: loading ? "not-allowed" : "pointer", fontSize: 14, fontWeight: 600, background: status.active ? "#ef4444" : "#22c55e", color: "#fff", opacity: loading ? 0.6 : 1 }}>
            <Power size={16} />{status.active ? "כבה" : "הפעל"}
          </button>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 16 }}>
          <span style={{ width: 10, height: 10, borderRadius: "50%", background: status.active ? "#22c55e" : "#ef4444", boxShadow: status.active ? "0 0 8px #22c55e" : "none", display: "inline-block" }} />
          <span style={{ fontSize: 13, color: "#8888a8" }}>מודל: {status.model}</span>
        </div>
      </Card>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <Card><div style={{ fontSize: 28, fontWeight: 700, color: "#6366f1" }}>{status.messages_today}</div><div style={{ fontSize: 13, color: "#8888a8", marginTop: 4 }}>הודעות היום</div></Card>
        <Card><div style={{ fontSize: 28, fontWeight: 700, color: "#6366f1" }}>{Object.values(status.integrations || {}).filter(Boolean).length}</div><div style={{ fontSize: 13, color: "#8888a8", marginTop: 4 }}>אינטגרציות פעילות</div></Card>
      </div>
      <Card>
        <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 12 }}>אינטגרציות</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          {Object.entries(status.integrations || {}).map(([key, ok]) => (
            <div key={key} style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 12px", borderRadius: 8, background: "#0a0a0f", border: "1px solid #1e1e2e" }}>
              <span style={{ color: ok ? "#22c55e" : "#ef4444" }}>{ok ? <CheckCircle size={13} /> : <XCircle size={13} />}</span>
              <span style={{ fontSize: 13, color: "#8888a8", flex: 1 }}>{integrationLabels[key] || key}</span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

// ── Contacts Tab ───────────────────────────────────────────────────────────────

function ContactsTab() {
  const [contacts, setContacts] = useState<Record<string, ContactConfig>>({});
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [newPhone, setNewPhone] = useState("");
  const [newName, setNewName] = useState("");
  const [saving, setSaving] = useState<string | null>(null);

  const fetch_ = useCallback(async () => {
    setLoading(true);
    try { setContacts((await (await fetch("/api/contacts")).json()).contacts || {}); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { fetch_(); }, [fetch_]);

  const save = async (chat_id: string, patch: Partial<ContactConfig>) => {
    setSaving(chat_id);
    try {
      const res = await fetch("/api/contacts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id, ...patch }) });
      setContacts((await res.json()).contacts || {});
    } finally { setSaving(null); }
  };

  const del = async (chat_id: string) => {
    await fetch("/api/contacts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "delete", chat_id }) });
    setExpanded(null);
    fetch_();
  };

  const addContact = async () => {
    if (!newPhone.trim()) return;
    const chat_id = newPhone.includes("@") ? newPhone.trim() : `${newPhone.replace(/\D/g, "")}@c.us`;
    await save(chat_id, { name: newName || chat_id, enabled: true, memory: true, persona_override: "", context: "", permissions: DEFAULT_PERMISSIONS });
    setNewPhone(""); setNewName(""); setAdding(false);
    setExpanded(chat_id);
  };

  if (loading) return <div style={{ color: "#8888a8", padding: 40, textAlign: "center" }}>טוען...</div>;

  return (
    <div style={{ display: "grid", gap: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span style={{ color: "#8888a8", fontSize: 13 }}>{Object.keys(contacts).length} אנשי קשר ברשימה הלבנה</span>
        <Btn onClick={() => setAdding(true)} small><Plus size={13} /> הוסף</Btn>
      </div>

      {adding && (
        <Card>
          <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 12 }}>איש קשר חדש</div>
          <div style={{ display: "grid", gap: 10 }}>
            <div>
              <label style={labelStyle}>מספר טלפון</label>
              <input placeholder="972501234567" value={newPhone} onChange={e => setNewPhone(e.target.value)} style={{ ...inputStyle, direction: "ltr" }} />
            </div>
            <div>
              <label style={labelStyle}>שם תצוגה</label>
              <input placeholder="לדוגמה: ליאל" value={newName} onChange={e => setNewName(e.target.value)} style={inputStyle} />
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <Btn onClick={addContact}><CheckCircle size={13} /> הוסף</Btn>
              <Btn onClick={() => setAdding(false)} secondary>ביטול</Btn>
            </div>
          </div>
        </Card>
      )}

      {Object.keys(contacts).length === 0 && !adding && (
        <Card><div style={{ textAlign: "center", padding: 40, color: "#8888a8" }}>אין אנשי קשר — אדם לא יענה לאיש. הוסף את עצמך.</div></Card>
      )}

      {Object.entries(contacts).map(([chat_id, cfg]) => {
        const perms: Permissions = { ...FULL_PERMISSIONS, ...cfg.permissions };
        const permCount = Object.values(perms).filter(Boolean).length;
        return (
          <Card key={chat_id}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div style={{ cursor: "pointer", flex: 1 }} onClick={() => setExpanded(expanded === chat_id ? null : chat_id)}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 3 }}>
                  <span style={{ fontSize: 14, fontWeight: 600 }}>{cfg.name || chat_id}</span>
                  <StatusPill ok={cfg.enabled} label={cfg.enabled ? "פעיל" : "מושתק"} />
                </div>
                <div style={{ fontSize: 12, color: "#4444a0" }}>{chat_id} · {permCount} הרשאות · {cfg.memory ? "זיכרון פעיל" : "ללא זיכרון"}</div>
              </div>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <Toggle value={cfg.enabled} disabled={saving === chat_id} onChange={v => save(chat_id, { enabled: v })} />
                <button onClick={() => setExpanded(expanded === chat_id ? null : chat_id)} style={{ background: "none", border: "none", color: "#8888a8", cursor: "pointer" }}>
                  {expanded === chat_id ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                </button>
              </div>
            </div>

            {expanded === chat_id && (
              <div style={{ marginTop: 16, paddingTop: 16, borderTop: "1px solid #1e1e2e", display: "grid", gap: 16 }}>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                  <div>
                    <label style={labelStyle}>שם תצוגה</label>
                    <input defaultValue={cfg.name} onBlur={e => save(chat_id, { name: e.target.value })} style={inputStyle} />
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", justifyContent: "flex-end" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 12px", borderRadius: 8, background: "#0a0a0f", border: "1px solid #1e1e2e" }}>
                      <span style={{ fontSize: 13 }}>זיכרון שיחה</span>
                      <Toggle value={cfg.memory ?? true} onChange={v => save(chat_id, { memory: v })} />
                    </div>
                  </div>
                </div>

                <div>
                  <label style={labelStyle}>קונטקסט — מי זה האדם הזה?</label>
                  <textarea
                    defaultValue={cfg.context || ""}
                    onBlur={e => save(chat_id, { context: e.target.value })}
                    placeholder="לדוגמה: לקוח פוטנציאלי של OperateAI, מנהל טכנולוגיה, מעוניין באוטומציות..."
                    rows={3}
                    style={{ ...inputStyle, resize: "vertical" }}
                  />
                  <div style={{ fontSize: 11, color: "#4444a0", marginTop: 4 }}>אדם ישתמש בזה כדי להתאים את עצמו לשיחה</div>
                </div>

                <div>
                  <label style={labelStyle}>הרשאות</label>
                  <PermissionsEditor perms={perms} onChange={p => save(chat_id, { permissions: p })} />
                </div>

                <div>
                  <label style={labelStyle}>אישיות מותאמת (ריק = ברירת מחדל)</label>
                  <textarea
                    defaultValue={cfg.persona_override || ""}
                    onBlur={e => save(chat_id, { persona_override: e.target.value })}
                    placeholder="השאר ריק כדי להשתמש ב-AGENTS.md הרגיל"
                    rows={3}
                    style={{ ...inputStyle, resize: "vertical", direction: "ltr", textAlign: "left" }}
                  />
                </div>

                <Btn onClick={() => del(chat_id)} danger small><Trash2 size={12} /> הסר מהרשימה הלבנה</Btn>
              </div>
            )}
          </Card>
        );
      })}
    </div>
  );
}

// ── Schedules Tab ─────────────────────────────────────────────────────────────

function SchedulesTab() {
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [running, setRunning] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<{ name: string; cron: string; run_at: string; prompt: string }>({
    name: "", cron: "", run_at: "", prompt: "",
  });
  const [form, setForm] = useState({
    name: "", cron: "0 8 * * 0,1,2,3,4,5,6",
    chat_id: "", promptPreset: 0, prompt: SCHEDULE_PRESETS[0].prompt,
  });

  const fetch_ = useCallback(async () => {
    setLoading(true);
    try { setSchedules((await (await fetch("/api/schedules")).json()).schedules || []); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { fetch_(); }, [fetch_]);

  const post = async (body: object) => {
    const data = await (await fetch("/api/schedules", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })).json();
    setSchedules(data.schedules || schedules);
  };

  const addSchedule = async () => {
    if (!form.name || !form.chat_id || !form.prompt) return;
    const chat_id = form.chat_id.includes("@") ? form.chat_id : `${form.chat_id.replace(/\D/g, "")}@c.us`;
    await post({ action: "upsert", name: form.name, cron: form.cron, chat_id, prompt: form.prompt, enabled: true });
    setForm({ name: "", cron: "0 8 * * 0,1,2,3,4,5,6", chat_id: "", promptPreset: 0, prompt: SCHEDULE_PRESETS[0].prompt });
    setAdding(false);
  };

  const runNow = async (id: string) => {
    setRunning(id);
    await post({ action: "run_now", id });
    setTimeout(() => setRunning(null), 2000);
  };

  const cronLabel = (cron: string) => {
    const { days, hour, minute } = parseCron(cron);
    const dayLabels = days.length === 7 ? "כל יום" : days.map(d => DAYS_HE[parseInt(d)]).join(", ");
    return `${dayLabels} ב-${hour.padStart(2,"0")}:${minute.padStart(2,"0")}`;
  };

  if (loading) return <div style={{ color: "#8888a8", padding: 40, textAlign: "center" }}>טוען...</div>;

  return (
    <div style={{ display: "grid", gap: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span style={{ color: "#8888a8", fontSize: 13 }}>{schedules.length} משימות מתוזמנות</span>
        <Btn onClick={() => setAdding(true)} small><Plus size={13} /> הוסף משימה</Btn>
      </div>

      {adding && (
        <Card>
          <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 14 }}>משימה חדשה</div>
          <div style={{ display: "grid", gap: 14 }}>
            <div>
              <label style={labelStyle}>שם המשימה</label>
              <input placeholder="בוקר יומי" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} style={inputStyle} />
            </div>
            <div>
              <label style={labelStyle}>מספר טלפון</label>
              <input placeholder="972501234567" value={form.chat_id} onChange={e => setForm(f => ({ ...f, chat_id: e.target.value }))} style={{ ...inputStyle, direction: "ltr" }} />
            </div>
            <div>
              <label style={labelStyle}>תזמון</label>
              <DayTimePicker cron={form.cron} onChange={cron => setForm(f => ({ ...f, cron }))} />
            </div>
            <div>
              <label style={labelStyle}>מה אדם יעשה</label>
              <select value={form.promptPreset} onChange={e => {
                const i = parseInt(e.target.value);
                setForm(f => ({ ...f, promptPreset: i, prompt: SCHEDULE_PRESETS[i].prompt }));
              }} style={inputStyle}>
                {SCHEDULE_PRESETS.map((p, i) => <option key={i} value={i}>{p.label}</option>)}
              </select>
              <textarea
                value={form.prompt}
                onChange={e => setForm(f => ({ ...f, prompt: e.target.value, promptPreset: SCHEDULE_PRESETS.length - 1 }))}
                rows={3}
                placeholder="ההוראה שאדם יקבל בשעה המוגדרת..."
                style={{ ...inputStyle, marginTop: 8, resize: "vertical" }}
              />
              <div style={{ fontSize: 11, color: "#4444a0", marginTop: 4 }}>זה מה שאדם יקבל — כאילו שלחת לו הודעה ידנית</div>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <Btn onClick={addSchedule}><CheckCircle size={13} /> שמור</Btn>
              <Btn onClick={() => setAdding(false)} secondary>ביטול</Btn>
            </div>
          </div>
        </Card>
      )}

      {schedules.length === 0 && !adding && (
        <Card><div style={{ textAlign: "center", padding: 40, color: "#8888a8" }}>אין משימות מתוזמנות</div></Card>
      )}

      {schedules.map(s => (
        <Card key={s.id}>
          {editingId === s.id ? (
            <div style={{ display: "grid", gap: 12 }}>
              <div style={{ fontSize: 13, fontWeight: 600 }}>עריכת תזכורת</div>
              <div>
                <label style={labelStyle}>שם</label>
                <input value={editForm.name} onChange={e => setEditForm(f => ({ ...f, name: e.target.value }))} style={inputStyle} />
              </div>
              {s.one_time ? (
                <div>
                  <label style={labelStyle}>זמן שליחה (שעון ישראל)</label>
                  <input
                    type="datetime-local"
                    value={editForm.run_at ? editForm.run_at.slice(0, 16) : ""}
                    onChange={e => setEditForm(f => ({ ...f, run_at: e.target.value + ":00" }))}
                    style={{ ...inputStyle, direction: "ltr" }}
                  />
                </div>
              ) : (
                <div>
                  <label style={labelStyle}>תזמון</label>
                  <DayTimePicker cron={editForm.cron} onChange={cron => setEditForm(f => ({ ...f, cron }))} />
                </div>
              )}
              <div>
                <label style={labelStyle}>הודעה</label>
                <textarea
                  value={editForm.prompt}
                  onChange={e => setEditForm(f => ({ ...f, prompt: e.target.value }))}
                  rows={3}
                  style={{ ...inputStyle, resize: "vertical" }}
                />
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <Btn onClick={async () => {
                  await post({
                    action: "upsert", id: s.id,
                    name: editForm.name,
                    cron: editForm.cron,
                    run_at: editForm.run_at,
                    chat_id: s.chat_id,
                    prompt: editForm.prompt,
                    enabled: s.enabled,
                  });
                  setEditingId(null);
                }}><CheckCircle size={13} /> שמור</Btn>
                <Btn onClick={() => setEditingId(null)} secondary>ביטול</Btn>
              </div>
            </div>
          ) : (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div style={{ flex: 1 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                  <span style={{ fontSize: 14, fontWeight: 600 }}>{s.name}</span>
                  <StatusPill ok={s.enabled} label={s.enabled ? "פעיל" : "מושהה"} />
                  {s.one_time && <StatusPill ok={true} label="חד-פעמי" />}
                </div>
                <div style={{ fontSize: 12, color: "#8888a8" }}>
                  {s.one_time
                    ? (s.run_at ? new Date(s.run_at).toLocaleString("he-IL") : "?")
                    : cronLabel(s.cron)
                  } · {s.chat_id}
                </div>
                <div style={{ fontSize: 12, color: "#6060a0", marginTop: 4 }}>{s.prompt.slice(0, 80)}{s.prompt.length > 80 ? "..." : ""}</div>
              </div>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <Toggle value={s.enabled} onChange={() => post({ action: "toggle", id: s.id })} />
                <Btn onClick={() => {
                  setEditForm({ name: s.name, cron: s.cron || "", run_at: s.run_at || "", prompt: s.prompt });
                  setEditingId(s.id);
                }} secondary small><Pencil size={12} /></Btn>
                <Btn onClick={() => runNow(s.id)} disabled={running === s.id} secondary small>
                  {running === s.id ? <RefreshCw size={12} /> : <Play size={12} />} הפעל
                </Btn>
                <Btn onClick={() => post({ action: "delete", id: s.id })} danger small><Trash2 size={12} /></Btn>
              </div>
            </div>
          )}
        </Card>
      ))}
    </div>
  );
}

// ── Skills Tab ─────────────────────────────────────────────────────────────────

function SkillsTab() {
  const [skills, setSkills] = useState<Skill[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [newSkill, setNewSkill] = useState({ name: "", description: "", content: "" });

  const fetch_ = useCallback(async () => {
    setLoading(true);
    try { setSkills((await (await fetch("/api/skills")).json()).skills || []); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { fetch_(); }, [fetch_]);

  const toggle = async (name: string, enabled: boolean) => {
    setSaving(name);
    await fetch("/api/skills", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "toggle", name, enabled: !enabled }) });
    setSkills(prev => prev.map(s => s.name === name ? { ...s, enabled: !enabled } : s));
    setSaving(null);
  };

  const create = async () => {
    if (!newSkill.name) return;
    const content = `# ${newSkill.description || newSkill.name}\n\n${newSkill.content}`;
    await fetch("/api/skills", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "create", name: newSkill.name, content }) });
    setNewSkill({ name: "", description: "", content: "" });
    setAdding(false);
    fetch_();
  };

  if (loading) return <div style={{ color: "#8888a8", padding: 40, textAlign: "center" }}>טוען...</div>;

  return (
    <div style={{ display: "grid", gap: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span style={{ color: "#8888a8", fontSize: 13 }}>{skills.length} skills פעילים</span>
        <Btn onClick={() => setAdding(true)} small><Plus size={13} /> skill חדש</Btn>
      </div>

      {adding && (
        <Card>
          <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 12 }}>יצירת Skill חדש</div>
          <div style={{ display: "grid", gap: 10 }}>
            <div>
              <label style={labelStyle}>שם (באנגלית, ללא רווחים)</label>
              <input placeholder="instagram_captions" value={newSkill.name} onChange={e => setNewSkill(s => ({ ...s, name: e.target.value }))} style={{ ...inputStyle, direction: "ltr" }} />
            </div>
            <div>
              <label style={labelStyle}>תיאור קצר</label>
              <input placeholder="כתיבת פוסטים לאינסטגרם" value={newSkill.description} onChange={e => setNewSkill(s => ({ ...s, description: e.target.value }))} style={inputStyle} />
            </div>
            <div>
              <label style={labelStyle}>תוכן ה-Skill — הנחיות לאדם</label>
              <textarea value={newSkill.content} onChange={e => setNewSkill(s => ({ ...s, content: e.target.value }))} rows={5} placeholder="כתוב כאן הנחיות, פורמטים, דוגמאות..." style={{ ...inputStyle, resize: "vertical", direction: "ltr", textAlign: "left" }} />
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <Btn onClick={create}><CheckCircle size={13} /> צור</Btn>
              <Btn onClick={() => setAdding(false)} secondary>ביטול</Btn>
            </div>
          </div>
        </Card>
      )}

      {skills.length === 0 && !adding && (
        <Card><div style={{ textAlign: "center", padding: 40, color: "#8888a8" }}>אין skills מותקנים</div></Card>
      )}

      {skills.map(skill => (
        <Card key={skill.name}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div style={{ flex: 1, cursor: "pointer" }} onClick={() => setExpanded(expanded === skill.name ? null : skill.name)}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ fontSize: 14, fontWeight: 600 }}>{skill.name}</span>
                <StatusPill ok={skill.enabled} label={skill.enabled ? "פעיל" : "כבוי"} />
              </div>
              {skill.description && <div style={{ fontSize: 12, color: "#8888a8", marginTop: 3 }}>{skill.description}</div>}
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <Toggle value={skill.enabled} disabled={saving === skill.name} onChange={() => toggle(skill.name, skill.enabled)} />
              <button onClick={() => setExpanded(expanded === skill.name ? null : skill.name)} style={{ background: "none", border: "none", color: "#8888a8", cursor: "pointer" }}>
                {expanded === skill.name ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>
            </div>
          </div>
          {expanded === skill.name && skill.content && (
            <div style={{ marginTop: 12, paddingTop: 12, borderTop: "1px solid #1e1e2e" }}>
              <pre style={{ fontSize: 12, color: "#a8a8d0", whiteSpace: "pre-wrap", margin: 0 }}>{skill.content}</pre>
            </div>
          )}
        </Card>
      ))}
    </div>
  );
}

// ── Logs Tab ───────────────────────────────────────────────────────────────────

function LogsTab() {
  const [logs, setLogs] = useState<Array<{ id: string; ts: string; from: string; message: string; response: string; model: string; tools_used: string[] }>>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [filter, setFilter] = useState("");

  const fetch_ = useCallback(async () => {
    setLoading(true);
    try { setLogs((await (await fetch("/api/logs?limit=100")).json()).logs || []); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { fetch_(); }, [fetch_]);

  const filtered = filter ? logs.filter(l => l.from?.includes(filter) || l.message?.includes(filter)) : logs;

  if (loading) return <div style={{ color: "#8888a8", padding: 40, textAlign: "center" }}>טוען...</div>;

  return (
    <div style={{ display: "grid", gap: 8 }}>
      <div style={{ display: "flex", gap: 8 }}>
        <input placeholder="חפש לפי מספר או טקסט..." value={filter} onChange={e => setFilter(e.target.value)} style={{ ...inputStyle, flex: 1 }} />
        <button onClick={fetch_} style={{ background: "#111118", border: "1px solid #1e1e2e", color: "#6366f1", cursor: "pointer", borderRadius: 8, padding: "0 12px" }}><RefreshCw size={14} /></button>
      </div>
      {filtered.length === 0 ? (
        <Card><div style={{ textAlign: "center", padding: 40, color: "#8888a8" }}>אין לוגים</div></Card>
      ) : filtered.map(log => (
        <Card key={log.id}>
          <div style={{ cursor: "pointer", display: "flex", justifyContent: "space-between" }} onClick={() => setExpanded(expanded === log.id ? null : log.id)}>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 12, color: "#8888a8", marginBottom: 4 }}>
                {new Date(log.ts).toLocaleString("he-IL")} · {log.from} · {log.model}
                {log.tools_used?.length > 0 && <span style={{ color: "#6366f1", marginRight: 8 }}>· {log.tools_used.join(", ")}</span>}
              </div>
              <div style={{ fontSize: 14 }}>{log.message?.slice(0, 100)}{log.message?.length > 100 ? "..." : ""}</div>
            </div>
            <span style={{ color: "#8888a8" }}>{expanded === log.id ? <ChevronUp size={14} /> : <ChevronDown size={14} />}</span>
          </div>
          {expanded === log.id && (
            <div style={{ marginTop: 12, paddingTop: 12, borderTop: "1px solid #1e1e2e" }}>
              <div style={{ fontSize: 12, color: "#8888a8", marginBottom: 4 }}>הודעה:</div>
              <div style={{ fontSize: 13, marginBottom: 12, whiteSpace: "pre-wrap" }}>{log.message}</div>
              <div style={{ fontSize: 12, color: "#8888a8", marginBottom: 4 }}>תגובה:</div>
              <div style={{ fontSize: 13, color: "#a8a8d0", whiteSpace: "pre-wrap" }}>{log.response}</div>
            </div>
          )}
        </Card>
      ))}
    </div>
  );
}

// ── Memory Tab ─────────────────────────────────────────────────────────────────

function MemoryTab() {
  const [activeFile, setActiveFile] = useState<"core" | "contacts" | "tasks">("core");
  const [content, setContent] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const labels = { core: "core — פרופיל", contacts: "contacts — אנשים", tasks: "tasks — משימות" };

  const fetch_ = useCallback(async (file: string) => {
    setLoading(true); setSaved(false);
    try { setContent((await (await fetch(`/api/memory?file=${file}`)).json()).content || ""); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { fetch_(activeFile); }, [activeFile, fetch_]);

  const save = async () => {
    setSaving(true);
    await fetch("/api/memory", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ file: activeFile, content }) });
    setSaving(false); setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div style={{ display: "grid", gap: 12 }}>
      <div style={{ display: "flex", gap: 8 }}>
        {(Object.keys(labels) as Array<"core" | "contacts" | "tasks">).map(f => (
          <button key={f} onClick={() => setActiveFile(f)} style={{ padding: "8px 16px", borderRadius: 8, border: `1px solid ${activeFile === f ? "transparent" : "#1e1e2e"}`, cursor: "pointer", fontSize: 13, fontWeight: 500, background: activeFile === f ? "#6366f1" : "#111118", color: activeFile === f ? "#fff" : "#8888a8" }}>
            {labels[f]}
          </button>
        ))}
      </div>
      <Card>
        {loading ? <div style={{ color: "#8888a8", padding: 40, textAlign: "center" }}>טוען...</div> : (
          <>
            <textarea value={content} onChange={e => setContent(e.target.value)} style={{ width: "100%", minHeight: 360, background: "#0a0a0f", border: "1px solid #1e1e2e", borderRadius: 8, padding: 16, color: "#e8e8f0", fontSize: 13, fontFamily: "monospace", resize: "vertical", outline: "none", direction: "ltr", textAlign: "left" }} />
            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 12 }}>
              <Btn onClick={save} disabled={saving}>{saved ? <CheckCircle size={14} /> : <Save size={14} />}{saved ? "נשמר" : "שמור"}</Btn>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}

// ── Persona Tab ────────────────────────────────────────────────────────────────

function PersonaTab() {
  const [content, setContent] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    (async () => {
      try { setContent((await (await fetch("/api/persona")).json()).content || ""); }
      finally { setLoading(false); }
    })();
  }, []);

  const save = async () => {
    setSaving(true);
    await fetch("/api/persona", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ content }) });
    setSaving(false); setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <Card>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
        <div>
          <div style={{ fontSize: 14, fontWeight: 600 }}>עריכת אישיות (AGENTS.md)</div>
          <div style={{ fontSize: 12, color: "#8888a8", marginTop: 2 }}>שינויים משפיעים מהשיחה הבאה</div>
        </div>
      </div>
      {loading ? <div style={{ color: "#8888a8", padding: 40, textAlign: "center" }}>טוען...</div> : (
        <>
          <textarea value={content} onChange={e => setContent(e.target.value)} style={{ width: "100%", minHeight: 500, background: "#0a0a0f", border: "1px solid #1e1e2e", borderRadius: 8, padding: 16, color: "#e8e8f0", fontSize: 13, fontFamily: "monospace", resize: "vertical", outline: "none", direction: "ltr", textAlign: "left" }} />
          <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 12 }}>
            <Btn onClick={save} disabled={saving}>{saved ? <CheckCircle size={14} /> : <Save size={14} />}{saved ? "נשמר" : "שמור שינויים"}</Btn>
          </div>
        </>
      )}
    </Card>
  );
}

// ── Integrations Tab ───────────────────────────────────────────────────────────

function IntegrationsTab({ status }: { status: AgentStatus | null }) {
  const details: Record<string, { desc: string; env: string[] }> = {
    google_calendar: { desc: "קריאה וכתיבה ליומן Google", env: ["GOOGLE_TOKEN_JSON"] },
    trello: { desc: "ניהול לוחות ומשימות Trello", env: ["TRELLO_API_KEY", "TRELLO_TOKEN"] },
    whatsapp: { desc: "שליחה וקבלה דרך Green API", env: ["GREEN_API_INSTANCE_ID", "GREEN_API_TOKEN"] },
    github: { desc: "גישה למוח השני", env: ["GITHUB_TOKEN", "GITHUB_REPO"] },
    gemini: { desc: "יצירת תמונות דרך Gemini", env: ["GEMINI_API_KEY"] },
    email: { desc: "שליחת מיילים", env: ["SENDGRID_API_KEY"] },
  };
  return (
    <div style={{ display: "grid", gap: 12 }}>
      {Object.entries(details).map(([key, { desc, env }]) => {
        const ok = status?.integrations?.[key] ?? false;
        return (
          <Card key={key}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                  <span style={{ fontSize: 14, fontWeight: 500 }}>{integrationLabels[key]}</span>
                  <StatusPill ok={ok} label={ok ? "מחובר" : "מנותק"} />
                </div>
                <div style={{ fontSize: 12, color: "#8888a8" }}>{desc}</div>
                <div style={{ fontSize: 11, color: "#4444a0", marginTop: 6 }}>{env.map(e => <code key={e} style={{ marginLeft: 8, background: "#1a1a28", padding: "1px 6px", borderRadius: 4 }}>{e}</code>)}</div>
              </div>
              <span style={{ color: ok ? "#22c55e" : "#ef4444" }}>{ok ? <CheckCircle size={20} /> : <XCircle size={20} />}</span>
            </div>
          </Card>
        );
      })}
    </div>
  );
}

// ── Main App ───────────────────────────────────────────────────────────────────

export default function Dashboard() {
  const [tab, setTab] = useState<Tab>("overview");
  const [status, setStatus] = useState<AgentStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(false);
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);

  const fetchStatus = useCallback(async () => {
    try {
      const data = await (await fetch("/api/status")).json();
      setStatus(data.error ? null : data);
      setLastRefresh(new Date());
    } catch { setStatus(null); }
  }, []);

  useEffect(() => {
    fetchStatus();
    const iv = setInterval(fetchStatus, 30000);
    return () => clearInterval(iv);
  }, [fetchStatus]);

  const toggleAgent = async () => {
    if (!status) return;
    setStatusLoading(true);
    try {
      const data = await (await fetch("/api/status", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ active: !status.active }) })).json();
      if (!data.error) setStatus(data);
    } finally { setStatusLoading(false); }
  };

  const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: "overview",     label: "סקירה",       icon: <Activity size={15} /> },
    { id: "contacts",     label: "אנשי קשר",    icon: <Users size={15} /> },
    { id: "schedules",    label: "תזמון",        icon: <Clock size={15} /> },
    { id: "skills",       label: "Skills",      icon: <Zap size={15} /> },
    { id: "memory",       label: "זיכרון",      icon: <Brain size={15} /> },
    { id: "logs",         label: "לוגים",        icon: <List size={15} /> },
    { id: "persona",      label: "אישיות",      icon: <Settings size={15} /> },
    { id: "integrations", label: "אינטגרציות",  icon: <Shield size={15} /> },
  ];

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <header style={{ borderBottom: "1px solid #1e1e2e", padding: "16px 32px", display: "flex", justifyContent: "space-between", alignItems: "center", position: "sticky", top: 0, background: "#0a0a0f", zIndex: 100 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{ width: 36, height: 36, borderRadius: "50%", background: "linear-gradient(135deg, #6366f1, #4f46e5)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16, fontWeight: 700 }}>א</div>
          <div><div style={{ fontSize: 16, fontWeight: 700 }}>אדם</div><div style={{ fontSize: 11, color: "#8888a8" }}>לוח בקרה</div></div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "#8888a8" }}>
            <span style={{ width: 8, height: 8, borderRadius: "50%", background: status ? (status.active ? "#22c55e" : "#f59e0b") : "#ef4444", boxShadow: status?.active ? "0 0 6px #22c55e" : "none", display: "inline-block" }} />
            {status ? (status.active ? "פעיל" : "כבוי") : "מנותק"}
          </div>
          <button onClick={fetchStatus} style={{ background: "none", border: "none", color: "#8888a8", cursor: "pointer" }}><RefreshCw size={14} /></button>
          {lastRefresh && <span style={{ fontSize: 11, color: "#4444a0" }}>עודכן {lastRefresh.toLocaleTimeString("he-IL", { hour: "2-digit", minute: "2-digit" })}</span>}
        </div>
      </header>

      <div style={{ display: "flex", flex: 1 }}>
        <nav style={{ width: 200, padding: "20px 12px", borderLeft: "1px solid #1e1e2e", display: "flex", flexDirection: "column", gap: 4, position: "sticky", top: 68, height: "calc(100vh - 68px)", overflowY: "auto" }}>
          {tabs.map(t => (
            <button key={t.id} onClick={() => setTab(t.id)} style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 12px", borderRadius: 8, border: "none", cursor: "pointer", fontSize: 13, fontWeight: 500, background: tab === t.id ? "#1e1e2e" : "transparent", color: tab === t.id ? "#e8e8f0" : "#8888a8", textAlign: "right", width: "100%" }}>
              <span style={{ color: tab === t.id ? "#6366f1" : "#8888a8" }}>{t.icon}</span>{t.label}
            </button>
          ))}
        </nav>
        <main style={{ flex: 1, padding: "24px 32px", overflowY: "auto", maxWidth: 900 }}>
          {tab === "overview"     && <OverviewTab status={status} onToggle={toggleAgent} loading={statusLoading} />}
          {tab === "contacts"     && <ContactsTab />}
          {tab === "schedules"    && <SchedulesTab />}
          {tab === "skills"       && <SkillsTab />}
          {tab === "memory"       && <MemoryTab />}
          {tab === "logs"         && <LogsTab />}
          {tab === "persona"      && <PersonaTab />}
          {tab === "integrations" && <IntegrationsTab status={status} />}
        </main>
      </div>
    </div>
  );
}

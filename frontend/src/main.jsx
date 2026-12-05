import { StrictMode, useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";

const API_BASE = "https://campus-connect-stqg.onrender.com";
const PEOPLE = [
  { id: "b2c3d4e5-0418-4f1b-9c20-001122335504", email: "maya.chen@campus.edu", role: "student", short: "u-0418…4e9a" },
  { id: "b2c3d4e5-0104-4f1b-9c20-001122335501", email: "acm.tech@campus.edu", role: "organizer", short: "o-0104…7c21" },
  { id: "c3d4e5f6-0001-4a2c-9d30-001122336601", email: "affairs.admin@campus.edu", role: "admin", short: "a-0001…9f10" },
];

async function api(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: { ...(options.body ? { "Content-Type": "application/json" } : {}), ...options.headers },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || `Request failed (${response.status})`);
  return body;
}

const getEvents = () => api("/api/events");
const getEvent = (id) => api(`/api/events/${id}`);
const getMine = (userId) => api(`/api/me/registrations?user_id=${encodeURIComponent(userId)}`);
const getAttendees = (eventId) => api(`/api/events/${eventId}/registrations`);
const register = (userId, eventId, email, role) => api("/api/registrations", { method: "POST", body: JSON.stringify({ user_id: userId, event_id: eventId, email, role }) });

function shortId(id = "") { return id.length > 16 ? `${id.slice(0, 8)}…${id.slice(-4)}` : id; }
function eventDate(event) { return event.date || event.starts_at || event.start_time || "Date to be announced"; }
function eventPlace(event) { return event.location || event.venue || "Campus location to be announced"; }
function eventDescription(event) { return event.description || "Join fellow students for a memorable campus gathering."; }
function fillPercent(count, capacity) { return capacity ? Math.min(100, Math.round((count / capacity) * 100)) : 0; }

function App() {
  const [role, setRole] = useState("student");
  const [person, setPerson] = useState(PEOPLE[0]);
  const [events, setEvents] = useState([]);
  const [mine, setMine] = useState([]);
  const [reports, setReports] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [attendees, setAttendees] = useState(null);
  const [scheduleOpen, setScheduleOpen] = useState(false);

  useEffect(() => {
    getEvents().then(setEvents).catch((err) => setError(err.message)).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    setMine([]);
    getMine(person.id).then(setMine).catch(() => setMine([]));
  }, [person.id]);

  useEffect(() => {
    if (role !== "admin" || !events.length) return;
    Promise.all(events.map(async (event) => [event.id, await getAttendees(event.id).catch(() => [])]))
      .then((entries) => setReports(Object.fromEntries(entries)));
  }, [role, events]);

  const changeRole = (nextRole) => {
    setRole(nextRole);
    const nextPerson = PEOPLE.find((item) => item.role === nextRole) || PEOPLE[0];
    setPerson(nextPerson);
  };

  const handleRegister = async (eventId) => {
    try {
      await register(person.id, eventId, person.email, person.role);
      setNotice("Registration saved to the campus schedule.");
      setMine(await getMine(person.id));
      setSelectedEvent(null);
    } catch (err) { setNotice(err.message); }
  };

  const openDetails = async (event) => {
    try { setSelectedEvent(await getEvent(event.id)); }
    catch { setSelectedEvent(event); }
  };

  const openAttendees = async (event) => {
    setAttendees({ event, rows: null });
    try { setAttendees({ event, rows: await getAttendees(event.id) }); }
    catch (err) { setAttendees({ event, rows: [], error: err.message }); }
  };

  useEffect(() => {
    if (!notice) return undefined;
    const timer = setTimeout(() => setNotice(""), 3500);
    return () => clearTimeout(timer);
  }, [notice]);

  return <div className="app-shell">
    <Header role={role} person={person} events={events} onRole={changeRole} onPerson={setPerson} onSchedule={() => setScheduleOpen(true)} scheduleCount={mine.length} />
    <main className="page-wrap">
      {error && <div className="alert error"><span>!</span>{error}<button onClick={() => window.location.reload()}>Retry</button></div>}
      {loading ? <div className="loading"><span className="spinner" /> Loading campus events…</div> : <>
        {role === "student" && <StudentView events={events} mine={mine} onDetails={openDetails} onRegister={handleRegister} />}
        {role === "organizer" && <OrganizerView events={events} mine={mine} person={person} onDetails={openDetails} onRegister={handleRegister} onAttendees={openAttendees} onNotice={setNotice} />}
        {role === "admin" && <AdminView events={events} reports={reports} />}
      </>}
    </main>
    {scheduleOpen && <ScheduleDrawer mine={mine} events={events} person={person} onClose={() => setScheduleOpen(false)} onDetails={openDetails} />}
    {selectedEvent && <DetailModal event={selectedEvent} registered={mine.some((item) => item.event_id === selectedEvent.id)} onClose={() => setSelectedEvent(null)} onRegister={handleRegister} />}
    {attendees && <AttendeesModal data={attendees} onClose={() => setAttendees(null)} />}
    {notice && <div className="toast"><span>✓</span>{notice}</div>}
  </div>;
}

function Header({ role, person, events, onRole, onPerson, onSchedule, scheduleCount }) {
  const [roleOpen, setRoleOpen] = useState(false);
  const [personOpen, setPersonOpen] = useState(false);
  const [idQuery, setIdQuery] = useState("");
  const roleLabel = role[0].toUpperCase() + role.slice(1);
  const backendPeople = [...new Set(events.map((event) => event.organizer_id).filter(Boolean))].map((id) => ({ id, email: "Organizer ID from /api/events", role: "organizer", short: shortId(id) }));
  const matchingPeople = backendPeople.filter((item) => `${item.id} ${item.email}`.toLowerCase().includes(idQuery.toLowerCase()));
  const selectUserId = (id, email = "Selected user", selectedRole = person.role) => {
    onPerson({ id, email, role: selectedRole, short: shortId(id) });
    setIdQuery("");
    setPersonOpen(false);
  };
  return <header className="topbar"><div className="topbar-inner">
    <div className="brand-group"><div className="brand-mark">⌘</div><span className="brand">CampusLoop</span><span className="divider" />
      <div className="menu-wrap"><button className={`role-pill ${role}`} onClick={() => setRoleOpen(!roleOpen)}>{role === "student" ? "♙" : role === "organizer" ? "◒" : "◈"} {roleLabel} <span>⌄</span></button>
        {roleOpen && <div className="dropdown role-menu"><div className="drop-label">Switch view</div>{["student", "organizer", "admin"].map((item) => <button key={item} className={role === item ? "selected" : ""} onClick={() => { onRole(item); setRoleOpen(false); }}><span className="drop-icon">{item === "student" ? "♙" : item === "organizer" ? "◒" : "◈"}</span><span><b>{item[0].toUpperCase() + item.slice(1)}</b><small>{item === "student" ? "Register for campus events" : item === "organizer" ? "Review hosted events" : "View campus reports"}</small></span>{role === item && "✓"}</button>)}</div>}
      </div>
    </div>
    <div className="header-actions">{role !== "admin" && <button className="schedule-button" onClick={onSchedule}>▣ <span>My Schedule</span><b>{scheduleCount}</b></button>}
      <div className="menu-wrap"><button className="identity-pill" onClick={() => { const opening = !personOpen; setPersonOpen(opening); if (opening) setIdQuery(""); }}><i /> <code>{person.short}</code><span className="identity-email">{person.email}</span>⌄</button>
        {personOpen && <div className="dropdown identity-menu"><div className="drop-label">Search UUID from deployed API</div><div className="id-search"><span>⌕</span><input autoFocus value={idQuery} onChange={(event) => setIdQuery(event.target.value)} placeholder="Type or paste a user UUID…" /></div>{idQuery.trim() && <button className="custom-id" onClick={() => selectUserId(idQuery.trim())}><code>{idQuery.trim()}</code><small>Select this user_id</small><b>↵</b></button>}<div className="drop-label">Organizer UUIDs from /api/events</div>{matchingPeople.map((item) => <button key={item.id} className={item.id === person.id ? "selected" : ""} onClick={() => selectUserId(item.id, item.email, item.role)}><code>{item.id}</code><small>{item.email}</small>{item.id === person.id && "✓"}</button>)}{!matchingPeople.length && !idQuery.trim() && <div className="no-results">No organizer UUIDs returned yet.</div>}{!matchingPeople.length && idQuery.trim() && <div className="no-results">Select the UUID above to use it.</div>}</div>}
      </div>
    </div>
  </div></header>;
}

function StudentView({ events, mine, onDetails, onRegister }) {
  const [query, setQuery] = useState("");
  const shown = events.filter((item) => `${item.title} ${item.status}`.toLowerCase().includes(query.toLowerCase()));
  const hero = shown[0] || events[0];
  return <>
    {hero && <section className="hero-card"><div className="hero-art"><div className="art-orbit" /><span>Campus<br />together</span></div><div className="hero-copy"><div className="eyebrows"><span className="badge orange">✦ Featured</span><span className="badge neutral">Campus event</span></div><h1>{hero.title}</h1><p>{eventDescription(hero)}</p><div className="hero-meta"><span>◷ {eventDate(hero)}</span><span>⌖ {eventPlace(hero)}</span></div><div className="hero-footer"><div><strong>{hero.capacity ? `${hero.capacity} seats` : "Open registration"}</strong><small>{hero.status || "Now accepting RSVPs"}</small></div><button className="primary" onClick={() => onRegister(hero.id)}>Register now <span>→</span></button></div></div></section>}
    <section className="section"><div className="section-head"><div><span className="kicker">DISCOVER</span><h2>Happening across campus</h2></div><label className="search">⌕<input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search events or clubs…" /></label></div><div className="event-grid">{shown.map((event) => <EventCard key={event.id} event={event} registered={mine.some((item) => item.event_id === event.id)} onDetails={onDetails} onRegister={onRegister} />)}</div>{!shown.length && <Empty text="No events match that search." />}</section>
  </>;
}

function EventCard({ event, registered, onDetails, onRegister }) {
  const percent = fillPercent(0, event.capacity);
  return <article className="event-card"><div className={`event-art art-${Math.abs((event.title || "").length) % 4}`}><span>{(event.title || "Campus event").slice(0, 1)}</span></div><div className="card-body"><div className="card-tags"><span className="badge neutral">{event.status || "Open"}</span><span className="capacity">{event.capacity ? `${event.capacity} seats` : "Campus"}</span></div><button className="card-title" onClick={() => onDetails(event)}>{event.title || "Untitled campus event"}</button><p>{eventDescription(event)}</p><div className="card-meta"><span>◷ {eventDate(event)}</span><span>⌖ {eventPlace(event)}</span></div><div className="card-actions"><button className="text-button" onClick={() => onDetails(event)}>View details</button><button className={`small-button ${registered ? "done" : ""}`} disabled={registered} onClick={() => onRegister(event.id)}>{registered ? "Registered ✓" : "RSVP"}</button></div></div></article>;
}

function OrganizerView({ events, mine, person, onDetails, onRegister, onAttendees, onNotice }) {
  const hosted = events.filter((event) => event.organizer_id === person.id);
  return <><section className="section intro"><span className="kicker">ORGANIZER STUDIO</span><h1>Create a campus event</h1><p>Shape the next memorable moment on campus.</p></section><section className="organizer-layout"><div className="panel create-panel"><div className="panel-heading"><div><span className="icon-box orange-bg">＋</span><h2>New event</h2></div><span className="unavailable">API unavailable</span></div><p className="muted">The current backend exposes event browsing and registrations, but not event creation yet.</p><form onSubmit={(e) => { e.preventDefault(); onNotice("Event creation is not available in the current API."); }}><label>Event title<input disabled placeholder="e.g., AI Ethics & Pizza Roundtable" /></label><div className="form-row"><label>Capacity<input disabled type="number" placeholder="60" /></label><label>Location<input disabled placeholder="Turing Hall 204" /></label></div><label>Description<textarea disabled placeholder="What should students expect?" /></label><button className="primary full" disabled>Publish event <span>→</span></button></form></div><div className="panel hosted-panel"><div className="panel-heading"><div><span className="icon-box green-bg">▣</span><h2>Your hosted events</h2></div><span className="badge orange">{hosted.length} events</span></div>{hosted.length ? hosted.map((event) => <div className="hosted-row" key={event.id}><div><strong>{event.title}</strong><small>{eventDate(event)} · {eventPlace(event)}</small></div><button className="text-button" onClick={() => onAttendees(event)}>View attendees →</button></div>) : <Empty text="No events are currently assigned to this organizer." />}</div></section><section className="section"><div className="section-head"><div><span className="kicker">REGISTRATION DESK</span><h2>Register for campus events</h2></div><span className="muted">{mine.length} saved RSVP{mine.length === 1 ? "" : "s"}</span></div><div className="event-grid">{events.map((event) => <EventCard key={event.id} event={event} registered={mine.some((item) => item.event_id === event.id)} onDetails={onDetails} onRegister={onRegister} />)}</div></section></>;
}

function AdminView({ events, reports }) {
  const totals = Object.values(reports).reduce((sum, rows) => sum + rows.length, 0);
  const nearCapacity = events.filter((event) => fillPercent(reports[event.id]?.length || 0, event.capacity) >= 85).length;
  const exportCsv = () => { const rows = [["title", "event_id", "organizer_id", "registrations", "capacity"], ...events.map((event) => [event.title, event.id, event.organizer_id, reports[event.id]?.length || 0, event.capacity || ""])]; const url = URL.createObjectURL(new Blob([rows.map((row) => row.join(",")).join("\n")], { type: "text/csv" })); const link = document.createElement("a"); link.href = url; link.download = "campus-event-report.csv"; link.click(); URL.revokeObjectURL(url); };
  return <><section className="section intro admin-intro"><div><span className="kicker">CAMPUS ADMINISTRATION · LIVE TELEMETRY</span><h1>Event & attendance reports</h1><p>Monitor event capacity and registration velocity from the live backend.</p></div><button className="primary" onClick={exportCsv}>⇩ Export CSV report</button></section><div className="stats-grid"><Stat icon="▣" label="Active campus events" value={events.length} sub="from /api/events" /><Stat icon="♧" label="Total registrations" value={totals} sub="live attendee count" /><Stat icon="✦" label="Top capacity" value={events.length ? `${Math.max(...events.map((event) => event.capacity || 0))}` : "—"} sub="largest event" /><Stat icon="!" label="Near-capacity alerts" value={nearCapacity} sub=">85% seats filled" /></div><section className="section"><div className="section-head"><div><span className="kicker">ANALYTICS</span><h2>Event registration breakdown</h2></div></div><div className="table-wrap"><table><thead><tr><th>Event</th><th>event_id</th><th>organizer_id</th><th>Registrations / capacity</th><th>Status</th></tr></thead><tbody>{events.map((event) => { const count = reports[event.id]?.length || 0; const pct = fillPercent(count, event.capacity); return <tr key={event.id}><td><strong>{event.title}</strong></td><td><code>{shortId(event.id)}</code></td><td><code>{shortId(event.organizer_id)}</code></td><td><span className="progress-label">{count} / {event.capacity || "—"} <i>{pct}%</i></span><div className="progress"><span style={{ width: `${pct}%` }} /></div></td><td><span className={`status ${pct >= 85 ? "warn" : "open"}`}>{pct >= 85 ? "Filling fast" : event.status || "Open"}</span></td></tr>; })}</tbody></table>{!events.length && <Empty text="No event data returned by the backend." />}</div></section></>;
}

function Stat({ icon, label, value, sub }) { return <article className="stat"><div className="stat-top"><span>{label}</span><b>{icon}</b></div><strong>{value}</strong><small>{sub}</small></article>; }
function Empty({ text }) { return <div className="empty">{text}</div>; }

function ScheduleDrawer({ mine, events, person, onClose, onDetails }) { const saved = mine.map((item) => events.find((event) => event.id === item.event_id) || item); return <div className="overlay"><aside className="drawer"><div className="drawer-head"><div><span className="kicker">YOUR SCHEDULE</span><h2>Upcoming RSVPs</h2><code>{shortId(person.id)} · {person.email}</code></div><button className="close" onClick={onClose}>×</button></div><div className="drawer-list">{saved.length ? saved.map((event) => <button className="schedule-row" key={event.id} onClick={() => onDetails(event)}><span className="date-block">{eventDate(event).slice(0, 3)}</span><span><strong>{event.title || "Registered event"}</strong><small>{eventDate(event)} · {eventPlace(event)}</small></span><span>→</span></button>) : <Empty text="Your registered events will appear here." />}</div></aside></div>; }
function DetailModal({ event, registered, onClose, onRegister }) { return <div className="overlay"><div className="modal"><div className="modal-art art-2"><span>{(event.title || "E").slice(0, 1)}</span></div><div className="modal-content"><div className="modal-heading"><div><span className="kicker">EVENT DETAILS</span><h2>{event.title}</h2></div><button className="close" onClick={onClose}>×</button></div><p>{eventDescription(event)}</p><div className="detail-list"><span>◷ <b>{eventDate(event)}</b></span><span>⌖ <b>{eventPlace(event)}</b></span><span>♧ <b>{event.capacity ? `${event.capacity} seats` : "Open capacity"}</b></span></div><button className={`primary full ${registered ? "disabled" : ""}`} disabled={registered} onClick={() => onRegister(event.id)}>{registered ? "Already registered ✓" : "Register for this event →"}</button></div></div></div>; }
function AttendeesModal({ data, onClose }) { return <div className="overlay"><div className="modal attendee-modal"><div className="modal-heading"><div><span className="kicker">ATTENDEE LIST</span><h2>{data.event.title}</h2></div><button className="close" onClick={onClose}>×</button></div>{data.rows === null ? <div className="loading small"><span className="spinner" /> Loading attendees…</div> : data.error ? <div className="alert error">{data.error}</div> : data.rows.length ? <div className="attendee-list">{data.rows.map((row, index) => <div key={row.id || index}><span className="avatar">{String(row.user_id || "U").slice(0, 1).toUpperCase()}</span><code>{row.user_id}</code><small>{row.created_at ? new Date(row.created_at).toLocaleDateString() : "Registered"}</small></div>)}</div> : <Empty text="No registrations yet." />}</div></div>; }

createRoot(document.getElementById("root")).render(<StrictMode><App /></StrictMode>);

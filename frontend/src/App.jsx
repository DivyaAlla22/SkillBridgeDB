import { useUser, SignIn, SignUp, UserButton, useClerk } from "@clerk/clerk-react";
import { useState, useEffect } from "react";

const API = "https://skillbridgedb.onrender.com";
const formatDate = (dateStr) => new Date(dateStr).toLocaleDateString('en-IN', {
  day: 'numeric', month: 'short', year: 'numeric'
});

export default function App() {
  const { user, isLoaded, isSignedIn } = useUser();
  const [dbUser, setDbUser] = useState(null);
  const [page, setPage] = useState("signin");
  const [loading, setLoading] = useState(false);
  const [selectedRole, setSelectedRole] = useState("");

  useEffect(() => {
    if (isSignedIn && user) {
      fetchOrRegisterUser();
    }
  }, [isSignedIn, user]);

 const fetchOrRegisterUser = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API}/user/${user.id}`);
      if (res.ok) {
        const data = await res.json();
        if (data.error) {
          setPage("selectRole");
        } else {
          setDbUser(data);
        }
      } else {
        setPage("selectRole");
      }
    } catch (err) {
      setPage("selectRole");
    }
    setLoading(false);
  };

  const registerUser = async () => {
    if (!selectedRole) return alert("Please select a role!");
    setLoading(true);
    try {
      const res = await fetch(`${API}/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clerk_user_id: user.id,
          name: user.fullName || user.firstName,
          email: user.primaryEmailAddress?.emailAddress,
          role: selectedRole,
        }),
      });
      const data = await res.json();
      if (data && data.id) {
        setDbUser(data);
        setPage("dashboard");
      } else {
        alert("Something went wrong! Try again.");
      }
    } catch (err) {
      console.error(err);
      alert("Server error! Make sure backend is running.");
    }
    setLoading(false);
  };

  if (!isLoaded || loading) return <LoadingScreen />;

  if (!isSignedIn) {
    return (
      <div style={authContainer}>
        <div style={authBox}>
          <h1 style={logoStyle}>🎓 SkillBridge</h1>
          <p style={subText}>Attendance Management System</p>
          <div style={tabRow}>
            <button style={page === "signin" ? tabActive : tabBtn} onClick={() => setPage("signin")}>Sign In</button>
            <button style={page === "signup" ? tabActive : tabBtn} onClick={() => setPage("signup")}>Sign Up</button>
          </div>
          {page === "signin" ? <SignIn routing="hash" /> : <SignUp routing="hash" />}
        </div>
      </div>
    );
  }

  if (page === "selectRole" || !dbUser) {
    return (
      <div style={authContainer}>
        <div style={authBox}>
          <h2 style={logoStyle}>Welcome, {user.firstName}! 👋</h2>
          <p style={subText}>Please select your role to continue</p>
          <div style={roleGrid}>
            {["Student", "Trainer", "Institution", "Programme Manager", "Monitoring Officer"].map(role => (
              <button
                key={role}
                style={selectedRole === role ? roleCardActive : roleCard}
                onClick={() => setSelectedRole(role)}
              >
                {roleIcon(role)} {role}
              </button>
            ))}
          </div>
          <button style={primaryBtn} onClick={registerUser}>Continue →</button>
        </div>
      </div>
    );
  }

 if (dbUser) return <Dashboard dbUser={dbUser} clerkUser={user} />;
if (page === "selectRole") return null;
return <LoadingScreen />;
}

// ── DASHBOARD ROUTER ──
function Dashboard({ dbUser, clerkUser }) {
  const role = dbUser.role;
  if (role === "Student") return <StudentDashboard dbUser={dbUser} clerkUser={clerkUser} />;
  if (role === "Trainer") return <TrainerDashboard dbUser={dbUser} clerkUser={clerkUser} />;
  if (role === "Institution") return <InstitutionDashboard dbUser={dbUser} />;
  if (role === "Programme Manager") return <ProgrammeDashboard dbUser={dbUser} />;
  if (role === "Monitoring Officer") return <MonitoringDashboard />;
  return <div>Unknown role</div>;
}

// ── STUDENT DASHBOARD ──
function StudentDashboard({ dbUser, clerkUser }) {
  const [sessions, setSessions] = useState([]);
  const [attendance, setAttendance] = useState([]);
  const [inviteCode, setInviteCode] = useState("");
  const [msg, setMsg] = useState("");

  useEffect(() => {
    loadSessions();
  }, []);

  const loadSessions = async () => {
    const res = await fetch(`${API}/student/sessions/${clerkUser.id}`);
    const data = await res.json();
    setSessions(data);
    const attRes = await fetch(`${API}/student/attendance/${clerkUser.id}`);
    const attData = await attRes.json();
    setAttendance(attData);
  };

  const joinBatch = async () => {
    const res = await fetch(`${API}/batches/join`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ invite_code: inviteCode, clerk_user_id: clerkUser.id }),
    });
    const data = await res.json();
    if (data.success) {
      setMsg("✅ Joined batch successfully!");
      loadSessions();
    } else {
      setMsg("❌ Invalid invite code!");
    }
  };

  const markAttendance = async (session_id) => {
    await fetch(`${API}/attendance/mark`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ session_id, clerk_user_id: clerkUser.id, status: "present" }),
    });
    setMsg("✅ Attendance marked!");
    loadSessions();
  };

  const getStatus = (session_id) => {
    const record = attendance.find(a => a.session_id === session_id);
    return record ? record.status : null;
  };

  const totalSessions = sessions.length;
  const attended = attendance.filter(a => a.status === "present").length;
  const percentage = totalSessions === 0 ? 0 : Math.round((attended / totalSessions) * 100);

  return (
    <Layout role="Student" name={clerkUser.firstName}>

      <Section title="📊 My Attendance">
        {totalSessions > 0 && percentage < 75 && (
          <div style={{background:"#FEF2F2", border:"1px solid #FECACA", borderRadius:"12px", padding:"14px 18px", marginBottom:"16px", display:"flex", alignItems:"center", gap:"10px"}}>
            <span style={{fontSize:"20px"}}>⚠️</span>
            <div>
              <p style={{margin:0, fontWeight:"700", color:"#DC2626"}}>Attendance Below 75%!</p>
              <p style={{margin:"2px 0 0 0", fontSize:"13px", color:"#EF4444"}}>Your attendance is {percentage}%. Please attend more sessions.</p>
            </div>
          </div>
        )}
        <div style={statsRow}>
          <div style={statBox}>
            <h2 style={{color:"#6366F1"}}>{totalSessions}</h2>
            <p>Total Sessions</p>
          </div>
          <div style={statBox}>
            <h2 style={{color:"#10B981"}}>{attended}</h2>
            <p>Present</p>
          </div>
          <div style={statBox}>
            <h2 style={{color: percentage >= 75 ? "#10B981" : "#EF4444"}}>{percentage}%</h2>
            <p>Attendance</p>
          </div>
        </div>
      </Section>

      <Section title="🔗 Join a Batch">
        <input style={inputStyle} placeholder="Enter invite code..." value={inviteCode} onChange={e => setInviteCode(e.target.value)} />
        <button style={primaryBtn} onClick={joinBatch}>Join Batch</button>
        {msg && <p style={msgStyle}>{msg}</p>}
      </Section>

      <Section title="📅 My Sessions">
        {sessions.length === 0 && <p style={emptyText}>No sessions yet. Join a batch first!</p>}
        {sessions.map(s => {
          const status = getStatus(s.id);
          return (
            <Card key={s.id}>
              <div>
                <b>{s.title}</b>
                <p style={smallText}>{formatDate(s.date)} | {s.start_time} - {s.end_time}</p>
              </div>
              <div style={{display:"flex", alignItems:"center", gap:"12px"}}>
                {status ? (
                  <span style={{
                    background: status === "present" ? "#D1FAE5" : "#FEE2E2",
                    color: status === "present" ? "#059669" : "#DC2626",
                    padding: "6px 16px",
                    borderRadius: "20px",
                    fontWeight: "700",
                    fontSize: "13px"
                  }}>
                    {status === "present" ? "✅ Present" : "❌ Absent"}
                  </span>
                ) : s.is_attendance_open ? (
                  <button style={greenBtn} onClick={() => markAttendance(s.id)}>Mark Present</button>
                ) : (
                  <span style={{
                    background:"#F1F5F9",
                    color:"#94A3B8",
                    padding:"6px 16px",
                    borderRadius:"20px",
                    fontWeight:"600",
                    fontSize:"13px"
                  }}>🔴 Closed</span>
                )}
              </div>
            </Card>
          );
        })}
      </Section>
    </Layout>
  );
}
// ── TRAINER DASHBOARD ──
function TrainerDashboard({ dbUser, clerkUser }) {
  const [batches, setBatches] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [attendance, setAttendance] = useState([]);
  const [form, setForm] = useState({ title: "", date: "", start_time: "", end_time: "", batch_id: "" });
  const [batchName, setBatchName] = useState("");
  const [msg, setMsg] = useState("");
  const [newInviteCode, setNewInviteCode] = useState("");

  useEffect(() => {
    loadData();
  }, []);

  const loadData = () => {
    fetch(`${API}/batches`).then(r => r.json()).then(setBatches);
    fetch(`${API}/sessions`).then(r => r.json()).then(setSessions);
  };

  const createBatch = async () => {
    if (!batchName) return alert("Enter batch name!");
    const res = await fetch(`${API}/batches`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: batchName, trainer_clerk_id: clerkUser.id }),
    });
    const data = await res.json();
    setNewInviteCode(data.invite_code);
    setMsg("✅ Batch created!");
    loadData();
  };

  const createSession = async () => {
    if (!form.title || !form.date || !form.batch_id) return alert("Fill all fields!");
    await fetch(`${API}/sessions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, trainer_clerk_id: clerkUser.id }),
    });
    setMsg("✅ Session created!");
    loadData();
  };

  const openAttendance = async (session_id) => {
    await fetch(`${API}/sessions/${session_id}/open`, { method: "POST" });
    setMsg("✅ Attendance opened! Students can now mark present.");
    loadData();
  };

  const closeAttendance = async (session_id) => {
    await fetch(`${API}/sessions/${session_id}/close`, { method: "POST" });
    setMsg("✅ Attendance closed! Absent marked for missing students.");
    loadData();
  };

  const viewAttendance = async (session_id) => {
    const res = await fetch(`${API}/sessions/${session_id}/attendance`);
    const data = await res.json();
    setAttendance(data);
  };

  return (
    <Layout role="Trainer" name={clerkUser.firstName}>
      <Section title="📚 My Batches">
        {batches.length === 0 && <p style={emptyText}>No batches yet. Create one below!</p>}
        {batches.map(b => (
          <Card key={b.id}>
            <div>
              <b>{b.name}</b>
              <p style={smallText}>🔗 Invite Code: <b style={{color:"#6366F1"}}>{b.invite_code}</b></p>
              <p style={smallText}>📅 Sessions: <b>{b.session_count || 0}</b></p>
            </div>
            <button style={{...greenBtn, fontSize:"12px"}} onClick={() => {
              navigator.clipboard.writeText(b.invite_code);
              setMsg("✅ Invite code copied!");
            }}>📋 Copy Code</button>
          </Card>
        ))}
      </Section>

      <Section title="➕ Create New Batch">
        <input style={inputStyle} placeholder="Batch name..." value={batchName} onChange={e => setBatchName(e.target.value)} />
        <button style={primaryBtn} onClick={createBatch}>Create Batch</button>
        {newInviteCode && (
          <div style={{background:"#EEF2FF", padding:"12px", borderRadius:"10px", marginTop:"8px"}}>
            <p style={{margin:0, color:"#6366F1", fontWeight:"700"}}>🔗 New Invite Code: {newInviteCode}</p>
            <p style={{margin:"4px 0 0 0", fontSize:"12px", color:"#94A3B8"}}>Share this with students to join the batch</p>
          </div>
        )}
        {msg && <p style={msgStyle}>{msg}</p>}
      </Section>

      <Section title="📅 Create Session">
        <input style={inputStyle} placeholder="Session title (e.g. React Hooks)" onChange={e => setForm({ ...form, title: e.target.value })} />
        <input style={inputStyle} type="date" onChange={e => setForm({ ...form, date: e.target.value })} />
        <input style={inputStyle} type="time" placeholder="Start time" onChange={e => setForm({ ...form, start_time: e.target.value })} />
        <input style={inputStyle} type="time" placeholder="End time" onChange={e => setForm({ ...form, end_time: e.target.value })} />
        <select style={inputStyle} onChange={e => setForm({ ...form, batch_id: e.target.value })}>
          <option value="">Select batch...</option>
          {batches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
        <button style={primaryBtn} onClick={createSession}>Create Session</button>
      </Section>

      <Section title="📋 All Sessions">
        {sessions.length === 0 && <p style={emptyText}>No sessions yet!</p>}
        {sessions.map(s => (
          <Card key={s.id}>
            <div>
              <b>{s.title}</b>
              <p style={smallText}>{formatDate(s.date)} | {s.start_time} - {s.end_time}</p>
              <p style={{
                margin:"4px 0 0 0",
                fontSize:"12px",
                fontWeight:"700",
                color: s.is_attendance_open ? "#10B981" : "#94A3B8"
              }}>
                {s.is_attendance_open ? "🟢 Attendance Open" : "🔴 Attendance Closed"}
              </p>
            </div>
            <div style={{display:"flex", gap:"8px", flexDirection:"column", alignItems:"flex-end"}}>
              {!s.is_attendance_open ? (
                <button style={{...greenBtn, fontSize:"12px"}} onClick={() => openAttendance(s.id)}>
                  🟢 Open Attendance
                </button>
              ) : (
                <button style={{background:"#EF4444", color:"#fff", border:"none", padding:"10px 16px", borderRadius:"8px", cursor:"pointer", fontWeight:"600", fontSize:"12px"}} onClick={() => closeAttendance(s.id)}>
                  🔴 Close Attendance
                </button>
              )}
              <button style={{...greenBtn, fontSize:"12px"}} onClick={() => viewAttendance(s.id)}>
                👁️ View
              </button>
            </div>
          </Card>
        ))}
      </Section>

      {attendance.length > 0 && (
        <Section title="✅ Attendance Records">
          {attendance.map((a, i) => (
            <Card key={i}>
              <span>{a.name}</span>
              <span style={{
                color: a.status === "present" ? "#10B981" : "#EF4444",
                fontWeight: "700",
                background: a.status === "present" ? "#D1FAE5" : "#FEE2E2",
                padding: "4px 12px",
                borderRadius: "20px"
              }}>{a.status === "present" ? "✅ Present" : "❌ Absent"}</span>
            </Card>
          ))}
        </Section>
      )}
    </Layout>
  );
}

// ── INSTITUTION DASHBOARD ──
function InstitutionDashboard({ dbUser }) {
  const [batches, setBatches] = useState([]);
  const [summary, setSummary] = useState([]);
  const [trainers, setTrainers] = useState({});

  useEffect(() => {
    fetch(`${API}/batches`)
      .then(r => r.json())
      .then(async (data) => {
        setBatches(data);
        // load trainers for each batch
        const trainerMap = {};
        await Promise.all(data.map(async (b) => {
          const res = await fetch(`${API}/batches/${b.id}/trainers`);
          const t = await res.json();
          trainerMap[b.id] = t;
        }));
        setTrainers(trainerMap);
      });
  }, []);

  const viewSummary = async (batch_id) => {
    const res = await fetch(`${API}/batches/${batch_id}/summary`);
    const data = await res.json();
    setSummary(data);
  };

  return (
    <Layout role="Institution" name="Institution Admin">
      <Section title="All Batches">
        {batches.map(b => (
          <Card key={b.id}>
            <div>
              <b>{b.name}</b>
              <p style={smallText}>🔗 Code: {b.invite_code}</p>
              <p style={smallText}>
                👨‍🏫 Trainer: {trainers[b.id]?.length > 0
                  ? trainers[b.id].map(t => t.name).join(", ")
                  : "Not assigned"}
              </p>
            </div>
            <button style={greenBtn} onClick={() => viewSummary(b.id)}>View Summary</button>
          </Card>
        ))}
      </Section>

      {summary.length > 0 && (
        <Section title="Attendance Summary">
          {summary.map((s, i) => (
            <Card key={i}>
              <span>{s.name}</span>
              <span style={{fontWeight:"bold", color:"#6366F1"}}>{s.percentage}%</span>
            </Card>
          ))}
        </Section>
      )}
    </Layout>
  );
}
// ── PROGRAMME MANAGER DASHBOARD ──
function ProgrammeDashboard({ dbUser }) {
  const [summary, setSummary] = useState([]);
  const [selectedBatch, setSelectedBatch] = useState(null);
  const [batchSummary, setBatchSummary] = useState([]);

  useEffect(() => {
    fetch(`${API}/programme/summary`).then(r => r.json()).then(setSummary);
  }, []);

  const viewBatchDetail = async (batch) => {
    console.log("Batch clicked:", batch);
    setSelectedBatch(batch);
    const res = await fetch(`${API}/batches/${batch.id}/summary`);
    const data = await res.json();
    console.log("Summary data:", data);
    setBatchSummary(data);
  };

  return (
    <Layout role="Programme Manager" name="Programme Manager">
      <Section title="📊 Programme-Wide Overview">
        <div style={statsRow}>
          <div style={statBox}>
            <h2 style={{color:"#6366F1"}}>{summary.reduce((a,b) => a + parseInt(b.total_students||0), 0)}</h2>
            <p>Total Students</p>
          </div>
          <div style={statBox}>
            <h2 style={{color:"#10B981"}}>{summary.reduce((a,b) => a + parseInt(b.total_sessions||0), 0)}</h2>
            <p>Total Sessions</p>
          </div>
          <div style={statBox}>
            <h2 style={{color:"#F59E0B"}}>{summary.length}</h2>
            <p>Total Batches</p>
          </div>
        </div>
      </Section>

      <Section title="📋 All Batches">
        {summary.map((s, i) => (
          <Card key={i}>
            <div>
              <b>{s.batch_name}</b>
              <p style={smallText}>
                👥 Students: {s.total_students} | 
                📅 Sessions: {s.total_sessions} | 
                ✅ Attended: {s.total_attended}
              </p>
            </div>
            <button style={greenBtn} onClick={() => viewBatchDetail({id: s.batch_id, name: s.batch_name})}>
  View Details
</button>
          </Card>
        ))}
      </Section>

      {selectedBatch && (
        <Section title={`📈 ${selectedBatch.name} — Student Attendance`}>
          {batchSummary.length === 0 && <p style={emptyText}>No attendance data yet.</p>}
          {batchSummary.map((s, i) => (
            <Card key={i}>
              <div>
                <b>{s.name}</b>
                <p style={smallText}>Sessions: {s.total_sessions} | Attended: {s.attended}</p>
              </div>
              <div style={{
                background: s.percentage >= 75 ? "#D1FAE5" : "#FEE2E2",
                color: s.percentage >= 75 ? "#059669" : "#DC2626",
                padding: "6px 16px",
                borderRadius: "20px",
                fontWeight: "700"
              }}>
                {s.percentage || 0}%
              </div>
            </Card>
          ))}
          <button style={{...primaryBtn, marginTop:"16px"}} onClick={() => setSelectedBatch(null)}>
            ← Back
          </button>
        </Section>
      )}
    </Layout>
  );
}
// ── MONITORING OFFICER DASHBOARD ──
function MonitoringDashboard() {
  const [summary, setSummary] = useState([]);

  useEffect(() => {
    fetch(`${API}/programme/summary`).then(r => r.json()).then(setSummary);
  }, []);

  return (
    <Layout role="Monitoring Officer" name="Monitoring Officer">
      <div style={{margin:"24px 32px", background:"#FEF2F2", border:"1px solid #FECACA", padding:"16px", borderRadius:"12px"}}>
        <p style={{color:"#DC2626", fontWeight:"700", margin:0}}>
          👁️ READ-ONLY ACCESS — You can only view data. No create, edit or delete actions are available.
        </p>
      </div>

      <Section title="📊 Programme-Wide Overview (Read Only)">
        <div style={statsRow}>
          <div style={statBox}>
            <h2 style={{color:"#6366F1"}}>{summary.reduce((a,b) => a + parseInt(b.total_students||0), 0)}</h2>
            <p>Total Students</p>
          </div>
          <div style={statBox}>
            <h2 style={{color:"#10B981"}}>{summary.reduce((a,b) => a + parseInt(b.total_sessions||0), 0)}</h2>
            <p>Total Sessions</p>
          </div>
          <div style={statBox}>
            <h2 style={{color:"#F59E0B"}}>{summary.length}</h2>
            <p>Total Batches</p>
          </div>
        </div>
      </Section>

      <Section title="📋 All Batches (Read Only)">
        {summary.map((s, i) => (
          <Card key={i}>
            <div>
              <b>{s.batch_name}</b>
              <p style={smallText}>
                👥 Students: {s.total_students} | 
                📅 Sessions: {s.total_sessions} | 
                ✅ Attended: {s.total_attended}
              </p>
            </div>
            <span style={{
              background:"#F1F5F9",
              color:"#64748B",
              padding:"6px 16px",
              borderRadius:"20px",
              fontSize:"13px",
              fontWeight:"600"
            }}>View Only</span>
          </Card>
        ))}
      </Section>
    </Layout>
  );
}

// ── REUSABLE COMPONENTS ──
function Layout({ role, name, children }) {
  return (
    <div style={appLayout}>
      <aside style={sidebar}>
        <h2 style={logoText}>🎓 SkillBridge</h2>
        <div style={rolePill}>{roleIcon(role)} {role}</div>
        <p style={{ color: "#94A3B8", fontSize: "14px", marginTop: "8px" }}>{name}</p>
        <div style={{ marginTop: "auto", paddingTop: "40px" }}>
          <UserButton />
        </div>
      </aside>
      <main style={mainContent}>{children}</main>
    </div>
  );
}

function Section({ title, children }) {
  return (
    <div style={sectionBox}>
      <h3 style={sectionTitle}>{title}</h3>
      {children}
    </div>
  );
}

function Card({ children }) {
  return <div style={cardRow}>{children}</div>;
}

function LoadingScreen() {
  return (
    <div style={{ display: "flex", justifyContent: "center", alignItems: "center", height: "100vh", fontSize: "24px" }}>
      Loading SkillBridge...
    </div>
  );
}

function roleIcon(role) {
  const icons = { "Student": "🎓", "Trainer": "👨‍🏫", "Institution": "🏫", "Programme Manager": "📊", "Monitoring Officer": "👁️" };
  return icons[role] || "👤";
}

// ── STYLES ──
const appLayout = { display: "flex", height: "100vh", background: "#F8FAFC", fontFamily: "Inter, sans-serif" };
const sidebar = { width: "260px", background: "#0F172A", color: "#fff", padding: "32px 24px", display: "flex", flexDirection: "column" };
const mainContent = { flexGrow: 1, overflowY: "auto", padding: "0" };
const logoText = { fontSize: "22px", fontWeight: "800", color: "#fff", marginBottom: "24px" };
const rolePill = { background: "#1E293B", color: "#A5B4FC", padding: "8px 16px", borderRadius: "20px", fontSize: "13px", fontWeight: "600", display: "inline-block" };
const sectionBox = { background: "#fff", margin: "24px 32px", padding: "28px", borderRadius: "16px", boxShadow: "0 1px 3px rgba(0,0,0,0.1)" };
const sectionTitle = { margin: "0 0 20px 0", fontSize: "18px", fontWeight: "700", color: "#0F172A" };
const cardRow = { display: "flex", justifyContent: "space-between", alignItems: "center", padding: "14px 0", borderBottom: "1px solid #F1F5F9" };
const inputStyle = { width: "100%", padding: "12px", borderRadius: "10px", border: "1px solid #E2E8F0", marginBottom: "12px", fontSize: "15px", outline: "none", boxSizing: "border-box" };
const primaryBtn = { background: "#6366F1", color: "#fff", border: "none", padding: "12px 24px", borderRadius: "10px", cursor: "pointer", fontWeight: "700", width: "100%", marginBottom: "8px" };
const greenBtn = { background: "#10B981", color: "#fff", border: "none", padding: "10px 20px", borderRadius: "8px", cursor: "pointer", fontWeight: "600" };
const msgStyle = { color: "#10B981", fontWeight: "600", marginTop: "8px" };
const smallText = { fontSize: "12px", color: "#94A3B8", margin: "4px 0 0 0" };
const emptyText = { color: "#94A3B8", fontSize: "14px" };
const authContainer = { display: "flex", justifyContent: "center", alignItems: "center", height: "100vh", background: "#F8FAFC" };
const authBox = { background: "#fff", padding: "40px", borderRadius: "24px", boxShadow: "0 4px 20px rgba(0,0,0,0.1)", width: "480px", textAlign: "center" };
const logoStyle = { fontSize: "28px", fontWeight: "800", color: "#6366F1", marginBottom: "8px" };
const subText = { color: "#94A3B8", marginBottom: "24px" };
const tabRow = { display: "flex", gap: "8px", marginBottom: "24px", justifyContent: "center" };
const tabBtn = { padding: "10px 24px", border: "1px solid #E2E8F0", borderRadius: "8px", cursor: "pointer", background: "#fff" };
const tabActive = { ...tabBtn, background: "#6366F1", color: "#fff", border: "none" };
const roleGrid = { display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px", marginBottom: "20px" };
const roleCard = { padding: "16px", border: "2px solid #E2E8F0", borderRadius: "12px", cursor: "pointer", background: "#fff", fontSize: "14px", fontWeight: "600" };
const roleCardActive = { ...roleCard, border: "2px solid #6366F1", background: "#EEF2FF", color: "#6366F1" };
const statsRow = { display:"grid", gridTemplateColumns:"repeat(3, 1fr)", gap:"16px", marginBottom:"16px" };
const statBox = { background:"#F8FAFC", padding:"24px", borderRadius:"12px", textAlign:"center", border:"1px solid #E2E8F0" };

const express = require('express');
const { Pool } = require('pg');
const cors = require('cors');
require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json());

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

// ── REGISTER USER ──
app.post('/api/register', async (req, res) => {
  try {
    const { clerk_user_id, name, email, role } = req.body;
    const existing = await pool.query('SELECT * FROM users WHERE clerk_user_id = $1', [clerk_user_id]);
    if (existing.rows.length > 0) return res.json(existing.rows[0]);
    const result = await pool.query(
      'INSERT INTO users (clerk_user_id, name, email, role) VALUES ($1, $2, $3, $4) RETURNING *',
      [clerk_user_id, name, email, role]
    );
    res.json(result.rows[0]);
  } catch (err) { res.status(500).send(err.message); }
});

// ── GET USER ──
app.get('/api/user/:clerk_id', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM users WHERE clerk_user_id = $1', [req.params.clerk_id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'User not found' });
    res.json(result.rows[0]);
  } catch (err) { res.status(500).send(err.message); }
});

// ── BATCHES ──
app.post('/api/batches', async (req, res) => {
  try {
    const { name, institution_id, trainer_clerk_id } = req.body;
    const invite_code = Math.random().toString(36).substring(2, 10).toUpperCase();
    const batch = await pool.query(
      'INSERT INTO batches (name, institution_id, invite_code) VALUES ($1, $2, $3) RETURNING *',
      [name, institution_id || null, invite_code]
    );
    if (trainer_clerk_id) {
      const trainer = await pool.query('SELECT id FROM users WHERE clerk_user_id = $1', [trainer_clerk_id]);
      if (trainer.rows.length > 0) {
        await pool.query(
          'INSERT INTO batch_trainers (batch_id, trainer_id) VALUES ($1, $2)',
          [batch.rows[0].id, trainer.rows[0].id]
        );
      }
    }
    res.json(batch.rows[0]);
  } catch (err) { res.status(500).send(err.message); }
});

app.get('/api/batches', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT b.*, COUNT(s.id) as session_count
      FROM batches b
      LEFT JOIN sessions s ON s.batch_id = b.id
      GROUP BY b.id
      ORDER BY b.created_at DESC
    `);
    res.json(result.rows);
  } catch (err) { res.status(500).send(err.message); }
});
app.post('/api/batches/join', async (req, res) => {
  try {
    const { invite_code, clerk_user_id } = req.body;
    const batch = await pool.query('SELECT * FROM batches WHERE invite_code = $1', [invite_code]);
    if (batch.rows.length === 0) return res.status(404).json({ error: 'Invalid invite code' });
    const user = await pool.query('SELECT * FROM users WHERE clerk_user_id = $1', [clerk_user_id]);
    if (user.rows.length === 0) return res.status(404).json({ error: 'User not found' });
    await pool.query(
      'INSERT INTO batch_students (batch_id, student_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
      [batch.rows[0].id, user.rows[0].id]
    );
    await pool.query(
      'UPDATE users SET institution_id = $1 WHERE clerk_user_id = $2',
      [batch.rows[0].institution_id, clerk_user_id]
    );
    res.json({ success: true, batch: batch.rows[0] });
  } catch (err) { res.status(500).send(err.message); }
});

app.get('/api/batches/:id/trainers', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT u.name, u.email FROM batch_trainers bt
      JOIN users u ON bt.trainer_id = u.id
      WHERE bt.batch_id = $1
    `, [req.params.id]);
    res.json(result.rows);
  } catch (err) { res.status(500).send(err.message); }
});

app.get('/api/batches/:id/students', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT u.* FROM batch_students bs
      JOIN users u ON bs.student_id = u.id
      WHERE bs.batch_id = $1
    `, [req.params.id]);
    res.json(result.rows);
  } catch (err) { res.status(500).send(err.message); }
});

app.get('/api/batches/:id/summary', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT 
        u.name,
        COUNT(DISTINCT s.id) as total_sessions,
        COUNT(DISTINCT a.id) as attended,
        ROUND(COUNT(DISTINCT a.id)::float / NULLIF(COUNT(DISTINCT s.id), 0) * 100) as percentage
      FROM batch_students bs
      JOIN users u ON bs.student_id = u.id
      LEFT JOIN sessions s ON s.batch_id = bs.batch_id
      LEFT JOIN attendance a ON a.session_id = s.id AND a.student_id = bs.student_id
      WHERE bs.batch_id = $1
      GROUP BY u.name
    `, [req.params.id]);
    res.json(result.rows);
  } catch (err) { res.status(500).send(err.message); }
});

// ── SESSIONS — ORDER MATTERS! specific routes first ──
// ── OPEN ATTENDANCE ──
app.post('/api/sessions/:id/open', async (req, res) => {
  try {
    await pool.query('UPDATE sessions SET is_attendance_open = true WHERE id = $1', [req.params.id]);
    res.json({ success: true });
  } catch (err) { res.status(500).send(err.message); }
});

// ── CLOSE ATTENDANCE + AUTO ABSENT ──
app.post('/api/sessions/:id/close', async (req, res) => {
  try {
    await pool.query('UPDATE sessions SET is_attendance_open = false WHERE id = $1', [req.params.id]);
    const session = await pool.query('SELECT * FROM sessions WHERE id = $1', [req.params.id]);
    const students = await pool.query(
      'SELECT student_id FROM batch_students WHERE batch_id = $1',
      [session.rows[0].batch_id]
    );
    for (const s of students.rows) {
      await pool.query(
        'INSERT INTO attendance (session_id, student_id, status) VALUES ($1, $2, $3) ON CONFLICT (session_id, student_id) DO NOTHING',
        [req.params.id, s.student_id, 'absent']
      );
    }
    res.json({ success: true });
  } catch (err) { res.status(500).send(err.message); }
});

// ── CHECK SESSION STATUS ──
app.get('/api/sessions/:id/status', async (req, res) => {
  try {
    const result = await pool.query('SELECT is_attendance_open FROM sessions WHERE id = $1', [req.params.id]);
    res.json(result.rows[0]);
  } catch (err) { res.status(500).send(err.message); }
});
app.post('/api/sessions', async (req, res) => {
  try {
    const { batch_id, trainer_clerk_id, title, date, start_time, end_time } = req.body;
    const trainer = await pool.query('SELECT id FROM users WHERE clerk_user_id = $1', [trainer_clerk_id]);
    const result = await pool.query(
      'INSERT INTO sessions (batch_id, trainer_id, title, date, start_time, end_time) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *',
      [batch_id, trainer.rows[0].id, title, date, start_time, end_time]
    );
    res.json(result.rows[0]);
  } catch (err) { res.status(500).send(err.message); }
});

app.get('/api/sessions/batch/:batch_id', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM sessions WHERE batch_id = $1 ORDER BY date DESC',
      [req.params.batch_id]
    );
    res.json(result.rows);
  } catch (err) { res.status(500).send(err.message); }
});

app.get('/api/sessions/:id/attendance', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT u.name, u.email, a.status, a.marked_at
      FROM attendance a
      JOIN users u ON a.student_id = u.id
      WHERE a.session_id = $1
    `, [req.params.id]);
    res.json(result.rows);
  } catch (err) { res.status(500).send(err.message); }
});

app.get('/api/sessions', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM sessions ORDER BY date DESC');
    res.json(result.rows);
  } catch (err) { res.status(500).send(err.message); }
});

app.post('/api/sessions/:id/auto-absent', async (req, res) => {
  try {
    // get all students in this session's batch
    const session = await pool.query('SELECT * FROM sessions WHERE id = $1', [req.params.id]);
    const students = await pool.query(
      'SELECT student_id FROM batch_students WHERE batch_id = $1',
      [session.rows[0].batch_id]
    );
    // for each student, insert absent only if no record exists
    for (const s of students.rows) {
      await pool.query(
        'INSERT INTO attendance (session_id, student_id, status) VALUES ($1, $2, $3) ON CONFLICT (session_id, student_id) DO NOTHING',
        [req.params.id, s.student_id, 'absent']
      );
    }
    res.json({ success: true });
  } catch (err) { res.status(500).send(err.message); }
});
// ── ATTENDANCE ──
app.post('/api/attendance/mark', async (req, res) => {
  try {
    const { session_id, clerk_user_id, status } = req.body;
    const user = await pool.query('SELECT id FROM users WHERE clerk_user_id = $1', [clerk_user_id]);
    await pool.query(
      'INSERT INTO attendance (session_id, student_id, status) VALUES ($1, $2, $3) ON CONFLICT (session_id, student_id) DO UPDATE SET status = $3',
      [session_id, user.rows[0].id, status || 'present']
    );
    res.json({ success: true });
  } catch (err) { res.status(500).send(err.message); }
});

// ── STUDENT SESSIONS ──
app.get('/api/student/sessions/:clerk_id', async (req, res) => {
  try {
    const user = await pool.query('SELECT * FROM users WHERE clerk_user_id = $1', [req.params.clerk_id]);
    if (user.rows.length === 0) return res.json([]);
    const result = await pool.query(`
      SELECT s.* FROM sessions s
      JOIN batch_students bs ON bs.batch_id = s.batch_id
      WHERE bs.student_id = $1
      ORDER BY s.date DESC
    `, [user.rows[0].id]);
    res.json(result.rows);
  } catch (err) { res.status(500).send(err.message); }
});

// ── STUDENT ATTENDANCE STATUS ──
app.get('/api/student/attendance/:clerk_id', async (req, res) => {
  try {
    const user = await pool.query('SELECT id FROM users WHERE clerk_user_id = $1', [req.params.clerk_id]);
    if (user.rows.length === 0) return res.json([]);
    const result = await pool.query(
      'SELECT session_id, status FROM attendance WHERE student_id = $1',
      [user.rows[0].id]
    );
    res.json(result.rows);
  } catch (err) { res.status(500).send(err.message); }
});

// ── PROGRAMME SUMMARY ──
app.get('/api/programme/summary', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT 
        b.id as batch_id,
        b.name as batch_name,
        COUNT(DISTINCT bs.student_id) as total_students,
        COUNT(DISTINCT s.id) as total_sessions,
        COUNT(a.id) as total_attended
      FROM batches b
      LEFT JOIN batch_students bs ON bs.batch_id = b.id
      LEFT JOIN sessions s ON s.batch_id = b.id
      LEFT JOIN attendance a ON a.session_id = s.id
      GROUP BY b.id, b.name
      ORDER BY b.name
    `);
    res.json(result.rows);
  } catch (err) { res.status(500).send(err.message); }
});

app.listen(5000, () => console.log('🚀 SkillBridge Server running on port 5000'));
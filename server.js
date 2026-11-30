// Backend Olympia - Vượt chướng ngại vật
// Chạy: npm install && npm start
const express = require('express');
const fs = require('fs');
const path = require('path');
const { randomUUID, scrypt, timingSafeEqual } = require('node:crypto');

const data = JSON.parse(fs.readFileSync(path.join(__dirname, 'questions.json'), 'utf8'));
const MC_USERNAME = 'admin';
const MC_PASSWORD_SALT = 'de2937729e8dbd3504d0ef9ceb15f3a8';
const MC_PASSWORD_HASH = Buffer.from('92ab1c228ea7540fec70fecb8db42d921adda1d56ab402797ba41d3e326889da', 'hex');
const MC_SESSION_MS = 12 * 60 * 60 * 1000;
const mcSessions = new Map();
const REWARDS = { 1: 700, 2: 600, 3: 500, 4: 400, 5: 300, 6: 200 };
const CLUE_POINTS = 100;
const CLUE_DURATION_MS = 15000;
const CLUE_POINTS_LOST_PER_SECOND = 2;
const MIN_CLUE_POINTS = CLUE_POINTS - (CLUE_DURATION_MS / 1000 - 1) * CLUE_POINTS_LOST_PER_SECOND;
const LOCK_MESSAGE = 'BẠN ĐÃ MẤT LƯỢT';
const norm = s => String(s || '').trim().toUpperCase().replace(/\s+/g, '');

let G;
function fresh() {
  clearTimeout(G?.activeClue?.timeout);
  G = { activeClue: null, closed: {}, revealed: false, winner: null, pending: null, players: Object.create(null), lockedBrowsers: new Map() };
}
fresh();

function closeClue() {
  if (!G.activeClue) return;
  const { idx, answered, timeout } = G.activeClue;
  clearTimeout(timeout);
  G.closed[idx] = { by: answered.values().next().value ?? null, tileOpen: answered.size > 0 };
  G.activeClue = null;
}

const isTileOpen = idx => G.closed[idx]?.tileOpen === true
  || (G.activeClue?.idx === idx && G.activeClue.answered.size > 0);
const openedCount = () => data.clues.filter((_, idx) => isTileOpen(idx)).length;
const reward = () => REWARDS[Math.max(1, Math.min(6, openedCount() || 1))];

// Mảnh ghép có thể mở trước khi MC công bố đáp án.
function publicState() {
  return {
    topic: data.topic,
    image: data.image,
    obstacleLength: data.obstacle.length,
    activeClue: G.activeClue?.idx ?? null,
    activeRemainingMs: G.activeClue ? Math.max(0, G.activeClue.endsAt - performance.now()) : null,
    activeAnswered: G.activeClue ? [...G.activeClue.answered] : [],
    clueScoring: { max: CLUE_POINTS, min: MIN_CLUE_POINTS, lossPerSecond: CLUE_POINTS_LOST_PER_SECOND },
    clues: data.clues.map((c, i) => ({
      idx: i, label: c.label, q: c.q, length: c.answer.length,
      tileOpen: G.revealed || isTileOpen(i),
      word: (G.closed[i] || G.revealed) ? c.answer : null,
      by: G.closed[i]?.by ?? null
    })),
    revealed: G.revealed,
    obstacle: G.revealed ? data.obstacle : null,
    winner: G.winner,
    pending: G.pending ? { name: G.pending.name, points: G.pending.points } : null,
    reward: reward(),
    leaderboard: Object.values(G.players).sort((a, b) => b.score - a.score || b.solved - a.solved)
  };
}

const clients = new Set();
function broadcast() {
  const msg = `data: ${JSON.stringify(publicState())}\n\n`;
  clients.forEach(res => res.write(msg));
}

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '10kb' }));
// Giao diện được đặt cùng thư mục với server.js.
app.get('/', (req, res) =>
  res.sendFile(path.join(__dirname, 'player.html'))
);
app.get(['/mc.html', '/mc-control.html', '/index.html'], (req, res) => {
  res.set('Cache-Control', 'no-store');
  if (!hasMcSession(req)) return res.redirect('/mc-login.html');
  res.sendFile(path.join(__dirname, 'index.html'));
});
app.get('/mc-login.html', (req, res) => {
  res.set('Cache-Control', 'no-store');
  if (hasMcSession(req)) return res.redirect('/mc.html');
  res.sendFile(path.join(__dirname, 'mc-login.html'));
});
app.get('/player.html', (req, res) =>
  res.sendFile(path.join(__dirname, 'player.html'))
);
app.get('/dapan.jpg', (req, res) =>
  res.sendFile(path.join(__dirname, 'dapan.jpg'))
);
app.get('/theme.js', (req, res) =>
  res.sendFile(path.join(__dirname, 'theme.js'))
);

function mcSessionId(req) {
  return req.get('cookie')?.match(/(?:^|;\s*)olympia_mc=([a-f0-9-]{36})(?:;|$)/)?.[1];
}

function hasMcSession(req) {
  return mcSessions.get(mcSessionId(req)) > Date.now();
}

const needAdmin = (req, res, next) =>
  hasMcSession(req) ? next() : res.status(401).json({ ok: false, msg: 'Vui lòng đăng nhập MC.' });

app.post('/api/admin/login', (req, res) => {
  const { username, password } = req.body;
  if (username !== MC_USERNAME || typeof password !== 'string' || password.length > 128) {
    return res.status(401).json({ ok: false, msg: 'Sai tài khoản hoặc mật khẩu.' });
  }
  scrypt(password, MC_PASSWORD_SALT, MC_PASSWORD_HASH.length, (error, hash) => {
    if (error) return res.status(500).json({ ok: false, msg: 'Không thể đăng nhập lúc này.' });
    if (!timingSafeEqual(hash, MC_PASSWORD_HASH)) {
      return res.status(401).json({ ok: false, msg: 'Sai tài khoản hoặc mật khẩu.' });
    }
    const now = Date.now();
    for (const [id, expires] of mcSessions) {
      if (expires <= now) mcSessions.delete(id);
    }
    mcSessions.delete(mcSessionId(req));
    const id = randomUUID();
    mcSessions.set(id, now + MC_SESSION_MS);
    res.cookie('olympia_mc', id, { httpOnly: true, sameSite: 'strict', secure: req.secure, maxAge: MC_SESSION_MS });
    res.json({ ok: true });
  });
});

app.post('/api/admin/logout', (req, res) => {
  mcSessions.delete(mcSessionId(req));
  res.clearCookie('olympia_mc');
  res.json({ ok: true });
});

const cleanName = n => String(n || '').trim().slice(0, 24);
function player(name) {
  if (!G.players[name]) G.players[name] = { name, score: 0, solved: 0, locked: false };
  return G.players[name];
}

function browserId(req) {
  return req.get('cookie')?.match(/(?:^|;\s*)olympia_player=([a-f0-9-]{36})(?:;|$)/)?.[1];
}

function identifyBrowser(req, res) {
  const existing = browserId(req);
  if (existing) return existing;
  const id = randomUUID();
  res.cookie('olympia_player', id, { httpOnly: true, sameSite: 'lax', maxAge: 7 * 24 * 60 * 60 * 1000 });
  return id;
}

function isLocked(req, name) {
  return G.players[name]?.locked || G.lockedBrowsers.has(browserId(req));
}

app.get('/api/state', (req, res) => res.json(publicState()));

app.get('/api/events', (req, res) => {
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
  res.flushHeaders();
  res.write(`data: ${JSON.stringify(publicState())}\n\n`);
  clients.add(res);
  const ping = setInterval(() => res.write(': ping\n\n'), 25000);
  req.on('close', () => { clearInterval(ping); clients.delete(res); });
});

// ---- Thí sinh ----
app.post('/api/join', (req, res) => {
  const name = cleanName(req.body.name);
  if (!name) return res.status(400).json({ ok: false, msg: 'Thiếu tên' });
  const lockedName = G.lockedBrowsers.get(browserId(req));
  if (lockedName && lockedName !== name) return res.status(403).json({ ok: false, msg: LOCK_MESSAGE });
  identifyBrowser(req, res);
  player(name); broadcast();
  res.json({ ok: true });
});

app.post('/api/answer', (req, res) => {
  const name = cleanName(req.body.name);
  const idx = Number(req.body.idx);
  if (!name || !data.clues[idx]) return res.status(400).json({ ok: false, msg: 'Dữ liệu không hợp lệ' });
  if (isLocked(req, name)) return res.status(403).json({ ok: false, msg: LOCK_MESSAGE });
  const clue = G.activeClue;
  if (G.revealed || clue?.idx !== idx) return res.json({ ok: false, msg: 'Câu này hiện không nhận đáp án.' });
  const receivedAt = performance.now();
  if (receivedAt >= clue.endsAt) {
    closeClue();
    broadcast();
    return res.json({ ok: false, msg: 'Đã hết giờ trả lời.' });
  }
  if (clue.answered.has(name)) return res.json({ ok: false, msg: 'Bạn đã nhận điểm cho câu này.' });
  if (norm(req.body.answer) !== norm(data.clues[idx].answer)) return res.json({ ok: false, correct: false });
  const elapsedSeconds = Math.floor((receivedAt - clue.startedAt) / 1000);
  const points = Math.max(MIN_CLUE_POINTS, CLUE_POINTS - elapsedSeconds * CLUE_POINTS_LOST_PER_SECOND);
  clue.answered.add(name);
  const contestant = player(name);
  contestant.score += points;
  contestant.solved += 1;
  broadcast();
  res.json({ ok: true, correct: true, points });
});

app.post('/api/obstacle', (req, res) => {
  const name = cleanName(req.body.name);
  const answer = norm(req.body.answer);
  if (!name || !answer) return res.status(400).json({ ok: false, msg: 'Hãy nhập tên và đáp án.' });
  if (isLocked(req, name)) return res.status(403).json({ ok: false, msg: LOCK_MESSAGE });
  if (G.revealed || G.pending) return res.json({ ok: false, msg: 'Chướng ngại vật đã có người giải' });
  if (answer !== norm(data.obstacle)) {
    player(name).locked = true;
    G.lockedBrowsers.set(identifyBrowser(req, res), name);
    broadcast();
    return res.json({ ok: false, correct: false, msg: LOCK_MESSAGE });
  }
  const points = reward();
  G.pending = { name, points };
  player(name).score += points;
  broadcast();
  res.json({ ok: true, correct: true, points });
});

// ---- MC ----
app.post('/api/admin/unlock', needAdmin, (req, res) => {
  const name = cleanName(req.body.name);
  const contestant = G.players[name];
  if (!contestant) return res.status(404).json({ ok: false, msg: 'Không tìm thấy thí sinh.' });
  contestant.locked = false;
  for (const [id, lockedName] of G.lockedBrowsers) {
    if (lockedName === name) G.lockedBrowsers.delete(id);
  }
  broadcast();
  res.json({ ok: true });
});

app.post('/api/admin/open', needAdmin, (req, res) => {
  const idx = Number(req.body.idx);
  if (!Number.isInteger(idx) || !data.clues[idx]) return res.status(400).json({ ok: false, msg: 'Câu hỏi không hợp lệ.' });
  if (G.revealed || G.closed[idx]) return res.status(409).json({ ok: false, msg: 'Câu này đã kết thúc.' });
  if (G.activeClue?.idx === idx) return res.json({ ok: true });
  closeClue();
  const startedAt = performance.now();
  const timeout = setTimeout(() => {
    closeClue();
    broadcast();
  }, CLUE_DURATION_MS);
  G.activeClue = { idx, startedAt, endsAt: startedAt + CLUE_DURATION_MS, answered: new Set(), timeout };
  broadcast(); res.json({ ok: true });
});

app.post('/api/admin/close', needAdmin, (req, res) => {
  if (G.activeClue?.idx === req.body.idx) {
    closeClue();
    broadcast();
  }
  res.json({ ok: true });
});

app.post('/api/admin/reveal-tile', needAdmin, (req, res) => {
  const idx = req.body.idx;
  if (!Number.isInteger(idx) || !data.clues[idx]) {
    return res.status(400).json({ ok: false, msg: 'Mảnh ghép không hợp lệ.' });
  }
  const clue = G.closed[idx];
  if (!clue) return res.status(409).json({ ok: false, msg: 'Hãy chốt câu trước khi mở mảnh ghép.' });
  if (!clue.tileOpen) {
    clue.tileOpen = true;
    broadcast();
  }
  res.json({ ok: true });
});

app.post('/api/admin/reveal', needAdmin, (req, res) => {
  if (G.pending) { G.winner = G.pending; G.pending = null; }
  G.revealed = true;
  closeClue();
  broadcast(); res.json({ ok: true });
});

app.post('/api/admin/reset', needAdmin, (req, res) => {
  fresh(); broadcast(); res.json({ ok: true });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Olympia chạy tại http://localhost:${PORT}`));

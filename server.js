// Backend Olympia - Vượt chướng ngại vật
// Chạy: npm install && ADMIN_KEY=matkhau npm start
const express = require('express');
const fs = require('fs');
const path = require('path');

const data = JSON.parse(fs.readFileSync(path.join(__dirname, 'questions.json'), 'utf8'));
const ADMIN_KEY = 'mc123';
const REWARDS = { 1: 700, 2: 600, 3: 500, 4: 400, 5: 300, 6: 200 };
const CLUE_POINTS = 100;
const norm = s => String(s || '').trim().toUpperCase().replace(/\s+/g, '');

let G;
function fresh() {
  G = { activeClue: null, opened: {}, revealed: false, winner: null, pending: null, players: Object.create(null) };
}
fresh();

const openedCount = () => Object.keys(G.opened).length;
const reward = () => REWARDS[Math.max(1, Math.min(6, openedCount() || 1))];

// Chỉ gửi cho client những gì được phép thấy. Đáp án chỉ lộ khi ô đã mở.
function publicState() {
  return {
    topic: data.topic,
    image: data.image,
    obstacleLength: data.obstacle.length,
    activeClue: G.activeClue,
    clues: data.clues.map((c, i) => ({
      idx: i, label: c.label, q: c.q, length: c.answer.length,
      word: (G.opened[i] || G.revealed) ? c.answer : null,
      by: G.opened[i] ? G.opened[i].by : null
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
app.use(express.json({ limit: '10kb' }));
// Giao diện được đặt cùng thư mục với server.js.
app.get('/', (req, res) =>
  res.sendFile(path.join(__dirname, 'player.html'))
);
app.get('/index.html', (req, res) =>
  res.sendFile(path.join(__dirname, 'index.html'))
);
app.get(['/mc.html', '/mc-control.html'], (req, res) =>
  res.sendFile(path.join(__dirname, 'index.html'))
);
app.get('/player.html', (req, res) =>
  res.sendFile(path.join(__dirname, 'player.html'))
);
app.get('/dapan.jpg', (req, res) =>
  res.sendFile(path.join(__dirname, 'dapan.jpg'))
);
app.get('/theme.js', (req, res) =>
  res.sendFile(path.join(__dirname, 'theme.js'))
);

const needAdmin = (req, res, next) =>
  req.get('x-admin-key') === ADMIN_KEY ? next() : res.status(401).json({ ok: false, msg: 'Sai mật khẩu MC' });

const cleanName = n => String(n || '').trim().slice(0, 24);
function player(name) {
  if (!G.players[name]) G.players[name] = { name, score: 0, solved: 0 };
  return G.players[name];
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
  player(name); broadcast();
  res.json({ ok: true });
});

app.post('/api/answer', (req, res) => {
  const name = cleanName(req.body.name);
  const idx = Number(req.body.idx);
  if (!name || !data.clues[idx]) return res.status(400).json({ ok: false, msg: 'Dữ liệu không hợp lệ' });
  if (G.revealed || G.activeClue !== idx) return res.json({ ok: false, msg: 'Câu này hiện không nhận đáp án.' });
  if (norm(req.body.answer) !== norm(data.clues[idx].answer)) return res.json({ ok: false, correct: false });
  G.opened[idx] = { by: name };
  G.activeClue = null;
  const p = player(name); p.score += CLUE_POINTS; p.solved += 1;
  broadcast();
  res.json({ ok: true, correct: true, points: CLUE_POINTS });
});

app.post('/api/obstacle', (req, res) => {
  const name = cleanName(req.body.name);
  if (!name) return res.status(400).json({ ok: false, msg: 'Thiếu tên' });
  if (G.revealed || G.pending) return res.json({ ok: false, msg: 'Chướng ngại vật đã có người giải' });
  if (norm(req.body.answer) !== norm(data.obstacle)) return res.json({ ok: false, correct: false });
  const points = reward();
  G.pending = { name, points };
  player(name).score += points;
  broadcast();
  res.json({ ok: true, correct: true, points });
});

// ---- MC ----
app.post('/api/admin/open', needAdmin, (req, res) => {
  const idx = Number(req.body.idx);
  if (!Number.isInteger(idx) || !data.clues[idx]) return res.status(400).json({ ok: false, msg: 'Câu hỏi không hợp lệ.' });
  if (G.revealed || G.opened[idx]) return res.status(409).json({ ok: false, msg: 'Câu này đã kết thúc.' });
  G.activeClue = idx;
  broadcast(); res.json({ ok: true });
});

app.post('/api/admin/reveal', needAdmin, (req, res) => {
  if (G.pending) { G.winner = G.pending; G.pending = null; }
  G.revealed = true;
  G.activeClue = null;
  broadcast(); res.json({ ok: true });
});

app.post('/api/admin/reset', needAdmin, (req, res) => {
  fresh(); broadcast(); res.json({ ok: true });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Olympia chạy tại http://localhost:${PORT} (mật khẩu MC: ${ADMIN_KEY})`));

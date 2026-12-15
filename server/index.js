import express from 'express';
import cors from 'cors';
import {createServer} from 'http';
import {Server} from 'socket.io';
import {randomUUID, createHmac} from 'crypto';
import path from 'path';
import fs from 'fs';
import {fileURLToPath} from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(__dirname, '..', 'dist');

// Comma-separated list of allowed origins, e.g. "https://ogxmeet.vercel.app". "*" = any.
const ORIGINS = (process.env.ALLOWED_ORIGINS || '*').split(',').map(s => s.trim()).filter(Boolean);
const corsOrigin = ORIGINS.includes('*') ? '*' : ORIGINS;

const app = express();
app.set('trust proxy', 1);
app.use(cors({origin: corsOrigin}));
app.use(express.json({limit: '1mb'}));

const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {origin: corsOrigin},
  pingInterval: 20000,
  pingTimeout: 25000,
  maxHttpBufferSize: 5e6, // dashboard-sync payloads
});
const rooms = new Map();
function getRoomParticipants(room) {
  const socketIds = io.sockets.adapter.rooms.get(room) || [];

  return [...socketIds].map(id => ({
    id,
    name: io.sockets.sockets.get(id)?.data.name || 'Guest'
  }));
}

// Very small in-memory rate limiter for room creation
const hits = new Map();
function limited(ip, max = 30, windowMs = 60_000) {
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter(t => now - t < windowMs);
  arr.push(now); hits.set(ip, arr);
  return arr.length > max;
}
setInterval(() => { const now = Date.now(); for (const [k, v] of hits) if (!v.some(t => now - t < 60_000)) hits.delete(k); }, 60_000).unref();

app.get('/api/health', (_, res) => res.json({status: 'ok', service: 'OGXmeet signaling'}));

app.post('/api/rooms', (req, res) => {
  if (limited(req.ip)) return res.status(429).json({error: 'Too many requests'});
  const id = randomUUID().slice(0, 8).toUpperCase();
  rooms.set(id, {createdAt: Date.now()});
  res.json({roomId: id});
});

// ICE servers for WebRTC: STUN always, TURN when configured.
//  Option A (static TURN, e.g. coturn):  TURN_URLS, TURN_USERNAME, TURN_CREDENTIAL
//  Option B (coturn shared secret):      TURN_URLS, TURN_SECRET  -> time-limited credentials
app.get('/api/ice', (_, res) => {
  const iceServers = [{urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302']}];
  const urls = (process.env.TURN_URLS || '').split(',').map(s => s.trim()).filter(Boolean);
  if (urls.length) {
    if (process.env.TURN_SECRET) {
      const username = String(Math.floor(Date.now() / 1000) + 6 * 3600);
      const credential = createHmac('sha1', process.env.TURN_SECRET).update(username).digest('base64');
      iceServers.push({urls, username, credential});
    } else if (process.env.TURN_USERNAME && process.env.TURN_CREDENTIAL) {
      iceServers.push({urls, username: process.env.TURN_USERNAME, credential: process.env.TURN_CREDENTIAL});
    }
  }
  res.set('Cache-Control', 'no-store').json({iceServers});
});

io.on('connection', socket => {
  socket.on('join-room', ({roomId, name}) => {
    if (!roomId || typeof roomId !== 'string' || socket.data.room) return;
    const room = roomId.toUpperCase().slice(0, 32);
    socket.join(room);
    const peers = [...(io.sockets.adapter.rooms.get(room) || [])].filter(id => id !== socket.id);
    socket.data.room = room; socket.data.name = String(name || 'Guest').slice(0, 40);
    socket.emit('room-peers', peers.map(id => ({id, name: io.sockets.sockets.get(id)?.data.name || 'Participant'})));
    socket.to(room).emit('peer-joined', {id: socket.id, name: socket.data.name});
    io.to(room).emit('participants-updated', getRoomParticipants(room));

    // Only relay signaling to peers inside the same room
    const sameRoom = id => io.sockets.sockets.get(id)?.data.room === room;
    socket.on('webrtc-offer', p => sameRoom(p.to) && io.to(p.to).emit('webrtc-offer', {from: socket.id, offer: p.offer, name: socket.data.name}));
    socket.on('webrtc-answer', p => sameRoom(p.to) && io.to(p.to).emit('webrtc-answer', {from: socket.id, answer: p.answer}));
    socket.on('webrtc-ice', p => sameRoom(p.to) && io.to(p.to).emit('webrtc-ice', {from: socket.id, candidate: p.candidate}));
    socket.on('chat-message', m => io.to(room).emit('chat-message', {id: socket.id, name: socket.data.name, text: String(m?.text || '').slice(0, 1000), time: Date.now()}));
    socket.on('dashboard-sync', data => socket.to(room).emit('dashboard-sync', data));
    socket.on('disconnect', () => {
  socket.to(room).emit('peer-left', {id: socket.id});

  setTimeout(() => {
    io.to(room).emit('participants-updated', getRoomParticipants(room));
  }, 100);
});
  });
});

// Serve the built frontend (single-service deployment)
if (fs.existsSync(DIST)) {
  app.use(express.static(DIST, {maxAge: '1h', index: false}));
  app.get(/^\/(?!api\/|socket\.io\/).*/, (_, res) => res.sendFile(path.join(DIST, 'index.html')));
}

const PORT = process.env.PORT || 4000;
httpServer.listen(PORT, '0.0.0.0', () => console.log(`OGXmeet listening on 0.0.0.0:${PORT} (frontend ${fs.existsSync(DIST) ? 'served' : 'not built'})`));

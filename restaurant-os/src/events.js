'use strict';
// Server-Sent Events hub: one channel per restaurant for live POS / KDS / table updates.
const channels = new Map();

function subscribe(rid, res) {
  if (!channels.has(rid)) channels.set(rid, new Set());
  channels.get(rid).add(res);
  res.on('close', () => channels.get(rid)?.delete(res));
}

function broadcast(rid, type, data = {}) {
  const set = channels.get(rid);
  if (!set) return;
  const msg = `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of set) { try { res.write(msg); } catch { /* ignore */ } }
}

setInterval(() => {
  for (const set of channels.values()) for (const res of set) { try { res.write(': ping\n\n'); } catch { /* ignore */ } }
}, 25000).unref();

module.exports = { subscribe, broadcast };

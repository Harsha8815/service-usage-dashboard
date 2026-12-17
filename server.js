const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const root = __dirname;
const source = JSON.parse(fs.readFileSync(path.join(root, 'service-usage.json'), 'utf8'));
const grouped = new Map();
let exactDuplicatesRemoved = 0, caseVariantsMerged = 0, invalidCostsExcluded = 0, missingLatencyValues = 0;
const metrics = ['requests', 'errors', 'p95_ms', 'cost_usd'];
for (const row of source) {
  const service = String(row.service || '').trim().toLowerCase();
  if (!service || !row.date) continue;
  const key = `${row.date}\0${service}`;
  const clean = { date: row.date, service, region: row.region };
  for (const field of metrics) {
    const n = row[field] == null || row[field] === '' ? null : Number(row[field]);
    clean[field] = Number.isFinite(n) && n >= 0 ? n : null;
    if (field === 'cost_usd' && n != null && n < 0) invalidCostsExcluded++;
    if (field === 'p95_ms' && clean[field] == null) missingLatencyValues++;
  }
  const old = grouped.get(key);
  if (!old) { grouped.set(key, clean); continue; }
  if (metrics.every(f => old[f] === clean[f])) { exactDuplicatesRemoved++; continue; }
  caseVariantsMerged++;
  // Requests, errors, and cost are additive. Percentiles cannot be averaged,
  // so use the maximum observed p95 as a conservative signal.
  for (const f of ['requests', 'errors', 'cost_usd']) {
    old[f] = old[f] == null && clean[f] == null ? null : (old[f] || 0) + (clean[f] || 0);
  }
  const latency = [old.p95_ms, clean.p95_ms].filter(Number.isFinite);
  old.p95_ms = latency.length ? Math.max(...latency) : null;
}
const rows = [...grouped.values()].sort((a,b) => a.date.localeCompare(b.date) || a.service.localeCompare(b.service));
for (const row of rows) for (const f of metrics) if (row[f] != null) row[f] = f === 'cost_usd' ? Math.round(row[f] * 100) / 100 : row[f];
const payload = JSON.stringify({ rows, quality: { sourceRows: source.length, rows: rows.length, exactDuplicatesRemoved, caseVariantsMerged, invalidCostsExcluded, missingLatencyValues } });

const server = http.createServer((req, res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname;
  if (pathname === '/api/usage') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end(payload);
  }
  if (pathname === '/api/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end('{"ok":true}');
  }
  if (pathname === '/' || pathname === '/index.html') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(fs.readFileSync(path.join(root, 'index.html')));
  }
  res.writeHead(404, { 'Content-Type': 'text/plain' });
  res.end('Not found');
});
server.listen(8000, '127.0.0.1', () => console.log('Service usage dashboard: http://127.0.0.1:8000'));

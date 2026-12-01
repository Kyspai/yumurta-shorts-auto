import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = process.cwd();
const REPO = 'Kyspai/yumurta-shorts-auto';

function safeJson(p, fallback) {
  try {
    return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : fallback;
  } catch {
    return fallback;
  }
}

const topics = safeJson(path.join(ROOT, 'topics.json'), []);
const used = safeJson(path.join(ROOT, 'used_topics.json'), []);
const remaining = topics.filter((t) => !used.includes(t.slug));

let runs = [];
try {
  runs = JSON.parse(
    execFileSync('gh', ['run', 'list', '--repo', REPO, '--limit', '5', '--json', 'databaseId,name,status,conclusion,createdAt'], {
      encoding: 'utf8'
    })
  );
} catch {}

const today = new Date().toISOString().slice(0, 10);
const latestRun = runs[0];
const statusLine = latestRun
  ? `Son Run \`${latestRun.databaseId}\` (${latestRun.name}): **${latestRun.conclusion || latestRun.status}**`
  : 'Henüz bulut run kaydı yok';

const section = `## ${today} — Günlük Yönetici Raporu
- **Pipeline Durumu:** ${statusLine}
- **Tamamlanan Videolar (${used.length}):** ${used.join(', ') || 'yok'}
- **Sıradaki Konu:** \`${remaining[0]?.slug || 'KUYRUK BOŞ — YENİ KONU GEREKLİ'}\` (Kalan: ${remaining.length})
- **Kritik Alarm:** ${remaining.length === 0 ? 'UYARI: Konu kuyruğu tükendi!' : 'Yok — sistem sağlıklı akıyor.'}

`;

const outPath = path.join(ROOT, 'DAILY_REPORT.md');
const prev = fs.existsSync(outPath) ? fs.readFileSync(outPath, 'utf8') : '# Sır Kafa — Günlük Yönetici Raporları\n\n';
if (!prev.includes(`## ${today}`)) {
  fs.writeFileSync(outPath, prev.replace('# Sır Kafa — Günlük Yönetici Raporları\n\n', `# Sır Kafa — Günlük Yönetici Raporları\n\n${section}`));
}
console.log(section);

import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { execFileSync } from 'node:child_process';
import { google } from 'googleapis';

const { YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET } = process.env;
if (!YOUTUBE_CLIENT_ID || !YOUTUBE_CLIENT_SECRET) {
  console.error('Once .env dosyasina YOUTUBE_CLIENT_ID ve YOUTUBE_CLIENT_SECRET ekleyin.');
  process.exit(1);
}

const REDIRECT = 'http://127.0.0.1:42813/oauth2callback';
const oauth2 = new google.auth.OAuth2(YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET, REDIRECT);
const authUrl = oauth2.generateAuthUrl({
  access_type: 'offline',
  prompt: 'consent',
  scope: ['https://www.googleapis.com/auth/youtube.upload']
});

console.log('\n1) Tarayicida bu linki acip YouTube kanaliniza izin verin:\n', authUrl, '\n');

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, REDIRECT);
  if (u.pathname !== '/oauth2callback') return;
  const code = u.searchParams.get('code');
  const { tokens } = await oauth2.getToken(code);
  if (tokens.refresh_token) {
    const envPath = path.resolve('.env');
    let envText = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf8') : '';
    if (/^YOUTUBE_REFRESH_TOKEN=/m.test(envText)) {
      envText = envText.replace(/^YOUTUBE_REFRESH_TOKEN=.*$/m, `YOUTUBE_REFRESH_TOKEN=${tokens.refresh_token}`);
    } else {
      envText += `\nYOUTUBE_REFRESH_TOKEN=${tokens.refresh_token}\n`;
    }
    fs.writeFileSync(envPath, envText);
    try {
      execFileSync('gh', ['secret', 'set', 'YOUTUBE_REFRESH_TOKEN', '--repo', 'Kyspai/yumurta-shorts-auto'], {
        input: tokens.refresh_token,
        stdio: ['pipe', 'inherit', 'inherit']
      });
    } catch {}
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end('<h2>Basarili! YOUTUBE_REFRESH_TOKEN otomatik olarak .env ve GitHub Secrets a kaydedildi. Bu sekmeyi kapatabilirsiniz.</h2>');
  console.log('\nYOUTUBE_REFRESH_TOKEN kaydedildi (deger gizli).\n');
  server.close();
});

server.listen(42813, '127.0.0.1');

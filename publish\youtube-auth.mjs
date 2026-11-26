import 'dotenv/config';
import http from 'node:http';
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
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Basarili! Terminale donup YOUTUBE_REFRESH_TOKEN degerini kopyalayabilirsiniz.');
  console.log('\n=== YOUTUBE_REFRESH_TOKEN ===\n' + tokens.refresh_token + '\n');
  server.close();
});

server.listen(42813, '127.0.0.1');

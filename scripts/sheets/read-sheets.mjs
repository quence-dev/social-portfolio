import fs from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { csvLine } from '../csv.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));

// Reuse Google's token refresh logic independently for read and write scopes.
const authClients = new Map();

async function sheetsToken(local, write) {
  const configured = process.env.GOOGLE_APPLICATION_CREDENTIALS || local.GOOGLE_APPLICATION_CREDENTIALS;
  const keyPath = configured || path.join(homedir(), '.config/social-portfolio/google-sheets.json');
  let key;
  try {
    key = JSON.parse(await fs.readFile(keyPath, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT' && !configured && !write) {
      const token = process.env.GOOGLE_SHEETS_ACCESS_TOKEN || local.GOOGLE_SHEETS_ACCESS_TOKEN;
      if (token) return token;
    }
    throw new Error(`Cannot read the service account JSON at ${keyPath}. See README.md or use --input /path/to/posts.csv.`);
  }
  if (key?.type !== 'service_account' || !key.client_email || !key.private_key) {
    throw new Error('Expected a Google service account JSON key with client_email and private_key.');
  }
  const { JWT } = await import('google-auth-library');
  let client = authClients.get(write);
  if (!client || client.email !== key.client_email || client.key !== key.private_key) {
    client = new JWT({
      email: key.client_email,
      key: key.private_key,
      scopes: ['https://www.googleapis.com/auth/spreadsheets' + (write ? '' : '.readonly')],
    });
    authClients.set(write, client);
  }
  try {
    const { token } = await client.getAccessToken();
    if (token) return token;
  } catch {
    // Google client errors can include the signed request. Keep credentials out of logs.
  }
  throw new Error('Google authentication failed. Check your service account key and network connection.');
}

export async function sheetsSettings() {
  let local = {};
  try {
    local = parseEnv(await fs.readFile(path.join(root, '.env'), 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const destination = process.env.GOOGLE_SHEETS_EDITOR_SPREADSHEET_ID || local.GOOGLE_SHEETS_EDITOR_SPREADSHEET_ID;
  return { local, destination };
}

export async function sheetsClient({ editor = false, write = false } = {}) {
  const { local, destination } = await sheetsSettings();
  if (write && (!editor || !destination)) throw new Error('Editor saves are disabled.');
  const spreadsheetId = (editor && destination) || process.env.GOOGLE_SHEETS_SPREADSHEET_ID || local.GOOGLE_SHEETS_SPREADSHEET_ID;
  if (!spreadsheetId) throw new Error('Set GOOGLE_SHEETS_SPREADSHEET_ID in .env or pass --input /path/to/posts.csv.');
  const token = await sheetsToken(local, write);

  const base = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}`;
  function request(path, body) {
    if (body && !write) throw new Error('Read-only Sheets client.');
    return fetch(base + path, {
      redirect: 'error',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(30_000),
      method: body ? 'POST' : 'GET',
      body: JSON.stringify(body),
    });
  }
  return { request, spreadsheetId, enabled: Boolean(editor && destination) };
}

export async function readSheet({ includeShoots = false, client } = {}) {
  const { request } = client ?? await sheetsClient();
  const params = new URLSearchParams();
  const tabs = ['Posts', 'People'];
  if (includeShoots) tabs.push('Content Creation - Shoots');
  for (const tab of tabs) params.append('ranges', `'${tab}'`);
  params.set('valueRenderOption', 'FORMATTED_VALUE');
  const response = await request('/values:batchGet?' + params);
  if (response.status === 403) throw new Error('Enable the Google Sheets API in the service account project and share the spreadsheet with its email as Viewer.');
  if (!response.ok) throw new Error(`Could not read the Posts tab (HTTP ${response.status}).`);
  const { valueRanges } = await response.json();
  const [posts, people, shoots] = valueRanges.map(range => range.values);
  if (!posts?.length || !people?.length) throw new Error('Posts and People must both have data.');
  return { posts, incoming: posts.map(csvLine).join('\n') + '\n', people, shoots };
}

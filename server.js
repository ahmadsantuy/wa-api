/**
 * WhatsApp Business API — resmi Meta (Cloud API)
 * =================================================
 * REST API + webhook untuk WhatsApp Business Platform.
 *
 * Endpoint Meta yang dipakai:
 *   POST https://graph.facebook.com/<VERSION>/<PHONE_NUMBER_ID>/messages
 *   GET  https://graph.facebook.com/<VERSION>/<PHONE_NUMBER_ID>
 *
 * Aturan penting Meta (jangan dilanggar):
 * - Pesan teks bebas HANYA boleh dikirim dalam 24 jam setelah pelanggan
 *   terakhir mengirim pesan (jendela layanan / session). Di luar itu
 *   WAJIB pakai template yang sudah disetujui Meta.
 * - Template butuh persetujuan Meta (biasanya < 24 jam).
 * - Jangan spam / blast ke nomor yang tidak pernah setuju menerima pesan.
 *   Akun bisa dibatasi atau diblokir Meta.
 *
 * Cara jalan: npm install && cp .env.example .env && isi .env && npm start
 * Lihat README.md untuk langkah lengkap daftar ke Meta.
 */
require('dotenv').config();
const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const GRAPH_VERSION = process.env.GRAPH_API_VERSION || 'v27.0';
const GRAPH_BASE = `https://graph.facebook.com/${GRAPH_VERSION}`;
const PHONE_NUMBER_ID = process.env.PHONE_NUMBER_ID || '';
const WHATSAPP_TOKEN = process.env.WHATSAPP_TOKEN || '';
const VERIFY_TOKEN = process.env.VERIFY_TOKEN || '';
const APP_SECRET = process.env.META_APP_SECRET || '';
const AUTO_REPLY = String(process.env.AUTO_REPLY || 'false').toLowerCase() === 'true';

// Simpan raw body untuk verifikasi signature Meta (X-Hub-Signature-256)
app.use(express.json({
  verify: (req, _res, buf) => { req.rawBody = buf; },
}));
app.use(express.urlencoded({ extended: true }));

const INBOX_FILE = path.join(__dirname, 'data', 'inbox.json');
let inbox = [];
try {
  if (fs.existsSync(INBOX_FILE)) inbox = JSON.parse(fs.readFileSync(INBOX_FILE, 'utf8'));
} catch { inbox = []; }
function saveInbox() {
  try { fs.writeFileSync(INBOX_FILE, JSON.stringify(inbox.slice(-200), null, 2)); } catch {}
}

// ---------- Helpers ----------
function isConfigured() {
  return Boolean(PHONE_NUMBER_ID && WHATSAPP_TOKEN && !PHONE_NUMBER_ID.startsWith('isi_') && !WHATSAPP_TOKEN.startsWith('isi_'));
}

function normalisePhone(to) {
  if (!to) return '';
  // Meta mau format internasional TANPA +, contoh: 6281234567890
  return String(to).replace(/[^0-9]/g, '');
}

function validatePhone(to) {
  const n = normalisePhone(to);
  if (!/^[0-9]{10,15}$/.test(n)) {
    return { ok: false, error: 'Nomor tujuan tidak valid. Pakai format internasional tanpa +, contoh: 6281234567890' };
  }
  return { ok: true, number: n };
}

async function callMeta(payload) {
  if (!isConfigured()) {
    const err = new Error('Belum dikonfigurasi: isi PHONE_NUMBER_ID dan WHATSAPP_TOKEN di file .env (lihat README.md langkah 1-4).');
    err.status = 400;
    throw err;
  }
  const url = `${GRAPH_BASE}/${PHONE_NUMBER_ID}/messages`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${WHATSAPP_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data?.error?.message || `Meta mengembalikan HTTP ${res.status}`);
    err.status = res.status;
    err.meta = data?.error || data;
    throw err;
  }
  return data;
}

function verifySignature(req) {
  // Kalau APP_SECRET kosong (tes lokal), lewati — tapi beri peringatan di log.
  if (!APP_SECRET) {
    console.warn('[webhook] META_APP_SECRET kosong — verifikasi signature dilewati. Isi di produksi!');
    return true;
  }
  const sig = req.headers['x-hub-signature-256'];
  if (!sig || !sig.startsWith('sha256=')) return false;
  const expected = 'sha256=' + crypto.createHmac('sha256', APP_SECRET).update(req.rawBody || '').digest('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
  } catch { return false; }
}

// ---------- Halaman utama: dashboard mini ----------
app.get('/', (_req, res) => {
  res.type('html').send(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>WhatsApp Business API</title><style>body{font-family:system-ui,sans-serif;max-width:640px;margin:40px auto;padding:0 16px;line-height:1.6}input,textarea,button{width:100%;padding:10px;margin:6px 0;font-size:15px}button{background:#25D366;border:0;border-radius:8px;font-weight:700;cursor:pointer}.ok{color:green}.bad{color:#c00}pre{background:#f4f4f4;padding:12px;overflow:auto}</style>
<h1>WhatsApp Business API (Meta)</h1>
<p>Status konfigurasi: <b class="${isConfigured() ? 'ok' : 'bad'}">${isConfigured() ? 'TERKONFIGURASI' : 'BELUM DIKONFIGURASI — isi .env dulu'}</b></p>
<p>Phone Number ID: <code>${PHONE_NUMBER_ID ? PHONE_NUMBER_ID.slice(0, 4) + '…' + PHONE_NUMBER_ID.slice(-4) : '(kosong)'}</code> &nbsp;|&nbsp; Graph API: <code>${GRAPH_VERSION}</code></p>
<h2>Kirim pesan teks</h2>
<form id="f"><input name="to" placeholder="Nomor tujuan, contoh: 6281234567890" required><textarea name="body" rows="3" placeholder="Isi pesan…" required></textarea><button>Kirim teks</button></form>
<pre id="out">Hasil kirim akan muncul di sini.</pre>
<h2>Endpoint</h2><pre>GET  /health
GET  /webhook?hub.mode=subscribe&hub.verify_token=...&hub.challenge=...
POST /webhook  (dari Meta)
GET  /api/inbox
POST /api/messages/send-text      {"to":"628...","body":"Halo"}
POST /api/messages/send-template  {"to":"628...","template":"hello_world","language":"en_US"}
POST /api/messages/send-image     {"to":"628...","link":"https://.../foto.jpg","caption":"..."}
POST /api/messages/send-document  {"to":"628...","link":"https://.../file.pdf","filename":"Katalog.pdf"}
POST /api/messages/mark-read      {"message_id":"wamid...."}</pre>
<p>Aturan: teks bebas hanya dalam 24 jam setelah pelanggan membalas. Di luar itu pakai template.</p>
<script>document.getElementById('f').onsubmit=async e=>{e.preventDefault();const d=Object.fromEntries(new FormData(e.target));const r=await fetch('/api/messages/send-text',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)});document.getElementById('out').textContent=JSON.stringify(await r.json(),null,2)};</script>`);
});

// ---------- Health & info ----------
app.get('/health', (_req, res) => res.json({
  ok: true,
  service: 'whatsapp-business-api',
  graph_api_version: GRAPH_VERSION,
  configured: isConfigured(),
  phone_number_id_set: Boolean(PHONE_NUMBER_ID),
  webhook_verify_token_set: Boolean(VERIFY_TOKEN),
  auto_reply: AUTO_REPLY,
}));

app.get('/api/inbox', (_req, res) => res.json({ count: inbox.length, messages: inbox.slice(-50).reverse() }));

// Cek token + nomor ke Meta (hanya baca, tidak mengirim pesan)
app.get('/api/phone-number', async (_req, res) => {
  if (!isConfigured()) return res.status(400).json({ ok: false, error: 'Belum dikonfigurasi: isi .env dulu.' });
  try {
    const r = await fetch(`${GRAPH_BASE}/${PHONE_NUMBER_ID}?fields=display_phone_number,verified_name,code_verification_status`, {
      headers: { Authorization: `Bearer ${WHATSAPP_TOKEN}` },
    });
    const data = await r.json();
    if (!r.ok) return res.status(r.status).json({ ok: false, meta_error: data?.error || data });
    res.json({ ok: true, ...data });
  } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});

// ---------- Kirim pesan ----------
app.post('/api/messages/send-text', async (req, res) => {
  const v = validatePhone(req.body?.to);
  if (!v.ok) return res.status(400).json({ ok: false, error: v.error });
  const body = String(req.body?.body || '').trim();
  if (!body) return res.status(400).json({ ok: false, error: 'body tidak boleh kosong.' });
  if (body.length > 4096) return res.status(400).json({ ok: false, error: 'Pesan teks Meta maksimal 4.096 karakter.' });
  try {
    const data = await callMeta({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: v.number,
      type: 'text',
      text: { preview_url: Boolean(req.body?.preview_url), body },
    });
    res.json({ ok: true, message_id: data.messages?.[0]?.id, meta: data });
  } catch (e) { res.status(e.status || 500).json({ ok: false, error: e.message, meta_error: e.meta }); }
});

app.post('/api/messages/send-template', async (req, res) => {
  const v = validatePhone(req.body?.to);
  if (!v.ok) return res.status(400).json({ ok: false, error: v.error });
  const template = String(req.body?.template || '').trim();
  if (!template) return res.status(400).json({ ok: false, error: 'template tidak boleh kosong. Contoh yang selalu ada: hello_world' });
  const language = String(req.body?.language || 'en_US');
  // parameters: ["Ahmad", "123"] -> komponen body {{1}}, {{2}}
  const params = Array.isArray(req.body?.parameters) ? req.body.parameters : [];
  const payload = {
    messaging_product: 'whatsapp',
    to: v.number,
    type: 'template',
    template: {
      name: template,
      language: { code: language },
      ...(params.length ? { components: [{ type: 'body', parameters: params.map(p => ({ type: 'text', text: String(p) })) }] } : {}),
    },
  };
  try {
    const data = await callMeta(payload);
    res.json({ ok: true, message_id: data.messages?.[0]?.id, meta: data });
  } catch (e) { res.status(e.status || 500).json({ ok: false, error: e.message, meta_error: e.meta }); }
});

app.post('/api/messages/send-image', async (req, res) => {
  const v = validatePhone(req.body?.to);
  if (!v.ok) return res.status(400).json({ ok: false, error: v.error });
  if (!req.body?.link) return res.status(400).json({ ok: false, error: 'link gambar (URL publik) wajib diisi.' });
  try {
    const data = await callMeta({
      messaging_product: 'whatsapp', to: v.number, type: 'image',
      image: { link: req.body.link, ...(req.body?.caption ? { caption: String(req.body.caption) } : {}) },
    });
    res.json({ ok: true, message_id: data.messages?.[0]?.id, meta: data });
  } catch (e) { res.status(e.status || 500).json({ ok: false, error: e.message, meta_error: e.meta }); }
});

app.post('/api/messages/send-document', async (req, res) => {
  const v = validatePhone(req.body?.to);
  if (!v.ok) return res.status(400).json({ ok: false, error: v.error });
  if (!req.body?.link) return res.status(400).json({ ok: false, error: 'link dokumen (URL publik) wajib diisi.' });
  try {
    const data = await callMeta({
      messaging_product: 'whatsapp', to: v.number, type: 'document',
      document: { link: req.body.link, ...(req.body?.filename ? { filename: String(req.body.filename) } : {}) },
    });
    res.json({ ok: true, message_id: data.messages?.[0]?.id, meta: data });
  } catch (e) { res.status(e.status || 500).json({ ok: false, error: e.message, meta_error: e.meta }); }
});

app.post('/api/messages/mark-read', async (req, res) => {
  if (!req.body?.message_id) return res.status(400).json({ ok: false, error: 'message_id (wamid...) wajib diisi.' });
  try {
    const data = await callMeta({
      messaging_product: 'whatsapp',
      status: 'read',
      message_id: req.body.message_id,
    });
    res.json({ ok: true, meta: data });
  } catch (e) { res.status(e.status || 500).json({ ok: false, error: e.message, meta_error: e.meta }); }
});

// ---------- Webhook Meta ----------
// GET: verifikasi dari Meta saat kamu simpan Callback URL + Verify Token.
// Meta kirim: ?hub.mode=subscribe&hub.verify_token=...&hub.challenge=...
// Jawab: HTTP 200 + isi hub.challenge mentah (text/plain, tanpa JSON).
app.get('/webhook', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];
  if (mode === 'subscribe' && token && VERIFY_TOKEN && token === VERIFY_TOKEN) {
    return res.status(200).type('text/plain').send(String(challenge));
  }
  return res.sendStatus(403);
});

// POST: pesan masuk + status pengiriman dari Meta.
// Selalu jawab 200 cepat — kalau tidak, Meta retry sampai 7 hari.
app.post('/webhook', async (req, res) => {
  if (!verifySignature(req)) return res.sendStatus(401);
  // Jawab dulu, proses setelahnya — supaya tidak timeout di sisi Meta.
  res.sendStatus(200);
  const body = req.body || {};
  try {
    for (const entry of body.entry || []) {
      for (const change of entry.changes || []) {
        const value = change.value || {};
        for (const msg of value.messages || []) {
          const item = {
            received_at: new Date().toISOString(),
            from: msg.from,
            type: msg.type,
            message_id: msg.id,
            text: msg.text?.body || null,
            raw: msg,
          };
          inbox.push(item); saveInbox();
          console.log('[webhook] pesan masuk:', JSON.stringify(item));
          // Balasan otomatis sederhana (opsional, default mati)
          if (AUTO_REPLY && msg.type === 'text' && isConfigured()) {
            const text = (msg.text?.body || '').toLowerCase();
            const reply = /halo|hai|hi|hello|pagi|siang|sore|malam/.test(text)
              ? 'Halo! Terima kasih sudah menghubungi kami. Ada yang bisa kami bantu?'
              : 'Terima kasih, pesanmu sudah kami terima. Tim kami akan segera membalas.';
            try { await callMeta({ messaging_product: 'whatsapp', to: msg.from, type: 'text', text: { body: reply } }); } catch (e) { console.error('[auto-reply] gagal:', e.message); }
          }
        }
        for (const st of value.statuses || []) {
          console.log('[webhook] status:', st.id, st.status, st.recipient_id);
        }
      }
    }
  } catch (e) { console.error('[webhook] proses gagal:', e.message); }
});

app.use((_req, res) => res.status(404).json({ ok: false, error: 'Endpoint tidak ditemukan. Lihat GET / untuk daftar endpoint.' }));

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`WhatsApp Business API jalan di http://localhost:${PORT}`);
    console.log(`Graph API: ${GRAPH_VERSION} | Terkonfigurasi: ${isConfigured() ? 'YA' : 'BELUM — isi .env dulu, lihat README.md'}`);
    console.log(`Webhook: http://localhost:${PORT}/webhook (butuh URL publik HTTPS untuk didaftarkan ke Meta)`);
  });
}

module.exports = app;

# WhatsApp Business API — Resmi Meta (Cloud API)

Server Node.js + Express untuk WhatsApp Business Platform (Cloud API) resmi Meta.
Bisa kirim pesan teks, template, gambar, dokumen, dan menerima pesan masuk lewat webhook.

> **Penting soal nomor kamu:** API ini tidak mengubah nomor WhatsApp biasa jadi API secara otomatis dari sini. Nomor harus didaftarkan lewat Meta Dashboard (langkah 1–5 di bawah) — Meta akan kirim kode OTP ke nomor itu, dan kamu yang verifikasi. Setelah nomor pindah ke Cloud API, nomor itu **tidak bisa lagi dipakai di aplikasi WhatsApp / WhatsApp Business di HP**. Kalau nomor itu nomor pribadimu yang aktif dipakai chat harian, pakai nomor lain / nomor baru khusus bisnis.

## Yang kamu butuhkan

- Akun Facebook (untuk login ke Meta for Developers)
- Nomor HP yang bisa terima SMS/telepon OTP — nomor yang mau dijadikan API
- Nama bisnis / display name, contoh: `Toko Ahmad`
- (Opsional, untuk produksi) VPS / hosting dengan domain + HTTPS, atau untuk tes: ngrok

## Langkah 1 — Buat Meta App

1. Buka https://developers.facebook.com/ → login Facebook kamu → **My Apps → Create App**
2. Pilih use case **Connect with customers through WhatsApp** → **Next**
3. Isi nama app, misal `WA API Ahmad` → **Create App**
4. Di dashboard app, buka **WhatsApp → API Setup**

## Langkah 2 — Coba dulu dengan nomor tes Meta (gratis, 5 menit)

Di **API Setup** Meta sudah sediakan nomor tes + token sementara (berlaku ~24 jam):

- Catat **Phone Number ID** dan **Temporary access token**
- Tambahkan nomor HP kamu sebagai **recipient** (nomor penerima tes)
- Klik **Send message** → pilih template `hello_world` → cek HP kamu, pesan harus masuk

Kalau ini berhasil, API-nya sudah terbukti jalan. Lanjut ke langkah 3 untuk nomor sendiri.

## Langkah 3 — Daftarkan nomor WA kamu sendiri

1. Di **API Setup → Add phone number** (atau **WhatsApp Manager → Phone numbers → Add**)
2. Isi nomor kamu (format internasional, contoh `6281234567890`), pilih verifikasi via **SMS / telepon**
3. Masukkan kode OTP yang masuk ke nomor itu
4. Isi **Display name** (nama bisnis yang tampil di chat), kategori bisnis, dan profil bisnis
5. Catat **Phone Number ID** yang baru — ini yang dipakai server, BUKAN nomor HP-nya

Catatan: Meta kadang minta **verifikasi bisnis** (dokumen usaha) sebelum nomor bisa kirim ke banyak orang / keluar dari mode tes. Untuk kirim ke nomor sendiri / sedikit penerima, biasanya bisa langsung jalan.

## Langkah 4 — Token permanen (jangan pakai token sementara untuk produksi)

Token sementara kedaluwarsa dalam ~24 jam. Buat token permanen:

1. Buka https://business.facebook.com/settings → pilih Business Portfolio kamu
2. **Users → System Users → Add** → beri nama misal `wa-api-user` → role **Admin**
3. **Add Assets → Apps → pilih app kamu** → beri akses **Manage app**
4. **Generate New Token** → pilih app kamu → centang:
   - `whatsapp_business_messaging`
   - `whatsapp_business_management`
   - `business_management`
5. Salin token itu — **hanya tampil sekali**. Simpan di `.env`, jangan dibagikan ke siapa pun dan jangan dikirim di chat.

## Langkah 5 — Buat template (wajib kalau kamu yang memulai chat)

Di luar jendela 24 jam setelah pelanggan terakhir membalas, kamu **hanya boleh kirim template** yang sudah disetujui Meta.

1. **WhatsApp Manager → Message Templates → Create Template**
2. Contoh paling gampang: pakai template bawaan `hello_world` dulu untuk tes
3. Template baru biasanya disetujui dalam < 24 jam

## Langkah 6 — Jalankan server ini

```bash
cd whatsapp-business-api
npm install
cp .env.example .env
# isi .env dengan PHONE_NUMBER_ID, WABA_ID, WHATSAPP_TOKEN, VERIFY_TOKEN
npm start
# server jalan di http://localhost:3000
```

Cek status: buka http://localhost:3000/health — `configured` harus `true`.

### Tes kirim (ganti nomor tujuan dengan nomor kamu)

```bash
# 1. Cek token + nomor (hanya baca, tidak kirim)
curl http://localhost:3000/api/phone-number

# 2. Kirim template hello_world (bisa kapan saja)
curl -X POST http://localhost:3000/api/messages/send-template \
  -H 'Content-Type: application/json' \
  -d '{"to":"6281234567890","template":"hello_world","language":"en_US"}'

# 3. Kirim teks bebas — HANYA dalam 24 jam setelah nomor tujuan membalas kamu
curl -X POST http://localhost:3000/api/messages/send-text \
  -H 'Content-Type: application/json' \
  -d '{"to":"6281234567890","body":"Halo, ini tes dari API WhatsApp Business saya."}'

# 4. Kirim gambar
curl -X POST http://localhost:3000/api/messages/send-image \
  -H 'Content-Type: application/json' \
  -d '{"to":"6281234567890","link":"https://example.com/foto.jpg","caption":"Katalog terbaru"}'
```

Ada juga dashboard mini di http://localhost:3000 — isi nomor + pesan, klik kirim.

## Langkah 7 — Webhook (supaya pesan masuk sampai ke server)

Webhook butuh URL publik HTTPS — localhost tidak bisa dijangkau Meta.

1. Deploy server ini ke VPS / Render / Railway, atau untuk tes pakai ngrok:
   ```bash
   ngrok http 3000
   # dapat URL misal https://abc123.ngrok-free.app
   ```
2. Di Meta Dashboard → **WhatsApp → Configuration → Webhook**:
   - **Callback URL:** `https://domain-kamu/webhook`
   - **Verify token:** isi SAMA PERSIS dengan `VERIFY_TOKEN` di `.env`
   - Klik **Verify and save** — Meta akan kirim `GET /webhook?hub.mode=subscribe&hub.verify_token=...&hub.challenge=...`, server menjawab challenge-nya
3. Di bawahnya, **Subscribe** field `messages` (wajib — tanpa ini tidak ada pesan masuk)
4. Kirim pesan dari HP lain ke nomor API kamu → cek `GET /api/inbox` atau log server

Server sudah memverifikasi `X-Hub-Signature-256` (HMAC-SHA256 dengan App Secret) kalau `META_APP_SECRET` diisi, dan selalu menjawab `200` cepat supaya Meta tidak retry sampai 7 hari.

## Endpoint

| Method | Endpoint | Fungsi |
|---|---|---|
| GET | `/` | Dashboard mini |
| GET | `/health` | Status konfigurasi |
| GET | `/api/phone-number` | Cek token + nomor ke Meta |
| GET | `/api/inbox` | 50 pesan masuk terakhir |
| POST | `/api/messages/send-text` | Teks bebas (jendela 24 jam) |
| POST | `/api/messages/send-template` | Template (kapan saja) |
| POST | `/api/messages/send-image` | Gambar via URL publik |
| POST | `/api/messages/send-document` | Dokumen via URL publik |
| POST | `/api/messages/mark-read` | Tandai pesan dibaca |
| GET/POST | `/webhook` | Verifikasi + terima pesan dari Meta |

Semua endpoint kirim memakai `POST https://graph.facebook.com/v27.0/<PHONE_NUMBER_ID>/messages` dengan header `Authorization: Bearer <WHATSAPP_TOKEN>`.

## Biaya

- 1.000 percakapan layanan (service conversation) gratis per bulan per nomor
- Setelah itu Meta menagih per percakapan, tergantung kategori (marketing / utility / service) dan negara tujuan
- Cek harga terbaru di Meta: WhatsApp Manager → billing, atau https://developers.facebook.com/docs/whatsapp/pricing

## Yang TIDAK bisa dilakukan API ini

- Mengubah nomor WhatsApp biasa tanpa login Meta + OTP — itu langkah manual di atas, bukan dari kode
- Mengirim pesan ke nomor yang belum pernah berinteraksi tanpa template yang disetujui
- Blast / spam — akun bisa dibatasi Meta
- Membaca chat lama dari aplikasi WhatsApp di HP — riwayat sebelum migrasi tidak ikut pindah

## File

- `server.js` — semua logika: kirim pesan, webhook, verifikasi signature
- `.env.example` — contoh konfigurasi (salin jadi `.env`)
- `package.json` — dependensi: `express`, `dotenv` (Node ≥ 18, pakai `fetch` bawaan)
- `data/inbox.json` — pesan masuk tersimpan (maks. 200 terakhir)

## Kalau gagal

| Gejala | Kemungkinan penyebab |
|---|---|
| `Belum dikonfigurasi` | `.env` belum diisi / masih berisi `isi_...` |
| Meta `190: Access token expired` | Token sementara habis — buat token permanen (Langkah 4) |
| `131030: Recipient not in allowed list` | Nomor tujuan belum ditambahkan sebagai penerima tes (mode tes) |
| `132000: Template not found / not approved` | Nama template salah / belum disetujui |
| `131047: Re-engagement message` | Di luar jendela 24 jam — pakai template, bukan teks bebas |
| Webhook `403` | `VERIFY_TOKEN` di `.env` beda dengan yang di Dashboard |
| Webhook tidak menerima pesan | Field `messages` belum di-subscribe, atau app belum Live |

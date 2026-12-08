#!/bin/bash
# Tes cepat WhatsApp Business API (lokal).
# Pakai: bash test-api.sh [nomor-tujuan-contoh-6281234567890]
# Tanpa .env yang valid, tes kirim akan gagal dengan pesan "Belum dikonfigurasi" — itu normal.
BASE="${BASE:-http://localhost:3000}"
TO="${1:-6281234567890}"
echo "== /health =="
curl -s "$BASE/health"; echo
echo "== /webhook verifikasi (token salah -> harus 403) =="
curl -s -o /dev/null -w "%{http_code}\n" "$BASE/webhook?hub.mode=subscribe&hub.verify_token=salah&hub.challenge=12345"
echo "== /webhook verifikasi (token benar, pakai VERIFY_TOKEN dari .env) =="
TOKEN=$(grep '^VERIFY_TOKEN=' .env 2>/dev/null | cut -d= -f2)
if [ -n "$TOKEN" ] && [ "$TOKEN" != "isi_verify_token_bebas_di_sini" ]; then
  curl -s "$BASE/webhook?hub.mode=subscribe&hub.verify_token=$TOKEN&hub.challenge=1158201444"; echo
else
  echo "(lewati — VERIFY_TOKEN belum diisi di .env)"
fi
echo "== POST /webhook (pesan masuk contoh, tanpa signature) =="
curl -s -o /dev/null -w "%{http_code}\n" -X POST "$BASE/webhook" -H 'Content-Type: application/json' \
  -d '{"entry":[{"changes":[{"value":{"messages":[{"from":"6281234567890","id":"wamid.test123","type":"text","text":{"body":"Halo tes"}}]}}]}]}'
echo "== GET /api/inbox =="
curl -s "$BASE/api/inbox"; echo
echo "== POST send-text (tanpa konfigurasi -> harus 400 Belum dikonfigurasi) =="
curl -s -X POST "$BASE/api/messages/send-text" -H 'Content-Type: application/json' \
  -d "{\"to\":\"$TO\",\"body\":\"Halo tes\"}"; echo

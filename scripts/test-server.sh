#!/usr/bin/env bash
# Starts a production server on port 3200 with a fresh, seeded test database.
# Needs TEST_DATABASE_URL: a throw-away Postgres database (for example a Neon branch). Business data is wiped by the seed on every run.
set -e
cd "$(dirname "$0")/.."
: "${TEST_DATABASE_URL:?Set TEST_DATABASE_URL to a throw-away Postgres database}"
export DATABASE_URL="$TEST_DATABASE_URL"
export DIRECT_URL="${TEST_DIRECT_URL:-$TEST_DATABASE_URL}"
npx prisma migrate deploy
CONFIRM_SEED=yes npx tsx prisma/seed.ts
RAZORPAY_KEY_ID=rzp_test_mock RAZORPAY_KEY_SECRET=mock_secret_for_tests RAZORPAY_WEBHOOK_SECRET=mock_webhook_secret RAZORPAY_API_BASE=http://localhost:3201 EMAIL_MODE=outbox APP_URL=http://localhost:3200 INSECURE_COOKIES=1 exec npx next start -p 3200

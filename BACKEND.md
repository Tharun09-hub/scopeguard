# Backend staging implementation

This is a code-only first phase, not an active deployment. Existing public demo remains unchanged.

- Apply the SQL migration to a new Supabase project after creating an account and enabling email authentication.
- It stores one JSON workspace per authenticated owner with row-level security. It is NOT multi-member team support.
- Deploy analyze-scope as a Supabase Edge Function. Set APP_ORIGIN to the exact frontend origin, GEMINI_API_KEY as a secret, and GEMINI_MODEL to an available Gemini model.
- The function verifies the caller, loads that caller's saved scope, reserves one of ten daily analysis calls, and rejects fabricated evidence. Always require review. Do not use confidential contracts until provider data-processing terms and security have been reviewed.
- The current frontend still uses browser demo storage. A later integration must add login, authenticated cloud reads/writes with conflict control, account deletion, a clear demo/live switch, and calls to the function. No keys belong in source.
- Before release, run two-account isolation tests, enforce upload storage limits, verify AI quota behaviour, and implement signed approval links and test-mode payments.
- No payment or hosting plan is enabled here.

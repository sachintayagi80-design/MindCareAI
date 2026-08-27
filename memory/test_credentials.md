# MindCareAI Test Credentials

## Demo User (regular, has 14 days seeded check-ins + 2 safety events)
- Email: demo@mindcare.ai
- Password: Demo@123
- Role: user (onboarded)

## Admin / Guardian (env-var allowlist: GUARDIAN_ALLOWLIST)
- Email: admin@mindcare.ai
- Password: Admin@123
- Role: guardian (can access /guardian admin table)

## Auth Endpoints
- POST /api/auth/register  {email, password, name?}
- POST /api/auth/login     {email, password}  -> {token, user}
- GET  /api/auth/me        (Bearer token required)

## Notes
- JWT token stored in localStorage as `mc_token`. Frontend attaches `Authorization: Bearer <token>`.
- Guardian gating: user.email in GUARDIAN_ALLOWLIST (env var) → is_guardian true → /guardian visible.

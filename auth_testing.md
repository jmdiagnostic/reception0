# Auth-Gated App Testing Playbook (JM Diagnostic Centre)

## Overview
Emergent-managed Google Auth guards **finance-only** endpoints/pages:
- Backend endpoints (require `session_token` cookie OR `Authorization: Bearer <token>`):
  - `GET /api/reports/rc`
  - `GET /api/reports/payment-alerts`
  - `GET /api/dashboard/finance` (revenue+collection+rc totals)
- Frontend routes protected: `/rc-report`, `/alerts`, and the Revenue/Collection card on `/` dashboard.
- Other endpoints (visits, tests, doctors, reminders, ANC, import) remain **open access**.

Allowed finance viewers (whitelist): `drprashant@jmdiagnostic.org` (case-insensitive).

## Step 1 — Create Test User & Session
```
mongosh --eval "
use('test_database');
var userId = 'user_' + Math.random().toString(36).slice(2,14);
var sessionToken = 'test_session_' + Date.now();
db.users.insertOne({
  user_id: userId,
  email: 'drprashant@jmdiagnostic.org',
  name: 'Dr Prashant Shinde',
  picture: 'https://via.placeholder.com/150',
  created_at: new Date()
});
db.user_sessions.insertOne({
  user_id: userId,
  session_token: sessionToken,
  expires_at: new Date(Date.now() + 7*24*60*60*1000),
  created_at: new Date()
});
print('Session token: ' + sessionToken);
"
```

## Step 2 — Test Backend
```
# Should return user data
curl -X GET "$API/api/auth/me" -H "Authorization: Bearer <TOKEN>"

# Finance dashboard — should succeed for whitelisted email
curl -X GET "$API/api/dashboard/finance" -H "Authorization: Bearer <TOKEN>"

# RC report — should succeed
curl -X GET "$API/api/reports/rc?month=2026-07" -H "Authorization: Bearer <TOKEN>"

# Unauthenticated call — should return 401
curl -X GET "$API/api/dashboard/finance"
```

## Step 3 — Browser Testing
Add cookie + navigate.
```
await page.context.add_cookies([{
    "name": "session_token",
    "value": "<TOKEN>",
    "domain": "db-from-sheet.preview.emergentagent.com",
    "path": "/",
    "httpOnly": True,
    "secure": True,
    "sameSite": "None"
}]);
await page.goto("$API")
# Expect Revenue card visible, /rc-report and /alerts accessible
```

## Non-whitelist rejection
If a Google login yields an email not in the whitelist, backend still creates the user but finance endpoints return 403.

## Cleanup
```
mongosh --eval "
use('test_database');
db.users.deleteMany({email: /drprashant/});
db.user_sessions.deleteMany({session_token: /test_session/});
"
```

## Checklist
- [ ] `/api/auth/me` returns 401 when no cookie/header.
- [ ] After AuthCallback processes `#session_id=…`, cookie `session_token` set (httpOnly, Secure, SameSite=None) and user redirected to `/`.
- [ ] Whitelisted email sees Revenue card + can visit /rc-report and /alerts.
- [ ] Non-whitelisted logged-in user sees "Finance access restricted" placeholder and 403 on finance endpoints.
- [ ] Logout clears cookie and hides finance UI.

## Success Indicators
- ✅ 200 on `/api/auth/me` after login
- ✅ 200 on `/api/dashboard/finance` for whitelisted email
- ✅ 403 for non-whitelisted email
- ✅ 401 when unauthenticated

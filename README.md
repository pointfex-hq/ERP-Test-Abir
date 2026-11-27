# Pointfex Internal ERP — Phase 1 (People, Access, Audit & Theme)

Internal company ERP foundation for **Pointfex**, built with NestJS, Prisma ORM, Supabase PostgreSQL, and React + TypeScript + Tailwind CSS.

## Technology Stack

- **Frontend**: React, TypeScript, Vite, Tailwind CSS (`class` dark mode + CSS tokens), Lucide React, Axios, React Router
- **Backend**: NestJS, Node.js, TypeScript, Prisma ORM, Passport.js (`passport-jwt`), JWT, `bcrypt`, `class-validator`, `class-transformer`
- **Database**: PostgreSQL (hosted on Supabase)

## Project Structure

```text
erp/
├── .env.example        # Sample environment variables (no secrets)
├── backend/            # NestJS API + Prisma schema, migrations, and seed
│   ├── prisma/
│   │   ├── schema.prisma
│   │   ├── migrations/
│   │   └── seed.ts
│   └── src/
│       ├── audit-logs/ # Append-only audit trail + server-side search/filters
│       ├── auth/       # Login, logout, password change/recovery, JWT strategy
│       ├── common/     # Permissions, guards, decorators, request context, filters
│       ├── config/     # Environment validation
│       ├── prisma/     # Global PrismaService
│       ├── roles/      # Role CRUD + protected CEO role safeguards
│       └── users/      # User CRUD, role/status updates, protected CEO enforcement
└── frontend/           # React + Vite + Tailwind SPA
```

## Database Models & Migrations

1. `roles` (`id`, `name`, `description`, `is_protected`, `created_at`, `updated_at`)
2. `users` (`id`, `full_name`, `email`, `password`, `phone`, `profile_picture`, `role_id`, `status`, `is_protected`, `created_at`, `updated_at`)
3. `audit_logs` (`id`, `user_id`, `user_name`, `user_email`, `user_role`, `module`, `action`, `entity_type`, `entity_id`, `description`, `old_values`, `new_values`, `ip_address`, `user_agent`, `created_at`)

Migrations:
- `20261127064758_init` — initial `roles` and `users` tables, indexes, and constraints
- `20261127080524_audit_logs_preferences_protection` — `audit_logs`, `is_protected` columns, append-only `audit_logs` trigger, and PostgreSQL triggers protecting immutable CEO account/role attributes
- `20261127082000_fix_audit_log_fk_set_null` — allows FK `ON DELETE SET NULL` cascade on `audit_logs.user_id` during user deletion while preserving immutability
- `20261127083000_drop_user_preferences` — removes the unused `user_preferences` table; theme defaults to `SYSTEM` preference

## Setup Instructions

### 1. Environment Variables

Copy `.env.example` values into `backend/.env` and `frontend/.env`:

- `DATABASE_URL` & `DIRECT_URL` (URL-encode special characters like `@` as `%40` in passwords)
- `JWT_SECRET` & `JWT_EXPIRES_IN`
- `SEED_CEO_NAME`, `SEED_CEO_EMAIL`, `SEED_CEO_PASSWORD`
- `VITE_API_BASE_URL`

### 2. Backend Setup

```bash
cd backend
npm install
npx prisma generate
npx prisma migrate deploy
npm run prisma:seed
npm run start:dev
```

The backend API runs at `http://localhost:3000/api`.

### 3. Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

The frontend app runs at `http://localhost:5173`.

## Security, Audit Logging & CEO Protection

- **Audit Logging**: Recorded server-side in UTC (`audit_logs`) and displayed in `Asia/Dhaka` timezone on the **Audit Logs** page. Actor snapshots (`user_name`, `user_email`, `user_role`) preserve history even if a user is deleted. Sensitive fields (`password`, `token`, `secret`, `hash`, `jwt`) are automatically stripped, and a PostgreSQL trigger prevents `UPDATE` or `DELETE` on `audit_logs`.
- **Theme System**: Defaults to `SYSTEM` OS preference with a Light / Dark / System toggle in the application header.
- **Strict CEO Protection**: Enforced in both NestJS services and PostgreSQL triggers via `users.is_protected` and `roles.is_protected`. Permitted personal fields (`fullName`, `phone`, `profilePicture`) can be updated by the CEO, while `email`, `password` (via normal settings), `roleId`, `status`, `isProtected`, and deletion are rejected (`403 Forbidden`) and logged as `SECURITY:PROTECTED_ACTION_BLOCKED`.

### Out-of-Band Emergency Recovery (Protected CEO Account)

There is intentionally **no HTTP/UI bypass endpoint** to reset protected CEO credentials. For legitimate emergency account recovery by a database administrator with direct Supabase SQL access:

1. Generate a new bcrypt hash locally:
   ```bash
   node -e "const b=require('bcrypt'); b.hash('NEW_STRONG_PASSWORD', 12).then(console.log)"
   ```
2. Run a single transaction on Supabase PostgreSQL with the transaction-scoped recovery flag enabled:
   ```sql
   BEGIN;
   SET LOCAL erp.emergency_recovery = 'true';
   UPDATE "users"
   SET "password" = '<BCRYPT_HASH>'
   WHERE "is_protected" = true;
   COMMIT;
   ```
3. Immediately rotate compromised sessions/secrets (`JWT_SECRET`) if applicable and verify login.

## Testing & Verification

```bash
# Backend unit & guard tests
cd backend && npm test

# Backend production build
cd backend && npm run build

# Frontend typecheck & production build
cd frontend && npm run build
```

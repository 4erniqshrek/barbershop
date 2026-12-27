# Barber shop platform

## Architecture

One Next.js app (App Router, TypeScript, Tailwind). Pages and the REST API deploy together on Vercel.

    Browser -> Next.js pages -> API routes -> services (src/server) -> Prisma -> PostgreSQL
                                                   |-> Resend (email)

- Frontend code never touches the database; it calls the API.
- Booking rules live in `src/server/booking`, free of framework code so they can be tested.
- PostgreSQL rejects overlapping bookings itself (exclusion constraint).
- Times are stored in UTC and shown in the shop's time zone.

## Target folder structure

Folders marked (later) do not exist yet.

    src/server/booking/handlers.ts          REST handlers
    src/server/booking/prismaRepository.ts  database queries

    prisma/              schema, migrations, seed
    src/server/booking/  availability and booking rules
    src/server/auth/     (later) admin sessions, password hashing
    src/server/email/    (later) templates and sending
    src/app/(site)/      (later) public pages
    src/app/admin/       (later) dashboard
    src/app/api/         REST endpoints
    src/components/      (later) shared UI
    tests/               automated tests

## Checklist

- [x] Phase 1: database schema, migration, seed data, availability and cancellation rules, double-booking protection
- [x] Phase 2: Next.js setup, booking API, validation, rate limiting (Prisma and Next.js parts are verified by CI)
- [x] Phase 3: Bulgarian and English pages, 6-step booking flow (photos still to add)
- [x] Phase 4: admin login, appointments, walk-ins, time off, services (barber, settings and customer screens still to do)
- [ ] Phase 5: emails, reminders, cancel and reschedule links
- [ ] Phase 6: SEO, legal pages, API tests, deployment guide, optional Stripe

## Run what exists now

Needs Node 22+ and PostgreSQL 16.

    npm install
    cp .env.example .env        # then edit DATABASE_URL
    set -a; . ./.env; set +a    # load it into the shell (macOS, Linux, Git Bash)
    npm test
    npm run db:migrate
    npm run db:seed
    npm run test:db
    npx prisma generate
    npm run test:integration    # adds one test booking to the database
    npm run dev                 # http://localhost:3000

Shop details are in `src/content/shop.ts`, page wording in `src/content/i18n.ts`.

## Admin

Set `SESSION_SECRET` in `.env` (or your host's settings), then create your account once:

    ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='a long password' npm run admin:create

Sign in at `/bg/admin` or `/en/admin`.

## API

| Method | Path | Purpose |
|---|---|---|
| GET | /api/services | Active services and currency |
| GET | /api/barbers | Active barbers |
| GET | /api/availability?serviceId=&barberId=&date=YYYY-MM-DD | Free start times (UTC) |
| POST | /api/bookings | Create a booking (JSON: serviceId, barberId, startsAt, firstName, lastName, phone, email, notes) |

Limits: 5 booking attempts per 10 minutes per address (counted per server instance),
and 3 upcoming bookings per email.

## Put it on GitHub

1. On github.com create a new repository. Leave it empty (no README, licence or .gitignore).
2. Unzip the project, open a terminal in the `barbershop` folder and run:

       git remote add origin https://github.com/YOUR-USERNAME/barbershop.git
       git push -u origin main

GitHub then runs the tests on every push (Actions tab).

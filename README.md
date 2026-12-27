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

    prisma/              schema, migrations, seed
    src/server/booking/  availability and booking rules
    src/server/auth/     (later) admin sessions, password hashing
    src/server/email/    (later) templates and sending
    src/app/(site)/      (later) public pages
    src/app/admin/       (later) dashboard
    src/app/api/         (later) REST endpoints
    src/components/      (later) shared UI
    tests/               automated tests

## Checklist

- [x] Phase 1: database schema, migration, seed data, availability and cancellation rules, double-booking protection
- [ ] Phase 2: Next.js setup, booking API, validation, rate limiting
- [ ] Phase 3: public pages and 6-step booking flow
- [ ] Phase 4: admin login and dashboard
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

## Put it on GitHub

1. On github.com create a new repository. Leave it empty (no README, licence or .gitignore).
2. Unzip the project, open a terminal in the `barbershop` folder and run:

       git remote add origin https://github.com/YOUR-USERNAME/barbershop.git
       git push -u origin main

GitHub then runs the tests on every push (Actions tab).

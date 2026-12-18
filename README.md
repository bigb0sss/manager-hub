# Manager Hub

A local-first platform for running your team: profiles, 1:1s, goals, wins/feedback, 9-box performance reviews, promotion checklists, and a work tracker.

Everything is stored on your machine in `data/manager.db` (SQLite). The only dependency is Express; the database comes built into Node.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dashboard-dark.png">
  <img src="docs/screenshots/dashboard.png" alt="Manager Hub dashboard">
</picture>

## Screenshots

<table>
  <tr>
    <td width="50%" valign="top">
      <a href="docs/screenshots/team-kpis.png"><img src="docs/screenshots/team-kpis.png" alt="Team KPI tiles and charts"></a>
      <br><b>Team KPIs</b>: mood, wins, 1:1 cadence, recognition and goal health
    </td>
    <td width="50%" valign="top">
      <a href="docs/screenshots/one-on-ones.png"><img src="docs/screenshots/one-on-ones.png" alt="1:1 page with agenda, action items and history"></a>
      <br><b>1:1s</b>: shared agenda, action items, mood and private notes
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <a href="docs/screenshots/reviews.png"><img src="docs/screenshots/reviews.png" alt="9-box grid with review progress"></a>
      <br><b>9-box reviews</b>: drag-and-drop placement and review stage tracking
    </td>
    <td width="50%" valign="top">
      <a href="docs/screenshots/promotion.png"><img src="docs/screenshots/promotion.png" alt="Promotion readiness by category"></a>
      <br><b>Promotions</b>: readiness by category and a promo packet generator
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <a href="docs/screenshots/profile.png"><img src="docs/screenshots/profile.png" alt="Team member profile"></a>
      <br><b>Profiles</b>: career plans, working-style ratings and retention
    </td>
    <td width="50%" valign="top">
      <a href="docs/screenshots/work.png"><img src="docs/screenshots/work.png" alt="Kanban board with team capacity"></a>
      <br><b>Work tracker</b>: kanban board with capacity per person
    </td>
  </tr>
</table>

<details>
<summary><b>What your report sees</b> (the share page, where they can add topics and tick off their own action items)</summary>
<br>
<img src="docs/screenshots/share-page.png" alt="Share page with agenda, action items and goals">
</details>

<sub>All screenshots use the fictional demo team from <code>npm run demo:seed</code>.</sub>

## Quick start

```bash
npm install
npm start            # http://localhost:3000
```

1. Open http://localhost:3000 **on this computer** and create a password. For safety, first-time setup is refused over ngrok.
2. **Level framework:** review the starter Offensive Security ladder (OS1–OS4) and adjust it to your company's. The "Paste list" button accepts `Category: expectation` lines.
3. **Team:** add your direct reports.
4. For promotion candidates, open the **Promotion** tab and set the target level (e.g. L4 Senior).

Requires Node 22.13+. Use `npm run dev` to auto-restart on code changes.

## Running with Docker

```bash
docker compose up -d --build     # http://localhost:3000
docker compose logs -f           # view logs
docker compose down              # stop (data is kept)
```

- The port is published on `127.0.0.1:3000` only, so the app is not reachable from your network.
- Data lives in `./data` and backups in `./backups` on your Mac (bind-mounted), so rebuilding or removing the container never loses data.
- After changing code, rebuild with `docker compose up -d --build`.
- The container uses UTC unless you set your time zone in `.env`, e.g. `TZ=Europe/London`, then run `docker compose up -d`. Otherwise "today" changes at midnight UTC.
- Maintenance commands run inside the container:
  ```bash
  docker compose exec app npm run backup           # -> ./backups
  docker compose exec app npm run reset-password
  ```
- ngrok runs on your Mac, not in the container: run `npm run share`. The app detects the tunnel through `host.docker.internal:4040`. Avoid plain `ngrok http 3000`: its inspector records passwords and share links (add `--inspect=false` if you must).

## Demo data (for QA)

```bash
npm run demo:seed       # or: docker compose exec app npm run demo:seed
npm run demo:remove     # deletes everything the seed created; your real data is untouched
```

Adds three fictional teammates marked "(demo)": Maya (strong Senior candidate), Jordan (early Senior candidate, medium flight risk) and Sam (new hire, high flight risk, not yet placed on the 9-box), plus 1:1 history, goals, wins, a review cycle, promo checklists, work items and a share link for Maya.

## Career frameworks

New installs start with the Offensive Security ladder (OS1 Engineer → OS2 Senior → OS3 Lead → OS4 Principal), defined in `server/frameworks.js`. Each level's expectations are its promotion checklist, grouped into Technical depth, Execution & delivery, Reporting & communication, Leadership & influence, Impact & risk reduction, and Ethics & operational safety. To add a framework to an existing database (existing levels and checklists are untouched; titles that already exist are skipped):

```bash
npm run framework -- offsec      # in Docker: docker compose exec app npm run framework -- offsec
```

Everything stays editable on the Level framework page.

## Modules

| Module | What it does |
|---|---|
| Dashboard | **Scorecard** (1:1 cadence, goals, team capacity, wins, goal health, operating risks, review cycle), **Start here** (the three people who most need you, why, and a next step), a card per person for teams of up to 6, and a **Team signals** table. Flags overdue 1:1s and actions, low mood, flight risk, overload, blocked work, goals off track, recognition gaps, promotion dates and expiring certificates, plus upcoming birthdays, work anniversaries and review deadlines. **Insights** opens the KPI charts (4/12/26-week range), each with hover tooltips and a table view |
| Team / profiles | Level, tenure, time at level, 10 working-style competencies rated 1–5 (click the dots), working preferences, career aspirations, skills, personal context, flight risk (private) |
| 1:1s | Running agenda (you **and** your report can add topics), action items with owners and due dates, templates (weekly, career, performance, onboarding, skip-level), mood tracking, shared vs 🔒 private notes |
| Goals | Team and individual goals, individual goals linked to team goals, delivery vs development, periods, check-ins with history |
| Wins & feedback | Running brag doc per person: wins, praise, constructive, peer and stakeholder feedback, and public recognition tracking |
| Performance (9-box) | Review cycles, drag-and-drop 9-box, stage tracking (self-review → delivered), rubric, suggested action per box, evidence pulled from the wins log, rating history per person |
| Promotions | Checklist per target level (Not started / Developing / Demonstrating plus evidence), readiness % per category, **promo packet generator** (Markdown) |
| Certificates | Per-person certifications (earned / in progress / planned / expired), credential ID and verify link, cost; dashboard warns 60 days before expiry |
| Work | Kanban board, effort-based capacity view, promo-relevant ⭐ items that feed the packet |
| Settings | ngrok status, share links, password change, JSON export, audit log |

## Sharing over HTTPS with ngrok

```bash
brew install ngrok/ngrok/ngrok
ngrok config add-authtoken <token>      # free account at ngrok.com

npm start          # terminal 1
npm run share      # terminal 2: prints the https URL
```

- The app detects the tunnel automatically, so share links on profiles and in Settings switch to the HTTPS URL.
- For a stable URL, claim a free static domain in the ngrok dashboard and run `NGROK_DOMAIN=your-name.ngrok-free.app npm run share`.
- Stop sharing with Ctrl+C.
- Every active share link becomes reachable as soon as the tunnel starts. Review them under Settings & sharing first.

**Share links** (`/s/<token>`, one per person, created from their Overview tab) give a report a read-only page with:
- open agenda topics (they can add topics)
- their action items (they can tick off their own)
- shared 1:1 notes and shared goals
- optionally, promotion checklist status

They **never** include private notes, private topics, flight risk, 9-box ratings, the wins log, or evidence notes. You can revoke or regenerate a link at any time. Revoking also switches promotion sharing off.

## Security notes

- The server binds to `127.0.0.1` only. ngrok is the only way in from outside.
- Password hashed with scrypt; HttpOnly, SameSite=Strict session cookies (Secure over HTTPS); login rate limiting (5 failures per IPv4 address or IPv6 /64, and 30 across all remote sign-ins, per 15 minutes; sign-in on this computer is never blocked by remote failures); cross-origin write blocking; strict CSP.
- Changes to people, ratings, promotion status and review cycles are recorded in an audit log.
- Forgot your password? Run `npm run reset-password`, then set a new one at http://localhost:3000.
- ⚠️ Check your company's policy on keeping performance data outside official HR systems.

## Backups

- `npm run backup`: consistent SQLite snapshot written to `backups/`
- Settings → **Download JSON export**

## Project layout

```
server/   index.js (app + routes), db.js (schema + starter levels), auth.js, crud.js, dashboard.js, share.js
public/   index.html (manager app), share.html (report page), css/app.css, js/app.js (router), js/lib.js, js/views/*.js
scripts/  share.js (ngrok), backup.js, reset-password.js
```

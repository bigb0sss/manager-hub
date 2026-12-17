#!/usr/bin/env node
'use strict';
/*
 * Demo data for QA.
 *   npm run demo:seed     add 3 fictional teammates with realistic history
 *   npm run demo:remove   delete everything the seed created
 * Demo people use @demo.example emails; created ids are tracked in settings so removal is exact.
 */
const { db, tx, getSetting, setSetting } = require('../server/db');

const KEY = 'demo_seed';
const z = (n) => String(n).padStart(2, '0');
const fmt = (d) => `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
const day = (offset) => { const d = new Date(); d.setDate(d.getDate() + offset); return fmt(d); };
const quarter = (() => { const d = new Date(); return `${d.getFullYear()}-Q${Math.floor(d.getMonth() / 3) + 1}`; })();

function remove() {
  const saved = getSetting(KEY);
  if (!saved) { console.log('No demo data found.'); return; }
  const ids = JSON.parse(saved);
  tx(() => {
    for (const id of ids.people) db.prepare('DELETE FROM people WHERE id = ?').run(id); // cascades
    for (const id of ids.goals) db.prepare('DELETE FROM goals WHERE id = ?').run(id);
    for (const id of ids.work) db.prepare('DELETE FROM work_items WHERE id = ?').run(id);
    for (const id of ids.cycles) db.prepare('DELETE FROM review_cycles WHERE id = ?').run(id);
    db.prepare('DELETE FROM settings WHERE key = ?').run(KEY);
  });
  console.log('Demo data removed.');
}

function seed() {
  if (getSetting(KEY)) { console.log('Demo data already present. Run "npm run demo:remove" first to reset it.'); return; }
  const level = (name) => (db.prepare('SELECT id FROM levels WHERE name = ?').get(name) || {}).id ?? null;
  const L3 = level('OS1'); // current level: Offensive Security Engineer
  const L4 = level('OS2'); // promotion target: Senior Offensive Security Engineer
  const ids = { people: [], goals: [], work: [], cycles: [] };

  const ins = (table, row) => {
    const cols = Object.keys(row);
    const r = db.prepare(`INSERT INTO ${table} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`).run(...cols.map((c) => row[c]));
    return Number(r.lastInsertRowid);
  };

  tx(() => {
    // ---------- People ----------
    const maya = ins('people', {
      name: 'Maya Chen (demo)', title: 'Offensive Security Engineer', level_id: L3, email: 'maya@demo.example',
      location: 'Seattle, WA', timezone: 'America/Los_Angeles', start_date: day(-3 * 365 + 6), level_start_date: day(-20 * 30),
      birthday: `1994-${day(9).slice(5)}`, one_on_one_cadence_days: 7,
      feedback_pref: 'Direct and specific, in private first. Likes written follow-ups.',
      comm_pref: 'Async-first; deep-work mornings, meetings after 1pm.',
      aspirations: 'Senior Engineer within the next cycle; long-term interested in tech lead role.',
      interests: 'Distributed systems, performance work, mentoring interns.',
      skills: 'Strong: backend (Go), debugging, incident response\nGrowing: stakeholder communication, design docs at cross-team scope',
      personal_notes: 'Training for a half marathon in spring.',
      target_level_id: L4, target_promo_date: day(75),
      sponsor_notes: 'Staff eng Priya (payments) has offered to support; PM Daniel can speak to the billing migration.',
      flight_risk: 'low', flight_risk_reason: 'Engaged; motivated by promo path. Keep momentum.',
    });
    const jordan = ins('people', {
      name: 'Jordan Patel (demo)', title: 'Offensive Security Engineer', level_id: L3, email: 'jordan@demo.example',
      location: 'Austin, TX', timezone: 'America/Chicago', start_date: day(-2 * 365 - 40), level_start_date: day(-14 * 30),
      one_on_one_cadence_days: 14,
      feedback_pref: 'Prefers verbal feedback with examples; gets anxious with surprises.',
      comm_pref: 'Likes quick Slack huddles over long docs.',
      aspirations: 'Wants Senior but unsure about the leadership expectations.',
      interests: 'Frontend architecture, developer tooling, accessibility.',
      skills: 'Strong: React, UI performance, tooling\nGrowing: estimation, leading projects, writing design docs',
      target_level_id: L4, target_promo_date: day(200),
      sponsor_notes: 'Needs a project to lead end-to-end before next cycle.',
      flight_risk: 'medium', flight_risk_reason: 'Mentioned recruiter outreach twice. Wants clearer growth path. Plan: give design-system migration lead role.',
    });
    const sam = ins('people', {
      name: 'Sam Okafor (demo)', title: 'Offensive Security Engineer', level_id: L3, email: 'sam@demo.example',
      location: 'Remote (Toronto)', timezone: 'America/Toronto', start_date: day(-8 * 30), level_start_date: day(-8 * 30),
      birthday: `1998-${day(40).slice(5)}`, one_on_one_cadence_days: 7,
      feedback_pref: 'Not sure yet, still learning. Seems to appreciate encouragement in public.',
      comm_pref: 'Asks questions in DMs rather than in channels.',
      aspirations: 'Become a strong full-stack engineer; exploring SRE.',
      interests: 'Observability, Kubernetes, home lab.',
      skills: 'Strong: Python, infra scripting\nGrowing: codebase knowledge, asking for help earlier',
      flight_risk: 'high', flight_risk_reason: 'Low mood last two 1:1s; feeling isolated as only remote member. Plan: pair weekly with Maya, team offsite invite.',
    });
    ids.people.push(maya, jordan, sam);

    // ---------- 1:1s, topics, action items ----------
    const oneOnOne = (pid, offset, mood, shared, priv, template = 'weekly') =>
      ins('one_on_ones', { person_id: pid, date: day(offset), template, mood, shared_notes: shared, private_notes: priv });

    oneOnOne(maya, -35, 4, 'Wins: billing migration phase 1 shipped.\nBlockers: none.\nPriorities: phase 2 design doc.', 'Very confident; ready for more scope.');
    oneOnOne(maya, -28, 4, 'Discussed promo timeline and the Senior checklist. Gaps: cross-team communication, design doc adoption.', 'Raised promo themselves. Good sign.', 'career');
    oneOnOne(maya, -21, 5, 'Wins: led incident response for checkout outage.\nPriorities: post-mortem follow-ups.', '');
    oneOnOne(maya, -14, 4, 'Design doc for phase 2 in review with payments team.', '');
    const mayaLast = oneOnOne(maya, -6, 4, 'Wins: design doc approved by 2 teams.\nNext: kick off phase 2 with Priya.', 'Consider asking her to run sprint planning next month.');

    oneOnOne(jordan, -40, 3, 'Priorities: finish component library audit.', 'Seemed stressed about deadlines.');
    oneOnOne(jordan, -26, 3, 'Career chat: what Senior looks like here. Agreed to find a project to lead.', 'Mentioned recruiter outreach.', 'career');
    oneOnOne(jordan, -20, 4, 'Agreed Jordan will lead design-system migration. Draft plan by end of month.', ''); // -> overdue (14d cadence)

    oneOnOne(sam, -24, 3, 'Onboarding: comfortable with deploy pipeline. Want more context on billing domain.', '', 'onboarding');
    oneOnOne(sam, -17, 2, 'Blockers: waiting on reviews for 3 days.', 'Feels isolated as only remote person. Follow up.');
    oneOnOne(sam, -9, 2, 'Discussed review turnaround; I will set up a review rotation.', 'Still low energy. Escalate support: pairing + offsite.');

    const topic = (pid, text, by = 'me', priv = 0, discussedIn = null) =>
      ins('topics', { person_id: pid, text, added_by: by, private: priv, discussed: discussedIn ? 1 : 0, one_on_one_id: discussedIn });
    topic(maya, 'Phase 2 milestones and who to involve', 'me', 0, mayaLast);
    topic(maya, 'Who should present the migration at the eng all-hands?');
    topic(maya, 'Can I mentor the new intern next quarter?', 'them');
    topic(jordan, 'Design-system migration plan review');
    topic(jordan, 'Comp / market questions', 'me', 1);
    topic(sam, 'Pairing schedule with Maya');
    topic(sam, 'How on-call works for remote folks', 'them');

    const action = (pid, text, owner, due, done = 0) =>
      ins('action_items', { person_id: pid, text, owner, due_date: due, done, done_at: done ? day(-3) : null });
    action(maya, 'Share phase 2 design doc with SRE', 'them', day(3));
    action(maya, 'Intro Maya to Priya for promo sponsorship', 'me', day(-10), 1);
    action(maya, 'Draft all-hands presentation outline', 'them', day(10));
    action(jordan, 'Write migration plan draft', 'them', day(-4)); // overdue
    action(jordan, 'Find a staff-eng reviewer for Jordan\'s plan', 'me', day(2));
    action(sam, 'Set up code review rotation', 'me', day(-2)); // overdue, mine
    action(sam, 'Read billing architecture doc', 'them', day(-5), 1);
    action(sam, 'Join team offsite planning channel', 'them', day(5));

    // ---------- Goals ----------
    const goal = (row) => { const id = ins('goals', { period: quarter, shared: 1, ...row }); ids.goals.push(id); return id; };
    const g1 = goal({ title: 'Ship billing platform v2', description: 'KR1: Migrate 100% of invoices\nKR2: Zero P1 incidents during cutover', status: 'on_track', progress: 60, due_date: day(50) });
    const g2 = goal({ title: 'Improve developer velocity', description: 'KR1: CI time under 10 min\nKR2: Review turnaround under 24h', status: 'at_risk', progress: 35, due_date: day(50) });
    const mg = goal({ person_id: maya, parent_id: g1, title: 'Lead billing migration phase 2', status: 'on_track', progress: 45, due_date: day(40) });
    goal({ person_id: maya, kind: 'development', title: 'Present a technical talk at eng all-hands', status: 'on_track', progress: 20, due_date: day(60) });
    const jg = goal({ person_id: jordan, parent_id: g2, title: 'Migrate apps to new design system', status: 'at_risk', progress: 15, due_date: day(45) });
    goal({ person_id: jordan, kind: 'development', title: 'Write first design doc reviewed by staff eng', status: 'off_track', progress: 5, due_date: day(30) });
    goal({ person_id: sam, parent_id: g2, title: 'Cut CI pipeline time by 30%', status: 'on_track', progress: 50, due_date: day(40) });
    goal({ person_id: sam, kind: 'development', title: 'Own on-call for one rotation with backup', status: 'on_track', progress: 0, due_date: day(55), shared: 0 });
    for (const [gid, p, s, note, off] of [
      [mg, 30, 'on_track', 'Design doc approved.', -14], [mg, 45, 'on_track', 'Phase 2 kickoff done.', -6],
      [jg, 15, 'at_risk', 'Plan not drafted yet; scope unclear.', -7], [g2, 35, 'at_risk', 'Review turnaround still ~40h.', -5],
    ]) ins('goal_updates', { goal_id: gid, date: day(off), progress: p, status: s, note });

    // ---------- Wins & feedback ----------
    const fb = (pid, off, kind, text, impact, source, recognized = 0) =>
      ins('feedback', { person_id: pid, date: day(off), kind, text, impact, source, recognized });
    fb(maya, -21, 'win', 'Led incident response for the checkout outage and ran the post-mortem', 'Restored service in 25 min; 4 follow-ups shipped', 'Me', 1);
    fb(maya, -12, 'peer', 'Design doc for billing phase 2 was the clearest one we reviewed this quarter', 'Adopted by payments + SRE teams', 'Priya (Staff Eng)');
    fb(maya, -30, 'win', 'Shipped billing migration phase 1 a week early', 'Unblocked finance reporting', 'Me', 1);
    fb(maya, -50, 'constructive', 'Updates to PM were too technical; PM missed the risk on vendor API', 'Agreed to add a plain-language risk section to updates', 'Me');
    fb(jordan, -60, 'win', 'Cut bundle size 30% on the dashboard app', 'Page load improved by 1.2s', 'Me', 1); // recognition gap > 42d
    fb(jordan, -18, 'constructive', 'Estimates for audit work were off by 2x without flagging early', 'Agreed to send mid-sprint check-ins', 'Me');
    fb(jordan, -10, 'stakeholder', 'Design team loved the accessibility fixes', 'Passed WCAG AA audit', 'Lena (Design lead)');
    fb(sam, -15, 'win', 'Automated flaky test detection in CI', 'Saved ~3h/week of re-runs for the team', 'Me');
    fb(sam, -5, 'praise', 'Thanked Sam in #eng for the CI work', '', 'Me', 1);

    // ---------- Review cycle (9-box) ----------
    const y = new Date().getFullYear();
    const half = new Date().getMonth() < 6 ? 1 : 2;
    const cycle = ins('review_cycles', {
      name: `H${half} ${y} (demo)`, start_date: half === 1 ? `${y}-01-01` : `${y}-07-01`, end_date: half === 1 ? `${y}-06-30` : `${y}-12-31`, status: 'open',
    });
    ids.cycles.push(cycle);
    ins('ratings', { cycle_id: cycle, person_id: maya, performance: 3, potential: 3, stage: 'calibrated',
      summary: 'Consistently operating above level: led incident response, phase 1 early, design doc adopted cross-team.',
      strengths: 'Ownership, technical depth, calm under pressure', growth_areas: 'Stakeholder communication in plain language',
      action_plan: 'Expand scope to phase 2 lead; build promo packet for next cycle.', calibration_notes: 'Calibration agreed on Star; promo candidate.' });
    ins('ratings', { cycle_id: cycle, person_id: jordan, performance: 2, potential: 3, stage: 'manager_draft',
      summary: 'Solid delivery with strong frontend expertise; estimation and project leadership still developing.',
      strengths: 'Frontend architecture, quality bar', growth_areas: 'Estimation, leading multi-person projects' });
    ins('ratings', { cycle_id: cycle, person_id: sam, stage: 'self_review' }); // not placed yet: QA drag & drop

    // ---------- Promotion checklist ----------
    const crit = L4 ? db.prepare('SELECT id, text FROM level_criteria WHERE level_id = ? ORDER BY sort, id').all(L4) : [];
    const mayaStatus = ['demonstrating', 'demonstrating', 'demonstrating', 'developing', 'demonstrating', 'demonstrating',
      'demonstrating', 'demonstrating', 'developing', 'demonstrating', 'demonstrating', 'developing', 'demonstrating', 'developing', 'demonstrating'];
    const jordanStatus = ['developing', 'not_started', 'demonstrating', 'developing', 'not_started', 'not_started',
      'developing', 'not_started', 'developing', 'not_started', 'not_started', 'developing', 'not_started', 'demonstrating', 'developing'];
    // Evidence keyed by OS2 checklist position (see server/frameworks.js)
    const evidence = {
      0: 'Go-to for cloud testing: led 3 AWS assessments this half',
      1: 'Chained SSRF + instance-metadata creds into prod S3 read on the payments API test',
      5: `Led the customer-portal pentest end to end (scoping → readout on ${day(-21)})`,
    };
    crit.forEach((c, i) => {
      ins('promo_status', { person_id: maya, criterion_id: c.id, status: mayaStatus[i] || 'developing', evidence: evidence[i] || null });
      ins('promo_status', { person_id: jordan, criterion_id: c.id, status: jordanStatus[i] || 'not_started',
        evidence: i === 2 ? 'Found an IDOR in the orders API through code review that the DAST scan missed' : null });
    });

    // ---------- Work ----------
    const work = (row) => ids.work.push(ins('work_items', row));
    work({ person_id: maya, title: 'Billing migration phase 2', status: 'in_progress', priority: 'high', effort: 5, due_date: day(40), promo_relevant: 1, link: 'https://example.com/billing-v2' });
    work({ person_id: maya, title: 'Checkout post-mortem follow-ups', status: 'done', priority: 'high', effort: 2, promo_relevant: 1 });
    work({ person_id: maya, title: 'Mentor intern onboarding plan', status: 'todo', priority: 'medium', effort: 2, promo_relevant: 1 });
    work({ person_id: maya, title: 'Vendor API rate-limit fix', status: 'in_progress', priority: 'medium', effort: 3 });
    work({ person_id: jordan, title: 'Design-system migration plan', status: 'blocked', priority: 'high', effort: 3, due_date: day(-4), promo_relevant: 1, notes: 'Waiting on design tokens from design team' });
    work({ person_id: jordan, title: 'Accessibility fixes (settings pages)', status: 'done', priority: 'medium', effort: 2 });
    work({ person_id: jordan, title: 'Dashboard bundle splitting', status: 'in_progress', priority: 'low', effort: 2 });
    work({ person_id: sam, title: 'CI pipeline caching', status: 'in_progress', priority: 'high', effort: 3, due_date: day(12) });
    work({ person_id: sam, title: 'Flaky test quarantine bot', status: 'done', priority: 'medium', effort: 2 });
    work({ person_id: null, title: 'Upgrade Node to 22 across services', status: 'todo', priority: 'low', effort: 3 });

    // Working-style competencies (1–5)
    const comps = {
      [maya]: { communication: 3, delivery: 5, technical: 5, problem_solving: 4, quality: 4, ownership: 5, collaboration: 4, initiative: 4, adaptability: 4, mentoring: 3 },
      [jordan]: { communication: 4, delivery: 2, technical: 4, problem_solving: 3, quality: 4, ownership: 3, collaboration: 4, initiative: 3, adaptability: 2, mentoring: 2 },
      [sam]: { communication: 2, delivery: 3, technical: 3, problem_solving: 4, quality: 3, ownership: 3, collaboration: 2, initiative: 4, adaptability: 3 },
    };
    for (const [pid, c] of Object.entries(comps)) {
      db.prepare('UPDATE people SET competencies = ?, competencies_updated_at = ? WHERE id = ?').run(JSON.stringify(c), day(-7), pid);
    }

    // Certificates
    const cert = (row) => ins('certifications', row);
    cert({ person_id: maya, name: 'AWS Certified Solutions Architect – Associate', issuer: 'Amazon Web Services', status: 'earned', earned_date: day(-700), expiry_date: day(30), credential_id: 'AWS-SAA-48213', url: 'https://example.com/verify/aws-saa', cost: '$150 (learning budget)', notes: 'Renewal due soon: consider upgrading to Professional instead.' });
    cert({ person_id: maya, name: 'Certified Kubernetes Application Developer (CKAD)', issuer: 'CNCF', status: 'earned', earned_date: day(-200), expiry_date: day(530), credential_id: 'LF-CKAD-7731' });
    cert({ person_id: maya, name: 'AWS Certified Solutions Architect – Professional', issuer: 'Amazon Web Services', status: 'planned', target_date: day(90), notes: 'Supports billing platform architecture work.' });
    cert({ person_id: jordan, name: 'Web Accessibility Specialist (WAS)', issuer: 'IAAP', status: 'in_progress', target_date: day(45), cost: '$385', notes: 'Studying 3h/week; ties to design-system goal.' });
    cert({ person_id: jordan, name: 'Professional Scrum Master I', issuer: 'Scrum.org', status: 'earned', earned_date: day(-500) });
    cert({ person_id: sam, name: 'Certified Kubernetes Administrator (CKA)', issuer: 'CNCF', status: 'earned', earned_date: day(-800), expiry_date: day(-20), credential_id: 'LF-CKA-1029' });
    cert({ person_id: sam, name: 'HashiCorp Certified: Terraform Associate', issuer: 'HashiCorp', status: 'in_progress', target_date: day(30) });

    // Share link for one person so the report view can be QA'd
    db.prepare('UPDATE people SET share_token = ?, share_promo = 1 WHERE id = ?')
      .run(require('crypto').randomBytes(24).toString('base64url'), maya);

    setSetting(KEY, JSON.stringify(ids));
  });
  console.log('Demo data added: Maya Chen, Jordan Patel, Sam Okafor (all marked "(demo)").');
}

if (process.argv.includes('--remove')) remove();
else seed();

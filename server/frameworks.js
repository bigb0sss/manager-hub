// Career frameworks. Each level's criteria are the expectations someone must
// consistently demonstrate to be promoted INTO that level (the promotion checklist).
// Edit freely in the app (Level framework page); these are only starting points.

const CATS = {
  tech: 'Technical depth',
  exec: 'Execution & delivery',
  comm: 'Reporting & communication',
  lead: 'Leadership & influence',
  impact: 'Impact & risk reduction',
  safety: 'Ethics & operational safety',
};

const OFFSEC = [
  {
    name: 'OS1',
    title: 'Offensive Security Engineer',
    description: 'Executes scoped offensive testing (web, network, cloud, Active Directory) with guidance from a senior or lead, producing accurate, reproducible findings.',
    criteria: {
      [CATS.tech]: [
        'Tests web applications and APIs against OWASP Top 10 / ASVS without step-by-step guidance (authn/authz, injection, SSRF, deserialization, business logic)',
        'Performs internal and external network testing: discovery, service enumeration and exploitation of known vulnerabilities and misconfigurations',
        'Executes common Active Directory attack paths in scope (e.g. Kerberoasting, credential reuse, ACL abuse, local privilege escalation) and understands why they work',
        'Tests at least one cloud environment (AWS, Azure or GCP) for IAM, storage and network misconfigurations',
        'Writes small scripts and tools (Python, Bash, PowerShell) to automate repetitive testing work',
        'Keeps skills current through labs, CTFs, training or certifications (e.g. OSCP, PNPT, BSCP) and applies what they learn on engagements',
      ],
      [CATS.exec]: [
        'Completes assigned test scopes within the agreed timeline, raising blockers (access, scope gaps, environment issues) early',
        'Keeps clear testing notes and evidence (requests, commands, screenshots, timestamps) so every finding can be reproduced by someone else',
        'Uses the team methodology and checklists so coverage is consistent and nothing in scope is missed',
      ],
      [CATS.comm]: [
        'Writes findings with accurate severity (CVSS or internal rating), clear reproduction steps and actionable remediation',
        'Explains own findings to the engineers who own the system and answers their questions during readouts',
      ],
      [CATS.lead]: [
        'Shares useful techniques, tools and lessons learned with the team (write-ups, demos, wiki pages)',
      ],
      [CATS.safety]: [
        'Always works within the signed scope and rules of engagement, and confirms written authorization before any testing starts',
        'Escalates critical findings and any unexpected impact (outage, sensitive data exposure, signs of a real compromise) immediately through the agreed channel',
        'Handles credentials, customer data and evidence according to data-handling policy, and cleans up artifacts (accounts, payloads, files) after testing',
      ],
    },
  },
  {
    name: 'OS2',
    title: 'Senior Offensive Security Engineer',
    description: 'Independently leads engagements end to end across several domains, chains issues into realistic attack paths, and raises the quality bar for findings and reports.',
    criteria: {
      [CATS.tech]: [
        'Has deep expertise in at least one domain (web/API, cloud, Active Directory/Windows, mobile, hardware/IoT or network) and solid working knowledge of the others',
        'Chains multiple low/medium-severity issues into realistic, high-impact attack paths and demonstrates business impact safely',
        'Finds vulnerabilities that scanners miss (logic flaws, authorization gaps, race conditions, trust-boundary issues) through manual analysis and source-code review',
        'Understands the detection telemetry their actions generate (EDR, SIEM, cloud logs) and adapts tradecraft to the engagement\'s goals',
        'Builds or substantially improves internal tooling, payloads or automation that other engineers use',
      ],
      [CATS.exec]: [
        'Leads engagements end to end with minimal oversight: scoping, test plan, execution, reporting and readout',
        'Estimates engagement effort accurately and manages risks to scope, access and timeline, renegotiating early when needed',
        'Retests remediated findings and follows them through to closure with the owning teams',
      ],
      [CATS.comm]: [
        'Writes executive summaries that explain business risk and priorities, not just technical detail',
        'Runs readouts for both engineering teams and managers, adjusting depth and language to the audience',
        'Works with detection engineering and the SOC in purple-team sessions to turn findings into new or improved detections',
      ],
      [CATS.lead]: [
        'Mentors junior engineers through pairing on engagements, lab exercises and detailed report feedback',
        'Peer-reviews reports for technical accuracy, severity calibration and clarity',
      ],
      [CATS.impact]: [
        'Findings consistently lead to meaningful remediation (fixed root causes, not just closed tickets)',
        'Recognized by partner teams as a trusted security point of contact for at least one product area or environment',
      ],
      [CATS.safety]: [
        'Writes the rules of engagement and safety controls for own engagements (scope boundaries, prohibited actions, emergency contacts) and makes sure everyone on the engagement follows them',
      ],
    },
  },
  {
    name: 'OS3',
    title: 'Lead Offensive Security Engineer',
    description: 'Leads multi-engineer operations and red team campaigns, sets technical direction for the offensive program, and multiplies the effectiveness of the team.',
    criteria: {
      [CATS.tech]: [
        'Plans and runs objective-based red team and adversary-emulation campaigns mapped to MITRE ATT&CK and threat actors relevant to the business',
        'Designs and maintains the team\'s operational infrastructure (C2, redirectors, phishing and payload pipelines) and its OPSEC standards',
        'Recognized as the team\'s go-to expert across multiple domains; develops new techniques or tooling when existing ones fall short',
      ],
      [CATS.exec]: [
        'Leads multi-engineer engagements: splits the work, unblocks people, and owns the overall timeline and quality bar',
        'Builds the quarterly and annual testing roadmap with stakeholders, based on risk, attack surface changes and threat intelligence',
        'Improves team methodology, checklists and report templates so quality is consistent no matter who runs the engagement',
      ],
      [CATS.comm]: [
        'Presents campaign results to senior leadership with a clear risk narrative and prioritized, realistic recommendations',
        'Negotiates scope, timing and risk acceptance with system owners and leadership, including saying no when testing would be unsafe or low value',
      ],
      [CATS.lead]: [
        'Actively grows senior engineers: gives them stretch engagements, regular feedback and help building promotion evidence',
        'Contributes to hiring through interview loops, practical exercises and calibration, raising the bar for the team',
        'Leads purple-team exercises that produce measurable improvements in detection and response coverage',
      ],
      [CATS.impact]: [
        'Drives systemic fixes (secure defaults, platform guardrails, hardening baselines) instead of one-off patches',
        'Tracks program metrics (time to remediate, repeat findings, detection coverage, time to detect) and uses them to steer priorities',
      ],
      [CATS.safety]: [
        'Owns deconfliction and safety procedures for live operations (trusted agents, SOC deconfliction, emergency stop, incident hand-off)',
        'Makes sure sensitive operations (social engineering, physical testing, production impact) have the right legal, HR and leadership approvals',
      ],
    },
  },
  {
    name: 'OS4',
    title: 'Principal Offensive Security Engineer',
    description: 'Sets the long-term offensive security strategy for the organization, is a recognized internal and external authority, and shapes the whole security program.',
    criteria: {
      [CATS.tech]: [
        'Produces original research (new attack techniques, vulnerability classes or tooling) that advances the team\'s capability and is recognized in the industry',
        'Anticipates emerging threats and technologies (e.g. AI/LLM systems, software supply chain, cloud-native and identity platforms) and prepares the team to test them',
        'Sets technical standards for tooling, infrastructure and tradecraft across the entire offensive program',
      ],
      [CATS.exec]: [
        'Defines the multi-year offensive security strategy, aligned with business risk and the security program\'s goals',
        'Personally leads the highest-risk, most ambiguous initiatives from idea to measurable outcome',
      ],
      [CATS.comm]: [
        'Acts as a trusted advisor to the CISO and executive leadership on adversarial risk and influences security investment decisions',
        'Represents the organization externally (conference talks, publications, open-source tools, CVE disclosures) in line with disclosure policy',
      ],
      [CATS.lead]: [
        'Develops leads and senior engineers into technical leaders, and shapes the career framework and hiring strategy for the discipline',
        'Influences engineering, product and security teams beyond their own org to adopt secure-by-design practices',
      ],
      [CATS.impact]: [
        'Measurably reduces organization-wide risk through programs that outlast individual engagements (e.g. continuous attack-surface testing, assume-breach exercises, bug bounty)',
        'Builds lasting partnerships with threat intel, detection, incident response and product security so offensive insights shape the whole security program',
      ],
      [CATS.safety]: [
        'Defines the organization\'s policies for testing authorization, responsible disclosure and the legal and ethical boundaries of offensive work',
      ],
    },
  },
];

const FRAMEWORKS = { offsec: OFFSEC };

/**
 * Inserts a framework's levels after any existing ones. Levels whose title already
 * exists are skipped, so it is safe to run more than once. Returns what was added.
 */
function installFramework(db, tx, key) {
  const levels = FRAMEWORKS[key];
  if (!levels) throw new Error(`Unknown framework "${key}". Options: ${Object.keys(FRAMEWORKS).join(', ')}`);
  const added = [];
  tx(() => {
    const existing = new Set(db.prepare('SELECT lower(title) AS t FROM levels').all().map((r) => r.t));
    let sort = db.prepare('SELECT COALESCE(MAX(sort), 0) AS s FROM levels').get().s;
    const insLevel = db.prepare('INSERT INTO levels (name, title, sort, description) VALUES (?, ?, ?, ?)');
    const insCrit = db.prepare('INSERT INTO level_criteria (level_id, category, text, sort) VALUES (?, ?, ?, ?)');
    for (const lvl of levels) {
      if (existing.has(lvl.title.toLowerCase())) continue;
      const id = Number(insLevel.run(lvl.name, lvl.title, ++sort, lvl.description).lastInsertRowid);
      let n = 0;
      for (const [category, items] of Object.entries(lvl.criteria)) for (const text of items) insCrit.run(id, category, text, n++);
      added.push({ id, name: lvl.name, title: lvl.title, criteria: n });
    }
  });
  return added;
}

module.exports = { FRAMEWORKS, installFramework };

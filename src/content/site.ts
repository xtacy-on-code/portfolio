/**
 * Everything the site says lives here. The page HTML is generated from this file at
 * build time (see render.ts and vite.config.ts), so text is in the HTML before any
 * JavaScript runs.
 *
 * Rule: only facts the owner has confirmed. Items marked [CHECK] in the briefs stay
 * out until they are confirmed. Never label a project "in progress" or "incomplete".
 */

export interface Link {
  label: string
  href: string
}

export interface Win {
  place: string
  event: string
  detail: string
}

export interface Project {
  slug: string
  name: string
  /** One line for the tile. */
  pitch: string
  /** Short facts shown as mono labels on the tile. */
  meta: string[]
  /** Up to three numbers or facts worth a glance. */
  highlights: string[]
  stack: string[]
  links: Link[]
  /** Case study, opened in the dialog. */
  problem: string
  role: string
  built: string[]
  hard: { title: string; body: string }[]
  status?: string
  /** Which point-cloud illustration the screen scene draws for this tile. */
  art: 'pipeline' | 'document' | 'ledger' | 'triage'
}

export const person = {
  name: 'Vedant Zala',
  role: 'Full-stack developer',
  lede: 'Full-stack developer and CS student at IIT Bhilai. I ship things people actually use.',
  github: 'https://github.com/xtacy-on-code',
  linkedin: 'https://linkedin.com/in/vedantzala',
  /** [CHECK] Not confirmed yet. Set it to show the address and spell it in the bits. */
  email: null as string | null,
  /** [CHECK] Not confirmed yet. A path inside /public, such as "resume.pdf". */
  resume: null as string | null,
}

export const wins: Win[] = [
  { place: '1st', event: 'Hacktoberfest Hack Day Durg × OpenLake', detail: 'Oct 2026, with Shikayat' },
  { place: '2nd', event: 'SARCathon 2026, Agentic AI Hackathon', detail: 'IIT Bombay' },
]

export const india = {
  lines: [
    'Grew up in Ahmedabad, around an accounting KPO.',
    'Now in my third year of B.Tech CSE at IIT Bhilai.',
    'I build whole products: schema, API, interface and deploy.',
  ],
  dive: 'One of these lights is my desk.',
}

export const about = {
  paragraphs: [
    'I like building software for real businesses. I am the sole developer of the HR system a 100+ person accounting firm runs its hiring on, and I launched a PDF tool that strangers signed up for.',
    'I only claim what I can explain in a follow-up question, so everything on this site is work I did and can walk you through.',
  ],
  experience: [
    {
      role: 'Full-Stack Developer Intern, part-time',
      org: 'XL KPO Services',
      when: 'Jul 2026 to now',
      note: 'Sole developer of MyXL HRMS.',
    },
    {
      role: 'SDE Intern',
      org: 'Xenett, B2B accounting SaaS',
      when: 'Jun to Jul 2026',
      note: 'Production Angular under a senior engineer.',
    },
    {
      role: 'Web Development Lead',
      org: 'Meraz 2026, IIT Bhilai',
      when: 'Jan to Feb 2026',
      note: 'Led a team of six on the fest website.',
    },
  ],
  toolbox: [
    { area: 'Languages', items: 'C++, TypeScript, JavaScript, Python, SQL, C, 8085 assembly' },
    { area: 'Frontend', items: 'React, Next.js, Angular, Tailwind CSS, TanStack Query, Vite' },
    { area: 'Backend', items: 'Node.js, Express, REST APIs, JWT auth, Redis' },
    { area: 'Data', items: 'PostgreSQL, MongoDB, SQLite, Cloudflare D1' },
    { area: 'AI', items: 'Groq API, LLM extraction pipelines, Whisper, agents' },
    { area: 'Infra', items: 'Git, Vercel, Render, Cloudflare Workers and R2, Docker, Linux' },
  ],
  offClock:
    '500+ problems solved on LeetCode and Codeforces in C++, preparing for ICPC with a team, and a FIDE chess rating of 1509.',
  hub: [
    { object: 'Laptop', goes: 'Work', href: '#work' },
    { object: 'Notebook', goes: 'About', href: '#desk' },
    { object: 'Phone', goes: 'Contact', href: '#contact' },
  ],
}

export const projects: Project[] = [
  {
    slug: 'myxl',
    name: 'MyXL HRMS',
    pitch: 'The in-house HR system that replaced an accounting firm’s Excel-and-email hiring.',
    meta: ['Sole developer', 'Internal tool', 'Live since Oct 2026'],
    highlights: ['Used daily by the HR team', '~700 legacy records migrated', '100+ person company'],
    stack: ['React 19', 'TypeScript', 'Vite', 'Tailwind', 'TanStack Query', 'Node.js', 'Express', 'PostgreSQL', 'Cloudflare R2', 'Groq', 'Render'],
    links: [],
    problem:
      'XL KPO Services, an accounting KPO with 100+ employees, tracked recruitment in a messy Excel sheet and email threads. The HR team now runs hiring through MyXL every day.',
    role:
      'Sole developer, as a part-time intern since July 2026. I chose the stack, designed the schema, wrote the API and the frontend, and deployed it.',
    built: [
      'A recruitment module: candidate profiles, applications, a stage pipeline and CV uploads.',
      'An LLM CV parser that pre-fills the candidate intake form from an uploaded CV.',
      'Optimistic UI updates that roll back if the server says no.',
      'Token-based theming with automatic dark mode.',
      'The legacy Excel data, imported into production.',
    ],
    hard: [
      {
        title: 'Modelling messy real-world data',
        body: 'Permanent facts live on the candidate; facts true at the time of applying live on the application, as a snapshot. Stage (how far along) and status (still in play?) are separate fields, and spreadsheet columns that hid two fields were split.',
      },
      {
        title: 'CV extraction that does not guess',
        body: 'Image CVs are unreliable, so the rule is that a missing value beats a wrong one. When the signal is unclear, the parser returns null and HR fills the field in.',
      },
      {
        title: 'Migrating about 700 legacy records',
        body: 'Fields like CTC were normalised ("45k" means per month) and the raw text was kept next to the normalised number, so nothing from the old sheet is lost.',
      },
      {
        title: 'Security basics',
        body: 'UUID primary keys block ID enumeration, a PATCH field whitelist enforces what can change, and CVs are served through presigned URLs generated per request.',
      },
      {
        title: 'One database for every module',
        body: 'Cross-module writes stay atomic without distributed transactions.',
      },
    ],
    status: 'Recruitment module live in production since October 2026. Private, internal tool.',
    art: 'pipeline',
  },
  {
    slug: 'aureline',
    name: 'AureLine',
    pitch: 'Upload a PDF and an LLM highlights the concepts, definitions and key points on the page itself.',
    meta: ['Solo build', 'Live in production'],
    highlights: ['~22 signups', '770 impressions on the launch post', 'Highlights drawn on the original PDF'],
    stack: ['React', 'Node.js', 'Express', 'MongoDB', 'Multer', 'pdf-parse', 'Groq API', 'pdf-lib', 'Vercel'],
    links: [
      { label: 'Live site', href: 'https://aure-line.vercel.app' },
      { label: 'GitHub', href: 'https://github.com/xtacy-on-code/AureLine' },
    ],
    problem:
      'Students and readers have dense PDFs and want the important parts marked without reading every line.',
    role: 'Solo: the idea, the build, the deploy and the launch.',
    built: [
      'Upload a PDF, get an annotated PDF back.',
      'The LLM sorts the text into concepts, definitions and key points.',
      'Highlights are drawn onto the original PDF, not shown as a separate summary.',
    ],
    hard: [
      {
        title: 'Mapping LLM output back onto the page',
        body: 'The model returns text, but pdf-lib needs positions on the page to draw a highlight, so every passage the model picks has to be found again in the PDF’s own layout.',
      },
    ],
    status: 'Live, with real public users since launch.',
    art: 'document',
  },
  {
    slug: 'payment-verifier',
    name: 'Payment Verifier',
    pitch: 'Checks UPI payments for college club and fest fees, so nobody has to eyeball screenshots.',
    meta: ['Builder and product owner', 'Cloudflare Workers'],
    highlights: ['Matches the UTR against bank credit SMS', 'Sits on the Google Forms clubs already use', 'Fills the payment status in the sheet'],
    stack: ['Cloudflare Workers', 'Cloudflare D1', 'Google Forms', 'Google Sheets'],
    links: [{ label: 'GitHub', href: 'https://github.com/xtacy-on-code/payment-verifier' }],
    problem:
      'Club treasurers and fest organisers collect fees through Google Forms, then check UPI payment screenshots by hand.',
    role: 'Builder and product owner. I spoke to club treasurers about how they collect fees today.',
    built: [
      'Matches the payer’s UTR against the receiver’s bank credit SMS.',
      'Works on top of the Google Forms clubs already use, with no new platform to adopt.',
      'Fills a payment-status column in the responses sheet automatically.',
    ],
    hard: [
      {
        title: 'Choosing the scope',
        body: 'I weighed building a full fee-collection platform and chose a tool that sits on organisers’ existing workflow instead.',
      },
      {
        title: 'Making it fast',
        body: 'The backend moved from Render to Cloudflare Workers and D1 because the first version was too slow.',
      },
    ],
    art: 'ledger',
  },
  {
    slug: 'shikayat',
    name: 'Shikayat',
    pitch: 'Students file campus complaints in English or Hinglish; AI sorts, de-duplicates and ranks them.',
    meta: ['Team of 5', 'Frontend and live demo', '1st place'],
    highlights: ['Won Hack Day Durg × OpenLake', 'Built in 4 hours', 'Duplicate check asks before merging'],
    stack: ['React', 'TypeScript', 'Gemma 4'],
    links: [{ label: 'GitHub', href: 'https://github.com/sarthak0707git/shikayat' }],
    problem:
      'Campus complaints get lost or filed twice. Students file them, and the authorities who can fix them need them sorted and ranked.',
    role: 'I owned the React and TypeScript frontend and gave the live demo at judging. Team of five.',
    built: [
      'Complaints in English or Hinglish are sorted into domain buckets.',
      'A duplicate check that asks the student before merging.',
      'A public priority board.',
      'An authority view for resolving complaints.',
    ],
    hard: [
      {
        title: 'A polished product in four hours',
        body: 'The interface was a big reason we won; other teams praised it too.',
      },
    ],
    status: 'Winner, Hacktoberfest Hack Day Durg × OpenLake at IIT Bhilai, 10 October 2026.',
    art: 'triage',
  },
]

export const contact = {
  heading: 'Say hello',
  body: 'Open to internships and freelance builds. Email is the fastest way to reach me.',
}

export const credits = [
  'Earth lights: NASA, via the three.js examples.',
  'Coastlines: Natural Earth.',
  'Built with three.js, GSAP and Lenis.',
]

/** The ruler marks and the sections they jump to. z is log10 of the view height in metres. */
export const stops = [
  { id: 'orbit', label: 'Earth', exponent: 7, z: 7.2 },
  { id: 'india', label: 'India', exponent: 6, z: 6.4 },
  { id: 'desk', label: 'Desk', exponent: 0, z: 0 },
  { id: 'work', label: 'Screen', exponent: -1, z: -1 },
  { id: 'contact', label: 'Bits', exponent: -8, z: -8 },
] as const

export type StopId = (typeof stops)[number]['id']

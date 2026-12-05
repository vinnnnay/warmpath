import type { Claim, ClaimKind } from "@/lib/types";

const KNOWN_SKILLS = [
  "TypeScript",
  "JavaScript",
  "React",
  "Next.js",
  "Vue.js",
  "Angular",
  "Node.js",
  "Python",
  "FastAPI",
  "Django",
  "Flask",
  "Go",
  "Rust",
  "Java",
  "Spring Boot",
  "C++",
  "Kotlin",
  "Swift",
  "Ruby on Rails",
  "PostgreSQL",
  "MySQL",
  "MongoDB",
  "ClickHouse",
  "Redis",
  "GraphQL",
  "Docker",
  "Kubernetes",
  "Terraform",
  "AWS",
  "PyTorch",
  "TensorFlow",
  "CUDA",
  "OpenTelemetry",
  "Kafka",
  "WebRTC",
  "Tailwind",
  "eBPF",
  "Haskell",
  "PureScript",
];

const KNOWN_DOMAINS = [
  "fintech",
  "devtools",
  "open-source",
  "ai",
  "llm",
  "saas",
  "healthtech",
  "edtech",
  "deeptech",
  "space",
  "robotics",
  "payments",
  "observability",
  "security",
  "infra",
  "ecommerce",
  "logistics",
  "climate",
  "ev",
  "voice",
];

const INDIAN_CITIES: Array<[RegExp, string]> = [
  [/\b(bengaluru|bangalore)\b/i, "Bengaluru"],
  [/\b(mumbai|navi mumbai|bombay)\b/i, "Mumbai"],
  [/\b(new delhi|delhi)\b/i, "New Delhi"],
  [/\b(gurugram|gurgaon)\b/i, "Gurugram"],
  [/\b(noida)\b/i, "Noida"],
  [/\b(hyderabad)\b/i, "Hyderabad"],
  [/\b(chennai|madras)\b/i, "Chennai"],
  [/\b(pune)\b/i, "Pune"],
  [/\b(kochi|cochin)\b/i, "Kochi"],
  [/\b(ahmedabad)\b/i, "Ahmedabad"],
  [/\b(jaipur)\b/i, "Jaipur"],
  [/\b(surat)\b/i, "Surat"],
  [/\b(kolkata)\b/i, "Kolkata"],
  [/\b(trivandrum|thiruvananthapuram)\b/i, "Thiruvananthapuram"],
];

const EDUCATION_PATTERNS = [
  /\b(IIT\s+(?:Madras|Bombay|Delhi|Kanpur|Kharagpur|Roorkee|Guwahati|Hyderabad|BHU|Jodhpur|Bhubaneswar|ISM\s+Dhanbad))\b/gi,
  /\b(NIT\s+(?:Trichy|Surathkal|Warangal|Calicut|Rourkela|Kurukshetra|Jaipur|Silchar|Surat|Tiruchirappalli))\b/gi,
  /\b(NITK\s+Surathkal)\b/gi,
  /\b(IIIT\s+(?:Hyderabad|Delhi|Bangalore|Allahabad))\b/gi,
  /\b(BITS\s+Pilani(?:\s+(?:Goa|Hyderabad))?)\b/gi,
  /\b(IIM\s+(?:Ahmedabad|Bangalore|Calcutta|Lucknow|Kozhikode))\b/gi,
  /\b(NSIT|DTU|COEP|VJTI|RVCE|PES\s+University|VIT\s+Vellore|SRM\s+University|Manipal\s+Institute\s+of\s+Technology|Anna\s+University|College\s+of\s+Engineering\s+(?:Guindy|Trivandrum)|Pune\s+University|Mumbai\s+University|Delhi\s+University|Jadavpur\s+University)\b/gi,
];

function pushUniqueClaim(
  list: Claim[],
  kind: ClaimKind,
  value: string,
  source_url: "cv" | "answers",
  confidence: number,
  observed_at: string
) {
  const clean = value.trim().replace(/\s+/g, " ");
  if (!clean || clean.length < 2) return;
  const exists = list.some(
    (c) => c.kind === kind && c.value.toLowerCase() === clean.toLowerCase()
  );
  if (exists) return;
  list.push({
    id: `u_${kind}_${list.length + 1}`,
    subject_type: "user",
    subject_id: "user_me",
    kind,
    value: clean,
    source_url,
    observed_at,
    confidence,
  });
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function extractFromSegment(
  text: string,
  source: "cv" | "answers",
  list: Claim[],
  observed_at: string
) {
  if (!text.trim()) return;

  // 1. Education institutions
  for (const rx of EDUCATION_PATTERNS) {
    const matches = text.match(rx);
    if (matches) {
      for (const m of matches) {
        pushUniqueClaim(list, "education", m, source, 0.92, observed_at);
      }
    }
  }

  // Fallback degree/college line pattern (e.g. "B.Tech at XYZ College", "High school: DPS R.K. Puram")
  const schoolLine = text.match(/(?:school|college|university|studied at)\s*[:\-]?\s*([A-Z][A-Za-z0-9.&' ]{3,42})/gi);
  if (schoolLine) {
    for (const m of schoolLine) {
      const cleaned = m.replace(/^(?:school|college|university|studied at)\s*[:\-]?\s*/i, "").trim();
      if (cleaned.length >= 4 && cleaned.length <= 45) {
        pushUniqueClaim(list, "education", cleaned, source, 0.78, observed_at);
      }
    }
  }

  // 2. Cities
  for (const [rx, city] of INDIAN_CITIES) {
    if (rx.test(text)) {
      pushUniqueClaim(list, "city", city, source, 0.9, observed_at);
    }
  }

  // 3. Skills / Stack
  for (const skill of KNOWN_SKILLS) {
    const rx = new RegExp(`(?:^|[^a-zA-Z0-9])${escapeRegex(skill)}(?:$|[^a-zA-Z0-9])`, "i");
    if (rx.test(text)) {
      const kind: ClaimKind = ["TypeScript", "React", "Next.js", "Python", "Go", "Rust", "PostgreSQL", "Docker", "Kubernetes", "PyTorch", "Django", "FastAPI", "Node.js"].includes(skill)
        ? "stack"
        : "skill";
      pushUniqueClaim(list, kind, skill, source, 0.9, observed_at);
    }
  }

  // 4. Domain interests
  for (const dom of KNOWN_DOMAINS) {
    const rx = new RegExp(`\\b${escapeRegex(dom)}\\b`, "i");
    if (rx.test(text)) {
      pushUniqueClaim(list, "interest", dom, source, 0.85, observed_at);
    }
  }

  // 5. Past employers / internships
  const employerRx = /(?:[Ii]ntern(?:ed)?\s+at|[Ww]orked\s+at|[Ee]ngineer\s+at|[Dd]eveloper\s+at|[Ee]xperience\s*[:\-]\s*)\s*([A-Z][A-Za-z0-9.&-]{2,28})/g;
  let empMatch: RegExpExecArray | null;
  while ((empMatch = employerRx.exec(text)) !== null) {
    const emp = empMatch[1].trim().replace(/[.,;]$/, "");
    if (emp.length >= 2) {
      pushUniqueClaim(list, "employer", emp, source, 0.85, observed_at);
    }
  }

  // 6. Concrete shipped projects / hackathons / open source
  const lines = text.split(/\r?\n|(?<=[.!?])\s+/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line.length < 16 || line.length > 160) continue;
    if (/^(?:built|shipped|created|launched|developed|maintained|won|open-sourced|contributed)\b/i.test(line)) {
      pushUniqueClaim(list, "shipped", line.replace(/\.$/, ""), source, 0.85, observed_at);
    } else if (/\b(?:hackathon|open source|open-source|side project|github\.com\/)\b/i.test(line)) {
      pushUniqueClaim(list, "shipped", line.replace(/\.$/, ""), source, 0.8, observed_at);
    }
  }
}

export function extractUserClaims(input: {
  cvText: string;
  answers: {
    hometown_school: string;
    outside_work: string;
    goal_domain: string;
  };
  observedAt?: string;
}): Claim[] {
  const observedAt = input.observedAt || new Date().toISOString();
  const claims: Claim[] = [];

  extractFromSegment(input.cvText || "", "cv", claims, observedAt);
  const answerText = [
    input.answers.hometown_school,
    input.answers.outside_work,
    input.answers.goal_domain,
  ]
    .filter(Boolean)
    .join("\n");
  extractFromSegment(answerText, "answers", claims, observedAt);

  // If user wrote free-form answers that didn't trigger regexes, preserve concise answer chips
  if (input.answers.outside_work.trim() && !claims.some((c) => c.source_url === "answers" && c.kind === "shipped")) {
    pushUniqueClaim(claims, "interest", input.answers.outside_work.trim().slice(0, 90), "answers", 0.8, observedAt);
  }
  if (input.answers.goal_domain.trim() && !claims.some((c) => c.source_url === "answers" && c.kind === "interest")) {
    pushUniqueClaim(claims, "interest", input.answers.goal_domain.trim().slice(0, 90), "answers", 0.82, observedAt);
  }

  return claims;
}

export const SAMPLE_STUDENT_CV = `Aarav Sharma — Final-Year B.Tech CS, IIT Madras (Batch 2026)
Bengaluru / Chennai | github.com/aarav-builds

EXPERIENCE
Software Engineering Intern at Razorpay (May 2025 - Jul 2025)
- Built a TypeScript and React webhook replay inspector cutting merchant debugging time by 40%.
- Worked with Go microservices and PostgreSQL event logs.

PROJECTS & OPEN SOURCE
- Built an OpenTelemetry trace diff viewer in Next.js and ClickHouse for local microservice debugging.
- Contributed 4 PRs to Appsmith and Hoppscotch fixing TypeScript form validation edge cases.
- Won 1st place at ETHIndia / Bangalore Fintech Hackathon 2024 building a UPI invoice splitter.

SKILLS
TypeScript, React, Next.js, Python, FastAPI, Go, PostgreSQL, Docker, OpenTelemetry
Interests: devtools, open-source, fintech, ai`;

export const SAMPLE_ANSWERS = {
  hometown_school: "Grew up in Pune, studied Computer Science at IIT Madras (2022–2026).",
  outside_work: "Maintain open-source TypeScript CLI tools, run 10k marathons, and write product teardowns on Indian devtools.",
  goal_domain: "Looking for a full-stack or AI engineering internship at an early-stage devtools, fintech, or open-source startup.",
};

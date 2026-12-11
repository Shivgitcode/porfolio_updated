import { readFileSync } from "node:fs";
import { join } from "node:path";

export type Segment = { text: string; bold?: boolean; href?: string };
export type Rich = Segment[];

export type Link = { label: string; url: string };

export type Role = {
  org: string;
  title: string;
  stack: string[];
  location: string;
  start: string;
  end: string;
  points: Rich[];
};

export type Project = {
  name: string;
  stack: string[];
  url: string;
  points: Rich[];
};

export type SkillGroup = { group: string; items: string[] };

export type School = {
  school: string;
  location: string;
  degree: string;
  detail: string;
  date: string;
};

export type Achievement = { text: Rich; date: string };

export type Impact = { value: string; label: string; context: string };

export type Resume = {
  name: string;
  email: string;
  links: Link[];
  summary: Rich;
  experience: Role[];
  projects: Project[];
  skills: SkillGroup[];
  education: School[];
  achievements: Achievement[];
  impact: Impact[];
  tagline: string;
};

export const RESUME_PATH = join(process.cwd(), "resume", "resume.tex");

function readGroup(src: string, from: number): [string, number] {
  let i = from;
  while (/\s/.test(src[i] ?? "")) i++;
  if (src[i] !== "{")
    throw new Error(`resume.tex: expected '{' near "${src.slice(i, i + 40)}"`);
  let depth = 0;
  for (let j = i; j < src.length; j++) {
    if (src[j] === "\\") {
      j++;
      continue;
    }
    if (src[j] === "{") depth++;
    if (src[j] === "}" && --depth === 0) return [src.slice(i + 1, j), j + 1];
  }
  throw new Error("resume.tex: unbalanced braces");
}

function readGroups(
  src: string,
  from: number,
  count: number,
): [string[], number] {
  const out: string[] = [];
  let i = from;
  for (let k = 0; k < count; k++) {
    const [g, next] = readGroup(src, i);
    out.push(g);
    i = next;
  }
  return [out, i];
}

function argsAfter(src: string, command: string, count: number): string[][] {
  const hits: string[][] = [];
  const re = new RegExp(`\\\\${command}(?![a-zA-Z])`, "g");
  for (const m of src.matchAll(re))
    hits.push(readGroups(src, m.index + m[0].length, count)[0]);
  return hits;
}

function plain(tex: string): string {
  return tex
    .replace(/\$\\sim\$/g, "~")
    .replace(/\$\|\$/g, "|")
    .replace(/---/g, "—")
    .replace(/--/g, "–")
    .replace(/\\([%&_#$])/g, "$1")
    .replace(/\\\\/g, " ")
    .replace(/\\hfill/g, " ")
    .replace(/\\[a-zA-Z]+\s*/g, "")
    .replace(/[{}]/g, "")
    .replace(/\s+/g, " ");
}

const INLINE = /\\(textbf|emph|textit|href)(?![a-zA-Z])/g;

export function rich(tex: string, bold = false): Rich {
  const out: Rich = [];
  let last = 0;
  for (const m of tex.matchAll(INLINE)) {
    if (m.index < last) continue;
    out.push({ text: plain(tex.slice(last, m.index)), bold });
    if (m[1] === "href") {
      const [[url, label], next] = readGroups(tex, m.index + m[0].length, 2);
      out.push({ text: plain(label), href: url, bold });
      last = next;
    } else {
      const [inner, next] = readGroup(tex, m.index + m[0].length);
      out.push(...rich(inner, bold || m[1] === "textbf"));
      last = next;
    }
  }
  out.push({ text: plain(tex.slice(last)), bold });
  return out.filter((s) => s.text.trim() || s.text === " ");
}

export function text(r: Rich): string {
  return r
    .map((s) => s.text)
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}

function trimRich(r: Rich): Rich {
  if (r.length) {
    r[0] = { ...r[0], text: r[0].text.trimStart() };
    r[r.length - 1] = {
      ...r[r.length - 1],
      text: r[r.length - 1].text.trimEnd(),
    };
  }
  return r;
}

function splitBar(tex: string): [string, string] {
  const [head, ...rest] = tex.split("$|$");
  return [plain(head).trim(), plain(rest.join("|")).trim()];
}

function list(s: string): string[] {
  const items: string[] = [];
  let depth = 0;
  let cur = "";
  for (const ch of s) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === "," && depth === 0) {
      items.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  items.push(cur.trim());
  return items.filter(Boolean);
}

function sections(body: string): Map<string, string> {
  const map = new Map<string, string>();
  const parts = body.split(/\\section\{([^}]*)\}/);
  for (let i = 1; i < parts.length; i += 2)
    map.set(parts[i].toLowerCase(), parts[i + 1]);
  return map;
}

function section(map: Map<string, string>, ...names: string[]): string {
  for (const n of names) {
    const s = map.get(n);
    if (s) return s;
  }
  throw new Error(`resume.tex: missing \\section{${names[0]}}`);
}

function items(block: string): Rich[] {
  return argsAfter(block, "resumeItem", 1).map(([t]) => trimRich(rich(t)));
}

function blocksAfter(src: string, command: string): string[] {
  return src
    .split(new RegExp(`(?=\\\\${command}(?![a-zA-Z]))`))
    .filter((b) => b.startsWith(`\\${command}`));
}

function parseExperience(src: string): Role[] {
  return blocksAfter(src, "resumeSubheading").map((block) => {
    const [[org, dates, titleStack, location]] = readGroups(
      block,
      "\\resumeSubheading".length,
      4,
    );
    const [title, stack] = splitBar(titleStack);
    const [start, end = ""] = plain(dates)
      .split("–")
      .map((d) => d.trim());
    return {
      org: plain(org).trim(),
      title,
      stack: list(stack),
      location: plain(location).trim(),
      start,
      end,
      points: items(block),
    };
  });
}

function parseProjects(src: string): Project[] {
  return blocksAfter(src, "resumeProjectHeading").map((block) => {
    const [[heading, link]] = readGroups(
      block,
      "\\resumeProjectHeading".length,
      2,
    );
    const [name, stack] = splitBar(heading);
    const url = /\\href\{([^}]*)\}/.exec(link)?.[1] ?? "";
    return { name, stack: list(stack), url, points: items(block) };
  });
}

function parseSkills(src: string): SkillGroup[] {
  return [...src.matchAll(/\\textbf\{([^}]*):\}([^\n]*)/g)].map((m) => ({
    group: plain(m[1]).trim(),
    items: list(plain(m[2])),
  }));
}

function parseEducation(src: string): School[] {
  return argsAfter(src, "resumeSubheading", 4).map(
    ([school, location, degreeDetail, date]) => {
      const [degree, detail] = splitBar(degreeDetail);
      return {
        school: plain(school).trim(),
        location: plain(location).trim(),
        degree,
        detail,
        date: plain(date).trim(),
      };
    },
  );
}

function parseAchievements(src: string): Achievement[] {
  return argsAfter(src, "resumeItem", 1).map(([t]) => {
    const [body, date = ""] = t.split("\\hfill");
    return { text: trimRich(rich(body)), date: plain(date).trim() };
  });
}

function parseHeader(head: string): Pick<Resume, "name" | "email" | "links"> {
  const name = /\\scshape\s+([^}]*)\}/.exec(head)?.[1].trim();
  if (!name) throw new Error("resume.tex: missing name in heading");
  const hrefs = [...head.matchAll(/\\href\{([^}]*)\}\{([^}]*)\}/g)].map(
    (m) => ({ url: m[1], label: m[2] }),
  );
  const email = hrefs.find((h) => h.url.startsWith("mailto:"))?.label ?? "";
  const links = hrefs
    .filter((h) => !h.url.startsWith("mailto:"))
    .map((h) => ({ label: h.label.replace(/\..*$/, ""), url: h.url }));
  return { name, email, links };
}

function required<T>(label: string, xs: T[]): T[] {
  if (!xs.length) throw new Error(`resume.tex: no entries found in ${label}`);
  return xs;
}

export function parseMeta(tex: string): Pick<Resume, "impact" | "tagline"> {
  const meta = [...tex.matchAll(/^%!\s*(\w+)\s+(.+)$/gm)];
  return {
    impact: meta
      .filter((m) => m[1] === "impact")
      .map((m) => {
        const [value, label, context = ""] = m[2]
          .split("|")
          .map((x) => x.trim());
        return { value, label, context };
      }),
    tagline: meta.find((m) => m[1] === "tagline")?.[2].trim() ?? "",
  };
}

export function parseResume(tex: string): Resume {
  const doc = tex
    .split("\n")
    .filter((l) => !l.trimStart().startsWith("%"))
    .join("\n");
  const body = doc.slice(doc.indexOf("\\begin{document}"));
  const map = sections(body);
  return {
    ...parseMeta(tex),
    ...parseHeader(body.slice(0, body.indexOf("\\section"))),
    summary: trimRich(
      rich(
        readGroup(
          section(map, "summary"),
          section(map, "summary").indexOf("\\small") + 6,
        )[0],
      ),
    ),
    experience: required(
      "experience",
      parseExperience(section(map, "professional experience", "experience")),
    ),
    projects: required("projects", parseProjects(section(map, "projects"))),
    skills: required(
      "skills",
      parseSkills(section(map, "skills", "technical skills")),
    ),
    education: required("education", parseEducation(section(map, "education"))),
    achievements: map.has("achievements")
      ? parseAchievements(section(map, "achievements"))
      : [],
  };
}

export function loadResume(): Resume {
  return parseResume(readFileSync(RESUME_PATH, "utf8"));
}

import { createHash } from "node:crypto";
import type { ReactNode } from "react";
import Thor from "@/components/Thor";
import { loadResume, type Rich, type Role, text } from "@/lib/resume";

const LOGO = `   _____ __    _
  / ___// /_  (_)   __
  \\__ \\/ __ \\/ / | / /
 ___/ / / / / /| |/ /
/____/_/ /_/_/ |___/`;

const COLOR_BLOCKS = [
  "#ff7b72",
  "#e3b341",
  "#7ee787",
  "#56d4dd",
  "#6cb6ff",
  "#c297ff",
  "#ff7b9c",
  "#d7dde5",
];

const resume = loadResume();
const builtAt = new Date();

function toDate(label: string): Date {
  if (/present/i.test(label)) return builtAt;
  const parsed = new Date(`1 ${label}`);
  if (Number.isNaN(parsed.getTime()))
    throw new Error(`resume.tex: can't read date "${label}"`);
  return parsed;
}

function span(start: string, end: string): string {
  const months =
    (toDate(end).getFullYear() - toDate(start).getFullYear()) * 12 +
    toDate(end).getMonth() -
    toDate(start).getMonth() +
    1;
  const [y, m] = [Math.floor(months / 12), months % 12];
  return [y && `${y} yr`, m && `${m} mo${m > 1 ? "s" : ""}`]
    .filter(Boolean)
    .join(" ");
}

function short(date: string): string {
  return /present/i.test(date)
    ? "now"
    : date.replace(/^(\w{3})\w*/, "$1").toLowerCase();
}

function hash(role: Role): string {
  return createHash("sha1")
    .update(role.org + role.title + role.start)
    .digest("hex")
    .slice(0, 7);
}

function slug(s: string): string {
  return s.split(",")[0].trim().toLowerCase().replace(/\s+/g, "-");
}

function Text({ value }: { value: Rich }) {
  return value.map((s, i) =>
    s.href ? (
      <a
        key={`${i}${s.text}`}
        href={s.href}
        className="text-blue hover:underline"
      >
        {s.text}
      </a>
    ) : s.bold ? (
      <strong key={`${i}${s.text}`} className="font-semibold text-fg">
        {s.text}
      </strong>
    ) : (
      s.text
    ),
  );
}

const SECTIONS = [
  { id: "highlights", cmd: "tail impact.log" },
  { id: "career", cmd: "git log --stat career" },
  { id: "projects", cmd: "ls ~/projects" },
  { id: "skills", cmd: "cat skills.toml" },
  { id: "education", cmd: "cat education.txt achievements.txt" },
] as const;

type SectionId = (typeof SECTIONS)[number]["id"];

function Cmd({ children }: { children: ReactNode }) {
  return (
    <p className="mt-14 mb-4 first:mt-0">
      <span className="text-green">❯</span> {children}
    </p>
  );
}

function Section({ id, children }: { id: SectionId; children: ReactNode }) {
  const { cmd } = SECTIONS.find((s) => s.id === id) ?? SECTIONS[0];
  return (
    <section id={id} className="mt-14 scroll-mt-6 border-t border-line pt-8">
      <h2 className="mb-5 text-[15px] font-normal">
        <span className="text-green">❯</span> {cmd}
        <span className="ml-3 text-[13px] text-mute"># {id}</span>
      </h2>
      {children}
    </section>
  );
}

function Neofetch() {
  const role = resume.experience[0];
  const first = resume.experience.at(-1) ?? role;
  const edu = resume.education[0];
  const langs = resume.skills.find((s) => /lang/i.test(s.group));
  const rows: [string, string][] = [
    ["role", role.title],
    ["company", `${role.org} · ${role.location}`],
    [
      "uptime",
      first === role
        ? span(role.start, role.end)
        : `${span(first.start, role.end)} · ${/intern/i.test(first.title) ? "intern" : slug(first.title)}\u00a0→\u00a0${slug(role.title)}`,
    ],
    ["stack", role.stack.join("\u00a0· ").toLowerCase()],
    ...(langs
      ? [
          ["langs", langs.items.join("\u00a0· ").toLowerCase()] as [
            string,
            string,
          ],
        ]
      : []),
    ["edu", `${edu.school} · ${edu.detail.replace(/:\s*/, " ")}`],
  ];
  return (
    <div className="grid items-start gap-6 sm:grid-cols-[auto_1fr] sm:gap-10">
      <pre
        aria-hidden
        className="hidden text-sm leading-[1.15] text-blue/50 sm:block"
      >
        {LOGO}
      </pre>
      <div className="min-w-0">
        <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
          {resume.name}
        </h1>
        {resume.tagline && (
          <p className="mt-1 text-[15px] text-mute">{resume.tagline}</p>
        )}
        <hr className="my-3 w-64 border-0 border-t border-dashed border-faint" />
        <p className="mb-4 max-w-prose text-[15px] leading-relaxed text-fg/90">
          <Text value={resume.summary} />
        </p>
        <dl className="text-[15px] leading-relaxed">
          {rows.map(([k, v]) => (
            <div
              key={k}
              className="grid grid-cols-[4.75rem_1fr] gap-2 sm:grid-cols-[6rem_1fr]"
            >
              <dt className="font-semibold text-blue">{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        <div aria-hidden className="mt-3 flex opacity-60">
          {COLOR_BLOCKS.map((c) => (
            <i key={c} className="h-3.5 w-6" style={{ background: c }} />
          ))}
        </div>
      </div>
    </div>
  );
}

function Links() {
  const link =
    "rounded-md border border-line bg-white/[0.02] px-3 py-1.5 text-[13px] transition-colors hover:border-blue hover:text-blue";
  return (
    <div className="mt-6 flex flex-wrap gap-2.5">
      <a
        href="/resume.pdf"
        className={`${link} border-blue/60 bg-blue/25 font-semibold text-blue`}
      >
        ↓ resume.pdf
      </a>
      <a href={`mailto:${resume.email}`} className={link}>
        {resume.email}
      </a>
      {resume.links.map((l) => (
        <a key={l.url} href={l.url} className={link}>
          {l.label}
        </a>
      ))}
    </div>
  );
}

function Impact() {
  if (!resume.impact.length) return null;
  return (
    <Section id="highlights">
      <ul className="space-y-2 text-[15px]">
        {resume.impact.map((i) => (
          <li
            key={i.label}
            className="grid grid-cols-[5.5rem_1fr] gap-x-3 sm:grid-cols-[3.75rem_6.5rem_1fr]"
          >
            <span className="hidden text-green sm:inline">[ ok ]</span>
            <span className="text-xl leading-6 font-extrabold text-yellow">
              {i.value}
            </span>
            <span>
              {i.label}
              {i.context && <span className="text-fg/75"> — {i.context}</span>}
            </span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function Experience() {
  return (
    <Section id="career">
      <ol className="max-w-[80ch] space-y-10">
        {resume.experience.map((role, i) => {
          const promoted = resume.experience[i + 1]?.org === role.org;
          return (
            <li key={hash(role)}>
              <p className="text-sm">
                <span className="text-yellow/60">commit {hash(role)}</span>{" "}
                {i === 0 && (
                  <span className="text-cyan">(HEAD → {slug(role.title)})</span>
                )}{" "}
                {promoted && (
                  <span className="whitespace-nowrap text-pink">
                    (promoted)
                  </span>
                )}
              </p>
              <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-4">
                <h3 className="text-lg font-bold">
                  {role.title} <span className="text-mute">@</span>{" "}
                  <span className="text-blue">{role.org}</span>
                </h3>
                <p className="text-[13px] text-mute">
                  {short(role.start)} – {short(role.end)} ·{" "}
                  {span(role.start, role.end)}
                </p>
              </div>
              <p className="text-[13px] text-mute">
                {role.location.toLowerCase()} ·{" "}
                <span className="text-purple">
                  {role.stack.join(" ").toLowerCase()}
                </span>
              </p>
              <ul className="mt-3 space-y-2 text-[15px] leading-6 text-fg/75 sm:space-y-3 sm:leading-7">
                {role.points.map((p) => (
                  <li key={text(p)} className="flex gap-3">
                    <span className="select-none text-green">+</span>
                    <span>
                      <Text value={p} />
                    </span>
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ol>
    </Section>
  );
}

function Projects() {
  return (
    <Section id="projects">
      <ul className="grid gap-5 sm:grid-cols-2">
        {resume.projects.map((p) => (
          <li key={p.name}>
            <a href={p.url} className="group font-bold text-blue">
              {p.name.toLowerCase()}/{" "}
              <span className="text-[13px] font-normal text-mute group-hover:text-blue">
                ↗ github
              </span>
            </a>
            {p.points.map((pt) => (
              <p
                key={text(pt)}
                className="mt-1 text-[15px] leading-relaxed text-fg/75"
              >
                <Text value={pt} />
              </p>
            ))}
            <p className="mt-1 text-[13px] text-purple">
              {p.stack.join(" · ").toLowerCase()}
            </p>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function Skills() {
  return (
    <Section id="skills">
      <dl className="space-y-2 text-[15px] leading-relaxed">
        {resume.skills.map((s) => (
          <div
            key={s.group}
            className="sm:grid sm:grid-cols-[10rem_1fr] sm:gap-2"
          >
            <dt className="text-blue sm:flex sm:justify-between sm:pr-3">
              {slug(s.group).replace(/-&-/, "_")}{" "}
              <span className="text-faint">=</span>
            </dt>
            <dd className="max-w-[72ch]">
              <span className="text-faint">[</span>
              {s.items.map((item, j) => (
                <span key={item}>
                  <span className="text-fg/90">{item}</span>
                  {j < s.items.length - 1 && (
                    <span className="text-faint">, </span>
                  )}
                </span>
              ))}
              <span className="text-faint">]</span>
            </dd>
          </div>
        ))}
      </dl>
    </Section>
  );
}

function Education() {
  return (
    <Section id="education">
      <div className="space-y-2 text-[15px] leading-relaxed">
        {resume.education.map((e) => (
          <p key={e.school}>
            <span className="text-cyan">◆</span>{" "}
            <span className="font-bold">{e.school}</span> — {e.degree} ·{" "}
            <span className="text-fg">{e.detail}</span>{" "}
            <span className="text-mute">· {short(e.date)}</span>
          </p>
        ))}
        {resume.achievements.map((a) => (
          <p key={text(a.text)}>
            <span className="text-mute">★</span> <Text value={a.text} />{" "}
            {a.date && <span className="text-mute">· {short(a.date)}</span>}
          </p>
        ))}
      </div>
    </Section>
  );
}

export default function Home() {
  const role = resume.experience[0];
  return (
    <main className="px-3 py-6 sm:px-6 sm:py-14">
      <div className="mx-auto max-w-5xl overflow-clip rounded-xl border border-line bg-win shadow-[0_0_0_1px_rgb(124_196_255/0.04),0_30px_90px_-20px_rgb(0_0_0/0.8)]">
        <div className="flex items-center gap-2 border-b border-line bg-bar px-4 py-3">
          <i className="size-3 rounded-full bg-[#ff5f57]" />
          <i className="size-3 rounded-full bg-[#febc2e]" />
          <i className="size-3 rounded-full bg-[#28c840]" />
          <p className="flex-1 truncate text-center text-[13px] text-mute">
            {resume.name.split(" ")[0].toLowerCase()}@{role.org.toLowerCase()} —
            ~/portfolio — zsh
          </p>
        </div>
        <div className="px-5 py-7 text-[15px] sm:px-8 sm:py-9">
          <Cmd>neofetch</Cmd>
          <div className="relative">
            <Neofetch />
            <Links />
            <Thor />
          </div>
          <Impact />
          <Experience />
          <Projects />
          <Skills />
          <Education />
          <Cmd>
            mail{" "}
            <a
              href={`mailto:${resume.email}`}
              className="text-blue underline-offset-4 hover:underline"
            >
              {resume.email}
            </a>{" "}
            <span className="cursor" />
          </Cmd>
        </div>
        <nav
          aria-label="Sections"
          className="sticky bottom-0 z-10 flex items-center gap-4 overflow-x-auto border-t border-line bg-bar/95 px-4 py-2 text-[13px] whitespace-nowrap text-mute backdrop-blur"
        >
          <span className="bg-green/70 px-1.5 font-semibold text-bg">zsh</span>
          <span className="hidden gap-4 sm:flex">
            {SECTIONS.map((s, i) => (
              <a key={s.id} href={`#${s.id}`} className="hover:text-fg">
                <span className="text-faint">[{i + 1}]</span> {s.id}
              </a>
            ))}
          </span>
          <span className="ml-auto flex gap-4">
            <a href="/resume.pdf" className="text-blue hover:underline">
              resume.pdf
            </a>
            <a
              href={`mailto:${resume.email}`}
              className="text-blue hover:underline"
            >
              mail
            </a>
          </span>
        </nav>
      </div>
      <footer className="mx-auto mt-6 max-w-5xl text-center text-[13px] text-faint">
        generated from <span className="text-mute">resume.tex</span> · built{" "}
        {builtAt
          .toLocaleDateString("en-GB", {
            day: "numeric",
            month: "short",
            year: "numeric",
          })
          .toLowerCase()}{" "}
      </footer>
    </main>
  );
}

import assert from "node:assert/strict";
import { test } from "node:test";
import { loadResume, parseMeta, parseResume, rich, text } from "./resume.ts";

test("parses the real resume.tex", () => {
  const r = loadResume();
  assert.equal(r.name, "Shivansh Aggarwal");
  assert.match(r.email, /@/);
  assert.ok(r.links.some((l) => l.label === "github"));
  assert.ok(r.experience.length >= 2);
  for (const role of r.experience) {
    assert.ok(
      role.org && role.title && role.start && role.points.length,
      `incomplete role ${role.title}`,
    );
  }
  assert.ok(r.projects.every((p) => p.name && p.url.startsWith("https://")));
  assert.ok(r.skills.every((s) => s.items.length));
  assert.ok(r.impact.length && r.impact.every((i) => i.value && i.label));
  const strings: string[] = [];
  JSON.stringify(r, (_k, v) => {
    if (typeof v === "string") strings.push(v);
    return v;
  });
  assert.deepEqual(
    strings.filter((s) => /\\[a-zA-Z]|\$\|\$|[{}]/.test(s)),
    [],
    "leftover LaTeX",
  );
});

test("bold, escapes and missing sections", () => {
  assert.deepEqual(rich(String.raw`Cut \textbf{40--50\%} in $\sim$2s`), [
    { text: "Cut ", bold: false },
    { text: "40–50%", bold: true },
    { text: " in ~2s", bold: false },
  ]);
  const tex = String.raw`\begin{document}{\LARGE \scshape A B}
\section{Summary}\small{hi}`;
  assert.throws(
    () => parseResume(tex),
    /missing \\section\{professional experience\}/,
  );
});

test("%! meta lines", () => {
  const meta = parseMeta(
    "%! tagline a · b\n%! impact 100+ | users | ctx\n% plain comment\n%! impact 0 | rows lost",
  );
  assert.equal(meta.tagline, "a · b");
  assert.deepEqual(meta.impact, [
    { value: "100+", label: "users", context: "ctx" },
    { value: "0", label: "rows lost", context: "" },
  ]);
});

test("text() flattens rich segments", () => {
  assert.equal(
    text([{ text: "a " }, { text: "40–50%", bold: true }, { text: " b" }]),
    "a 40–50% b",
  );
});

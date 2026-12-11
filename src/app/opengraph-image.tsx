import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { loadResume } from "@/lib/resume";

const resume = loadResume();
const role = resume.experience[0];

export const alt = `${resume.name} · ${role.title} @ ${role.org}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const [bold, regular] = await Promise.all([
  readFile(join(process.cwd(), "assets/JetBrainsMono-Bold.ttf")),
  readFile(join(process.cwd(), "assets/JetBrainsMono-Regular.ttf")),
]);

export default function Image() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        background: "#0a0e16",
        color: "#eaf0f8",
        fontFamily: "JetBrains Mono",
        padding: "56px 72px",
      }}
    >
      <div style={{ display: "flex", gap: 12 }}>
        {["#ff5f57", "#febc2e", "#28c840"].map((c) => (
          <div
            key={c}
            style={{ width: 18, height: 18, borderRadius: 9, background: c }}
          />
        ))}
      </div>
      <div
        style={{
          display: "flex",
          marginTop: 48,
          fontSize: 26,
          color: "#9fadc2",
        }}
      >
        <span style={{ color: "#6ff0a0" }}>❯</span>&nbsp;neofetch
      </div>
      <div
        style={{
          display: "flex",
          marginTop: 20,
          fontSize: 76,
          fontWeight: 700,
          letterSpacing: -2,
        }}
      >
        {resume.name}
      </div>
      <div
        style={{
          display: "flex",
          marginTop: 8,
          fontSize: 32,
          color: "#9fadc2",
        }}
      >
        {role.title} @&nbsp;<span style={{ color: "#7cc4ff" }}>{role.org}</span>
      </div>
      <div style={{ display: "flex", gap: 40, marginTop: "auto" }}>
        {resume.impact.slice(0, 3).map((i) => (
          <div
            key={i.label}
            style={{ display: "flex", flexDirection: "column", width: 330 }}
          >
            <div
              style={{
                display: "flex",
                fontSize: 52,
                fontWeight: 700,
                color: "#ffd166",
              }}
            >
              {i.value}
            </div>
            <div
              style={{
                display: "flex",
                fontSize: 21,
                color: "#9fadc2",
                lineHeight: 1.35,
              }}
            >
              {i.label}
            </div>
          </div>
        ))}
      </div>
    </div>,
    {
      ...size,
      fonts: [
        { name: "JetBrains Mono", data: regular, style: "normal", weight: 400 },
        { name: "JetBrains Mono", data: bold, style: "normal", weight: 700 },
      ],
    },
  );
}

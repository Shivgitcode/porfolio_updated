"use client";

import { useEffect, useRef } from "react";

type Point = [number, number];
type Cue =
  | "charge"
  | "black"
  | "white"
  | "bolt"
  | "strike"
  | "calm"
  | "out"
  | "travel"
  | "drop"
  | "slam"
  | "shatter";
type Step = [Frame | null, number, Cue?];
type Bit = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  g: number;
  life: number;
  size: number;
  color: string;
};

const SHEET = "/thor-sheet.png";
const FW = 53;
const FH = 44;
const FEET = 42;
const BELOW = 56;
const UNIT = 1000 / 24;
const CYAN = "#56d4dd";
const SPARK_COLORS = ["#ffffff", "#bff6ff", "#6cb6ff", CYAN];
const ROCK_COLORS = ["#5d6b84", "#9fadc2", "#3a4560", "#d6deea"];

// [sheet index, axe head x, axe head y] in frame pixels
const FRAMES = {
  idle0: [0, 10, 21],
  idle1: [1, 10, 21],
  idle2: [2, 10, 21],
  idle3: [3, 10, 21],
  blink: [4, 10, 21],
  crouch: [5, 8, 25],
  cock: [6, 6, 29],
  raise: [7, 13, 14],
  over: [8, 24, 8],
  up0: [9, 21, 8],
  up1: [10, 21, 8],
  swing: [11, 38, 18],
  strike: [12, 43, 33],
  follow: [13, 43, 37],
  hold0: [14, 43, 33],
  hold1: [15, 43, 33],
  back: [16, 34, 15],
  home: [17, 14, 15],
  land: [18, 8, 39],
  rise: [19, 6, 32],
} as const;
type Frame = keyof typeof FRAMES;

// durations are in 1/24 s: ones for smears and impacts, long holds for anticipation
const STRIKE: Step[] = [
  ["crouch", 4],
  ["cock", 10],
  ["raise", 1],
  ["over", 2, "charge"],
  ["up0", 4],
  ["up1", 4],
  ["up0", 4],
  ["up1", 4],
  ["up0", 4],
  ["up1", 4],
  ["up0", 2, "black"],
  ["up0", 2, "white"],
  ["up0", 3, "bolt"],
  ["swing", 1],
  ["strike", 2, "strike"],
  ["follow", 2],
  ["hold0", 3],
  ["hold1", 3],
  ["hold0", 3],
  ["hold1", 3],
  ["hold0", 3],
  ["hold1", 3, "calm"],
  ["back", 2],
  ["home", 3],
];

const TELEPORT: Step[] = [
  ["crouch", 6],
  ["crouch", 2, "out"],
  [null, 2, "travel"],
  [null, 1, "drop"],
  ["land", 1, "slam"],
  ["land", 2, "shatter"],
  ["land", 10],
  ["rise", 4],
  ["crouch", 3],
];

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(xs: readonly T[]) =>
  xs[Math.floor(Math.random() * xs.length)];

function idle(): Step[] {
  const cycles = 3 + Math.floor(Math.random() * 3);
  const steps: Step[] = [];
  for (let i = 0; i < cycles; i++) {
    if (Math.random() < 0.5) steps.push(["blink", 3], ["idle0", 5]);
    else steps.push(["idle0", 8]);
    steps.push(["idle1", 8], ["idle2", 8], ["idle3", 8]);
  }
  return steps;
}

function zigzag(a: Point, b: Point, spread: number, out: Point[]) {
  if (spread < 2) {
    out.push(b);
    return;
  }
  const mid: Point = [
    (a[0] + b[0]) / 2 + rand(-spread, spread) / 2,
    (a[1] + b[1]) / 2 + rand(-spread, spread) / 4,
  ];
  zigzag(a, mid, spread / 2, out);
  zigzag(mid, b, spread / 2, out);
}

function boltPath(a: Point, b: Point): Point[] {
  const out: Point[] = [a];
  zigzag(a, b, Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.5, out);
  return out;
}

function crack(from: Point, dir: number): Point[] {
  const pts: Point[] = [from];
  let [x, y] = from;
  const len = rand(14, 30);
  while (Math.abs(x - from[0]) < len) {
    x += dir * rand(2, 4);
    y = Math.min(from[1] + 3, Math.max(from[1], y + rand(-1, 1.5)));
    pts.push([x, y]);
  }
  return pts;
}

function tinted(img: HTMLImageElement, color: string) {
  const c = document.createElement("canvas");
  c.width = img.width;
  c.height = img.height;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("2d canvas unavailable");
  ctx.drawImage(img, 0, 0);
  ctx.globalCompositeOperation = "source-in";
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, c.width, c.height);
  return c;
}

function play(
  canvas: HTMLCanvasElement,
  cell: HTMLElement,
  img: HTMLImageElement,
  still: boolean,
  onFrame: (id: number) => void,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};
  const white = tinted(img, "#ffffff");
  const black = tinted(img, "#000000");
  const aura = tinted(img, CYAN);

  let W = 0;
  let H = 0;
  let ground = 0;
  let minX = 0;
  let maxX = 0;
  let posX = 0;
  const fit = () => {
    W = Math.floor(cell.clientWidth / 2);
    H = Math.floor((cell.clientHeight + BELOW) / 2);
    canvas.width = W;
    canvas.height = H;
    canvas.style.width = `${W * 2}px`;
    canvas.style.height = `${H * 2}px`;
    ground = H - 8;
    const box = cell.getBoundingClientRect();
    const rects = [...cell.querySelectorAll("a, i")].map((el) =>
      el.getBoundingClientRect(),
    );
    const range = document.createRange();
    const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      range.selectNodeContents(n);
      rects.push(...range.getClientRects());
    }
    const top = box.top + (ground - FEET) * 2;
    const textRight = Math.max(
      0,
      ...rects
        .filter((r) => r.width && r.bottom > top)
        .map((r) => r.right - box.left),
    );
    maxX = W - FW;
    minX = Math.min(maxX, Math.ceil(textRight / 2) + 2);
    posX = Math.min(maxX, Math.max(minX, posX || maxX));
  };
  fit();

  let queue: Step[] = idle();
  let step = queue.shift() as Step;
  let left = step[1];
  let acting = false;
  let tick = 0;
  let charged = false;
  let shake = 0;
  let flash = 0;
  let impact: { mode: "black" | "white"; at: Point } | null = null;
  let bolt: Point[] | null = null;
  let boltLeft = 0;
  let beam: { x: number; top: number; bottom: number; left: number } | null =
    null;
  let ring: { x: number; y: number; r: number; flat: number } | null = null;
  let cracks: { pts: Point[]; life: number }[] = [];
  let crackle: Point[][] = [];
  let bits: Bit[] = [];

  const origin = (): Point => [posX, ground - FEET];
  const feet = (): Point => [posX + 22, ground];
  const axe = (): Point => {
    const [, x, y] = FRAMES[step[0] ?? "idle0"];
    const [ox, oy] = origin();
    return [ox + x, oy + y];
  };
  const spray = (
    [x, y]: Point,
    n: number,
    speed: number,
    colors = SPARK_COLORS,
    g = 0.15,
    up = false,
  ) => {
    for (let i = 0; i < n; i++) {
      const a = up
        ? rand(-Math.PI * 0.9, -Math.PI * 0.1)
        : rand(0, Math.PI * 2);
      const v = rand(0.6, speed);
      bits.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        g,
        life: Math.floor(rand(5, up ? 18 : 9)),
        size: up ? pick([1, 2, 2]) : 1,
        color: pick(colors),
      });
    }
  };

  const cue = (c: Cue | undefined) => {
    if (c === "charge") charged = true;
    if (c === "calm") charged = false;
    if (c === "black" || c === "white") {
      const [x, y] = axe();
      impact = { mode: c, at: [x, y] };
      bolt ??= boltPath([x + rand(-6, 6), 0], [x, y]);
    }
    if (c === "bolt") {
      impact = null;
      flash = 1;
      boltLeft = 3;
      shake = 3;
      spray(axe(), 10, 2.5);
    }
    if (c === "strike") {
      const [x, y] = axe();
      ring = { x, y, r: 2, flat: 0.45 };
      shake = 5;
      spray([x, y], 22, 3.5);
    }
    if (c === "out") {
      flash = 2;
      const [x, y] = feet();
      beam = { x, top: 0, bottom: y, left: 3 };
      spray([x, y - 14], 14, 2.5);
    }
    if (c === "travel") {
      const from = feet();
      const reach = (maxX - minX) * 0.4;
      posX = Math.round(
        posX - minX > maxX - posX
          ? rand(minX, posX - reach)
          : rand(posX + reach, maxX),
      );
      const to = feet();
      bolt = boltPath([from[0], from[1] - 16], [to[0], to[1] - 16]);
      boltLeft = 2;
    }
    if (c === "drop") {
      const [x, y] = feet();
      bolt = boltPath([x + rand(-8, 8), 0], [x, y]);
      impact = { mode: "white", at: [x, y - 8] };
    }
    if (c === "slam") {
      const [x, y] = feet();
      impact = { mode: "black", at: [x, y - 8] };
    }
    if (c === "shatter") {
      impact = null;
      bolt = null;
      const [x, y] = feet();
      shake = 6;
      ring = { x, y, r: 3, flat: 0.25 };
      cracks = [
        { pts: crack([x, y], -1), life: 60 },
        { pts: crack([x - 2, y + 1], -1), life: 60 },
        { pts: crack([x, y], 1), life: 60 },
        { pts: crack([x + 2, y + 1], 1), life: 60 },
        ...Array.from({ length: 3 }, () => {
          const sx = x + rand(-10, 10);
          return {
            pts: boltPath([sx, y], [sx + rand(-4, 4), y + rand(4, 8)]),
            life: 60,
          };
        }),
      ];
      spray([x, y], 18, 4, ROCK_COLORS, 0.35, true);
      for (let i = 0; i < 12; i++) {
        const dir = i % 2 ? 1 : -1;
        bits.push({
          x: x + dir * rand(2, 8),
          y: y - rand(0, 2),
          vx: dir * rand(0.6, 1.6),
          vy: -rand(0, 0.3),
          g: 0,
          life: Math.floor(rand(8, 14)),
          size: 2,
          color: "rgba(214, 222, 234, 0.45)",
        });
      }
      spray([x, y - 6], 10, 2.5);
    }
  };

  const advance = () => {
    if (--left > 0) return;
    if (!queue.length) {
      acting = !acting;
      const roomy = maxX - minX > 40;
      queue = acting
        ? [...pick(roomy ? [STRIKE, TELEPORT, TELEPORT] : [STRIKE])]
        : idle();
    }
    step = queue.shift() as Step;
    left = step[1];
    cue(step[2]);
  };

  const line = (a: Point, b: Point, dither = false) => {
    let [x0, y0] = [Math.round(a[0]), Math.round(a[1])];
    const [x1, y1] = [Math.round(b[0]), Math.round(b[1])];
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      if (!dither || (x0 + y0) % 2) ctx.fillRect(x0, y0, 1, 1);
      if (x0 === x1 && y0 === y1) return;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x0 += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y0 += sy;
      }
    }
  };
  const path = (
    pts: Point[],
    glow: string | null,
    core: string,
    dither = false,
  ) => {
    if (glow) {
      ctx.fillStyle = glow;
      for (let i = 1; i < pts.length; i++) {
        line([pts[i - 1][0] - 1, pts[i - 1][1]], [pts[i][0] - 1, pts[i][1]]);
        line([pts[i - 1][0] + 1, pts[i - 1][1]], [pts[i][0] + 1, pts[i][1]]);
      }
    }
    ctx.fillStyle = core;
    for (let i = 1; i < pts.length; i++) line(pts[i - 1], pts[i], dither);
  };
  const starburst = ([cx, cy]: Point, color: string) => {
    const spikes = Array.from({ length: 18 }, (_, i) =>
      i % 2 ? rand(9, 13) : rand(19, 24),
    );
    ctx.fillStyle = color;
    for (let y = Math.max(0, cy - 26); y < Math.min(H, cy + 26); y++) {
      for (let x = Math.max(0, cx - 26); x < Math.min(W, cx + 26); x++) {
        const a = (Math.atan2(y - cy, x - cx) + Math.PI) / (Math.PI * 2);
        if (Math.hypot(x - cx, y - cy) < spikes[Math.floor(a * 18) % 18])
          ctx.fillRect(x, y, 1, 1);
      }
    }
  };
  const sprite = (src: CanvasImageSource, dx: number, dy: number) => {
    if (!step[0]) return;
    const [i] = FRAMES[step[0]];
    ctx.drawImage(src, i * FW, 0, FW, FH, dx, dy, FW, FH);
  };

  const draw = () => {
    ctx.clearRect(0, 0, W, H);
    const [ox, oy] = origin();
    const jolt = shake > 0 ? (tick % 2 ? 1 : -1) : 0;
    const x = ox + jolt;
    const y = oy + (shake > 3 ? -jolt : 0);

    if (impact) {
      starburst(impact.at, impact.mode === "black" ? "#000000" : "#ffffff");
      sprite(impact.mode === "black" ? white : black, x, y);
      if (bolt)
        path(bolt, null, impact.mode === "black" ? "#ffffff" : "#000000");
      return;
    }

    for (const c of cracks) path(c.pts, null, "#d6deea", c.life < 18);

    if (charged) {
      const offsets =
        tick % 4 < 2
          ? [
              [-1, 0],
              [1, 0],
              [0, -1],
              [0, 1],
              [-1, -1],
              [1, -1],
            ]
          : [
              [-1, 0],
              [1, 0],
              [0, -1],
              [0, 1],
            ];
      for (const [dx, dy] of offsets) sprite(aura, x + dx, y + dy);
    }
    sprite(flash > 0 ? white : img, x, y);

    if (beam) {
      ctx.fillStyle = CYAN;
      ctx.fillRect(beam.x - 2, beam.top, 5, beam.bottom - beam.top);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(beam.x - 1, beam.top, 3, beam.bottom - beam.top);
    }
    if (bolt && boltLeft > 0) path(bolt, CYAN, "#ffffff");
    for (const c of crackle) path(c, null, pick(["#ffffff", "#bff6ff"]));

    if (ring) {
      ctx.fillStyle = "#bff6ff";
      for (let a = 0; a < Math.PI * 2; a += 1 / ring.r) {
        ctx.fillRect(
          Math.round(ring.x + Math.cos(a) * ring.r),
          Math.round(ring.y + Math.sin(a) * ring.r * ring.flat),
          1,
          1,
        );
      }
    }
    for (const b of bits) {
      ctx.fillStyle = b.color;
      ctx.fillRect(Math.round(b.x), Math.round(b.y), b.size, b.size);
    }
  };

  const onTwos = () => {
    crackle = [];
    if (charged) {
      const [ax, ay] = axe();
      const raised = step[0]?.startsWith("up") ?? false;
      for (let i = 0; i < (raised ? 3 : 1); i++) {
        const a = rand(0, Math.PI * 2);
        const len = rand(4, 8);
        crackle.push(
          boltPath([ax, ay], [ax + Math.cos(a) * len, ay + Math.sin(a) * len]),
        );
      }
      if (raised) {
        const [ox, oy] = origin();
        bits.push({
          x: ox + rand(14, 40),
          y: oy + rand(28, 42),
          vx: 0,
          vy: -rand(1.5, 3),
          g: 0,
          life: 5,
          size: 1,
          color: pick(SPARK_COLORS),
        });
      }
    }
    for (const b of bits) {
      b.x += b.vx * 2;
      b.y += b.vy * 2;
      b.vy += b.g * 2;
      b.life -= 2;
    }
    bits = bits.filter((b) => b.life > 0);
    for (const c of cracks) c.life -= 2;
    cracks = cracks.filter((c) => c.life > 0);
    if (ring) {
      ring.r += 4;
      if (ring.r > 26) ring = null;
    }
  };

  const update = () => {
    tick++;
    advance();
    if (tick % 2 === 0) onTwos();
    shake = Math.max(0, shake - 1);
    flash = Math.max(0, flash - 1);
    boltLeft = Math.max(0, boltLeft - 1);
    if (beam && --beam.left <= 0) beam = null;
    if (!boltLeft && !impact) bolt = null;
  };

  const resize = new ResizeObserver(() => {
    fit();
    draw();
  });
  resize.observe(cell);

  if (!still) {
    let last = performance.now();
    let acc = 0;
    const loop = (now: number) => {
      acc = Math.min(acc + Math.max(0, now - last), UNIT * 4);
      last = now;
      let dirty = false;
      while (acc >= UNIT) {
        acc -= UNIT;
        update();
        dirty = true;
      }
      if (dirty) draw();
      onFrame(requestAnimationFrame(loop));
    };
    onFrame(requestAnimationFrame(loop));
  }
  draw();
  return () => resize.disconnect();
}

export default function Thor() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const cell = canvas?.parentElement;
    if (!canvas || !cell) return;
    let raf = 0;
    let stop = () => {};
    let disposed = false;
    const img = new Image();
    img.onload = () => {
      if (disposed) return;
      stop = play(
        canvas,
        cell,
        img,
        window.matchMedia("(prefers-reduced-motion: reduce)").matches,
        (id) => {
          raf = id;
        },
      );
    };
    img.src = SHEET;
    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      stop();
    };
  }, []);

  return (
    <canvas
      ref={ref}
      aria-hidden
      className="pointer-events-none absolute top-0 left-0 hidden [image-rendering:pixelated] lg:block"
    />
  );
}

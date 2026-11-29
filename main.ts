// news-image-20261128 — sums up Saturday 28 November 2026 world news in one image.
// Pure Node standard library: draws a 1024x1024 newspaper-style front page into a
// pixel buffer (with a hand-written 5x7 bitmap font) and encodes it as a PNG
// (hand-written PNG chunks + CRC32, zlib from node:zlib). No network, no files
// read, no randomness, no clock: the same bytes come out of every run.
//
// Stories (all reported on 28 Nov 2026):
//  1. Gulf: US forces disable a ship in the Gulf of Oman; Iran vows to defy the
//     Hormuz blockade; Saudi Arabia shoots down a Houthi missile at Riyadh;
//     Iran's rial falls to a record low.
//  2. Gaza: Israeli strike on a Gaza City clinic kills two MSF staff; six more
//     killed at Nasser Hospital.
//  3. Ukraine: Zelenskyy rebukes Trump for calling Putin his "friend"; Kyiv
//     unveils a new laser weapon that shot down a drone.
//  4. Taiwan: local elections — KMT holds Taipei, DPP gains to 10 of 22 seats;
//     voters back dropping the nuclear-free energy policy.
//  5. Afghanistan: mining explosives stored beside a school blow up in Kunar —
//     7 pupils killed, about 100 hurt.
//  6. New York: the 100th Macy's Thanksgiving Day Parade marches, two days late
//     after a storm forced the first weather postponement ever; 400,000 still
//     without power across the US.
// Also today (footer): Spain votes Sunday; protests in Tirana; Kenya cult
// verdict; Victoria, Australia: Coalition wins; Falklands oil ruling;
// UK welfare hit by a cyberattack.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";

const W = 1024;
const H = 1024;

// ---------------------------------------------------------------- palette
const CREAM: RGBA = [247, 242, 230, 255];
const PAPER: RGBA = [255, 255, 255, 255];
const INK: RGBA = [26, 26, 26, 255];
const NAVY: RGBA = [22, 38, 63, 255];
const GOLD: RGBA = [201, 162, 39, 255];
const RED: RGBA = [179, 38, 30, 255];
const BLUE: RGBA = [29, 78, 216, 255];
const GREEN: RGBA = [21, 128, 61, 255];
const AMBER: RGBA = [180, 83, 9, 255];
const PURPLE: RGBA = [109, 40, 217, 255];
const BORDER: RGBA = [216, 208, 188, 255];
const MUTED: RGBA = [90, 84, 70, 255];
const LIGHTBLUE: RGBA = [219, 234, 254, 255];
const LIGHTRED: RGBA = [254, 226, 226, 255];
const BROWN: RGBA = [120, 72, 20, 255];

type RGBA = [number, number, number, number];

// ---------------------------------------------------------------- pixels
const px = new Uint8Array(W * H * 4);

function setPixel(x: number, y: number, c: RGBA): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 4;
  px[i] = c[0];
  px[i + 1] = c[1];
  px[i + 2] = c[2];
  px[i + 3] = c[3];
}

function fillRect(x: number, y: number, w: number, h: number, c: RGBA): void {
  const x0 = Math.max(0, x);
  const y0 = Math.max(0, y);
  const x1 = Math.min(W, x + w);
  const y1 = Math.min(H, y + h);
  for (let yy = y0; yy < y1; yy++) {
    for (let xx = x0; xx < x1; xx++) {
      const i = (yy * W + xx) * 4;
      px[i] = c[0];
      px[i + 1] = c[1];
      px[i + 2] = c[2];
      px[i + 3] = c[3];
    }
  }
}

function strokeRect(x: number, y: number, w: number, h: number, t: number, c: RGBA): void {
  fillRect(x, y, w, t, c);
  fillRect(x, y + h - t, w, t, c);
  fillRect(x, y, t, h, c);
  fillRect(x + w - t, y, t, h, c);
}

// Bresenham line, thickness in pixels.
function drawLine(x0: number, y0: number, x1: number, y1: number, t: number, c: RGBA): void {
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  let x = x0;
  let y = y0;
  const half = Math.floor(t / 2);
  for (let guard = 0; guard < 4096; guard++) {
    fillRect(x - half, y - half, t, t, c);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
}

function fillCircle(cx: number, cy: number, r: number, c: RGBA): void {
  for (let dy = -r; dy <= r; dy++) {
    const dx = Math.floor(Math.sqrt(Math.max(0, r * r - dy * dy)));
    fillRect(cx - dx, cy + dy, dx * 2 + 1, 1, c);
  }
}

function fillEllipse(cx: number, cy: number, rx: number, ry: number, c: RGBA): void {
  for (let dy = -ry; dy <= ry; dy++) {
    const t = 1 - (dy * dy) / (ry * ry);
    const dx = Math.floor(rx * Math.sqrt(Math.max(0, t)));
    fillRect(cx - dx, cy + dy, dx * 2 + 1, 1, c);
  }
}

function fillTriangle(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  c: RGBA,
): void {
  const minX = Math.max(0, Math.min(ax, bx, cx));
  const maxX = Math.min(W - 1, Math.max(ax, bx, cx));
  const minY = Math.max(0, Math.min(ay, by, cy));
  const maxY = Math.min(H - 1, Math.max(ay, by, cy));
  const d = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  if (d === 0) return;
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const w0 = ((bx - x) * (cy - y) - (by - y) * (cx - x)) / d;
      const w1 = ((cx - x) * (ay - y) - (cy - y) * (ax - x)) / d;
      const w2 = 1 - w0 - w1;
      if (w0 >= 0 && w1 >= 0 && w2 >= 0) setPixel(x, y, c);
    }
  }
}

// ---------------------------------------------------------------- 5x7 font
// Each glyph is 7 rows of 5 cells; "#" is ink, "0" is empty.
const FONT: Record<string, string[]> = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01110", "10001", "10000", "10111", "10001", "10001", "01111"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
  J: ["00111", "00010", "00010", "00010", "00010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
  "3": ["11111", "00010", "00100", "00010", "00001", "10001", "01110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
  ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
  ",": ["00000", "00000", "00000", "00000", "01100", "00100", "01000"],
  "-": ["00000", "00000", "00000", "01110", "00000", "00000", "00000"],
  "'": ["00100", "00100", "01000", "00000", "00000", "00000", "00000"],
  "/": ["00001", "00010", "00010", "00100", "01000", "01000", "10000"],
  ":": ["00000", "01100", "01100", "00000", "01100", "01100", "00000"],
  ";": ["00000", "01100", "01100", "00000", "01100", "00100", "01000"],
  "!": ["00100", "00100", "00100", "00100", "00100", "00000", "00100"],
  "?": ["01110", "10001", "00001", "00110", "00100", "00000", "00100"],
  "(": ["00010", "00100", "01000", "01000", "01000", "00100", "00010"],
  ")": ["01000", "00100", "00010", "00010", "00010", "00100", "01000"],
  "+": ["00000", "00100", "00100", "11111", "00100", "00100", "00000"],
  "=": ["00000", "00000", "11111", "00000", "11111", "00000", "00000"],
  "&": ["01100", "10010", "10100", "01000", "10101", "10010", "01101"],
  "%": ["11001", "10010", "00010", "00100", "01000", "10010", "10011"],
  '"': ["01010", "01010", "00000", "00000", "00000", "00000", "00000"],
};

const BLANK = ["00000", "00000", "00000", "00000", "00000", "00000", "00000"];

function normalize(text: string): string {
  return text
    .toUpperCase()
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/•/g, "-");
}

function textWidth(text: string, scale: number): number {
  return normalize(text).length * 6 * scale - scale;
}

function drawText(text: string, x: number, y: number, scale: number, c: RGBA): void {
  const s = normalize(text);
  for (let ci = 0; ci < s.length; ci++) {
    const g = FONT[s[ci]] ?? BLANK;
    const ox = x + ci * 6 * scale;
    for (let r = 0; r < 7; r++) {
      const row = g[r];
      for (let col = 0; col < 5; col++) {
        if (row[col] === "1") fillRect(ox + col * scale, y + r * scale, scale, scale, c);
      }
    }
  }
}

function drawTextCentered(text: string, cx: number, y: number, scale: number, c: RGBA): void {
  drawText(text, cx - Math.floor(textWidth(text, scale) / 2), y, scale, c);
}

function drawLines(lines: string[], x: number, y: number, scale: number, lh: number, c: RGBA): void {
  for (let i = 0; i < lines.length; i++) drawText(lines[i], x, y + i * lh, scale, c);
}

// ---------------------------------------------------------------- icons
// Each icon is drawn inside a 100x100 box whose top-left is (ix, iy).
function iconShip(ix: number, iy: number): void {
  fillRect(ix + 46, iy + 14, 4, 48, NAVY); // mast
  fillTriangle(ix + 50, iy + 10, ix + 50, iy + 24, ix + 68, iy + 17, RED); // flag
  fillTriangle(ix + 50, iy + 22, ix + 50, iy + 58, ix + 78, iy + 58, PAPER); // sail
  strokeRect(ix + 50, iy + 22, 28, 36, 2, NAVY);
  fillTriangle(ix + 8, iy + 62, ix + 92, iy + 62, ix + 80, iy + 80, NAVY); // hull
  fillTriangle(ix + 8, iy + 62, ix + 80, iy + 80, ix + 20, iy + 80, NAVY);
  drawLine(ix + 6, iy + 88, ix + 94, iy + 88, 3, BLUE);
  drawLine(ix + 16, iy + 95, ix + 84, iy + 95, 3, BLUE);
}

function iconClinic(ix: number, iy: number): void {
  fillRect(ix + 20, iy + 16, 60, 60, RED);
  fillRect(ix + 44, iy + 24, 12, 44, PAPER); // cross
  fillRect(ix + 28, iy + 40, 44, 12, PAPER);
  drawLine(ix + 10, iy + 88, ix + 90, iy + 88, 3, MUTED);
  drawLine(ix + 10, iy + 95, ix + 90, iy + 95, 3, MUTED);
}

function iconLaser(ix: number, iy: number): void {
  const cx = ix + 42;
  const cy = iy + 46;
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4;
    const x2 = Math.round(cx + 26 * Math.cos(a));
    const y2 = Math.round(cy + 26 * Math.sin(a));
    drawLine(cx, cy, x2, y2, 3, AMBER);
  }
  fillCircle(cx, cy, 8, RED);
  drawLine(cx + 8, cy, ix + 94, cy - 8, 4, RED); // beam
  fillTriangle(ix + 88, cy - 14, ix + 88, cy - 2, ix + 98, cy - 8, RED);
  drawLine(ix + 10, iy + 88, ix + 90, iy + 88, 3, MUTED);
}

function iconBallot(ix: number, iy: number): void {
  fillRect(ix + 38, iy + 12, 24, 32, PAPER);
  strokeRect(ix + 38, iy + 12, 24, 32, 2, NAVY);
  drawLine(ix + 44, iy + 40, ix + 44, iy + 52, 3, GREEN); // check
  drawLine(ix + 44, iy + 52, ix + 58, iy + 28, 3, GREEN);
  fillRect(ix + 22, iy + 52, 56, 36, BLUE);
  fillRect(ix + 38, iy + 50, 24, 5, INK); // slot
  fillRect(ix + 30, iy + 66, 40, 4, PAPER);
  fillRect(ix + 30, iy + 76, 26, 4, PAPER);
}

function iconSchool(ix: number, iy: number): void {
  fillTriangle(ix + 8, iy + 46, ix + 50, iy + 14, ix + 92, iy + 46, AMBER); // roof
  fillRect(ix + 18, iy + 46, 64, 42, PAPER);
  strokeRect(ix + 18, iy + 46, 64, 42, 2, NAVY);
  fillRect(ix + 44, iy + 62, 12, 26, NAVY); // door
  fillRect(ix + 26, iy + 54, 10, 10, LIGHTBLUE);
  fillRect(ix + 64, iy + 54, 10, 10, LIGHTBLUE);
  drawLine(ix + 10, iy + 95, ix + 90, iy + 95, 3, MUTED);
}

function iconBalloon(ix: number, iy: number): void {
  fillEllipse(ix + 50, iy + 36, 30, 34, RED);
  fillEllipse(ix + 50, iy + 36, 18, 34, [214, 48, 49, 255]);
  drawLine(ix + 38, iy + 66, ix + 44, iy + 82, 2, INK);
  drawLine(ix + 62, iy + 66, ix + 56, iy + 82, 2, INK);
  drawLine(ix + 50, iy + 68, ix + 50, iy + 82, 2, INK);
  fillRect(ix + 40, iy + 82, 20, 12, BROWN);
  fillCircle(ix + 14, iy + 22, 3, GOLD);
  fillCircle(ix + 86, iy + 16, 3, GOLD);
}

// ---------------------------------------------------------------- layout
interface Panel {
  tag: string;
  color: RGBA;
  headline: string;
  body: string[];
  icon: (ix: number, iy: number) => void;
  bg: RGBA;
}

const GRID: Panel[] = [
  {
    tag: "GAZA",
    color: RED,
    headline: "GAZA CLINIC STRIKE",
    body: [
      "ISRAELI STRIKE ON A GAZA",
      "CITY CLINIC KILLS TWO",
      "DOCTORS WITHOUT BORDERS",
      "STAFF; SIX MORE DIE AT",
      "NASSER HOSPITAL.",
    ],
    icon: iconClinic,
    bg: LIGHTRED,
  },
  {
    tag: "UKRAINE",
    color: BLUE,
    headline: "UKRAINE'S LASER DEBUT",
    body: [
      "ZELENSKYY REBUKES TRUMP",
      "FOR CALLING PUTIN HIS",
      "'FRIEND'; KYIV UNVEILS A",
      "NEW LASER WEAPON THAT",
      "SHOT DOWN A DRONE.",
    ],
    icon: iconLaser,
    bg: LIGHTBLUE,
  },
  {
    tag: "TAIWAN",
    color: GREEN,
    headline: "TAIWAN VOTES",
    body: [
      "KMT HOLDS TAIPEI AS THE",
      "DPP GAINS TO 10 OF 22",
      "SEATS; VOTERS BACK",
      "DROPPING THE NUCLEAR-",
      "FREE ENERGY POLICY.",
    ],
    icon: iconBallot,
    bg: PAPER,
  },
  {
    tag: "AFGHANISTAN",
    color: AMBER,
    headline: "KUNAR SCHOOL BLAST",
    body: [
      "7 PUPILS KILLED, ABOUT",
      "100 HURT AS MINING",
      "EXPLOSIVES STORED BESIDE",
      "A SCHOOL BLOW UP IN",
      "KUNAR PROVINCE.",
    ],
    icon: iconSchool,
    bg: PAPER,
  },
];

function drawPanel(p: Panel, x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, PAPER);
  strokeRect(x, y, w, h, 2, BORDER);
  fillRect(x, y, w, 8, p.color);
  // icon tile
  fillRect(x + 14, y + 22, 100, 100, p.bg);
  strokeRect(x + 14, y + 22, 100, 100, 2, BORDER);
  p.icon(x + 14, y + 22);
  const tx = x + 128;
  drawText(p.tag, tx, y + 24, 2, p.color);
  drawText(p.headline, tx, y + 48, 2, INK);
  drawLines(p.body, tx, y + 82, 2, 21, MUTED);
}

function drawPage(): void {
  fillRect(0, 0, W, H, CREAM);

  // Masthead
  fillRect(0, 0, W, 116, NAVY);
  drawTextCentered("THE WORLD IN ONE IMAGE", 512, 14, 4, PAPER);
  drawTextCentered("SATURDAY, 28 NOVEMBER 2026", 512, 56, 2, GOLD);
  drawTextCentered("SIX STORIES FROM AROUND THE GLOBE", 512, 82, 2, PAPER);
  fillRect(0, 106, W, 4, GOLD);

  // Lead story
  const ly = 132;
  const lh = 164;
  fillRect(24, ly, 976, lh, PAPER);
  strokeRect(24, ly, 976, lh, 2, BORDER);
  fillRect(24, ly, 10, lh, RED);
  drawText("LEAD STORY - MIDDLE EAST", 48, ly + 16, 2, RED);
  drawText("US-IRAN GULF STANDOFF", 48, ly + 42, 3, INK);
  drawLines(
    [
      "US FORCES DISABLE A SHIP IN THE GULF OF OMAN; IRAN VOWS TO DEFY",
      "THE HORMUZ BLOCKADE. SAUDI ARABIA SHOOTS DOWN A HOUTHI MISSILE",
      "AIMED AT RIYADH; IRAN'S RIAL FALLS TO A RECORD LOW.",
    ],
    48,
    ly + 78,
    2,
    19,
    MUTED,
  );
  fillRect(868, ly + 18, 112, 128, LIGHTBLUE);
  strokeRect(868, ly + 18, 112, 128, 2, BORDER);
  iconShip(874, ly + 30);

  // 2x2 grid
  drawPanel(GRID[0], 24, 312, 476, 204, );
  drawPanel(GRID[1], 524, 312, 476, 204);
  drawPanel(GRID[2], 24, 532, 476, 204);
  drawPanel(GRID[3], 524, 532, 476, 204);

  // Parade panel (full width)
  const py = 752;
  const ph = 144;
  fillRect(24, py, 976, ph, PAPER);
  strokeRect(24, py, 976, ph, 2, BORDER);
  fillRect(24, py, 976, 8, PURPLE);
  fillRect(38, py + 20, 100, 100, [237, 233, 254, 255]);
  strokeRect(38, py + 20, 100, 100, 2, BORDER);
  iconBalloon(38, py + 20);
  drawText("NEW YORK", 154, py + 22, 2, PURPLE);
  drawText("100TH MACY'S PARADE MARCHES", 154, py + 46, 3, INK);
  drawLines(
    [
      "BALLOONS FLY OVER MANHATTAN ON SATURDAY, TWO DAYS LATE AFTER A",
      "THANKSGIVING STORM FORCED THE FIRST WEATHER POSTPONEMENT EVER;",
      "400,000 STILL WITHOUT POWER ACROSS THE US AFTER THE STORM.",
    ],
    154,
    py + 80,
    2,
    19,
    MUTED,
  );

  // Footer ticker
  fillRect(0, 912, W, 88, NAVY);
  drawTextCentered(
    "ALSO TODAY: SPAIN VOTES SUNDAY - ALBANIA PROTESTS - KENYA CULT VERDICT",
    512,
    928,
    2,
    PAPER,
  );
  drawTextCentered(
    "VICTORIA: COALITION WINS - FALKLANDS OIL RULING - UK WELFARE CYBERATTACK",
    512,
    954,
    2,
    GOLD,
  );
}

// ---------------------------------------------------------------- PNG encode
const CRC_TABLE: number[] = [];
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td), 0);
  return Buffer.concat([len, td, crc]);
}

function encodePng(): Buffer {
  const raw = Buffer.alloc(H * (1 + W * 4));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 4)] = 0; // filter: none
    raw.set(px.subarray(y * W * 4, (y + 1) * W * 4), y * (1 + W * 4) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([
    sig,
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------- main
function main(): void {
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  mkdirSync(outDir, { recursive: true });
  drawPage();
  const png = encodePng();
  const outPath = join(outDir, "entry.png");
  writeFileSync(outPath, png);
  // Read back and verify: PNG signature, IHDR size, 1 MiB cap.
  const back = readFileSync(outPath);
  const sigOk = back.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const w = back.readUInt32BE(16);
  const h = back.readUInt32BE(20);
  if (!sigOk || w !== W || h !== H) throw new Error("verification failed: bad PNG header");
  if (back.length > 1048576) throw new Error(`verification failed: ${back.length} bytes over 1 MiB`);
  console.log(`WROTE ${outPath} ${back.length} bytes ${w}x${h} (limit 1048576, ${W}x${H})`);
}

main();

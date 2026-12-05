const layouts = {
  square: { width: 1080, height: 1080, label: "Square feed" },
  story: { width: 1080, height: 1920, label: "Vertical story" },
  banner: { width: 1200, height: 628, label: "Landscape banner" },
};

export const adLayouts = Object.entries(layouts);

export function downloadFile(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 15_000);
}

const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });

function wrap(ctx, value, width) {
  const lines = [];
  for (const paragraph of value.trim().split(/\n+/u)) {
    let line = "";
    for (const word of paragraph.trim().split(/\s+/u)) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width <= width) {
        line = next;
        continue;
      }
      if (line) lines.push(line);
      line = "";
      if (ctx.measureText(word).width <= width) {
        line = word;
        continue;
      }
      for (const { segment } of segmenter.segment(word)) {
        if (line && ctx.measureText(line + segment).width > width) {
          lines.push(line);
          line = "";
        }
        line += segment;
      }
    }
    if (line) lines.push(line);
  }
  return lines;
}

function write(ctx, value, box, { size, color, weight = 600 }) {
  const { x, y, width, height } = box;
  const minimum = 20;
  for (let fontSize = size; fontSize >= minimum; fontSize -= 2) {
    ctx.font = `${weight} ${fontSize}px system-ui, sans-serif`;
    const lines = wrap(ctx, value, width);
    const lineHeight = fontSize * 1.22;
    if (lines.length * lineHeight > height) continue;
    ctx.fillStyle = color;
    ctx.textBaseline = "top";
    lines.forEach((line, index) => ctx.fillText(line, x, y + index * lineHeight));
    return;
  }
  throw new Error("This copy is too long for a readable PNG mockup.");
}

export async function adMockupPng(proposal, brand, format, { background = "#672c25", ink = "#fff8ea" } = {}) {
  const layout = layouts[format];
  if (!layout || proposal.id !== "advertising") throw new Error("Unknown advertisement layout.");
  const { width, height } = layout;
  const { headline, hook, cta } = proposal.deliverable;
  const canvas = document.createElement("canvas");
  Object.assign(canvas, { width, height });
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is unavailable.");
  const banner = format === "banner";
  const pad = Math.round(width * (banner ? .055 : .085));
  const contentWidth = width - 2 * pad;
  const box = (top, size, inset = 0) => ({ x: pad + inset, y: top, width: contentWidth - 2 * inset, height: size });
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);
  write(ctx, brand, box(pad, height * .095), { size: 34, color: ink, weight: 760 });
  ctx.fillStyle = ink;
  ctx.fillRect(pad, height * .205, contentWidth, 2);
  write(ctx, headline, box(height * .245, height * .37), { size: banner ? 66 : format === "story" ? 132 : 104, color: ink, weight: 840 });
  if (hook.trim() !== headline.trim()) {
    write(ctx, hook, box(height * .63, height * .12), { size: banner ? 34 : 46, color: ink });
  }
  ctx.fillStyle = ink;
  const ctaTop = height * .775;
  const ctaHeight = height * .125;
  ctx.fillRect(pad, ctaTop, contentWidth, ctaHeight);
  write(ctx, cta, box(ctaTop + 10, ctaHeight - 18, 18), { size: banner ? 30 : 36, color: background, weight: 800 });
  write(ctx, "Draft ad mockup", box(height * .933, height * .067), { size: 22, color: ink });
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("PNG encoding failed.")), "image/png");
  });
}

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

function write(ctx, value, x, y, width, { size, maxLines, color, weight = 600 }) {
  let lines;
  const minimum = Math.min(size, 22);
  while (true) {
    ctx.font = `${weight} ${size}px system-ui, sans-serif`;
    lines = [];
    let line = "";
    for (const word of value.trim().split(/\s+/u)) {
      const pieces = ctx.measureText(word).width <= width ? [word] : Array.from(word);
      for (const piece of pieces) {
        const candidate = line + (line && pieces.length === 1 ? " " : "") + piece;
        if (line && ctx.measureText(candidate).width > width) {
          lines.push(line);
          line = piece;
        } else line = candidate;
      }
    }
    if (line) lines.push(line);
    if (lines.length <= maxLines || size === minimum) break;
    size = Math.max(minimum, size - 4);
  }
  if (lines.length > maxLines) {
    lines = lines.slice(0, maxLines);
    const last = lines.length - 1;
    while (ctx.measureText(lines[last] + "…").width > width) lines[last] = lines[last].slice(0, -1);
    lines[last] += "…";
  }
  ctx.fillStyle = color;
  ctx.textBaseline = "top";
  lines.forEach((line, index) => ctx.fillText(line, x, y + index * size * 1.12));
}

export async function adMockupPng(proposal, brand, format) {
  const layout = layouts[format];
  if (!layout || proposal.id !== "advertising") throw new Error("Unknown advertisement layout.");
  const { width, height } = layout;
  const { headline, hook, cta } = proposal.deliverable;
  const canvas = document.createElement("canvas");
  Object.assign(canvas, { width, height });
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is unavailable.");
  const cream = "#F5E9CB";
  const red = "#D70800";
  const banner = format === "banner";
  const pad = Math.round(width * (banner ? .04 : .07));
  const usable = width - 2 * pad;
  ctx.fillStyle = red;
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = "#F5E9CB";
  ctx.lineWidth = 2;
  ctx.strokeRect(pad, pad, usable, height - 2 * pad);
  const contentWidth = banner ? Math.round(usable * .7) : usable - 64;
  const x = pad + 32;
  write(ctx, brand, x, pad + 25, contentWidth, { size: 32, maxLines: 1, color: cream });
  write(ctx, headline, x, height * .27, contentWidth, { size: banner ? 58 : format === "story" ? 138 : 100, maxLines: 3, color: cream, weight: 800 });
  write(ctx, hook, x, height * (banner ? .59 : .63), contentWidth, { size: banner ? 31 : 45, maxLines: 2, color: cream });
  ctx.fillStyle = cream;
  ctx.fillRect(x, height * .78, contentWidth, banner ? 65 : 82);
  write(ctx, cta, x + 18, height * .78 + (banner ? 5 : 12), contentWidth - 36, { size: banner ? 25 : 32, maxLines: 2, color: "#191919", weight: 800 });
  write(ctx, "Illustrative ad mockup", x, height - pad - (banner ? 20 : 32), usable - 64, { size: banner ? 18 : 24, maxLines: 1, color: cream });
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("PNG encoding failed.")), "image/png");
  });
}

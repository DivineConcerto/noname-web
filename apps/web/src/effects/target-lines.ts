const SVG_NS = "http://www.w3.org/2000/svg";

const COLOR_MAP: Record<string, string> = {
  red: "#ff5c4d",
  green: "#62e088",
  fire: "#ff8c38",
  thunder: "#7fb8ff",
  water: "#4fd1e8",
};

function ensureSvgLayer(arenaEl: HTMLElement): SVGSVGElement {
  let svg = arenaEl.querySelector<SVGSVGElement>("svg.target-lines-svg");
  if (!svg) {
    svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("class", "target-lines-svg");
    arenaEl.appendChild(svg);
  }
  return svg;
}

export function drawTargetLines(
  arenaEl: HTMLElement,
  fromPlayerId: string,
  toPlayerIds: string[],
  color: string = "red"
): void {
  const fromEl = arenaEl.querySelector<HTMLElement>(`.player[data-player-id="${fromPlayerId}"]`);
  if (!fromEl || toPlayerIds.length === 0) return;

  const arenaRect = arenaEl.getBoundingClientRect();
  if (arenaRect.width === 0 || arenaRect.height === 0) return;

  const svg = ensureSvgLayer(arenaEl);
  svg.setAttribute("viewBox", `0 0 ${arenaRect.width} ${arenaRect.height}`);

  const fromRect = fromEl.getBoundingClientRect();
  const x1 = fromRect.left - arenaRect.left + fromRect.width / 2;
  const y1 = fromRect.top - arenaRect.top + fromRect.height / 2;
  const strokeColor = COLOR_MAP[color] ?? COLOR_MAP.red!;

  for (const tid of toPlayerIds) {
    if (tid === fromPlayerId) continue;
    const toEl = arenaEl.querySelector<HTMLElement>(`.player[data-player-id="${tid}"]`);
    if (!toEl) continue;

    const toRect = toEl.getBoundingClientRect();
    const x2 = toRect.left - arenaRect.left + toRect.width / 2;
    const y2 = toRect.top - arenaRect.top + toRect.height / 2;

    // Slight curve toward arena center
    const cx = (x1 + x2) / 2 + (arenaRect.width / 2 - (x1 + x2) / 2) * 0.25;
    const cy = (y1 + y2) / 2 + (arenaRect.height / 2 - (y1 + y2) / 2) * 0.25;

    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", `M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`);
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", strokeColor);
    path.setAttribute("stroke-width", "3.5");
    path.setAttribute("stroke-linecap", "round");
    path.setAttribute("class", "target-line-path");
    path.style.filter = `drop-shadow(0 0 6px ${strokeColor})`;

    const dot = document.createElementNS(SVG_NS, "circle");
    dot.setAttribute("cx", String(x2));
    dot.setAttribute("cy", String(y2));
    dot.setAttribute("r", "6");
    dot.setAttribute("fill", strokeColor);
    dot.setAttribute("class", "target-line-dot");

    svg.appendChild(path);
    svg.appendChild(dot);

    window.setTimeout(() => {
      path.remove();
      dot.remove();
    }, 850);
  }
}

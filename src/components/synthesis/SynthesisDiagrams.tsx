// src/components/synthesis/SynthesisDiagrams.tsx
// Schémas éditoriaux vectoriels (grammar Diagram-Design : grille 4px, connecteurs orthogonaux
// à flèches lisibles, 0 ombre, 1–2 accents focaux max, SVG accessible + scroll horizontal sûr).

import React from "react";
import { stripRichInlineMarkers } from "@/lib/summaryRichText";

function wrapSvgLines(text: string, maxChars: number, maxLines: number): string[] {
  const words = stripRichInlineMarkers(text).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [""];
  const lines: string[] = [];
  let cur = "";

  for (const word of words) {
    const candidate = cur ? `${cur} ${word}` : word;
    if (candidate.length <= maxChars) {
      cur = candidate;
    } else {
      if (cur) lines.push(cur);
      if (lines.length >= maxLines) {
        const last = lines[lines.length - 1];
        lines[lines.length - 1] =
          last.length > maxChars - 1 ? `${last.slice(0, maxChars - 1)}…` : `${last}…`;
        return lines;
      }
      cur = word.length > maxChars ? `${word.slice(0, maxChars - 1)}…` : word;
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  return lines;
}

/* ============================================================================
 * 1. SCHÉMA DE CHAÎNE CAUSALE / MÉCANISME (CONNECTEURS ORTHOGONAUX + FLÈCHES NETTES)
 * ========================================================================== */

export interface CausalFlowDiagramProps {
  idSlug: string;
  title: string;
  steps: string[];
}

export const CausalFlowDiagram: React.FC<CausalFlowDiagramProps> = ({
  idSlug,
  title,
  steps,
}) => {
  const safeSteps = steps.slice(0, 6);
  if (safeSteps.length < 3) return null;

  const isTwoRow = safeSteps.length >= 5;
  const colsTop = isTwoRow ? Math.ceil(safeSteps.length / 2) : safeSteps.length;
  const colsBottom = isTwoRow ? safeSteps.length - colsTop : 0;

  const padX = 20;
  const padY = 20;
  const boxW = isTwoRow ? 188 : safeSteps.length === 4 ? 168 : 204;
  const boxH = 80;
  const gapX = 44; // Flèche franche de 44px — jamais une mini-flèche illisible
  const gapY = 52;

  const viewW = padX * 2 + colsTop * boxW + (colsTop - 1) * gapX;
  const viewH = isTwoRow
    ? padY * 2 + boxH * 2 + gapY + 8
    : padY * 2 + boxH + 8;

  type NodePos = {
    idx: number;
    x: number;
    y: number;
    cx: number;
    cy: number;
    row: number;
    lines: string[];
    isFocal: boolean;
  };

  const nodes: NodePos[] = safeSteps.map((label, idx) => {
    const isBottom = isTwoRow && idx >= colsTop;
    const row = isBottom ? 1 : 0;
    // En 2 lignes, flux en S (ligne 2 droite → gauche) pour une trajectoire orthogonale ultra fluide
    const colInRow = isBottom
      ? colsTop - 1 - (idx - colsTop) - (colsTop - colsBottom === 1 ? 0 : 0)
      : idx;
    const x = padX + colInRow * (boxW + gapX);
    const y = padY + row * (boxH + gapY);
    const maxChars = boxW >= 188 ? 22 : 19;
    return {
      idx,
      x,
      y,
      cx: x + boxW / 2,
      cy: y + boxH / 2,
      row,
      lines: wrapSvgLines(label, maxChars, 3),
      isFocal: idx === safeSteps.length - 1,
    };
  });

  const markerId = `flow-arrow-${idSlug}`;
  const focalMarkerId = `flow-arrow-focal-${idSlug}`;
  const titleId = `causal-${idSlug}-title`;
  const descId = `causal-${idSlug}-desc`;

  return (
    <figure
      data-ui-only="true"
      contentEditable={false}
      className="my-5 rounded-xl border border-border/85 bg-secondary/25 px-3 py-3.5 sm:px-4 select-none"
    >
      <div className="mb-2 flex items-center justify-between gap-2 px-1">
        <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-teal-800 dark:text-teal-300">
          Schéma séquentiel · {stripRichInlineMarkers(title)}
        </span>
        <span className="font-mono text-[10.5px] text-muted-foreground tabular-nums">
          {safeSteps.length} étapes
        </span>
      </div>

      <div className="w-full overflow-x-auto pb-1">
        <svg
          role="img"
          aria-labelledby={`${titleId} ${descId}`}
          viewBox={`0 0 ${viewW} ${viewH}`}
          style={{ minWidth: `${Math.min(viewW, 680)}px`, width: "100%", height: "auto" }}
          className="block"
        >
          <title id={titleId}>{stripRichInlineMarkers(title).slice(0, 60)}</title>
          <desc id={descId}>
            Enchaînement en {safeSteps.length} étapes : {safeSteps.join(", puis ")}.
          </desc>

          <defs>
            <marker
              id={markerId}
              markerWidth="10"
              markerHeight="7"
              refX="9"
              refY="3.5"
              orient="auto"
              markerUnits="userSpaceOnUse"
            >
              <polygon points="0 0, 10 3.5, 0 7" fill="hsl(var(--muted-foreground))" />
            </marker>
            <marker
              id={focalMarkerId}
              markerWidth="10"
              markerHeight="7"
              refX="9"
              refY="3.5"
              orient="auto"
              markerUnits="userSpaceOnUse"
            >
              <polygon points="0 0, 10 3.5, 0 7" fill="hsl(var(--primary))" />
            </marker>
          </defs>

          {/* Connecteurs orthogonaux dessinés AVANT les nœuds */}
          <g fill="none" strokeLinecap="round" strokeLinejoin="round">
            {nodes.slice(0, -1).map((from, i) => {
              const to = nodes[i + 1];
              const isToFocal = to.isFocal;
              const stroke = isToFocal
                ? "hsl(var(--primary))"
                : "hsl(var(--muted-foreground))";
              const marker = isToFocal ? `url(#${focalMarkerId})` : `url(#${markerId})`;

              // Même ligne : flèche horizontale franche
              if (from.row === to.row) {
                const goingRight = to.x > from.x;
                const x1 = goingRight ? from.x + boxW : from.x;
                const x2 = goingRight ? to.x - 4 : to.x + boxW + 4;
                const y = from.cy;
                return (
                  <line
                    key={`edge-${i}`}
                    x1={x1}
                    y1={y}
                    x2={x2}
                    y2={y}
                    stroke={stroke}
                    strokeWidth="2"
                    markerEnd={marker}
                  />
                );
              }

              // Passage ligne 1 -> ligne 2 (coude orthogonal vertical direct)
              const xMid = from.cx;
              const y1 = from.y + boxH;
              const y2 = to.y - 4;
              if (Math.abs(from.cx - to.cx) < 2) {
                return (
                  <line
                    key={`edge-${i}`}
                    x1={xMid}
                    y1={y1}
                    x2={xMid}
                    y2={y2}
                    stroke={stroke}
                    strokeWidth="2"
                    markerEnd={marker}
                  />
                );
              }
              const midY = y1 + (to.y - y1) / 2;
              const dir = to.cx < from.cx ? -1 : 1;
              const r = 8;
              const pathD = `M ${from.cx} ${y1} L ${from.cx} ${midY - r} Q ${from.cx} ${midY} ${from.cx + dir * r} ${midY} L ${to.cx - dir * r} ${midY} Q ${to.cx} ${midY} ${to.cx} ${midY + r} L ${to.cx} ${y2}`;
              return (
                <path
                  key={`edge-${i}`}
                  d={pathD}
                  stroke={stroke}
                  strokeWidth="2"
                  markerEnd={marker}
                />
              );
            })}
          </g>

          {/* Boîtes de nœuds (grille 4px, rx=6, 0 ombre, masque opaque) */}
          {nodes.map((node) => {
            const lineHeight = 15;
            const textBlockH = node.lines.length * lineHeight;
            const firstLineY = node.y + 24 + (boxH - 28 - textBlockH) / 2 + 10;

            return (
              <g key={`node-${node.idx}`}>
                <rect
                  x={node.x}
                  y={node.y}
                  width={boxW}
                  height={boxH}
                  rx="6"
                  fill="hsl(var(--card))"
                />
                <rect
                  x={node.x}
                  y={node.y}
                  width={boxW}
                  height={boxH}
                  rx="6"
                  fill={
                    node.isFocal
                      ? "hsl(var(--primary) / 0.08)"
                      : "hsl(var(--card))"
                  }
                  stroke={
                    node.isFocal
                      ? "hsl(var(--primary))"
                      : "hsl(var(--border))"
                  }
                  strokeWidth={node.isFocal ? "1.5" : "1"}
                />
                {/* Étiquette numérique rectangulaire (rx=2) */}
                <rect
                  x={node.x + 10}
                  y={node.y + 8}
                  width="24"
                  height="14"
                  rx="2"
                  fill={
                    node.isFocal
                      ? "hsl(var(--primary) / 0.16)"
                      : "hsl(var(--muted))"
                  }
                />
                <text
                  x={node.x + 22}
                  y={node.y + 18}
                  textAnchor="middle"
                  fontSize="9"
                  fontWeight="600"
                  fontFamily="var(--font-mono)"
                  fill={
                    node.isFocal
                      ? "hsl(var(--primary))"
                      : "hsl(var(--muted-foreground))"
                  }
                >
                  {String(node.idx + 1).padStart(2, "0")}
                </text>

                {node.lines.map((line, lIdx) => (
                  <text
                    key={lIdx}
                    x={node.cx}
                    y={firstLineY + lIdx * lineHeight}
                    textAnchor="middle"
                    fontSize="12"
                    fontWeight={node.isFocal ? "600" : "500"}
                    fontFamily="var(--font-sans)"
                    fill="hsl(var(--foreground))"
                  >
                    {line}
                  </text>
                ))}
              </g>
            );
          })}
        </svg>
      </div>
    </figure>
  );
};

/* ============================================================================
 * 2. SCHÉMA D'INCIDENCE DES ANNALES (BARRES HORIZONTALES PROPORTIONNELLES)
 * ========================================================================== */

export interface IncidenceDatum {
  label: string;
  count: number;
  isOutside?: boolean;
}

export interface ExamIncidenceDiagramProps {
  items: IncidenceDatum[];
  totalQuestions: number;
}

export const ExamIncidenceDiagram: React.FC<ExamIncidenceDiagramProps> = ({
  items,
  totalQuestions,
}) => {
  if (items.length === 0 || totalQuestions <= 0) return null;

  const maxCount = Math.max(...items.map((i) => i.count), 1);
  const viewW = 760;
  const labelW = 244;
  const barAreaX = labelW + 16;
  const barMaxW = viewW - barAreaX - 72;
  const rowH = 34;
  const topPad = 16;
  const viewH = topPad + items.length * rowH + 28;

  const titleId = "exam-incidence-chart-title";
  const descId = "exam-incidence-chart-desc";

  return (
    <figure
      data-ui-only="true"
      contentEditable={false}
      className="my-5 rounded-xl border border-border bg-card px-4 py-4 select-none"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[12px] font-semibold text-foreground">
          Répartition visuelle des questions tombées aux annales
        </span>
        <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
          Total vérifié : {totalQuestions} question{totalQuestions > 1 ? "s" : ""}
        </span>
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          role="img"
          aria-labelledby={`${titleId} ${descId}`}
          viewBox={`0 0 ${viewW} ${viewH}`}
          style={{ minWidth: "560px", width: "100%", height: "auto" }}
          className="block"
        >
          <title id={titleId}>Incidence des annales par périmètre du cours</title>
          <desc id={descId}>
            Graphique en barres horizontales montrant le nombre de questions vérifiées pour chaque objectif et notion hors-objectifs.
          </desc>

          {/* Ligne de base verticale discrète */}
          <line
            x1={barAreaX}
            y1={topPad - 4}
            x2={barAreaX}
            y2={topPad + items.length * rowH - 6}
            stroke="hsl(var(--border))"
            strokeWidth="1"
          />

          {items.map((item, idx) => {
            const y = topPad + idx * rowH;
            const barY = y + 6;
            const barH = 18;
            const isFocal = item.count === maxCount && item.count > 0;
            const barW =
              item.count > 0
                ? Math.max(12, Math.round((item.count / maxCount) * barMaxW))
                : 0;
            const cleanLabel =
              item.label.length > 34 ? `${item.label.slice(0, 33).trim()}…` : item.label;
            const pct = Math.round((item.count / totalQuestions) * 100);

            return (
              <g key={idx}>
                <text
                  x={labelW}
                  y={y + 19}
                  textAnchor="end"
                  fontSize="12"
                  fontWeight={isFocal ? "600" : "400"}
                  fontFamily="var(--font-sans)"
                  fill={
                    isFocal
                      ? "hsl(var(--foreground))"
                      : "hsl(var(--muted-foreground))"
                  }
                >
                  {cleanLabel}
                </text>

                {/* Rail de fond neutre */}
                <rect
                  x={barAreaX}
                  y={barY}
                  width={barMaxW}
                  height={barH}
                  rx="4"
                  fill="hsl(var(--muted) / 0.55)"
                />

                {/* Barre proportionnelle : accent focal sur le/les plus fréquent(s) uniquement */}
                {barW > 0 && (
                  <rect
                    x={barAreaX}
                    y={barY}
                    width={barW}
                    height={barH}
                    rx="4"
                    fill={
                      isFocal
                        ? "hsl(var(--primary))"
                        : item.isOutside
                        ? "#B45309"
                        : "hsl(var(--foreground) / 0.55)"
                    }
                  />
                )}

                <text
                  x={barAreaX + barMaxW + 10}
                  y={y + 19}
                  textAnchor="start"
                  fontSize="11.5"
                  fontWeight={isFocal ? "700" : "500"}
                  fontFamily="var(--font-mono)"
                  fill={
                    isFocal
                      ? "hsl(var(--primary))"
                      : "hsl(var(--muted-foreground))"
                  }
                >
                  {item.count}× ({pct}%)
                </text>
              </g>
            );
          })}

          {/* Bandeau de légende en pied de schéma */}
          <g transform={`translate(${barAreaX}, ${topPad + items.length * rowH + 10})`}>
            <rect x="0" y="-4" width="10" height="10" rx="2" fill="hsl(var(--primary))" />
            <text
              x="16"
              y="5"
              fontSize="10"
              fontFamily="var(--font-sans)"
              fill="hsl(var(--muted-foreground))"
            >
              Priorité maximale
            </text>
            <rect
              x="130"
              y="-4"
              width="10"
              height="10"
              rx="2"
              fill="hsl(var(--foreground) / 0.55)"
            />
            <text
              x="146"
              y="5"
              fontSize="10"
              fontFamily="var(--font-sans)"
              fill="hsl(var(--muted-foreground))"
            >
              Objectif testé
            </text>
            <rect x="242" y="-4" width="10" height="10" rx="2" fill="#B45309" />
            <text
              x="258"
              y="5"
              fontSize="10"
              fontFamily="var(--font-sans)"
              fill="hsl(var(--muted-foreground))"
            >
              Hors-objectifs tombé
            </text>
          </g>
        </svg>
      </div>
    </figure>
  );
};

/* ============================================================================
 * 3. RAIL SYNOPTIQUE DES ÉTAPES — DÉMARCHE OPÉRATIONNELLE JOUR J (type-steps.md)
 * ========================================================================== */

export interface PlaybookStepsRailDiagramProps {
  title: string;
  steps: Array<{ stepNumber: number; action: string }>;
}

export const PlaybookStepsRailDiagram: React.FC<PlaybookStepsRailDiagramProps> = ({
  title,
  steps,
}) => {
  const safeSteps = steps.slice(0, 7);
  if (safeSteps.length < 3) return null;

  const n = safeSteps.length;
  const stageW = n <= 4 ? 176 : n === 5 ? 148 : 124;
  const padX = 24;
  const viewW = padX * 2 + n * stageW;
  const railY = 56;
  const railH = 32;
  const medCy = railY + railH / 2;
  const medR = 20;
  const viewH = 176;

  // Étape focale unique : l'étape centrale/décisive (souvent avant-dernière ou médiane)
  const focalIdx = Math.min(n - 1, Math.floor(n / 2));
  const titleId = "playbook-steps-rail-title";
  const descId = "playbook-steps-rail-desc";

  return (
    <figure
      data-ui-only="true"
      contentEditable={false}
      className="my-5 rounded-xl border border-border bg-secondary/25 px-3 py-4 sm:px-4 select-none"
    >
      <div className="mb-2 flex items-center justify-between gap-2 px-1">
        <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
          Vue d&apos;ensemble du protocole · {safeSteps.length} réflexes séquentiels
        </span>
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          role="img"
          aria-labelledby={`${titleId} ${descId}`}
          viewBox={`0 0 ${viewW} ${viewH}`}
          style={{ minWidth: `${Math.min(viewW, 640)}px`, width: "100%", height: "auto" }}
          className="block"
        >
          <title id={titleId}>{stripRichInlineMarkers(title).slice(0, 60)}</title>
          <desc id={descId}>
            Séquence ordonnée en {safeSteps.length} étapes pour l&apos;épreuve :{" "}
            {safeSteps.map((s) => s.action).join(", puis ")}.
          </desc>

          {/* Rail horizontal contigu (alternance neutre + 1 segment focal) */}
          <g aria-hidden="true">
            {safeSteps.map((s, idx) => {
              const x = padX + idx * stageW;
              const isFocal = idx === focalIdx;
              return (
                <g key={`rail-${s.stepNumber}`}>
                  <rect
                    x={x}
                    y={railY}
                    width={stageW}
                    height={railH}
                    fill={
                      isFocal
                        ? "hsl(var(--primary) / 0.12)"
                        : idx % 2 === 0
                        ? "hsl(var(--foreground) / 0.045)"
                        : "hsl(var(--foreground) / 0.085)"
                    }
                  />
                  {isFocal && (
                    <>
                      <line
                        x1={x}
                        y1={railY}
                        x2={x + stageW}
                        y2={railY}
                        stroke="hsl(var(--primary))"
                        strokeWidth="1.25"
                      />
                      <line
                        x1={x}
                        y1={railY + railH}
                        x2={x + stageW}
                        y2={railY + railH}
                        stroke="hsl(var(--primary))"
                        strokeWidth="1.25"
                      />
                    </>
                  )}
                </g>
              );
            })}
          </g>

          {/* Numéros, guides, médaillons masqués et titres courts */}
          {safeSteps.map((s, idx) => {
            const x = padX + idx * stageW;
            const cx = x + stageW / 2;
            const isFocal = idx === focalIdx;
            const labelLines = wrapSvgLines(s.action, stageW >= 148 ? 18 : 14, 3);

            return (
              <g key={`step-rail-${s.stepNumber}`}>
                <text
                  x={cx}
                  y={22}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="600"
                  letterSpacing="0.1em"
                  fontFamily="var(--font-mono)"
                  fill={
                    isFocal
                      ? "hsl(var(--primary))"
                      : "hsl(var(--muted-foreground))"
                  }
                >
                  ÉTAPE {String(s.stepNumber).padStart(2, "0")}
                </text>

                <line
                  x1={cx}
                  y1={28}
                  x2={cx}
                  y2={46}
                  stroke={
                    isFocal ? "hsl(var(--primary))" : "hsl(var(--border))"
                  }
                  strokeWidth="1"
                />

                {/* Masque papier opaque sous le médaillon */}
                <circle cx={cx} cy={medCy} r={medR} fill="hsl(var(--card))" />
                <circle
                  cx={cx}
                  cy={medCy}
                  r={medR}
                  fill={
                    isFocal
                      ? "hsl(var(--primary) / 0.14)"
                      : "hsl(var(--card))"
                  }
                  stroke={
                    isFocal
                      ? "hsl(var(--primary))"
                      : "hsl(var(--foreground) / 0.65)"
                  }
                  strokeWidth={isFocal ? "1.75" : "1.25"}
                />
                <text
                  x={cx}
                  y={medCy + 4.5}
                  textAnchor="middle"
                  fontSize="12"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                  fill={
                    isFocal
                      ? "hsl(var(--primary))"
                      : "hsl(var(--foreground))"
                  }
                >
                  {String(s.stepNumber).padStart(2, "0")}
                </text>

                {labelLines.map((line, lIdx) => (
                  <text
                    key={lIdx}
                    x={cx}
                    y={114 + lIdx * 16}
                    textAnchor="middle"
                    fontSize="11.5"
                    fontWeight={isFocal ? "600" : "500"}
                    fontFamily="var(--font-sans)"
                    fill={
                      isFocal
                        ? "hsl(var(--primary))"
                        : "hsl(var(--foreground))"
                    }
                  >
                    {line}
                  </text>
                ))}
              </g>
            );
          })}
        </svg>
      </div>
    </figure>
  );
};

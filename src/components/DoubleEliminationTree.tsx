import type { Match } from '../types';
import { TrophyIcon } from './Icons';

interface DoubleEliminationTreeProps {
  sportName: string;
  totalTeams: number;
  winnersMatches: Match[];
  losersMatches: Match[];
  grandFinalMatches: Match[];
  showLowerBracket?: boolean;
  includeBracketReset?: boolean;
  isSingleElimination?: boolean;
  highlightedTeam?: string;
}

interface PositionedMatch {
  match: Match;
  x: number;
  yTop: number;
  yMid: number;
  yBot: number;
  gLabel: string;
  wLabel: string;
}

function groupByRound(list: Match[]): Match[][] {
  const real = list.filter(
    m => !m.isBye && !/3rd|third|consolation/i.test(m.round || '')
  );
  const map = new Map<number, Match[]>();
  for (const m of real) {
    const r = m.roundNumber || 1;
    if (!map.has(r)) map.set(r, []);
    map.get(r)!.push(m);
  }
  return Array.from(map.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([, arr]) =>
      arr.sort((a, b) => (a.slot || 0) - (b.slot || 0) || (a.matchNumber || 0) - (b.matchNumber || 0))
    );
}

const cleanSlotLabel = (name?: string) => {
  if (!name || /^(tbd|winner|loser|bye)/i.test(name.trim())) return '';
  return name.trim();
};

const getDeptAccent = (name: string): string => {
  const u = name.toUpperCase();
  if (u === 'BAA') return '#eab308';
  if (u === 'CSE') return '#a855f7';
  if (u === 'HTM') return '#38bdf8';
  if (u === 'DPD') return '#10b981';
  if (u === 'SHS') return '#0ea5e9';
  return 'var(--accent)';
};

export default function DoubleEliminationTree({
  sportName,
  totalTeams,
  winnersMatches,
  losersMatches,
  grandFinalMatches,
  showLowerBracket = true,
  includeBracketReset = true,
  isSingleElimination = false,
  highlightedTeam,
}: DoubleEliminationTreeProps) {
  const wbRounds = groupByRound(winnersMatches);
  const lbRounds = !isSingleElimination && showLowerBracket ? groupByRound(losersMatches) : [];

  const gfMain = !isSingleElimination
    ? grandFinalMatches.find(m => !m.isBracketReset) || grandFinalMatches[0]
    : undefined;
  const gfReset = !isSingleElimination && includeBracketReset
    ? grandFinalMatches.find(m => m.isBracketReset)
    : undefined;

  const allOrdered = [
    ...wbRounds.flat(),
    ...lbRounds.flat(),
    ...(gfMain ? [gfMain] : []),
    ...(gfReset ? [gfReset] : []),
  ];
  const gameNumById = new Map<string, number>();
  allOrdered.forEach((m, idx) => {
    gameNumById.set(m.id, m.matchNumber && m.matchNumber > 0 ? m.matchNumber : idx + 1);
  });

  const loserSourceMap = new Map<string, number>();
  for (const m of wbRounds.flat()) {
    if (m.loserNextMatchId && m.loserNextSlot) {
      const gNum = gameNumById.get(m.id);
      if (gNum) loserSourceMap.set(`${m.loserNextMatchId}:${m.loserNextSlot}`, gNum);
    }
  }

  const COL_W = 204;
  const ARM_W = 148;
  const SLOT_W = 122;
  const SLOT_H = 26;
  const LEFT_PAD = 18;
  const WB_TOP = 64;
  const R1_SPREAD = 40;
  const R1_GAP = 96;

  // 1. Winner's Bracket coordinates (flush parent/child Y alignment)
  const wbPositioned: PositionedMatch[][] = [];
  wbRounds.forEach((rMatches, cIdx) => {
    const col: PositionedMatch[] = [];
    const x = LEFT_PAD + cIdx * COL_W;
    rMatches.forEach((m, i) => {
      const gNum = gameNumById.get(m.id) || i + 1;
      let yTop: number;
      let yBot: number;
      if (cIdx === 0) {
        yTop = WB_TOP + i * R1_GAP;
        yBot = yTop + R1_SPREAD;
      } else {
        const prevCol = wbPositioned[cIdx - 1];
        const feeders = prevCol.filter(p => p.match.nextMatchId === m.id);
        const childA = feeders.length > 0 ? feeders[0] : prevCol[i * 2];
        const childB = feeders.length > 0 ? feeders[1] : prevCol[i * 2 + 1];
        if (childA && childB) {
          yTop = childA.yMid;
          yBot = childB.yMid;
        } else if (childA) {
          const spread = 44;
          const slot = childA.match.nextSlot;
          if (slot === 'A' || (!slot && i % 2 === 1)) {
            yTop = childA.yMid;
            yBot = yTop + spread;
          } else {
            yBot = childA.yMid;
            yTop = yBot - spread;
          }
        } else {
          yTop = i === 0 ? WB_TOP : col[i - 1].yBot + R1_GAP;
          yBot = yTop + R1_SPREAD;
        }
        const minCenterGap = SLOT_H + 16;
        if (i > 0 && col[i - 1]) {
          const minYTop = col[i - 1].yBot + minCenterGap;
          if (yTop < minYTop) {
            const shift = minYTop - yTop;
            yTop += shift;
            yBot += shift;
          }
        }
      }
      col.push({
        match: m,
        x,
        yTop,
        yMid: (yTop + yBot) / 2,
        yBot,
        gLabel: `G${gNum}`,
        wLabel: `W${gNum}`,
      });
    });
    wbPositioned.push(col);
  });

  const wbMaxY = wbPositioned.flat().reduce((mx, p) => Math.max(mx, p.yBot), WB_TOP + 60);

  // 2. Loser's Bracket coordinates
  const lbOffsetY = wbMaxY + 114;
  const lbPositioned: PositionedMatch[][] = [];
  const LB_DROP_H = 44;

  lbRounds.forEach((rMatches, cIdx) => {
    const col: PositionedMatch[] = [];
    const x = LEFT_PAD + cIdx * COL_W;
    rMatches.forEach((m, i) => {
      const gNum = gameNumById.get(m.id) || i + 1;
      let yTop: number;
      let yBot: number;
      if (cIdx === 0) {
        yTop = lbOffsetY + i * R1_GAP;
        yBot = yTop + R1_SPREAD;
      } else {
        const prevCol = lbPositioned[cIdx - 1];
        const feeders = prevCol.filter(p => p.match.nextMatchId === m.id);
        if (feeders.length >= 2) {
          yTop = feeders[0].yMid;
          yBot = feeders[1].yMid;
        } else if (feeders.length === 1) {
          yBot = feeders[0].yMid;
          yTop = yBot - LB_DROP_H;
        } else {
          yTop = lbOffsetY + i * R1_GAP;
          yBot = yTop + R1_SPREAD;
        }
      }
      col.push({
        match: m,
        x,
        yTop,
        yMid: (yTop + yBot) / 2,
        yBot,
        gLabel: `G${gNum}`,
        wLabel: `W${gNum}`,
      });
    });
    lbPositioned.push(col);
  });

  const lbMaxY = lbPositioned.flat().reduce((mx, p) => Math.max(mx, p.yBot), lbOffsetY);

  // 3. Grand Final & Dashed Bracket Reset coordinates
  const maxCols = Math.max(wbPositioned.length, lbPositioned.length, 1);
  const gfX = LEFT_PAD + maxCols * COL_W;
  const wbLast = wbPositioned[wbPositioned.length - 1]?.[0];
  const lbLast = lbPositioned[lbPositioned.length - 1]?.[0];

  const gfTopY = wbLast ? wbLast.yMid : WB_TOP + 20;
  const gfBotY = lbLast ? lbLast.yMid : gfTopY + 100;
  const gfMidY = (gfTopY + gfBotY) / 2;
  const gfRightX = gfX + ARM_W;
  const gfChampX = gfX + COL_W;
  const gfResetForkX = gfChampX + SLOT_W + 28;
  const gfResetChampX = gfResetForkX + 46;
  const gfNum = gfMain ? gameNumById.get(gfMain.id) || allOrdered.length : 1;
  const resetNum = gfReset ? gameNumById.get(gfReset.id) || gfNum + 1 : gfNum + 1;

  const totalWidth = isSingleElimination
    ? LEFT_PAD + wbPositioned.length * COL_W + SLOT_W + 40
    : gfReset
      ? gfResetChampX + SLOT_W + 30
      : gfChampX + SLOT_W + 30;
  const totalHeight = isSingleElimination
    ? wbMaxY + 52
    : Math.max(lbMaxY + 80, gfBotY + 86);

  const renderSlotPill = (
    x: number,
    yCenter: number,
    teamName: string,
    score: number,
    isWinner: boolean,
    isLive: boolean,
    isFin: boolean,
    fallbackLabel: string
  ) => {
    const hasTeam = Boolean(teamName);
    const isHighlighted = Boolean(highlightedTeam && teamName === highlightedTeam);
    const isDimmed = Boolean(highlightedTeam && hasTeam && teamName !== highlightedTeam);
    const accent = hasTeam ? getDeptAccent(teamName) : 'var(--border)';
    const yBox = yCenter - SLOT_H / 2;
    const showScore = hasTeam && (isLive || isFin);

    return (
      <g opacity={isDimmed ? 0.35 : 1}>
        <rect
          x={x}
          y={yBox}
          width={SLOT_W}
          height={SLOT_H}
          rx={6}
          fill={
            isHighlighted || isWinner
              ? 'var(--accent-light)'
              : hasTeam
                ? 'var(--bg-elevated)'
                : 'var(--bg-surface)'
          }
          stroke={
            isHighlighted || isWinner
              ? 'var(--accent)'
              : isLive && hasTeam
                ? '#38bdf8'
                : 'var(--border)'
          }
          strokeWidth={isHighlighted || isWinner ? 1.8 : 1}
        />
        {hasTeam && (
          <rect
            x={x + 1}
            y={yBox + 3}
            width={3.5}
            height={SLOT_H - 6}
            rx={2}
            fill={accent}
          />
        )}
        <text
          x={x + (hasTeam ? 11 : 9)}
          y={yCenter + 4}
          fontSize="11"
          fontWeight={isWinner ? '800' : hasTeam ? '700' : '600'}
          fill={isWinner ? 'var(--accent)' : hasTeam ? 'var(--text-primary)' : 'var(--text-muted)'}
        >
          {hasTeam ? (teamName.length > 13 ? `${teamName.slice(0, 12)}…` : teamName) : fallbackLabel}
        </text>
        {showScore && (
          <g>
            <rect
              x={x + SLOT_W - 28}
              y={yBox + 3}
              width={24}
              height={SLOT_H - 6}
              rx={4}
              fill={isWinner ? 'var(--accent)' : 'var(--bg-surface)'}
            />
            <text
              x={x + SLOT_W - 16}
              y={yCenter + 4}
              textAnchor="middle"
              fontSize="10.5"
              fontWeight="800"
              fill={isWinner ? '#ffffff' : 'var(--text-primary)'}
            >
              {score}
            </text>
          </g>
        )}
      </g>
    );
  };

  const renderBracketSide = (cols: PositionedMatch[][], prefix: 'wb' | 'lb') => (
    <>
      {cols.map((col, cIdx) =>
        col.map((pm) => {
          const m = pm.match;
          const rightX = pm.x + ARM_W;
          const teamAText = cleanSlotLabel(m.teamA);
          const teamBText = cleanSlotLabel(m.teamB);
          const loserTagA = prefix === 'lb' ? loserSourceMap.get(`${m.id}:A`) : undefined;
          const loserTagB = prefix === 'lb' ? loserSourceMap.get(`${m.id}:B`) : undefined;
          const isLive = m.status === 'live';
          const isFin = m.status === 'finished';
          const isLastCol = cIdx === cols.length - 1;
          const isFinalSingleMatch = isLastCol && isSingleElimination && col.length === 1;

          const nextCol = cols[cIdx + 1];
          const nextPm = nextCol?.find(n => n.match.id === m.nextMatchId);
          const outX = nextPm
            ? nextPm.x
            : isLastCol && gfMain
              ? gfX
              : pm.x + COL_W;

          const r = 6;
          const lineColor = isLive ? '#38bdf8' : isFin ? 'var(--accent)' : 'var(--border-hover)';

          return (
            <g key={m.id}>
              {/* Smooth rounded bracket fork connector */}
              <path
                d={`M ${pm.x + SLOT_W} ${pm.yTop} H ${rightX - r} Q ${rightX} ${pm.yTop} ${rightX} ${pm.yTop + r} V ${pm.yBot - r} Q ${rightX} ${pm.yBot} ${rightX - r} ${pm.yBot} H ${pm.x + SLOT_W}`}
                stroke={lineColor}
                strokeWidth={isLive ? 2 : 1.6}
                fill="none"
              />
              {/* Advancing horizontal line */}
              <path
                d={`M ${rightX} ${pm.yMid} H ${outX}`}
                stroke={isFin ? 'var(--accent)' : 'var(--border-hover)'}
                strokeWidth={isFin ? 2 : 1.6}
                fill="none"
              />

              {/* Slot A & Slot B Cards */}
              {renderSlotPill(
                pm.x,
                pm.yTop,
                teamAText,
                m.scoreA,
                Boolean(isFin && m.winner && m.winner === teamAText),
                isLive,
                isFin,
                loserTagA ? `L${loserTagA}` : 'TBD'
              )}
              {renderSlotPill(
                pm.x,
                pm.yBot,
                teamBText,
                m.scoreB,
                Boolean(isFin && m.winner && m.winner === teamBText),
                isLive,
                isFin,
                loserTagB ? `L${loserTagB}` : 'TBD'
              )}

              {/* Game Number Pill Badge (G1, G2...) — opaque base so connector line never cuts through text */}
              <g>
                <rect
                  x={rightX - 16}
                  y={pm.yMid - 10}
                  width={32}
                  height={20}
                  rx={10}
                  fill="var(--bg-surface)"
                />
                <rect
                  x={rightX - 16}
                  y={pm.yMid - 10}
                  width={32}
                  height={20}
                  rx={10}
                  fill={isLive ? '#0284c7' : isFin ? 'rgba(16, 185, 129, 0.18)' : 'var(--bg-elevated)'}
                  stroke={isLive ? '#38bdf8' : isFin ? '#10b981' : 'var(--border)'}
                  strokeWidth={1.2}
                />
                <text
                  x={rightX}
                  y={pm.yMid + 3.5}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="800"
                  fill={isLive ? '#ffffff' : isFin ? '#10b981' : 'var(--text-primary)'}
                >
                  {pm.gLabel}
                </text>
              </g>

              {/* Output tag (W# or Champion slot) */}
              {!nextPm && !(isLastCol && gfMain) && (() => {
                const winnerName = cleanSlotLabel(m.winner);
                return (
                  <g>
                    <text
                      x={rightX + 21}
                      y={pm.yMid - 6}
                      fontSize="9.5"
                      fontWeight="700"
                      fill="var(--text-muted)"
                    >
                      {pm.wLabel}
                    </text>
                    {isFinalSingleMatch && (
                      <text
                        x={outX}
                        y={pm.yMid - SLOT_H / 2 - 5}
                        fontSize="9.5"
                        fontWeight="800"
                        letterSpacing="0.06em"
                        fill="var(--accent)"
                      >
                        CHAMPION
                      </text>
                    )}
                    {renderSlotPill(
                      outX,
                      pm.yMid,
                      winnerName,
                      0,
                      Boolean(isFin && winnerName),
                      false,
                      false,
                      isFinalSingleMatch ? `Champion / ${pm.wLabel}` : pm.wLabel
                    )}
                  </g>
                );
              })()}
              {(nextPm || (isLastCol && gfMain)) && (
                <text
                  x={rightX + 21}
                  y={pm.yMid - 6}
                  fontSize="9.5"
                  fontWeight="700"
                  fill="var(--text-muted)"
                >
                  {pm.wLabel}
                </text>
              )}
            </g>
          );
        })
      )}
    </>
  );

  return (
    <div
      style={{
        background: 'var(--bg-surface)',
        border: '1px solid var(--border)',
        borderRadius: 16,
        padding: '20px 22px',
        width: '100%',
        boxSizing: 'border-box',
        boxShadow: 'var(--shadow-sm)',
      }}
    >
      {/* Title & Legend Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
          paddingBottom: 14,
          marginBottom: 14,
          borderBottom: '1px solid var(--border-light)',
        }}
      >
        <div>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
            <span
              style={{
                fontSize: 10,
                fontWeight: 800,
                textTransform: 'uppercase',
                letterSpacing: '0.07em',
                padding: '2px 8px',
                borderRadius: 999,
                background: 'var(--accent-light)',
                color: 'var(--accent)',
                border: '1px solid var(--accent-border)',
              }}
            >
              {isSingleElimination ? 'Single Elimination' : 'Double Elimination'}
            </span>
            <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-muted)' }}>
              {sportName}
            </span>
          </div>
          <h2 style={{ margin: 0, fontSize: 20, fontWeight: 900, color: 'var(--text-primary)' }}>
            {totalTeams} Team {isSingleElimination ? 'Tournament' : 'Double Elimination'} Bracket
          </h2>
        </div>

        <div
          style={{
            display: 'flex',
            gap: 14,
            padding: '7px 14px',
            borderRadius: 10,
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border)',
            fontSize: 11.5,
            fontWeight: 700,
            color: 'var(--text-secondary)',
          }}
        >
          <span><strong style={{ color: 'var(--accent)' }}>W</strong> - winners</span>
          {!isSingleElimination && <span><strong style={{ color: 'var(--text-primary)' }}>L</strong> - losers</span>}
          <span><strong style={{ color: 'var(--text-primary)' }}>G</strong> - games</span>
        </div>
      </div>

      {/* Horizontal Scrollable Bracket SVG (responsive viewBox scaling) */}
      <div style={{ width: '100%', overflowX: 'auto', WebkitOverflowScrolling: 'touch', paddingBottom: 8 }}>
        <svg
          viewBox={`0 0 ${totalWidth} ${totalHeight}`}
          style={{
            width: '100%',
            maxWidth: `${totalWidth}px`,
            minWidth: `${Math.min(totalWidth, 640)}px`,
            height: 'auto',
            display: 'block',
            margin: '0 auto',
          }}
        >
          {/* Section Header Badges */}
          <g>
            <rect x={LEFT_PAD} y={6} width={136} height={24} rx={6} fill="var(--accent-light)" stroke="var(--accent-border)" />
            <text x={LEFT_PAD + 68} y={22} textAnchor="middle" fontSize="11" fontWeight="800" fill="var(--accent)">
              {isSingleElimination ? 'TOURNAMENT TREE' : 'UPPER BRACKET'}
            </text>
          </g>

          {lbPositioned.length > 0 && (
            <g>
              <line
                x1={LEFT_PAD}
                y1={lbOffsetY - 82}
                x2={totalWidth - 20}
                y2={lbOffsetY - 82}
                stroke="var(--border-light)"
                strokeDasharray="4 4"
              />
              <rect x={LEFT_PAD} y={lbOffsetY - 70} width={136} height={24} rx={6} fill="var(--bg-elevated)" stroke="var(--border)" />
              <text x={LEFT_PAD + 68} y={lbOffsetY - 54} textAnchor="middle" fontSize="11" fontWeight="800" fill="var(--text-secondary)">
                LOWER BRACKET
              </text>
            </g>
          )}

          {/* Winner's & Loser's Bracket Trees */}
          {renderBracketSide(wbPositioned, 'wb')}
          {renderBracketSide(lbPositioned, 'lb')}

          {/* Grand Final Junction */}
          {gfMain && (() => {
            const gfTeamA = cleanSlotLabel(gfMain.teamA) || (wbLast?.match.status === 'finished' ? cleanSlotLabel(wbLast.match.winner) : '');
            const gfTeamB = cleanSlotLabel(gfMain.teamB) || (lbLast?.match.status === 'finished' ? cleanSlotLabel(lbLast.match.winner) : '');
            const gfLive = gfMain.status === 'live';
            const gfFin = gfMain.status === 'finished';
            const gfLineColor = gfLive ? '#38bdf8' : gfFin ? 'var(--accent)' : 'var(--border-hover)';
            const r = 6;
            const resetMidY = (gfMidY + gfBotY + 36) / 2;

            const gfChampName = cleanSlotLabel(gfMain.winner);
            const resetChampName = gfReset ? cleanSlotLabel(gfReset.winner) : '';

            return (
              <g>
                {/* Smooth rounded bracket fork connector from Upper & Lower Winner slots */}
                <path
                  d={`M ${gfX + SLOT_W} ${gfTopY} H ${gfRightX - r} Q ${gfRightX} ${gfTopY} ${gfRightX} ${gfTopY + r} V ${gfBotY - r} Q ${gfRightX} ${gfBotY} ${gfRightX - r} ${gfBotY} H ${gfX + SLOT_W}`}
                  stroke={gfLineColor}
                  strokeWidth={gfLive ? 2 : 1.8}
                  fill="none"
                />
                {/* Advancing horizontal line to Finals Winner / Champion Slot */}
                <path
                  d={`M ${gfRightX} ${gfMidY} H ${gfChampX}`}
                  stroke={gfFin ? 'var(--accent)' : 'var(--border-hover)'}
                  strokeWidth={2}
                  fill="none"
                />

                {/* Upper Bracket Winner Slot & Lower Bracket Winner Slot */}
                {renderSlotPill(
                  gfX,
                  gfTopY,
                  gfTeamA,
                  gfMain.scoreA,
                  Boolean(gfFin && gfMain.winner && gfMain.winner === gfTeamA),
                  gfLive,
                  gfFin,
                  wbLast ? wbLast.wLabel : 'Upper Winner'
                )}
                {renderSlotPill(
                  gfX,
                  gfBotY,
                  gfTeamB,
                  gfMain.scoreB,
                  Boolean(gfFin && gfMain.winner && gfMain.winner === gfTeamB),
                  gfLive,
                  gfFin,
                  lbLast ? lbLast.wLabel : 'Lower Winner'
                )}

                {/* Grand Final Game Badge (opaque backing so connector never cuts through) */}
                <rect
                  x={gfRightX - 18}
                  y={gfMidY - 11}
                  width={36}
                  height={22}
                  rx={11}
                  fill="var(--bg-surface)"
                />
                <rect
                  x={gfRightX - 18}
                  y={gfMidY - 11}
                  width={36}
                  height={22}
                  rx={11}
                  fill={gfLive ? '#0284c7' : gfFin ? 'rgba(16, 185, 129, 0.2)' : 'var(--bg-elevated)'}
                  stroke={gfLive ? '#38bdf8' : gfFin ? '#10b981' : 'var(--accent)'}
                  strokeWidth={1.4}
                />
                <text
                  x={gfRightX}
                  y={gfMidY + 3.5}
                  textAnchor="middle"
                  fontSize="10.5"
                  fontWeight="800"
                  fill={gfLive ? '#ffffff' : gfFin ? '#10b981' : 'var(--accent)'}
                >
                  G{gfNum}
                </text>

                <text
                  x={gfRightX + 22}
                  y={gfMidY - 6}
                  fontSize="9.5"
                  fontWeight="700"
                  fill="var(--text-muted)"
                >
                  W{gfNum}
                </text>

                {/* Finals Winner / Champion Slot Pill */}
                <text
                  x={gfChampX}
                  y={gfMidY - SLOT_H / 2 - 5}
                  fontSize="9.5"
                  fontWeight="800"
                  letterSpacing="0.06em"
                  fill="var(--accent)"
                >
                  {gfReset ? 'FINALS WINNER' : 'CHAMPION'}
                </text>
                {renderSlotPill(
                  gfChampX,
                  gfMidY,
                  gfChampName,
                  0,
                  Boolean(gfFin && gfChampName),
                  false,
                  false,
                  gfReset ? `W${gfNum}` : `Champion / W${gfNum}`
                )}

                {/* Dashed Bracket Reset Game (G15*) */}
                {gfReset && (
                  <g>
                    <path
                      d={`M ${gfChampX + SLOT_W} ${gfMidY} H ${gfResetForkX} V ${gfBotY + 36} H ${gfRightX}`}
                      stroke="var(--text-muted)"
                      strokeWidth={1.6}
                      strokeDasharray="6 4"
                      fill="none"
                    />
                    <path
                      d={`M ${gfResetForkX} ${resetMidY} H ${gfResetChampX}`}
                      stroke="var(--text-muted)"
                      strokeWidth={1.6}
                      strokeDasharray="6 4"
                      fill="none"
                    />
                    <rect
                      x={gfResetForkX - 20}
                      y={resetMidY - 11}
                      width={40}
                      height={22}
                      rx={11}
                      fill="var(--bg-surface)"
                    />
                    <rect
                      x={gfResetForkX - 20}
                      y={resetMidY - 11}
                      width={40}
                      height={22}
                      rx={11}
                      fill="var(--bg-elevated)"
                      stroke="var(--border-hover)"
                      strokeDasharray="3 2"
                    />
                    <text
                      x={gfResetForkX}
                      y={resetMidY + 3.5}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="800"
                      fill="var(--text-primary)"
                    >
                      G{resetNum}*
                    </text>
                    <text x={gfRightX + 10} y={gfBotY + 29} fontSize="10.5" fontWeight="700" fill="var(--text-muted)">
                      L{gfNum}
                    </text>
                    <text
                      x={gfResetChampX}
                      y={resetMidY - SLOT_H / 2 - 5}
                      fontSize="9.5"
                      fontWeight="800"
                      letterSpacing="0.06em"
                      fill="var(--accent)"
                    >
                      CHAMPION
                    </text>
                    {renderSlotPill(
                      gfResetChampX,
                      resetMidY,
                      resetChampName,
                      0,
                      Boolean(gfReset.status === 'finished' && resetChampName),
                      false,
                      false,
                      'Champion'
                    )}
                    <text x={gfRightX + 14} y={gfMidY + 26} fontSize="9.5" fontStyle="italic" fill="var(--text-muted)">
                      * deciding game if it&apos;s
                    </text>
                    <text x={gfRightX + 14} y={gfMidY + 38} fontSize="9.5" fontStyle="italic" fill="var(--text-muted)">
                      the first loss for the
                    </text>
                    <text x={gfRightX + 14} y={gfMidY + 50} fontSize="9.5" fontStyle="italic" fill="var(--text-muted)">
                      losing team in G{gfNum}
                    </text>
                  </g>
                )}
              </g>
            );
          })()}
        </svg>
      </div>

      {/* Champion Banner */}
      {(() => {
        const lastWb = wbRounds[wbRounds.length - 1]?.[0];
        const champ = isSingleElimination
          ? lastWb?.status === 'finished' ? lastWb.winner : undefined
          : (gfReset?.status === 'finished' && gfReset.winner) ||
          (gfMain?.status === 'finished' && gfMain.winner && !gfReset?.winner ? gfMain.winner : undefined);
        if (!champ || /^(tbd|winner|loser)/i.test(champ)) return null;
        return (
          <div
            style={{
              marginTop: 12,
              padding: '10px 14px',
              borderRadius: 10,
              background: 'rgba(245, 158, 11, 0.14)',
              border: '1px solid rgba(245, 158, 11, 0.35)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              fontSize: 13,
              fontWeight: 800,
              color: '#f59e0b',
            }}
          >
            <TrophyIcon size={16} color="#f59e0b" />
            <span>Tournament Champion: {champ}</span>
          </div>
        );
      })()}
    </div>
  );
}

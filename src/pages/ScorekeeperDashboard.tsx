import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import type { FormEvent, ReactNode } from 'react';
import { useApp } from '../context/AppContext';
import { SPORTS_CATALOG, getSportName, getSportIcon } from '../lib/sports';
import { isPlaceholder } from '../lib/bracket';
import {
  getSportFoulRules,
  getPlayerTotalFouls,
  getPlayerFoulBreakdown,
  getPlayerRosterStatus,
} from '../lib/fouls';
import { MapPinIcon, CheckIcon, FlameIcon, LockIcon, CalendarIcon, AlertTriangleIcon, UsersIcon, PlusIcon, XIcon } from '../components/Icons';
import type { Match, GameOfficial, Player, PlayerRosterStatus } from '../types';

// ─────────────────────────────────────────────────────────────
// OFFLINE QUEUE
// ─────────────────────────────────────────────────────────────
interface OfflineEntry {
  matchId: string;
  scoreA: number;
  scoreB: number;
  ts: number;
}

const OFFLINE_KEY = 'padula_offline_queue';

function loadQueue(): OfflineEntry[] {
  try {
    return JSON.parse(localStorage.getItem(OFFLINE_KEY) ?? '[]');
  } catch {
    return [];
  }
}

function saveQueue(q: OfflineEntry[]) {
  try {
    localStorage.setItem(OFFLINE_KEY, JSON.stringify(q));
  } catch {
    /* storage full or blocked: scores still live in component state */
  }
}

function useOnlineStatus() {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}

// ─────────────────────────────────────────────────────────────
// SPORT SPECIFIC SCORING DESKS
// ─────────────────────────────────────────────────────────────
interface ScoringProps {
  match: Match;
  editA: number;
  editB: number;
  setEditA: (n: number) => void;
  setEditB: (n: number) => void;
  isLocked: boolean;
  onQuickSave: (scoreA: number, scoreB: number) => void;
}

function makeAdjuster({ editA, editB, setEditA, setEditB, isLocked, onQuickSave }: ScoringProps) {
  return (team: 'A' | 'B', delta: number) => {
    if (isLocked) return;
    const a = team === 'A' ? Math.max(0, editA + delta) : editA;
    const b = team === 'B' ? Math.max(0, editB + delta) : editB;
    setEditA(a);
    setEditB(b);
    onQuickSave(a, b);
  };
}

function TeamButtons({ title, steps, onAdjust, children }: {
  title: string;
  steps: number[];
  onAdjust: (delta: number) => void;
  children?: ReactNode;
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0, height: '100%' }}>
      <div
        title={title}
        style={{
          fontSize: '11px',
          color: 'var(--text-muted)',
          marginBottom: '6px',
          textAlign: 'center',
          fontWeight: 600,
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          lineHeight: 1.25,
        }}
      >
        {title}
      </div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${Math.max(1, steps.length)}, minmax(0, 1fr))`,
          gap: '6px',
        }}
      >
        {steps.map(d => (
          <button
            key={d}
            type="button"
            className={`btn btn-sm ${d > 0 ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => onAdjust(d)}
            style={{
              minHeight: '44px',
              minWidth: 0,
              fontSize: d < 0 ? '11.5px' : '15px',
              fontWeight: 800,
              padding: '6px 4px',
              borderRadius: '10px',
              justifyContent: 'center',
            }}
          >
            {d === -1 ? 'Undo' : d > 0 ? `+${d}` : d}
          </button>
        ))}
      </div>
      {children}
    </div>
  );
}

// Basketball: primary scoring + next period upfront; secondary actions (fouls/timeouts/subs) collapsible
function BasketballScoringDesk(props: ScoringProps) {
  const { match, isLocked } = props;
  const adjust = makeAdjuster(props);
  const periods = ['Q1', 'Q2', 'Q3', 'Q4', 'OT'] as const;
  const [quarter, setQuarter] = useState<'Q1' | 'Q2' | 'Q3' | 'Q4' | 'OT'>('Q1');
  const [foulsA, setFoulsA] = useState(0);
  const [foulsB, setFoulsB] = useState(0);
  const [timeoutsA, setTimeoutsA] = useState(0);
  const [timeoutsB, setTimeoutsB] = useState(0);
  const [subsA, setSubsA] = useState(0);
  const [subsB, setSubsB] = useState(0);
  const [showSecondary, setShowSecondary] = useState(false);

  const nextPeriod = () => {
    const idx = periods.indexOf(quarter);
    if (idx < periods.length - 1) setQuarter(periods[idx + 1]);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
        {periods.map(q => (
          <button
            key={q}
            type="button"
            className={`btn btn-sm ${quarter === q ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => setQuarter(q)}
            style={{ padding: '5px 11px', fontSize: '11.5px', borderRadius: '14px', minHeight: '34px' }}
          >
            {q}
          </button>
        ))}
        {!isLocked && quarter !== 'OT' && (
          <button
            type="button"
            className="btn btn-sm btn-outline"
            onClick={nextPeriod}
            style={{ padding: '5px 12px', fontSize: '11.5px', fontWeight: 700, borderRadius: '14px', minHeight: '34px' }}
          >
            Next Period →
          </button>
        )}
      </div>

      {!isLocked && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
          <TeamButtons title={`${match.teamA}`} steps={[-1, 1, 2, 3]} onAdjust={d => adjust('A', d)} />
          <TeamButtons title={`${match.teamB}`} steps={[-1, 1, 2, 3]} onAdjust={d => adjust('B', d)} />
        </div>
      )}

      {!isLocked && (
        <div style={{ borderTop: '1px solid var(--border-light)', paddingTop: '8px' }}>
          <button
            type="button"
            className="btn btn-xs btn-ghost"
            onClick={() => setShowSecondary(s => !s)}
            style={{ width: '100%', justifyContent: 'center', fontSize: '11.5px', fontWeight: 700 }}
          >
            {showSecondary ? '▾ Hide Secondary Controls (Fouls / Timeouts / Substitutions)' : '▸ Secondary Controls (Fouls / Timeouts / Substitutions)'}
          </button>
          {showSecondary && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginTop: '8px', padding: '10px', borderRadius: '8px', background: 'var(--bg-elevated)' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '11px' }}>
                <div style={{ fontWeight: 700, textAlign: 'center' }}>{match.teamA}</div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>Fouls: <strong>{foulsA}</strong></span>
                  <button type="button" className="btn btn-xs btn-outline" onClick={() => setFoulsA(f => f + 1)}>+Foul</button>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>Timeouts: <strong>{timeoutsA}</strong></span>
                  <button type="button" className="btn btn-xs btn-outline" onClick={() => setTimeoutsA(t => t + 1)}>+Timeout</button>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>Substitutions: <strong>{subsA}</strong></span>
                  <button type="button" className="btn btn-xs btn-outline" onClick={() => setSubsA(s => s + 1)}>+Sub</button>
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '11px' }}>
                <div style={{ fontWeight: 700, textAlign: 'center' }}>{match.teamB}</div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>Fouls: <strong>{foulsB}</strong></span>
                  <button type="button" className="btn btn-xs btn-outline" onClick={() => setFoulsB(f => f + 1)}>+Foul</button>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>Timeouts: <strong>{timeoutsB}</strong></span>
                  <button type="button" className="btn btn-xs btn-outline" onClick={() => setTimeoutsB(t => t + 1)}>+Timeout</button>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>Substitutions: <strong>{subsB}</strong></span>
                  <button type="button" className="btn btn-xs btn-outline" onClick={() => setSubsB(s => s + 1)}>+Sub</button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// Volleyball, badminton, table tennis, sepak takraw:
// the match score is GAMES (or sets) WON, so the bracket winner is correct.
interface GamesConfig {
  keyword: string;
  pointsToWin: number;
  bestOf: number;
  decidingPoints?: number; // e.g. 15 in a deciding volleyball set
  cap?: number;            // e.g. 30 in badminton
}

// Default rules. Confirm these with your sports director.
const GAMES_CONFIG: GamesConfig[] = [
  { keyword: 'volleyball', pointsToWin: 25, bestOf: 5, decidingPoints: 15 },
  { keyword: 'badminton', pointsToWin: 21, bestOf: 3, cap: 30 },
  { keyword: 'table tennis', pointsToWin: 11, bestOf: 5 },
  { keyword: 'sepak takraw', pointsToWin: 21, bestOf: 3 },
];

function GamesDesk(props: ScoringProps & GamesConfig) {
  const { match, editA, editB, setEditA, setEditB, isLocked, onQuickSave, pointsToWin, bestOf, decidingPoints, cap } = props;
  const [ptsA, setPtsA] = useState(0);
  const [ptsB, setPtsB] = useState(0);
  const [history, setHistory] = useState<{ a: number; b: number }[]>([]);

  const gamesToWin = Math.ceil(bestOf / 2);
  const isDeciding = editA === gamesToWin - 1 && editB === gamesToWin - 1;
  const target = isDeciding && decidingPoints ? decidingPoints : pointsToWin;
  const matchOver = editA >= gamesToWin || editB >= gamesToWin;

  const gameWinner = (a: number, b: number): 'A' | 'B' | null => {
    const reached = a >= target || b >= target;
    const clear = Math.abs(a - b) >= 2 || (cap !== undefined && (a >= cap || b >= cap));
    return reached && clear ? (a > b ? 'A' : 'B') : null;
  };

  const addPoint = (team: 'A' | 'B') => {
    if (isLocked || matchOver) return;
    const a = ptsA + (team === 'A' ? 1 : 0);
    const b = ptsB + (team === 'B' ? 1 : 0);
    const winner = gameWinner(a, b);
    if (winner) {
      const nextA = editA + (winner === 'A' ? 1 : 0);
      const nextB = editB + (winner === 'B' ? 1 : 0);
      setHistory(h => [...h, { a, b }]);
      setPtsA(0);
      setPtsB(0);
      setEditA(nextA);
      setEditB(nextB);
      onQuickSave(nextA, nextB);
    } else {
      setPtsA(a);
      setPtsB(b);
    }
  };

  const removePoint = (team: 'A' | 'B') => {
    if (isLocked) return;
    if (team === 'A') setPtsA(p => Math.max(0, p - 1));
    else setPtsB(p => Math.max(0, p - 1));
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
      <div style={{ background: 'var(--bg-elevated)', padding: '8px 12px', borderRadius: '8px', fontSize: '11px' }}>
        <div style={{ fontWeight: 700, color: 'var(--text-muted)', marginBottom: '4px', textTransform: 'uppercase' }}>
          Best of {bestOf} · {target} pts, win by 2 · Games won: {editA} – {editB}
        </div>
        {history.length > 0 && (
          <div style={{ display: 'flex', gap: '10px', justifyContent: 'space-around', flexWrap: 'wrap' }}>
            {history.map((g, i) => (
              <div key={i} style={{ textAlign: 'center' }}>
                <span style={{ color: 'var(--text-muted)' }}>G{i + 1}: </span>
                <strong>{g.a} - {g.b}</strong>
              </div>
            ))}
          </div>
        )}
      </div>

      {!isLocked && (
        matchOver ? (
          <div style={{ textAlign: 'center', fontSize: '12px', color: 'var(--text-secondary)' }}>
            Match decided. Review the score, then finalize.
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
            {([['A', match.teamA, ptsA], ['B', match.teamB, ptsB]] as const).map(([team, name, pts]) => (
              <div key={team} style={{ textAlign: 'center' }}>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{name}</div>
                <div style={{ fontSize: '26px', fontWeight: 800, margin: '4px 0' }}>{pts}</div>
                <div style={{ display: 'flex', gap: '6px', justifyContent: 'center' }}>
                  <button type="button" className="btn btn-sm btn-ghost" onClick={() => removePoint(team)}>-1</button>
                  <button type="button" className="btn btn-sm btn-primary" onClick={() => addPoint(team)}>+1 Pt</button>
                </div>
              </div>
            ))}
          </div>
        )
      )}
    </div>
  );
}

// Chess: Win / Draw / Loss
function ChessScoringDesk({ match, setEditA, setEditB, isLocked, onQuickSave }: ScoringProps) {
  const setResult = (a: number, b: number) => {
    if (isLocked) return;
    setEditA(a);
    setEditB(b);
    onQuickSave(a, b);
  };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
      <div style={{ fontSize: '11px', color: 'var(--text-muted)', textAlign: 'center' }}>
        1 Pt (Win), 0.5 Pt (Draw), 0 Pt (Loss). A drawn knockout needs a tiebreak game recorded as 1–0.
      </div>
      {!isLocked && (
        <div style={{ display: 'flex', gap: '8px', justifyContent: 'center', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-sm btn-primary" onClick={() => setResult(1, 0)}>1 – 0 ({match.teamA} Wins)</button>
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => setResult(0.5, 0.5)}>0.5 – 0.5 (Draw)</button>
          <button type="button" className="btn btn-sm btn-primary" onClick={() => setResult(0, 1)}>0 – 1 ({match.teamB} Wins)</button>
        </div>
      )}
    </div>
  );
}

// Cheerdance: judged sport. Enter each team's total in the score boxes above.
function CheerdanceScoringDesk() {
  return (
    <div style={{ fontSize: '11px', color: 'var(--text-muted)', textAlign: 'center' }}>
      Judged sport: enter each team's total from the judges' sheet in the score boxes above.
    </div>
  );
}

// Esports (maps won) and every other sport (points / goals)
function SimpleDesk(props: ScoringProps & { label: string }) {
  const { match, isLocked, label } = props;
  const adjust = makeAdjuster(props);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
      <div style={{ fontSize: '11px', color: 'var(--text-muted)', textAlign: 'center' }}>{label}</div>
      {!isLocked && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
          <TeamButtons title={match.teamA} steps={[-1, 1]} onAdjust={d => adjust('A', d)} />
          <TeamButtons title={match.teamB} steps={[-1, 1]} onAdjust={d => adjust('B', d)} />
        </div>
      )}
    </div>
  );
}

function SportDesk(props: ScoringProps) {
  const name = getSportName(props.match.sport).toLowerCase();
  const games = GAMES_CONFIG.find(c => name.includes(c.keyword));
  if (games) return <GamesDesk {...props} {...games} />;
  if (name.includes('basketball')) return <BasketballScoringDesk {...props} />;
  if (name.includes('chess')) return <ChessScoringDesk {...props} />;
  if (name.includes('cheer')) return <CheerdanceScoringDesk />;
  if (name.includes('legends') || name.includes('dota') || name.includes('valorant')) {
    return <SimpleDesk {...props} label="Esports · Maps won" />;
  }
  return <SimpleDesk {...props} label="Points / Goals" />;
}

// ─────────────────────────────────────────────────────────────
// QUICK "GIVE FOUL" POPUP MODAL
// ─────────────────────────────────────────────────────────────
function GiveFoulPopup({
  match,
  isLocked,
  canEdit,
}: {
  match: Match;
  isLocked: boolean;
  canEdit: boolean;
}) {
  const { players, teams, recordPlayerFoul } = useApp();
  const [isOpen, setIsOpen] = useState(false);
  const [selectedSide, setSelectedSide] = useState<'A' | 'B'>('A');
  const [selectedPlayerId, setSelectedPlayerId] = useState<string>('');
  const [selectedFoulType, setSelectedFoulType] = useState<string>('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const foulRules = useMemo(() => getSportFoulRules(match.sport), [match.sport]);

  useEffect(() => {
    if (!selectedFoulType && foulRules.types.length > 0) {
      setSelectedFoulType(foulRules.types[0].id);
    }
  }, [foulRules.types, selectedFoulType]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen]);

  const teamAObj = useMemo(
    () =>
      teams.find(t => t.name.toLowerCase() === (match.teamA || '').toLowerCase() && (t.sport === match.sport || getSportName(t.sport) === getSportName(match.sport))) ||
      teams.find(t => t.name.toLowerCase() === (match.teamA || '').toLowerCase()),
    [teams, match.teamA, match.sport]
  );

  const teamBObj = useMemo(
    () =>
      teams.find(t => t.name.toLowerCase() === (match.teamB || '').toLowerCase() && (t.sport === match.sport || getSportName(t.sport) === getSportName(match.sport))) ||
      teams.find(t => t.name.toLowerCase() === (match.teamB || '').toLowerCase()),
    [teams, match.teamB, match.sport]
  );

  const getTeamRoster = useCallback(
    (teamObj: typeof teamAObj, fallbackName: string): Player[] => {
      if (!teamObj && isPlaceholder(fallbackName)) return [];
      const direct = players.filter(p => {
        if (teamObj && p.teamId === teamObj.id) return true;
        if (teamObj && (teamObj.players || []).includes(p.id)) return true;
        return false;
      });
      if (direct.length > 0) return direct;
      if (teamObj?.department) {
        return players.filter(
          p =>
            p.isActive !== false &&
            p.department === teamObj.department &&
            (p.sport === match.sport || getSportName(p.sport) === getSportName(match.sport))
        );
      }
      return [];
    },
    [players, match.sport]
  );

  const rosterA = useMemo(() => getTeamRoster(teamAObj, match.teamA), [getTeamRoster, teamAObj, match.teamA]);
  const rosterB = useMemo(() => getTeamRoster(teamBObj, match.teamB), [getTeamRoster, teamBObj, match.teamB]);

  const activeRoster = selectedSide === 'A' ? rosterA : rosterB;

  const getPlayerMatchFouls = (p: Player) => {
    const rec = match.playerMatchFouls?.[p.id];
    return rec ? rec.total : getPlayerTotalFouls(p);
  };

  const selectedPlayer = activeRoster.find(p => p.id === selectedPlayerId) || activeRoster[0];

  const handleGiveFoul = (delta: 1 | -1) => {
    if (!selectedPlayer || !selectedFoulType || isLocked || !canEdit) return;
    recordPlayerFoul(selectedPlayer.id, selectedFoulType, delta, match.id);
    const foulLabel = foulRules.types.find(ft => ft.id === selectedFoulType)?.label || selectedFoulType;
    setFeedback(
      delta > 0
        ? `Recorded ${foulLabel} on #${selectedPlayer.jerseyNumber} ${selectedPlayer.name}.`
        : `Removed 1 ${foulLabel} from #${selectedPlayer.jerseyNumber} ${selectedPlayer.name}.`
    );
    setTimeout(() => setFeedback(null), 3000);
  };

  if (isLocked || !canEdit || isPlaceholder(match.teamA) || isPlaceholder(match.teamB)) {
    return null;
  }

  const modal = isOpen ? (
    <div
      onClick={() => setIsOpen(false)}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 10000,
        background: 'rgba(6, 11, 25, 0.72)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
    >
      <div
        className="glass-card"
        onClick={e => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '540px',
          maxHeight: '88vh',
          display: 'flex',
          flexDirection: 'column',
          background: 'var(--bg-surface)',
          border: '1px solid var(--border)',
          borderRadius: '16px',
          boxShadow: '0 24px 64px rgba(0, 0, 0, 0.45)',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            padding: '14px 18px',
            borderBottom: '1px solid var(--border)',
            background: 'var(--bg-elevated)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <AlertTriangleIcon size={17} color="#f59e0b" />
            <div>
              <div style={{ fontSize: '15px', fontWeight: 800, color: 'var(--text-primary)' }}>
                Give Player Foul
              </div>
              <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                {getSportName(match.sport)} · {match.teamA} vs {match.teamB}
              </div>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-xs btn-ghost"
            onClick={() => setIsOpen(false)}
            aria-label="Close Give Foul popup"
          >
            <XIcon size={16} />
          </button>
        </div>

        <div style={{ padding: '16px 18px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {/* Team Switcher */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            {(['A', 'B'] as const).map(side => {
              const name = side === 'A' ? match.teamA : match.teamB;
              const roster = side === 'A' ? rosterA : rosterB;
              const active = selectedSide === side;
              return (
                <button
                  key={side}
                  type="button"
                  className={`btn btn-sm ${active ? 'btn-primary' : 'btn-outline'}`}
                  onClick={() => {
                    setSelectedSide(side);
                    setSelectedPlayerId('');
                  }}
                  style={{ justifyContent: 'space-between', fontWeight: 700 }}
                >
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</span>
                  <span style={{ fontSize: '10.5px', opacity: 0.85 }}>({roster.length})</span>
                </button>
              );
            })}
          </div>

          {/* Player Dropdown */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <span style={{ fontSize: '11px', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Select Player (#Jersey · Name)
            </span>
            {activeRoster.length === 0 ? (
              <div style={{ padding: '12px', textAlign: 'center', fontSize: '12px', color: 'var(--text-muted)', background: 'var(--bg-elevated)', borderRadius: '10px', border: '1px dashed var(--border)' }}>
                No players found for {selectedSide === 'A' ? match.teamA : match.teamB}. Use &quot;Manage List&quot; to add players.
              </div>
            ) : (
              <>
                <select
                  className="form-input"
                  value={selectedPlayer?.id || ''}
                  onChange={e => setSelectedPlayerId(e.target.value)}
                  style={{ fontSize: '13px', fontWeight: 600, padding: '9px 10px' }}
                >
                  {activeRoster.map(p => {
                    const total = getPlayerMatchFouls(p);
                    const isFouledOut = foulRules.foulOutLimit ? total >= foulRules.foulOutLimit : false;
                    return (
                      <option key={p.id} value={p.id}>
                        #{String(p.jerseyNumber || '0').padStart(2, '0')} · {p.name} ({total} Foul{total === 1 ? '' : 's'}{isFouledOut ? ' · OUT' : ''})
                      </option>
                    );
                  })}
                </select>
                {selectedPlayer && (() => {
                  const total = getPlayerMatchFouls(selectedPlayer);
                  const isFouledOut = foulRules.foulOutLimit ? total >= foulRules.foulOutLimit : false;
                  return (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '7px 10px', borderRadius: '8px', background: 'var(--bg-elevated)', border: '1px solid var(--border)', fontSize: '12px' }}>
                      <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                        #{String(selectedPlayer.jerseyNumber || '0').padStart(2, '0')} · {selectedPlayer.name}
                      </span>
                      <span
                        style={{
                          fontSize: '11px',
                          fontWeight: 800,
                          padding: '2px 8px',
                          borderRadius: '999px',
                          background: isFouledOut ? 'rgba(239,68,68,0.16)' : total > 0 ? 'rgba(245,158,11,0.16)' : 'var(--bg-surface)',
                          color: isFouledOut ? '#ef4444' : total > 0 ? '#d97706' : 'var(--text-muted)',
                          border: isFouledOut ? '1px solid rgba(239,68,68,0.4)' : '1px solid var(--border)',
                        }}
                      >
                        {total} Foul{total === 1 ? '' : 's'}{isFouledOut ? ` · ${foulRules.foulOutLabel || 'FOULED OUT'}` : ''}
                      </span>
                    </div>
                  );
                })()}
              </>
            )}
          </div>

          {/* Foul Type Selector */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <span style={{ fontSize: '11px', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Select Foul Type
            </span>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '6px' }}>
              {foulRules.types.map(ft => {
                const active = selectedFoulType === ft.id;
                return (
                  <button
                    key={ft.id}
                    type="button"
                    onClick={() => setSelectedFoulType(ft.id)}
                    style={{
                      padding: '8px 10px',
                      borderRadius: '8px',
                      fontSize: '11.5px',
                      fontWeight: 700,
                      cursor: 'pointer',
                      background: active
                        ? ft.severity === 'severe'
                          ? 'rgba(239, 68, 68, 0.16)'
                          : 'var(--accent-light)'
                        : 'var(--bg-elevated)',
                      border: active
                        ? ft.severity === 'severe'
                          ? '1.5px solid #ef4444'
                          : '1.5px solid var(--accent)'
                        : '1px solid var(--border)',
                      color: active
                        ? ft.severity === 'severe'
                          ? '#ef4444'
                          : 'var(--accent)'
                        : 'var(--text-primary)',
                    }}
                  >
                    {ft.label}
                  </button>
                );
              })}
            </div>
          </div>

          {feedback && (
            <div style={{ fontSize: '12px', fontWeight: 700, color: '#10b981', background: 'rgba(16,185,129,0.12)', border: '1px solid rgba(16,185,129,0.3)', padding: '8px 10px', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <CheckIcon size={14} color="#10b981" />
              <span>{feedback}</span>
            </div>
          )}
        </div>

        <div
          style={{
            padding: '12px 18px',
            borderTop: '1px solid var(--border)',
            background: 'var(--bg-elevated)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            flexWrap: 'wrap',
          }}
        >
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            disabled={!selectedPlayer}
            onClick={() => handleGiveFoul(-1)}
            style={{ fontWeight: 700 }}
          >
            Undo (−1 Foul)
          </button>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              className="btn btn-sm btn-outline"
              onClick={() => setIsOpen(false)}
            >
              Close
            </button>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              disabled={!selectedPlayer || !selectedFoulType}
              onClick={() => handleGiveFoul(1)}
              style={{ fontWeight: 800, background: '#d97706', borderColor: '#d97706' }}
            >
              Give Foul (+1)
            </button>
          </div>
        </div>
      </div>
    </div>
  ) : null;

  return (
    <>
      <button
        type="button"
        className="btn btn-sm btn-outline"
        onClick={() => setIsOpen(true)}
        style={{
          color: '#d97706',
          borderColor: 'rgba(245, 158, 11, 0.45)',
          background: 'rgba(245, 158, 11, 0.08)',
          fontWeight: 700,
          display: 'inline-flex',
          alignItems: 'center',
          gap: '5px',
        }}
      >
        <AlertTriangleIcon size={13} color="#d97706" />
        <span>Give Foul</span>
      </button>
      {typeof document !== 'undefined' && modal ? createPortal(modal, document.body) : modal}
    </>
  );
}

// ─────────────────────────────────────────────────────────────
// MATCH PLAYER LINEUP (IN PLAY / RESERVED) & ALL FOULS PANEL
// ─────────────────────────────────────────────────────────────
function MatchPlayerLineupAndFoulsPanel({
  match,
  isLocked,
  canEdit,
}: {
  match: Match;
  isLocked: boolean;
  canEdit: boolean;
}) {
  const {
    players,
    teams,
    departments,
    recordPlayerFoul,
    togglePlayerRosterStatus,
    registerPlayer,
  } = useApp();

  const [isOpen, setIsOpen] = useState(false);
  const [addingForSide, setAddingForSide] = useState<'A' | 'B' | null>(null);
  const [selectedQuickPlayerId, setSelectedQuickPlayerId] = useState('');
  const [quickName, setQuickName] = useState('');
  const [quickJersey, setQuickJersey] = useState('');
  const [quickPosition, setQuickPosition] = useState('');
  const [quickStatus, setQuickStatus] = useState<PlayerRosterStatus>('in_play');

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen]);

  const foulRules = useMemo(() => getSportFoulRules(match.sport), [match.sport]);

  const teamAObj = useMemo(
    () => teams.find(t => t.name.toLowerCase() === (match.teamA || '').toLowerCase() && (t.sport === match.sport || getSportName(t.sport) === getSportName(match.sport))) ||
      teams.find(t => t.name.toLowerCase() === (match.teamA || '').toLowerCase()),
    [teams, match.teamA, match.sport]
  );

  const teamBObj = useMemo(
    () => teams.find(t => t.name.toLowerCase() === (match.teamB || '').toLowerCase() && (t.sport === match.sport || getSportName(t.sport) === getSportName(match.sport))) ||
      teams.find(t => t.name.toLowerCase() === (match.teamB || '').toLowerCase()),
    [teams, match.teamB, match.sport]
  );

  const getTeamRoster = useCallback(
    (teamObj: typeof teamAObj, fallbackName: string): Player[] => {
      if (!teamObj && isPlaceholder(fallbackName)) return [];
      return players.filter(p => {
        if (teamObj && p.teamId === teamObj.id) return true;
        if (teamObj && (teamObj.players || []).includes(p.id)) return true;
        return false;
      });
    },
    [players]
  );

  const rosterA = useMemo(() => getTeamRoster(teamAObj, match.teamA), [getTeamRoster, teamAObj, match.teamA]);
  const rosterB = useMemo(() => getTeamRoster(teamBObj, match.teamB), [getTeamRoster, teamBObj, match.teamB]);

  const getEffectiveStatus = (p: Player): PlayerRosterStatus => {
    const matchOverride = match.playerLineupStatus?.[p.id];
    if (matchOverride) return matchOverride;
    return getPlayerRosterStatus(p);
  };

  const getEffectivePlayerFouls = (p: Player) => {
    const matchFoulRecord = match.playerMatchFouls?.[p.id];
    const seasonBreakdown = getPlayerFoulBreakdown(p);
    const seasonTotal = getPlayerTotalFouls(p);
    if (matchFoulRecord) {
      return {
        matchTotal: matchFoulRecord.total,
        seasonTotal,
        breakdown: { ...seasonBreakdown, ...matchFoulRecord.breakdown },
      };
    }
    return {
      matchTotal: seasonTotal,
      seasonTotal,
      breakdown: seasonBreakdown,
    };
  };

  const totalFoulsTeamA = useMemo(
    () => rosterA.reduce((sum, p) => sum + getEffectivePlayerFouls(p).matchTotal, 0),
    [rosterA, match.playerMatchFouls]
  );
  const totalFoulsTeamB = useMemo(
    () => rosterB.reduce((sum, p) => sum + getEffectivePlayerFouls(p).matchTotal, 0),
    [rosterB, match.playerMatchFouls]
  );

  const handleQuickAddPlayer = (side: 'A' | 'B') => {
    const targetTeam = side === 'A' ? teamAObj : teamBObj;
    if (selectedQuickPlayerId && selectedQuickPlayerId !== '__custom__') {
      const existing = players.find(p => p.id === selectedQuickPlayerId);
      if (existing) {
        if (targetTeam && existing.teamId === targetTeam.id) {
          togglePlayerRosterStatus(existing.id, quickStatus, match.id);
        } else {
          registerPlayer({
            name: existing.name,
            studentId: existing.studentId || `2026-${Math.floor(100 + Math.random() * 900)}`,
            department: targetTeam?.department || existing.department || departments[0]?.id || 'd1',
            sport: match.sport,
            teamId: targetTeam?.id,
            jerseyNumber: quickJersey.trim() || existing.jerseyNumber || String(Math.floor(1 + Math.random() * 98)),
            position: quickPosition.trim() || existing.position || 'Athlete',
            medicalCleared: existing.medicalCleared ?? true,
            rosterStatus: quickStatus,
            fouls: 0,
            foulBreakdown: {},
            isActive: true,
          });
        }
        setSelectedQuickPlayerId('');
        setQuickName('');
        setQuickJersey('');
        setQuickPosition('');
        setAddingForSide(null);
        return;
      }
    }
    if (!quickName.trim()) return;
    registerPlayer({
      name: quickName.trim(),
      studentId: `2026-${Math.floor(100 + Math.random() * 900)}`,
      department: targetTeam?.department || departments[0]?.id || 'd1',
      sport: match.sport,
      teamId: targetTeam?.id,
      jerseyNumber: quickJersey.trim() || String(Math.floor(1 + Math.random() * 98)),
      position: quickPosition.trim() || 'Athlete',
      medicalCleared: true,
      rosterStatus: quickStatus,
      fouls: 0,
      foulBreakdown: {},
      isActive: true,
    });
    setSelectedQuickPlayerId('');
    setQuickName('');
    setQuickJersey('');
    setQuickPosition('');
    setAddingForSide(null);
  };

  const renderTeamColumn = (side: 'A' | 'B', teamName: string, roster: Player[], totalTeamFouls: number) => {
    const inPlayPlayers = roster.filter(p => getEffectiveStatus(p) === 'in_play');
    const reservedPlayers = roster.filter(p => getEffectiveStatus(p) === 'reserved');

    const renderPlayerCard = (p: Player, status: PlayerRosterStatus) => {
      const foulData = getEffectivePlayerFouls(p);
      const isFouledOut = Boolean(
        (foulRules.foulOutLimit && foulData.matchTotal >= foulRules.foulOutLimit) ||
        (foulData.breakdown['Red Card'] || 0) > 0 ||
        (foulData.breakdown['Red Card Penalty'] || 0) > 0 ||
        (foulData.breakdown['Fault Card (Red)'] || 0) > 0
      );
      const activeFoulTypes = Object.entries(foulData.breakdown).filter(([, count]) => count > 0);
      const paddedJersey = String(p.jerseyNumber || '0').padStart(2, '0');

      return (
        <div
          key={p.id}
          style={{
            padding: '12px 14px',
            borderRadius: '12px',
            background: 'var(--bg-surface)',
            border: isFouledOut
              ? '1.5px solid #ef4444'
              : status === 'in_play'
                ? '1px solid rgba(16, 185, 129, 0.35)'
                : '1px solid rgba(245, 158, 11, 0.35)',
            boxShadow: '0 2px 6px rgba(15, 23, 42, 0.04)',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
            boxSizing: 'border-box',
          }}
        >
          {/* Row 1: Jersey + Player Name/Position on left | Foul Pill + Move/Sub button on right */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: '1 1 180px' }}>
              <span
                style={{
                  minWidth: '40px',
                  height: '30px',
                  padding: '0 8px',
                  borderRadius: '8px',
                  background: status === 'in_play' ? 'rgba(16, 185, 129, 0.12)' : 'var(--bg-elevated)',
                  border: status === 'in_play' ? '1px solid rgba(16, 185, 129, 0.35)' : '1px solid var(--border)',
                  color: status === 'in_play' ? '#059669' : 'var(--text-primary)',
                  fontFamily: 'monospace',
                  fontSize: '12px',
                  fontWeight: 900,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                #{paddedJersey}
              </span>
              <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: '1px' }}>
                <span
                  style={{
                    fontSize: '13.5px',
                    fontWeight: 800,
                    color: 'var(--text-primary)',
                    lineHeight: 1.2,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {p.name}
                </span>
                <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', lineHeight: 1.2 }}>
                  {p.position || 'Varsity Athlete'}
                </span>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
              <span
                style={{
                  height: '26px',
                  padding: '0 10px',
                  borderRadius: '999px',
                  fontSize: '11px',
                  fontWeight: 800,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  whiteSpace: 'nowrap',
                  background: isFouledOut
                    ? 'rgba(239, 68, 68, 0.16)'
                    : foulData.matchTotal > 0
                      ? 'rgba(245, 158, 11, 0.16)'
                      : 'var(--bg-elevated)',
                  color: isFouledOut ? '#ef4444' : foulData.matchTotal > 0 ? '#d97706' : 'var(--text-muted)',
                  border: isFouledOut
                    ? '1px solid rgba(239, 68, 68, 0.45)'
                    : foulData.matchTotal > 0
                      ? '1px solid rgba(245, 158, 11, 0.4)'
                      : '1px solid var(--border)',
                }}
              >
                {foulData.matchTotal} Foul{foulData.matchTotal === 1 ? '' : 's'}
                {isFouledOut ? ` · ${foulRules.foulOutLabel || 'FOULED OUT'}` : ''}
              </span>

              {!isLocked && canEdit && (
                <button
                  type="button"
                  onClick={() => togglePlayerRosterStatus(p.id, status === 'in_play' ? 'reserved' : 'in_play', match.id)}
                  title={status === 'in_play' ? 'Move player to Reserved (Bench)' : 'Substitute player In Play (On Court)'}
                  style={{
                    height: '26px',
                    padding: '0 10px',
                    borderRadius: '7px',
                    fontSize: '11px',
                    fontWeight: 800,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '4px',
                    whiteSpace: 'nowrap',
                    cursor: 'pointer',
                    background: status === 'in_play' ? 'rgba(245, 158, 11, 0.1)' : 'rgba(16, 185, 129, 0.12)',
                    color: status === 'in_play' ? '#d97706' : '#059669',
                    border: status === 'in_play' ? '1px solid rgba(245, 158, 11, 0.4)' : '1px solid rgba(16, 185, 129, 0.4)',
                  }}
                >
                  {status === 'in_play' ? '⇄ Move to Reserved' : '⇄ Sub In Play'}
                </button>
              )}
            </div>
          </div>

          {/* Row 2: Active Recorded Foul Breakdown Chips */}
          {activeFoulTypes.length > 0 && (
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: '6px',
                paddingTop: '6px',
                borderTop: '1px dashed var(--border-light)',
              }}
            >
              <span style={{ fontSize: '10px', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Recorded:
              </span>
              {activeFoulTypes.map(([fType, count]) => (
                <span
                  key={fType}
                  style={{
                    height: '23px',
                    padding: '0 8px',
                    borderRadius: '6px',
                    fontSize: '10.5px',
                    fontWeight: 700,
                    background: fType.toLowerCase().includes('red')
                      ? 'rgba(239, 68, 68, 0.15)'
                      : fType.toLowerCase().includes('yellow') || fType.toLowerCase().includes('technical')
                        ? 'rgba(245, 158, 11, 0.15)'
                        : 'rgba(14, 165, 233, 0.12)',
                    color: fType.toLowerCase().includes('red')
                      ? '#ef4444'
                      : fType.toLowerCase().includes('yellow') || fType.toLowerCase().includes('technical')
                        ? '#d97706'
                        : '#0284c7',
                    border: fType.toLowerCase().includes('red')
                      ? '1px solid rgba(239, 68, 68, 0.35)'
                      : fType.toLowerCase().includes('yellow') || fType.toLowerCase().includes('technical')
                        ? '1px solid rgba(245, 158, 11, 0.35)'
                        : '1px solid rgba(14, 165, 233, 0.3)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  <span>{fType}: <strong>{count}</strong></span>
                  {!isLocked && canEdit && (
                    <button
                      type="button"
                      onClick={() => recordPlayerFoul(p.id, fType, -1, match.id)}
                      title={`Remove 1 ${fType}`}
                      style={{
                        width: '16px',
                        height: '16px',
                        borderRadius: '4px',
                        background: 'rgba(0,0,0,0.08)',
                        border: 'none',
                        color: 'inherit',
                        cursor: 'pointer',
                        fontWeight: 900,
                        fontSize: '11px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: 0,
                        lineHeight: 1,
                      }}
                    >
                      −
                    </button>
                  )}
                </span>
              ))}
            </div>
          )}

          {/* Row 3: Uniform Equal-Width Grid of Sport Foul Action Buttons */}
          {!isLocked && canEdit && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                gap: '6px',
                paddingTop: activeFoulTypes.length > 0 ? '2px' : '6px',
                borderTop: activeFoulTypes.length > 0 ? 'none' : '1px dashed var(--border-light)',
              }}
            >
              {foulRules.types.map(ft => (
                <button
                  key={ft.id}
                  type="button"
                  onClick={() => recordPlayerFoul(p.id, ft.id, 1, match.id)}
                  title={`Record ${ft.label} on #${p.jerseyNumber} ${p.name}`}
                  style={{
                    height: '28px',
                    padding: '0 8px',
                    borderRadius: '7px',
                    fontSize: '11px',
                    fontWeight: 700,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                    background:
                      ft.severity === 'severe'
                        ? 'rgba(239, 68, 68, 0.08)'
                        : ft.severity === 'warning'
                          ? 'rgba(245, 158, 11, 0.08)'
                          : 'var(--bg-elevated)',
                    border:
                      ft.severity === 'severe'
                        ? '1px solid rgba(239, 68, 68, 0.35)'
                        : ft.severity === 'warning'
                          ? '1px solid rgba(245, 158, 11, 0.35)'
                          : '1px solid var(--border)',
                    color:
                      ft.severity === 'severe'
                        ? '#ef4444'
                        : ft.severity === 'warning'
                          ? '#d97706'
                          : 'var(--text-primary)',
                  }}
                >
                  +{ft.shortLabel}
                </button>
              ))}
            </div>
          )}
        </div>
      );
    };

    return (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
          background: 'var(--bg-elevated)',
          border: '1px solid var(--border)',
          borderRadius: '14px',
          padding: '14px',
          minWidth: 0,
          boxSizing: 'border-box',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            flexWrap: 'wrap',
            borderBottom: '1px solid var(--border)',
            paddingBottom: '10px',
          }}
        >
          <div style={{ fontWeight: 900, fontSize: '15px', color: 'var(--text-primary)', letterSpacing: '-0.01em' }}>
            {teamName || `Team ${side}`}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span
              style={{
                height: '26px',
                padding: '0 10px',
                borderRadius: '999px',
                fontSize: '11.5px',
                fontWeight: 800,
                color: '#d97706',
                background: 'rgba(245, 158, 11, 0.14)',
                border: '1px solid rgba(245, 158, 11, 0.35)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              Team Fouls: {totalTeamFouls}
            </span>
            {!isLocked && canEdit && (
              <button
                type="button"
                className="btn btn-xs btn-outline"
                onClick={() => {
                  setSelectedQuickPlayerId('');
                  setQuickName('');
                  setQuickJersey('');
                  setQuickPosition('');
                  setAddingForSide(prev => (prev === side ? null : side));
                }}
                style={{
                  height: '26px',
                  fontSize: '11px',
                  fontWeight: 700,
                  padding: '0 10px',
                  borderRadius: '7px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                }}
              >
                <PlusIcon size={11} />
                <span>Player</span>
              </button>
            )}
          </div>
        </div>

        {addingForSide === side && (() => {
          const targetTeam = side === 'A' ? teamAObj : teamBObj;
          const rosterIds = new Set(roster.map(r => r.id));
          const deptId = targetTeam?.department;
          const deptMatching = players.filter(
            p => !rosterIds.has(p.id) && p.isActive !== false && (!deptId || p.department === deptId)
          );
          const candidatePlayers = (deptMatching.length > 0 ? deptMatching : players.filter(p => !rosterIds.has(p.id) && p.isActive !== false))
            .slice()
            .sort((a, b) => {
              const aSportMatch = a.sport === match.sport || getSportName(a.sport) === getSportName(match.sport) ? 0 : 1;
              const bSportMatch = b.sport === match.sport || getSportName(b.sport) === getSportName(match.sport) ? 0 : 1;
              if (aSportMatch !== bSportMatch) return aSportMatch - bSportMatch;
              return a.name.localeCompare(b.name);
            });

          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', padding: '10px', borderRadius: '10px', background: 'var(--bg-surface)', border: '1px solid var(--border)' }}>
              <div style={{ fontSize: '11px', fontWeight: 800, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
                Add Player to {teamName} Roster
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '75px 1fr', gap: '8px' }}>
                <input
                  type="text"
                  className="form-input"
                  placeholder="Jersey #"
                  value={quickJersey}
                  onChange={e => setQuickJersey(e.target.value)}
                  style={{ fontSize: '12px', padding: '6px 8px' }}
                />
                <select
                  className="form-input"
                  value={selectedQuickPlayerId}
                  onChange={e => {
                    const val = e.target.value;
                    setSelectedQuickPlayerId(val);
                    if (val === '__custom__' || !val) {
                      setQuickName('');
                      setQuickJersey('');
                      setQuickPosition('');
                    } else {
                      const picked = players.find(p => p.id === val);
                      if (picked) {
                        setQuickName(picked.name);
                        setQuickJersey(picked.jerseyNumber || '');
                        setQuickPosition(picked.position || '');
                      }
                    }
                  }}
                  style={{ fontSize: '12px', padding: '6px 8px' }}
                >
                  <option value="">Select Player (#Jersey · Name)</option>
                  {candidatePlayers.map(p => (
                    <option key={p.id} value={p.id}>
                      #{String(p.jerseyNumber || '0').padStart(2, '0')} · {p.name}
                    </option>
                  ))}
                  <option value="__custom__">+ Type new player manually...</option>
                </select>
              </div>
              {selectedQuickPlayerId === '__custom__' && (
                <input
                  type="text"
                  className="form-input"
                  placeholder="Player Full Name"
                  value={quickName}
                  onChange={e => setQuickName(e.target.value)}
                  style={{ fontSize: '12px', padding: '6px 10px' }}
                />
              )}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: '8px' }}>
                <input
                  type="text"
                  className="form-input"
                  placeholder="Position"
                  value={quickPosition}
                  onChange={e => setQuickPosition(e.target.value)}
                  style={{ fontSize: '12px', padding: '6px 10px' }}
                />
                <select
                  className="form-input"
                  value={quickStatus}
                  onChange={e => setQuickStatus(e.target.value as PlayerRosterStatus)}
                  style={{ fontSize: '12px', padding: '6px 8px' }}
                >
                  <option value="in_play">In Play (Active)</option>
                  <option value="reserved">Reserved (Bench)</option>
                </select>
                <button
                  type="button"
                  className="btn btn-xs btn-primary"
                  onClick={() => handleQuickAddPlayer(side)}
                  style={{ padding: '0 14px', fontWeight: 700 }}
                >
                  Add
                </button>
              </div>
            </div>
          );
        })()}

        {/* IN PLAY SECTION */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '6px 10px',
              borderRadius: '8px',
              background: 'rgba(16, 185, 129, 0.1)',
              border: '1px solid rgba(16, 185, 129, 0.25)',
              fontSize: '11px',
              fontWeight: 800,
              color: '#059669',
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
            }}
          >
            <span>● In Play (On Court / Active)</span>
            <span
              style={{
                padding: '1px 8px',
                borderRadius: '999px',
                background: 'rgba(16, 185, 129, 0.2)',
                fontWeight: 900,
              }}
            >
              {inPlayPlayers.length}
            </span>
          </div>
          {inPlayPlayers.length === 0 ? (
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', padding: '12px', background: 'var(--bg-surface)', borderRadius: '10px', textAlign: 'center', border: '1px dashed var(--border)' }}>
              No players currently marked In Play.
            </div>
          ) : (
            inPlayPlayers.map(p => renderPlayerCard(p, 'in_play'))
          )}
        </div>

        {/* RESERVED SECTION */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '4px' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '6px 10px',
              borderRadius: '8px',
              background: 'rgba(245, 158, 11, 0.1)',
              border: '1px solid rgba(245, 158, 11, 0.25)',
              fontSize: '11px',
              fontWeight: 800,
              color: '#d97706',
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
            }}
          >
            <span>◐ Reserved (Bench / Substitutes)</span>
            <span
              style={{
                padding: '1px 8px',
                borderRadius: '999px',
                background: 'rgba(245, 158, 11, 0.2)',
                fontWeight: 900,
              }}
            >
              {reservedPlayers.length}
            </span>
          </div>
          {reservedPlayers.length === 0 ? (
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', padding: '12px', background: 'var(--bg-surface)', borderRadius: '10px', textAlign: 'center', border: '1px dashed var(--border)' }}>
              No reserved bench players.
            </div>
          ) : (
            reservedPlayers.map(p => renderPlayerCard(p, 'reserved'))
          )}
        </div>
      </div>
    );
  };

  const modalContent = isOpen ? (
    <div
      onClick={() => setIsOpen(false)}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        background: 'rgba(6, 11, 25, 0.72)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
    >
      <div
        className="glass-card"
        onClick={e => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '900px',
          maxHeight: '88vh',
          display: 'flex',
          flexDirection: 'column',
          background: 'var(--bg-surface)',
          border: '1px solid var(--border)',
          borderRadius: '16px',
          boxShadow: '0 24px 64px rgba(0, 0, 0, 0.45)',
          overflow: 'hidden',
        }}
      >
        {/* Modal Header */}
        <div
          style={{
            padding: '16px 20px',
            borderBottom: '1px solid var(--border)',
            background: 'var(--bg-elevated)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
            <span
              style={{
                width: '34px',
                height: '34px',
                borderRadius: '10px',
                background: 'rgba(2, 132, 199, 0.14)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              {getSportIcon(match.sport, 18, 'var(--accent)')}
            </span>
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '11px', fontWeight: 800, color: 'var(--accent)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  {getSportName(match.sport)} · {match.round}
                </span>
                <span
                  style={{
                    fontSize: '10px',
                    fontWeight: 800,
                    padding: '2px 8px',
                    borderRadius: '999px',
                    background: 'rgba(56, 189, 248, 0.14)',
                    color: '#38bdf8',
                  }}
                >
                  {rosterA.length + rosterB.length} Athletes · Fouls {totalFoulsTeamA}–{totalFoulsTeamB}
                </span>
              </div>
              <h3 style={{ margin: '2px 0 0', fontSize: '16px', fontWeight: 900, color: 'var(--text-primary)' }}>
                {match.teamA} ({match.scoreA}) vs {match.teamB} ({match.scoreB}) — Lineup (In Play / Reserved) &amp; Game Fouls
              </h3>
            </div>
          </div>

          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={() => setIsOpen(false)}
            aria-label="Close Player List Popup"
            style={{ padding: '6px 10px', display: 'inline-flex', alignItems: 'center', gap: '5px', fontWeight: 700 }}
          >
            <XIcon size={15} />
            <span>Close</span>
          </button>
        </div>

        {/* Modal Body */}
        <div
          style={{
            padding: '18px 20px',
            overflowY: 'auto',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
            gap: '16px',
          }}
        >
          {renderTeamColumn('A', match.teamA, rosterA, totalFoulsTeamA)}
          {renderTeamColumn('B', match.teamB, rosterB, totalFoulsTeamB)}
        </div>

        {/* Modal Footer */}
        <div
          style={{
            padding: '12px 20px',
            borderTop: '1px solid var(--border)',
            background: 'var(--bg-elevated)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '10px',
            fontSize: '11.5px',
            color: 'var(--text-secondary)',
          }}
        >
          <span>
            Sport Foul Categories: <strong>{foulRules.types.map(t => t.shortLabel).join(' · ')}</strong>
          </span>
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={() => setIsOpen(false)}
            style={{ fontWeight: 700 }}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  ) : null;

  return (
    <div style={{ borderTop: '1px solid var(--border-light)', paddingTop: '10px', width: '100%' }}>
      <button
        type="button"
        className="btn btn-xs btn-outline"
        onClick={() => setIsOpen(true)}
        style={{
          width: '100%',
          justifyContent: 'space-between',
          padding: '8px 12px',
          fontSize: '11.5px',
          fontWeight: 700,
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          borderRadius: '8px',
          boxSizing: 'border-box',
          minWidth: 0,
        }}
      >
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', minWidth: 0, overflow: 'hidden' }}>
          <UsersIcon size={13} color="var(--accent)" />
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            Player List &amp; Game Fouls ({rosterA.length + rosterB.length} Athletes · Fouls: {totalFoulsTeamA}–{totalFoulsTeamB})
          </span>
        </span>
        <span style={{ flexShrink: 0, color: 'var(--accent)', fontWeight: 800, fontSize: '11px', whiteSpace: 'nowrap' }}>
          Manage List ↗
        </span>
      </button>

      {typeof document !== 'undefined' && modalContent ? createPortal(modalContent, document.body) : modalContent}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// MATCH CARD
// ─────────────────────────────────────────────────────────────
function MatchCard({ match, queue, enqueue, onAssignScorer, canAssign }: {
  match: Match;
  queue: OfflineEntry[];
  enqueue: (e: OfflineEntry) => void;
  onAssignScorer?: (m: Match) => void;
  canAssign?: boolean;
}) {
  const { matches, teams, venues, assignMatchOfficials, updateMatchScore, finishMatch, advanceTeamToBracketSlot, startMatch, reopenMatch, currentUser } = useApp();
  const isOnline = useOnlineStatus();

  const [editA, setEditA] = useState(match.scoreA);
  const [editB, setEditB] = useState(match.scoreB);
  const [isSaved, setIsSaved] = useState(false);
  const [error, setError] = useState('');
  const [advanceNotice, setAdvanceNotice] = useState('');

  // Available next-round bracket slots in the same sport for Scorekeeper advancement decision
  const candidateTargets = useMemo(() => {
    const sportNameLower = getSportName(match.sport).toLowerCase();
    return matches
      .filter(m =>
        m.id !== match.id &&
        m.status === 'scheduled' &&
        (m.sport === match.sport || getSportName(m.sport).toLowerCase() === sportNameLower)
      )
      .sort((a, b) => (a.roundNumber ?? 1) - (b.roundNumber ?? 1) || (a.slot ?? 1) - (b.slot ?? 1));
  }, [matches, match.id, match.sport]);

  const [selectedAdvanceTarget, setSelectedAdvanceTarget] = useState<string>(() => {
    if (match.nextMatchId && match.nextSlot) {
      return `${match.nextMatchId}:${match.nextSlot}`;
    }
    return 'none';
  });

  useEffect(() => {
    if (match.nextMatchId && match.nextSlot) {
      setSelectedAdvanceTarget(`${match.nextMatchId}:${match.nextSlot}`);
    } else {
      setSelectedAdvanceTarget('none');
    }
  }, [match.nextMatchId, match.nextSlot]);

  // Registered teams & previous round winners for manual slot placement
  const selectableTeams = useMemo(() => {
    const sportNameLower = getSportName(match.sport).toLowerCase();
    const regNames = teams
      .filter(t => t.isActive !== false && (t.sport === match.sport || getSportName(t.sport).toLowerCase() === sportNameLower))
      .map(t => t.name);
    const matchTeamNames = matches
      .filter(m => m.sport === match.sport || getSportName(m.sport).toLowerCase() === sportNameLower)
      .flatMap(m => [m.teamA, m.teamB, m.winner].filter((n): n is string => !!n && !isPlaceholder(n)));
    return Array.from(new Set([...regNames, ...matchTeamNames]));
  }, [teams, matches, match.sport]);

  const canReopen = currentUser?.role === 'scorer' || currentUser?.role === 'director' || currentUser?.role === 'coordinator';
  const isLocked = match.status === 'finished';
  const isTBD = isPlaceholder(match.teamA) || isPlaceholder(match.teamB);
  const isChess = getSportName(match.sport).toLowerCase().includes('chess');
  const hasPending = queue.some(e => e.matchId === match.id);

  useEffect(() => {
    setEditA(match.scoreA);
    setEditB(match.scoreB);
  }, [match.scoreA, match.scoreB]);

  // Save online, or queue when offline
  const commit = (a: number, b: number) => {
    if (isOnline) updateMatchScore(match.id, a, b);
    else enqueue({ matchId: match.id, scoreA: a, scoreB: b, ts: Date.now() });
  };

  const handleSave = () => {
    commit(editA, editB);
    setError('');
    setIsSaved(true);
    setTimeout(() => setIsSaved(false), 2000);
  };

  const isAssignedToMe = Boolean(
    (match.scorekeeper &&
      currentUser?.name &&
      match.scorekeeper.trim().toLowerCase() === currentUser.name.trim().toLowerCase()) ||
    (!match.scorekeeper || match.scorekeeper === 'Unassigned') ||
    currentUser?.role === 'scorer'
  );
  const canOverride = currentUser?.role === 'director' || currentUser?.role === 'coordinator';
  const canManageMatch = isAssignedToMe || canOverride || currentUser?.role === 'scorer';
  const canEdit = !isLocked && match.status === 'live' && (isAssignedToMe || canOverride || currentUser?.role === 'scorer');

  const parseAdvanceSelection = (val: string): { nextMatchId: string | null; nextSlot?: 'A' | 'B' } => {
    if (!val || val === 'none') return { nextMatchId: null };
    const lastColon = val.lastIndexOf(':');
    if (lastColon === -1) return { nextMatchId: null };
    const nextMatchId = val.slice(0, lastColon);
    const nextSlot = val.slice(lastColon + 1) as 'A' | 'B';
    return { nextMatchId, nextSlot };
  };

  const handleFinalize = () => {
    if (!isOnline) return;
    if (editA === 0 && editB === 0) {
      setError('Cannot finalize match with 0–0 scores. Game results must be entered.');
      return;
    }
    if (editA === editB) {
      setError('Scores are tied. A knockout match needs a winner before it can be finalized.');
      return;
    }
    if (!isAssignedToMe && !canOverride) {
      setError(`Only the assigned scorer (${match.scorekeeper || 'Unassigned'}) can finalize this match.`);
      return;
    }

    const winningTeam = editA > editB ? match.teamA : match.teamB;
    const advTarget = parseAdvanceSelection(selectedAdvanceTarget);
    const targetMatchObj = advTarget.nextMatchId ? matches.find(m => m.id === advTarget.nextMatchId) : undefined;
    const targetDesc = targetMatchObj
      ? `${targetMatchObj.round} (Match #${targetMatchObj.slot ?? targetMatchObj.matchNumber ?? ''}, Slot ${advTarget.nextSlot})`
      : 'None (Final / Manual Advancement)';

    const ok = window.confirm(
      `Finalize ${match.teamA} ${editA} – ${editB} ${match.teamB}?\nWinner: ${winningTeam}\nAdvance Winner To: ${targetDesc}`
    );
    if (!ok) return;
    setError('');
    const result = finishMatch(
      match.id,
      currentUser?.name,
      canOverride && !isAssignedToMe,
      { scoreA: editA, scoreB: editB },
      advTarget
    );
    if (!result.success) {
      setError(result.message || 'Could not finalize match.');
    }
  };

  const handleManualAdvanceWinner = () => {
    if (!match.winner) return;
    const advTarget = parseAdvanceSelection(selectedAdvanceTarget);
    if (!advTarget.nextMatchId || !advTarget.nextSlot) {
      setError('Select a target bracket match and slot to advance the winner to.');
      return;
    }
    const res = advanceTeamToBracketSlot(match.winner, advTarget.nextMatchId, advTarget.nextSlot, match.id);
    if (!res.success) {
      setError(res.message || 'Failed to advance team.');
    } else {
      setError('');
      setAdvanceNotice(`Advanced ${match.winner} to Slot ${advTarget.nextSlot}!`);
      setTimeout(() => setAdvanceNotice(''), 2500);
    }
  };

  return (
    <div className="match-card glass-card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {!isOnline && (
        <div style={{
          background: 'var(--badge-warn-bg)', border: '1px solid var(--badge-warn-border)', borderRadius: '6px',
          padding: '6px 10px', fontSize: '12px', color: 'var(--badge-warn-text)',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        }}>
          <span>Offline: scores are saved on this device</span>
          {hasPending && <span style={{ fontWeight: 700, fontSize: '10px' }}>PENDING SYNC</span>}
        </div>
      )}

      {/* Header */}
      <div className="match-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {getSportIcon(match.sport, 16, 'var(--accent)')}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>
                {getSportName(match.sport)}
              </span>
              <span style={{
                fontSize: '9.5px',
                fontWeight: 800,
                padding: '1px 7px',
                borderRadius: '10px',
                background: match.format === 'round_robin' ? 'rgba(56,189,248,0.14)' : 'rgba(245,158,11,0.14)',
                color: match.format === 'round_robin' ? '#38bdf8' : '#f59e0b',
              }}>
                {match.format === 'double_elimination'
                  ? 'Double Elimination'
                  : match.format === 'round_robin'
                    ? 'Round Robin'
                    : match.format === 'point_system'
                      ? 'Point System'
                      : match.format === 'combined_rr_elim' || match.format === 'combined_pts_elim'
                        ? (match.stage === 'elimination' ? 'Elimination Stage' : 'Group Stage')
                        : 'Single Elimination'}
              </span>
              {(() => {
                const isLower = match.bracketSide === 'losers' || /\blosers?\b/i.test(match.round || '');
                const isGF = match.bracketSide === 'grand_final' || Boolean(match.isBracketReset) || /grand\s*final|bracket\s*reset/i.test(match.round || '');
                const isUpper = !isLower && !isGF && (match.bracketSide === 'winners' || /\bwinners?\b/i.test(match.round || ''));
                if (!isLower && !isGF && !isUpper) return null;
                const label = isGF ? 'Grand Final' : isLower ? 'Lower Bracket' : 'Upper Bracket';
                const bg = isGF ? 'rgba(245, 158, 11, 0.16)' : isLower ? 'rgba(148, 163, 184, 0.16)' : 'var(--accent-light)';
                const color = isGF ? '#f59e0b' : isLower ? 'var(--text-secondary)' : 'var(--accent)';
                const border = isGF ? '1px solid rgba(245, 158, 11, 0.35)' : isLower ? '1px solid var(--border)' : '1px solid var(--accent-border)';
                return (
                  <span style={{
                    fontSize: '9.5px',
                    fontWeight: 800,
                    padding: '1px 7px',
                    borderRadius: '10px',
                    background: bg,
                    color,
                    border,
                  }}>
                    {label}
                  </span>
                );
              })()}
              {match.bestOf && match.bestOf > 1 && (
                <span style={{
                  fontSize: '10px', fontWeight: 800, padding: '1.5px 6px', borderRadius: '999px',
                  background: 'rgba(245, 158, 11, 0.14)', color: '#f59e0b', border: '1px solid rgba(245, 158, 11, 0.3)',
                }}>
                  Best of {match.bestOf} ({match.seriesWinsA ?? 0}–{match.seriesWinsB ?? 0})
                </span>
              )}
            </div>
            <div style={{ fontSize: '14px', fontWeight: 800, color: 'var(--text-primary)' }}>{match.round}</div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          {isLocked && (
            <span style={{
              display: 'flex', alignItems: 'center', gap: '4px', fontSize: '11px', color: '#94a3b8',
              background: 'rgba(255,255,255,0.08)', padding: '2px 8px', borderRadius: '12px',
            }}>
              <LockIcon size={12} /> Locked
            </span>
          )}
          <span className={`status-badge ${match.status}`}>
            {match.status === 'live' && <span className="live-dot" />}
            {match.status.toUpperCase()}
          </span>
        </div>
      </div>

      {/* Date, Time, Event Place (Dropdown) & Scorer */}
      <div className="match-meta" style={{ fontSize: '12px', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: '8px', background: 'var(--bg-elevated)', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
          <span style={{ fontWeight: 600, color: 'var(--text-primary)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <CalendarIcon size={12} color="var(--text-muted)" />
            <span>{match.scheduledTime ? new Date(match.scheduledTime).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) : 'Date TBA'}</span>
            <span>·</span>
            <span>{match.scheduledTime ? new Date(match.scheduledTime).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) : 'Time TBA'}</span>
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            Official Scorer: <strong>{match.scorekeeper || 'Demo Scorekeeper'}</strong>
            {canAssign && onAssignScorer && (
              <button
                type="button"
                className="btn btn-xs btn-ghost"
                onClick={() => onAssignScorer(match)}
                style={{ fontSize: '10px', padding: '1px 6px', textDecoration: 'underline' }}
              >
                Assign
              </button>
            )}
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            <MapPinIcon size={12} color="var(--accent)" /> Event Place:
          </span>
          <select
            className="form-input"
            style={{ flex: 1, minWidth: '180px', fontSize: '11.5px', padding: '4px 8px', height: 'auto' }}
            value={match.venue || venues[0]?.name || ''}
            disabled={isLocked}
            onChange={e => assignMatchOfficials(match.id, { venue: e.target.value })}
          >
            {venues.map(v => (
              <option key={v.id} value={v.name}>
                {v.name} — {v.location} (Cap. {v.capacity})
              </option>
            ))}
          </select>
        </div>
      </div>

      {!isLocked && match.conflictWarning && (
        <div style={{
          background: '#38bdf815', border: '1px solid #38bdf840', borderRadius: '6px',
          padding: '8px 12px', fontSize: '12px', color: '#38bdf8', fontWeight: 600,
          display: 'flex', alignItems: 'center', gap: 6,
        }}>
          <AlertTriangleIcon size={13} color="#38bdf8" />
          <span>{match.conflictWarning}</span>
        </div>
      )}

      {/* Score row */}
      <div className="match-score-row">
        <div className="team-block">
          <div
            title={!isPlaceholder(match.teamA) ? 'Slot A (Auto-Assigned)' : 'Slot A (Open)'}
            style={{ fontSize: '10px', fontWeight: 700, color: !isPlaceholder(match.teamA) ? '#10b981' : 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '2px', display: 'flex', alignItems: 'center', gap: 3, whiteSpace: 'nowrap' }}
          >
            {!isPlaceholder(match.teamA) ? <><CheckIcon size={10} color="#10b981" /> Slot A · Auto</> : 'Slot A · Open'}
          </div>
          <div className="team-name" style={{ color: match.winner === match.teamA ? 'var(--accent)' : 'inherit', fontWeight: 700 }}>
            {match.teamA || 'TBD'}
          </div>
          {!isLocked ? (
            <input
              className="score-input" type="number" min={0} step={isChess ? 0.5 : 1}
              value={editA}
              onChange={e => setEditA(Number(e.target.value))}
              disabled={!canEdit}
            />
          ) : (
            <div className="score-display">{match.scoreA}</div>
          )}
        </div>

        <div className="vs-divider" style={{ alignSelf: 'center' }}>VS</div>

        <div className="team-block" style={{ textAlign: 'right' }}>
          <div
            title={!isPlaceholder(match.teamB) ? 'Slot B (Auto-Assigned)' : 'Slot B (Open)'}
            style={{ fontSize: '10px', fontWeight: 700, color: !isPlaceholder(match.teamB) ? '#10b981' : 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '2px', display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 3, whiteSpace: 'nowrap' }}
          >
            {!isPlaceholder(match.teamB) ? <><CheckIcon size={10} color="#10b981" /> Slot B · Auto</> : 'Slot B · Open'}
          </div>
          <div className="team-name" style={{ color: match.winner === match.teamB ? 'var(--accent)' : 'inherit', fontWeight: 700, justifyContent: 'flex-end' }}>
            {match.teamB || 'TBD'}
          </div>
          {!isLocked ? (
            <input
              className="score-input" type="number" min={0} step={isChess ? 0.5 : 1}
              value={editB}
              onChange={e => setEditB(Number(e.target.value))}
              disabled={!canEdit}
            />
          ) : (
            <div className="score-display">{match.scoreB}</div>
          )}
        </div>
      </div>

      {/* Scoring desk, only once the match is playable */}
      {isTBD && !isLocked ? (
        <div style={{
          background: 'var(--bg-elevated)',
          padding: '10px 12px',
          borderRadius: '8px',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
        }}>
          <div style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--text-secondary)' }}>
            Scorekeeper Bracket Slot Assignment (Select teams for this match):
          </div>
          {canManageMatch && selectableTeams.length > 0 ? (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <div>
                <label style={{ fontSize: '10.5px', color: 'var(--text-muted)', display: 'block', marginBottom: '3px' }}>
                  Slot A ({match.teamA || 'TBD'})
                </label>
                <select
                  className="form-input"
                  style={{ fontSize: '11.5px', padding: '5px 8px', height: 'auto' }}
                  value={isPlaceholder(match.teamA) ? '' : match.teamA}
                  onChange={e => {
                    const val = e.target.value || 'TBD';
                    advanceTeamToBracketSlot(val, match.id, 'A');
                  }}
                >
                  <option value="">— TBD —</option>
                  {selectableTeams.map(tName => (
                    <option key={tName} value={tName}>{tName}</option>
                  ))}
                </select>
              </div>
              <div>
                <label style={{ fontSize: '10.5px', color: 'var(--text-muted)', display: 'block', marginBottom: '3px' }}>
                  Slot B ({match.teamB || 'TBD'})
                </label>
                <select
                  className="form-input"
                  style={{ fontSize: '11.5px', padding: '5px 8px', height: 'auto' }}
                  value={isPlaceholder(match.teamB) ? '' : match.teamB}
                  onChange={e => {
                    const val = e.target.value || 'TBD';
                    advanceTeamToBracketSlot(val, match.id, 'B');
                  }}
                >
                  <option value="">— TBD —</option>
                  {selectableTeams.map(tName => (
                    <option key={tName} value={tName}>{tName}</option>
                  ))}
                </select>
              </div>
            </div>
          ) : (
            <div style={{ textAlign: 'center', fontSize: '12px', color: 'var(--text-muted)' }}>
              Waiting for the Scorekeeper to advance teams from the previous round.
            </div>
          )}
        </div>
      ) : match.status === 'live' || isLocked ? (
        <SportDesk
          match={match}
          editA={editA}
          editB={editB}
          setEditA={setEditA}
          setEditB={setEditB}
          isLocked={isLocked || !canEdit}
          onQuickSave={commit}
        />
      ) : null}

      {/* Per-Player Lineup (In Play vs Reserved) & All Game Fouls Popup Desk */}
      <MatchPlayerLineupAndFoulsPanel
        match={match}
        isLocked={isLocked}
        canEdit={canEdit || canManageMatch}
      />

      {/* Scorekeeper Advancement Target Selector (Decide which next-round slot the winner advances to) */}
      {(match.status === 'live' || (isLocked && match.winner)) && candidateTargets.length > 0 && canManageMatch && (
        <div style={{
          background: 'var(--bg-elevated)',
          border: '1px solid var(--border)',
          borderRadius: '8px',
          padding: '10px 12px',
          display: 'flex',
          flexDirection: 'column',
          gap: '6px',
        }}>
          <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Advance Winner To (Scorekeeper Decision):
          </label>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            <select
              className="form-input"
              style={{ flex: 1, fontSize: '12px', padding: '6px 10px', height: 'auto', minWidth: '200px' }}
              value={selectedAdvanceTarget}
              onChange={e => setSelectedAdvanceTarget(e.target.value)}
            >
              <option value="none">— Do not advance / Final Round —</option>
              {candidateTargets.flatMap(t => [
                <option key={`${t.id}:A`} value={`${t.id}:A`}>
                  {t.round} (Match #{t.slot ?? t.matchNumber ?? 1}) · Slot A [Currently: {t.teamA || 'TBD'}]
                </option>,
                <option key={`${t.id}:B`} value={`${t.id}:B`}>
                  {t.round} (Match #{t.slot ?? t.matchNumber ?? 1}) · Slot B [Currently: {t.teamB || 'TBD'}]
                </option>,
              ])}
            </select>
            {isLocked && match.winner && (
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={handleManualAdvanceWinner}
                style={{ fontSize: '11.5px', padding: '6px 12px', whiteSpace: 'nowrap' }}
              >
                Place Winner in Slot ↗
              </button>
            )}
          </div>
          {advanceNotice && (
            <div style={{ fontSize: '11.5px', color: '#10b981', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 4 }}>
              <CheckIcon size={12} color="#10b981" /> {advanceNotice}
            </div>
          )}
        </div>
      )}

      {match.winner && (
        <div style={{
          textAlign: 'center', fontSize: '13px', fontWeight: 700, color: 'var(--accent)',
          background: 'var(--accent-subtle)', padding: '8px', borderRadius: '8px',
        }}>
          Winner: {match.winner}
        </div>
      )}

      {error && (
        <div style={{ fontSize: '12px', color: '#38bdf8', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 4 }}>
          <AlertTriangleIcon size={12} color="#38bdf8" /> {error}
        </div>
      )}

      {/* Actions */}
      <div className="match-actions" style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'flex-end', paddingTop: '10px', borderTop: '1px solid var(--border)' }}>
        <GiveFoulPopup
          match={match}
          isLocked={isLocked}
          canEdit={canEdit || canManageMatch}
        />
        {match.status === 'scheduled' && (
          <button
            className="btn btn-sm btn-primary"
            disabled={isTBD || (!isAssignedToMe && !canOverride)}
            title={isTBD ? 'Waiting for the previous round' : (!isAssignedToMe && !canOverride) ? `Only assigned scorer (${match.scorekeeper || 'Unassigned'}) can start` : undefined}
            onClick={() => startMatch(match.id)}
          >
            Start Match
          </button>
        )}

        {!isLocked && match.status === 'live' && (
          <>
            <button
              className="btn btn-sm btn-ghost"
              disabled={!isAssignedToMe && !canOverride}
              title={(!isAssignedToMe && !canOverride) ? `Only assigned scorer (${match.scorekeeper || 'Unassigned'}) can save scores` : undefined}
              onClick={handleSave}
            >
              {isSaved ? <CheckIcon size={14} color="#10b981" /> : null}
              <span>{isSaved ? 'Saved' : 'Save Score'}</span>
            </button>
            <button
              className="btn btn-sm btn-primary"
              disabled={!isOnline}
              title={!isOnline ? 'Go online to finalize' : undefined}
              onClick={handleFinalize}
            >
              Finalize & Lock Match
            </button>
          </>
        )}

        {isLocked && canReopen && (
          <button
            className="btn btn-sm btn-ghost"
            onClick={() => reopenMatch(match.id)}
            style={{ color: 'var(--accent)', border: '1px solid var(--accent)' }}
          >
            Reopen Match
          </button>
        )}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// SCORING DESK DASHBOARD
// ─────────────────────────────────────────────────────────────
export default function ScorekeeperDashboard() {
  const { matches, officials, currentUser, assignMatchOfficials, registeredUsers, updateMatchScore, staff, setActiveView, settings } = useApp();
  const isOnline = useOnlineStatus();
  const [selectedSportFilter, setSelectedSportFilter] = useState('all');
  const [selectedStageFilter, setSelectedStageFilter] = useState<'all' | 'elimination' | 'group'>('all');

  const canAssign = currentUser?.role === 'scorer' || currentUser?.role === 'director' || currentUser?.role === 'coordinator';

  const [assignmentModalMatch, setAssignmentModalMatch] = useState<Match | null>(null);
  const [selectedScorerName, setSelectedScorerName] = useState('');

  // ── One offline queue for the whole dashboard ──
  const [queue, setQueue] = useState<OfflineEntry[]>(loadQueue);
  const updateRef = useRef(updateMatchScore);
  const matchesRef = useRef(matches);
  updateRef.current = updateMatchScore;
  matchesRef.current = matches;

  const enqueue = useCallback((entry: OfflineEntry) => {
    setQueue(prev => {
      const next = [...prev.filter(e => e.matchId !== entry.matchId), entry];
      saveQueue(next);
      return next;
    });
  }, []);

  useEffect(() => {
    if (!isOnline) return;
    const pending = loadQueue();
    if (pending.length === 0) return;
    pending.forEach(e => {
      // Only apply to matches still live, so a finalized result is never overwritten
      const m = matchesRef.current.find(x => x.id === e.matchId);
      if (m && m.status === 'live') updateRef.current(e.matchId, e.scoreA, e.scoreB);
    });
    saveQueue([]);
    setQueue([]);
  }, [isOnline]);

  const matchesSport = useCallback((matchSport: string | undefined, targetSportId: string) => {
    if (!matchSport) return false;
    if (matchSport === targetSportId) return true;
    return getSportName(matchSport).toLowerCase() === getSportName(targetSportId).toLowerCase();
  }, []);

  // Enforce Director's One-Sport-Per-Scorer restriction only when explicitly assigned to a specific sport
  const assignedScorerSport = useMemo(() => {
    if (!currentUser || currentUser.role !== 'scorer') return null;
    if (currentUser.assignedCompetitionId) return currentUser.assignedCompetitionId;
    if (currentUser.assignedSport) return currentUser.assignedSport;
    return null;
  }, [currentUser]);

  const visibleMatches = useMemo(() => {
    const isAssignedToCurrentUser = (m: Match) => {
      if (!currentUser) return false;
      if (m.scorerId && m.scorerId === currentUser.id) return true;
      if (m.scorekeeper && m.scorekeeper.trim().toLowerCase() === currentUser.name.trim().toLowerCase()) return true;
      return false;
    };

    const base =
      settings.security.oneSportPerScorer && currentUser?.role === 'scorer' && assignedScorerSport
        ? matches.filter(m => matchesSport(m.sport, assignedScorerSport) || isAssignedToCurrentUser(m))
        : matches;

    return base.filter(m => {
      if (m.isBye) return false;
      if (m.status === 'live' || m.status === 'finished') return true;
      // Hide unready bracket matches still waiting on prior rounds (TBD/placeholder teams)
      if (isPlaceholder(m.teamA) || isPlaceholder(m.teamB)) return false;
      return true;
    });
  }, [matches, settings.security.oneSportPerScorer, currentUser, assignedScorerSport, matchesSport]);

  const filteredMatches = visibleMatches.filter(m => {
    if (selectedSportFilter !== 'all' && !matchesSport(m.sport, selectedSportFilter)) return false;
    if (selectedStageFilter === 'elimination') {
      return m.stage === 'elimination' || m.format === 'single_elimination' || m.format === 'double_elimination' || !m.format;
    }
    if (selectedStageFilter === 'group') {
      return m.stage === 'group' || m.format === 'round_robin' || m.format === 'point_system' || m.format === 'group_stage' || m.format === 'swiss';
    }
    return true;
  });

  const activeMatches = filteredMatches
    .filter(m => m.status !== 'finished')
    .sort((a, b) => Number(b.status === 'live') - Number(a.status === 'live'));
  const completedMatches = filteredMatches.filter(m => m.status === 'finished');

  const [collapsedSports, setCollapsedSports] = useState<Record<string, boolean>>({});
  const toggleSportGroup = (key: string) => {
    setCollapsedSports(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const groupMatchesBySport = useCallback((list: Match[]) => {
    const map = new Map<string, Match[]>();
    list.forEach(m => {
      const k = m.sport || 'other';
      const arr = map.get(k);
      if (arr) arr.push(m);
      else map.set(k, [m]);
    });

    const catalogOrder = SPORTS_CATALOG.map(s => s.id);
    return Array.from(map.entries())
      .sort(([a], [b]) => {
        const idxA = catalogOrder.indexOf(a);
        const idxB = catalogOrder.indexOf(b);
        return (idxA === -1 ? 999 : idxA) - (idxB === -1 ? 999 : idxB);
      })
      .map(([sportId, items]) => ({
        sportId,
        sportName: getSportName(sportId),
        items: [...items].sort((a, b) => {
          if (a.status === 'live' && b.status !== 'live') return -1;
          if (b.status === 'live' && a.status !== 'live') return 1;
          const rDiff = (a.roundNumber || 1) - (b.roundNumber || 1);
          if (rDiff !== 0) return rDiff;
          return (a.matchNumber || a.slot || 0) - (b.matchNumber || b.slot || 0);
        }),
      }));
  }, []);

  const activeBySport = useMemo(() => groupMatchesBySport(activeMatches), [activeMatches, groupMatchesBySport]);
  const completedBySport = useMemo(() => groupMatchesBySport(completedMatches), [completedMatches, groupMatchesBySport]);

  const availableScorekeepers = useMemo<GameOfficial[]>(() => {
    const list: GameOfficial[] = [...(officials || []).filter(o => o.role === 'scorekeeper')];
    const allScorers = [
      ...(registeredUsers || []).filter(u => u.role === 'scorer'),
      ...(staff || []).filter(s => s.role === 'scorer'),
    ];

    allScorers.forEach(u => {
      const uName = u.name?.trim();
      const uEmail = u.email?.trim().toLowerCase();
      if (!uName) return;

      const exists = list.some(o =>
        (o.name && o.name.toLowerCase() === uName.toLowerCase()) ||
        (uEmail && o.contact && o.contact.toLowerCase() === uEmail)
      );
      if (!exists) {
        list.push({
          id: u.id,
          name: uName,
          role: 'scorekeeper',
          sport: (u as any).assignedCompetitionId || (u as any).assignedSport || 'All Sports',
          affiliation: 'Asian College Staff',
        });
      }
    });
    return list;
  }, [officials, registeredUsers, staff]);


  const handleSaveAssignment = (e: FormEvent) => {
    e.preventDefault();
    if (!assignmentModalMatch || !selectedScorerName) return;
    assignMatchOfficials(assignmentModalMatch.id, { scorekeeper: selectedScorerName });
    setAssignmentModalMatch(null);
  };

  const isAllowedScorerDesk = Boolean(
    currentUser &&
    (currentUser.role === 'scorer' ||
      currentUser.role === 'director' ||
      currentUser.role === 'coordinator' ||
      currentUser.isMock ||
      currentUser.email?.toLowerCase().startsWith('demo.') ||
      settings.security.permissionsMatrix[currentUser.role]?.canEnterScores)
  );

  if (!isAllowedScorerDesk) {
    return (
      <div className="dashboard-content">
        <div className="glass-card" style={{ padding: '40px 24px', textAlign: 'center', color: 'var(--text-muted)' }}>
          <h2 style={{ color: 'var(--text-primary)', marginBottom: '8px' }}>Scorekeeper-Only Desk</h2>
          <p style={{ marginBottom: '16px', fontSize: '13.5px' }}>
            The Scoring Desk is reserved for Official Scorekeepers, Sports Coordinators, and the Sports Director.
          </p>
          <button className="btn btn-primary" onClick={() => setActiveView('admin')}>
            Return to Operations Dashboard
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="dashboard-content" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* ── Page Header ── */}
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <div className="brand-pill-tag">Official Scorekeeper Desk</div>
          <h1 className="page-title">Scorer Desk</h1>
          <p className="page-desc">
            {`Live match scoring, period updates, and bracket progression for Official Scorekeeper ${currentUser?.name || 'Demo Scorekeeper'} — authorized to score every available match.`}
          </p>
        </div>
      </div>

      {/* ── Sport Filter Pills ── */}
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
        <span style={{
          fontSize: 11,
          fontWeight: 800,
          letterSpacing: '0.06em',
          color: 'var(--text-muted)',
          textTransform: 'uppercase',
          marginRight: 2,
          userSelect: 'none',
        }}>
          FILTER SPORT:
        </span>
        <button
          type="button"
          className={`btn btn-sm ${selectedSportFilter === 'all' ? 'btn-primary' : 'btn-ghost'}`}
          onClick={() => setSelectedSportFilter('all')}
          style={{ borderRadius: 8, height: 34, padding: '6px 14px', fontWeight: selectedSportFilter === 'all' ? 700 : 600 }}
        >
          All Sports ({visibleMatches.length})
        </button>
        {SPORTS_CATALOG.map(s => {
          const count = visibleMatches.filter(m => matchesSport(m.sport, s.id)).length;
          if (count === 0 && !canAssign) return null;
          const isSelected = selectedSportFilter === s.id;
          return (
            <button
              key={s.id}
              type="button"
              className={`btn btn-sm ${isSelected ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setSelectedSportFilter(s.id)}
              style={{
                borderRadius: 8,
                height: 34,
                padding: '6px 14px',
                fontWeight: isSelected ? 700 : 600,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 7,
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center' }}>
                {s.icon(isSelected ? '#ffffff' : 'var(--text-secondary)', 14)}
              </span>
              <span>{s.name} ({count})</span>
            </button>
          );
        })}
      </div>

      {/* ── Game Style / Stage Filter Pills ── */}
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
        <span style={{
          fontSize: 11,
          fontWeight: 800,
          letterSpacing: '0.06em',
          color: 'var(--text-muted)',
          textTransform: 'uppercase',
          marginRight: 2,
          userSelect: 'none',
        }}>
          GAME STYLE:
        </span>
        {(
          [
            { id: 'all', label: 'All Matchups' },
            { id: 'elimination', label: 'Elimination Round' },
            { id: 'group', label: 'Round Robin / Points' },
          ] as const
        ).map(st => (
          <button
            key={st.id}
            type="button"
            className={`btn btn-sm ${selectedStageFilter === st.id ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => setSelectedStageFilter(st.id)}
            style={{ borderRadius: 8, height: 32, padding: '4px 12px', fontSize: 12, fontWeight: selectedStageFilter === st.id ? 700 : 600 }}
          >
            {st.label}
          </button>
        ))}
      </div>

      {/* ── Active / Live Matches (Categorized Per Game) ── */}
      <section>
        <h2 className="section-title">
          <FlameIcon size={18} color="var(--accent)" />
          <span>Active &amp; Scheduled Matches ({activeMatches.length})</span>
        </h2>

        {activeBySport.length === 0 ? (
          <div className="empty-state glass-card" style={{ padding: '30px', textAlign: 'center' }}>
            No active matches currently assigned.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {activeBySport.map(group => {
              const collapseKey = `active:${group.sportId}`;
              const isCollapsed = !!collapsedSports[collapseKey];
              const liveCount = group.items.filter(m => m.status === 'live').length;

              return (
                <div
                  key={group.sportId}
                  className="glass-card"
                  style={{
                    padding: '16px',
                    borderRadius: 'var(--radius-lg)',
                    border: '1px solid var(--border)',
                    background: 'var(--bg-surface)',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '10px',
                      flexWrap: 'wrap',
                      marginBottom: isCollapsed ? 0 : '14px',
                      paddingBottom: isCollapsed ? 0 : '10px',
                      borderBottom: isCollapsed ? 'none' : '1px solid var(--border)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center' }}>
                        {getSportIcon(group.sportId, 17, 'var(--accent)')}
                      </span>
                      <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 800, color: 'var(--text-primary)' }}>
                        {group.sportName}
                      </h3>
                      <span
                        style={{
                          fontSize: '11px',
                          fontWeight: 700,
                          padding: '2px 8px',
                          borderRadius: '4px',
                          background: 'var(--bg-elevated)',
                          border: '1px solid var(--border)',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        {group.items.length} Match{group.items.length === 1 ? '' : 'es'}
                      </span>
                      {liveCount > 0 && (
                        <span className="status-badge live" style={{ fontSize: '10px' }}>
                          <span className="live-dot" /> {liveCount} LIVE
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      onClick={() => toggleSportGroup(collapseKey)}
                      style={{ fontSize: '11.5px', padding: '4px 10px' }}
                    >
                      {isCollapsed ? 'Show Matches ▾' : 'Hide ▴'}
                    </button>
                  </div>

                  {!isCollapsed && (
                    <div className="match-grid" style={{ alignItems: 'start' }}>
                      {group.items.map(m => (
                        <MatchCard
                          key={m.id}
                          match={m}
                          queue={queue}
                          enqueue={enqueue}
                          canAssign={canAssign}
                          onAssignScorer={target => {
                            setAssignmentModalMatch(target);
                            setSelectedScorerName(target.scorekeeper || '');
                          }}
                        />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* ── Completed Matches (Categorized Per Game) ── */}
      <section style={{ marginTop: '20px' }}>
        <h2 className="section-title">
          <CheckIcon size={18} color="var(--text-muted)" />
          <span>Completed &amp; Finalized Matches ({completedMatches.length})</span>
        </h2>

        {completedBySport.length === 0 ? (
          <div className="empty-state glass-card" style={{ padding: '30px', textAlign: 'center' }}>
            No completed matches yet.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {completedBySport.map(group => {
              const collapseKey = `done:${group.sportId}`;
              const isCollapsed = !!collapsedSports[collapseKey];

              return (
                <div
                  key={group.sportId}
                  className="glass-card"
                  style={{
                    padding: '16px',
                    borderRadius: 'var(--radius-lg)',
                    border: '1px solid var(--border)',
                    background: 'var(--bg-surface)',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '10px',
                      flexWrap: 'wrap',
                      marginBottom: isCollapsed ? 0 : '14px',
                      paddingBottom: isCollapsed ? 0 : '10px',
                      borderBottom: isCollapsed ? 'none' : '1px solid var(--border)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center' }}>
                        {getSportIcon(group.sportId, 17, 'var(--text-muted)')}
                      </span>
                      <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 800, color: 'var(--text-primary)' }}>
                        {group.sportName}
                      </h3>
                      <span
                        style={{
                          fontSize: '11px',
                          fontWeight: 700,
                          padding: '2px 8px',
                          borderRadius: '4px',
                          background: 'rgba(16, 185, 129, 0.12)',
                          border: '1px solid rgba(16, 185, 129, 0.25)',
                          color: '#10b981',
                        }}
                      >
                        {group.items.length} Finalized
                      </span>
                    </div>
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      onClick={() => toggleSportGroup(collapseKey)}
                      style={{ fontSize: '11.5px', padding: '4px 10px' }}
                    >
                      {isCollapsed ? 'Show Matches ▾' : 'Hide ▴'}
                    </button>
                  </div>

                  {!isCollapsed && (
                    <div className="match-grid" style={{ alignItems: 'start' }}>
                      {group.items.map(m => (
                        <MatchCard
                          key={m.id}
                          match={m}
                          queue={queue}
                          enqueue={enqueue}
                          canAssign={canAssign}
                          onAssignScorer={target => {
                            setAssignmentModalMatch(target);
                            setSelectedScorerName(target.scorekeeper || '');
                          }}
                        />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* ── Scorer Assignment Modal (Director/Coordinator only) ── */}
      {assignmentModalMatch && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0,0,0,0.65)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 100,
          padding: '16px',
        }}>
          <div className="glass-card" style={{
            width: '100%',
            maxWidth: '440px',
            padding: '24px',
            background: 'var(--bg-card)',
          }}>
            <h3 style={{ fontSize: '17px', fontWeight: 800, margin: '0 0 12px', color: 'var(--text-primary)' }}>
              Assign Official Scorer
            </h3>
            <p style={{ fontSize: '13px', color: 'var(--text-secondary)', margin: '0 0 16px' }}>
              Match: <strong>{assignmentModalMatch.teamA} vs {assignmentModalMatch.teamB}</strong> ({getSportName(assignmentModalMatch.sport)})
            </p>

            <form onSubmit={handleSaveAssignment} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                  Select Certified Scorekeeper
                </label>
                <select
                  className="form-input"
                  value={selectedScorerName}
                  onChange={e => setSelectedScorerName(e.target.value)}
                  required
                >
                  <option value="">Choose an Official Scorekeeper...</option>
                  {availableScorekeepers.map(o => (
                    <option key={o.id} value={o.name}>
                      {o.name} ({o.sport})
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setAssignmentModalMatch(null)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                >
                  Confirm Assignment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
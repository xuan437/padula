-- ============================================================================
-- PADULA 2026 — ALL TOURNAMENT SCENARIOS & MULTI-SPORT SQL SEED
-- Covers EVERY format & bracket scenario in the system using department names:
--   1. Basketball (s1)    : 5 Teams — Odd-count Single Elimination + BYEs + Live
--   2. Volleyball (s2)    : 8 Teams — Double Elimination (Upper + Lower + Reset)
--   3. Mobile Legends (s5): 6 Teams — Double Elimination (6-Team w/ BYEs)
--   4. Futsal (s_futsal)  : 4 Teams — Round Robin (Tiebreaker & Standings)
--   5. Badminton (s3)     : 6 Teams — Group Stage (Group A & B -> Knockout)
--   6. Chess (s8)         : 6 Teams — Swiss System (Record-based Pairings)
--   7. Table Tennis (s4)  : 5 Teams — Ladder / Pyramid + Challenge History
--   8. Valorant (s7)      : 4 Teams — Voting Bracket + Custom Media
--   9. DOTA 2 (s6)        : 4 Teams — Prediction Bracket + Leaderboard
--  10. Football (s_football): 4 Teams — Combined Round Robin -> Elimination
-- Safe & idempotent (ensures required columns exist + INSERT ... ON CONFLICT DO UPDATE).
-- ============================================================================

-- 0. ENSURE REQUIRED COLUMNS EXIST ON EXISTING TABLES
ALTER TABLE tournament_events
  ADD COLUMN IF NOT EXISTS referee TEXT,
  ADD COLUMN IF NOT EXISTS advancing_teams_count INT DEFAULT 4,
  ADD COLUMN IF NOT EXISTS seeding_mode TEXT DEFAULT 'seeded',
  ADD COLUMN IF NOT EXISTS group_count INT DEFAULT 2,
  ADD COLUMN IF NOT EXISTS advancing_per_group INT DEFAULT 2,
  ADD COLUMN IF NOT EXISTS swiss_rounds INT DEFAULT 3,
  ADD COLUMN IF NOT EXISTS double_elim_reset BOOLEAN DEFAULT true,
  ADD COLUMN IF NOT EXISTS enable_prediction_bracket BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS enable_voting_bracket BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS enable_custom_bracket_media BOOLEAN DEFAULT false;

ALTER TABLE matches
  ADD COLUMN IF NOT EXISTS format TEXT DEFAULT 'single_elimination',
  ADD COLUMN IF NOT EXISTS stage TEXT DEFAULT 'elimination',
  ADD COLUMN IF NOT EXISTS bracket_side TEXT,
  ADD COLUMN IF NOT EXISTS loser_next_match_id TEXT,
  ADD COLUMN IF NOT EXISTS loser_next_slot TEXT,
  ADD COLUMN IF NOT EXISTS group_name TEXT,
  ADD COLUMN IF NOT EXISTS swiss_round INT,
  ADD COLUMN IF NOT EXISTS is_bracket_reset BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS votes_a INT DEFAULT 0,
  ADD COLUMN IF NOT EXISTS votes_b INT DEFAULT 0;

-- 1. DEPARTMENTS
INSERT INTO departments (id, name, short_name, color) VALUES
  ('d1', 'Business Administration & Accountancy', 'BAA', '#eab308'),
  ('d2', 'Hotel & Tourism Management',            'HTM', '#0284c7'),
  ('d3', 'Computer Studies & Engineering',        'CSE', '#9333ea'),
  ('d4', 'Diploma Programs Department',           'DPD', '#059669'),
  ('d5', 'Senior High School Department',         'SHS', '#0ea5e9')
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  short_name = EXCLUDED.short_name,
  color = EXCLUDED.color;

-- 2. TEAMS ACROSS ALL SCENARIOS (Department names only)
INSERT INTO teams (id, name, sport, department, division, coach, seed, color, players, is_active) VALUES
  -- Basketball (s1) — 5 Teams (Odd count / BYE scenario)
  ('t-s1-d1', 'BAA', 's1', 'd1', 'div1', 'Coach Rivera',    1, '#eab308', '[]'::jsonb, true),
  ('t-s1-d2', 'HTM', 's1', 'd2', 'div1', 'Coach Alvarez',   2, '#0284c7', '[]'::jsonb, true),
  ('t-s1-d3', 'CSE', 's1', 'd3', 'div1', 'Coach Henderson', 3, '#9333ea', '[]'::jsonb, true),
  ('t-s1-d4', 'DPD', 's1', 'd4', 'div1', 'Coach Morales',   4, '#059669', '[]'::jsonb, true),
  ('t-s1-d5', 'SHS', 's1', 'd5', 'div1', 'Coach Santos',    5, '#0ea5e9', '[]'::jsonb, true),

  -- Volleyball (s2) — 8 Teams (Full 8-Team Double Elimination)
  ('t-s2-d1', 'BAA',   's2', 'd1', 'div3', 'Coach Rivera',    1, '#eab308', '[]'::jsonb, true),
  ('t-s2-d2', 'HTM',   's2', 'd2', 'div3', 'Coach Alvarez',   2, '#0284c7', '[]'::jsonb, true),
  ('t-s2-d3', 'CSE',   's2', 'd3', 'div3', 'Coach Henderson', 3, '#9333ea', '[]'::jsonb, true),
  ('t-s2-d4', 'DPD',   's2', 'd4', 'div3', 'Coach Morales',   4, '#059669', '[]'::jsonb, true),
  ('t-s2-d5', 'SHS',   's2', 'd5', 'div3', 'Coach Santos',    5, '#0ea5e9', '[]'::jsonb, true),
  ('t-s2-d6', 'BAA B', 's2', 'd1', 'div3', 'Coach Rivera',    6, '#eab308', '[]'::jsonb, true),
  ('t-s2-d7', 'CSE B', 's2', 'd3', 'div3', 'Coach Henderson', 7, '#9333ea', '[]'::jsonb, true),
  ('t-s2-d8', 'HTM B', 's2', 'd2', 'div3', 'Coach Alvarez',   8, '#0284c7', '[]'::jsonb, true),

  -- Mobile Legends (s5) — 6 Teams (6-Team Double Elimination w/ BYEs)
  ('t-s5-d1', 'BAA',   's5', 'd1', 'div7', 'Coach Rivera',    1, '#eab308', '[]'::jsonb, true),
  ('t-s5-d2', 'HTM',   's5', 'd2', 'div7', 'Coach Alvarez',   2, '#0284c7', '[]'::jsonb, true),
  ('t-s5-d3', 'CSE',   's5', 'd3', 'div7', 'Coach Henderson', 3, '#9333ea', '[]'::jsonb, true),
  ('t-s5-d4', 'DPD',   's5', 'd4', 'div7', 'Coach Morales',   4, '#059669', '[]'::jsonb, true),
  ('t-s5-d5', 'SHS',   's5', 'd5', 'div7', 'Coach Santos',    5, '#0ea5e9', '[]'::jsonb, true),
  ('t-s5-d6', 'CSE B', 's5', 'd3', 'div7', 'Coach Henderson', 6, '#9333ea', '[]'::jsonb, true),

  -- Futsal (s_futsal) — 4 Teams (Round Robin)
  ('t-fut-d1', 'BAA', 's_futsal', 'd1', 'div15', 'Coach Rivera',    1, '#eab308', '[]'::jsonb, true),
  ('t-fut-d2', 'HTM', 's_futsal', 'd2', 'div15', 'Coach Alvarez',   2, '#0284c7', '[]'::jsonb, true),
  ('t-fut-d3', 'CSE', 's_futsal', 'd3', 'div15', 'Coach Henderson', 3, '#9333ea', '[]'::jsonb, true),
  ('t-fut-d5', 'SHS', 's_futsal', 'd5', 'div15', 'Coach Santos',    4, '#0ea5e9', '[]'::jsonb, true),

  -- Badminton (s3) — 6 Teams (Group Stage -> Knockout)
  ('t-s3-d1', 'BAA',   's3', 'd1', 'div5', 'Coach Rivera',    1, '#eab308', '[]'::jsonb, true),
  ('t-s3-d2', 'HTM',   's3', 'd2', 'div5', 'Coach Alvarez',   2, '#0284c7', '[]'::jsonb, true),
  ('t-s3-d3', 'CSE',   's3', 'd3', 'div5', 'Coach Henderson', 3, '#9333ea', '[]'::jsonb, true),
  ('t-s3-d4', 'DPD',   's3', 'd4', 'div5', 'Coach Morales',   4, '#059669', '[]'::jsonb, true),
  ('t-s3-d5', 'SHS',   's3', 'd5', 'div5', 'Coach Santos',    5, '#0ea5e9', '[]'::jsonb, true),
  ('t-s3-d6', 'BAA B', 's3', 'd1', 'div5', 'Coach Rivera',    6, '#eab308', '[]'::jsonb, true),

  -- Chess (s8) — 6 Teams (Swiss System)
  ('t-s8-d1', 'BAA',   's8', 'd1', 'div10', 'Coach Rivera',    1, '#eab308', '[]'::jsonb, true),
  ('t-s8-d2', 'HTM',   's8', 'd2', 'div10', 'Coach Alvarez',   2, '#0284c7', '[]'::jsonb, true),
  ('t-s8-d3', 'CSE',   's8', 'd3', 'div10', 'Coach Henderson', 3, '#9333ea', '[]'::jsonb, true),
  ('t-s8-d4', 'DPD',   's8', 'd4', 'div10', 'Coach Morales',   4, '#059669', '[]'::jsonb, true),
  ('t-s8-d5', 'SHS',   's8', 'd5', 'div10', 'Coach Santos',    5, '#0ea5e9', '[]'::jsonb, true),
  ('t-s8-d6', 'CSE B', 's8', 'd3', 'div10', 'Coach Henderson', 6, '#9333ea', '[]'::jsonb, true),

  -- Table Tennis (s4) — 5 Teams (Ladder / Pyramid)
  ('t-s4-d1', 'BAA', 's4', 'd1', 'div6', 'Coach Rivera',    1, '#eab308', '[]'::jsonb, true),
  ('t-s4-d2', 'HTM', 's4', 'd2', 'div6', 'Coach Alvarez',   2, '#0284c7', '[]'::jsonb, true),
  ('t-s4-d3', 'CSE', 's4', 'd3', 'div6', 'Coach Henderson', 3, '#9333ea', '[]'::jsonb, true),
  ('t-s4-d4', 'DPD', 's4', 'd4', 'div6', 'Coach Morales',   4, '#059669', '[]'::jsonb, true),
  ('t-s4-d5', 'SHS', 's4', 'd5', 'div6', 'Coach Santos',    5, '#0ea5e9', '[]'::jsonb, true),

  -- Valorant (s7) — 4 Teams (Voting Bracket + Custom Media)
  ('t-s7-d1', 'BAA', 's7', 'd1', 'div9', 'Coach Rivera',    1, '#eab308', '[]'::jsonb, true),
  ('t-s7-d2', 'HTM', 's7', 'd2', 'div9', 'Coach Alvarez',   2, '#0284c7', '[]'::jsonb, true),
  ('t-s7-d3', 'CSE', 's7', 'd3', 'div9', 'Coach Henderson', 3, '#9333ea', '[]'::jsonb, true),
  ('t-s7-d5', 'SHS', 's7', 'd5', 'div9', 'Coach Santos',    4, '#0ea5e9', '[]'::jsonb, true),

  -- DOTA 2 (s6) — 4 Teams (Prediction Bracket)
  ('t-s6-d1', 'BAA', 's6', 'd1', 'div8', 'Coach Rivera',    1, '#eab308', '[]'::jsonb, true),
  ('t-s6-d2', 'HTM', 's6', 'd2', 'div8', 'Coach Alvarez',   2, '#0284c7', '[]'::jsonb, true),
  ('t-s6-d3', 'CSE', 's6', 'd3', 'div8', 'Coach Henderson', 3, '#9333ea', '[]'::jsonb, true),
  ('t-s6-d4', 'DPD', 's6', 'd4', 'div8', 'Coach Morales',   4, '#059669', '[]'::jsonb, true),

  -- Football (s_football) — 4 Teams (Combined Round Robin -> Elimination)
  ('t-fb-d1', 'BAA', 's_football', 'd1', 'div11', 'Coach Rivera',    1, '#eab308', '[]'::jsonb, true),
  ('t-fb-d2', 'HTM', 's_football', 'd2', 'div11', 'Coach Alvarez',   2, '#0284c7', '[]'::jsonb, true),
  ('t-fb-d3', 'CSE', 's_football', 'd3', 'div11', 'Coach Henderson', 3, '#9333ea', '[]'::jsonb, true),
  ('t-fb-d4', 'DPD', 's_football', 'd4', 'div11', 'Coach Morales',   4, '#059669', '[]'::jsonb, true)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  sport = EXCLUDED.sport,
  department = EXCLUDED.department,
  division = EXCLUDED.division,
  coach = EXCLUDED.coach,
  seed = EXCLUDED.seed,
  color = EXCLUDED.color,
  is_active = EXCLUDED.is_active;

-- 3. TOURNAMENT EVENTS (One per scenario)
INSERT INTO tournament_events (
  id, name, sport, division, format, category, dates, start_date, end_date,
  venue, referee, status, advancing_teams_count, seeding_mode,
  group_count, advancing_per_group, swiss_rounds, double_elim_reset,
  enable_prediction_bracket, enable_voting_bracket, enable_custom_bracket_media
) VALUES
  ('ev-vb-de8',   'Padula 2026 Volleyball Double Elimination (8 Teams)', 's2', 'div3', 'double_elimination', 'Team Sports', 'Nov 10 – Nov 20, 2026', '2026-11-10', '2026-11-20', 'Main Arena Court 2', 'Elena Rostova', 'ongoing', 4, 'seeded', 2, 2, 3, true, false, false, false),
  ('ev-ml-de6',   'Padula 2026 Mobile Legends Double Elimination (6 Teams)', 's5', 'div7', 'double_elimination', 'Esports', 'Nov 12 – Nov 19, 2026', '2026-11-12', '2026-11-19', 'Esports Arena Lab 1', 'Carlos Mendez', 'ongoing', 4, 'seeded', 2, 2, 3, true, false, false, false),
  ('ev-fut-rr4',  'Padula 2026 Futsal Round Robin', 's_futsal', 'div15', 'round_robin', 'Team Sports', 'Nov 11 – Nov 18, 2026', '2026-11-11', '2026-11-18', 'Main Arena Court 1', 'Prof. Marcus Aurelio', 'ongoing', 2, 'seeded', 1, 2, 3, false, false, false, false),
  ('ev-bad-gs6',  'Padula 2026 Badminton Group Stage', 's3', 'div5', 'group_stage', 'Individual/Dual', 'Nov 13 – Nov 20, 2026', '2026-11-13', '2026-11-20', 'Main Arena Court 2', 'Elena Rostova', 'ongoing', 4, 'seeded', 2, 2, 3, false, false, false, false),
  ('ev-ch-sw6',   'Padula 2026 Chess Swiss System', 's8', 'div10', 'swiss', 'Board Games', 'Nov 14 – Nov 18, 2026', '2026-11-14', '2026-11-18', 'Student Center Hall', 'Prof. Marcus Aurelio', 'ongoing', 4, 'seeded', 2, 2, 3, false, false, false, false),
  ('ev-tt-lad5',  'Padula 2026 Table Tennis Ladder', 's4', 'div6', 'ladder', 'Individual/Dual', 'Nov 10 – Nov 22, 2026', '2026-11-10', '2026-11-22', 'Student Center Hall', 'Elena Rostova', 'ongoing', 4, 'seeded', 2, 2, 3, false, false, false, false),
  ('ev-val-vote', 'Padula 2026 Valorant Fan-Vote Cup', 's7', 'div9', 'single_elimination', 'Esports', 'Nov 15 – Nov 20, 2026', '2026-11-15', '2026-11-20', 'Esports Arena Lab 1', 'Carlos Mendez', 'ongoing', 2, 'seeded', 2, 2, 3, false, false, true, true),
  ('ev-dota-pred','Padula 2026 DOTA 2 Prediction Challenge', 's6', 'div8', 'single_elimination', 'Esports', 'Nov 15 – Nov 21, 2026', '2026-11-15', '2026-11-21', 'Esports Arena Lab 1', 'Carlos Mendez', 'ongoing', 2, 'seeded', 2, 2, 3, false, true, false, false),
  ('ev-fb-comb',  'Padula 2026 Football Combined Cup', 's_football', 'div11', 'combined_rr_elim', 'Team Sports', 'Nov 10 – Nov 22, 2026', '2026-11-10', '2026-11-22', 'Main Sports Field', 'Prof. Marcus Aurelio', 'ongoing', 2, 'seeded', 1, 2, 3, false, false, false, false)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  format = EXCLUDED.format,
  status = EXCLUDED.status,
  double_elim_reset = EXCLUDED.double_elim_reset,
  enable_prediction_bracket = EXCLUDED.enable_prediction_bracket,
  enable_voting_bracket = EXCLUDED.enable_voting_bracket,
  enable_custom_bracket_media = EXCLUDED.enable_custom_bracket_media;

-- 4. VOLLEYBALL (s2) — 8-TEAM DOUBLE ELIMINATION MATCHES (G1..G15*)
INSERT INTO matches (
  id, event_id, sport, division, format, stage, bracket_side, is_bracket_reset,
  team_a, team_b, score_a, score_b, status, winner, venue,
  round, round_number, slot, match_number, next_match_id, next_slot, loser_next_match_id, loser_next_slot,
  scheduled_time, referee, scorekeeper
) VALUES
  -- Upper Bracket Round 1 (G1..G4)
  ('m-vb-g1',  'ev-vb-de8', 's2', 'div3', 'double_elimination', 'elimination', 'winners', false, 'BAA',   'HTM B', 3, 0, 'finished', 'BAA', 'Main Arena Court 2', 'Winners · Round 1', 1, 1, 1, 'm-vb-g7',  'A', 'm-vb-g5', 'A', '2026-11-10T09:00:00', 'Elena Rostova', 'Maria Santos'),
  ('m-vb-g2',  'ev-vb-de8', 's2', 'div3', 'double_elimination', 'elimination', 'winners', false, 'DPD',   'SHS',   3, 1, 'finished', 'DPD', 'Main Arena Court 2', 'Winners · Round 1', 1, 2, 2, 'm-vb-g7',  'B', 'm-vb-g5', 'B', '2026-11-10T10:30:00', 'Elena Rostova', 'Maria Santos'),
  ('m-vb-g3',  'ev-vb-de8', 's2', 'div3', 'double_elimination', 'elimination', 'winners', false, 'HTM',   'CSE B', 3, 2, 'finished', 'HTM', 'Main Arena Court 2', 'Winners · Round 1', 1, 3, 3, 'm-vb-g8',  'A', 'm-vb-g6', 'A', '2026-11-10T13:00:00', 'Elena Rostova', 'Maria Santos'),
  ('m-vb-g4',  'ev-vb-de8', 's2', 'div3', 'double_elimination', 'elimination', 'winners', false, 'CSE',   'BAA B', 3, 1, 'finished', 'CSE', 'Main Arena Court 2', 'Winners · Round 1', 1, 4, 4, 'm-vb-g8',  'B', 'm-vb-g6', 'B', '2026-11-10T14:30:00', 'Elena Rostova', 'Maria Santos'),
  -- Lower Bracket Round 1 (G5..G6)
  ('m-vb-g5',  'ev-vb-de8', 's2', 'div3', 'double_elimination', 'elimination', 'losers',  false, 'HTM B', 'SHS',   1, 3, 'finished', 'SHS', 'Main Arena Court 2', 'Losers · Round 1',  4, 1, 5, 'm-vb-g9',  'B', NULL, NULL, '2026-11-11T09:00:00', 'Elena Rostova', 'Maria Santos'),
  ('m-vb-g6',  'ev-vb-de8', 's2', 'div3', 'double_elimination', 'elimination', 'losers',  false, 'CSE B', 'BAA B', 3, 2, 'finished', 'CSE B','Main Arena Court 2', 'Losers · Round 1', 4, 2, 6, 'm-vb-g10', 'B', NULL, NULL, '2026-11-11T10:30:00', 'Elena Rostova', 'Maria Santos'),
  -- Upper Bracket Round 2 (G7..G8)
  ('m-vb-g7',  'ev-vb-de8', 's2', 'div3', 'double_elimination', 'elimination', 'winners', false, 'BAA',   'DPD',   3, 1, 'finished', 'BAA', 'Main Arena Court 2', 'Winners · Round 2', 2, 1, 7, 'm-vb-g11', 'A', 'm-vb-g10', 'A', '2026-11-12T09:00:00', 'Elena Rostova', 'Maria Santos'),
  ('m-vb-g8',  'ev-vb-de8', 's2', 'div3', 'double_elimination', 'elimination', 'winners', false, 'HTM',   'CSE',   2, 3, 'finished', 'CSE', 'Main Arena Court 2', 'Winners · Round 2', 2, 2, 8, 'm-vb-g11', 'B', 'm-vb-g9',  'A', '2026-11-12T11:00:00', 'Elena Rostova', 'Maria Santos'),
  -- Lower Bracket Round 2 (G9..G10 — Drop-ins L8 & L7)
  ('m-vb-g9',  'ev-vb-de8', 's2', 'div3', 'double_elimination', 'elimination', 'losers',  false, 'HTM',   'SHS',   2, 1, 'live',     NULL,  'Main Arena Court 2', 'Losers · Round 2',  5, 1, 9,  'm-vb-g12', 'A', NULL, NULL, '2026-11-13T09:00:00', 'Elena Rostova', 'Maria Santos'),
  ('m-vb-g10', 'ev-vb-de8', 's2', 'div3', 'double_elimination', 'elimination', 'losers',  false, 'DPD',   'CSE B', 0, 0, 'scheduled',NULL,  'Main Arena Court 2', 'Losers · Round 2',  5, 2, 10, 'm-vb-g12', 'B', NULL, NULL, '2026-11-13T11:00:00', 'Elena Rostova', 'Maria Santos'),
  -- Upper Bracket Final (G11)
  ('m-vb-g11', 'ev-vb-de8', 's2', 'div3', 'double_elimination', 'elimination', 'winners', false, 'BAA',   'CSE',   0, 0, 'scheduled',NULL,  'Main Arena Court 2', 'Winners · Final',   3, 1, 11, 'm-vb-g14', 'A', 'm-vb-g13', 'A', '2026-11-14T14:00:00', 'Elena Rostova', 'Maria Santos'),
  -- Lower Bracket Round 3 & LB Final (G12..G13)
  ('m-vb-g12', 'ev-vb-de8', 's2', 'div3', 'double_elimination', 'elimination', 'losers',  false, 'TBD',   'TBD',   0, 0, 'scheduled',NULL,  'Main Arena Court 2', 'Losers · Round 3',  6, 1, 12, 'm-vb-g13', 'B', NULL, NULL, '2026-11-15T10:00:00', 'Elena Rostova', 'Maria Santos'),
  ('m-vb-g13', 'ev-vb-de8', 's2', 'div3', 'double_elimination', 'elimination', 'losers',  false, 'TBD',   'TBD',   0, 0, 'scheduled',NULL,  'Main Arena Court 2', 'Losers · Final',    7, 1, 13, 'm-vb-g14', 'B', NULL, NULL, '2026-11-16T14:00:00', 'Elena Rostova', 'Maria Santos'),
  -- Grand Final (G14) & Bracket Reset (G15*)
  ('m-vb-g14', 'ev-vb-de8', 's2', 'div3', 'double_elimination', 'elimination', 'grand_final', false, 'TBD', 'TBD', 0, 0, 'scheduled',NULL,  'Main Arena Court 2', 'Grand Final',       8, 1, 14, 'm-vb-g15', NULL, NULL, NULL, '2026-11-18T16:00:00', 'Elena Rostova', 'Maria Santos'),
  ('m-vb-g15', 'ev-vb-de8', 's2', 'div3', 'double_elimination', 'elimination', 'grand_final', true,  'TBD', 'TBD', 0, 0, 'scheduled',NULL,  'Main Arena Court 2', 'Grand Final (Bracket Reset)', 9, 1, 15, NULL, NULL, NULL, NULL, '2026-11-19T16:00:00', 'Elena Rostova', 'Maria Santos')
ON CONFLICT (id) DO UPDATE SET
  team_a = EXCLUDED.team_a, team_b = EXCLUDED.team_b,
  score_a = EXCLUDED.score_a, score_b = EXCLUDED.score_b,
  status = EXCLUDED.status, winner = EXCLUDED.winner;

-- 5. MOBILE LEGENDS (s5) — 6-TEAM DOUBLE ELIMINATION (G1..G11* w/ Round 1 BYEs)
INSERT INTO matches (
  id, event_id, sport, division, format, stage, bracket_side, is_bracket_reset,
  team_a, team_b, score_a, score_b, status, winner, venue,
  round, round_number, slot, match_number, next_match_id, next_slot, loser_next_match_id, loser_next_slot,
  scheduled_time, referee, scorekeeper
) VALUES
  -- Upper Bracket Round 1 (Play-ins G1 & G2; BAA & HTM receive Round 1 BYEs)
  ('m-ml-g1',  'ev-ml-de6', 's5', 'div7', 'double_elimination', 'elimination', 'winners', false, 'DPD',   'SHS',   2, 0, 'finished', 'DPD', 'Esports Arena Lab 1', 'Winners · Round 1', 1, 1, 1,  'm-ml-g3',  'B', 'm-ml-g6', 'A', '2026-11-12T10:00:00', 'Carlos Mendez', 'Lee Park'),
  ('m-ml-g2',  'ev-ml-de6', 's5', 'div7', 'double_elimination', 'elimination', 'winners', false, 'CSE',   'CSE B', 2, 1, 'finished', 'CSE', 'Esports Arena Lab 1', 'Winners · Round 1', 1, 2, 2,  'm-ml-g4',  'B', 'm-ml-g5', 'A', '2026-11-12T11:30:00', 'Carlos Mendez', 'Lee Park'),
  -- Upper Bracket Round 2 (G3 & G4)
  ('m-ml-g3',  'ev-ml-de6', 's5', 'div7', 'double_elimination', 'elimination', 'winners', false, 'BAA',   'DPD',   2, 1, 'finished', 'BAA', 'Esports Arena Lab 1', 'Winners · Round 2', 2, 1, 3,  'm-ml-g7',  'A', 'm-ml-g5', 'B', '2026-11-13T13:00:00', 'Carlos Mendez', 'Lee Park'),
  ('m-ml-g4',  'ev-ml-de6', 's5', 'div7', 'double_elimination', 'elimination', 'winners', false, 'HTM',   'CSE',   1, 2, 'finished', 'CSE', 'Esports Arena Lab 1', 'Winners · Round 2', 2, 2, 4,  'm-ml-g7',  'B', 'm-ml-g6', 'B', '2026-11-13T14:30:00', 'Carlos Mendez', 'Lee Park'),
  -- Lower Bracket Round 1 (G5: L2 vs L3; G6: L1 vs L4)
  ('m-ml-g5',  'ev-ml-de6', 's5', 'div7', 'double_elimination', 'elimination', 'losers',  false, 'CSE B', 'DPD',   1, 1, 'live',     NULL,  'Esports Arena Lab 1', 'Losers · Round 1',  4, 1, 5,  'm-ml-g8',  'A', NULL, NULL, '2026-11-14T10:00:00', 'Carlos Mendez', 'Lee Park'),
  ('m-ml-g6',  'ev-ml-de6', 's5', 'div7', 'double_elimination', 'elimination', 'losers',  false, 'SHS',   'HTM',   0, 0, 'scheduled',NULL,  'Esports Arena Lab 1', 'Losers · Round 1',  4, 2, 6,  'm-ml-g8',  'B', NULL, NULL, '2026-11-14T11:30:00', 'Carlos Mendez', 'Lee Park'),
  -- Upper Bracket Final (G7)
  ('m-ml-g7',  'ev-ml-de6', 's5', 'div7', 'double_elimination', 'elimination', 'winners', false, 'BAA',   'CSE',   0, 0, 'scheduled',NULL,  'Esports Arena Lab 1', 'Winners · Final',   3, 1, 7,  'm-ml-g10', 'A', 'm-ml-g9', 'A', '2026-11-15T15:00:00', 'Carlos Mendez', 'Lee Park'),
  -- Lower Bracket Round 2 & LB Final (G8 & G9)
  ('m-ml-g8',  'ev-ml-de6', 's5', 'div7', 'double_elimination', 'elimination', 'losers',  false, 'TBD',   'TBD',   0, 0, 'scheduled',NULL,  'Esports Arena Lab 1', 'Losers · Round 2',  5, 1, 8,  'm-ml-g9',  'B', NULL, NULL, '2026-11-16T13:00:00', 'Carlos Mendez', 'Lee Park'),
  ('m-ml-g9',  'ev-ml-de6', 's5', 'div7', 'double_elimination', 'elimination', 'losers',  false, 'TBD',   'TBD',   0, 0, 'scheduled',NULL,  'Esports Arena Lab 1', 'Losers · Final',    6, 1, 9,  'm-ml-g10', 'B', NULL, NULL, '2026-11-17T14:00:00', 'Carlos Mendez', 'Lee Park'),
  -- Grand Final (G10) & Bracket Reset (G11*)
  ('m-ml-g10', 'ev-ml-de6', 's5', 'div7', 'double_elimination', 'elimination', 'grand_final', false, 'TBD', 'TBD', 0, 0, 'scheduled',NULL,  'Esports Arena Lab 1', 'Grand Final',       7, 1, 10, 'm-ml-g11', NULL, NULL, NULL, '2026-11-18T17:00:00', 'Carlos Mendez', 'Lee Park'),
  ('m-ml-g11', 'ev-ml-de6', 's5', 'div7', 'double_elimination', 'elimination', 'grand_final', true,  'TBD', 'TBD', 0, 0, 'scheduled',NULL,  'Esports Arena Lab 1', 'Grand Final (Bracket Reset)', 8, 1, 11, NULL, NULL, NULL, NULL, '2026-11-19T17:00:00', 'Carlos Mendez', 'Lee Park')
ON CONFLICT (id) DO UPDATE SET
  team_a = EXCLUDED.team_a, team_b = EXCLUDED.team_b,
  score_a = EXCLUDED.score_a, score_b = EXCLUDED.score_b,
  status = EXCLUDED.status, winner = EXCLUDED.winner;

-- 6. ROUND ROBIN (Futsal s_futsal), GROUP STAGE (Badminton s3), SWISS (Chess s8), VOTING (Valorant s7), PREDICTION (DOTA 2 s6), COMBINED (Football s_football)
INSERT INTO matches (
  id, event_id, sport, division, format, stage, group_name, swiss_round,
  team_a, team_b, score_a, score_b, votes_a, votes_b, status, winner, venue,
  round, round_number, slot, match_number, scheduled_time, referee, scorekeeper
) VALUES
  -- Futsal Round Robin
  ('m-fut-rr1', 'ev-fut-rr4', 's_futsal', 'div15', 'round_robin', 'group', NULL, NULL, 'BAA', 'HTM', 4, 2, 0, 0, 'finished', 'BAA', 'Main Arena Court 1', 'Round Robin · Round 1', 1, 1, 1, '2026-11-11T09:00:00', 'Prof. Marcus Aurelio', 'Lee Park'),
  ('m-fut-rr2', 'ev-fut-rr4', 's_futsal', 'div15', 'round_robin', 'group', NULL, NULL, 'CSE', 'SHS', 3, 3, 0, 0, 'finished', NULL,  'Main Arena Court 1', 'Round Robin · Round 1', 1, 2, 2, '2026-11-11T10:30:00', 'Prof. Marcus Aurelio', 'Lee Park'),
  ('m-fut-rr3', 'ev-fut-rr4', 's_futsal', 'div15', 'round_robin', 'group', NULL, NULL, 'BAA', 'CSE', 2, 1, 0, 0, 'live',     NULL,  'Main Arena Court 1', 'Round Robin · Round 2', 2, 1, 3, '2026-11-12T09:00:00', 'Prof. Marcus Aurelio', 'Lee Park'),
  ('m-fut-rr4', 'ev-fut-rr4', 's_futsal', 'div15', 'round_robin', 'group', NULL, NULL, 'HTM', 'SHS', 0, 0, 0, 0, 'scheduled',NULL,  'Main Arena Court 1', 'Round Robin · Round 2', 2, 2, 4, '2026-11-12T10:30:00', 'Prof. Marcus Aurelio', 'Lee Park'),

  -- Badminton Group Stage (Group A & Group B)
  ('m-bad-a1', 'ev-bad-gs6', 's3', 'div5', 'group_stage', 'group', 'Group A', NULL, 'BAA', 'CSE',   2, 0, 0, 0, 'finished', 'BAA', 'Main Arena Court 2', 'Group A · Round 1', 1, 1, 1, '2026-11-13T09:00:00', 'Elena Rostova', 'Maria Santos'),
  ('m-bad-a2', 'ev-bad-gs6', 's3', 'div5', 'group_stage', 'group', 'Group A', NULL, 'BAA', 'SHS',   2, 1, 0, 0, 'finished', 'BAA', 'Main Arena Court 2', 'Group A · Round 2', 2, 1, 2, '2026-11-13T11:00:00', 'Elena Rostova', 'Maria Santos'),
  ('m-bad-b1', 'ev-bad-gs6', 's3', 'div5', 'group_stage', 'group', 'Group B', NULL, 'HTM', 'DPD',   2, 1, 0, 0, 'finished', 'HTM', 'Main Arena Court 2', 'Group B · Round 1', 1, 2, 3, '2026-11-13T13:00:00', 'Elena Rostova', 'Maria Santos'),
  ('m-bad-b2', 'ev-bad-gs6', 's3', 'div5', 'group_stage', 'group', 'Group B', NULL, 'DPD', 'BAA B', 1, 0, 0, 0, 'live',     NULL,  'Main Arena Court 2', 'Group B · Round 2', 2, 2, 4, '2026-11-14T09:00:00', 'Elena Rostova', 'Maria Santos'),

  -- Chess Swiss System
  ('m-ch-sw1', 'ev-ch-sw6', 's8', 'div10', 'swiss', 'group', NULL, 1, 'BAA', 'DPD',   1, 0, 0, 0, 'finished', 'BAA', 'Student Center Hall', 'Swiss · Round 1', 1, 1, 1, '2026-11-14T09:00:00', 'Prof. Marcus Aurelio', 'Sam Chen'),
  ('m-ch-sw2', 'ev-ch-sw6', 's8', 'div10', 'swiss', 'group', NULL, 1, 'HTM', 'SHS',   1, 0, 0, 0, 'finished', 'HTM', 'Student Center Hall', 'Swiss · Round 1', 1, 2, 2, '2026-11-14T10:30:00', 'Prof. Marcus Aurelio', 'Sam Chen'),
  ('m-ch-sw3', 'ev-ch-sw6', 's8', 'div10', 'swiss', 'group', NULL, 1, 'CSE', 'CSE B', 1, 0, 0, 0, 'finished', 'CSE', 'Student Center Hall', 'Swiss · Round 1', 1, 3, 3, '2026-11-14T12:00:00', 'Prof. Marcus Aurelio', 'Sam Chen'),
  ('m-ch-sw4', 'ev-ch-sw6', 's8', 'div10', 'swiss', 'group', NULL, 2, 'BAA', 'HTM',   0, 0, 0, 0, 'scheduled',NULL,  'Student Center Hall', 'Swiss · Round 2', 2, 1, 4, '2026-11-15T09:00:00', 'Prof. Marcus Aurelio', 'Sam Chen'),

  -- Valorant Voting Bracket
  ('m-val-1', 'ev-val-vote', 's7', 'div9', 'single_elimination', 'elimination', NULL, NULL, 'BAA', 'SHS', 0, 0, 42, 31, 'live', NULL, 'Esports Arena Lab 1', 'Round 1', 1, 1, 1, '2026-11-15T14:00:00', 'Carlos Mendez', 'Lee Park'),
  ('m-val-2', 'ev-val-vote', 's7', 'div9', 'single_elimination', 'elimination', NULL, NULL, 'HTM', 'CSE', 0, 0, 19, 27, 'live', NULL, 'Esports Arena Lab 1', 'Round 1', 1, 2, 2, '2026-11-15T16:00:00', 'Carlos Mendez', 'Lee Park'),

  -- DOTA 2 Prediction Bracket
  ('m-dota-1', 'ev-dota-pred', 's6', 'div8', 'single_elimination', 'elimination', NULL, NULL, 'BAA', 'DPD', 2, 0, 0, 0, 'finished', 'BAA', 'Esports Arena Lab 1', 'Round 1', 1, 1, 1, '2026-11-15T10:00:00', 'Carlos Mendez', 'Lee Park'),
  ('m-dota-2', 'ev-dota-pred', 's6', 'div8', 'single_elimination', 'elimination', NULL, NULL, 'HTM', 'CSE', 0, 0, 0, 0, 'scheduled',NULL,  'Esports Arena Lab 1', 'Round 1', 1, 2, 2, '2026-11-16T10:00:00', 'Carlos Mendez', 'Lee Park'),

  -- Football Combined Round Robin -> Elimination
  ('m-fb-1', 'ev-fb-comb', 's_football', 'div11', 'combined_rr_elim', 'group', NULL, NULL, 'BAA', 'HTM', 2, 1, 0, 0, 'finished', 'BAA', 'Main Sports Field', 'Round Robin · Match 1', 1, 1, 1, '2026-11-10T15:00:00', 'Prof. Marcus Aurelio', 'Sam Chen'),
  ('m-fb-2', 'ev-fb-comb', 's_football', 'div11', 'combined_rr_elim', 'group', NULL, NULL, 'CSE', 'DPD', 1, 0, 0, 0, 'finished', 'CSE', 'Main Sports Field', 'Round Robin · Match 2', 1, 2, 2, '2026-11-11T15:00:00', 'Prof. Marcus Aurelio', 'Sam Chen')
ON CONFLICT (id) DO UPDATE SET
  team_a = EXCLUDED.team_a, team_b = EXCLUDED.team_b,
  score_a = EXCLUDED.score_a, score_b = EXCLUDED.score_b,
  votes_a = EXCLUDED.votes_a, votes_b = EXCLUDED.votes_b,
  status = EXCLUDED.status, winner = EXCLUDED.winner;

-- 7. TABLE TENNIS LADDER STANDINGS & CHALLENGE HISTORY
INSERT INTO ladder_entries (id, event_id, sport, team_id, team_name, rank, wins, losses) VALUES
  ('lad-s4-1', 'ev-tt-lad5', 's4', 't-s4-d1', 'BAA', 1, 3, 0),
  ('lad-s4-2', 'ev-tt-lad5', 's4', 't-s4-d2', 'HTM', 2, 2, 1),
  ('lad-s4-3', 'ev-tt-lad5', 's4', 't-s4-d3', 'CSE', 3, 2, 2),
  ('lad-s4-4', 'ev-tt-lad5', 's4', 't-s4-d4', 'DPD', 4, 1, 2),
  ('lad-s4-5', 'ev-tt-lad5', 's4', 't-s4-d5', 'SHS', 5, 0, 3)
ON CONFLICT (id) DO UPDATE SET rank = EXCLUDED.rank, wins = EXCLUDED.wins, losses = EXCLUDED.losses;

INSERT INTO ladder_challenges (id, event_id, sport, challenger_team, defender_team, challenger_rank, defender_rank, winner_team, status, completed_at) VALUES
  ('lch-s4-1', 'ev-tt-lad5', 's4', 'CSE', 'HTM', 3, 2, 'HTM', 'completed', NOW() - INTERVAL '1 day'),
  ('lch-s4-2', 'ev-tt-lad5', 's4', 'DPD', 'CSE', 4, 3, NULL,  'pending',   NULL)
ON CONFLICT (id) DO UPDATE SET status = EXCLUDED.status, winner_team = EXCLUDED.winner_team;

-- 8. DOTA 2 PREDICTION SUBMISSIONS
INSERT INTO bracket_predictions (id, event_id, sport, match_id, predictor_name, predictor_email, predicted_winner, device_id) VALUES
  ('pred-1', 'ev-dota-pred', 's6', 'm-dota-1', 'Demo Director', 'demo.director@asiancollege.edu.ph', 'BAA', 'seed-dev-1'),
  ('pred-2', 'ev-dota-pred', 's6', 'm-dota-1', 'Maria Santos',  'm.santos@asiancollege.edu.ph',      'BAA', 'seed-dev-2')
ON CONFLICT (id) DO NOTHING;

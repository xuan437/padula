-- ============================================================================
-- PADULA 2026 — REGISTER ALL DEPARTMENT TEAMS IN BASKETBALL (sport = 's1')
-- Ensures all 5 departments (BAA, HTM, CSE, DPD, SHS) are registered
-- as active Basketball teams using department names only.
-- ============================================================================

INSERT INTO departments (id, name, short_name, color) VALUES
  ('d1', 'Business Administration & Accountancy', 'BAA', '#eab308'),
  ('d2', 'Hotel & Tourism Management',            'HTM', '#0284c7'),
  ('d3', 'Computer Studies & Engineering',        'CSE', '#9333ea'),
  ('d4', 'Diploma Programs Department',           'DPD', '#059669'),
  ('d5', 'Senior High School Department',         'SHS', '#0284c7')
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  short_name = EXCLUDED.short_name,
  color = EXCLUDED.color;

INSERT INTO teams (id, name, sport, department, division, coach, seed, color, players, is_active) VALUES
  ('t-s1-d1', 'BAA', 's1', 'd1', 'div1', 'Coach Rivera',    1, '#eab308', '[]'::jsonb, true),
  ('t-s1-d2', 'HTM', 's1', 'd2', 'div1', 'Coach Alvarez',   2, '#0284c7', '[]'::jsonb, true),
  ('t-s1-d3', 'CSE', 's1', 'd3', 'div1', 'Coach Henderson', 3, '#9333ea', '[]'::jsonb, true),
  ('t-s1-d4', 'DPD', 's1', 'd4', 'div1', 'Coach Morales',   4, '#059669', '[]'::jsonb, true),
  ('t-s1-d5', 'SHS', 's1', 'd5', 'div1', 'Coach Santos',    5, '#0284c7', '[]'::jsonb, true)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  sport = EXCLUDED.sport,
  department = EXCLUDED.department,
  division = EXCLUDED.division,
  coach = EXCLUDED.coach,
  seed = EXCLUDED.seed,
  color = EXCLUDED.color,
  is_active = EXCLUDED.is_active;

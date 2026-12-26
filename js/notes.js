// Reads a note in plain English with simple rules. No AI and nothing sent anywhere, so it also says what it could not use.
const N = { one: 1, two: 2, three: 3, four: 4, five: 5, a: 1, an: 1, single: 1, '1': 1, '2': 2, '3': 3, '4': 4, '5': 5 }, W = '(one|two|three|four|five|single|an?|\\d+)';
export function readNote(text) {
  const set = {}, got = [], left = []; let theme = null;
  for (const raw of text.split(/[.;,\n!?]|\band\b|\bbut\b|\bwith\b/i)) {
    const s = raw.trim().toLowerCase(); if (s.length < 2) continue; let hit = false; const yes = (o, t) => { Object.assign(set, o); if (!got.includes(t)) got.push(t); hit = true; }; let m; const no = /\b(no|not|without|don.?t)\b/.test(s);
    if ((m = s.match(/(\d+(?:\.\d+)?)\s*(m|meters?|metres?|ft|feet|')?\s*(?:x|by|×)\s*(\d+(?:\.\d+)?)\s*(m|meters?|metres?|ft|feet|')?/))) { const k = /ft|feet|'/.test((m[2] ?? '') + (m[4] ?? '')) ? .3048 : 1, w = Math.round(m[1] * k * 2) / 2, d = Math.round(m[3] * k * 2) / 2; yes({ width: w, depth: d }, `plot ${w} × ${d} m`); }
    if ((m = s.match(new RegExp(`\\b${W}[ -]*(?:big |small )?(?:bed ?rooms?|beds?|br)\\b`))) && N[m[1]]) { const n = Math.min(4, Math.max(2, N[m[1]])); yes({ beds: n }, `${n} bedrooms`); if (n !== N[m[1]]) left.push(`${N[m[1]]} bedrooms (this version makes 2 to 4)`); }
    if ((m = s.match(new RegExp(`\\b${W}[ -]*(?:full |big |small )?(?:bath ?rooms?|baths?|toilets?|cr)\\b`))) && N[m[1]]) { const n = Math.min(3, N[m[1]]); yes({ baths: n }, `${n} bath${n > 1 ? 's' : ''}`); }
    if (/(two|2|double)[ -]*(floors?|stor(e?y|ies|eys)|levels?)|upstairs/.test(s) && !no) yes({ floors: 2 }, 'two floors'); else if (/(one|1|single)[ -]*(floors?|stor(e?y|ies|eys)|levels?)|bungalow|no stairs/.test(s) || no && /stairs/.test(s)) yes({ floors: 1 }, 'one floor');
    if (/\b(parents?|mom|mum|dad|mother|father|grand\w*|in-?laws?|elderly|lola|lolo|senior)\b/.test(s) && !no) yes({ parents: true }, 'a parents’ room downstairs');
    if (/\b(office|study|work(ing)? (from|at) home|home ?office)\b/.test(s)) yes({ office: !no }, no ? 'no office' : 'an office');
    if (/kitchen|cook/.test(s)) { if (/clos|separate|smell|dirty/.test(s)) yes({ closedKitchen: true }, 'a closed kitchen'); else if (/open/.test(s)) yes({ closedKitchen: false }, 'an open kitchen'); if (/big|large|huge|love|spacious|wide/.test(s)) yes({ bigKitchen: true }, 'a big kitchen'); if (!hit) hit = true; }
    if (/\b(car|cars|garage|carport|parking|suv|truck)\b/.test(s)) { yes({ car: !no }, no ? 'no carport' : 'a carport'); if (/(two|2|three|3) cars/.test(s)) left.push('room for more than one car'); }
    if (/modern|minimal|flat roof/.test(s)) { theme = 'modern'; yes({}, 'Modern look'); } else if (/farm|barn|country/.test(s)) { theme = 'farm'; yes({}, 'Farmhouse look'); } else if (/mediterranean|spanish|clay|tuscan|tiled? roof/.test(s)) { theme = 'sunny'; yes({}, 'Mediterranean look'); }
    if (/\b(cozy|compact|tiny|small house|small home|cheap|budget)\b/.test(s)) yes({ size: .88 }, 'smaller rooms'); else if (/\b(spacious|roomy|big rooms|large rooms|big house)\b/.test(s) && !/kitchen/.test(s)) yes({ size: 1.18 }, 'larger rooms');
    if (!hit && !/^(us|me|we|i|it|a|the|please|also|thanks?|hi|hello|my|family|house|home|i want|we want|we need|i need|\s)+$/.test(s)) left.push(raw.trim());
  }
  return { set, theme, got, left };
}

// Run this after adding prompts to prompts.json. The database only has to know that each
// prompt exists (for parties and for counting wrong answers), so one answer each is enough.
//   node supabase/seed.js > supabase/seed.sql
// then paste seed.sql into the SQL Editor on supabase.com. Existing counts are kept.
import { readFileSync } from 'node:fs';
import { loadPrompts } from '../rules.js';

const { prompts } = loadPrompts(JSON.parse(readFileSync(new URL('../prompts.json', import.meta.url))));
const quote = (text) => `'${text.replaceAll("'", "''")}'`;
const rows = prompts.map((p) => `(${quote(p.id)}, ${quote(p.answers[0].name)})`);
console.log(`insert into public.answer_counts (prompt_id, answer) values\n${rows.join(',\n')}\non conflict do nothing;`);

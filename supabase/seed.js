// Run this after adding prompts or answers to prompts.json:
//   node supabase/seed.js > supabase/seed.sql
// then paste seed.sql into the SQL Editor on supabase.com. Existing counts are kept.
import { readFileSync } from 'node:fs';
import { loadPrompts } from '../rules.js';

const { prompts } = loadPrompts(JSON.parse(readFileSync(new URL('../prompts.json', import.meta.url))));
const quote = (text) => `'${text.replaceAll("'", "''")}'`;
const rows = prompts.flatMap((p) => p.answers.map((a) => `(${quote(p.id)}, ${quote(a.name)})`));
console.log(`insert into public.answer_counts (prompt_id, answer) values\n${rows.join(',\n')}\non conflict do nothing;`);

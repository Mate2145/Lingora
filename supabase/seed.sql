insert into languages (code, name)
values
  ('sr', 'Serbian'),
  ('hu', 'Hungarian')
on conflict (code) do nothing;

insert into language_pairs (source_language_id, target_language_id)
select src.id, dst.id
from languages src
join languages dst on src.code = 'sr' and dst.code = 'hu'
on conflict (source_language_id, target_language_id) do nothing;

insert into language_pairs (source_language_id, target_language_id)
select src.id, dst.id
from languages src
join languages dst on src.code = 'hu' and dst.code = 'sr'
on conflict (source_language_id, target_language_id) do nothing;

insert into vocab_items (language_id, lemma, pos, frequency_rank)
select l.id, v.lemma, v.pos, v.frequency_rank
from languages l
join (
  values
    ('sr', 'kuca', 'noun', 50),
    ('sr', 'voda', 'noun', 70),
    ('sr', 'hleb', 'noun', 90),
    ('sr', 'sunce', 'noun', 120),
    ('sr', 'auto', 'noun', 140),
    ('sr', 'voz', 'noun', 200),
    ('hu', 'haz', 'noun', 50),
    ('hu', 'viz', 'noun', 70),
    ('hu', 'kenyer', 'noun', 90),
    ('hu', 'nap', 'noun', 120),
    ('hu', 'auto', 'noun', 140),
    ('hu', 'vonat', 'noun', 200)
) as v(lang_code, lemma, pos, frequency_rank)
on l.code = v.lang_code
on conflict (language_id, lemma) do update
set
  pos = excluded.pos,
  frequency_rank = excluded.frequency_rank;

insert into lessons (pair_id, unit, title, order_index)
select lp.id, 1, 'Everyday Basics', 1
from language_pairs lp
join languages src on lp.source_language_id = src.id
join languages dst on lp.target_language_id = dst.id
where src.code = 'sr' and dst.code = 'hu'
on conflict do nothing;

insert into lesson_words (lesson_id, vocab_id, weight)
select l.id, v.id, 1
from lessons l
join language_pairs lp on l.pair_id = lp.id
join languages src on lp.source_language_id = src.id
join languages dst on lp.target_language_id = dst.id
join vocab_items v on v.language_id = src.id and v.lemma in ('kuca', 'voda', 'hleb', 'sunce', 'auto', 'voz')
where src.code = 'sr' and dst.code = 'hu' and l.title = 'Everyday Basics'
on conflict (lesson_id, vocab_id) do update
set weight = excluded.weight;

insert into translations (source_vocab_id, target_vocab_id, pair_id, quality_status)
select src_vocab.id, dst_vocab.id, lp.id, 'approved'
from language_pairs lp
join languages src_lang on lp.source_language_id = src_lang.id
join languages dst_lang on lp.target_language_id = dst_lang.id
join (
  values
    ('kuca', 'haz'),
    ('voda', 'viz'),
    ('hleb', 'kenyer'),
    ('sunce', 'nap'),
    ('auto', 'auto'),
    ('voz', 'vonat')
) as t(source_lemma, target_lemma)
on true
join vocab_items src_vocab on src_vocab.language_id = src_lang.id and src_vocab.lemma = t.source_lemma
join vocab_items dst_vocab on dst_vocab.language_id = dst_lang.id and dst_vocab.lemma = t.target_lemma
where src_lang.code = 'sr' and dst_lang.code = 'hu'
  and not exists (
    select 1
    from translations existing
    where existing.source_vocab_id = src_vocab.id
      and existing.target_vocab_id = dst_vocab.id
      and existing.pair_id = lp.id
  );

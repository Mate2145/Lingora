-- Content quality audit helpers for Lingora

-- 1) Lesson word counts and size status
select
  l.id,
  l.unit,
  l.title,
  count(lw.vocab_id) as word_count,
  case
    when count(lw.vocab_id) = 0 then 'empty'
    when count(lw.vocab_id) < 10 then 'small'
    when count(lw.vocab_id) > 25 then 'large'
    else 'balanced'
  end as status
from lessons l
left join lesson_words lw on lw.lesson_id = l.id
group by l.id, l.unit, l.title
order by l.order_index;

-- 2) Lesson words missing translations
select v.id, v.lemma
from lesson_words lw
join vocab_items v on v.id = lw.vocab_id
left join translations t on t.source_vocab_id = v.id
where t.id is null
group by v.id, v.lemma
order by v.lemma;

-- 3) Lesson words missing examples
select v.id, v.lemma
from lesson_words lw
join vocab_items v on v.id = lw.vocab_id
left join example_sentences e on e.vocab_id = v.id
where e.id is null
group by v.id, v.lemma
order by v.lemma;

-- 4) Source words with duplicate translation mappings
select v.id, v.lemma, count(*) as translation_count
from translations t
join vocab_items v on v.id = t.source_vocab_id
group by v.id, v.lemma
having count(*) > 1
order by translation_count desc, v.lemma;

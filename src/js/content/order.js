// Lesson order and ids: ORDER (topic ids as CATS lists them) and ALL (every lesson, in order).
const ORDER = CATS.flatMap((c) =>
  c.topics.map((t) => {
    TOPICS[t].cat = c;
    return t;
  }),
);
ORDER.forEach((t) =>
  TOPICS[t].lessons.forEach((l, i) => {
    l.id = t + '-' + i;
    l.topic = t;
    l.i = i;
  }),
);
const ALL = ORDER.flatMap((t) => TOPICS[t].lessons);

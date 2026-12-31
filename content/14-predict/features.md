---
title: "Features: the same fact at school and on the street"
key: Features
lead: "A model asks for facts about a kitchen, a customer, a street. They must be there within milliseconds when it answers, and they must be exactly the facts it learned from. That is harder than the model itself."
hook: "At school 5 meant kilometres. On the street 5 means miles. Nobody told Maybe, nothing crashed, and every answer is a little wrong."
links: "training-data: leakage is what happens when this lesson is ignored; choose-store: one half needs a store for scans and the other a store for keys; streams: how a value about the last hour is made; dry-kiss-yagni: one recipe in one place, here it saves the model; caching: every stored feature is a copy with an age; analytics-store: the home of the offline half"
terms: "feature = one fact a model gets as input; training-serving skew = the same feature is calculated differently in training and in use; feature store = a system that calculates features once and serves them to training and to live requests; offline store = the full history of all values, for training; online store = only the newest value for each key, for live requests; point-in-time join = taking for each past event the value that was known at that moment; freshness = the age of a value when it is used"
docs: "Rules of Machine Learning, Google | https://developers.google.com/machine-learning/guides/rules-of-ml; Meet Michelangelo, Uber, 2017 | https://www.uber.com/en-DE/blog/michelangelo-machine-learning-platform/; Point-in-time joins, Feast documentation | https://docs.feast.dev/getting-started/concepts/point-in-time-joins; Building a gigascale feature store with Redis, DoorDash, 2020 | https://careersatdoordash.com/?p=3058"
---
```scene alt="On the left, under a sign school, Maybe reads a card: distance 5 kilometres, and is happy. On the right, under a sign street, Maybe gets a card: distance 5 miles, and is dizzy. Gadbad sits between them and grins."
const g=fog(); sign(50,g,'school',{fill:'b',size:15,h:138}); sign(432,g,'street',{fill:'o',size:15,h:138}); maybe(92,g,{look:'r',mood:'happy',k:1.02,pose:'give'}); box(134,g-108,74,48,'distance\n5 km',{fill:'paper',size:14}); gadbad(240,g,{look:'r',mood:'grin',k:.95}); box(276,g-108,78,48,'distance\n5 miles',{fill:'paper',size:14}); maybe(388,g,{look:'l',mood:'dizzy',k:1.02}); path('M240 40V'+(g-88),{c:'soft',w:3,dash:1});
```

::: why
A model learns at night from tables with the history of a year. It answers at noon, in a few milliseconds, from whatever is at hand. These are two different programs, often in two languages, on two kinds of stores, written by two people. Yet each number must mean exactly the same in both. If it does not, there is no error message. A model takes any number, and gives an answer that is somewhat worse. So the real product here is not a table. It is a **promise**: same name, same recipe, and at every moment only what was known then.
:::

## Three kinds of facts | three kinds | from the request, slow ones, and those of the last minutes

For "how long will this order take?" the facts come from three places:

| Feature | Comes from | May be how old? | Made by |
| --- | --- | --- | --- |
| hour, basket, distance | the request itself | 0 | code in the service |
| kitchen's average, last 7 days | the history | a day | a job every night |
| kitchen's average, last hour | the stream of orders | a minute or two | [a stream job](@streams) |

Uber wrote in 2017 that the delivery-time model of its food service used these three kinds: facts of the request, the average preparation time of the last seven days, and that of the last hour. The slow one knows what is normal. The quick one knows that *today* the cook is alone.

## One recipe, two kitchens | skew | calculate once, or log what was used

**Training-serving skew** is the name for the scene above. Here is a small, real-looking one. The night job and the live service both calculate "average cooking time", and both programmers were careful.

```py run hl="if m is not None || 0 if m is None"
from statistics import mean

# None: the kitchen forgot to press "ready"
minutes_seen: list[int | None] = [20, 24, None, 22, None, 30]


def in_training(values: list[int | None]) -> float:
    return mean(m for m in values if m is not None)  # like SQL's avg()


def in_the_service(values: list[int | None]) -> float:
    return mean(0 if m is None else m for m in values)


print("the model learned with", in_training(minutes_seen))
print("the model is asked with", in_the_service(minutes_seen))
```

The model learned that 24 is normal. Now it hears 16 and believes that this kitchen is a rocket. Other favourites: UTC here and Indian time there, 7 days or 7 *working* days, rounding, a new unit, an empty text or null.

::: trade How do you keep both sides equal?
- Log at serving time | the service writes down the very values it used, and training reads them: no skew by construction | a new feature has no history, so you wait for weeks before you can train with it | the values are at hand anyway
- One definition, two outputs | a feature store (next section) or a shared library fills both sides from one recipe | one more system to run | several models share features
- Two programs and a test | nothing new to build | the test must run for ever, on real rows | a first model, one team
:::

Google's rules for machine learning recommend the first way as the best one, and tell to reuse code between the two sides wherever possible. In any case build the **comparison**: take 1,000 live requests a day, calculate their features again from the history, and count how many differ.

## A store with two halves | feature store | long history for learning, last value for answering

```arch alt="The feature store grows in four steps: a nightly job fills an offline store, the newest values are copied into an online store, a stream job adds fresh values to both, and the service reads by key in milliseconds while training reads the history."
step "Orders flow into a log and a warehouse. A nightly job calculates averages and keeps every day's value."
l: log "Order events" @0,1
n: cron "Night job" "7-day averages" @1,0
f: search "Offline store" "all values,\nwith their time" @2,0 {icon=blob}
l -> n
n -> f
step "Nobody can scan a warehouse during a request. The newest value for each kitchen goes into a fast key-value store."
o: cache "Online store" "newest value\nper kitchen" @2,2
f -> o "newest only" {from=b to=t}
step "A night is too old for the last hour. A stream job calculates it and writes to both halves."
s: worker "Stream job" "last-hour average" @1,1
l -> s
s -> o {from=r to=l}
s ~> f {from=r to=l}
step "Now both sides eat from the same pot: training from the history, the service by key."
t: cron "Training" @3,0
a: app "Order service" "50 facts in 5 ms" @3,2
f -> t "as of that time"
o -> a "by key"
```

This is the shape of the systems that Uber and later many others described. The two halves have opposite needs. The **offline** half scans billions of rows once a day: [columns on cheap disks](@analytics-store). The **online** half answers "everything about kitchen 7" in a millisecond or two: a [key-value store](@choose-store) in memory. It knows only *now*.

How much must it carry?

```py run
pages = 50_000  # menu pages a second at the peak, ten cities
kitchens = 200  # nearby kitchens to sort for each page
facts = 30  # features for each kitchen
bytes_each = 16

values = pages * kitchens * facts
print(f"{values / 1e6:,.0f} million values a second, one by one")
print(f"{pages * kitchens / 1e6:,.0f} million reads, one per kitchen")
stored = 20_000 * facts * bytes_each
print(f"but only {stored / 1e6:.1f} MB for all 20,000 kitchens")
```

So keep all facts about a kitchen in **one entry**. DoorDash did this in 2020: one Redis hash for each entity in place of one key for each value. In its benchmark the reads took over 40% less time, and with other changes the memory fell from 298 to 112 GB for a billion features. And read the last line again: ten megabytes. For kitchens, every server can hold all of it in its own memory and refresh it each minute. For 30 million customers the same sum gives 14 GB, and then the store earns its place.

## What did we know at 12:02? | point in time | for each old order, the last value known before it

To train, we need for each old order the average **as it was then**. A normal join takes today's value. That is [leakage](@training-data). The right one looks for the newest value that is not younger than the order: a **point-in-time join**, also called *as-of join*.

```sql run hl="known_at <= o.placed_at"
CREATE TABLE orders (id int, kitchen int, placed_at timestamp);
CREATE TABLE prep_avg (kitchen int, known_at timestamp, minutes int);
INSERT INTO orders VALUES
  (1, 7, '2026-03-02 12:02'), (2, 7, '2026-03-04 12:30'),
  (3, 7, '2026-03-05 12:10'), (4, 9, '2026-03-05 12:15');
INSERT INTO prep_avg VALUES
  (7, '2026-03-02 02:00', 18), (7, '2026-03-04 02:00', 21),
  (7, '2026-03-05 14:00', 35);  -- the job was late that day

SELECT o.id, o.placed_at, right_one.minutes AS known_then,
       (SELECT minutes FROM prep_avg p WHERE p.kitchen = o.kitchen
        ORDER BY known_at DESC LIMIT 1) AS from_the_future
FROM orders o
LEFT JOIN LATERAL (
  SELECT minutes FROM prep_avg p
  WHERE p.kitchen = o.kitchen AND p.known_at <= o.placed_at
  ORDER BY known_at DESC LIMIT 1
) AS right_one ON true
ORDER BY o.id;
```

Look at order 3. The value for 5 March was ready only at 14:00, because the night job was late. At 12:10 the service still used 21, so training must use 21 too. That is why each value carries the time at which it was **available**, and not only the day it speaks about. Order 4 has nothing: a new kitchen. The model must meet such gaps in training, or it will be helpless on the street. Feast, an open-source feature store, also has a limit called `ttl`: a value older than that is treated as missing.

::: predict Your table keeps only the newest average for each kitchen, overwritten every night. You want to train on last year. What can you do?
---
Nothing with that table: the past is gone. You can calculate old averages again from the raw orders, if you still have them, and must take care to use only orders finished before each moment. Or you begin today to *append* values in place of overwriting, and wait. This is why teams store the history of features long before they need it. It is cheap, and time is the one thing you cannot buy later.
:::

## How old may a value be? | freshness | fresher costs more; measure what age does to the error

::: trade Where is the feature calculated?
- Every night | cheap, simple to repeat | up to a day old, and useless for a kitchen in trouble | habits, long averages
- In a stream | seconds old | a job that never sleeps, late events, state to restore | the last hour, counts of the last minutes
- During the request | exactly now | each millisecond is in the customer's way | distance, hour, basket
:::

Do not pay for freshness by feeling. Take the history, make the value artificially older (one minute, ten, an hour, a day), and measure the error each time. Often the curve is flat for hours and you save yourself a stream. For counts like "payments with this card in the last five minutes" it is steep from the first minute, and [fraud](@a-fraud) lives from exactly those.

::: gadbad The clock that stopped at one
Gadbad stops the stream job at 13:00. The online store still answers, quickly and politely. What does the model see at 16:00, which alarm rings, and who notices?
---
It sees the last-hour average of 13:00: 34 minutes, the lunch rush. A perfectly normal number, three hours old. No alarm rings, because nothing is missing and nothing is slow. The kitchens are quiet by now, and all promised times are far too long. Some customers do not order.

So every value travels with its **timestamp**, and the reader checks the age. Too old: use the 7-day value, or "missing", as in training. And watch the *age* of each feature as you watch the errors of a service. A cache has the same weakness, and there you [wrote a last day](@caching) on each copy.
:::

::: bhola A shop full of features
"A salesman showed me a feature store with ten thousand features. We have one model and six features. Buy?" What do you answer?
---
Not yet. With one model, a table in PostgreSQL that is only ever appended to, a view with the newest row for each kitchen, and a log of the used values give the same three promises: history, quick reading, no skew. A feature store pays when several teams use the same facts, or when stream features must fill both halves. The part to begin with **today** is the log of used values, because its history grows only from the day you start.
:::

::: draw Sort them into the halves
The delivery-time model wants: distance, rain in the last 10 minutes, the kitchen's average of 7 days, orders now waiting in the kitchen, the customer's floor. Draw where each one is calculated and from where the service takes it. Which one is the hardest to have for *training*?
---
```arch alt="The service takes distance from the request, rain and waiting orders from the online store filled by streams, the seven day average filled by a night job, and the floor from the customer's address. Everything it used goes into a log for training."
r: client "Request" "distance, floor" @0,1
w: ext "Weather" "rain, 10 min" @0,0
k: worker "Stream job" "orders waiting now" @1,0
n: cron "Night job" "7-day average" @2,0
o: cache "Online store" @1.5,1
a: app "Order service" @1.5,2
g: log "Used features" "for training" @3,2
w -> k
k -> o
n -> o
r -> a {from=b to=l}
o -> a
a ~> g "exactly these"
```
**Orders waiting now** is the hardest. It is a state that lasts for seconds, and no order table keeps it. You can rebuild it from [the event log](@event-logs), with care. Far simpler is the log on the right: what the service used is written down once, and later it is the training row.
:::

::: quiz The model was excellent in the test and is mediocre on the street. No code has crashed. What do you check first?
- [ ] Whether a larger model would help
- [x] Whether the same request gives the same feature values in both worlds
- [ ] Whether the servers are too slow
---
Take live requests, calculate their features with the training code, and compare number by number. Google's rules say that a gap between the test on next-day data and live data probably points to an engineering error. It is a bug, not bad luck.
:::

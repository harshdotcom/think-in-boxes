---
title: "Training data: what may it learn from?"
key: Training data
lead: "A model is a summary of its examples. If the examples hold tomorrow's news, are missing the hard cases, or were written by the model itself, everything after them is wrong, and the test says it is excellent."
hook: "With tomorrow's newspaper everybody is a prophet. In the exam Maybe gets every question right. On Monday there is no such newspaper."
links: "ml-metrics: a mark is only as honest as the data it was measured on; features: how to ask what we knew at that moment; clocks: event time and arrival time are two times; event-logs: the past can only be learned from if nobody has overwritten it; drift: what to do when the examples grow old; d-metrics: the same care for time in another system"
terms: "training set = examples the model learns from; test set = examples it never saw, used once to judge it; leakage = information in training that will not be there when the model is used; label delay = the time until the truth is known; class imbalance = one outcome is far rarer than the other; downsampling = keeping only a part of the common cases; feedback loop = the model's own decisions shape the data it learns from next; exploration = showing something at random now and then in order to learn"
docs: "Leakage and the reproducibility crisis in machine-learning-based science, 2023 | https://pmc.ncbi.nlm.nih.gov/articles/PMC10499856; Class-imbalanced datasets, Google Machine Learning Crash Course | https://developers.google.com/machine-learning/crash-course/overfitting/imbalanced-datasets; Practical Lessons from Predicting Clicks on Ads at Facebook, 2014 | https://scispace.com/pdf/practical-lessons-from-predicting-clicks-on-ads-at-facebook-3v0cxs9foz.pdf; Pervasive Label Errors in Test Sets, 2021 | https://arxiv.org/abs/2103.14749"
---
```scene alt="Gadbad pushes a newspaper with the headline tomorrow to Maybe, who sits at an exam desk and beams. A sign says 100 percent. Juhi looks at it with doubt."
const g=fog(); gadbad(58,g,{look:'r',mood:'grin',pose:'give'}); box(96,g-104,92,58,'TOMORROW',{fill:'paper',size:15,r:2}); line(106,g-60,178,g-60,{c:'soft',w:3}); line(106,g-53,160,g-53,{c:'soft',w:3}); maybe(238,g,{look:'l',mood:'proud',k:1.05,up:36}); table(178,g,122,{h:34}); sign(340,g,'100%',{fill:'g',size:21,h:92}); juhi(424,g,{look:'l',mood:'doubt',pose:'think'});
```

::: why
A normal program contains what somebody understood. A model contains what was **in the examples**, whatever that is. It cannot know which column was filled in afterwards, that a rainy week is not every week, or that nobody ever clicked on dish 9 because nobody ever saw it. It takes the shortest way to a good mark. If the examples offer a short cut that does not exist in real life, it takes the short cut. So the work is to make the table of examples look exactly like the moment in which the model will be asked.
:::

## Somebody has to know the answer | labels | from outcomes, from clicks, from people, from rules

::: trade Where do the labels come from?
- Outcomes | true, free, and as many as you have orders | they come late: a chargeback for fraud can take weeks | the world tells you the answer by itself
- What people do (clicks, orders, skips) | millions a day | shows what was *offered*, and where on the page | ranking
- People who label | also for things nobody records, like a dirty box | slow, dear, and two people disagree | photos, texts, and to check the other three
- Rules or another model | a million labels tonight | the new model learns the old one's mistakes too | a start, then correct with people
:::

Labels are wrong more often than one thinks. Researchers looked again at ten famous test sets in 2021 and estimate that on average at least 3.3% of the labels are wrong. So let two people label the same 200 cases before you let one label 20,000. If they agree in only 85% of the cases, a model that scores 95% against such labels should make you suspicious, and usually the *instructions* need work: is a drop of sauce on the lid "dirty"?

And wait until the truth is **ripe**. If refunds may be asked for within seven days, the orders of yesterday all look perfect. Take only examples older than the **label delay**.

## News from tomorrow | leakage | did this value exist when we had to answer?

**Leakage** means that the training data holds something which will not be there in real use. It is a very common reason for a model that shines in the test and fails on Monday. Which of these columns may a model use that predicts, *when the order is placed*, whether it will be late?

```cells alt="A table of columns with the moment each was written. Kitchen, hour and distance at 12:02, allowed. Rider waited at 12:25, refund on Friday, average of the whole year in December, not allowed."
kitchen, dish, hour | 12:02 {w=2} | yes {g} {w=1}
distance in km | 12:02 {w=2} | yes {g} {w=1}
rider waited 7 min | 12:25 {w=2} | no {r} {w=1}
refund ₹100 | on Friday {w=2} | no {r} {w=1}
kitchen's average of this year | 31 December {w=2} | no {r} {w=1}
> when it was written, and may the model have it at 12:02? The last one is the sly one.
```

`refund` is the crudest: it exists *because* the order was late. The yearly average looks innocent and still contains the answers of the test months. A review of 17 scientific fields (2023) found leakage named as a problem in work that touches 294 published papers. In the authors' own example, the prediction of civil wars, the clever models lost their lead over the simple one as soon as the leaks were closed.

::: trap Too good to be true
When a first model reaches 99%, do not celebrate. Search. Look at the one or two columns the model relies on most, and ask for each: *at which second was this value written?* A column without an answer stays out. Tables that are **overwritten** (current address, current rating) are dangerous for this reason: they show today, not the day of the order.
:::

## Learn from before, test on after | time split | cut by time, and keep one person on one side

The usual advice is to shuffle and put 20% aside. For things that happen in time, this is a leak of its own. Orders of the same day share the same rain. If half the day is in the training, the model already knows how bad the day was.

```py run hl="shuffled = || by_time ="
import random
from collections import defaultdict
from statistics import mean

rng = random.Random(5)
orders = []  # (day, minutes)
for day in range(60):
    rain_or_strike = rng.gauss(0, 7)  # hits everybody on this day
    for _ in range(100):
        orders.append((day, 35 + rain_or_strike + rng.gauss(0, 4)))


def test(train: list, unseen: list) -> float:
    groups = defaultdict(list)
    for day, minutes in train:
        groups[day].append(minutes)
    usual = mean(minutes for _, minutes in train)
    table = {day: mean(values) for day, values in groups.items()}
    return mean(abs(table.get(d, usual) - m) for d, m in unseen)


cut = int(len(orders) * 0.8)
by_time = test(orders[:cut], orders[cut:])
mixed = orders.copy()
rng.shuffle(mixed)
shuffled = test(mixed[:cut], mixed[cut:])
print(f"shuffled:      off by {shuffled:.1f} minutes")
print(f"split by time: off by {by_time:.1f} minutes")
```

The same "model", and the second number is the one that Monday will show. Real teams roll the cut forward several times, and leave a **gap** as long as the label delay:

```time unit=day max=100 alt="Three rounds. In each the training is a long bar, then a gap, then a short test bar, and each round starts its test later." cap="Rolling tests. Each round knows only what one knew on its last training day."
"Round 1" 0..50 "learn" g
50..57 "gap" v
57..67 "test" y
"Round 2" 0..64 "learn" g
64..71 "gap" v
71..81 "test" y
"Round 3" 0..78 "learn" g
78..85 "gap" v
85..95 "test" y
```

The same care for **persons**: if a model must work for kitchens it has never seen, then no kitchen may appear on both sides. And look at the test set *once*, at the end. For choosing between twenty versions you use a third part, the **validation set**. Whoever chooses with the test set has trained on it.

## The rare case | imbalance | keep all rare ones, thin out the rest, then correct the score

One order in 500 is a fraud. A table of a million rows then has 2,000 interesting ones and 998,000 that say the same. So keep all the rare ones and only a part of the others. This is **downsampling**. Training becomes cheaper, and the model sees enough of the rare kind. But now it lives in a world in which fraud is common, and its scores are far too high. Correct them, with the share `w` of common cases that you kept:

```py run type hl="return p /"
import random

rng = random.Random(2)
KEPT = 0.02  # we keep 2% of the good orders


def corrected(p: float, w: float) -> float:
    return p / (p + (1 - p) / w)


for name, truth in (("usual kitchens", 0.002), ("new accounts", 0.03)):
    bad = sum(rng.random() < truth for _ in range(1_000_000))
    good = 1_000_000 - bad
    kept = sum(rng.random() < KEPT for _ in range(good))
    learned = bad / (bad + kept)  # all a model can learn here
    print(
        f"{name:15} truth {truth:.1%}, learned {learned:.1%},"
        f" corrected {corrected(learned, KEPT):.1%}"
    )
```

Facebook describes this in its paper on ad clicks (2014), formula included, and found its best results when keeping 2.5% of the examples without a click. Another way to the same goal: give each kept common case the weight `1 / w` in training, so that one row speaks for fifty. Then the scores need no correction. Never thin out the **test** set: it must look like the world.

## The model writes its own textbook | feedback loop | what was not shown cannot be clicked

```arch alt="A circle: the model chooses five dishes, the customer sees only these, clicks go into the log, the log trains the model. A red note beside it: 195 dishes got no click, are they bad or never seen?"
m: model "Model" "picks 5 of 200" @0,0
u: client "Customer" "sees only these 5" @2,0
l: log "Log" "clicks and orders" @2,1.4
t: cron "Training" @0,1.4
n: note "195 dishes: no click.\nBad, or never seen?" @3.4,0.7 {c=r}
m -> u "shows"
u -> l "clicks"
l -> t
t -> m "learns"
```

Yesterday's model decides what is shown. What is shown decides what is clicked. What is clicked trains tomorrow's model. A good new dish that never gets a chance stays unknown for ever, and the data says it is unloved. Look how often it goes wrong:

```py run hl="explore"
import random

rng = random.Random(9)
TRUE = [0.10, 0.11, 0.12, 0.13, 0.16]  # chance of an order; last is best


def finds_the_best(explore: float) -> bool:
    shown, sold = [20] * 5, [0] * 5
    for dish in range(5):  # a small start: 20 customers each
        sold[dish] = sum(rng.random() < TRUE[dish] for _ in range(20))
    for _ in range(3_000):
        rate = [s / n for s, n in zip(sold, shown)]
        dish = rate.index(max(rate))
        if rng.random() < explore:
            dish = rng.randrange(5)
        shown[dish] += 1
        sold[dish] += rng.random() < TRUE[dish]
    rate = [s / n for s, n in zip(sold, shown)]
    return rate.index(max(rate)) == 4


for explore in (0.0, 0.05, 0.2):
    good = sum(finds_the_best(explore) for _ in range(300)) / 300
    print(f"{explore:4.0%} by chance: best dish on top in {good:.0%} of runs")
```

A little chance, called **exploration**, costs some sales today and buys knowledge. The Google paper on technical debt gives the same two cures for such loops: some randomness, or a part of the traffic that the model does not touch. Write down for every row *why* it was shown, and at **which place**. Place 1 is clicked because it is place 1. In training the place goes in as a feature. When the model is asked, it gets the same place for everybody.

::: gadbad The model that made itself wrong
The late-order model works. Every order with a high score gets a second rider and arrives in time. After three months somebody trains it again on the new data. Now it says that rain and far-away kitchens are harmless. What happened?
---
The new table is full of rows like "rain, 7 km, high risk: **arrived in time**". True, but only *because* we helped. The model learned from the cured patients that the illness is harmless. If it goes live, nobody helps any more, and everything is late.

Write our own **action** into every row (`second_rider = yes`) and train on it, or on rows without help. And keep a small random group, say 2% of the risky orders, that gets no second rider. It costs something each day, and it is the only place where the truth can still be seen.
:::

::: bhola My nephew has time
"You need labels for photos? My nephew does ten thousand this week, for ice cream." What do you ask for before you say yes?
---
Written instructions with photos of the borderline cases. A second person who labels 5% of the same photos, without seeing the nephew's answer. A hundred photos whose label you already know, mixed in secretly. And not ten thousand photos of the largest kitchen, but a mix: all kitchens, evening light, cheap phones. The rare hard cases are worth more than the hundredth clean box. Ten thousand labels of the same easy kind teach what a hundred would have taught.
:::

::: draw The table to learn from
Draw the tables that lead to one training row for "will this order be late?". Mark for each part *when* it is written. Where do you keep what the model said on that day?
---
```er alt="Orders are placed at one time. Deliveries are written later and give the label. Predictions keep the features as they were, the score, the model version and the action."
table orders @1,0
id bigint PK
placed_at timestamptz
kitchen_id bigint
table predictions @0,0
order_id bigint FK
features jsonb
score real
model text
action text
table deliveries @2,0
order_id bigint FK
arrived_at timestamptz
recorded_at timestamptz
orders 1--0..* predictions "asked at 12:02"
orders 1--0..1 deliveries "known at 12:47"
```
The table on the left is the one that beginners forget. It keeps the features **as they were at 12:02**, the score, the version and what we did. The label comes from the right, later. A training row is a join of the two, only for orders whose truth is ripe. More about the features in the [next lesson](@features).
:::

::: quiz A model for refunds is right in 99% of the test. One column is `support_ticket_id`. What do you think?
- [ ] Great, support tickets are a strong signal
- [x] The ticket was opened after the trouble, so the model saw the answer
- [ ] 99% shows that the test set was too small
---
At the moment of the order there is no ticket. The column is a messenger from the future. Take it out, and measure again.
:::

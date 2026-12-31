---
title: "Drift: the world moves on, the model does not"
key: Drift
lead: "A model gets worse without anybody touching it. Nothing crashes, and the truth often arrives weeks later. Learn what you can watch today, when to train again, and why going back to the old version does not always help."
hook: "Maybe learned in May that everybody wants cold lassi. It has not changed at all since then. That is the problem."
links: "features: broken pipes look like drift, so check them first; observability: these are metrics and alarms like any others, for a box that never throws an error; serve-predictions: the registry and the alias make the way back quick; training-data: the label delay says how long you are blind; llm-evals: the same watching when the model writes; streams: where live features are counted"
terms: "data drift = the inputs change: other customers, other distances; concept drift = the same input now leads to another outcome; PSI = population stability index, one number for how far two distributions are apart; reference window = the data one compares with, usually from the training; performance estimation = guessing the quality from the model's own scores while the truth is missing; champion and challenger = the live model and the newly trained one that wants its place; rollback = returning to the version before"
docs: "Learning under Concept Drift: a review, 2018 | https://ar5iv.labs.arxiv.org/html/2004.05785; Drift detection on large datasets, Evidently, 2022 | https://evidentlyai.com/blog/data-drift-detection-large-datasets; Performance estimation, NannyML documentation | https://github.com/NannyML/nannyml/blob/v0.6.0/docs/how_it_works/performance_estimation.rst; Model accuracy through monitoring, DoorDash, 2021 | https://careersatdoordash.com/?p=4842"
---
```scene alt="It pours with rain. Maybe stands under a sign that says May, smiles and offers a glass of cold lassi. A customer under an umbrella looks at it with doubt. Juhi writes something down."
const g=fog(); for(let i=0;i<34;i++){ const x=14+(i*53)%462, y=12+(i*37)%190; line(x,y,x-5,y+17,{c:'b',w:2}); } sign(54,g,'MAY',{fill:'y',size:19,h:122}); maybe(140,g,{look:'r',mood:'happy',pose:'give',k:1.08,say:'Cold lassi?',sx:10}); path('M197 '+(g-76)+'H221L217 '+(g-44)+'H201Z',{c:'ink',fill:'paper'}); line(212,g-90,207,g-52,{c:'r',w:3}); person(290,g,{i:3,look:'l',mood:'doubt'}); path('M236 '+(g-128)+'Q290 '+(g-190)+' 344 '+(g-128)+'Z',{c:'ink',fill:'b'}); line(318,g-128,318,g-50,{c:'ink',w:4}); juhi(424,g,{look:'l',mood:'think',pose:'hold',hold:0}); paper(384,g-96,30,38,4);
```

::: why
Normal code stays right as long as its rule stays right. A model has no rule. It has a **picture of the past**, taken on the day of its training, and it answers as if today were that day. But customers move, kitchens change cooks, a bridge closes, thieves learn. The file is the same byte for byte, and its answers fit a little less each week. No exception is raised, since "31 minutes" is a perfectly valid answer. So somebody has to measure whether the picture still looks like the street.
:::

## Two ways to grow old | two kinds | other questions, or other answers to the same question

Our model learned: minutes = 12 + 4 for each km. Now two things can happen.

```chart x="distance in km" y="minutes" xmax=9 max=70 h=250 alt="A line for what was learned rises from 12. A steeper line for the world after the bridge closed. One mark at 2.5 km shows most orders then, another at 6.5 km shows most orders now." cap="Moving to the right is data drift. A new line is concept drift."
fn b 0..9: 12+4*x "learned"
fn r 0..9: 12+6*x "after the bridge closed"
at x 2.5 "most orders then" g
at x 6.5 "most orders now" y
```

**Data drift**: people now order from farther away. The questions changed, but the line is still true. The model may stay good, as long as it has seen such distances at all. If it never saw 7 km in training, nobody knows what it will say there.

**Concept drift**: the bridge is closed, and 3 km now take 30 minutes in place of 24. The *same question has a new answer*. Here the model is wrong, however well it knew the old city.

In formulas: the first changes P(x), the second P(y | x). Often both come together. And each comes at its own speed:

| Speed | At Dabba | What helps |
| --- | --- | --- |
| Sudden | the bridge closes on Monday | an alarm, a correction by hand, new data only |
| Slow | the city grows, traffic gets thicker | training again on a schedule |
| Coming back | monsoon, Diwali, exams | a feature for it, and data from last year |
| Against you | thieves notice what is blocked | train often, and never stop watching |

## What can you see today? | blind time | inputs now, scores now, hints soon, the truth late

The best measure is the plain one: compare the guess with what happened. For delivery times you have the truth after 45 minutes, so do that and be happy. For other models you wait:

```time unit=day max=60 alt="Inputs and scores can be checked from the first hour. Hints such as complaints come after one to seven days. The truth about fraud arrives between day 14 and day 60." cap="Fraud: how long are we blind? The days for complaints and chargebacks are assumptions."
"Inputs" 0..60 "each hour: do they look like in training?" b
"Scores" 0..60 "each hour: as many alarms as usual?" m
"Hints" 2..60 "complaints, calls to support" y
"Truth" 14..60 "chargebacks come in" g
```

So build the watching in this order:

1. **Is the pipe whole?** Share of empty values, age of each [feature](@features), counts for each hour. Most "drift" is a broken pipe.
2. **Do the scores look normal?** Average score, share above the threshold. This is one single number that reacts to many kinds of accident. If 2% of the payments were blocked for months and today it is 9%, somebody must look *now*.
3. **Do the inputs look like in training?** One number for each important feature.
4. **Was it right?** As soon as the truth is ripe, by city, kitchen size and hour, not only on average.

DoorDash wrote in 2021 that it calculates such statistics of inputs and outputs for all models on its platform, whether the model's owner asks for it or not. It should come with the platform, like the metrics of a server, and not be something that each team must remember to ask for.

## One number for "different" | PSI | how far is today's histogram from that of the training?

Cut the values of the training into ten equal parts. Then see what share of today's values falls into each. If nothing changed, each part gets 10%. **PSI** adds up the differences:

```py run type as=psi hl="(n - o) * log(n / o)"
import random
from bisect import bisect
from math import log


def psi(old: list[float], new: list[float], parts: int = 10) -> float:
    ranked = sorted(old)
    cuts = [ranked[len(old) * i // parts] for i in range(1, parts)]

    def shares(values: list[float]) -> list[float]:
        counts = [0] * parts
        for v in values:
            counts[bisect(cuts, v)] += 1
        return [max(c / len(values), 0.0001) for c in counts]

    return sum(
        (n - o) * log(n / o) for o, n in zip(shares(old), shares(new))
    )
```

```py run after=psi
rng = random.Random(8)


def distances(mean_km: float, count: int = 20_000) -> list[float]:
    return [rng.gammavariate(4, mean_km / 4) for _ in range(count)]


training = distances(3.0)
print(f"another normal day    {psi(training, distances(3.0)):.3f}")
print(f"3% farther away       {psi(training, distances(3.1)):.3f}")
print(f"a third farther away  {psi(training, distances(4.0)):.3f}")
metres = [km * 1000 for km in distances(3.0)]
print(f"somebody sends metres {psi(training, metres):.3f}")
```

A common rule of thumb: below 0.1 all is quiet, above 0.25 look at it today. It is a habit, not a law. Why not take a proper statistical test? Because with enough rows a test finds *every* difference. Evidently compared five methods in 2022: the Kolmogorov-Smirnov test rang for a change of 0.5% once there were 100,000 rows, while PSI stayed silent until about 10%. "Is there any difference?" is the wrong question. There always is. Ask "is it large enough to matter?".

::: trap Two hundred alarms each morning
A model with 200 features, each with its own alarm, rings every day, and after two weeks nobody reads it. A moved input is a **hint**, not damage. Wake people for damage: wrong predictions, far too many or too few alarms, empty features. Put the PSI numbers on the page that one opens *afterwards*, to find the cause.
:::

## Guessing the quality before the truth | estimation | the scores say how often they expect to be wrong

If a model says "80% late" and it is [calibrated](@ml-metrics), then it is wrong in 20% of such cases. So the scores alone tell how good the model *expects* to be today. Add them up, and you have an estimate without a single label. How far can one trust it? We let the world change in both ways:

```py run hl="expected = || truth ="
import random
from math import exp

rng = random.Random(12)


def late(km: float, slope: float) -> float:  # chance to be late
    return 1 / (1 + exp(-slope * (km - 6)))


worlds = {
    "as in training": (3.0, 1.2),
    "farther away (data drift)": (5.0, 1.2),
    "bridge closed (concept drift)": (3.0, 0.3),
}
print("world                          expected  true")
for name, (mean_km, slope) in worlds.items():
    expected = truth = 0.0
    for _ in range(50_000):
        km = rng.gammavariate(4, mean_km / 4)
        score = late(km, 1.2)  # the model never changes
        expected += max(score, 1 - score)
        was_late = rng.random() < late(km, slope)
        truth += (score >= 0.5) == was_late
    print(f"{name:30} {expected / 50_000:7.0%}  {truth / 50_000:4.0%}")
```

In the second world the questions got harder, nearer to the border, and the estimate notices it exactly. In the third the model believes in itself as before and is much worse. It cannot know, because what it believes is the very thing that broke. NannyML, an open-source tool that works this way, says the same in its manual. So for concept drift there is no way around **some true labels**: let people check 200 random cases a day, or let a few cases through in order to see what happens.

## Train again, but not blindly | retraining | the new one must beat the live one on the newest data

```arch alt="In three steps: a weekly job trains a challenger from fresh data and a gate compares it with the live champion; then data checks stand before the training; then the watcher can start the training and can move the alias back."
step "Every week a job trains a new model on the newest months. A gate lets it in only if it beats the live one on the last week, in total and in each city."
d: db "Past orders" "truth is ripe" @0,1
t: cron "Training" "weekly" @2,1
g: gate "Gate" "better on the\nlast week?" @3,1
l: model "Live" "the champion" @4,1
d -> t {till=1}
t -> g "challenger"
g -> l
step "A week of rubbish makes a rubbish model. So the data is checked before the training: rows, empty values, impossible values."
c: shield "Checks" "enough rows?\nany nonsense?" @1,1
d -> c
c -> t
step "The watcher compares guess and truth. It may start the training early, and it may move the name \"live\" back to the old version."
w: monitor "Watcher" @4,2.3
l ~> w "guesses"
w ~> t "start early" {from=l to=b}
```

::: trade When do you train again?
- On a schedule | simple, and practised every week, so it works when you need it | trains also when nothing changed, and is late when something did | the default
- When an alarm rings | only when there is a reason | rare, so the pipeline is rusty on that day; and you may have no new data yet | training is dear
- All the time, with every event | follows a quick world | one bad hour goes straight into the model, hard to test and to repeat | clicks and advertisements, with much care
:::

How much history? Old rows add number, new rows add truth. After a sudden break, a month of the new world beats three years of the old one. You need not feel your way here: train with three, six, and twelve months, and test all of them on the last week. Stripe says in its guide to fraud detection that [training again alone](https://stripe.com/en-ie/radar/guide) can bring up to half a point of recall each month. That is how fast that world runs.

::: gadbad The diligent student
The training job runs every night, by itself. On Friday the kitchens' app had a bug: "ready" was sent at the same moment as "started". On Saturday the promised times are far too short everywhere. You roll back to Thursday's model. On Sunday everything is wrong again. Why?
---
The job is diligent. On Saturday night it trained again on data that still holds Friday, passed the gate (its test week holds Friday too, so rubbish agreed with rubbish), and became *live*.

A way back needs three moves. **Stop the training**, move the alias back, and mark Friday's rows as unusable. Better, keep it from happening: a check before training that says "a third of all cooking times is zero, this never was so", and one test set that never changes, made of days you know to be good. And a rollback must *hold*: after it no automatic release, until a person allows it.
:::

## Is going back the answer? | rollback | it helps if we changed, not if the world did

```flow alt="An alarm says predictions are worse. First question: did we release something? Yes, roll back. Second: is an input broken? Yes, use the fallback and repair the pipe. Otherwise the world changed: correct by hand, then train on new data."
a: start "Guesses got\nworse" @0,0
b: ask "Did we release\nsomething?" @1,0
c: ask "Is an input\nbroken?" @2,0
d: step "The world\nchanged" @3,0 {c=y}
x: ok "Roll back" @1,1.3
y: ok "Fallback,\nrepair the pipe" @2,1.3
z: ok "Correct by hand,\nthen train" @3,1.3
a -> b
b -> c "no"
c -> d "no"
b -> x "yes"
c -> y "yes"
d -> z
```

The old version saw even *less* of the new world. If the bridge is closed, version 6 is as wrong as version 7. What helps in the first hour is something unlearned: "+12 minutes for all orders across the river", as a rule behind the model, with a name and a last day. Then collect some days of new data, and train.

::: bhola It has started to rain
"Every year in June it is the same! First week of monsoon, everything twelve minutes late, and in July your model has learned it. Then in October it thinks it still rains. Can it not remember?" What do you change?
---
The change **comes back**, so do not learn it anew each year. Give the model the cause as a feature: rain in the last hour, and the forecast. Then keep at least one full monsoon in the training data, even if everything else from last year is thrown away. For the first day, take a correction that needs no training: measure the average error of the last two hours in each area and add it to the answer. It is a small loop around the model, and it reacts in hours, both when the rain comes and when it goes.
:::

::: draw A page for the fraud model
The truth about a payment arrives after weeks. Draw the watch page for this model: what can you show for *today*, for *last week* and for *two months ago*? Which one may wake somebody at night?
---
```layers alt="Four lines: today shows empty features, age of features and share of blocked payments. Last week shows calls from blocked customers and the results of 200 checked cases. Two months ago shows true precision and recall." cap="The older the line, the truer it is. The younger, the more useful at night."
"This hour" "empty or old features, share blocked, share of fallbacks: may wake people" r
"Yesterday" "PSI of the ten most important features, by country: read in the morning" y
"Last week" "200 cases checked by people, complaints of blocked customers" b
"Two months ago" "true recall, true precision, money lost: for the next model" g
```
Only the top line may ring at night, because only there does an hour matter, and somebody can do something: roll back, or switch to the rules. Note that the bottom line has a hole. You never see chargebacks of payments you **blocked**. How to fill it is a part of the [fraud design](@a-fraud).
:::

::: quiz The average score, all inputs and their PSI look as always. Customers complain more and more about wrong times. What is it?
- [ ] It cannot be the model, since nothing has changed
- [x] Concept drift: the same inputs now lead to other outcomes
- [ ] Data drift that PSI is too weak to see
---
Inputs and scores belong to the same side, the side of the question. If the *answer* of the world changes, they stay as they were. Only the truth shows it, so compare guesses with outcomes, or have people check a sample.
:::

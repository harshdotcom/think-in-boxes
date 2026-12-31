---
title: "How good is a guess?"
key: Metrics
lead: "One number never describes a model. Learn the four cells every yes-or-no model fills, how money chooses the threshold, what the famous curves show, and how one marks a list instead of an answer."
hook: "The wide net catches every bad box and many good ones. The narrow net catches only bad ones and misses half of them. No net does both, so somebody has to say what each mistake costs."
links: "tradeoffs: a threshold is a trade in its purest form; ml-or-not: the price of each mistake comes from there; llm-evals: precision and recall for a judge that is itself a model; search-index: a search result is a ranking and gets the same marks; experiments: the last word belongs to customers; observability: an alarm for a server has the same two mistakes"
terms: "precision = share of the alarms that were right; recall = share of the real cases that were found; threshold = the score from which we act; ROC curve = recall against the share of false alarms, for every threshold; AUC = area under the ROC curve, the chance that a random bad case gets a higher score than a random good one; calibrated = of all cases with a score of 0.7, about 70% really happen; MRR = mean reciprocal rank, how high the first good result stands; NDCG = a mark for a whole ranked list, 1 is the best possible order"
docs: "ROC and AUC, Google Machine Learning Crash Course | https://developers.google.com/machine-learning/crash-course/classification/roc-and-auc; ndcg_score, scikit-learn | https://scikit-learn.org/stable/modules/generated/sklearn.metrics.ndcg_score.html; Probability calibration, scikit-learn | https://scikit-learn.org/stable/modules/calibration; 150 successful machine learning models at Booking.com, summary of the 2019 paper | https://blog.acolyer.org/2019/10/07/150-successful-machine-learning-models/"
---
```scene alt="Red and green balls lie in the fog. On the left a wide net holds all four red balls and many green ones. On the right a narrow net holds two red balls only, and two red ones lie outside. Maybe stands between them and shrugs."
const g=fog(); const P=(x0)=>[[0,0,'g'],[24,-6,'g'],[70,2,'r'],[104,-10,'r'],[16,34,'g'],[52,32,'g'],[88,40,'r'],[120,34,'r'],[30,66,'g'],[66,66,'g'],[104,66,'g']].forEach(([x,y,c])=>circle(x0+x,88+y,10,{fill:c})); circle(103,110,62,{c:'y',w:4}); circle(405,85,31,{c:'y',w:4}); P(18); P(318); maybe(238,g,{k:1,mood:'doubt',pose:'shrug',look:'r'}); text(103,g+24,'wide net',{size:15}); text(405,g+24,'narrow net',{size:15});
```

::: why
A model for yes or no does not say yes or no. It gives a **score**, and you decide from which score on you act. Wherever you put that line, two kinds of mistakes remain: alarms for nothing, and cases that slip through. Moving the line makes one smaller and the other larger. The two mistakes cost different people different amounts, so no single number can say how good the model is. You need at least two numbers, and a price for each mistake.
:::

## Four cells | four cells | right alarm, false alarm, missed, rightly silent

Dabba wants to know which orders will be late, to send a second rider in time. Of 1,000 orders 100 come late. The model raises 150 alarms, and 80 of them are right.

```cells alt="A table with four cells. Alarm and late: 80. Alarm and on time: 70. Silent and late: 20. Silent and on time: 830." cap="The confusion matrix. Every number about a yes-or-no model is made from these four."
 | was late {w=2} | was on time {w=2}
alarm | 80 right alarms {g} {w=2} | 70 false alarms {y} {w=2}
silent | 20 missed {r} {w=2} | 830 rightly silent {g} {w=2}
```

Three questions, three numbers:

- *Of all orders, how many were judged correctly?* (80 + 830) / 1,000 = 91%. This is **accuracy**.
- *Of the alarms, how many were right?* 80 / 150 = 53%. This is **precision**. It is what the riders feel, who were sent for nothing.
- *Of the late orders, how many did we find?* 80 / 100 = 80%. This is **recall**. It is what the customers feel.

::: predict A second model never raises an alarm. What is its accuracy, and why does it have more than the first one?
---
900 of 1,000 are on time, so it is right in 90%. That is nearly the 91% of the useful model. If only 5% were late, it would have 95%. When one class is rare, accuracy mostly measures *how rare* it is. The recall of this second model is 0, and that is the honest number.
:::

## Where to draw the line | threshold | act when the chance times the damage beats the cost

Let us make a day of orders whose risks we know, and let the price decide. A second rider costs ₹30. A late order costs ₹100 (refund and anger). Assume the second rider always saves it.

```py run as=day hl="def rupees || return 100 * missed"
import random

rng = random.Random(11)
Row = tuple[float, bool]  # score of the model, was it late?

rows: list[Row] = []
for _ in range(20_000):
    risk = rng.betavariate(0.6, 4.4)
    rows.append((risk, rng.random() < risk))


def cells(rows: list[Row], line: float) -> tuple[int, int, int]:
    right = sum(late for score, late in rows if score >= line)
    alarms = sum(score >= line for score, _ in rows)
    late = sum(late for _, late in rows)
    return right, alarms - right, late - right


def rupees(rows: list[Row], line: float) -> int:
    right, false, missed = cells(rows, line)
    return 100 * missed + 30 * (right + false)


if __name__ == "__main__":
    print("line  precision  recall  cost")
    for line in (0.0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.7, 1.0):
        right, false, missed = cells(rows, line)
        precision = right / max(1, right + false)
        recall = right / (right + missed)
        cost = f"₹{rupees(rows, line):,}"
        print(f"{line:.1f}   {precision:8.0%}  {recall:6.0%}  {cost}")
```

You can find the best line without trying. An alarm costs ₹30. Doing nothing costs `score × ₹100` on average. They are equal at 0.3, and the table agrees. So the threshold is not a property of the model. It comes from the **prices**. If a late order costs ₹200 in place of ₹100, the line moves to 0.15 and nobody touches the model. Therefore keep the threshold in the configuration, next to the prices, and not inside the model.

This only works if a score of 0.3 really means "30 in a hundred". Remember that. It breaks in a moment.

## All lines at once | curves | ROC for balanced cases, precision-recall for rare ones

To compare two *models* you do not want to depend on one line. So draw all of them. The **ROC curve** shows for each threshold which share of the late orders is found, against which share of the good ones is disturbed. The area under it, **AUC**, has a plain meaning: take one late and one punctual order by chance. How often does the late one have the higher score? 0.5 is a coin, 1 is perfect.

```chart x="false alarms, % of the good orders" y="recall, %" max=100 xmax=100 h=250 alt="A curve bends to the upper left corner far above the diagonal line of a coin. A point is marked at 5 percent false alarms and 90 percent recall." cap="A model of the family y = x to the power of 0.035. The marked point looks excellent. Is it?"
fn y 0.01..100: 100*(x/100)**0.035 "a good model"
fn n 0..100: x "a coin"
at x 5 "5%" b
```

The point says: 90% of the bad cases found, and only 5% of the good ones disturbed. Now the same point, at different rarities:

```py run hl="precision ="
found, disturbed = 0.90, 0.05
for bad in (0.5, 0.1, 0.01, 0.001):
    right = bad * found
    false = (1 - bad) * disturbed
    precision = right / (right + false)
    print(f"{bad:6.1%} are bad: of 100 alarms {100 * precision:3.0f} right")
```

Same model, same point on the ROC curve, and with [payment fraud](@a-fraud) at one in a thousand 98 of 100 alarms are false. The ROC curve cannot show this, since both of its axes are shares *inside* one class. So for rare cases draw precision against recall, the **PR curve**, and always write the share of bad cases beside it.

::: gadbad The same AUC, a third dearer
A colleague replaces the model. AUC is exactly the same, so the new one goes live with the old threshold. The bill for riders and refunds goes up by a third. How can two models with the same AUC cost so different amounts?
---
```py run after=day hl="score**0.5"
def auc(rows: list[Row], pairs: int = 200_000) -> float:
    late = [score for score, bad in rows if bad]
    good = [score for score, bad in rows if not bad]
    dice = random.Random(1)
    wins = sum(dice.choice(late) > dice.choice(good) for _ in range(pairs))
    return wins / pairs


loud = [(score**0.5, late) for score, late in rows]  # same order!
for name, model in (("old", rows), ("new", loud)):
    print(f"{name}: AUC {auc(model):.3f}, ₹{rupees(model, 0.3):,} at 0.3")
```
The new one puts all orders in the **same sequence**, but its numbers are too large: 0.09 became 0.3. AUC looks only at the sequence, so it notices nothing. The threshold looks at the number itself.
:::

## Does 70% mean 70%? | calibration | sort by score, compare promise with truth

A score is **calibrated** if, among all orders with a score near 0.7, about 70% are really late. You check it with a table: put the orders into bins by score, and compare the average promise with what happened.

```py run after=day
loud = [(score**0.5, late) for score, late in rows]
print("promised    old: happened   new: happened")
for low in (0.0, 0.2, 0.4, 0.6):
    text = f"{low:.1f} to {low + 0.2:.1f}"
    for model in (rows, loud):
        bin_ = [late for s, late in model if low <= s < low + 0.2]
        text += f"  {sum(bin_) / len(bin_):13.0%}"
    print(text)
```

The new model promises "0.6 to 0.8" and delivers about half. The repair is cheap: learn a small curve that translates its scores into true shares, on data the model has not seen. The common ones are **Platt scaling** (an S-curve with two numbers) and **isotonic regression** (a staircase that never goes down).

When do you need it? As soon as the number is *used*: multiplied with money, compared with a price, shown to a person, or mixed with the score of another model. If you only sort by it, the order is enough.

## Marks for a list | ranking | early places count more: MRR, NDCG

A search or a recommendation gives a **list**, and people look at the top. So a mistake on place 1 weighs more than one on place 9. Three usual marks:

```py run type hl="log2(place + 1)"
from math import log2


def precision_at(k: int, gains: list[int]) -> float:
    return sum(g > 0 for g in gains[:k]) / k


def reciprocal_rank(gains: list[int]) -> float:
    for place, gain in enumerate(gains, 1):
        if gain > 0:
            return 1 / place
    return 0.0


def dcg(gains: list[int]) -> float:
    return sum(g / log2(place + 1) for place, g in enumerate(gains, 1))


def ndcg(gains: list[int]) -> float:
    return dcg(gains) / dcg(sorted(gains, reverse=True))


# 3 = ordered, 1 = looked at the menu, 0 = passed by
for shown in ([3, 1, 0, 0, 1], [0, 1, 0, 3, 1]):
    print(
        f"P@3 {precision_at(3, shown):.2f}  RR {reciprocal_rank(shown):.2f}"
        f"  NDCG {ndcg(shown):.2f}"
    )
```

**MRR** is the reciprocal rank, averaged over many questions. It fits when *one* good answer is enough. **NDCG** takes grades and all places, discounts each place by a logarithm, and divides by the best possible order, so that easy and hard questions can be averaged. One warning: you only know clicks for what was *shown*, and at the place where it was shown. How to deal with that is a matter of [the training data](@training-data).

## From the model to the money | three levels | marks, behaviour, money: each slower and truer

```layers shape=pyramid alt="Three levels: at the bottom the offline marks, in the middle what customers do, on top the money." cap="Each level is slower and truer than the one below it."
"Money" "orders, refunds: weeks" o
"What people do" "orders arrive as promised, clicks, complaints: days" y
"Marks of the model" "recall, NDCG, calibration on yesterday's data: minutes" m
```

The levels are connected loosely. Booking.com looked at about 150 of its models in 2019 and reported that a better model does not necessarily bring more value. The product may have reached its limit, or the better guess came too slowly: in a test there, answers that took about 30% longer cost about 0.5% of the bookings. So use the lowest level to throw out bad ideas quickly, and let [an experiment](@experiments) decide about the rest.

::: trade Which mark do you optimise?
- Precision at a fixed recall | easy to explain: "we find 80%, and half the alarms are right" | hides the rest of the curve | people work through the alarms
- Recall at a fixed budget of alarms | fits a team that can look at 200 cases a day | says nothing about case 201 | the hands are the limit
- F1, one number out of both | handy for a table of twenty models | treats both mistakes as equally dear, which they rarely are | a first filter only
- Expected cost in rupees | it is the thing you want | needs prices that somebody signs, and calibrated scores | the prices are known
:::

::: draw Draw the photo checker's line
A model looks at photos of packed boxes and gives a score for "dirty". A person can look at 300 photos a day, 40,000 come in, about 200 are dirty. Draw a line from score 0 to 1 and mark: what passes alone, what a person sees, what is stopped at once. Which two marks do you follow each week?
---
```flow alt="A photo gets a score. Below 0.2 the box goes out. Between 0.2 and 0.95 a person looks, at most 300 a day. Above 0.95 the box is packed again at once."
a: io "Photo" @0,1
s: step "Score" @1,1 {c=m}
g: ok "Goes out" @3,0
p: step "A person looks,\n300 a day" @3,1 {c=y}
r: err "Pack it again" @3,2
a -> s
s -> g "below 0.2"
s -> p "between"
s -> r "above 0.95"
```
**Two** lines, not one. The lower one comes from the hands: move it until 300 photos a day lie above it. The upper one comes from the price of a false alarm. Follow the **recall** at these lines, for which somebody must also look at a random sample of the photos that passed (otherwise you never learn what you missed), and the **precision** in the pile of the person. If it falls to 5%, they stop looking carefully.
:::

::: quiz Fraud is one payment in a thousand. A model has recall 90% and disturbs 5% of the good payments. A customer is blocked. How likely is it fraud?
- [ ] About 90%
- [ ] About 95%
- [x] About 2%
---
In 100,000 payments there are 100 frauds, and 90 are caught. Of the 99,900 good ones 4,995 are blocked too. 90 of 5,085 is 1.8%. The rare case drowns in the false alarms of the large class.
:::

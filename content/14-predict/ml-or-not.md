---
title: "Do you need a model at all?"
key: Model or not
lead: "Many wishes for \"AI\" are answered better by a rule, a table or a phone call. Learn to see which wish is really a prediction, how to turn it into a question a machine can learn, and which cheap answer it has to beat."
hook: "The answer hangs on the wall. Whoever asks Maybe anyway gets a guess, and pays for it. Ask Maybe only what no sign can tell you."
links: "requirements: a model is one more answer to the question what hurts; strategy: put the rule behind a socket and a model can take its place later; ml-metrics: how to say that one guess is better than another; training-data: where the examples come from; llm-box: the same question for a model that writes; estimates: the sums that say whether it pays"
terms: "label = the true outcome that a model learns to predict; feature = a fact known before the outcome that may help to predict it; baseline = the cheap answer that a model must beat; proxy label = something you can measure in place of what you really want; regression = predicting a number; classification = predicting which class; noise floor = the error that remains even with perfect knowledge of all that can be known"
docs: "Rules of Machine Learning, Google | https://developers.google.com/machine-learning/guides/rules-of-ml; Framing an ML problem, Google | https://developers.google.com/machine-learning/problem-framing/ml-framing; Hidden Technical Debt in Machine Learning Systems, 2015 | https://proceedings.neurips.cc/paper/2015/file/86df7dcfd896fcaf2674f757a2463eba-Paper.pdf"
---
```scene alt="In the fog Bhola asks Maybe, a mint-green blob: are we open at four? Maybe says: probably. On a big yellow sign right behind them stands: open 11 to 3. Juhi points at the sign."
const g=fog(); bhola(62,g,{look:'r',mood:'happy',pose:'point',say:'Open at 4?'}); maybe(180,g,{look:'l',mood:'happy',k:1.05,say:'Probably!',sx:14}); sign(302,g,'Open 11 to 3',{fill:'y',size:19,h:96}); juhi(418,g,{look:'l',pose:'point',mood:'laugh'});
```

::: why
A program needs a rule, and somebody has to know the rule in order to write it. "Free delivery above ₹500" is known, so write it down. "This order will be 20 minutes late" follows no rule that anybody can write, yet thousands of past orders show the pattern. **Machine learning** is for this second case: you have examples with their outcomes, and no rule.

It has a price. What it learns is only *often* true, it is true only as long as tomorrow resembles yesterday, and a guess by itself changes nothing. It becomes worth money when somebody **does** something different because of it.
:::

::: talk
bhola proud: From Monday we do everything with AI!
juhi: What shall it do on Monday that nobody does today?
bhola think: ... Know things?
gadbad grin: I would like it to know when to order rice.
:::

## Four questions before the first model | four questions | no rule, a pattern, examples, somebody who acts

```flow gx=34 alt="Four questions in a row. Can somebody write the rule? Then write it. Are there examples with outcomes? If not, collect. Would anybody act differently? If not, stop. Can you live with mistakes? If not, let it only suggest. Otherwise try a model."
a: ask "Can somebody\nwrite the rule?" @0,0
b: ask "Examples with\noutcomes?" @1,0
c: ask "Does anybody\nact on it?" @2,0
d: ask "Can we live\nwith errors?" @3,0
e: ok "Try a model" @4,0
w: end "Write\nthe rule" @0,1.2 {c=b}
x: end "Start\nrecording" @1,1.2 {c=o}
y: end "Stop here" @2,1.2 {c=r}
z: end "It suggests,\na person decides" @3,1.2 {c=y}
a -> b "no"
b -> c "yes"
c -> d "yes"
d -> e "yes"
a -> w "yes"
b -> x "no"
c -> y "no"
d -> z "no"
```

::: exercise Six wishes from Bhola
Send each wish through the drawing: (1) a coupon for customers with ten orders, (2) how many portions of dal to cook tomorrow, (3) which photo shows a dirty box, (4) whether a kitchen may sell at 23:00, (5) which customer is about to leave, (6) which new dish India will love in 2030.
---
1. A rule. Counting to ten needs no model.
2. A prediction. Every past day is an example, and the cook acts on it each morning.
3. A prediction: nobody can write "dirty" as a rule about pixels, but people can label photos.
4. A rule, and a legal one. A guess here is a fine.
5. A prediction, but ask the third question hard: *what do we do* with the name? Without a good answer, stop.
6. Neither. There are no examples of 2030. Opinions are all there is.
:::

Google's *Rules of Machine Learning* begin with this advice: do not be afraid to launch **without** machine learning. The author estimates, as a rough feeling and not a measurement, that where a model would bring the full gain, a simple rule often brings half of it.

## Turn the wish into a question | framing | at this moment, from this, predict that, to do this

"AI for late orders" cannot be built. This can: *at the moment an order is placed, from what we know then, predict the minutes until it arrives, so that the app can show an honest time.* One sentence with four slots, and each slot is a decision.

```time unit=min max=60 alt="A line of time for one order: placed at 0, cooked until 18, waits for the rider until 24, on the road until 45. The prediction is made at 0, and the label is known only at 45." cap="Everything to the right of the first mark is the future. The model must not see it, neither today nor in the training."
"Kitchen" 0..18 "cooks" g
"Rider" 18..24 "waits" v
"Rider" 24..45 "on the road" b
at 0 "we predict here"
at 45 "the truth arrives"
```

- **When** do we ask? At 0 we know the kitchen, the dish, the hour. At minute 24 we also know the rider, and it is another question with other data.
- **From what?** Only from facts that exist at that moment. These are the **features**.
- **What** exactly? The **label**. A number of minutes (**regression**), or late yes or no (**classification**), or the best order for a list (**ranking**). "Late" needs a definition that a database can check.
- **To do what?** Showing a time, sending a second rider and calling the kitchen need different answers.

Often you cannot measure what you want. Nobody writes down whether a customer was *happy*. So you take something near it, a **proxy label**: ordered again within 14 days. Every proxy is wrong somewhere.

::: gadbad It did exactly what you asked
Bhola wants customers to find food they love. The team takes *clicks on the photo* as the label, because there are millions of them. After four weeks clicks are up by a third, and refunds too. What did the model learn?
---
It learned to show photos that people click: huge burgers, melting cheese, and the kitchen whose photos look nothing like its food. The model is not broken. It reached the goal you gave it, and the goal was not the wish.

Move the label nearer to the wish (ordered, not refunded, ordered again), and keep watching the wish itself in [an experiment](@experiments). The nearer labels are rarer and come later. That is the usual price.
:::

## First beat the stupid answer | baseline | no model without something it has to beat

"Our model is off by 4.3 minutes on average." Is that good? Nobody can say, until you know what a stupid answer reaches. So first build the **baselines**, in an afternoon. Here cooking times are invented by a known recipe, so that we can also calculate what a perfect model would reach.

```py run hl="def perfect || flat = || by_kitchen = "
import random
from collections import defaultdict
from collections.abc import Callable
from statistics import mean

rng = random.Random(7)
speed = {kitchen: rng.uniform(10, 26) for kitchen in range(60)}


def perfect(kitchen: int, hour: int) -> float:
    return speed[kitchen] + (6 if hour in (12, 13) else 0)


Order = tuple[int, int, float]  # kitchen, hour, minutes


def day(orders: int) -> list[Order]:
    rows = []
    for _ in range(orders):
        k, h = rng.randrange(60), rng.randrange(11, 16)
        rows.append((k, h, perfect(k, h) + rng.gauss(0, 5)))
    return rows


past, tomorrow = day(20_000), day(4_000)


def table(key: Callable[[Order], object]) -> dict[object, float]:
    groups = defaultdict(list)
    for row in past:
        groups[key(row)].append(row[2])
    return {k: mean(minutes) for k, minutes in groups.items()}


def error(guess: Callable[[Order], float]) -> float:
    return mean(abs(guess(row) - row[2]) for row in tomorrow)


flat = mean(row[2] for row in past)
by_kitchen = table(lambda r: r[0])
by_both = table(lambda r: (r[0], r[1] in (12, 13)))
print(f"always the same number   {error(lambda r: flat):.2f} min")
print(f"average of the kitchen   {error(lambda r: by_kitchen[r[0]]):.2f}")
both = error(lambda r: by_both[r[0], r[1] in (12, 13)])
print(f"kitchen, and is it lunch {both:.2f}")
print(f"perfect knowledge        {error(lambda r: perfect(*r[:2])):.2f}")
```

Read the table from both ends. The last line is the **noise floor**: a pan falls, a cook is ill, and no model knows it beforehand. Between "average of the kitchen" and the floor lies all that a clever model could ever win here. A table with two columns has taken nearly all of it. In real life you do not know the floor, but two good but very different models that end at the same error are a hint that you stand near it.

::: trade What do you build?
- A rule | clear, tested, explained in one sentence | you must know it, and forty rules fight each other | the reason is known
- A table of averages | an SQL query a night | no answer for new kitchens and rare cases | few columns, many rows, a first version
- A small model (linear, boosted trees) | combines dozens of features, answers in milliseconds or less | needs labels, tests and watching | tables of numbers, most business questions
- A large neural network | reads pictures, sound and text | much data or a pretrained model, dear to run | the input is not a table
- [A language model](@llm-box) | works with a description instead of examples | slow and dear per answer, form without truth | text, few examples, small volume
:::

## The forecast is not the decision | cost of errors | two kinds of mistakes have two prices

Bhola cooks dal once, in the morning. The history says "about 100 portions". So he should cook 100? Only if both mistakes cost the same. A customer sent away costs ₹80 of profit. A portion left over costs ₹30.

```py run hl="def cost || share ="
import random

rng = random.Random(3)
past = [round(rng.gauss(100, 18)) for _ in range(365)]
MISSED, LEFT = 80, 30  # rupees for each portion


def cost(cooked: int) -> float:
    total = 0
    for wanted in past:
        total += MISSED * max(0, wanted - cooked)
        total += LEFT * max(0, cooked - wanted)
    return total / len(past)


best = min(range(50, 180), key=cost)
share = MISSED / (MISSED + LEFT)
in_order = sorted(past)
print(f"cook the average, 100: ₹{cost(100):.0f} lost a day")
print(f"cook the best, {best}:     ₹{cost(best):.0f} lost a day")
print(f"enough on {share:.0%} of days: {in_order[int(share * 365)]}")
```

The best number is not the average. It is the amount that is enough on 73% of the days, and 73% is `80 / (80 + 30)`: the price of one mistake divided by both. So the question for the model changes too. Do not ask for the average. Ask for the **73rd percentile**. Whoever forgets to ask what mistakes cost builds a good answer to the wrong question.

```quad x="a mistake is cheap|a mistake is dear" y="few cases a day|many cases a day" alt="Four fields. Cheap mistakes and many cases: let the model act. Cheap and few: a rule is enough. Dear and many: the model sorts, people look at the top. Dear and few: a person decides." cap="How much may the box do alone? It depends on the price of an error and on the number of cases."
"sort dishes" .2 .85 g
"portions of dal" .42 .55 g
"block a payment" .74 .85 y
"close a kitchen" .85 .2 r
"party menu" .2 .2 b
```

## The model is the small box | upkeep | the pipes around it are most of the work

```arch alt="The design grows in three steps. First the app asks a rule. Then a small model sits behind the same socket with a training job and stored examples. Then a monitor watches it and the rule stays as a fallback."
step "Day one: a table of averages behind a small interface. It is correct, and it is in use."
a: app "Order service" @0,1
r: app "Table" "average per kitchen" @2,0
a -> r "minutes?"
step "Now a model may try. It needs examples with outcomes, a job that trains it, and a place to answer."
m: model "Model" "same question,\nsame form" @2,1.2
o: db "Past orders" "with outcomes" @4,0
t: cron "Training" "every week" @3,1.2
a -> m "minutes?"
o -> t {from=l to=t}
t -> m "new version"
step "And somebody must notice when it goes wrong. The table stays: it answers when the model does not."
w: monitor "Watch" "guess against truth" @4,2.4
m ~> w {from=b to=l}
o ~> w "truth, later" {from=b to=t}
```

The drawing explains a sentence from a well-known paper by Google engineers (2015): only a tiny fraction of the code in many such systems does the learning or the predicting. The rest is collecting, checking, serving and watching. They also give one reason why this is harder than normal code: inputs are entangled, so **changing anything changes everything**.

::: trap The first model is the clever one
Teams love to begin with the model and add the pipes later. Turn it round. Begin with the pipes and a stupid model: a table behind the [socket](@strategy), its guesses written down, the truth joined to them a day later. When this runs, a better model is a change of one box, and you can *prove* that it is better.
:::

::: draw Who is about to leave?
Bhola wants to win back customers who stop ordering. Write the four slots (when, from what, predict what, to do what), the stupid answer to beat, and the two mistakes with their prices.
---
```flow alt="Every Monday, from the orders of the last 90 days, predict no order in the next 30 days, and send a 50 rupee coupon to those above the threshold. Baseline: nobody ordered in 14 days."
a: start "Every\nMonday" @0,0
b: io "Orders of the\nlast 90 days" @1,0
c: step "No order in the\nnext 30 days?" @2,0 {c=m}
d: end "₹50 coupon" @3,0
e: note "To beat: \"no order\nfor 14 days\"" @2,1.1
a -> b
b -> c
c -> d "likely"
e -- c
```
**Mistake one:** a coupon for somebody who would have ordered anyway: ₹50 given away. **Mistake two:** a leaver not noticed: the profit of all later orders, if a coupon would have kept them. And here is the deeper trap: the question that pays is not "who leaves?" but "whom does a **coupon keep**?". Some leave whatever you do. Only [an experiment](@experiments), where a random half gets no coupon, can show that difference.
:::

::: quiz A model for delivery times is off by 4.1 minutes on average. What do you ask first?
- [ ] Which algorithm was used
- [x] What the average of each kitchen, without any model, would reach
- [ ] Whether a larger model could reach 3 minutes
---
Without a baseline the number says nothing. If the table reaches 4.2, the model earns a tenth of a minute and costs a pipeline. If the table reaches 9, it is a different talk.
:::

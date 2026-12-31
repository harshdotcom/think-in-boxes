---
title: "Design: what should I eat today?"
key: Lunch feed
lead: "The first screen of the Dabba app shows ten dishes. They should be near, open, to your taste, not the same as yesterday, and there should be something new. And the kitchens behind them must be able to cook what the list sells."
hook: "One that you know, one that is like it, one that nobody has asked you about yet. A good list always takes a small risk, and it writes down what happened."
links: "two-stage: the funnel, and why it can be shorter here; features: what a customer ate in the last week has to be there in five milliseconds; geo-index: finding what is near comes before everything else; experiments: kitchens are shared, so the groups touch; d-feed: another first page, there from friends in place of guesses; strategy: how to keep five sources behind one socket"
terms: "impression = one item that was really shown to one person; position bias = the first place gets clicks because it is the first place; Thompson sampling = choosing by a random draw from what you believe about each item, so doubtful items get a chance; explore and exploit = trying the unknown against using what is known to be good; propensity = the chance with which an item was shown at that place"
docs: "Personalized cuisine filter, DoorDash, 2020 | https://careersatdoordash.com/?p=1031; Restaurant recommendation with real-time features, Uber, 2026 | https://www.uber.com/lk/si-lk/blog/next-gen-restaurant-recommendation/"
---
```scene alt="Maybe presents three lunch boxes on a table. Signs over them say known, similar and new. A hungry customer stands before them with a hand at the chin. Juhi writes down the choice."
const g=fog(); person(48,g,{i:4,look:'r',mood:'think',pose:'think'}); table(98,g,206,{h:40}); [['known','y',''],['similar','o','o'],['new','m','g']].forEach(([w,c,k],i)=>{ const x=134+i*67; dabba(x,g-43,{n:2,k:.85,...(k?{c:k}:{})}); box(x-31,g-134,62,27,w,{fill:c,size:14}); }); maybe(352,g,{look:'l',mood:'happy',k:1.06,pose:'give'}); juhi(436,g,{look:'l',mood:'happy',pose:'hold',hold:0}); paper(398,g-98,28,36,4);
```

::: why
There are 3,000 dishes near you, and a phone shows about ten. Somebody has to leave out 2,990, and nobody has asked you what you want. What is left out cannot be ordered, so this list decides who eats what, and also **which kitchens live**. That makes it different from a film list. A film can be watched by a million people tonight. A kitchen can cook sixty lunches.
:::

::: talk
bhola: Show the best dish. Finished!
juhi: Best for whom?
gadbad grin: For everybody! At the same time! From the same kitchen!
:::

## Ask before you draw | ask | what counts as success, and for whom

| Question | Answer | What follows |
| --- | --- | --- |
| What is success? | an order that is not refunded, and another one within 14 days | clicks are only a hint |
| How quick? | the list in 200 ms | one careful model, not ten |
| How fresh? | knows what you ordered an hour ago; sold out means gone | a few features from a stream |
| Do kitchens matter? | yes: no kitchen gets more than it can cook | the list must know the load |
| Is there anything that must never happen? | a dish with nuts for somebody with an allergy | a rule, never a score |
| New customers? | a fifth of the visitors | there must be a good answer without history |

## Do the sums | count | 10,000 lists a second, 3,000 dishes near each

```py run
kitchens_near = 100  # open, within reach
dishes_each = 30
dishes = kitchens_near * dishes_each
lists = 10_000  # first screens a second at the peak, ten cities
judge_us = 10  # one careful look at one dish, with 50 facts
light_us = 0.3  # a sum of five numbers

one = dishes * judge_us / 1000
print(f"{dishes:,} dishes near; judging all: {one:.0f} ms of one core")
print(f"all, for everybody: {lists * one / 1000:6,.0f} cores")
short = (dishes * light_us + 300 * judge_us) / 1000
print(f"light look, then 300: {lists * short / 1000:4,.0f} cores")

opens = 20_000_000  # a day
print(f"shown dishes: {opens * 10 / 1e6:.0f} million rows a day,")
print(f"{opens * 10 * 100 / 1e9:.0f} GB at 100 bytes each")
```

Judging everything would be *possible*. Three hundred cores is money, not magic. A light first look saves nearly nine tenths of it. Also note the last lines. The log of what was **shown** is fifty times larger than the log of what was ordered, and it is the more valuable one. Without it nobody can say whether a dish was unloved or unseen.

## The contract | contract | every list has a number, every place is remembered

```http
GET /feed?area=te7u9&at=12:10 HTTP/1.1

HTTP/1.1 200 OK

{"list": "L-83f1", "model": "rank-41",
 "items": [
   {"place": 1, "dish": 812, "why": "You ordered it twice"},
   {"place": 2, "dish": 77, "why": "New near you"}]}

POST /events HTTP/1.1

{"list": "L-83f1", "seen": [1, 2, 3], "opened": [2], "ordered": 77}
```

The number of the list ties an order to the places it was chosen from. `seen` comes from the phone, because the server knows only what it *sent*. Places below the edge of the screen were never seen, and must not count as "not wanted".

```er alt="A list belongs to a customer and has many shown items. Each shown item keeps place, score, propensity, source and what happened. Orders point to a shown item."
table lists @0,0
id text PK
customer_id bigint
model text
at timestamptz
table shown @1,0
list_id text PK
place int PK
dish_id bigint
source text
score real
propensity real
seen bool
table orders @2,0
id bigint PK
list_id text FK
place int FK
refunded bool
lists 1--1..* shown "10 places"
shown 1--0..1 orders "led to"
```

## Let it grow | boxes | popular nearby first, then taste, then today, then fairness

```arch gx=52 alt="The design grows in five steps: a list of popular dishes per area in a cache; then a filter and a ranking model with customer facts; then a log of shown items that feeds training; then a stream that adds today's facts; then a last look that mixes the list and knows the load of kitchens."
step "Version one has no model. Every ten minutes: the most ordered dishes for each area and hour. New customers will get this list for ever, and so does everybody when something breaks."
u: client "App" @0,1
f: app "Feed service" @1,1
p: cache "Popular" "per area, hour" @0,0
u -> f
f -> p {from=t to=r}
step "Now taste. What is near, open and safe for this customer comes from an index and hard rules. A light score keeps 300, one model judges them."
n: search "Near and open" "rules: allergy,\nsold out" @0,2
m: model "Ranking" "300 dishes,\n50 facts" @2,1
o: cache "Facts" "customer, dish,\nkitchen" @3,0
f -> n {from=b to=r}
f -> m "300"
o -> m {from=b to=r}
step "The service writes down what it showed, with place and score. Together with the orders this is next week's textbook."
l: log "Shown" "and ordered" @2,2
t: cron "Training" "weekly" @3,2
f ~> l {from=b to=l}
l ~> t
t ~> m {from=t to=r}
step "You had biryani yesterday. A stream keeps the last orders of each customer fresh within seconds."
s: worker "Stream" "last orders,\nlast clicks" @4,0
s -> o
step "The last look sees the list as a whole: not five times paneer, not a full kitchen, one place for something new."
e: shield "Last look" "mix, load,\none new" @2,0 {icon=app}
f -> e {from=t to=l}
```

Uber wrote in 2026 how it moved the restaurant page of its food service from facts that were a day old or more to facts a few seconds old, and that customers without much history gained most. That fits. If you know one thing about somebody, it matters whether you learn it now or tomorrow.

What goes into the 50 facts? Lunch has a habit that films do not have: people **repeat**. So "how often ordered" and "how many days ago" are among the strongest, and they pull in opposite directions. You love the dal, and you had it yesterday. Add the hour, the weather, price against your usual price, minutes until it arrives, and the refund rate of the kitchen.

## Give the new dish a chance | explore | show doubtful dishes more often than their average deserves

A dish that started today has no orders. If the list sorts by "share of people who order it", the new one never appears, and so it never gets any. A fixed 5% of [random places](@training-data) helps, but it goes on trying bad dishes for ever. There is something finer: keep for each dish not one number but a **belief**, wide when you know little. Then draw a random value from each belief, and show the highest. This is **Thompson sampling**.

```py run type hl="betavariate"
import random

TRUE = [0.08, 0.10, 0.12, 0.15]  # share who order; the last is new
START = [(80, 1000), (100, 1000), (120, 1000), (0, 0)]


def lunch(doubt: bool, people: int, seed: int) -> tuple[float, int]:
    rng = random.Random(seed)
    sold = [s for s, _ in START]
    shown = [n for _, n in START]
    for _ in range(people):
        best, dish = -1.0, 0
        for d in range(4):
            yes, no = sold[d] + 1, shown[d] - sold[d] + 9  # prior: 10%
            hope = rng.betavariate(yes, no) if doubt else yes / (yes + no)
            if hope > best:
                best, dish = hope, d
        shown[dish] += 1
        sold[dish] += rng.random() < TRUE[dish]
    return (sum(sold) - 300) / people, shown[3]


for name, doubt in (("best average", False), ("with doubt", True)):
    runs = [lunch(doubt, 3_000, seed) for seed in range(40)]
    share = sum(r[0] for r in runs) / 40
    never = sum(r[1] < 100 for r in runs)
    print(f"{name:12} {share:.1%} order; new dish buried in {never}/40")
```

The doubt goes away by itself. After a few hundred showings the belief is narrow, a bad dish falls back, and a good one stays. DoorDash described this in 2020 for sorting its cuisines. There the *starting belief* of a small area comes from the larger area around it, so a new customer in a new district still gets a sensible order. Do the same here: a new dish starts with the average of its kitchen.

One place of ten is enough for this. And write the **propensity** into the log, the chance with which the dish got its place. You will need it soon.

## A kitchen is not a film | load | the best dish is bad if 300 people get it

All other lists of this kind can ignore that the thing runs out. We cannot. Let us send 1,500 hungry people through two lists: one only sorts by taste, the other also looks at how full the kitchen is.

```py run hl="left ="
import random


def rush(know_load: bool) -> tuple[int, int]:
    rng = random.Random(5)
    charm = [rng.gauss(0, 1) for _ in range(40)]  # 40 kitchens near
    orders = [0] * 40
    for _ in range(1_500):
        taste = [c + rng.gauss(0, 0.7) for c in charm]
        for k in range(40):
            left = 1 - orders[k] / 60  # each can cook 60 lunches
            if know_load and left < 0.5:
                taste[k] -= 4 * (0.5 - left)  # step back early
            if know_load and left <= 0:
                taste[k] = -99
        orders[taste.index(max(taste))] += 1
    late = sum(max(0, n - 60) for n in orders)
    return late, sum(n < 10 for n in orders)


for know in (False, True):
    late, empty = rush(know)
    print(f"knows load: {know!s:5} | too much: {late:4} | idle: {empty}")
```

The first list "works": everybody gets the kitchen they like most, and three of four lunches are more than it can cook. The second sends these people to their next choice, and the lunch is warm. Do not wait until the kitchen is full. **Step back early**, or the list and the kitchen begin to swing: full, hidden, empty, shown to all, full. The load comes from the [stream](@streams) with a delay of some seconds, and during these seconds the list goes on selling.

## How do you know it is good? | evaluation | replay the past, correct for the place, then a test by area

**At home**: train until Sunday, predict the next week. Of the dishes that were ordered, how many were among the 300, how high did the model put them (NDCG)? Compare with "popular nearby" and with "what you had last time". The second one is hard to beat.

But the past was written by the old list. Place 1 gets orders because it is place 1, and a dish that the old list hid has none. The propensity repairs a part of this: an order from a place that this dish had with a chance of only 10% counts ten times. It is the same idea as counting one voter for ten who were not asked.

**On the street**: goal = orders per customer in 28 days, without refunds. Guards = minutes of delay, orders of small and new kitchens, answer time. The coin must not be thrown by customer alone, because both groups eat from the same kitchens: throw it by [area and day](@experiments), at least for changes to the load rule.

::: gadbad Everybody gets the same ten
At 12:20 the store with the customers' facts stops answering. The circuit breaker opens, the feed service goes to its fallback, "popular nearby". Pages load in 40 ms. All alarms are green. At 12:50 ten kitchens in each area stop answering their phones. What happened?
---
The fallback is quick, correct, and the **same for everyone**. A thousand people in one area now see the same ten dishes, so ten kitchens get what a hundred should share. The failure of a cache has become a failure of kitchens.

So the fallback must be spread too: keep 200 popular dishes for each area, and draw ten for each customer, weighted by the free places of the kitchen. Even better, put each customer's last good list into the cache, one day old. It is a little stale, and it is *theirs*. In general: when you design a fallback, ask what happens if **all** take it at the same time.
:::

::: bhola Sell the first place
"A noodle company pays me ₹2 for every order if I put them on top. For everybody. From tomorrow!" What do you answer?
---
Not on top, and not for everybody. Give it *one* fixed place, with a visible label, and let it compete: chance of an order × payment. Below a minimum chance the place stays with a normal dish, or else people learn to skip it. Paid items get their own `source` in the log, and are kept out of the training for taste. Otherwise the model learns that everybody loves noodles in place 1. And the experiment has one more guard: do customers come back?
:::

## What they may ask next | defend | near things are few, so the design can be small

::: ask Why no two towers and no vector index?
After "near, open, allowed" only 3,000 dishes are left, and a light score over 3,000 numbers takes a millisecond. Towers pay when there is no hard filter, as with songs or for a shop that sends everywhere. But their *vectors* are still useful as one more fact: "how near is this dish to what you usually order?".
:::

::: ask Why not calculate all lists at night?
The list depends on the hour, on where you stand and on what is sold out. A list from last night is wrong in all three. What one can prepare at night: the vectors, the long averages, and one stale list for each regular customer as a fallback.
:::

::: ask Could a language model choose the lunch?
For a wish in words ("something light, my stomach hurts") it is a good **first step**: it turns the sentence into filters and hints. For sorting 300 dishes, 10,000 times a second, it is too slow and too dear, and it does not know that you had biryani yesterday unless you tell it. Let it understand, and let the small model sort.
:::

::: draw One list, who waits?
Draw one opening of the app at 12:10 as a sequence: app, feed service, near index, facts, model, log. Put a deadline on the part that may fail, and mark what happens after the answer.
---
```seq alt="The app asks for the feed. The service asks the near index and the customer's facts, sends 300 dishes to the model with a deadline of 80 milliseconds, takes the fallback if it is late, mixes the list, answers, and writes the shown list to the log afterwards."
actors: u "App" client, f "Feed" app, n "Near, facts" cache, m "Ranking" model, l "Shown" log
u -> f: first screen, area te7u9
f -> n: open here? who is this?
n --> f: 3,000 dishes, last orders
f -> f: rules, light score: 300
f -> m: 300 dishes, 80 ms at most
alt in time
m --> f: 300 scores
else late
f -> f: this customer's last list
end
f -> f: mix, load, one new
f --> u: ten dishes, L-83f1
f ->> l: what was sent
u ->> l: what was seen
```
The customer waits for everything down to "ten dishes". The two logs come after. Rules stand *before* the model and are not a part of what may be skipped: if the allergy facts do not arrive, show only dishes that are safe for all.
:::

::: quiz A dish was shown 4,000 times and ordered 12 times. Another one was shown 9 times and never ordered. Which one should disappear?
- [x] The first: we know a lot, and it is bad
- [ ] The second: 0% is less than 0.3%
- [ ] Both, since 12 orders and 0 orders are nearly the same
---
Nine showings say almost nothing. Even a very good dish with 10% gets no order in nine tries in about four of ten cases. Judge by what you know *and* by how much you know. Thompson sampling does exactly this.
:::

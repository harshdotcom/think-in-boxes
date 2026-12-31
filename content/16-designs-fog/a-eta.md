---
title: "Design: when does my lunch arrive?"
key: Arrival time
lead: "A small number on the screen, and the whole company hangs on it. It is a guess about a cook, a rider and a street, made before any of them has begun. The customer reads it as a promise."
hook: "The rider is there, the dal is not ready. Next time it is the other way round. Lunch leaves when the slower of the two is done, and that is why adding averages always promises too much."
links: "drift: rain, roadworks and new cooks make this model old within weeks; ml-or-not: the price of both mistakes chooses which number to show; streams: each event of an order changes the guess; d-rides: the same question for cars, together with finding a driver; experiments: a faster rider for me is a slower one for you; value-objects: a range with a lower and an upper end is one thing, not two numbers"
terms: "ETA = estimated time of arrival; quantile = the value that a given share stays below, P80 is met in 80% of the cases; residual model = a model that predicts only the error of another method; pinball loss = a measure that punishes too low and too high guesses with different prices; coverage = the share of cases in which the truth lies inside the promised range; conformal correction = widening a range by the misses seen on recent cases"
docs: "DeepETA: how Uber predicts arrival times, 2022 | https://www.uber.com/en-US/blog/deepeta-how-uber-predicts-arrival-times/; Deep learning for smarter ETA predictions, DoorDash, 2024 | https://careersatdoordash.com/?p=12607; Meal delivery and lateness, UCLA Anderson Review, 2020 | https://anderson-review.ucla.edu/meal-delivery; Conformalized quantile regression, 2019 | https://arxiv.org/abs/1905.03222v1"
---
```scene alt="On the left Bhola stirs a steaming pot and holds up a hand. On the right a rider waits on a scooter. Between them Maybe looks at a big clock and says 35 to 45."
const g=fog(); bhola(66,g,{look:'r',mood:'worried',pose:'carry'}); table(112,g,70,{h:46}); path('M122 '+(g-78)+'H172V'+(g-54)+'Q172 '+(g-49)+' 166 '+(g-49)+'H128Q122 '+(g-49)+' 122 '+(g-54)+'Z',{c:'ink',fill:'steel'}); [134,147,160].forEach(x=>path('M'+x+' '+(g-86)+'q-6 -9 0 -17q6 -8 0 -16',{c:'soft',w:3})); maybe(250,g,{look:'l',mood:'doubt',k:1.08,pose:'shrug',say:'35 to 45?'}); scooter(392,g);
```

::: why
A customer orders now and eats later. In between lies a wait that cannot be seen, and people bear waiting badly when they do not know how long. So we must say a number **before anything has happened**. Nobody has peeled an onion, no rider has been chosen. Whatever we say, reality will spread around it, because cooks and streets are not clocks. The task is not "find the right number", since there is none at this moment. The task is to know how wide the spread is, and to choose what to say about it.
:::

::: talk
bhola: The others write 25 minutes. Write 25!
juhi: And when it takes 40?
bhola sad: Then they call *me*.
:::

## Ask before you draw | ask | three moments, three questions, two prices

| Question | Answer | What follows |
| --- | --- | --- |
| When do we show it? | in the list of kitchens, at checkout, and until it is at the door | three ways to calculate, one meaning |
| How good must it be? | 80% arrive inside the range that was shown | we need the spread, not only the middle |
| Is too early as bad as too late? | no, late is far worse | aim above the middle |
| Who else uses it? | the dispatcher who calls the riders | that one needs the *honest* middle |
| How fresh? | a new guess after each event of the order | a stream |

How much worse is late? Researchers looked at a large Chinese delivery service. As UCLA reported in 2020, orders that came ten minutes late went with nearly three orders fewer in the month after, and ten minutes early with only 0.74 more. So there is an exchange rate: a late minute costs about four times what an early one brings.

## Do the sums | count | 300,000 cheap guesses a second for lists, 1,000 good ones

```py run
lists = 10_000  # first screens a second at the peak
kitchens = 30  # shown on each, every one with a time
orders = 1_000  # a second at the peak
events = 8  # accepted, cooking, ready, picked up, near ...

print(f"in lists:    {lists * kitchens:9,} guesses a second")
print(f"at checkout: {orders:9,}")
print(f"under way:   {orders * events:9,} events a second")
truth = 4_000_000
print(f"and {truth:,} true answers every day, after 40 minutes")
```

For the list a cheap guess must do: the kitchen's current average plus the distance, from memory. At checkout we take the good one. The last line is a gift that [fraud](@a-fraud) does not have: the truth arrives the same afternoon.

## The contract | contract | a range, its reason, and a last moment

```http
GET /eta?kitchen=7&to=te7u9&items=3 HTTP/1.1

HTTP/1.1 200 OK

{"from": 35, "to": 45, "middle": 38,
 "model": "eta-23", "guess": "G-51c0", "good_until": "12:07:00"}
```

The app shows `from` and `to`. The dispatcher uses `middle`. Two readers with two needs get two numbers, and nobody has to calculate backwards. `good_until` says when to ask again, and `guess` ties the promise to the truth later. Work with moments in time ("12:47") inside the system, and with minutes only on the screen. A "38 minutes" that waited two minutes in a queue is wrong.

## Lunch leaves when the slower one is done | parts | the average of a maximum is more than the maximum of averages

```time unit=min max=50 alt="One order. The kitchen accepts for 3 minutes, cooks until 21. The rider is called at 8 and arrives at 18, waits until 21. Then the drive until 36 and the stairs until 39." cap="One order. The rider waited three minutes. In another order the food waits."
"Kitchen" 0..3 "" n
3..21 "cooks" g
"Rider" 8..18 "comes" b
18..21 "" v
"Road" 21..36 "drives" b
"Door" 36..39 "" y
at 21 "both are there"
at 39 "lunch"
```

It is tempting to add averages: cook 20, drive 15, door 3. But the handover happens at the **later** of two moments. Even if both are at 20 on average, the later one is not:

```py run hl="max(cook, rider)"
import random
from statistics import mean, quantiles

rng = random.Random(3)
handover, total = [], []
for _ in range(100_000):
    cook = rng.gauss(20, 6)
    rider = rng.gauss(20, 6)  # the dispatcher aims at 20 as well
    handover.append(max(cook, rider))
    total.append(handover[-1] + rng.gammavariate(6, 2.5) + 3)

cuts = quantiles(total, n=100)
print(f"adding averages:  {20 + 15 + 3} minutes")
print(f"true average:     {mean(total):.1f}")
print(f"  of it handover: {mean(handover):.1f}")
print(f"8 of 10 are done: {cuts[79]:.1f}")
print(f"later than 38:    {sum(t > 38 for t in total) / len(total):.0%}")
```

More than three minutes come from nowhere, only because two uncertain things wait for each other. The more partners must be ready at the same time, the worse it gets. (Your meetings start late for the same reason.) So simulate, or let a model learn the total, but never add the averages.

::: trade One model, or one for each part?
- One for the total | learns the waiting by itself, fewest errors in the end | cannot say *why*, and does not help the dispatcher | the number before the order
- One for each part (cook, rider, road, door) | each can be repaired and tested alone, and be updated when a part is over | the parts must be joined with care for the maximum | orders under way
- A route from the map, and a model for its **error** | the map knows bridges and one-way streets, the model knows stairs and rain | two systems to run | the road part, nearly always
:::

Uber described the third way in 2022. A routing engine adds up the streets, and a network predicts the **residual**, the gap between that sum and what really happened. It must answer within a few milliseconds, since no other model at Uber is asked more often.

## Let it grow | boxes | a table, a correction, a stream, and the truth of the afternoon

```arch gx=52 alt="The design grows in four steps: an ETA service with a table of kitchen averages and a map; then a model that corrects them; then order events flow through a stream that asks again and tells the app; then guesses are joined with arrivals for training and for a quick correction."
step "Version one: the kitchen's average of the last week, plus the route from the map. It is honest, and it is the baseline."
u: client "App" @0,1
e: app "ETA service" @1,1
k: cache "Kitchens" "averages,\nlast hour" @1,0
r: ext "Map" "route" @1,2
u -> e
k -> e
e -> r
step "A model looks at 40 facts and answers with three numbers: P10, P50 and P90. It gets the map's route as one of the facts."
m: model "ETA model" "P10, P50, P90" @2,1
e -> m
step "After the order the world sends news: accepted, ready, picked up, positions. Each event makes the guess narrower."
l: log "Order events" @4,1
s: worker "Stream" "asks again,\ntells the app" @3,1
l -> s
s -> m
step "Arrivals close the circle. Every hour a small correction, every week a new model."
j: cron "Guess and truth" "joined" @3,2
l ~> j {from=b to=r}
j ~> m "errors" {from=l to=b}
```

The kitchen's load is the strongest live fact: orders waiting *now*, compared with how many it usually finishes in ten minutes. Then the hour, the dish (biryani is patient, dosa is not), rain, floor and gate of the customer's building.

## A range you can keep | quantiles | the price of late against early chooses the number

The times have a long tail to the right: nothing takes 5 minutes, some things take 90. DoorDash found in 2024 that a bell curve does not fit such data, and works on predicting a whole distribution in place of one number.

```chart x="minutes until lunch" y="orders" xmax=80 max=1.15 h=230 alt="A hill that rises steeply from 20, has its top at about 35 and falls slowly to the right. Marks at P10, P50 and P90." cap="The shape of a delivery time. The marks belong to this curve: they are its real P10, P50 and P90."
fn y 15.05..80: ((x-15)/20)**4*2.718281828**(-(x-15)/5+4) "how often"
at x 27.2 "P10" g
at x 38.4 "P50" b
at x 55 "P90" r
```

How does one train a model for "P80"? Not with the usual squared error, which pulls to the average. With the **pinball loss**: a minute too low costs 0.8, a minute too high costs 0.2. The best answer under these prices is exactly the 80% point. That is the [dal rule](@ml-or-not) again, and with "four times worse" it gives `4 / (4 + 1) = 80%`.

```py run type as=ball hl="return share"
import random


def pinball(truth: float, guess: float, share: float) -> float:
    if truth > guess:
        return share * (truth - guess)  # we were too quick: late
    return (1 - share) * (guess - truth)


rng = random.Random(6)
times = [15 + rng.gammavariate(5, 5) for _ in range(20_000)]
for share in (0.1, 0.5, 0.8, 0.9):
    best = min(
        range(20, 80),
        key=lambda g: sum(pinball(t, g, share) for t in times[:4000]),
    )
    late = sum(t > best for t in times) / len(times)
    print(f"P{share * 100:.0f}: say {best} minutes, {late:.0%} come later")
```

And on the day the monsoon starts? The model was trained on dry streets, its P90 is a P70 now. Here a cheap trick helps. Take the last few thousand orders whose truth is known, look by how much the upper end was missed, and add what is needed:

```py run after=ball hl="misses ="
def correction(truth: list[float], upper: list[float], want: float) -> float:
    misses = sorted(t - u for t, u in zip(truth, upper))
    return misses[int(want * len(misses))]


rainy = [t * 1.2 + rng.gauss(0, 2) for t in times]
upper = [55.0] * len(rainy)  # the model still says so
kept = sum(t <= 55 for t in rainy) / len(rainy)
extra = correction(rainy[:3000], upper[:3000], want=0.9)
after = sum(t <= 55 + extra for t in rainy[3000:]) / len(rainy[3000:])
print(f"promised 90%, kept {kept:.0%}")
print(f"add {extra:.0f} minutes, now kept {after:.0%}")
```

This is the idea of **conformal** prediction. Its paper proves that the share is kept, whatever the distribution looks like, as long as the recent cases are like the next ones. So take *recent* ones, and do it for each city. It repairs the width of the promise within an hour, without any training.

## While it is on its way | updates | narrower with each event, but do not let the number dance

After "picked up", cook and waiting are the past, and only the road is left. The range shrinks from 20 minutes to 4. But a number that changes each ten seconds (12, 14, 11, 13) makes people nervous. So the screen has a rule of its own: change only for a reason.

```py run hl="abs(guess - shown) >= 3"
def screen(guesses: list[int], promised: int) -> list[str]:
    shown, texts = guesses[0], []
    for guess in guesses:
        late = guess > promised >= shown
        if abs(guess - shown) >= 3 or late:
            shown = guess
            texts.append(f"{shown}" + (" (later, sorry!)" if late else ""))
    return texts


raw = [38, 39, 37, 38, 40, 41, 40, 42, 46, 45, 47, 46, 44, 45]
print(f"{len(raw)} guesses, the screen changes to:", screen(raw, 45))
```

If the promise will be broken, say so **early**, once, with the new time. An honest "ten minutes later" at 12:20 is a small thing. Silence until 12:50 is not.

## How do you know it is good? | evaluation | the middle, the coverage, and the really bad ones

| Mark | Tells you | Beware |
| --- | --- | --- |
| Average error of the middle | is the model good at all? | is blind for the direction |
| Coverage: share inside the range | is the promise kept? | a range of 10 to 90 minutes keeps every promise, so watch the width too |
| Share more than 20 minutes late | how many people are really angry | rare, needs many orders |
| All three by city, hour, kitchen size, rain | who pays for the good average | small groups are noisy |

Then an [experiment](@experiments). If only the *words* change, the coin is thrown for each customer. If the dispatcher works with the new number, riders are shared, and it must be a switchback by city.

::: gadbad The best model of all time
In March the average error falls by two minutes. Nobody has changed the model much. The team celebrates. In the same weeks complaints about lateness go up. What did Gadbad whisper to the riders?
---
"Press *delivered* when you turn into the street." In February Dabba began to pay a bonus for punctual riders. Now the button is pressed three minutes early. The *truth* in the table is wrong, the model learns from it, and its guesses agree wonderfully with a lie.

A label that somebody is paid for will bend. So measure the arrival in a second way: the position of the phone at the door, or how long it stood still, or the customer's "I have it". Compare both for a sample. If the gap between button and position grows, you have found it. And look at a mark that nobody inside can press: complaints.
:::

::: bhola Write twenty-five
"The others write 25 minutes and get the orders. We write 35 to 45 and are honest and poor!" What do you propose?
---
A short number wins the order today and loses the next three. That is a trade between two times, so it can be measured: half of the customers see P50, half see P80, and you count orders for **eight weeks**, not clicks for two days. Then there is a third way, better than both: be faster. The same model shows where the minutes are. If the rider waits five minutes on average, call them later, and they carry one more order. If one kitchen has a tail of 90 minutes, put it lower in [the list](@a-recommend) at the peak. A good forecast is worth more inside the company than on the screen.
:::

## What they may ask next | defend | the map knows streets, the model knows people

::: ask Why not take the time from the map and add 20?
That is version one, and it is not bad. It fails where the money is: in rain, at one o'clock, on the ninth floor, and in the kitchen that is in trouble today. The map does not know any of this. But keep it as an input, because the model would need years to learn what a bridge is.
:::

::: ask A new kitchen has no history. What do you say?
The average of similar kitchens in the area (same cuisine, same size), with a wider range. With each order its own history gets more weight: after 10 orders half, after 100 nearly all. "We do not know yet" is a **width**, not a wrong number.
:::

::: ask Does the guess change the world?
Yes. If the dispatcher believes "ready in 20", the rider comes at 20, and a cook who sees a rider waiting gets faster. If the list shows long times for a full kitchen, fewer people order there, and it gets faster too. So the log must hold what we showed and did, or the next model learns [the effect of its own words](@training-data).
:::

::: draw One order, four promises
Draw a line of time for one order and write above it what the app shows at each of these moments: checkout, accepted, picked up, two minutes away. How wide is each range? Where does the first *bad* news belong?
---
```time unit=min max=50 alt="Ranges of arrival at four moments: at checkout from 32 to 46, after acceptance from 33 to 43, after pick up from 36 to 40, two minutes away from 38 to 39. Pick up happens at 22." cap="From top to bottom: what we believe about the arrival, at four moments. Lunch came at 39. Each event cuts off a part of the doubt."
"checkout, at 0" 32..46 "35 to 45" y
"accepted, at 3" 33..43 "35 to 43" y
"picked up, at 22" 36..40 "38" g
"near, at 36" 38..39 "" g
at 22 "pick up"
```
The bad news belongs to the moment when the *kitchen* is late, before the pick up, since that is where most of the doubt sits. After the pick up not much can go wrong, and not much can be repaired.
:::

::: quiz Cook and rider each need 20 minutes on average, and both vary. When do they hand over the box, on average?
- [ ] After 20 minutes
- [x] After more than 20 minutes
- [ ] After less than 20, since one is often early
---
The early one has to wait, so an early finish is lost and a late one counts fully. The average of the later one is above both averages. The more they vary, the more you lose.
:::

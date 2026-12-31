---
title: "Availability: counting the nines"
key: Availability
lead: "How often does it work when somebody asks? Boxes in a row make the answer worse, boxes side by side make it better, and a short repair is worth as much as a rare failure. All of it is school arithmetic."
hook: "Two servers, so one may fail. Both hang on the same plug, so one tug takes both. Counting boxes is not enough. You must also look at what they share."
links: "requirements: where the promise comes from; partial-failure: what a failure looks like when it is only half a failure; replication: two copies of data side by side; circuit-breakers: how a broken neighbour does not pull you down; regions: the most expensive way to stand side by side; guardrails: the same thinking for a box that answers but answers wrongly"
terms: "availability = the share of requests that get a good answer; nines = 99.9% is called three nines; redundancy = having more than one, so that one may fail; common cause = one event that breaks things which were meant to fail separately; MTBF = mean time between failures; MTTR = mean time to repair; SLI = service level indicator, what you measure; SLO = service level objective, the value you aim for; SLA = service level agreement, the promise in a contract, with a penalty; error budget = the failures that the SLO still allows"
docs: "Embracing Risk, Google SRE book | https://sre.google/sre-book/embracing-risk/; Service Level Objectives, Google SRE book | https://sre.google/sre-book/service-level-objectives/; The Calculus of Service Availability, ACM Queue, 2017 | https://queue.acm.org/detail.cfm?id=3096459; Availability with dependencies, AWS whitepaper | https://docs.aws.amazon.com/whitepapers/latest/availability-and-beyond-improving-resilience/availability-with-dependencies.html"
---
```scene alt="At night two green servers stand side by side, both connected by cables to one single socket. Gadbad, grinning, reaches for the plug with pliers. Bhola in the back holds a paper that says two."
const g=night({moon:420}); bhola(60,g,{look:'r',mood:'proud',pose:'hold',hold:'2 servers!'}); hands(165,g,{n:1,look:'r',mood:'happy'}); hands(240,g,{n:1,look:'r',mood:'happy'}); box(318,g-40,40,40,'',{fill:'steel'}); circle(332,g-20,4,{fill:'dark'}); circle(345,g-20,4,{fill:'dark'}); cable([188,g-24],[318,g-28]); cable([262,g-16],[318,g-14]); gadbad(420,g,{look:'l',mood:'grin',cut:1,pose:'point',say:'Only one plug?'});
```

::: why
Every machine fails sometimes: a disk wears out, a cable is pulled, a new version has a bug. With one machine that is a rare event. With a thousand machines it is an ordinary Tuesday. You cannot make failures go away, you can only decide **what the customer notices**.

Two facts of arithmetic help. If you need *all* of several things, the chance that all work is a product, and it gets smaller with each one. If *any* of several is enough, the chance that all fail is a product, and that gets smaller too. A design is a mix of the two.
:::

## What the nines mean | nines | each nine allows ten times less trouble

```py run
YEAR, MONTH = 365 * 24 * 60, 30 * 24 * 60


def span(minutes: float) -> str:
    if minutes >= 48 * 60:
        return f"{minutes / 60 / 24:6.1f} days   "
    if minutes >= 60:
        return f"{minutes / 60:6.1f} hours  "
    return f"{minutes:6.1f} minutes"


print("            a year           a month")
for a in (0.99, 0.999, 0.9995, 0.9999, 0.99999):
    print(f"{a:8.3%}  {span(YEAR * (1 - a))}   {span(MONTH * (1 - a))}")
```

Hold on to two rows: **99.9% is about 43 minutes a month**, and **99.99% is about 4 minutes**. Four minutes is less than a person needs to wake up, find the laptop and read the message. So from four nines on, you cannot count on a human for the repair. The system must heal itself. That one step changes the design more than any other.

But minutes are a poor measure. Which ten minutes?

::: predict Dabba is down for ten minutes, exactly at the lunch peak, when one city sends 10 orders a second. Measured in time, the day was 99.3% good. How good was it, measured in orders?
---
10 × 600 = 6,000 of 40,000 orders failed: **85%**. The same ten minutes at four in the morning would have cost nearly nothing. So count **requests**: good answers divided by all valid questions. This also works when only some customers have trouble, and in a large system that is the usual case.
:::

## In a row | series | needed together: multiply, and it gets worse

A customer's order needs the load balancer **and** the service **and** the database **and** the payment company.

```arch alt="Four boxes in a row, each with its availability: Gate 99.99, order service 99.9, Ledger 99.95, payment company 99.9. Together about 99.74 percent."
u: client "Order" @0,0
g: gate "Gate" "99.99%" @1,0
a: app "Order service" "99.9%" @2,0
d: db "Ledger" "99.95%" @3,0
p: ext "Payments" "99.9%" @4,0
u -> g
g -> a
a -> d
d -- p "and" {straight}
```

0.9999 × 0.999 × 0.9995 × 0.999 = **0.9974**. For small numbers you may add the failures instead: 0.01 + 0.1 + 0.05 + 0.1 = 0.26% bad. That is nearly two hours a month, and every part kept its promise.

Two lessons. You cannot be better than something you **always need**. And each new box in the row makes it worse. Google's engineers use a rule of thumb: whatever you depend on should be better than you by **one more nine**. Where it is not, you must stop needing it all the time.

::: exercise Stop needing it
Payments fail 0.1% of the time. Without them no order goes through. What can the order service do so that a silent payment company does not mean "no lunch"?
---
Accept the order, mark it "payment open", and charge the card later, when the company answers again. The row gets shorter by one box: 0.9999 × 0.999 × 0.9995 = 99.84%.

The price: some cards will be refused after the lunch is eaten. Bhola can put a number on it. If payments fail 0.1% of the time and 2% of those cards are refused, then 2 in 100,000 lunches are lost. He will like this trade. Turning a **hard** dependency (needed always) into a **soft** one (needed at some time) is one of the best tools in this course. You will meet it again in [queues](@queues) and [sagas](@sagas).
:::

## Side by side | parallel | any one is enough: multiply the failures

Two servers, each good 99% of the time, and one is enough. Both are bad at once in 0.01 × 0.01 = 0.0001 of the time. So together: **99.99%**. Two poor servers made one very good one. A third gives 99.9999%.

It is so good that you should smell something. The sum is right only if the failures are **independent**, and two real servers share a lot.

```strip alt="Three panels: two servers happy side by side; Gadbad pulls the one plug they share; both servers are knocked out, and Bhola looks shocked."
cap: Two servers. On paper 99.99%.
const g=night({y:200,moon:0}); hands(100,g,{n:1,mood:'happy'}); hands(200,g,{n:1,mood:'happy'}); sign(150,g,'99.99%',{fill:'g',h:110});
---
cap: They share one plug, one configuration, one new version.
const g=night({y:200,moon:0}); box(60,g-40,40,40,'',{fill:'steel'}); circle(75,g-20,4,{fill:'dark'}); circle(87,g-20,4,{fill:'dark'}); cable([100,g-22],[150,g-30],{cut:1}); gadbad(215,g,{look:'l',cut:1,mood:'laugh'});
---
cap: Both are gone in the same second.
const g=night({y:200,moon:0}); hands(75,g,{n:1,mood:'dizzy'}); hands(150,g,{n:1,mood:'dizzy'}); bhola(240,g,{look:'l',mood:'shock',pose:'hips'});
```

This is a **common cause**: one event that takes several "independent" things at once. The same power line, the same bad release, the same expired certificate, the same full disk that filled at the same speed. Put it into the sum:

```py run hl="shared + (1 - shared)"
def group(one: float, copies: int, common: float) -> float:
    """Availability if a share `common` of the failures hits all copies."""
    bad = 1 - one
    shared = bad * common
    own = (bad - shared) / (1 - shared)
    return 1 - (shared + (1 - shared) * own**copies)


print("copies   independent   10% common   1% common")
for copies in (1, 2, 3, 5):
    row = [group(0.99, copies, c) for c in (0.0, 0.10, 0.01)]
    print(f"{copies:4}     {row[0]:11.6%}   {row[1]:.4%}      {row[2]:.4%}")
```

With only one failure in ten shared, the second copy still helps a lot, and all further copies help **nothing**: you are stuck at 99.9%. Then the next rupee belongs not to a sixth server but to what they share: another building, another power line, a release that goes to one server first.

::: sim nines Build a chain
Put five parts in a row and give each some copies. Try to reach 99.99% for the whole. Then raise the failures that hit all copies at once, and see when one more copy stops helping.
:::

## Fail rarely or repair quickly | MTTR | halving the repair is as good as halving the failures

> availability = time between failures ÷ (time between failures + time to repair)

A server that fails once in 1,000 hours and takes 1 hour to repair: 1000 ÷ 1001 = 99.9%. You get 99.99% either with a machine that fails ten times less often, or by repairing in 6 minutes. The first is very hard to buy. The second is mostly a matter of design and practice.

Most of "repair" is not repairing:

```time unit=min max=60 alt="An outage of 55 minutes: 12 until the alarm, 10 until somebody looks, 25 to find the cause, 8 to go back to the old version. Below, an automatic version: 1 minute to detect and 2 to switch over."
"By hand" 0..12 "nobody knows" r
12..22 "who?" v
22..47 "looking for the cause" y
47..55 "undo" g
"By design" 0..1 "" r
1..3 "switch to the copy" g
```

(Example values.) Look at where the minutes are. A good alarm saves 11. A habit of *first undo, then search for the cause* saves 25. That is why later lessons spend so much time on [health checks](@load-balancing), [watching](@observability) and [releases that can be taken back](@deploys): they are the cheapest nines.

## A budget for failure | error budget | 100% minus the goal is yours to spend

Three short words that are often mixed up:

| | It is | At Dabba |
| --- | --- | --- |
| **SLI**, indicator | what you measure | share of orders answered correctly within 1 second |
| **SLO**, objective | the goal for it, over a time | 99.9% over 30 days |
| **SLA**, agreement | a contract, with a penalty | offices pay 10% less for a month below 99.5% |

The SLA is looser than the SLO on purpose, so that an alarm rings before a lawyer calls.

Now a change of view. If 99.9% is the goal, then 0.1% **may** fail. One city takes 1,200,000 orders in 30 days, so 1,200 of them may go wrong. This is the **error budget**. It belongs to you, and you may spend it: on a daring release, on moving a database, on learning.

```chart x="day of the month" y="error budget left, %" alt="The budget falls slowly from 100 percent, drops from 85 to 40 on day 9 after a bad release, falls slowly on and reaches zero on day 24." h=250 xmax=30 max=100
line y: 0,100 4,93 8,85 9,40 14,31 19,18 24,0 "one bad month"
at x 9 "bad release"
at x 24 "stop releasing"
```

While there is budget, release as often as you like. When it is gone, only repairs go out until it recovers. In this way one number ends the old quarrel between those who want to change things and those who want peace. Google describes this in its SRE book, where an SLO is even something not to *exceed* too much: a lock service there was so reliable that others forgot it could fail. So when a quarter had passed without trouble, its keepers took it down on purpose for a while.

::: bhola One hundred percent
"Why do we plan to fail? Write 100% in the contract. We are not lazy people." What do you tell him?
---
First, nobody can buy it. The customer's own phone and network fail more often than we do. A person whose connection works 99% of the time cannot tell our 99.99% from 99.999%. Second, the price. Each further nine can cost many times what the last one did: a second building, then a second city, people awake at night, and slower changes. Third, at 100% the budget is zero, and with a budget of zero we may never change anything again.

So ask him the useful question: *how many rupees does one lost minute at lunch cost?* At 10 orders a second and ₹20 profit for each, it is ₹12,000. Now compare it with the price of the next nine.
:::

::: trade How much do you stand side by side?
- One machine and a good backup | cheap, nothing to keep in step | hours of repair, and the data since the last backup | an office tool, a first version
- Several machines in one zone | a dead machine goes unnoticed | the building is a common cause | most things of medium importance
- Several zones of one region | a building may burn | each write waits about 1 ms for the other building, and traffic between zones is often charged | the usual choice for what earns money
- Several regions | a whole city may go dark | copies that disagree for a moment, or slow writes; double the machines; hard to practise | it must never stop, or customers are on two continents
:::

::: gadbad The helper that was needed
The order service asks a small "recommendations" service for a dessert to show. It is up 99% of the time. "It is only a nice extra", you said. I made it answer *very slowly*. Not dead, only slow. What happens to the orders?
---
If the order service waits for it without a limit, all its threads soon stand in line for a dessert, and no order goes through ([Little's law](@queueing) again). The nice extra was a **hard dependency**, and nobody had noticed: on paper your service just fell to below 99%. To make it really optional, three things must be built. Stop waiting after, say, 100 ms. Show a fixed dessert, or none. And *try it*: switch the thing off on a quiet morning and see whether lunch still works. A dependency is optional only when you have tested that it is.
:::

::: draw Where do you put the second one?
You have Gate (99.99%), one order server (99.5%) and one Ledger (99.9%). You may add **one** machine. Draw where it goes and compute the whole, before and after.
---
```arch alt="Gate leads to two order servers side by side, both 99.5 percent, together 99.9975; both use Ledger with 99.9. Together about 99.89 percent."
c: client "Order" @0,1
g: gate "Gate" "99.99%" @1,1
a: app "Order server" "99.5%" @2,0
b: app "A second one" "99.5%" @2,2 {c=y}
d: db "Ledger" "99.9%" @3,1
c -> g
g -> a
g -> b
a -> d
b -> d
```
Before: 0.9999 × 0.995 × 0.999 = **99.39%**, more than four hours a month. After: the pair gives 1 − 0.005² = 99.9975%, and the whole is 0.9999 × 0.999975 × 0.999 = **99.89%**, about 49 minutes a month. The second one goes next to the weakest box in the row.

Now Ledger is the weakest. A second Ledger is far harder than a second server, since the two must agree on every order. That is what [part 4](@partial-failure) is about.
:::

::: quiz A page needs five services, each 99.9% available and independent. How available is the page?
- [ ] 99.9%, like its parts
- [x] About 99.5%
- [ ] 99.99%, because five are more than one
---
They are needed together, so multiply: 0.999⁵ = 0.995. Or add the failures: 5 × 0.1% = 0.5%. Five would help only if *any one* of them were enough.
:::

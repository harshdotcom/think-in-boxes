---
title: "Experiments: ask the customers, not the test set"
key: Experiments
lead: "A model that wins at home can lose on the street. An A/B test gives two random groups two versions at the same time and counts what people do. It is simple to start and full of quiet ways to fool yourself."
hook: "Same street, same hour, same rain. A coin decides who eats from which Maybe. What differs in the end can only come from the version, or from luck. The rest of this lesson is about luck."
links: "serve-predictions: shadow and canary come before the test and protect it; ml-metrics: the offline mark decides who may enter the test; llm-evals: the same noise, with fifty cases in place of a million; training-data: a test with random groups is the cleanest training data you will ever get; gateway: the place that can send a customer to one version and keep them there; observability: an alarm that looks every minute has the peeking problem too"
terms: "A/B test = two random groups get two versions at the same time, and the outcomes are compared; control = the group with the old version; statistical power = the chance to notice an effect that is really there; confidence interval = the range of true effects that fit the data well; peeking = looking at a running test and stopping as soon as it looks good; guardrail metric = a number that may not get worse, whatever the goal does; sample ratio mismatch (SRM) = the groups do not have the sizes you ordered, a sign of a broken test; interference = what one group does changes the results of the other; switchback = the whole city changes between the versions in short random periods"
docs: "Trustworthy Online Controlled Experiments, chapter 1, 2020 | https://www.cambridge.org/core/services/aop-cambridge-core/content/view/701E908D3B64F6948FDCE242465B1862/9781108724265c1_3-25.pdf/introduction-and-motivation.pdf; Diagnosing sample ratio mismatch, Microsoft, 2020 | https://www.microsoft.com/en-us/research/articles/diagnosing-sample-ratio-mismatch-in-a-b-testing/; Switchback tests under network effects, DoorDash, 2018 | https://careersatdoordash.com/?p=78; Peeking at A/B tests, summary of the 2017 paper | https://blog.acolyer.org/2017/09/28/peeking-at-ab-tests-continuous-monitoring-without-pain/"
---
```scene alt="Juhi stands in the middle and tosses a coin. On the left a customer looks at one Maybe with a 7, on the right another customer looks at a second Maybe with an 8. Everything else is the same on both sides."
const g=fog(); maybe(62,g,{look:'r',mood:'happy',pose:'give'}); text(62,g+24,'version 7',{size:15}); person(150,g,{i:1,look:'l',mood:'happy'}); juhi(240,g,{look:'r',mood:'calm',pose:'cheer'}); circle(240,34,17,{fill:'y'}); text(240,40,'₹',{size:17,b:1,c:'dark'}); person(330,g,{i:2,look:'r',mood:'happy'}); maybe(418,g,{look:'l',mood:'happy',pose:'give'}); text(418,g+24,'version 8',{size:15});
```

::: why
You want to know what the new version *causes*. For that you would have to see the same customer on the same day twice, once with each version. Nobody can. "Last week 20%, this week 22%" does not help either: this week it rained, the film festival began, and Bhola lowered the price of dal. But if a **coin** divides many people into two groups, then rain, festival and dal hit both groups alike. Only one difference is left that is not chance. And chance has a size that one can calculate.
:::

::: talk
bhola happy: The new model has better marks. Switch it on!
juhi: Better marks at home. I want to see what customers do.
gadbad grin: Look every morning. And stop when you like what you see!
:::

At Microsoft only about a third of the tested ideas improved the number they were made for, says the standard book on the subject. In mature products like Bing and Google it was 10 to 20% for some measures. These were ideas of good people who all believed in them.

## A coin that remembers | assignment | hash the experiment's name together with the customer

The coin must give the same answer tomorrow, or Asha sees prices jump. So take a **hash**, as in [the switch](@serve-predictions). One detail decides whether two tests may run at once:

```py run type hl="{test}:{customer}"
import zlib


def group(test: str, customer: int) -> str:
    ticket = zlib.crc32(f"{test}:{customer}".encode()) % 100
    return "new" if ticket < 50 else "old"


def careless(test: str, customer: int) -> str:
    return "new" if zlib.crc32(str(customer).encode()) % 100 < 50 else "old"


for coin in (careless, group):
    new_eta = [c for c in range(100_000) if coin("eta", c) == "new"]
    both = sum(coin("ranking", c) == "new" for c in new_eta)
    print(f"{coin.__name__:8} new in both tests: {both / len(new_eta):.0%}")
```

With the careless coin, everybody who has the new arrival times also has the new ranking. You can never tell which of the two helped. With the name in the hash each test throws its own coin, and the other test is equally present in both groups.

```arch alt="The app asks the assignment by hash. It goes to version 7 or version 8. The moment of showing is written to a log, orders go to the same log, and a daily job compares the groups."
a: client "Customer app" @0,1
c: gate "Coin" "test + customer" @1,1
o: model "Version 7" "control" @2,0
n: model "Version 8" @2,2
l: log "Log" "who really saw what,\nand who ordered" @3,1
j: cron "Compare" "goal, guardrails,\ngroup sizes" @4,1
a -> c
c -> o "half" {from=t to=l}
c -> n "half" {from=b to=l}
o ~> l {from=r to=t}
n ~> l {from=r to=b}
l -> j
```

Compare *all people who were assigned at that moment*, not those who "used the feature properly". As soon as people choose themselves into a group, the coin is gone.

## Luck has a width | noise | twins differ too, and the width can be calculated

Before you compare two versions, compare one version **with itself**. This is an A/A test. Of the customers who open the app, assume 20% order.

```py run as=luck hl="2 * p * (1 - p) / n"
import random
from math import sqrt

rng = random.Random(4)
n, p = 10_000, 0.20  # customers in each group, share who order

gaps = []
for _ in range(2_000):
    a = rng.binomialvariate(n, p) / n
    b = rng.binomialvariate(n, p) / n
    gaps.append(b - a)
gaps.sort()
print(f"95% of the twins lie between {gaps[50]:+.2%} and {gaps[-51]:+.2%}")

one_step = sqrt(2 * p * (1 - p) / n)  # the standard error
print(f"calculated: {-1.96 * one_step:+.2%} to {1.96 * one_step:+.2%}")
```

Two identical versions, ten thousand customers each, and one looks a whole point better: 21 against 20%. That is "5% more orders", out of nothing. So a result is never one number. It is the gap **plus and minus** this width, the **confidence interval**. If zero lies inside, twins could have done this too.

## How many customers? | sample size | half the effect needs four times the people

To notice an effect it must stand out of the width. The width shrinks with the *root* of the number of people. If you want to find a true effect in 80% of the cases (this is the **power**) and be fooled by twins in only 5%, the effect must be about 1.96 + 0.84 = 2.8 steps wide. Solve that for `n`:

`n for each group ≈ 2 × 2.8² × p(1-p) / gap² ≈ 16 × p(1-p) / gap²`

```py run
p = 0.20  # now 20% of the visitors order
visitors = 200_000  # a day, one city; both groups together
print("wanted change   people per group     days")
for change in (0.10, 0.05, 0.02, 0.01, 0.005):
    gap = p * change
    people = 16 * p * (1 - p) / gap**2
    print(f"{change:+13.1%}  {people:17,.0f}  {2 * people / visitors:7.1f}")
```

```chart x="change you want to notice, %" y="people per group, thousands" xmax=10 max=700 h=230 alt="A curve that falls steeply: 640 thousand people for a change of 1 percent, 160 thousand for 2 percent, 26 thousand for 5 percent."
fn y 0.96..10: 640/(x*x) "16 p(1-p) / gap²"
at x 2 "160,000" b
at x 5 "25,600" g
```

Do this sum **before** the test. If the answer is "two years", do not start. Choose a bolder change, or a measure with less noise. And even if the sum says "half a day", run for whole weeks: Sunday's customers are not Tuesday's. The same people also come back, so the second day brings fewer *new* ones than the first.

## The pot you keep opening | peeking | each look is one more chance to be fooled

Now the most common mistake. The test runs for 20 days, the numbers are on a page, and everybody looks each morning. When it is "significant", somebody stops it. We try it with twins, so every win is false:

```py run after=luck hl="worst = sorted || strict ="
def daily_scores(days: int = 20, visitors: int = 5_000) -> list[float]:
    a = b = 0
    scores = []
    for day in range(1, days + 1):
        a += rng.binomialvariate(visitors, p)
        b += rng.binomialvariate(visitors, p)
        seen = day * visitors
        step = sqrt(2 * p * (1 - p) / seen)
        scores.append(abs(b - a) / seen / step)
    return scores


tests = [daily_scores() for _ in range(4_000)]
at_end = sum(t[-1] > 1.96 for t in tests) / len(tests)
print(f"look once, on day 20:   {at_end:.0%} false winners")
for looks in (5, 10, 20):
    fooled = sum(max(t[:looks]) > 1.96 for t in tests) / len(tests)
    print(f"look on each of {looks:2} days: {fooled:.0%} false winners")

worst = sorted(max(t) for t in tests)
strict = worst[int(0.95 * len(tests))]
print(f"limit for 20 looks in place of 1.96: {strict:.2f}")
```

Nothing is wrong with looking. Wrong is **stopping at the first good look** with a limit that was made for one look. The last line shows a way out: demand more on each morning.

::: trade May we look earlier?
- Fix the end, decide only then | smallest number of people, simplest to explain | you wait, even if it is clear on day 3 | the test lasts one or two weeks
- A stricter limit for a planned number of looks (group sequential) | a big win or a disaster is seen early | a small effect needs more people | long or risky tests
- Always-valid p-values | look whenever you like, stop whenever you like | wider intervals, so longer tests for the same effect | a platform where hundreds of people look all day
:::

For *harm* use another rule. The alarm that stops a bad version may ring early and too often. A good version stopped by mistake costs a week. A bad one left running costs customers.

::: bhola One of them is green!
"The orders did not change. But look here: customers with an old phone, in the evening, ordered 9% more! It is significant!" There were 40 such rows on the page. What do you say?
---
With 40 rows and a limit of 5%, twins would give `40 × 0.05 = 2` green ones on average. We found one. So this row is no result. It is an **idea**. Write it down, and make a new test for these customers alone, with fresh data. If you want to judge 40 rows at once, each has to pass a much stricter limit (5% divided by 40 is the simplest one, called **Bonferroni**). That is why you name the *one* goal before the start.
:::

## One goal and several guards | guardrails | one number decides, the others may only stop it

| Role | Example for a new ranking | What it does |
| --- | --- | --- |
| Goal, exactly one | orders per customer in two weeks | decides |
| Guardrails | refunds, answer time, complaints, crashes, income of small kitchens | may only stop the test |
| Diagnosis | clicks, place of the ordered dish | explains, never decides |

Choose the goal with care. A bug in Bing once showed much worse search results ([a talk by its test team, 2012](https://ai.stanford.edu/~ronnyk/2012-09ACMRecSysNR.pdf)). Queries per user went **up** by more than 10% and income by more than 30%, since people had to search again and clicked on more advertisements. By these two numbers the bug was the best idea of the year. Their better goal is *sessions per user*: do people come back?

And before you read any result, look at the most boring number of all: the sizes of the groups.

::: gadbad The smaller group wins
You ordered 50 to 50. The log shows 100,000 customers with the old version and 98,400 with the new one, and the new one has 3% more orders per customer. Bhola wants to celebrate. What does Gadbad want?
---
```py run hl="score ="
from math import sqrt

old, new = 100_000, 98_400
total = old + new
score = abs(new - total / 2) / sqrt(total * 0.5 * 0.5)
print(f"{score:.1f} steps from an even split")
```
More than three and a half steps away: a fair coin does that about once in 3,000 tests. So it is far more likely that the coin is not fair, or that some rows are lost. Perhaps version 8 crashes on old phones before the log is written. Those customers, who order less anyway, are missing, and the rest looks better.

This is called **sample ratio mismatch**. Throw the result away, however nice it is, and find the hole. Microsoft found it in about 6% of its tests (2020). In one of them a version seemed to *lose*, because its most active users were taken for robots and filtered out.
:::

## When the groups touch | interference | shared riders: one group's gain is the other's loss

The coin works only if my version does not change *your* evening. In a city with a hundred riders it does. Say version 8 calls the rider two minutes earlier. The nearest riders are now taken by group B, and group A gets those who are far away.

```chart y="minutes until lunch arrives" max=50 h=230 alt="Bars: all customers with the old version 40 minutes. In the test the old group has 44 and the new group 36. All customers with the new version: 40 minutes again." cap="An invented example. The test promises eight minutes. The truth is zero: riders were only moved from one group to the other."
bar "all old" 40 n "40"
bar "test: old" 44 r "44"
bar "test: new" 36 g "36"
bar "all new" 40 n "40"
```

This is **interference**. It appears wherever people share something: riders, tables, a budget, or each other in a chat. The cure is a larger coin. Not each customer gets a version, but the **whole city for half an hour**:

```time unit=min max=240 alt="Three cities, each divided into 30 minute periods. In each period the whole city has either the old or the new version, in random order." cap="A switchback test. Each block is thrown by its own coin. Blue is the new version."
"Mumbai" 0..30 "new" b
30..60 "old" n
60..90 "old" n
90..120 "new" b
120..150 "old" n
150..180 "new" b
180..210 "new" b
210..240 "old" n
"Pune" 0..30 "old" n
30..60 "new" b
60..90 "old" n
90..120 "old" n
120..150 "new" b
150..180 "old" n
180..210 "new" b
210..240 "new" b
"Nagpur" 0..30 "new" b
30..60 "new" b
60..90 "old" n
90..120 "new" b
120..150 "old" n
150..180 "old" n
180..210 "old" n
210..240 "new" b
```

DoorDash described this in 2018 for prices and riders, typically with periods of 30 minutes and regions about as large as a city. The price: you no longer have a million customers. You have some hundred **blocks**, and the sum for the sample size must count blocks. Between two blocks something is left over (riders on the way), so the first minutes of each block are often dropped.

::: draw A test for honest minutes
Dabba wants to show "35 to 45 min" in place of "38 min". Write down: who throws the coin (customer, order or city), the one goal, three guardrails, and how long. Do the groups touch each other?
---
```flow alt="Coin by customer, goal is orders per customer in 14 days, guardrails are complaints about lateness, cancelled orders and rider's idle time; first check the group sizes, then the guards, then the goal."
a: step "Coin per\ncustomer" @0,0
b: step "14 days,\nfixed" @1,0
c: ask "Sizes\n50 : 50?" @2,0
d: ask "Guards\nhold?" @3,0
e: ask "Goal: zero\noutside?" @4,0
x: err "Repair\nthe test" @2,1.3
y: err "Stop" @3,1.3
z: ok "Ship it" @4,1.3
a -> b
b -> c
c -> d "yes"
d -> e "yes"
c -> x "no"
d -> y "no"
e -> z "yes"
```
**By customer**, since only words on the screen change, and a person who sees both forms would be confused. The goal is orders per customer in 14 days, for a wide range may scare people today and earn their trust over two weeks. Guardrails: complaints about lateness, cancelled orders, calls to support. The groups hardly touch, because both use the same riders in the same way. If more people order, riders become scarce for all, but this effect is small.

And if zero lies *inside* the interval? Then you do not know "it does nothing". You know that the effect is smaller than what this test could see.
:::

::: quiz A test was planned for 14 days. On day 4 the new version is ahead, with p = 0.03. What do you do?
- [ ] Stop and ship it: below 0.05 is significant
- [ ] Stop it, because early results are always wrong
- [x] Let it run to day 14, unless a guardrail says harm
---
The 5% was calculated for one look, on day 14. If you stop on whichever day looks good, twins win far more often. Early results are not always wrong. They are only much less certain than the page says.
:::

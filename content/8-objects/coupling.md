---
title: "Coupling and cohesion: what must change together"
key: Coupling
lead: "Two words for one question: when I change this, what else has to change? Keep that number small between parts, and put what always changes together into the same part."
hook: "Bhola lifts one box and three others come along, because somebody tied them together. The neat stack beside them can be taken apart by hand."
links: "relationships: every line in that lesson is a coupling; encapsulation: hiding is how a coupling gets weaker; srp: cohesion as a principle; dip: turning a coupling around; services: the same two words for whole programs"
terms: "coupling = if changing one part forces a change in another, the two are coupled; cohesion = how much the things inside one part belong together; co-change = files that history shows were changed together; control flag = an argument that tells the other side what to do; afferent and efferent = arrows that come in and arrows that go out"
docs: "Structured Design, Stevens, Myers and Constantine, IBM Systems Journal, 1974, reprint | https://scrapbox.io/files/607d58d8fb61eb001eee7175.pdf; Reducing Coupling, Martin Fowler, IEEE Software, 2001 | https://www.martinfowler.com/ieeeSoftware/coupling.pdf; Mining Version Histories to Guide Software Changes, Zimmermann and others, ICSE 2004 | https://www.st.cs.uni-saarland.de/papers/icse2004/?lang=en"
---
```scene alt="On the left Bhola pulls one box up by a rope, and three other boxes hang on it in a tangle of cables. On the right stands a neat stack of three boxes, and Juhi takes off the top one with one hand."
const g=room({lamp:330}); bhola(60,g,{look:'r',mood:'shock',pose:'up',say:'I only want\nthis one!',sx:30}); cable([150,98],[214,132],{c:'r',sag:16}); cable([214,150],[150,196],{c:'r',sag:14}); cable([150,110],[132,186],{c:'r',sag:6}); cable([236,150],[226,196],{c:'r',sag:14}); cable([94,122],[118,98],{c:'r',sag:4}); box(116,82,46,32,'A',{fill:'y'}); box(206,122,46,32,'B',{fill:'paper'}); box(116,186,46,32,'C',{fill:'paper'}); box(206,190,46,32,'D',{fill:'paper'}); const t=table(300,g,92,{h:34}); box(316,t-32,60,30,'E',{fill:'g'}); box(316,t-64,60,30,'F',{fill:'g'}); juhi(438,g,{look:'l',mood:'happy',pose:'give',hr:[380,104]}); box(322,78,60,30,'G',{fill:'g'});
```

::: why
A program with only one part has no coupling, and nobody can understand it. A program whose parts do not touch does nothing. So coupling is not a sin, it is the price of cooperation, and the art is to pay it **only where it buys something**. The price is always paid in the same coin: a change here forces a change there. If you know which changes are coming, you can put the cuts where few changes cross them.
:::

::: talk
juhi: I renamed one word in the menu. Now eleven files are red.
gadbad love: Isn't it beautiful how they all hold hands?
bhola: So do not rename things!
juhi: You renamed it. "Thali" is now called "Dabba Royal".
:::

## Two words, one question | the words | coupling between parts, cohesion inside a part

**Coupling** is what binds two parts to each other. Martin Fowler gives the definition you can use at work: *if changing one module in a program requires changing another module, then coupling exists*.

**Cohesion** is what binds the things **inside** one part. High cohesion means that they belong together: they use the same data and change for the same reasons.

```arch alt="On the left, two parts each contain functions of both topics, and four red arrows cross the border between them and one stays inside. On the right, the same functions with the same five arrows are sorted by topic into Bill and Slip, and only one arrow crosses."
a1: step "price" @0,0
b1: step "print slip" @0,1
e1: step "total" @0,2
c1: step "discount" @1,0
d1: step "paper size" @1,1
f1: step "draw logo" @1,2
a1 -> c1 {c=r}
b1 -> d1 {c=r}
b1 -> e1
c1 -> e1 {c=r straight}
b1 -> f1 {c=r straight}
group "part 1" : a1 b1 e1
group "part 2" : c1 d1 f1
a2: step "price" @2,0
c2: step "discount" @2,1
e2: step "total" @2,2
d2: step "paper size" @3,0
b2: step "print slip" @3,1
f2: step "draw logo" @3,2
a2 -> c2
c2 -> e2
b2 -> e2 {c=y}
b2 -> d2
b2 -> f2
group "Bill" {c=g} : a2 c2 e2
group "Slip" {c=b} : b2 d2 f2
```

On the left, six functions were cut in two by chance: four arrows cross the border, and each part is a mix. On the right they are sorted by what they are about, and one arrow crosses. A new discount now stays in one part, a new logo in the other. Nothing was rewritten, functions only changed their place, and coupling fell **because** cohesion rose.

## From loose to tight | the ladder | data, shape, flag, meaning, inside

The words come from a paper on structured design of 1974, which already sorted couplings by strength. In today's code, this is the ladder:

| Bound by | Example | What forces a change |
| --- | --- | --- |
| **Data**: a few plain values | `fee(km)` | the meaning of these values |
| **Shape**: a whole record, few fields used | `fee(order)` that reads only `km` | any change of the record may |
| **Control**: a flag that tells you what to do | `print_bill(order, for_rider=True)` | each new kind of caller |
| **Shared meaning**: a value both must read alike | `status == 3` means "paid" | a new meaning, silently |
| **Shared data**: both write to the same place | a global, a common table | any change to its form or its order |
| **Inside**: using the other's private parts | `wallet._balance -= 5` | everything |

The dangerous ones are not the ones that turn red. If you rename a method, the type checker shows you every caller within seconds. If you change what `3` means, nobody tells you.

::: predict Who else knows that 3 means paid?
```py plain
def pay(order):      # file: checkout.py
    order["status"] = 3

def report(orders):  # file: evening.py
    return sum(o["total"] for o in orders if o["status"] == 3)
```
Bhola wants a new status "waiting for the bank". A colleague puts it between "new" and "paid", so paid becomes 4 in `checkout.py`. All tests of the checkout pass. What does Bhola read in the evening?
---
```py run hl="Status.PAID"
from enum import StrEnum


def report_by_number(orders: list[tuple[int, int]]) -> int:
    return sum(total for status, total in orders if status == 3)


print("evening report:", report_by_number([(4, 220), (4, 340), (3, 90)]))


class Status(StrEnum):
    NEW = "new"
    WAITING = "waiting for the bank"
    PAID = "paid"


def report(orders: list[tuple[Status, int]]) -> int:
    return sum(total for status, total in orders if status is Status.PAID)


today = [(Status.PAID, 220), (Status.PAID, 340), (Status.WAITING, 90)]
print("with one shared name:", report(today))
```
The first report counts the ₹90 that are still waiting and leaves out the ₹560 that were paid. The two files were coupled through a **meaning** that stood nowhere. Now both depend on one visible name. That is still coupling, but a kind that a tool can follow.
:::

## Weaken it | the cures | pass less, tell more, name it once, put one in between

The order below goes from cheap to costly. Stop as soon as it is good enough.

1. **Move it.** If a function uses another class more than its own, it lives in the wrong place.
2. **Pass less.** Give `fee` the kilometres, not the whole order.
3. **Give the shared thing one home.** An enum, a constant, a value type.
4. **Tell, do not ask.** `wallet.pay(90)` instead of reading, calculating and writing.
5. **Put a promise in between.** An [interface](@interfaces), so that both sides know only that.

```py run hl="for_rider: bool || def rider_slip || def bill"
from dataclasses import dataclass


@dataclass(frozen=True)
class Order:
    name: str
    total: int
    km: float


def print_paper(order: Order, for_rider: bool) -> str:  # before
    if for_rider:
        return f"{order.name}, {order.km} km, collect ₹{order.total}"
    return f"{order.name}, please pay ₹{order.total}"


def bill(order: Order) -> str:  # after: two jobs, two names
    return f"{order.name}, please pay ₹{order.total}"


def rider_slip(order: Order) -> str:
    return f"{order.name}, {order.km} km, collect ₹{order.total}"


lunch = Order("Asha", 220, 3.5)
print(print_paper(lunch, True) == rider_slip(lunch))
print(bill(lunch))
```

A reader of `print_paper(lunch, True)` has to look up what `True` means. And the function will get a third flag when the kitchen wants a paper too. Two functions that have nothing in common except their paper should not live in one body.

::: trade How close may two parts be?
- In one class | everything in view, change in one place | grows until nobody sees it all | they always change together
- Two classes that know each other | each one is small | a change of the calls touches both | one team, one file or folder
- An interface in between | either side can be replaced | one more name, one more jump | one side changes often, or there will be several
- A message or an event | the sender does not even know who listens | hard to follow, no answer comes back | many listeners, or [different services](@fan-out)
:::

## Measure it | co-change | the history knows which files belong together

You need not guess where coupling is. It has left traces: files that were changed in the same commit, again and again. This also finds the coupling that no arrow shows. In 2004, Zimmermann and others built a tool that learned from such histories and proposed what else to change. After one first change, its top three proposals held a correct place in 64% of cases.

Here is the same idea in a few lines. The input is what `git log --name-only` would list, one set of files for each commit.

```py run
from collections import Counter
from itertools import combinations

commits = [
    {"menu.py", "app_page.py"},
    {"checkout.py", "evening.py"},
    {"checkout.py", "evening.py", "menu.py"},
    {"menu.py"},
    {"checkout.py", "evening.py"},
    {"slip.py"},
    {"checkout.py", "slip.py"},
    {"evening.py", "checkout.py"},
]
alone = Counter(file for commit in commits for file in commit)
pairs = Counter(
    pair for commit in commits for pair in combinations(sorted(commit), 2)
)
for (a, b), together in pairs.most_common(3):
    share = together / min(alone[a], alone[b])
    print(f"{a:12} {b:12} {together} times together, {share:.0%}")
```

`evening.py` never changed without `checkout.py`. They do not import each other, so a drawing of imports would show nothing. (It was the 3 that means paid.) A pair like this is a question for you: should they be **one** part, or is a shared fact missing its home?

There is a second number that costs nothing: count the arrows at each class. **Many arrows in** means that many depend on it, so it should change rarely. **Many arrows out** means that it depends on many, so it may have to change often. (Books call them *afferent* and *efferent* coupling.) A class with many of both is the one that wakes you at night.

::: trap "Decouple everything"
Every cut has a price: a name, an interface, one more place to look. If two things always change together, a wall between them only means that each change must climb it. Low coupling is about the changes that **come**, not about all that can be imagined.
:::

::: bhola The evening report by e-mail
"I want the evening report as an e-mail, too, and next month maybe on paper." At the moment `evening.py` adds up the sums and prints them, in one function with thirty lines. Where do you cut, and how do you check afterwards that the cut was right?
---
```arch alt="Numbers makes a small report object. Screen, Mail and Paper each turn the report into their form. None of them knows how the sums are made."
n: comp "make_report" "adds up the day" @0,1 {c=g}
r: note "Report\norders, total, best dish" @1,1
s: comp "on screen" @2,0
m: comp "as e-mail" @2,1
p: comp "on paper" @2,2
n -> r "returns"
s -> r
m -> r
p -> r
```
Cut between **what** is reported and **how** it looks. They change for different reasons: the sums when Bhola wants to know something new, the looks when there is a new place to show it. The coupling between them is one small value object, `Report`. The check: name the next two likely wishes ("add the tips", "in Hindi") and count the boxes that each of them touches.
:::

::: draw Your own arrows
Take the last program you wrote, or this one: a chat app with `Message`, `Room`, `User`, `History` and `Notifier`. Draw the parts, and draw an arrow from A to B if A must change when the calls of B change. Count arrows in and arrows out. Which part should you change least?
---
```arch alt="Room points to User, Message, History and Notifier. History points to Message. Notifier points to User and Message. Message points to User."
r: comp "Room" "in 0, out 4" @0,1 {c=v}
h: comp "History" "in 1, out 1" @1,0
n: comp "Notifier" "in 1, out 2" @1,2
m: comp "Message" "in 3, out 1" @2,1 {c=y}
u: comp "User" "in 3, out 0" @3,1 {c=y dy=1}
r -> h {vh}
r -> n {vh}
r -> m
r ~> u {from=t to=t mid=-90}
h -> m {hv}
n -> m {hv}
n -> u {hv}
m -> u
```
`User` and `Message` have the most arrows coming in, so they should be small and change rarely. `Room` may change every week, because nobody depends on it.
:::

::: quiz Which of these couplings will hurt first without anybody noticing?
- [ ] `checkout` calls a method of `Wallet`
- [x] Two files agree that the text "Y" in a field means "paid"
- [ ] `Bill` needs an object that has a method `price()`
---
The first and the third break loudly: a checker or a test turns red. The second is known to nobody except the two authors. Give the fact a name and one home, and the tools can see it.
:::

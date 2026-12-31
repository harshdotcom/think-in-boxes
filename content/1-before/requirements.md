---
title: "Requirements: what to ask, and what not to build"
key: Requirements
lead: "A requirement is a promise that somebody can check. Half of them say what the system does, the other half say how well. The second half decides which boxes you draw."
hook: "Bhola's list of wishes reaches the floor. Juhi draws one line across it. Everything above the line gets built now, and the rest is written down as \"not now\", so that nobody is surprised."
links: "estimates: turns the answers into numbers a machine understands; availability: what it costs to promise that it works; choose-store: one line about lost orders can choose a database; what-lld: the same questions asked of one class; ml-or-not: whether a guess is even allowed"
terms: "functional requirement = something the system does, such as taking an order; non-functional requirement = how well it does it: how fast, how often it works, how safe; non-goal = a sensible wish that you decided not to fulfil, written down; scope = everything you promised, and nothing else; quality scenario = one exact sentence that says who does what, when, and what the system must then do, with a number"
docs: "ISO/IEC 25010, the nine quality characteristics, arc42 | https://quality.arc42.org/standards/iso-25010; Quality attribute scenarios, chapter from Software Architecture in Practice | https://people.ece.ubc.ca/matei/EECE417/BASS/ch04lev1sec3.html; Design Docs at Google, 2020 | https://www.industrialempathy.com/posts/design-docs-at-google/; Yagni, Martin Fowler | https://www.martinfowler.com/bliki/Yagni.html"
---
```scene alt="In the kitchen Bhola holds up the top of a paper list so long that it rolls over the floor. Juhi draws a red line across it. The lines above it are dark, those below are grey."
const g=room({lamp:240}); bhola(70,g,{look:'r',mood:'happy',pose:'up',say:'One more\nthing!',sx:18}); box(178,48,146,g-60,'',{fill:'paper',r:3}); box(178,g-14,170,14,'',{fill:'paper',r:7}); const t=(y,w)=>text(251,y,w,{size:16,b:1,c:'dark'}); t(74,'take orders'); t(98,'take money'); line(166,113,338,109,{c:'r',w:5}); ['coupons','gift cards','drones'].forEach((w,i)=>box(201,124+i*28,100,23,w,{fill:'steel',size:14,b:0,r:3})); juhi(418,g,{look:'l',mood:'think',pose:'point'});
```

::: why
A wish is spoken in words, and words are cheap. "Fast, never down, and all cities" takes three seconds to say. A machine, a cable or a month of work is not cheap. So somebody has to translate wishes into something that can be **counted**, **ranked** and **refused**. If you do not do it before you draw, the code will do it for you: some programmer decides on a Tuesday, without asking, what happens when the payment company is silent.
:::

::: talk
bhola proud: It must be fast!
juhi: How fast?
bhola: Fast like... fast.
juhi think: If a menu takes one second, how many customers leave?
bhola worried: ...how fast can we make it?
:::

## What it does | functional | who can do what, and what is true after

A **functional requirement** is a verb with a person in front of it: *a customer cancels an order*. List the people first, then what each of them comes for.

```usecase alt="Use cases of Dabba: the customer orders lunch, follows the order and cancels it. The kitchen accepts an order and changes the menu. The rider takes a job and hands over."
group "Dabba, first version" : o f c a m t
cu: actor "Customer" @0,1
o: case "Order lunch" @1,0
f: case "Follow the order" @1,1
c: case "Cancel" @1,2
a: case "Accept and cook" @2,0
m: case "Change the menu" @2,1
t: case "Carry and hand over" @2,2
ki: actor "Kitchen" @3,0.5
ri: actor "Rider" @3,2
cu -- o
cu -- f
cu -- c
ki -- a
ki -- m
ri -- t
```

Six verbs, and Dabba is a product. But a verb is only half a requirement. The other half is what must be **true afterwards**: "When a customer cancels *before* the kitchen has accepted, the money goes back and nobody cooks." Ask this for each verb, and the hard cases come out by themselves. What if the kitchen accepts in the same second?

## How well it does it | non-functional | no number, no requirement

Take one kitchen and ten cities. Both take orders, both need a menu, so the six verbs are the same. Yet one is a paper list and the other needs hundreds of machines. The verbs do not explain the difference. The numbers do. These are the **non-functional requirements**, also called quality attributes.

| Bhola says | You ask | It becomes |
| --- | --- | --- |
| "Fast" | Which page? For how many people? | The menu is on the screen within 1 second for 99 of 100 customers |
| "It must always work" | At night too? What does an hour at lunch cost us? | From 11 to 15 o'clock, at most 5 minutes a month without orders |
| "Nothing gets lost" | An order? A click? A photo? | A paid order is never lost. A click may be |
| "The newest menu" | How old may it be? | A price change is seen by all within one minute |
| "Ready to grow" | How far, by when? | One city now, ten cities in three years |

Look at the last column. Each line can **fail a test**. For an important one, say it fully. The usual form, a **quality scenario**, has six parts: *who* does *what*, in which *situation*, to which *part*, what does the system *do*, and *how is it measured*.

> At the lunch peak (situation), 10 customers a second (who) press Order (what) in the order service (part). Each gets an answer (does), 99 of 100 within one second (measure).

```py run hl="def kept"
import random


def kept(seconds: list[float], limit: float, share: float) -> bool:
    good = sum(s <= limit for s in seconds)
    print(f"{good} of {len(seconds)} within {limit} s", end="  ")
    return good >= share * len(seconds)


random.seed(4)
lunch = [random.expovariate(1 / 0.25) for _ in range(1000)]
print(kept(lunch, limit=1.0, share=0.99))
print(kept(lunch, limit=1.5, share=0.99))
```

(The waiting times are invented by the random generator, with an average of a quarter of a second.) "Fast" could never have printed `False`.

## Ask well | ask | about the past, the worst day, and the edges

You will get five minutes in an interview, and an hour with a busy Bhola. Questions about opinions waste them. Four kinds rarely do:

- **Ask for a day, not a wish.** "Tell me about last Friday, from the first order." People forget rules, but they remember days.
- **Ask how many.** People, orders, photos, and how many of them *in the same minute*. The [next lesson](@estimates) needs these.
- **Ask for the worst.** "What would be in the newspaper?" A lost payment would, a slow photo would not. This finds the one or two promises that shape the whole design.
- **Ask what happens at the edge.** Two people want the last lunch. The rider's phone is dead. The customer orders twice.

And after each answer ask yourself: *would another answer change my drawing?* If not, stop asking. Whether the button is green changes nothing. Whether an order may be lost changes nearly everything.

```tree alt="A quality tree: Dabba is good splits into fast, works at lunch, correct and affordable; each has one sentence with a number, and the lunch and correct ones are marked as most important."
Dabba is good
  Fast
    Menu in 1 s for 99 of 100
  Works at lunch {y}
    5 minutes a month without orders {y}
  Correct {y}
    No paid order lost {y}
    Never two charges for one lunch {y}
  Affordable
    Under ₹1 for each order
```

This **quality tree** fits on a napkin. Yellow is what the owner would fight for. If all is yellow, ask again.

::: exercise Make them testable
Turn these three into sentences that can fail: "The rider app should save battery." "Search should be good." "Customer data must be safe."
---
There are many right answers. They need a number or a clear yes or no:

- After an eight-hour shift with the app open, a phone that started full still has 20%.
- For the 100 most frequent searches, the dish the customer finally orders is among the first five results in 80 of them.
- A kitchen sees the name and address of its own customers only, from the order until one day after. Each access is written down.

Notice that "good search" needed a list of examples with known answers. You will meet that idea again with everything that [guesses](@ml-or-not).
:::

## What not to build | non-goals | write down what you leave out, and why

The cheapest part of a system is the one that does not exist. Martin Fowler counts four costs of a feature built before it is needed: you **build** it, you **delay** something that was needed, you **carry** its complexity in every later change, and you **repair** it when the real need turns out different.

So a good page has a list of **non-goals**. A non-goal is not "it must not crash". It is something reasonable that you leave out *on purpose*: "No coupons in version one." It ends arguments before they start, and it invites the one person who knows better to speak now.

::: trade Bhola may want it in a year
- Build it now | ready on the day | all four costs, and the guess about what he wants may be wrong | adding it later would mean moving everybody's data
- Leave a door open | a small preparation, such as storing the city with each order | a little thought today | the door costs one column or one name
- Leave it out | the smallest system | real work on the day it is needed | most wishes, most of the time
:::

::: gadbad The questions nobody asked
Your page says: customers order, kitchens cook, riders deliver. I have a small list too. The rider drops the dabba. The kitchen's internet is gone, but not its orders. A customer orders for tomorrow, and tomorrow is a holiday. Which of these belong in the requirements?
---
All three need an *answer*, but not all need *software*. For the dropped dabba, "the rider calls Bhola, and Bhola refunds by hand" is a fine answer at 40 orders a day. At 4,000,000 it is not: if one in a thousand is dropped, that is 4,000 phone calls a day. The kitchen without internet needs a decision now, since orders keep arriving: after how many minutes do we close it? Tomorrow's lunch can be a non-goal, "same day only", and the holiday goes away with it.
:::

## When promises fight | rank | two promises collide, so know which one wins

Requirements do not live in peace. *Always take the order* and *never sell more lunches than there are* want opposite things when the kitchen cannot be reached. *Every click is kept* and *cheap* do too. Nobody can design that away. The owner can only say who wins, and must say it before the bad day.

```quad x="cheap to keep|dear to keep" y="nice to have|we close without it" alt="Four promises placed by value and cost: no paid order lost is vital and dear, prices are right is vital and cheap, live rider position is nice and dear, dish photos nice and cheap."
"No paid order lost" .72 .9 y
"Prices are right" .22 .78 g
"Rider seen live\non the map" .8 .3 v
"Photos of dishes" .2 .22 n
```

Top right gets most of the design work. Bottom right is where to say no first. In an interview, say this ranking aloud: "I will design for no lost orders, and accept that the rider's position is up to ten seconds old. Is that right?"

::: bhola Cash for the rider
"Many offices pay in cash. The rider collects it. Small thing, no?" Do not design anything. Write the five questions you would ask first.
---
1. How many orders a day would be paid like this, and up to which amount?
2. When does the money count as received: when the rider takes it, or when the rider brings it to you?
3. What happens when the customer has no change, or refuses to pay?
4. How much cash may one rider carry before handing it in?
5. Who finds out in the evening that ₹300 are missing, and what then?

Question 2 is the one that changes the drawing. For some hours the rider *owes* Dabba money, so the system must now keep an account for each rider. That is no longer a small thing.
:::

::: draw The page for a cinema
Take one sheet for a cinema that sells tickets online. Draw a use case picture with two or three people and at most six verbs. Under it write three promises with numbers, and two non-goals.
---
```usecase alt="Cinema: the visitor chooses seats, pays and returns a ticket; the usher checks a ticket; the manager plans shows."
group "Cinema, version one" : s p r c m
v: actor "Visitor" @0,1
s: case "Choose seats" @1,0
p: case "Pay" @1,1
r: case "Return a ticket" @1,2
c: case "Check a ticket" @2,0
m: case "Plan the shows" @2,1
u: actor "Usher" @3,0
b: actor "Manager" @3,1
v -- s
v -- p
v -- r
u -- c
b -- m
```
Promises: one seat is never sold twice. A ticket is checked at the door within 2 seconds, also when the internet is down. When a big film opens, 5,000 people can look at the seats in the same minute. Non-goals: popcorn, and choosing seats for a friend in another row.

The one that shapes the design is "also when the internet is down". It means that the usher's scanner must know something by itself.
:::

::: quiz Which of these is a requirement that can fail a test?
- [ ] The system should be scalable
- [ ] The system uses a modern database
- [x] A price change is visible to every customer within one minute
- [ ] Customers love the app
---
It names what happens, for whom, and a limit. "Scalable" has no number. "A modern database" is not a need but an answer, and it slipped in before anyone asked the question.
:::

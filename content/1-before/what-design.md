---
title: "What design is, from three distances"
key: Design
lead: "To design is to decide how the parts of a system share the work, before it becomes expensive to change your mind. You do it from outside (HLD), from inside (LLD), and with extra care around a part that guesses (AI)."
hook: "From outside, Juhi sees which boxes are cabled together. With one lid off, she sees how ORDERS works. And the last box answers everything, quickly, and is sometimes wrong."
links: "every-diagram: which drawing answers which question; tradeoffs: how to choose between two designs; what-lld: the same story, told from inside one box; llm-box: the box that guesses, opened"
terms: "design = deciding which parts exist, what each one does and what they say to each other; HLD = high-level design, the parts of a whole system and the traffic between them; LLD = low-level design, the objects and code inside one part; C4 model = four zoom levels for drawings of software: context, containers, components, code; container = in the C4 model, a program or data store that must run for the system to work"
docs: "Abstractions, the C4 model by Simon Brown | https://c4model.com/abstractions; Diagrams, the C4 model | https://c4model.com/diagrams; Container, the C4 model | https://c4model.com/abstractions/container"
---
```scene alt="At night Juhi points at a row of three boxes joined by cables: APP, ORDERS and a purple one with a question mark. The middle box is large and open, and gears turn inside it."
const g=night({moon:60}); juhi(62,g,{look:'r',pose:'point',mood:'happy'}); box(120,g-46,66,46,'APP',{fill:'b'}); cable([186,g-20],[222,g-20]); box(222,g-128,130,128,'',{fill:'dark'}); gear(262,g-82,24); gear(306,g-52,20); text(287,g-12,'ORDERS',{size:15,b:1}); cable([352,g-20],[390,g-20]); box(390,g-56,66,56,'?',{fill:'m',size:28}); text(153,g+24,'outside',{size:15}); text(287,g+24,'inside',{size:15}); text(423,g+24,'guesses',{size:15});
```

::: why
A person can keep a few things in mind at once. A working system has thousands of parts, and every part could depend on every other. So nobody can think about all of it, and we need **boxes**: a box hides many parts behind one name and a few promises. Then you can think about five boxes, or about the inside of one, but never about everything.

The second fact is about money. Moving a line on paper costs a minute. Moving it after a million customers have stored their data behind it can cost months. So the lines that are dear to move deserve to be drawn first.
:::

::: talk
bhola happy: I need an app. Customers order, I cook, somebody rides.
juhi think: Three sentences. How many programs is that?
bhola: One?
gadbad grin: One, and I only need to trip it once.
:::

## Why boxes at all | boxes | fewer connections to keep in your head

Take 30 parts that may all talk to each other. Then put the same 30 parts into 5 boxes, and allow talk between boxes only through one front door each.

```py run hl="def pairs"
def pairs(parts: int) -> int:
    """How many different pairs can talk to each other?"""
    return parts * (parts - 1) // 2


loose = pairs(30)
boxed = 5 * pairs(6) + pairs(5)
print("30 loose parts:      ", loose, "possible connections")
print("5 boxes of 6 parts:  ", boxed, "possible connections")
print("to understand 1 box: ", pairs(6) + 4)
```

The last number is the point. To change one box you look at the 15 connections inside it and at its 4 neighbours, not at 435. This only works while the walls hold. One secret cable from the inside of a box to the inside of another, and you must know both.

So a design answers three questions, at every distance: **which boxes, what does each one promise, and what do they say to each other?**

## Three distances | HLD, LLD, AI | between, inside, and around a guess

| | High-level design | Low-level design | AI system design |
| --- | --- | --- | --- |
| You draw | programs, stores, queues, and the network between them | classes, functions, threads | a model, and what feeds and checks it |
| You ask | How many a second? What if this machine dies? | Who knows what? What if the rule changes? | How often is it wrong? How do we notice? |
| It breaks by | overload, lost messages, dead machines | tangled code, two threads at once | a confident wrong answer |
| Proof | sums, load tests, pulling cables | tests, and the next change being small | many examples with known answers |

In interviews these are often separate rounds. At work they are one job. A class that sends one question to the database for each dish on the menu is an LLD choice, and at 500 menus a second it becomes an HLD problem.

::: exercise Which distance?
Sort these questions from Dabba: outside, inside, or around the guess?

1. If the payment company does not answer for ten seconds, what does the customer see?
2. Can a cancelled order become a delivered one?
3. The arrival time we promise is a guess. Which guess is bad enough to make a customer angry?
4. Can one database hold ten cities?
5. How do we add a "festival" price without touching the old prices?
---
Outside: 1 and 4. Inside: 2 (the states of an order object) and 5 (a new rule as a new class). Around the guess: 3.

Number 1 is on the border, and that is normal. *That* we stop waiting is decided outside. *How* the code stays readable when it does is decided inside.
:::

## Zoom like a map | C4 | context, containers, components, code

A map of India does not show your kitchen door. Drawings fail when they mix distances: a load balancer next to a class name next to "users". The **C4 model** by Simon Brown gives four fixed zoom levels, each opening one box of the level before.

**1. Context.** Your whole system is one box. Around it: people, and systems that belong to others. Anyone can read it, Bhola too.

```arch gx=130 alt="Context: customer, kitchen and rider use Dabba. Dabba uses a payment company and a map service, both drawn dashed because they belong to others."
c: person "Customer" "orders lunch" @0,0
k: person "Kitchen" "cooks" @0,1
r: person "Rider" "delivers" @0,2
d: box "Dabba" "brings lunch from\nkitchens to desks" @1,1 {c=y}
p: ext "Payment company" "cards, UPI" @2,0
m: ext "Map service" "streets, distances" @2,2
c -> d "orders, pays"
k <-> d "accepts, cooks"
r <-> d "takes jobs"
d -> p "charge"
d -> m "how far?"
```

**2. Containers.** Open the box "Dabba". You see everything that has to *run*: apps, services, databases. This is the usual picture of high-level design, and most of parts 1 to 7 live here.

```arch gx=100 gy=70 alt="Containers: customer app and kitchen app talk to the order service, which writes to a database and calls the payment company. A dispatch service reads new orders from the database and tells the rider app."
group "Dabba" : a k o d s r
a: client "Customer app" "phone" @0,1
k: client "Kitchen app" "tablet" @0,2
o: app "Order service" "takes and\nchanges orders" @1,1
d: db "Ledger" "orders, menus" @2,1
s: app "Dispatch service" "finds a rider" @2,2
r: client "Rider app" "phone" @3,2
p: ext "Payment\ncompany" @1,0
a -> o "HTTPS"
k -> o "HTTPS" {from=r to=b}
o -> d "read, write"
o -> p "charge"
s -> d "new orders?"
s -> r "a job"
```

**3. Components.** Open one container, the order service. You see the big pieces of its code and who may call whom.

```arch alt="Components inside the order service: an HTTP front calls Ordering. Ordering uses Pricing, a Payments client and an Order store."
group "Order service" : h o f p s
h: comp "HTTP front" "reads requests,\nwrites answers" @0,1
o: comp "Ordering" "the steps of an order" @1,1
f: comp "Pricing" "what it costs" @2,0
p: comp "Payments client" "talks to the company" @2,1
s: comp "Order store" "saves and loads" @2,2
h -> o
o -> f
o -> p
o -> s
```

**4. Code.** Open one component. Now there are classes, and this is low-level design.

```class alt="Code inside Pricing: class Pricing uses the interface FeeRule, which Flat and PerKm implement."
class Pricing @0,0
- rule: FeeRule
+ total(order: Order) -> Money
interface FeeRule @1,0
+ fee(order: Order) -> Money
class Flat @0.5,1
class PerKm @1.5,1
Pricing --> FeeRule "asks"
Flat ..|> FeeRule
PerKm ..|> FeeRule
```

You do not have to draw all four. Its own site says that the first two are enough for most teams. The last one ages with every commit, so draw it for the few places where the shape is the idea.

::: trap Container does not mean Docker
In the C4 model a **container** is anything that must be running or storing data: a phone app, a service, a database. It says nothing about how it is packed. Docker took the same word for a way of packing programs. When someone says "container", ask which one is meant.
:::

::: predict It is 13:05 and customers press "Order", but nothing happens. Which of the four drawings do you want on the wall?
---
The second one. It shows every running thing between the customer's thumb and the saved order: app, order service, Ledger, payment company. You can put a finger on each arrow and ask "does this one still work?" The context drawing is too far away, since "Dabba is broken" is all it can say. The class drawing is too close. It becomes useful when you know that the fault is *inside* the order service.
:::

## A box that guesses | AI design | plan for a wrong answer that looks right

Most boxes have a comfortable habit. Asked for order 17, a database gives you order 17, or an error. A **model** is a program whose rules were not written by hand but learned from examples. It has a third way to answer: *wrong, and with a straight face*. No alarm rings.

Suppose a model reads customers' messages and answers them. Then the design grows parts that no ordinary box needs:

```flow gx=80 alt="A customer message goes to the model, which writes an answer. A check asks whether it matches the order data. If yes it is sent; if no a person answers. Both paths are kept as examples."
a: start "A message\narrives" @0,0
m: step "The model writes\nan answer" @1,0 {c=m}
q: ask "Does it match\nthe order data?" @2,0
s: ok "Send it" @3,0
h: err "Hand it to\na person" @2,1
e: io "Keep both\nas examples" @3,1
a -> m
m -> q
q -> s "yes"
q -> h "no, or not sure"
h -> e
s -> e
```

A **check** that does not trust the model, a **way out** when the check says no, and a **collection of examples** to measure whether the next version is better. If you remember those three, you can already read half of parts 14 to 16.

## How much is enough | fit | the smallest design that survives

There is no best design for Dabba. There is one for a kitchen with 40 orders a day, and another for ten cities with 4,000,000. For one kitchen, a phone and a paper list are a respectable design: cheap, understood by all, and repaired with a pencil.

::: gadbad The beautiful drawing
A new designer draws eleven services for the one kitchen, "so that we are ready". I like it very much. Why do I like it?
---
Because every arrow between two machines is a cable that Gadbad may pull. Suppose each of the eleven services works 99.9% of the time, a stoppage in one never overlaps with another, and an order needs all of them. Then orders fail about 1.1% of the time, eleven times as often as with one service. The kitchen gets that price today, and the benefit only if it grows. Every box needs a reason that exists **now**, or that is very dear to add later.
:::

::: bhola Office parties
"From Monday, companies can order for 50 people at once, and pay at the end of the month." On which of the four drawings does something change?
---
**Context:** a new person, the company's office manager, and perhaps a new outside system for invoices. **Containers:** maybe nothing at all. The same services carry it, since 50 lunches at once are few for a city. **Components:** a new piece, Invoicing, next to Payments client. **Code:** an order needs lines for several people, and "pay later" becomes one more way to pay.

A wish that sounds large can be small from outside and large inside. That is why you look from more than one distance before you say how long it takes.
:::

::: draw Zoom into a cinema
Choose a cinema that sells tickets online. Draw level 1 (context) and level 2 (containers). Five minutes for each, at most seven boxes, words on every arrow.
---
```arch gx=90 gy=60 alt="Containers of a cinema: a web shop and a door scanner app talk to a booking service, which uses a database and a payment company; it sends tickets through an e-mail company."
group "Cinema" : w s b d
v: person "Visitor" @0,1
t: person "Usher" "at the door" @0,2
w: web "Web shop" @1,1
s: client "Scanner app" @1,2
b: app "Booking service" "seats, tickets" @2,1
d: db "Seats and\ntickets" @3,1
p: ext "Payment\ncompany" @2,0
m: ext "E-mail\ncompany" @3,0
v -> w "picks seats"
t -> s "scans"
w -> b "hold, buy"
s -> b "valid?" {from=r to=b}
b -> d "read, write"
b -> p "charge"
b -> m "the ticket" {straight}
```
This is level 2. Level 1 is the same picture with the four boxes inside the frame melted into one, called "Cinema". Check your own: is anything on it a class or a function? Then it slipped in from a deeper level. Does an arrow have no words? Then you have not decided yet what is said there.
:::

::: quiz You want to show a new colleague which programs and databases run in your system, and how they talk. Which C4 level is it?
- [ ] Context
- [x] Containers
- [ ] Components
- [ ] Code
---
Containers are the things that must be running: apps, services, stores. Context hides them all in one box, and components are pieces inside one of them.
:::

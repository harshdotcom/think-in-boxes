---
title: "Trade-offs: how to choose, and how to say why"
key: Trade-offs
lead: "Every design buys something and pays with something else. A good designer can name both, knows which decisions can be taken back, and leaves a note for the person who will ask \"why on earth?\" in two years."
hook: "Two boxes carry a price tag. The third has none, and look who is selling it. If you cannot find the price of a choice, you have not understood it yet."
links: "requirements: the promises you compare against; estimates: turns an opinion into a number; choose-store: the most frequent choice of all; cap: a price that no money can avoid; composition: the same way of thinking, applied to classes"
terms: "trade-off = to get more of one good thing you give up some of another; one-way door = a decision that is very dear to take back; two-way door = a decision you can undo soon and cheaply; decision record = one page that says what was decided, why, and what it costs, often called an ADR (architecture decision record); break-even point = the amount at which two options cost the same"
docs: "Documenting Architecture Decisions, Michael Nygard, 2011 | https://cognitect.com/blog/2011/11/15/documenting-architecture-decisions; Amazon, letter to shareholders for 2015 | https://www.sec.gov/Archives/edgar/data/1018724/000119312516530910/d168744dex991.htm; Design Docs at Google, 2020 | https://www.industrialempathy.com/posts/design-docs-at-google/"
---
```scene alt="On a market table at night stand three boxes. A blue one says FAST with a tag: old data. A green one says FRESH with a tag: slow. A shiny yellow one says PERFECT and has no tag; Gadbad stands behind it and grins. Juhi looks at it doubtfully."
const g=night({moon:250}); juhi(58,g,{look:'r',mood:'doubt',pose:'think',think:'No price?'}); const t=table(116,g,302,{h:50}); box(130,t-58,76,58,'FAST',{fill:'b',size:17}); box(224,t-58,76,58,'FRESH',{fill:'g',size:17}); box(318,t-58,86,58,'PERFECT',{fill:'y',size:16}); box(134,t+8,70,24,'old data',{fill:'paper',size:13.5}); box(236,t+8,52,24,'slow',{fill:'paper',size:13.5}); gadbad(438,g,{look:'l',mood:'grin',pose:'point'}); spark(400,t-66,10);
```

::: why
Things of value are scarce: time, money, memory, attention, and the distance light can travel in a millisecond. A design moves them from one place to another, it does not create them. A copy near the customer buys speed and pays with the risk of being old. A second server buys safety and pays with money and with the question of who is right.

So "which is better?" has no answer. "Better **for what**, and paid by **whom**?" has one.
:::

::: talk
bhola proud: My nephew says we need microservices.
juhi: What would get better for you?
bhola doubt: ...Everything?
juhi: And what does he say it costs?
bhola: He did not mention a cost.
:::

## Compare for one purpose | for what | first the musts, then the two or three that matter

Take a real question. While they wait, customers want to see where their order is. Three designs are on the table:

- **A. Ask again.** The app asks "any news?" every 10 seconds (**polling**).
- **B. Keep a line open.** The app keeps a connection, and the server speaks when something happens (**push**).
- **C. Send a message.** An SMS at each of four steps.

First come the numbers, because they often end the discussion. One city takes 10 orders a second at the peak, and a lunch takes 40 minutes. By [Little's law](@queueing), 10 × 2,400 s = **24,000 orders** are under way at once, and let us assume that somebody watches each of them. (An SMS is assumed to cost ₹0.15.)

| | A. Ask again | B. Open line | C. SMS |
| --- | --- | --- | --- |
| Load at the peak | 24,000 ÷ 10 = 2,400 requests/s, five times all menu reads | 24,000 open connections, 40 short messages/s | 40 SMS/s |
| News arrives after | up to 10 s | under 1 s | some seconds, not promised |
| Cost | more servers | servers that hold connections, harder to restart | 160,000 SMS a day × ₹0.15 = ₹24,000 a day |
| What is new to learn | nothing | reconnecting, who holds which line | an outside company |
| When the app is closed | nothing | nothing | it arrives |

Now hold it against the requirements, in two rounds. In round one, **musts** throw options out: Bhola will not pay ₹24,000 a day, so C is out as the only way. In round two, compare the rest on the *two or three* promises that matter most, not on all fifteen you can think of. If "within 15 seconds" is enough, then A with a cheap, cached answer is a fine choice for one city. If the rider should glide over the map, it is B.

::: exercise Let a table decide?
Many teams give points and weights. Here is such a table for A and B. Run it in your head, then change one weight. What do you learn?
---
```py run hl="for weights in"
points = {
    "ask again": {"fresh": 2, "simple": 5, "cheap": 3},
    "open line": {"fresh": 5, "simple": 2, "cheap": 4},
}
for weights in ((3, 3, 1), (3, 4, 1), (4, 3, 1)):
    names = dict(zip(("fresh", "simple", "cheap"), weights, strict=True))
    total = {
        option: sum(names[k] * p for k, p in row.items())
        for option, row in points.items()
    }
    best = max(total, key=lambda option: total[option])
    print(names, total, "->", best)
```
One point more for "simple", and the winner changes. So the table did not decide, the weights did, and somebody made them up. Such a table is good for one thing: it shows **what you must agree on**. Here it is a single question. Is fresh news worth more to us than a simple system? Ask Bhola that, and throw the table away.
:::

## Can it be undone? | doors | two-way: decide today. One-way: slow down

Not every choice deserves a meeting. In a letter to shareholders for 2015, Amazon's founder divided decisions into **one-way doors**, which you cannot come back through, and **two-way doors**, which you can. He warned that large companies treat all doors as one-way, and become slow.

```quad x="undone in a day|undone in a year" y="touches little|touches everything" alt="Decisions by how hard they are to undo and how much they touch: button colour and timeout low left; cache in the upper left; public interface, main database and data split on the right."
"Colour of a button" .1 .12 n
"Seconds of a timeout" .2 .38 g
"A cache in front" .3 .66 y
"A library for dates" .5 .22 g
"Main database" .78 .84 o
"Interface others use" .86 .58 r
"How data is split" .9 .94 r
```

What makes a door one-way is nearly always one of three things: **data** that already lies in a certain shape, **people** outside your team who depend on you, or a **contract**. Code alone is seldom one.

So: bottom left, decide in a minute. Right side, take a week, build the riskiest piece as a trial, and ask someone who disagrees. Best of all, make the door *two-way*: hide the database behind [one small piece of code](@repository), give the interface a version number, keep the old data until the new way has run for a month.

::: predict Which of these is the harder one-way door for Dabba: writing the order service in Python, or using the customer's phone number as the customer's id everywhere?
---
The phone number, by far. The service is code in one place. It can be written again in a month, piece by piece, and nobody outside notices. The phone number sits in every table, in every log, in the kitchens' printed lists and in the partners' systems. And phone numbers *change*, and are given to other people. A one-way door often looks like a small detail about data. That is what makes it dangerous.
:::

## Find the point where it flips | break-even | not which is better, but from when on

Most comparisons do not have one winner. They have a winner **up to a size**, and another one above it. Say a rented queue costs ₹20 for a million messages. Your own costs ₹8,000 a month for machines, plus three days of an engineer's month, ₹30,000. (All assumptions.)

```chart x="million messages a day" y="thousand rupees a month" alt="The rented queue rises in a straight line from zero. The own queue is flat at 38 thousand rupees. They cross at about 63 million messages a day." h=270 max=80 xmax=120
fn b 0..120: x*30*20/1000 "rented"
fn o 0..120: 38 "your own"
at x 63.3 "63 million a day"
```

The two lines cross where 30 × ₹20 × *x* = ₹38,000, so at about 63 million messages a day. Even with ten cities, 4,000,000 orders with ten messages each, Dabba is below. The answer today is clear, and you have something more useful than an answer: a **number to watch**. Notice also what most people forget in such sums. The machine is the small part. The person who cares for it is the large one.

::: gadbad What must be true for the loser to win?
You chose the rented queue, and everybody nods. I have one question. Imagine that it is a year later and the choice was a mistake. What happened?
---
This little game has a name, a **pre-mortem**, and it finds what a list of advantages hides:

- The price went up threefold. *Then the line flips at 21 million messages. We watch the bill.*
- The company had a bad day, and all kitchens stood still. *What do we do for an hour without it?*
- A law says that customer data must stay in India. *Did anyone ask where the queue is?*
- We used five clever features that only this product has. *We could not leave.*

The third may turn the decision today. The others go into the record as "what would change our mind". If you cannot imagine how your choice fails, you have compared only its sunny side.
:::

::: trap The strawman in second place
A comparison with one good option and two silly ones is not a comparison, it is a decision in costume. The test: could an intelligent colleague have picked number two? If not, find a better number two. The first honest rival to any new system is **"we do nothing for six months"**.
:::

## Write it down | decision record | context, decision, consequences, on one page

In two years somebody finds the strange thing you built. Without a note there are two bad ways: they remove it, and learn why it was there. Or they are afraid, and keep it for ever. A **decision record** (ADR) prevents both. Michael Nygard described the form in 2011, and it has five parts: title, status, context, decision, consequences.

```text
ADR 7: Customers ask for news every 10 seconds

Status:   accepted, 12 March. Replaces nothing.
Context:  One city. 24,000 orders under way at the peak. News may be
          15 seconds old. Two people build and run everything.
Decision: The app asks every 10 seconds. The answer comes from the cache.
Not chosen:
          Open connections: news in 1 second, but we would have to learn
          to restart servers that hold 24,000 lines.
          SMS only: about 24,000 rupees a day.
Consequences:
          + No new kind of system.
          - 2,400 requests a second that mostly say "nothing new".
          - The rider jumps on the map.
Change our mind when:
          we open the third city, or the map becomes a selling point.
```

Look at the minus signs. A record without a minus is advertising. "Not chosen" is not in Nygard's form, but Google's design documents have such a part, and count it among the most important ones.

Records are kept next to the code and numbered, and their reasons are **never rewritten** when the decision changes. A new one replaces the old one, and only the status of the old one changes: it says by which. So you can read the history, like the pages in Ledger.

```state alt="A decision record starts as proposed, becomes accepted or rejected, and an accepted one can later be replaced by a newer record."
[*] @0,0
p: state "Proposed" @1,0
a: state "Accepted" @2,0
r: final "Rejected" @2,1
s: final "Replaced" "by number 12" @3,0
[*] -> p
p -> a "team agrees"
p -> r "team says no"
a -> s "the world changed"
```

::: bhola Everybody else has it
"The big delivery company has 300 services and their own database. I want what they have." Answer with a price, not with a lecture.
---
Something like this: "We can. They have a thousand engineers or more, so each service has its own small team, and the teams do not have to wait for each other. That is what they *bought* with it. The price is that one order passes thirty machines, and somebody must watch every one. We are two people. We would pay the full price, and there is nobody here who waits for anybody. Let us note: when we are twenty people in three teams, and they block each other every week, we talk again."

Copying a solution means copying the answer to **another question**. Ask which pain it cured there, and whether you have it.
:::

::: draw Your own last three choices
Draw the square with "quick or slow to undo" and "touches little or everything". Put in three technical decisions from your own work. Then write for the one furthest to the right: what did we give up, and what would change our mind?
---
```quad x="undone in a day|undone in a year" y="touches little|touches everything" alt="An example: a new test tool is quick to undo and touches little; one shared login service touches everything and is hard to undo; moving pictures to blob storage lies in the middle."
"New test tool" .18 .3 g
"Pictures moved to\na file store" .5 .5 b
"One login service\nfor all products" .82 .85 r
```
If all three landed on the left, you have good habits or a short memory. If you could not write down what you gave up, look once more. There was something. Ask the person who voted against it.
:::

::: quiz Which sentence belongs in a good decision record?
- [ ] "We chose the best database on the market"
- [ ] "The decision has no disadvantages"
- [x] "Reports will be up to an hour old, and we accept that because they are read once a day"
---
It names a price, who pays it, and why that is fine *here*. If one day somebody reads the reports every minute, they know at once which decision to open again.
:::

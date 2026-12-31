---
title: "CAP and PACELC: what a cut cable forces you to choose"
key: CAP
lead: "Two copies of the data, and the cable between them is cut. A question arrives. Either you answer and risk being wrong, or you stay correct and do not answer. CAP is the proof that no cleverness finds a third way."
hook: "One lunch is left, and both cities know it. Then the cable is cut. The left Ledger has sold it. The right one can sell it too, or send a customer away. It cannot find out which is right."
links: "consistency: the many steps between perfectly up to date and anything goes; quorums: how a majority goes on while the rest stops; consensus: the machinery behind the C choice; crdts: the machinery behind the A choice; latency: the price you pay on days without a cut"
terms: "partition = some machines cannot reach some others, though all of them run; linearizable = the system behaves as if there were a single copy and each operation happened at one moment; CP = during a partition, some requests are refused so that no answer is wrong; AP = during a partition, every running machine answers, and answers may be old; PACELC = if Partition, Availability or Consistency, Else Latency or Consistency"
docs: "Perspectives on the CAP Theorem, Gilbert and Lynch 2012 | https://groups.csail.mit.edu/tds/papers/Gilbert/Brewer2.pdf; A Critique of the CAP Theorem, Kleppmann 2015 | https://arxiv.org/pdf/1509.05393v1; Consistency Tradeoffs in Modern Distributed Database System Design, Abadi 2012 | https://cs.umd.edu/~abadi/papers/abadi-pacelc.pdf"
---
```scene alt="Two databases stand far apart with a cut cable between them. The left one says it sold the last lunch. The right one has a customer in front of it and wonders whether to sell it or say nothing. Gadbad stands in the middle with pliers."
const g=night({moon:0}); ledger(72,g,{look:'r',mood:'happy',say:'Last one: sold!'}); cable([112,g-26],[312,g-26],{cut:1,sag:12}); gadbad(212,g,{look:'r',mood:'grin',cut:1}); ledger(352,g,{look:'r',mood:'worried',think:'Sell it?\nOr say nothing?',sx:-24}); person(440,g,{i:2,look:'l',pose:'point',mood:'calm'});
```

::: why
We keep copies of data so that one broken machine does not lose it, and so that readers find a copy nearby. But a copy learns about a change only through a message, and a message needs time and can be lost. So there is always a moment in which one copy knows something that the other does not. As long as the cable works, the moment is short. When it is cut, the moment lasts until somebody repairs the cable, and customers keep asking.
:::

::: talk
bhola: Two cities, two databases. If one breaks, the other goes on. Clever!
gadbad grin: And if only the cable breaks?
bhola: Then... both go on?
juhi worried: With one lunch left, both sell it.
bhola: Then neither!
gadbad laugh: Then I closed two cities with one pair of pliers.
:::

## The proof fits on a napkin | the choice | answer and maybe be wrong, or refuse

Mumbai and Pune each keep the stock of the evening's special. The cable between them is cut. Follow Pune in two worlds.

```seq alt="In the first world nobody sold the last lunch in Mumbai. In the second world Mumbai sold it and its message to Pune was lost. In both worlds Pune sees the same thing: a customer asks and no message has come."
actors: m "Mumbai" db, p "Pune" db, c "Customer in Pune" client
alt world 1: nothing was sold
c -> p: is there one left?
note p: I know: 1 left. No news from Mumbai.
else world 2: Mumbai sold the last one
m -x p: sold, 0 left
c -> p: is there one left?
note p: I know: 1 left. No news from Mumbai.
end
```

**Pune sees exactly the same in both worlds.** So it must behave the same in both. If it answers "one left", that is wrong in world 2. If it answers "none", that is wrong in world 1. If it waits until it knows, it may wait for ever. That is the whole proof. Eric Brewer stated the idea in 2000, and Seth Gilbert and Nancy Lynch proved it in 2002.

## What the three letters mean | exact words | stricter than the everyday meaning

The theorem is about three precise properties. They are narrower than the words suggest, and most quarrels about CAP are quarrels about words.

| Letter | In the theorem | What it does **not** mean |
| --- | --- | --- |
| **C**onsistency | *linearizable*: the copies behave like one single copy, and each operation happens at one moment | the C of ACID, which is about rules such as "no negative stock" |
| **A**vailability | **every** request to a machine that is running gets a real answer in the end | "99.99% of requests are answered", or "answered quickly" |
| **P**artition tolerance | the promise holds even if any number of messages between machines is lost | "the system survives crashes" |

The theorem then says: if messages can be lost, no system can promise both C and A **for every request**. It says nothing about systems that give a little less of one, and nothing about days without a cut.

## What people get wrong | not two of three | the network decides about P, you decide what follows

- **"Pick two of three."** You cannot pick the network. If your data is on two machines, messages can be lost, so P is a fact and not a feature. The choice is between C and A, and only while the cut lasts.
- **"We are CA."** That can only mean that the system has one machine, or that its behaviour during a cut was never written down. In the second case Gadbad will write it for you.
- **"Our database is CP."** The choice belongs to an operation, not to a product. Many databases let you choose for each request, and the same system may refuse a write and still answer a read. Martin Kleppmann's critique (2015) adds that quite a few systems are neither: they give up C for speed and still do not answer everywhere.
- **"CP means the system is down."** Look at three sites instead of two.

```arch alt="Three sites. Mumbai and Delhi can reach each other and form a majority that keeps working. Pune is cut off and refuses writes. Customers who can reach Mumbai or Delhi notice nothing."
group "majority: goes on" {c=g} : m d
group "cut off: refuses" {c=r} : p
u: client "Most customers" @0,0
m: db "Mumbai" @1,0
d: db "Delhi" @2,0
p: db "Pune" @3,0
v: client "Customers\nnear Pune" @3,1
u -> m
m <-> d "agree"
d -x p "cut"
v -x p "refused" {c=r}
v ~> d "or are sent here" {from=l to=b}
```

With three sites, two still form a **majority** and can agree on everything. Pune, alone, refuses. In the words of the theorem this system is not "available", because a running machine refuses. In the words of Bhola it works, as long as customers can be led to the other side. That is how most databases with strong promises are built today, and [quorums](@quorums) and [consensus](@consensus) are how they do it.

::: sim partition Cut the cable yourself
Four boxes are left. Sell one, cut the cable, and go on selling in both towns. Then mend it and read the result. Do it once with "rather answer" and once with "rather refuse", and write down what each evening cost.
:::

::: trap A cut does not need pliers
Pune never sees "the cable is cut". It sees that no message came. A message that needs ten seconds looks the same as a lost one ([you know this](@partial-failure)). So your timeout decides when you call it a partition, and every impatient timeout forces the choice between C and A even on a day when no cable was harmed.
:::

## The other days | PACELC | no cut: then you choose between fast and up to date

Cuts are rare. Daniel Abadi pointed out in 2012 that the more frequent choice is another one. If a write in Mumbai must be known in the second city before the customer hears "done", then every write waits for a trip there and back.

```py run
LIGHT_IN_GLASS = 200_000  # km a second, about two thirds of light in air
routes = {"Pune": 120, "Delhi": 1_150, "Frankfurt": 6_600}
for city, km in routes.items():
    ms = 2 * km / LIGHT_IN_GLASS * 1000
    print(f"Mumbai to {city:9} and back: at least {ms:4.1f} ms")
```

The distances are rounded straight lines. Real cables are longer, so real times are higher. **PACELC** puts both choices in one word: if there is a **P**artition, **A** or **C**; **E**lse, **L**atency or **C**onsistency. Here is where Abadi placed some systems, as they behaved with their standard settings in 2012.

```quad x="in a cut: answers (PA)|in a cut: refuses (PC)" y="else: fast (EL)|else: up to date (EC)" alt="Four fields. Dynamo, Cassandra and Riak are PA and EL. MongoDB is PA and EC. PNUTS is PC and EL. BigTable, HBase and VoltDB are PC and EC."
"Dynamo, Cassandra, Riak" .06 .2 g
"MongoDB" .15 .75 y
"PNUTS (Yahoo)" .62 .22 v
"BigTable, HBase" .6 .82 b
"VoltDB" .7 .62 b
```

Products change and have settings, so ask the manual of your version, not this picture. Use the four fields for **your own** design: say for each kind of data in which field it should be.

## Choose for each kind of data | per operation | what does a wrong answer cost, and what does no answer cost?

::: trade During a cut, for this piece of data
- Refuse (consistency) | no wrong answer, nothing to repair later | customers near the small side are sent away | money, the last seat, who is the owner of something
- Answer (availability) | everybody is served | two truths that must be merged later | menus, likes, positions, a shopping basket
- Give each side a share beforehand | both sides go on, and nothing is sold twice | one side can run out while the other has some left | stock that can be divided
:::

The third row is an old trick of shopkeepers, and it goes around the choice in a legal way: if five of ten lunches belong to Pune, then Pune needs no message to sell one of them.

```py run hl="def sell || return False"
from dataclasses import dataclass


@dataclass
class City:
    name: str
    stock: int  # what this city believes
    cut_off: bool = False
    refuse_when_cut: bool = False

    def sell(self) -> bool:
        if self.cut_off and self.refuse_when_cut:
            return False
        if self.stock == 0:
            return False
        self.stock -= 1
        return True


def evening(title: str, a: City, b: City, wanted: int = 8) -> None:
    a.cut_off = b.cut_off = True
    sold = sum(city.sell() for city in (a, b) for _ in range(wanted))
    print(f"{title:24} {sold:2} sold of 10, {2 * wanted} wanted")


evening("both answer", City("Mumbai", 10), City("Pune", 10))
evening("both refuse", City("M", 10, False, True), City("P", 10, False, True))
evening("five each", City("Mumbai", 5), City("Pune", 5))
```

"Both answer" sells more lunches than there are. "Both refuse" sells none, even though ten are there. "Five each" is right in both ways, for this kind of data.

::: gadbad Two sites and a referee
Bhola does not want to pay for a third site. "Mumbai is the boss. If Pune hears nothing from Mumbai for 30 seconds, Pune becomes the boss." I cut the cable for one minute. What do we have?
---
Two bosses. Mumbai is healthy and goes on selling, and after 30 seconds Pune sells too. This is called **split brain**. No timeout can cure it, because Pune cannot tell "Mumbai is dead" from "the cable is cut". With two sites there is no majority when they disagree. The usual cure is a small third machine somewhere else, which stores no lunches and only votes. Whoever reaches it may be the boss, and the other one must stop.
:::

::: bhola Never send a customer away
"I hear *refuse* and I hear lost money. In this company we take every order!" What do you ask him, and what do you build?
---
Ask what an order costs that you accept and cannot cook. If it is an apology and a voucher of ₹50, then accepting is a business decision and a good one: take the order in both cities, compare when the cable is back, and let someone apologise for the few that collide. Airlines sell more seats than they have on the same reasoning. Then ask the same question about **payments** and about **kitchen keys**, and the answer will be different. That is why the choice is made for each kind of data.
:::

::: draw Dabba during a cut
Make a table with four rows: menu, last portions of a dish, payment, position of a rider. For each one: during a cut, answer or refuse? On other days, fast or up to date? Say in one sentence what a wrong answer would cost.
---
| Data | In a cut | Else | Because |
| --- | --- | --- | --- |
| Menu | answer | fast | an old price for a minute costs a few rupees |
| Last portions | shares for each city | fast | selling twice costs an apology |
| Payment | refuse, try later | up to date | wrong money costs trust, and the law cares |
| Rider's position | answer | fast | it is old in five seconds anyway |

PA/EL, a share, PC/EC, PA/EL. One company, one afternoon, and nearly every field of the drawing is used.
:::

::: quiz Which sentence is true?
- [ ] Every database must give up one of C, A and P for good
- [ ] A system with a majority of its machines running is available in the sense of CAP
- [x] CAP only forces a choice while messages are being lost
- [ ] CAP is about the C in ACID
---
Without a partition you can have both C and A, and then latency is what you pay. The second sentence is true in daily speech, but the theorem asks that **every** running machine answers, the lonely one too.
:::

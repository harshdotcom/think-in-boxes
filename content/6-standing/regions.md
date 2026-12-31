---
title: "Regions and cells: more than one place"
key: Regions
lead: "One building can burn, one region can go dark, and one bad customer can take everybody down. So you put the system in several places. The machines are the simple part. The question is where each piece of data is at home."
hook: "Two kitchens in two cities, and only one order book. If the left city goes dark, the right one can cook, but does it know what was ordered?"
links: "replication: what travels between the two places, and how late; cap: what you must choose when the cable between them is cut; dns: how customers are sent to the other place; recovery: the same bad day, seen from the backups; circuit-breakers: cells are bulkheads in the large; sharding: a home for each piece of data, one size smaller"
terms: "region = a group of data centres in one part of the world, far from the other regions; availability zone = one or more buildings inside a region with their own power, close to the other zones; active-passive = one place works, the other waits; active-active = several places work at the same time; failover = moving the work to the other place; data homing = giving each piece of data one place where it may be changed; cell = a complete small copy of the system for a part of the customers; blast radius = how many customers one failure can reach; split brain = two places that both believe they are in charge"
docs: "Disaster recovery options in the cloud, AWS whitepaper | https://docs.aws.amazon.com/whitepapers/latest/disaster-recovery-workloads-on-aws/disaster-recovery-options-in-the-cloud.html; What is a cell-based architecture?, AWS Well-Architected | https://docs.aws.amazon.com/wellarchitected/latest/reducing-scope-of-impact-with-cell-based-architecture/what-is-a-cell-based-architecture.html; Network round-trip latency between regions, Microsoft Azure | https://learn.microsoft.com/azure/networking/azure-network-latency; Static stability using Availability Zones, Amazon Builders' Library | https://builder.aws.com/content/3K9SiqiJ369TGkkGzqPM95BuYWI/static-stability-using-availability-zones"
---
```scene alt="Two groups of houses at night with a dark gap between them. On the left Ledger with its book stands beside a server. On the right only a server stands, asking which orders there are. Gadbad stands in the gap with pliers beside a cut cable."
const g=night({moon:0,k:.55}); text(92,30,'Mumbai',{size:16,b:1}); text(392,30,'Hyderabad',{size:16,b:1}); ledger(60,g,{look:'r',mood:'worried'}); hands(136,g,{n:1,look:'r',mood:'worried'}); cable([170,g-26],[352,g-26],{cut:1,sag:18}); gadbad(262,g,{look:'l',mood:'grin',cut:1,k:.9,up:0}); hands(392,g,{n:2,look:'l',mood:'doubt',say:'Which\norders?'});
```

::: why
Failures come in sizes: a disk, a machine, a building, a region. A copy helps only against failures that are **smaller than the distance** to it. A second server in the same rack does not survive a fire, and a second building in the same city does not survive the flood.

But distance has a price that no money removes. Light in a glass fibre covers about 200 km in a millisecond. So two places that are far enough apart to fail separately are also too far apart to agree on every step quickly. Everything in this lesson is a way to live between these two sentences.
:::

## How far is far | latency | zones 1 ms apart, regions 20 to 200

```chart alt="Bars for round trips: another zone about 1, from Central India to South India 20, to Singapore 53, to West Europe 139, to the eastern United States 201 milliseconds." y="round trip, ms" h=250 cap="From Azure's region Central India, median over 30 days up to July 2026, by Microsoft's own table. The first bar is my assumption for two zones of one region."
bar "Other zone" 1 g "1"
bar "South India" 20 y "20"
bar "South-east Asia" 53 y "53"
bar "West Europe" 139 o "139"
bar "East US" 201 r "201"
```

Read it with one question: *how often does an order cross this distance?* A program that asks its database six times, one after the other, waits 6 ms between zones and 1.2 seconds to America. So the first rule is: **cross once, not six times**. Put the program next to its data, and send the customer to the program.

The second rule: use the zones first. A **zone** has its own building and power, and is still so close that every write can wait for a second zone. That covers most fires. A second *region* is for the rare rest: a flood, a failure of the cloud's own control systems, or a law.

## One works, one waits | active-passive | cheaper the colder, slower the colder

```arch alt="Customers are led by DNS to region A with a gate, an app and a database. Region B has the same boxes, first only a database copy, then also a small running app, and after the failover the customers go to B." gx=70
group "Region A" : g a d x y z
group "Region B" : g2 a2 d2
step "All work is done in region A. Region B holds one thing only: a copy of the data, some moments behind."
n: dns "DNS" "who works today?" @0,1
g: gate "Gate" @1,0 {till=2}
a*3: app "Services" @2,0 {till=2}
d: db "Ledger" @3,0 {till=2}
d2: db "Copy" "a little behind" @3,2
n -> g {till=2}
g -> a {till=2}
a -> d {till=2}
d ~> d2 "copies" {till=2}
step "A few servers run in region B, too small for everybody. They prove every day that it would work."
g2: gate "Gate" @1,2
a2: app "Services" "few, but running" @2,2
g2 -> a2
a2 -> d2
step "Region A is dark. Somebody decides. The copy becomes the owner, the servers grow, and DNS shows the new way."
x: gate "Gate" @1,0 {x}
y: app "Services" @2,0 {x}
z: db "Ledger" "5 s not copied" @3,0 {x}
n -> g2 {hot}
```

Amazon's guide gives the stages names, by how warm the second place is:

| | What runs in B | Back after | You pay |
| --- | --- | --- | --- |
| **Backup and restore** | nothing, only backups lie there | hours or a day | nearly nothing |
| **Pilot light** | the database copy | tens of minutes: start all servers | the copy |
| **Warm standby** | everything, but small | minutes: only grow | a part of A |
| **Active-active** | everything, and it works | nearly at once | full, twice, or [half more](@autoscaling) with three |

(The times are my rough sizes. The guide gives only the order.)

::: predict Region A stops at 12:00. The copy is 5 seconds behind. The plan says: after three failed checks, 30 seconds apart, call the person on duty, who decides. DNS answers live for 60 seconds. When does lunch go on, and what is missing?
---
90 seconds until the alarm. Five minutes, if all goes well, until somebody has understood and decided. One minute to make the copy the owner, one or two for DNS, and some phones keep the old address longer. So **about eight minutes**, of which the machines need three. Missing are the orders of the last 5 seconds before noon: in ten cities, 1,000 a second × 5 = 5,000 paid lunches. They are not in B. Perhaps they still exist in A, when it comes back, and then somebody must bring them together by hand. The words for these two numbers, RTO and RPO, are waiting in [recovery](@recovery).
:::

::: gadbad Both are well, only the cable is cut
I do not touch A or B. I cut the line between them. B sees nothing of A any more. What does B do, if a program decides? And what if I cut it when nobody is watching?
---
B thinks that A is dead, and makes itself the owner. A is alive and goes on writing. Now two Ledgers take orders, and both are sure to be right: **split brain**. When the cable is back, there are two order books that contradict each other, and money in both.

B cannot tell "A is dead" from "I cannot see A". You know this from [partial failure](@partial-failure). So the decision needs a third place that sees both, and whoever has two of three votes may go on: a [quorum](@quorums). And A must stop *by itself* when it has lost the majority. With only two places, let a person decide, who can pick up a phone and ask.
:::

::: trap The spare that was never driven
A second region that is used only in an emergency will not work in the emergency. A certificate has run out there, a limit is too small, a new service was forgotten. Two habits help. Send a few percent of the real customers there all the time, or change over on purpose every few months ([game days](@recovery)). And the change itself must not depend on what may be broken. Amazon's guide advises to use switches that are part of the running service, and not to count on starting and configuring new things in that hour.
:::

## Both work | active-active | reading near is simple, writing is the question

Now customers in Mumbai use A and customers in Singapore use B, both at full speed. If one goes dark, the other takes over. For reading that is simple: a copy in each place, some moments old. For writing you must choose.

::: trade Where may a write happen?
- One place for all (write global) | one truth, no conflicts | everybody far away waits for the long way with each write | much reading, little writing
- Each piece has a home (write partitioned) | writes are near and free of conflicts, as long as people stay at home | one more question for each request: where does this live? And a home can go dark | data that clearly belongs somewhere: a lunch, an account
- Everywhere (write local) | always near, always open | two people change the same thing in two places, and one change is lost, or you need [data types that merge](@crdts) | carts, likes, presence
- Everywhere, and all agree first ([consensus](@consensus)) | one truth and no lost writes, even if a region dies | each write waits for the nearest majority, tens of milliseconds | money, and you can afford both time and price
:::

```seq alt="The same change in two regions. The customer in Mumbai changes the address to office, the assistant in Singapore to home. Both are accepted. When the regions exchange their changes, the later clock wins and one change is lost without a word." still
actors: c "Customer" client, a "Region A" db, b "Region B" db, s "Helper" client
c -> a: address = office
a --> c: saved
s -> b: address = home
b --> s: saved
par
a ->> b: address = office, 12:00:01.200
b ->> a: address = home, 12:00:01.350
end
note a,b: the later clock wins: home. Nobody tells the customer.
```

## Everything has a home | homing | find the home first, then do all the work there

For Dabba the second row is perfect, because a lunch **never leaves its city**. Customer, kitchen, rider and order are all in Pune, so all of it lives in one region, and an order never has to cross. Only the way to the home must be known at the door:

```py run hl="HOME[city]"
from zlib import crc32

HOME = {"mumbai": "west", "pune": "west", "chennai": "south"}
CELLS = {"west": 4, "south": 2}


def place(city: str, kitchen: int) -> str:
    region = HOME[city]
    cell = crc32(f"{city}/{kitchen}".encode()) % CELLS[region]
    return f"{region}-{cell}"


for city, kitchen in [("mumbai", 7), ("pune", 7), ("chennai", 7)]:
    print(f"kitchen {kitchen} in {city:8} lives in {place(city, kitchen)}")
```

The table `HOME` is small, changes a few times a year and is needed by every request. So it is copied to every door, and it works from the copy when its source is down. It is also the tool for moving: copy the data of Pune, stop its writes for a moment, change one line.

What about people who travel? A customer from Pune who eats in Chennai places an order whose home is Chennai. The *account* stays at home in the west, and the order takes along what it needs: name, phone, address. What about things that belong to no city, such as a voucher that may be used once in all of India? Those are the hard ones. They need one home for all, and a longer wait. Good designs have few of them.

::: bhola Lunch in Frankfurt
"My cousin opens in Frankfurt! Same app. The customers there want it quick, and a lawyer says that their data must stay in Europe." What has to change?
---
Very little, if the home is already part of each order. Frankfurt becomes a new line in `HOME`, with a region in Europe. Orders, accounts and logs of its customers live there. **Logs** too, and backups, and the copies for the analysts: those are the places where people forget that they are holding personal data. What may cross the border is what names nobody: sums, menus, programs. What the law asks for exactly is a question for the lawyer. What *you* must be able to say is where each kind of data lies.
:::

## Small worlds | cells | a failure should end at a wall you chose

All customers in one large system means that one failure can reach all of them: a bad release, a poisoned request that kills each server it touches, a table that is full. Regions do not help much, since the same release goes to all.

So build the system several times, small and complete, and give each copy a share of the customers. Such a copy is called a **cell**. Cells share nothing: no database, no queue, no cache.

```arch alt="A thin router leads customers to one of three cells. Each cell has its own services and its own database. Cell two is red, the others go on." gx=60
r: gate "Cell router" "a small table, nothing else" @0,1
a1: app "Services" "cell 1" @1,0
d1: db "Ledger 1" @2,0
q1: queue "Patience 1" @3,0
a2: app "Services" "cell 2" @1,1 {hot}
d2: db "Ledger 2" @2,1 {hot}
q2: queue "Patience 2" @3,1 {hot}
a3: app "Services" "cell 3" @1,2
d3: db "Ledger 3" @2,2
q3: queue "Patience 3" @3,2
r -> a1
r -> a2
r -> a3
a1 -> d1
d1 -- q1
a2 -> d2
d2 -- q2
a3 -> d3
d3 -- q3
```

With 20 cells, a broken one is trouble for 5% of the customers. That number is called the **blast radius**. There are two more gifts. A new version goes to one cell first, and only then to the others ([deploys](@deploys)). And you know how much a cell can carry, because you can test a small one to the point where it breaks. For growth you add a cell of known size, and you never enter unknown country.

The price: more pieces to run, some idle room in each, and everything that goes *across* cells becomes hard, such as "all orders in India today" (answer it from the [analytics store](@analytics-store)). And the router is now the one thing that all share. So keep it as thin as you can: a table and nothing clever.

::: draw Ten cities, one night
Draw Dabba for ten cities: two regions, cells inside them, the home of each kind of data (menus, orders, accounts, vouchers), and what happens when the western region goes dark at noon. Which customers notice?
---
```arch alt="DNS and a router lead to region West with cells for six cities and region South with cells for four cities. Each region keeps a copy of the orders of the other. Vouchers have one home in the west and a copy in the south." gx=54
group "West" : w wd v
group "South" : s sd vc
n: dns "DNS and router" "city to cell" @0,1
w*4: app "West, 4 cells" "Mumbai, Pune, 4 more" @1,0
wd: db "Orders West" "and copy of South" @2,0
v: db "Vouchers" "one home for all" @3,0
s*3: app "South, 3 cells" "Chennai, 3 more" @1,2
sd: db "Orders South" "and copy of West" @2,2
vc: db "Voucher copy" @3,2
n -> w {from=t to=l}
n -> s {from=b to=l}
w -> wd
s -> sd
w -> v {from=t to=t mid=-24}
wd <-> sd "each copies the other"
v ~> vc
```
West goes dark. The six western cities stop for minutes, until somebody makes South the owner of their orders. The four southern cities notice **nothing**, except that their services asked the west for each voucher, so nobody can use one until the copy is in charge (or South accepts them on trust, up to ₹100 each, and settles later). For this day, South must have room for the west too: its servers can be started within minutes, if the cloud has some left that day. Its database cannot. So the database is large from the start.
:::

::: quiz Two regions both accept writes for all customers, without asking each other. What did you gain, and what did you lose?
- [x] Each write is quick and works even if the cable is cut, but two changes of the same thing can collide
- [ ] Nothing can be lost any more, because everything exists twice
- [ ] The regions now need twice as long for each write
---
That is the "write local" row. Nobody waits for the other side, so nobody can know in time that the other side is changing the same thing. Either such a collision does no harm in your data, or you need a home for each piece.
:::

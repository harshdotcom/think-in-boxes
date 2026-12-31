---
title: "Design a ride service"
key: Ride service
lead: "Somebody stands in the rain and presses a button, and four minutes later a car stops in front of them. In between lie 75,000 positions a second, a decision that is better when you wait two seconds, and one promise: a driver is never given away twice."
hook: "The scooter in the middle is nearest to Asha, but it is also the only one near Dev. If you serve whoever asked first with whatever is nearest, one of them waits for a long time."
links: "geo-index: how to find the drivers near a point; state: the trip as a state machine in code; a-eta: how many minutes really, a box that guesses; locks: a lease, here for a person; d-tickets: the same promise for seats; sagas: when trip and driver lie in two databases"
terms: "supply and demand = free drivers and waiting riders in one area at one time; dispatch = deciding which driver goes to which rider; ETA = estimated time of arrival; batched matching = collecting requests for some seconds and deciding on all of them together; offer = a trip shown to one driver, for a few seconds; surge = a higher price where more people ask than drivers are free; map matching = moving a jumpy position onto the road it probably belongs to"
docs: "How Uber matches riders and drivers | https://www.uber.com/gb/en/marketplace/matching/; Uber's Fulfillment Platform, re-architecture 2021 | https://www.uber.com/gb/en/blog/fulfillment-platform-rearchitecture/; Reinforcement Learning at Lyft, 2023 | https://arxiv.org/pdf/2310.13810; H3, Uber's hexagonal grid, 2018 | https://www.uber.com/us/en/blog/h3/"
---
```scene alt="A street at night. From left to right: a far scooter, a waiting person called Asha, a scooter in the middle, and a waiting person called Dev. A red dashed arrow leads from the middle scooter to Asha, two green arrows lead from the left scooter to Asha and from the middle one to Dev."
const g=night({moon:0}); scooter(46,g,{}); person(168,g,{i:3,look:'r',mood:'calm',label:'Asha'}); scooter(282,g,{}); person(420,g,{i:0,look:'l',mood:'worried',label:'Dev'}); arrow([274,g-62],[190,g-128],{c:'r',dash:1,bend:.3}); arrow([66,g-62],[146,g-110],{c:'g',bend:-.3}); arrow([304,g-62],[396,g-112],{c:'g',bend:-.3}); text(240,42,'the nearest is not always the best',{size:16,c:'y'});
```

::: why
A taxi rank works because people and cars come to one place. Without a rank, two groups of strangers are spread over a city, and none of them can see the others. Somebody must know where everybody is **now**. "Now" is the hard word: after ten seconds a car is a hundred metres on. So the largest stream of data in this design is one whose content is worthless almost at once. And next to it, in the same system, there is a small stream that must be exact to the last bit: who drives whom, and what it costs.
:::

::: talk
bhola: Take the nearest driver. What is there to design?
juhi: Nearest by air, across the river?
bhola: ... the nearest by road.
gadbad grin: And if two people ask at the same second, and both get him?
:::

## Ask, then count | ask and count | 75,000 positions a second, and 100 trips

| Question | Answer (assumed) | What follows |
| --- | --- | --- |
| How many trips? | 3 million a day, in 50 cities | little work for a database |
| How many drivers at the peak? | 300,000 with the app open | they send a position every 4 seconds |
| How soon must a rider get a driver? | within some seconds | the choice is made in memory |
| May a driver get two trips at once? | never | one record decides |
| May a position be lost? | yes, the next one comes at once | do not write it to a database first |

```py run
trips, drivers, every = 3_000_000, 300_000, 4
asked = trips / 86_400 * 3  # the peak is three times the average

print(f"positions     {drivers / every:10,.0f} a second")
print(f"in memory     {drivers * 100 / 1e6:10,.0f} MB, 100 bytes for a driver")
print(f"kept a day    {drivers / 3 / every * 86_400 * 50 / 1e9:10,.0f} GB, "
      "if a third of that is on trips")
print(f"new trips     {asked:10,.0f} a second")
print(f"busy drivers  {asked * 20 * 60:10,.0f}, at 20 minutes for a trip")
print(f"trip changes  {asked * 8:10,.0f} a second, 8 for each trip")
```

The positions of a whole country fit into the memory of a phone. It is the *stream* that is large, not the state. And the trips, where the money is, make under a thousand writes a second: one good database could do it. So: two different roads, as in every good design with two kinds of data.

## Where is everybody? | positions | in memory, by cell, only the newest one counts

The driver's app holds one open line and sends `driver, place, time, free or busy`. A **location service** keeps the newest entry of each driver in memory, sorted into [cells](@geo-index), for example the hexagons of H3 that Uber made for this purpose. To find candidates, it looks into the rider's cell and the rings around it. Everything belongs to a city, so each city is a world of its own, on its own machines.

What if such a machine dies? Look how kind this data is.

::: predict The machine with all positions of Pune dies. A fresh one starts, with an empty memory and no backup. How long until it knows where everybody is?
---
Four seconds. Each driver sends the next position without being asked, and after one round the memory is complete. This is **soft state**: it repairs itself, because its source speaks all the time. A backup would be older than the next message. So spend no effort on saving it, and all your effort on noticing quickly that the machine is gone.
:::

An entry that is older than, say, 20 seconds must be ignored. The driver may be in a tunnel, or asleep. And if an old message overtakes a new one, compare the times that the *same phone* put on both, and keep the larger.

For trips we do keep the path, for the bill and for complaints: the positions also flow into a [log](@event-logs), in bundles, and from there into cheap storage. Nobody waits for that.

## Who gets whom? | batch | wait two seconds, and decide for all together

First, candidates by distance: cheap, from memory, perhaps the 20 nearest. Then the real question, how many **minutes** by road: expensive, so only for those 20. A river, a one-way street or the wrong side of a motorway turns 300 metres into ten minutes. How that number is guessed is [a design of its own](@a-eta).

Then the choice. The obvious rule is "first come, first served, with the nearest". Uber writes that it worked like this in the beginning, and that a few seconds of waiting, to look at all riders and drivers of an area **together**, lowered the average wait. Here is the difference, in a small town of 5 by 5 kilometres:

```py run type hl="minutes(d, r) for d, r in zip(chosen, riders) || key=sum"
import random
from itertools import permutations
from math import dist

type Place = tuple[float, float]
random.seed(4)


def minutes(driver: Place, rider: Place) -> float:
    return dist(driver, rider) * 3  # 20 km an hour


def first_come(drivers: list[Place], riders: list[Place]) -> list[float]:
    free, waits = list(drivers), []
    for rider in riders:
        nearest = min(free, key=lambda d: minutes(d, rider))
        free.remove(nearest)
        waits.append(minutes(nearest, rider))
    return waits


def together(drivers: list[Place], riders: list[Place]) -> list[float]:
    plans = (
        [minutes(d, r) for d, r in zip(chosen, riders)]
        for chosen in permutations(drivers, len(riders))
    )
    return min(plans, key=sum)


def town(n: int) -> list[Place]:
    return [(random.uniform(0, 5), random.uniform(0, 5)) for _ in range(n)]


rounds = [(town(6), town(5)) for _ in range(400)]
for rule in (first_come, together):
    waits = sorted(w for d, r in rounds for w in rule(d, r))
    print(f"{rule.__name__:<11} average {sum(waits) / len(waits):.1f} min, "
          f"slowest twentieth over {waits[int(len(waits) * 0.95)]:.1f}")
```

Nine per cent less waiting, for everybody together, with the same drivers. Trying all orders works for five riders. For hundreds, this is the **assignment problem**, a table with riders as rows, drivers as columns and minutes in the cells. The Hungarian method solves it in a time that grows with the third power of the size, so 500 by 500 is no trouble. Lyft describes the same shape: every few seconds one matching over all pairs, with a weight for each pair that also says what this driver will be worth elsewhere later.

::: trade How long do you collect?
- Not at all | the quickest answer | a driver given to the first is missing for the second | the middle of the night, few people
- Some seconds | better pairs, fewer long waits | every rider looks at a spinning wheel for that time | the busy hours of a city
- Half a minute | hardly better pairs than after some seconds, if many ask | people open the other app | trips booked for tomorrow
:::

::: note When more people ask than drivers are free
Then no matching helps: some will not get a car. A higher price, **surge**, does two things at once. Some riders wait or walk, and some drivers come. In outline: count, for each cell and minute, how many ask and how many are free. Smooth the ratio over the neighbours and over some minutes, or the price jumps from one street to the next. Turn it into a factor with a ceiling. And **freeze the price in the trip** when the rider agrees: it is a promise, not a live value. What is fair in a storm is for people to decide, and in some places the law sets a limit.
:::

## One driver, one trip | trip states | the record decides, not the phone

```state alt="A trip starts as asked. An offer goes to a driver. If the driver says no or stays silent, it is asked again. If accepted, the driver is on the way, then the rider is on board, then it is finished. From asked, offered and on the way it can be cancelled."
[*] @0,0
a: state "Asked" @1,0
o: state "Offered" "to one driver, 10 s" @2,0
w: state "On the way" "driver is ours" @3,0
r: state "On board" @4,0
f: final "Finished" "price is fixed" @4,1.5
c: bad "Cancelled" @2,1.5
[*] -> a
a -> o "matched"
o -> a "no, or silence" {from=t to=t}
o -> w "yes"
w -> r "picked up"
r -> f "arrived"
a -> c "cancel" {from=b to=l}
o -> c "cancel"
w -> c "cancel" {from=b to=r}
```

The match is not the end. It is an **offer**, shown to one driver for ten seconds. Then come the difficult moments: two matchers want the same driver, the driver taps "yes" as the time runs out, the rider cancels in the same second. All of them have one answer. The change is a single conditional update of the record, and it says what must *still* be true:

```sql run file=rides.sql quiet
CREATE TABLE drivers (id int PRIMARY KEY, trip int, until timestamptz);
INSERT INTO drivers VALUES (7, NULL, NULL);
```

```sql run sessions with=rides.sql
A> BEGIN;
A> UPDATE drivers SET trip = 501 WHERE id = 7 AND trip IS NULL;
B> UPDATE drivers SET trip = 502 WHERE id = 7 AND trip IS NULL;
A> COMMIT;
B> SELECT trip FROM drivers WHERE id = 7;
```

Two matchers, one driver. The second waits for the first, looks again, and changes **0 rows**. That zero is the answer "somebody was quicker", and trip 502 goes back into the next round. No lock service, no clock.

Trip and driver change together, "yes" makes the trip *on the way* and the driver *busy*. If both records lie in one database, that is one transaction. If not, it is a [saga](@sagas) with all its in-between states. Uber wrote in 2021 that it had used sagas over a store with best-effort consistency for years, and then rebuilt the core on a database with transactions across machines.

::: gadbad "Yes", eleven seconds later
The driver taps "accept" after nine seconds, in a tunnel. The message needs two more. Meanwhile the offer has run out, and I have offered the trip to somebody else, who accepts. Then the first "yes" arrives. Who drives?
---
The second one. "Yes" is an update too: `SET state = 'on the way' WHERE trip = 501 AND state = 'offered' AND driver = 7`. The trip is no longer offered to driver 7, so 0 rows change, and the app says "too late, sorry". The time on the driver's screen is only decoration. The server's record decides. Let the server wait a second or two longer than the screen shows, and most of these sad moments disappear. The opposite error, to believe the phone, sends two cars to one corner.
:::

## Let it grow | boxes | positions on one road, trips on another

```arch alt="The design grows in five steps: apps with a trip service and database; then a location service in memory; then a matcher that asks for minutes; then gates with open lines for offers; then a log for bills and history." gx=64
step "Apps, a service and a database with trips. It works for one small town."
r: client "Rider app" @0,0
d: client "Driver app" @0,2
t: app "Trips" "states, exact" @2,0
b: db "Ledger" "trips, drivers" @3,0
r -> t "a ride, please"
t -> b
step "75,000 positions a second never touch the database. They live in memory, sorted by cell."
l: cache "Where" "newest place of each" @2,2
d -> l "I am here, every 4 s"
step "The matcher collects for two seconds, takes candidates from memory, asks for the minutes by road, and decides."
m: worker "Matcher" "one for each city" @2,1
e: model "Minutes" "by road" @3,1
t <-> m
l -> m "who is near?"
m <-> e
step "The offer must reach the driver at once, and the rider wants to see the car move. Both hold an open line."
g: gate "Gate" "open lines" @1,1
m ~> g "offer"
g ~> d {from=b to=t}
g ~> r {from=t to=b}
step "Bills, receipts, statistics and the path of each trip read from a log. A slow bill never stops a ride."
q: log "Events" @4,0
w: worker "Bills, history" @4,1
b ~> q
q -> w
```

Count what is exact here: only the ledger. Everything else may be a few seconds old, or start again from nothing.

::: bhola "The concert is over!"
"At eleven at night 20,000 people come out of one door, and all want a car at once. In the *same* cell! What does your beautiful grid do?"
---
Three things break. The **cell** is hot: all requests go to one matcher and one piece of memory. That is the smaller problem, since even 20,000 entries are little. The **table** is too large: 20,000 riders by the few hundred drivers near them, every two seconds. So admit only as many riders to each round as there are drivers, in the order in which they came, and tell the others honestly "about 25 minutes". Now they are in a [queue](@queues) and not in a lottery. The **street** is the real limit: 300 cars cannot stop at one door. So the product changes: named meeting points in the streets around, each with its own line, or cars that wait in a row and take the next person, as at an airport. The best box in this design may be a sign on a lamp post.
:::

## What they may ask next | defend | jumping dots, dead cities, cheating phones

::: ask The car jumps across the river on the map. Why?
The position of a phone is often wrong by some metres, and between tall houses by far more. Two cures. For the picture: move the dot smoothly along the road and not from point to point. For the bill: **map matching**, which looks at the whole path and asks which roads explain it best. A single dot beside the river means nothing. Ten dots on the bridge do.
:::

::: ask A whole data centre dies. What happens to the people in the cars?
The trips are copied to another place [before they are confirmed](@regions), so the ledger goes on there. Positions come back by themselves in some seconds. Both apps keep the trip on the phone too, so the driver can finish without any server, and the path is sent later. Offers that were open are lost, and those trips are asked again.
:::

::: ask Why not let the drivers choose from a list?
That is a real alternative, and some services work like this. No matcher, no offers. But the good trips are taken in a second by whoever is quickest, bad ones wait for ever, and riders do not know whether anyone will come. The `UPDATE ... WHERE trip IS NULL` is needed all the same.
:::

::: draw From the button to "your driver is Meera"
Draw the messages between the rider, the trip service, the matcher, the location memory, the ledger and Meera. Mark the one line at which Meera becomes *ours*. What if she says nothing?
---
```seq alt="The rider asks. The trip service writes the trip as asked and tells the matcher. After two seconds the matcher takes candidates from memory, chooses Meera, and the ledger marks trip and driver as offered. Meera gets the offer. On yes, the ledger sets both to on the way, and the rider is told. On silence the offer is taken back and she is free again."
actors: r "Rider" client, t "Trips" app, b "Ledger" db, m "Matcher" worker, w "Where" cache, d "Meera" client
r -> t: a ride, please
t -> b: trip 501 is asked
t ->> m: 501
... two seconds of collecting
m -> w: who is near?
m -> t: 501 to Meera
t -> b: offered, if both are still free
t ->> d: 10 seconds: yes?
alt she says yes
d -> t: yes
t -> b: on the way, if still offered to her
t ->> r: your driver is Meera
else silence
t -> b: asked again, Meera is free
end
```
She is reserved at "offered", and ours at "on the way". Both are conditional updates of the same two records.
:::

::: quiz The location service of one city loses its whole memory. What do you do?
- [ ] Restore the last backup and replay the log since then
- [ ] Stop the matching until every driver has signed in again
- [x] Start it empty: after a few seconds the drivers have filled it again
---
Each position is replaced every four seconds anyway, so any backup would be older than the next message. Data that is repeated all the time by its source needs no rescue. For the trips the opposite is true: nobody will send them again.
:::

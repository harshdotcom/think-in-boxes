---
title: "Consensus: how machines agree, with Raft"
key: Consensus
lead: "Several machines must keep the same list in the same order, although some die and messages get lost. Consensus is the method, a majority is the trick, and Raft is the version of it that was designed to be understood."
hook: "Three of five said yes. The one who sleeps does not matter, and the one who disagrees does not matter either. Two leaders in one term are impossible, because nobody votes twice."
links: "quorums: the overlap of two majorities, used here for order; cap: this is the C choice, the minority falls silent; locks: what most people use consensus for; sharding: one consensus group for each shard; replication: what goes wrong when a leader is chosen without a vote"
terms: "consensus = several machines decide on one value and never change their mind; replicated log = the same list of commands on every machine; term = a numbered period with at most one leader; leader election = choosing the one machine that orders the commands; committed = stored by a majority, so it can no longer be lost; follower = a machine that copies the leader's list; heartbeat = an empty message by which the leader says I am still here; split vote = nobody got a majority, so the vote is repeated"
docs: "In Search of an Understandable Consensus Algorithm (Raft), extended version | https://www.cs.bu.edu/~jappavoo/jappavoo.github.com/451/papers/raft-extended.pdf; Impossibility of Distributed Consensus with One Faulty Process, 1985 | https://groups.csail.mit.edu/tds/papers/Lynch/jacm85.pdf; Frequently asked questions, etcd documentation | https://etcd.io/docs/v3.5/faq/"
---
```scene alt="Five small servers in a row. The first asks: may I lead term 3? Two others hold up a yes. One is asleep, one says no. A sign shows three of five."
const g=night({moon:0}); hands(62,g,{n:1,look:'r',mood:'proud',say:'May I lead\nterm 3?'}); hands(156,g,{n:2,look:'l',mood:'happy',hold:'yes'}); hands(244,g,{n:3,look:'l',mood:'happy',hold:'yes'}); hands(332,g,{n:4,look:'l',mood:'sleep'}); hands(420,g,{n:5,look:'l',mood:'doubt',hold:'no'}); box(196,70,96,34,'3 of 5',{fill:'g',size:18});
```

::: why
If two machines receive the same commands **in the same order**, starting from the same state, they end in the same state. So the hard problem of keeping copies equal shrinks to a smaller one: agree on **what is number 1, what is number 2, what is number 3**. The enemy is silence. A machine cannot tell a dead neighbour from a slow one, so it may never wait for everybody. It may only wait for more than half. And that is enough, because two groups of more than half always share a member, and that member remembers.
:::

::: talk
gadbad grin: Your leader is asleep. Who decides now?
juhi: The others vote.
gadbad: And when the old one wakes up and gives orders?
juhi happy: Its orders carry an old number. Nobody listens.
:::

## One list, the same everywhere | the log | same commands in the same order give the same state

```cells alt="Four entries in the leader's log. Two followers have the first three and one has all four. Entries one to three are committed." cw=112
place | 1 | 2 | 3 | 4
Leader | stock = 5 {g} | sell 1 {g} | sell 2 {g} | sell 1 {y}
Follower B | stock = 5 {g} | sell 1 {g} | sell 2 {g} | _
Follower C | stock = 5 {g} | sell 1 {g} | sell 2 {g} | _
> places 1 to 3 are on a majority: committed. Place 4 is only a wish so far
```

The list is called a **replicated log**. A machine carries out an entry only when it is **committed**, which means: safely on more than half of the machines. Everything in this lesson serves one sentence: *a committed entry never disappears and never moves*.

There are several methods. Paxos came first, and many found it hard to follow. **Raft** (2014) was designed to be understood, and it does so by cutting the problem in two: choose a leader, then let the leader decide the order.

## Choosing a leader | election | silence, a new term, more than half of the votes

Time is cut into **terms** with rising numbers. Each machine is in one of three states.

```state gx=150 gy=80 alt="Follower becomes candidate when it hears nothing from a leader. Candidate becomes leader with a majority of votes, or starts again after a split vote. Candidate and leader become follower when they see a higher term."
[*] @0,0
f: state "Follower" "copies" @1,0
c: state "Candidate" "asks for votes" @2,0
l: state "Leader" "orders the list" @2,1 {c=y}
[*] -> f
f -> c "silence too long"
c -> c "split vote: next term"
c -> l "more than half say yes"
c -> f "someone else leads"
l -> f "sees a higher term" {from=l to=b}
```

- The leader sends heartbeats. A follower that hears none for its **election timeout** raises the term by one, votes for itself, and asks the others.
- Each machine gives **one vote in each term**, first come, first served, and writes it to disk before it answers. So two leaders in one term would need two majorities, and one machine in both, voting twice. It cannot happen.
- Whoever sees a higher term than its own steps back at once. That is how an old leader that wakes up learns that its time is over.

If all five woke up at the same moment, each would vote for itself, and nobody would win. Raft's cure is luck, used well: everybody picks a **random** timeout, in the paper for example between 150 and 300 ms. Usually one is clearly first.

```py run
import random

random.seed(3)
MESSAGE = 10  # ms until a request for votes arrives


def two_at_once(spread: int, rounds: int = 20_000) -> float:
    clashes = 0
    for _ in range(rounds):
        first, second, *_ = sorted(random.uniform(0, spread) for _ in range(5))
        clashes += second - first < MESSAGE
    return clashes / rounds


for spread in (10, 50, 150, 500):
    print(f"spread {spread:3} ms: two candidates in {two_at_once(spread):.0%}")
```

A second candidate does not mean a failed vote. It means that one is possible, and then the next term tries again with new random times. The price of a larger spread is a longer silence after each death of a leader.

## Writing something down | commit | on more than half of the disks, then it is true

```seq alt="The client sends a command to the leader. The leader writes it to its log and sends it to four followers. Two answer. With its own copy that is three of five, so it is committed. The leader answers the client and tells the followers with the next message."
actors: c "Client" client, l "Leader" app, b "Follower B" db, d "Follower C" db, e "D and E" db
c -> l: sell 1
l -> l: write to own log
l -> b: place 4: sell 1
l -> d: place 4: sell 1
l -x e: place 4: sell 1
b --> l: saved
d --> l: saved
note l: 3 of 5: committed
l --> c: done
l ->> b: place 4 is committed
l ->> d: place 4 is committed
l ->> e: later: here is what you missed
```

The customer waits for **one trip to the faster half** of the group, plus writing to disk. Slow or dead followers do not hold anybody up. Each message also names the entry **before** the new one. If a follower has something else there, it says no, the leader goes one step back and tries again, until they agree. From there on the leader's list replaces the follower's.

## Why nothing gets lost | the voting rule | only vote for a list at least as complete as yours

A new leader forces its list on everybody. So it must already have everything that was committed. Raft makes sure of it with one more rule for voters: **say no to a candidate whose list is less complete than yours**. "More complete" means: a higher term in the last entry, or the same term and a longer list.

::: predict Five machines after a crash. Numbers are the terms of their entries. Which of them can win an election?
```cells alt="Machine A has entries of terms 1 1 2 2. B has 1 1 2 2. C has 1 1 2. D has 1 1. E has 1 1 1 1 1." cw=52
A | 1 | 1 | 2 | 2
B | 1 | 1 | 2 | 2
C | 1 | 1 | 2 | _
D | 1 | 1 | _ | _
E | 1 | 1 | 1 | 1 | 1
```
---
```py run
logs = {
    "A": [1, 1, 2, 2],
    "B": [1, 1, 2, 2],
    "C": [1, 1, 2],
    "D": [1, 1],
    "E": [1, 1, 1, 1, 1],
}


def completeness(log: list[int]) -> tuple[int, int]:
    return (log[-1], len(log))


for name, log in logs.items():
    yes = [v for v in logs if completeness(logs[v]) <= completeness(log)]
    print(f"{name}: {len(yes)} votes from {''.join(yes)}", len(yes) >= 3)
```
A, B and C. The third place is on A, B and C, so it is committed, and all three possible winners have it. That is no accident: a winner needs three votes, and any three machines include one of A, B and C, who would refuse a poorer list. **E has the longest list and still loses**, because its last entry comes from an older term.
:::

::: sim raft Kill the leader
Step until there is a leader, and write a few values. Then kill the leader, watch the term rise, and start the dead node again. Now cut the network, write a value, and step on. On which side does it become a full, committed box? What happens to the other side when the cable is mended?
:::

::: deep One more rule, for the hostile expert
A new leader may find an entry of an **older** term that is on a majority of machines but was never confirmed. It must not call it committed by counting copies: the Raft paper shows a sequence of crashes after which such an entry is still overwritten. So a leader commits by counting only entries of **its own term**. As soon as one of those is committed, everything before it is, too. That is why many systems let a new leader write one empty entry first.
:::

## What a majority buys, and costs | 2f + 1 | five machines survive two deaths

```py run
print("machines  majority  may die")
for n in range(1, 8):
    print(f"{n:5} {n // 2 + 1:9} {n - (n // 2 + 1):8}")
```

An even number buys nothing: four machines survive one death, exactly like three, and there is one more that can die. Use three or five. The makers of etcd advise at most seven, because every write has to reach more than half.

Know the limits:

- **It does not make you faster.** All writes go through one leader. More machines mean more safety and slower writes. For more speed, cut the data into shards and give each its own small group.
- **It needs quick disks.** Each promise is forced to disk first. The etcd manual asks for 99% of these writes under 10 ms.
- **A minority does nothing.** With two of five left, the group refuses all writes until a third returns. That is the [choice for C](@cap).

::: note Can it always decide?
Fischer, Lynch and Paterson proved in 1985 that no method can **guarantee** a decision in finite time, if messages may take any time and one machine may die. Raft does not break this law. It never gives a wrong answer, but with enough bad luck it could hold elections for ever. Random timeouts make that luck very unlikely.
:::

::: gadbad The leader that did not know
Five machines, A leads. I cut A and B off from C, D and E. The three choose C in a new term, and customers there change a price to 140. A customer on the other side asks A for the price. A still believes that it is the leader. What does it say?
---
If A answers from memory, it says 120, and that is wrong: not [linearizable](@consistency). A **write** on A would hang for ever, since A cannot reach three. But a plain read needs no majority, and that is the trap. So before a leader answers a read, it asks more than half: "am I still the leader?" A gets one yes, from B, and stays silent. There is a cheaper way, a **lease**: "for the next few seconds nobody else will be elected". It saves the trip and trusts the clocks instead.
:::

::: trade How do you get consensus into your system?
- Use a database that has it inside | nothing to run, nothing to learn at night | its limits are yours | most teams, most of the time
- Run etcd, ZooKeeper or Consul beside your system | small, exact truth for all: who leads, which settings | three to five more machines to look after, and only for small data | many services need one common truth
- Build on a Raft library | full control, no network hop | you own the hardest code in the company | you are writing a database
:::

::: bhola All orders, please
"This Raft never loses anything? Then put **everything** through it! Orders, menu views, the position of every scooter." What do you answer?
---
Rider positions first: 100,000 riders, every five seconds, are 20,000 writes a second through one leader's disk, for data that is worthless after five seconds. That goes to a store in memory. Orders are 1,000 a second at the peak, and losing one hurts, so a database that uses consensus for each shard is right for them. Consensus is for facts that must never be contradicted, and those are fewer than it seems.
:::

::: draw Who needs the group of five?
Dabba has order servers, a sharded order database, a scheduler that must run only once, and settings that all servers read. Draw where a small consensus group sits, and which arrows go to it for every order.
---
```arch alt="Order servers write orders to the shards. Beside them stands a small group of three machines. The scheduler asks it who is on duty, the order servers watch it for settings and for the map of shards. No order goes through it."
a*3: app "Order servers" @0,0
s*3: db "Order shards" "each with its\nown leader" @1,0
k*3: store "etcd, 3 machines" "who leads, settings,\nmap of shards" @0,1 {icon=lock}
c*2: cron "Scheduler" "one works,\none waits" @1,1
a -> s "every order"
k ~> a "tells changes"
c ~> k "am I on duty?"
```
None. If you drew an arrow from every order to the group, you built a bottleneck. It holds the few facts on which everybody has to agree, and tells the others when they change.
:::

::: quiz Why does a leader need the votes of more than half, and not of any three machines, in a group of seven?
- [ ] More votes make the vote faster
- [ ] Three machines could be broken
- [x] Two groups of three could each choose a leader in the same term
- [ ] It is a convention without a deeper reason
---
In seven machines there is room for two separate groups of three. There is no room for two separate groups of four, and the shared machine votes only once in each term.
:::

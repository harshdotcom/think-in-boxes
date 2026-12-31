---
title: "Replication: more than one Ledger"
key: Replication
lead: "Keep the same data on several machines, so that one of them may die and many of them may answer. The copying is the small part. The hard part is the time in which the copies are not equal."
hook: "One Ledger decides and writes, two copy from its book. They are never quite finished. That small distance is what this whole lesson is about."
links: "caching: also a copy, but one that nobody promised to keep up to date; quorums: copies without a leader, in full; consistency: names for the old answers that a copy may give; consensus: how machines choose a leader without two winners; recovery: why a copy is not a backup"
terms: "replication = keeping the same data on several machines; leader = the one copy that accepts writes, also called primary or master; follower = a copy that repeats the leader's changes in the same order, also called replica or standby; replication lag = how far a follower is behind; synchronous = the customer hears done only after a second machine has it; asynchronous = the customer hears done at once and the copying follows; failover = a follower takes over from a dead leader; split brain = two machines both believe that they are the leader; fencing = making sure that an old leader can no longer write"
docs: "Log-shipping standby servers, PostgreSQL 16 | https://www.postgresql.org/docs/16/warm-standby.html; Failover, PostgreSQL | https://www.postgresql.org/docs/17/warm-standby-failover.html; October 21 post-incident analysis, GitHub 2018 | https://github.blog/news-insights/company-news/oct21-post-incident-analysis/; Comparison of different solutions, PostgreSQL 16 | https://postgresql.org/docs/16/different-replication-solutions.html"
---
```scene alt="One Ledger on the left writes into a book that shows line 7. Two smaller Ledgers on the right copy from it. One shows line 7, the other shows only line 5 and hurries."
const g=night({moon:440}); ledger(88,g,{look:'r',mood:'proud',label:'leader'}); paper(52,52,72,50,'line 7',{size:16}); ledger(270,g,{look:'l',mood:'happy',k:.8,label:'follower'}); paper(238,64,64,42,'line 7',{size:15}); ledger(400,g,{look:'l',mood:'worried',k:.8,label:'follower'}); paper(368,64,64,42,'line 5',{size:15}); arrow([140,78],[228,82],{bend:-.12,c:'o'}); arrow([140,66],[362,60],{bend:-.16,c:'o',dash:1});
```

::: why
A machine can die, and a disk with it. If the orders of a city exist in **one** place, they are one accident away from being gone. So there must be a second place, on another machine, better in another building.

But a message to that other place takes time, half a millisecond in the same building and tens of milliseconds to another city. During this time the two places are **not equal**. No product can remove that moment. You can only decide who waits for it: the one who writes, or the one who reads.
:::

::: talk
bhola: Two databases. If one dies, the other goes on. Finished!
juhi think: And the order that came in the second before it died?
gadbad grin: And if it did not die? If only the cable did?
ledger worried: Then there are two of me.
:::

## One writes, the others follow | leader, followers | one order for all changes, copied as a log

If two machines both accept writes, they can disagree about which change came first. The usual way avoids the question: **one** copy is the **leader** and takes all writes. It puts them in one order, in its [write-ahead log](@lsm-trees). The **followers** read this log and do the same things in the same order. Same start, same steps, same order: they must end in the same state.

```arch alt="In three steps: first one leader with its log, then a follower in another building that repeats the log, then readers who ask the followers while all writes go to the leader."
step "All writes go to one leader. Its log is the one true order of what happened."
a*3: app "Order service" @0,1
l: db "Leader" "writes and reads" @2,1
a -> l "writes"
step "A follower in another building receives the log and repeats it. It can take over."
f1: db "Follower 1" "other building" @3,0
l ~> f1 "log" {hv}
step "More followers answer questions. Reading is spread out, writing is not."
f2: db "Follower 2" "for readers" @3,2
l ~> f2 "log" {hv}
a -> f2 "reads that may\nbe a little old" {vh}
```

What exactly is sent? There are three answers, and you will meet all of them.

| What travels | Good | Watch out |
| --- | --- | --- |
| The **command**, `UPDATE ... SET at = now()` | short | `now()` and `random()` give another result on each machine |
| The **bytes** of the log (*physical*) | exact, cheap, the usual choice for a standby in PostgreSQL | both sides need the same major version, and all of the database goes along |
| The **changed rows** (*logical*) | works between versions, and for some tables only | more work for the follower, and a changed table needs care |

## Reads grow, writes do not | what it buys | every copy must do every write

::: predict One machine can do 20,000 small operations a second (an assumption). At ten cities Dabba writes 1,000 a second and wants to read 50,000. How many machines? And how many if it wrote 15,000 a second?
---
Every copy repeats **every** write. So each machine has 20,000 minus the writes left for reading.

```py run
from math import ceil

CAN = 20_000
for writes in (1_000, 15_000, 19_000):
    left = CAN - writes
    print(f"{writes:6,} writes: {left:6,} reads left on each,", end=" ")
    print(f"{ceil(50_000 / left)} machines for 50,000 reads")
```
With few writes, three machines do it, and a fourth lets one of them die. With many writes, each new machine is busy with copying. At 20,000 writes a second no number of copies helps, because the leader itself is full. Then you must **divide** the data, which is [the next lesson](@sharding).
:::

Remember it as one line: *copies help readers and survive accidents. They never help writers.*

## When may you say "saved"? | sync or async | who waits: the writer now, or the reader later

The leader has written the order into its own log. Does it answer Asha now, or does it wait until a follower has it as well?

```time unit=ms max=50 alt="Three bars show how long the customer waits. Waiting for nobody takes 1 ms, for a follower in the next building 2 ms, for one in Delhi 41 ms."
"for nobody" 0..1 "" g
"for the next building" 0..2 "" y
"for Delhi as well" 0..41 "the customer waits: 41 ms" r
```

(Assumed times: 1 ms for the leader's disk, 1 ms for the next building and its disk, 40 ms for a city far away.)

::: trade Who waits?
- **Asynchronous** | the fastest answer, and a slow follower harms nobody | if the leader dies now, the last writes are gone, although their authors heard "saved" | likes, views, menus, a copy in another country
- **Synchronous, one near follower** | the order survives the death of one machine | about one more message for each write. If the follower dies, writes **stop** | orders and money, with a second follower ready
- **Any 1 of 2** (or 2 of 3) | survives a death on either side, and waits only for the quicker one | one more machine | what most careful teams choose
- **Synchronous with all** | every copy knows it | the slowest one decides, and one dead copy stops everything | almost never
:::

PostgreSQL sends asynchronously unless you say otherwise. Its manual puts the usual delay under one second, if the follower is strong enough. The third line of the table is one setting there: `synchronous_standby_names = 'ANY 1 (s1, s2)'`.

::: trap "Synchronous" does not mean "visible"
With PostgreSQL's `synchronous_commit = on`, the leader waits until the follower has the change **on its disk**. The follower may not have **applied** it yet. The order now survives the death of the leader, but whoever reads from this follower may still not see it. For that there is a stronger setting, `remote_apply`, and it waits longer. Ask of every product: received, written, or visible?
:::

## The distance behind | lag | a busy follower falls behind, and forgives slowly

A follower is usually a fraction of a second behind. Then somebody starts a large job.

::: predict Normal days bring 500 changes a second. At 0:00 a job rewrites prices, and for 5 minutes the leader makes 3,000 changes a second. The follower can repeat 2,000 a second. How old are its answers in the worst moment, and when is that?
---
```chart x="minutes after the job began" y="age of the follower's answers, s" h=250 alt="The age rises in a straight line to 150 seconds at seven and a half minutes, and falls to zero at eight minutes and twenty seconds. The job itself ended at five minutes." cap="The worst moment comes after the job has ended."
line r: 0,0 7.5,150 8.33,0 "age of an answer"
at x 5 "job ends"
```
It is **150 seconds**, and the peak comes two and a half minutes *after* the job has ended. At minute 5 the follower has done 600,000 of 900,000 changes. It still has to work through the thick part of the log, and there each second of repeating brings it only two thirds of a second forward. Only at 7:30 does it reach the quiet part.

So never measure lag only as "bytes waiting". Ask how **old** the answers are, and slow such jobs down: small pieces, with a pause when the lag grows.
:::

What does the customer see? Asha orders, the page loads again, this time from a follower, and says *no orders yet*. She orders once more. Now she has two lunches. The usual cures:

- **Read your own things from the leader**, for example for some seconds after you wrote. The restaurant list may come from a follower, *your* orders may not.
- **Carry a number.** The write returns its place in the log, and a follower that is not that far yet must not answer.
- **Do not ask at all.** The app knows what it sent and shows it.

The promises behind these cures have names. You will meet them in [consistency](@consistency).

## When the leader falls | failover | notice, choose, lock out, promote, redirect

```flow alt="Five steps from top to bottom. The leader is silent. If too few witnesses agree, wait. If a majority agrees, choose the follower that is furthest, lock the old leader out, promote and redirect." gy=30
a: start "The leader is silent" @0,0
b: ask "Do most witnesses\nagree?" @0,1
w: end "Wait" "perhaps only our cable" @1,1
c: step "Take the follower that\nhas the most of the log" @0,2
d: step "Lock the old one out" "fencing" @0,3 {hot}
e: ok "Promote, and send\nall writes there" @0,4
a -> b
b -> w "no"
b -> c "yes"
c -> d
d -> e
```

Count the pause. Suppose a check runs every 2 seconds and 3 failures count: 6 seconds. Choosing and promoting takes 5, until all servers use the new address 5 more. That is **16 seconds** without writes. Checking more often makes the pause shorter, and raises the danger of declaring a machine dead that was only slow.

The follower that takes over does not know what it never received:

```py run hl="self.log += leader.log || while same || lost ="
from dataclasses import dataclass, field


@dataclass
class Node:
    name: str
    log: list[str] = field(default_factory=list)

    def follow(self, leader: "Node", upto: int) -> None:
        self.log += leader.log[len(self.log) : upto]


def split_at(a: list[str], b: list[str]) -> int:
    same = 0
    while same < min(len(a), len(b)) and a[same] == b[same]:
        same += 1
    return same


old, new = Node("Mumbai"), Node("Pune")
for order in ["A1", "A2", "A3", "A4", "A5"]:
    old.log.append(order)
new.follow(old, upto=3)  # the cable is cut here
new.log += ["B1", "B2"]  # Pune was promoted and goes on

at = split_at(old.log, new.log)
lost = old.log[at:]
print("equal until line", at)
print("only in Mumbai:", lost)
print("only in Pune:  ", new.log[at:])
```

A4 and A5 were confirmed to customers, and the new leader has never heard of them. When Mumbai comes back, it cannot become a follower as it is: its book has two lines that are not in the leader's book. They must be cut off first (PostgreSQL has a tool for this, `pg_rewind`), and a person must decide what to do for these two customers.

::: gadbad Only the cable was cut
Mumbai is alive. Gadbad cut the cable between the two buildings, and Pune, hearing nothing, promoted itself. Some servers still reach Mumbai, some reach Pune. Both take orders. What goes wrong, and how do you prevent it?
---
```arch alt="Two buildings with a broken cable between them. Both databases are leaders and both take writes from their own servers." gx=90
a: app "Servers in Mumbai" @0,0
b: app "Servers in Pune" @1,0
m: db "Mumbai" "I am the leader" @0,1 {c=r}
p: db "Pune" "I am the leader" @1,1 {c=r}
a -> m "orders"
b -> p "orders"
m -x p "cut"
```
This is **split brain**. Both give out order number 1001, both sell the last thali, and later nobody can say which history is true. Two rules prevent it:

1. **Only a majority may choose.** With three witnesses in three places, Pune alone cannot reach two of three, so it does not promote itself. How this is done safely is the subject of [consensus](@consensus).
2. **Lock the old leader out before the new one starts.** Cut its power or its network, or give each leader a rising number and let the storage refuse the lower one. This is **fencing**. Database people say STONITH, *shoot the other node in the head*.

It really happened. In October 2018, a part of GitHub's network on the US East Coast was cut off for **43 seconds**. The West Coast took over the writes. Both sides then had writes that the other did not: on one of the busiest clusters, 954 that existed only in the East. GitHub put the data before speed, and the service was degraded for 24 hours and 11 minutes. One of the lessons they wrote down: do not promote across the country automatically.
:::

## More than one writer | no single leader | faster writes nearby, and conflicts to settle

One leader has a price: a customer in Dubai waits for Mumbai at every write, and during a failover nobody can write at all. There are two ways out, and both give up the single order.

```arch alt="Three small systems side by side. Left: one leader sends to two followers. Middle: two leaders send to each other. Right: a client writes to three equal copies." gx=50
group "One leader" : l f g
l: db "Leader" @0,1
f: db "Copy" @0,0
g: db "Copy" @0,2
l ~> f
l ~> g
group "Two leaders" : m n
m: db "Mumbai" "leader" @1.5,0
n: db "Dubai" "leader" @1.5,2
m <-> n "later"
group "No leader" : x y z
c: client "Writes to all" "waits for two" @3,1
x: db "Copy 1" @4.2,0
y: db "Copy 2" @4.2,1
z: db "Copy 3" @4.2,2
c -> x
c -> y
c -> z
```

**Multi-leader.** Each region has its own leader, and they exchange their changes afterwards. Writing is near and survives a cut cable. But Bhola sets the thali to ₹140 in Mumbai while his partner sets it to ₹150 in Dubai. Both were told "saved". Now there is a **conflict**, and somebody needs a rule. The common one, *the later clock wins*, throws one of the two away in silence. Better: arrange that each piece of data has one home region, so that conflicts cannot arise. Or use data that can be [merged](@crdts), such as "add 1" in place of "set to 7".

**Leaderless.** The client writes to several equal copies and waits for some of them, and reads from several and takes the newest. If the two groups overlap, a reader meets the newest value. How large they must be, and what can still go wrong, is the lesson on [quorums](@quorums).

Begin with one leader. It is the only one of the three that can promise "sell it only if one is left" without a further round of agreement between the machines.

::: bhola "We have three copies, so cancel the backup"
"The backup costs ₹9,000 a month. We have three Ledgers now. Why do I pay twice?"
---
Because the copies do what the leader does, **also when it is wrong**. A program with a bug runs `DELETE FROM orders` at 12:00:00. At 12:00:01 all three copies have deleted their orders, exactly and reliably. Copies protect you from a dead machine. A backup protects you from yourself, because it is the past, kept where today's mistakes cannot reach it. You need both. More in [recovery](@recovery).
:::

::: draw Dabba in two buildings
Draw the order database for ten cities: orders must survive the loss of a whole building, writes should not wait for another city, and Bhola's evening report must not disturb lunch. Write on each arrow: synchronous or asynchronous.
---
```arch alt="The order service writes to the leader in building A. A follower in building B confirms each write. Another follower serves the report, and one in Delhi receives the log later." gx=90
group "Mumbai, building A" : a l r
group "Mumbai, building B" : s
group "Delhi" : d
a*3: app "Order service" @0,0
l: db "Leader" @1,0
r: db "Follower" "for reports" @0,1.3
s: db "Follower" "takes over" @2.4,0
d: db "Follower" "if Mumbai is gone" @2.4,1.3
a -> l "writes"
l -> s "synchronous"
l ~> r "async" {vh}
l ~> d "async" {vh}
```
Building B confirms, so no order is lost when A burns. Delhi may be a second behind, and nobody waits for it. The report has a follower of its own: a heavy query makes only that one late. One thing is missing on the paper: if B dies, writes stop. So let a third machine in another building of the same city be the second in the line of those who may confirm.
:::

::: quiz Your leader has five asynchronous followers. It burns down. What is certain?
- [ ] Nothing is lost, there are five copies
- [x] The last confirmed writes may be lost, whichever follower takes over
- [ ] All six must be restored from the backup
---
Five copies of the past do not contain the last half second. The number of followers does not matter, only whether the leader **waited** for one of them before it said "saved".
:::

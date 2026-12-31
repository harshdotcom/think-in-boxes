---
title: "Consistency models: which old answers are allowed"
key: Consistency
lead: "With several copies, a reader may see something old. A consistency model is a promise about how old and how strange an answer may be. Between perfect and anything goes there are useful steps, and each one costs less than the one above."
hook: "The money is gone, and the page says that there is no order. Every copy will be right in a moment. This customer is worried now."
links: "replication: where the old answers come from; cap: why the top step cannot answer during a cut; quorums: one way to climb the ladder; transactions: serializable is a promise about groups of operations, this lesson is about single ones; d-chat: answers must not come before their questions"
terms: "consistency model = a promise about which results reads may return; linearizable = every operation takes effect at one moment between its start and its end, as on a single copy; sequential = all see the same order of operations, but may be behind; causal = what caused something is never seen after it; read-your-writes = you always see what you did yourself; monotonic reads = once you saw something new, you never see something older; eventual = if writes stop, all copies become equal at some time"
docs: "Replicated Data Consistency Explained Through Baseball, Terry 2013 | https://www.microsoft.com/en-us/research/wp-content/uploads/2013/12/ConsistencyAndBaseballCACMAccepted.pdf; Consistency Models, Jepsen | https://jepsen.io/consistency/models; Linearizability, Jepsen | https://jepsen.io/consistency/models/linearizable; Sequential Consistency, Jepsen | https://jepsen.io/consistency/models/sequential"
---
```scene alt="A customer looks in shock at a phone that says no orders. Behind, the main database proudly shows a book with order B7, while a smaller copy is still running to catch up."
const g=night({moon:440}); person(70,g,{i:3,look:'r',mood:'shock',pose:'give',say:'But I paid!'}); phone(140,g,'0\norders',{w:62,h:92,size:15}); ledger(262,g,{look:'l',mood:'calm',k:.8,label:'copy'}); ledger(400,g,{look:'l',mood:'proud',hold:'B7',label:'leader'}); arrow([356,g-54],[300,g-48],{dash:1,c:'soft',bend:.15});
```

::: why
[Copies](@replication) are updated by messages, so they are never all equal at every moment. Two people who read from two copies can see two different worlds. We could forbid it: let every read wait until it is sure. Then each read pays for a trip between machines, and during a [cut](@cap) it gets no answer. Or we could allow everything, and let the page show an order, then no order, then the order again. Most products need something in between, and "in between" has exact names.
:::

## As if there were one copy | linearizable | the change happens at one moment, for everybody

An operation takes time: it starts, and later it ends. **Linearizable** means that you can find one moment inside each operation at which it "really happened", so that the whole story makes sense on a single copy. After that moment **everyone** sees the new value.

```time alt="Bhola writes price 140 from 20 to 60. Reader A reads from 5 to 30 and gets 120. Reader B reads from 35 to 55 and gets 140. Reader C reads from 65 to 85 and gets 140." unit=ms max=100
"Bhola writes 140" 20..60 "" o
"Asha reads" 5..30 "120" b
"Ravi reads" 35..52 "140" b
"Meera reads" 66..90 "140" b
at 34 "here it happened" g
```

During the write, both 120 and 140 are fine answers. But as soon as Ravi has seen 140, nobody who starts later may see 120. The strict part is **"who starts later"**: the promise follows the clock on the wall, even between people who never talk to each other's machines. If Ravi calls Meera and says "it is 140 now", her page agrees.

It is a promise about **one** thing: one row, one key. A promise about groups of operations on many things is called *serializable*, and you met it in [transactions](@transactions). Having both is called *strict serializable*.

## The same film, a few seconds behind | sequential | one order for all, but not the same moment

Drop the wall clock, keep the order. In **sequential consistency** all people watch the same film. Some are a few seconds behind. Nobody sees the scenes in another order.

```cells alt="Three viewers of the same sequence of changes. The leader has seen four changes, Pune two, Delhi three. Each has a beginning of the same list."
leader | open {g} | price 140 {g} | sold out {g} | closed {g}
Delhi | open {g} | price 140 {g} | sold out {g} | _
Pune | open {g} | price 140 {g} | _ | _
> each copy has seen a beginning of the same list, and never a gap
```

The difference between the two is small on paper and large in life. This program tries **all** orders that could explain what people saw. The only difference between the two models is one condition.

```py run hl="real_time or b.who == a.who"
from dataclasses import dataclass
from itertools import combinations, permutations


@dataclass(frozen=True)
class Op:
    who: str
    kind: str  # "write" or "read"
    price: int
    start: int
    end: int


def explained(order: tuple[Op, ...]) -> bool:
    price = 120
    for op in order:
        if op.kind == "read" and op.price != price:
            return False
        price = op.price
    return True


def allowed(seen: list[Op], real_time: bool) -> bool:
    def keeps_order(order: tuple[Op, ...]) -> bool:
        return not any(
            b.end < a.start and (real_time or b.who == a.who)
            for a, b in combinations(order, 2)
        )

    return any(explained(o) for o in permutations(seen) if keeps_order(o))


write = Op("Bhola", "write", 140, 20, 60)
stories = {
    "Meera reads 120 later": [write, Op("Meera", "read", 120, 66, 90)],
    "Meera reads 140, then 120": [
        write,
        Op("Meera", "read", 140, 66, 70),
        Op("Meera", "read", 120, 80, 90),
    ],
}
for story, seen in stories.items():
    print(f"{story:26} linearizable: {allowed(seen, True)!s:6}", end="")
    print(f"sequential: {allowed(seen, False)}")
```

Meera with her old price is behind, and sequential consistency allows that. Going **back** in the film is allowed by neither.

## Causes before effects | causal | never see an answer before its question

Must the whole country agree on one order? Two customers who rate two different dishes do not care whose stars come first. What people do notice is an effect without its cause.

```seq alt="Bhola writes that kitchen 7 burned its rice. Juhi answers: haha, well done. A third reader receives Juhi's answer before Bhola's message and is confused."
actors: b "Bhola" person, j "Juhi" person, r "Reader in Pune" client
b -> j: The rice at kitchen 7 is burned
j -> r: Haha, wonderful!
note r: What kind of person is she?
b -> r: The rice at kitchen 7 is burned
```

**Causal consistency** forbids exactly this. If Juhi had seen Bhola's message when she wrote hers, then everyone who sees hers must have seen his. Things without such a link may appear in different orders in different places. To build it, each message carries a note of what its author had seen, and a copy holds a message back until those are there. You will see such notes, vector clocks, in [clocks](@clocks).

Causal is an important step: together with the small promises below, it belongs to the strongest models that can keep answering during a cut, as long as each person stays with one copy. The two steps above cannot.

## Promises to one person | sessions | see your own work, and never go back in time

Often it is enough that the world makes sense **to the person looking at it**, during one visit. Two promises matter most.

```strip alt="Two panels. In the first, a customer places an order and the page shows no orders. In the second, a customer first sees the order cooked, and after a reload sees it as only received."
cap: Missing: read-your-writes. "I ordered, where is it?"
const g=night({y:200,moon:0}); person(66,g,{i:0,look:'r',mood:'shock',pose:'point'}); box(136,62,120,34,'you: order B7',{fill:'g',size:14}); box(136,112,120,34,'page: no orders',{fill:'r',size:14});
---
cap: Missing: monotonic reads. The lunch goes back to raw.
const g=night({y:200,moon:0}); person(66,g,{i:3,look:'r',mood:'doubt',pose:'shrug'}); box(136,40,120,32,'12:01 cooked',{fill:'g',size:14}); box(136,82,120,32,'12:02 received',{fill:'r',size:14}); box(136,124,120,32,'12:03 cooked',{fill:'g',size:14});
```

Both happen when one reload is answered by the leader and the next one by a copy that is behind. There are two common cures. **Stay with one copy**: send the same customer always to the same one. Then time never runs backwards, until that copy dies. Or **carry a number**: the leader numbers its changes, the customer's session remembers the highest number it has seen, and a copy that is not that far yet must not answer.

```py run hl="copy.version >= self.seen || self.seen = "
from dataclasses import dataclass, field


@dataclass
class Copy:
    name: str
    version: int = 0
    orders: list[str] = field(default_factory=list)


@dataclass
class Session:
    copies: list[Copy]  # nearest first, the leader last
    seen: int = 0

    def order(self, lunch: str) -> None:
        leader = self.copies[-1]
        leader.orders.append(lunch)
        leader.version += 1
        self.seen = leader.version

    def read(self) -> str:
        for copy in self.copies:
            if copy.version >= self.seen:
                self.seen = copy.version
                return f"{copy.orders} from {copy.name}"
        raise RuntimeError("no copy is new enough")


near, leader = Copy("copy in Pune"), Copy("leader")
asha, ravi = Session([near, leader]), Session([near, leader])
asha.order("B7")
print("Asha:", asha.read())
print("Ravi:", ravi.read())
near.orders, near.version = leader.orders.copy(), leader.version
print("Asha:", asha.read())
```

Asha, who ordered, is sent to the leader until Pune has caught up. Ravi gets the old, fast answer, and that is fine, because he has seen nothing newer.

## In the end, equal | eventual | if writes stop, all copies agree, some day

**Eventual consistency** is the lowest useful step: when no new writes come, all copies become equal. It says neither when, nor what you may see until then. In a healthy system the delay is often a fraction of a second. The promise, though, covers a week too. So measure the delay, and give it an alarm.

```layers shape=pyramid alt="A pyramid from strong at the top to weak at the bottom: linearizable, sequential, causal, session promises, eventual."
"Linearizable" "one copy" r
"Sequential" "one film for all" o
"Causal" "causes before effects" y
"Session promises" "the world makes sense to you" g
"Eventual" "equal in the end" b
```

Higher steps include the lower ones and cost more: more waiting on normal days, and no answers for some people during a cut.

::: trade What does this page need?
- Linearizable | no surprises for anyone, simple code above it | each operation waits for other machines, some are refused in a cut | the last seat, a user name that must be unique, who is the leader
- Causal | conversations make sense everywhere, even in a cut | every message carries notes about its past | chats, comments, shared documents
- Session promises | cheap: a number or a fixed copy for each visitor | two people can still disagree with each other | "my orders", "my profile": most pages of most products
- Eventual | fastest, always answers | anything can be seen for a while | counters of likes, menus, recommendations
:::

::: trap Two words that sound alike
*Linearizable* is about one object and the clock on the wall. *Serializable* is about transactions over many objects, and it allows an order that contradicts the clock. A database can be one without the other. When a product page says "strong consistency", ask: which of the two, for reads too, and with which setting?
:::

::: gadbad The support call
A customer changes the address, sees the new one on the page, and calls support. The support page, read from another copy, shows the old address. "I can't see your change." Which promise was kept, and which one is missing?
---
The customer had read-your-writes: the change was visible to the one who made it. But this promise ends at the borders of a session. The two people are connected by a **telephone**, and no database can see a telephone. Only linearizable reads cover such a hidden channel. The practical way: the support page reads from the leader. It has few users, so that costs almost nothing.
:::

::: draw Six people, one order
Order B7 moves through the system. Write next to each person the weakest promise that is good enough: (1) the customer who looks at "my orders", (2) the rider's app that must not go from "ready" back to "cooking", (3) Bhola's screen "orders today, about 40,000", (4) the service that gives the last portion away, (5) the chat between customer and rider, (6) the accountant who reads yesterday's numbers.
---
| Who | Weakest that is enough |
| --- | --- |
| 1 Customer | read-your-writes |
| 2 Rider's app | monotonic reads |
| 3 Bhola's screen | eventual |
| 4 Last portion | linearizable |
| 5 Chat | causal |
| 6 Accountant | "not older than an hour", called **bounded staleness**: yesterday is complete by then |

Doug Terry does this exercise with a baseball game in the paper below: six people look at the same score, and no single promise suits them all.
:::

::: quiz A page shows a comment, and after a reload the comment is gone. After another reload it is back. Which promise is missing?
- [ ] Read-your-writes
- [x] Monotonic reads
- [ ] Eventual consistency
---
The reader has gone back in time. It was not the reader's own comment, so read-your-writes says nothing about it. And eventual consistency was kept all the time: it allows exactly this.
:::

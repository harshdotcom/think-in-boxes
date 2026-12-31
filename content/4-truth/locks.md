---
title: "Distributed locks: leases, fencing tokens, and when not to lock"
key: Distributed locks
lead: "Only one machine at a time may do this job. Between machines, a lock can run out while its owner is asleep. So a lock alone is a polite request. The guard has to stand at the thing that is protected."
hook: "Server 1 fell asleep with key 33 in its hand. Meanwhile server 2 got key 34. When server 1 wakes up, only Ledger can stop it, by looking at the number."
links: "consensus: what a lock service is made of; partial-failure: why the owner may be asleep and not dead; db-locks: locks inside one database, which are of another kind; thread-locks: locks inside one program, where nobody can lose power alone; idempotency: often the better answer"
terms: "distributed lock = a lock that machines take in a shared service; lease = a lock with an end time, which its owner must renew; fencing token = a number that rises with every new owner, so that the storage can refuse older owners; leader election = using one long lock to choose who is in charge; compare-and-set = write only if the value is still what I read; split brain = two machines both believe that they are in charge"
docs: "How to do distributed locking, Martin Kleppmann 2016 | https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html; The Chubby lock service, OSDI 2006 | https://www.cs.princeton.edu/courses/archive/spring13/cos598C/chubby-osdi06.pdf"
---
```scene alt="Server 1 sleeps on the left with a key marked 33. Server 2 stands in front of the database with key 34. The database says: 34, come in. 33 is too old."
const g=night({moon:0}); hands(76,g,{n:1,look:'r',mood:'sleep',hold:'33'}); text(98,150,'z z z',{size:16,hand:1,c:'soft'}); clock(52,128,17); hands(238,g,{n:2,look:'r',mood:'happy',hold:'34'}); lock(330,g-34,1.3); ledger(410,g,{look:'l',mood:'proud',say:'34: come in.\n33: too old!',sx:-24});
```

::: why
In one program, a lock works because everybody who waits for it lives and dies with its owner. Between machines this is no longer so. The owner can stop, be cut off, or pause for ten seconds, while the others live on. If the lock waits for the owner's return, one dead machine stops the job for ever. If the lock ends by itself, there may be a moment with **two** owners: the new one, and the old one that does not know. You cannot have both safety and progress from the lock alone. The missing piece has to come from the thing that you protect.
:::

## Two reasons to lock | why lock? | to save work, or to stay correct

Ask first: **what happens if two do it anyway?** Martin Kleppmann divides all distributed locks by the answer.

| | To save work | To stay correct |
| --- | --- | --- |
| Example | build the nightly report once, not three times | only one server may write to a file |
| If two do it | some electricity is wasted | the file is damaged, for good |
| What you need | any simple lock with an end time | a lease **and** a fencing token |

Most locks are of the first kind, and then a simple one is right. The danger is a lock of the first kind used for a job of the second.

## A lock that ends by itself | lease | an end time, and renewing in good time

A **lease** is a lock with an end time. The owner renews it while it works. If the owner dies, the lease runs out and somebody else gets the job. Here is one in a plain table, in a single statement. If the lease has ended, take it and raise the number.

```sql run file=lease.sql quiet
create table leases (
    name text primary key,
    owner text not null,
    token int not null,
    ends_at timestamptz not null
);
insert into leases values ('report', 'nobody', 32, '-infinity');
```

```sql run with=lease.sql hl="and ends_at < now()"
-- server 1 asks
update leases
set owner = 'server 1', token = token + 1, ends_at = now() + interval '30 s'
where name = 'report' and ends_at < now()
returning owner, token;

-- server 2 asks a moment later
update leases
set owner = 'server 2', token = token + 1, ends_at = now() + interval '30 s'
where name = 'report' and ends_at < now()
returning owner, token;

-- half a minute passes without a sign of life, then server 2 asks again
update leases set ends_at = now() - interval '1 s' where name = 'report';

update leases
set owner = 'server 2', token = token + 1, ends_at = now() + interval '30 s'
where name = 'report' and ends_at < now()
returning owner, token;
```

No row comes back: somebody else has it. A row comes back: it is yours, with a number. Note **whose clock** decides: only that of the database. If each server compared the time with its own clock, a wrong [clock](@clocks) would open the lock.

How long should a lease be? Short means that work goes on soon after a death. Long means fewer false changes of owner. A usual start is to renew after a third of the time: with 30 seconds, renew every 10, and two lost messages do no harm.

## The owner that fell asleep | fencing token | the storage refuses every older number

Now the dangerous part. Server 1 checks its lease: valid for 20 more seconds. It is about to write. At this moment its language runtime stops the program to clean up memory, or the virtual machine is moved.

```time alt="Server 1 holds the lease from 0 to 30 but pauses from 10 to 45. The lease ends at 30. Server 2 holds it from 31 on and writes at 35. Server 1 wakes at 45 and writes too." unit=s max=60
"Lease 33" 0..30 "server 1" y
"Lease 34" 31..60 "server 2" g
"Server 1" 0..10 "works" b
10..45 "paused, and does not know it" n
45..60 "writes!" r
"Server 2" 31..60 "works and writes" g
at 45 "in its own mind, no time has passed"
```

Checking the clock once more before writing does not help. The pause can come **between** the check and the write. Nor can the lock service help: nobody asks it. Only one place sees both writes, and that is the storage.

So the lock service gives out a number that rises with each new owner, the **fencing token**. The owner shows it with every write. The storage remembers the highest number it has seen, and refuses anything lower.

```seq alt="Server 1 gets token 33 and pauses. Its lease ends. Server 2 gets token 34 and writes with it. Server 1 wakes up and writes with token 33. The storage has seen 34 and refuses."
actors: a "Server 1" app, l "Lock service" store, b "Server 2" app, s "Storage" db
a -> l: lock, please
l --> a: yours, token 33
note a: pause of 35 seconds
note l: lease 33 has ended
b -> l: lock, please
l --> b: yours, token 34
b -> s: write, token 34
s --> b: saved, highest is now 34
a -> s: write, token 33
s --> a: refused: 33 is older than 34
```

In a database this takes one condition.

```py run hl="if token < self.highest"
from dataclasses import dataclass, field


@dataclass
class Storage:
    highest: int = 0
    lines: list[str] = field(default_factory=list)

    def write(self, token: int, text: str) -> str:
        if token < self.highest:
            return f"{text!r} refused: token {token}, seen {self.highest}"
        self.highest = token
        self.lines.append(text)
        return f"{text!r} saved"


disk = Storage()
print(disk.write(33, "page 1 by server 1"))
print(disk.write(34, "page 1 by server 2"))
print(disk.write(33, "page 2 by server 1"))
print(disk.write(34, "page 2 by server 2"))
```

Where do rising numbers come from? From anything built on [consensus](@consensus): etcd numbers every change, ZooKeeper too, and the table above counts by itself. Google's lock service Chubby (2006) has the same idea under the name *sequencer*. For storage that cannot check numbers, Chubby offers a weaker help: after an owner disappears, the lock stays closed for a while, at most a minute, so that late writes can arrive and die out.

::: trap "But I checked a moment ago!"
Any check on the side of the **writer** is too early: between the check and the arrival of the write lies a pause or a slow network. In the case of GitHub in 2012, packets were delayed by about 90 seconds. A check is only good at the place where the write lands, in the same step as the write.
:::

## One long lock: a leader | leader election | who holds the lock is in charge

Dabba's scheduler starts jobs at fixed times. There are three copies of it, so that one may die, but only one may give orders. They all try to take the same lease. The one that has it is the **leader**, the others wait.

```arch alt="Three schedulers ask a lock service. The first one holds the lease with token 34 and sends jobs with this number to the queue. The other two wait. The workers refuse jobs with an older number."
group "one is on duty" : s1 s2 s3
s1: cron "Scheduler 1" "leader, token 34" @0,0 {c=y}
s2: cron "Scheduler 2" "waits" @0,1
s3: cron "Scheduler 3" "waits" @0,2
l: store "Lock service" "3 machines, a majority" @1,1 {icon=lock}
q: queue "Jobs" @1,0
w: worker "Workers" "refuse old tokens" @2,0
s1 -> q "job, 34"
q -> w
s1 ~> l "renew" {from=r to=l fo=12 to2=-10}
s2 ~> l
s3 ~> l {from=r to=l to2=10}
```

This is **coarse** locking: the lock is held for hours, and the service is asked only now and then. Chubby was built for exactly this, and warns against taking a lock for each small operation. A lock service that is part of every order would be a bottleneck and a single point where everything stops.

## Often you need no lock | without a lock | let the write itself refuse the second one

Ask whether the storage can sort it out alone. In most designs it can.

::: trade Only one may win. How?
- A unique rule in the database | no lock, no time limit, no service | one database must see all attempts | one booking for each seat, one job for each day
- Compare-and-set: "set to 4 only if it is still 5" | works in almost every store, short | the loser must read again and retry; slow if many fight for one row | stock, balances, status changes
- One owner for each key: all messages about kitchen 7 go to the same worker | no fight at all, and order for free | when a worker dies, its keys must move, with a token again | streams of work
- Make it [harmless to do twice](@idempotency) | nothing to agree on | not everything can be made so | reports, e-mails with a key, copies of files
- Lease and fencing token | protects long jobs that touch several things | the most parts, and the storage must check | leaders, jobs of minutes, files
:::

::: gadbad The lock in one Redis
A team uses one Redis machine: "set this key if it does not exist, and let it end after 30 seconds". Redis copies its data to a second machine, a moment later. A server takes the lock. I kill the first Redis in the same millisecond, and the second takes over. Who has the lock?
---
Nobody, as far as the new Redis knows: the copy had not arrived yet. The next server that asks gets the lock too, so there are two owners. For saving work this is fine: it is rare and costs a second report. For correctness it is not, and there is no fencing token in this recipe either. Then take the lock where a majority confirms it, and check the number at the storage.
:::

::: bhola Lock the kitchen!
"Two customers bought the last thali of kitchen 7. Lock the whole kitchen while someone orders!" At the peak, kitchen 7 gets three orders a second, and an order takes 800 ms with payment. Do the sum, then find something better.
---
Three orders a second at 0.8 seconds each is 2.4 seconds of work for each second. The line would grow until the end of lunch. Holding a lock while a bank is thinking is the mistake. Do it in two short steps without any lock:

```sql run
create table stock (dish text primary key, free int not null);
insert into stock values ('thali', 1);

update stock set free = free - 1
where dish = 'thali' and free > 0 returning free;
update stock set free = free - 1
where dish = 'thali' and free > 0 returning free;
```
The first order changed one row. The second changed none, so it knows that it came too late. The portion is now *held* for the first customer. If payment fails, give it back with a second small update. Each step takes a millisecond, not 800.
:::

::: draw The nightly report
Every night at two, one of 20 servers must add up all orders of the day and send one e-mail to each of 20,000 kitchens. Draw it. What happens if the server dies after 11,000 e-mails, and what if it was only asleep?
---
```arch alt="Twenty servers try to insert a row for today's report. The winner writes one task for each kitchen into a table in the database. Workers take tasks and send each mail with the key day plus kitchen."
s*20: app "Servers" "all try at 2:00" @0,0
d: db "Ledger" "one row for each day,\none for each kitchen" @1,0
w*3: worker "Mail workers" "take open rows" @2,0
m: ext "Mail service" "key: day + kitchen" @3,0
s -> d "insert day"
d -> w "next 100"
w -> m "send"
```
No lock is held for the whole night. A unique row for the day decides who prepares the work. Then the work is cut into 20,000 small pieces, each with its own state. If a worker dies, its pieces are taken by another one. If it was only asleep, it may send some mails twice, and the key at the mail service catches that. Small pieces plus keys beat one big lock.
:::

::: quiz A server checks "my lease is valid for 20 more seconds" and then writes to the storage. When is this safe?
- [ ] Always, because 20 seconds are plenty
- [ ] If the clocks of all machines are exact
- [x] Only if the storage refuses writes with an older token
- [ ] If the server checks twice
---
A pause between the check and the write can be longer than any rest of a lease, and exact clocks do not wake up a sleeping program. Only the storage sees both writers.
:::

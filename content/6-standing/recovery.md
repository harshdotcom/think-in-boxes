---
title: "Recovery: a backup is a wish until you restore it"
key: Recovery
lead: "Some day the data will be gone, by a fire, a thief or a typing mistake. Two numbers say how bad that may be: how much you may lose, and how long you may be closed. Then you build for these numbers, and practise."
hook: "The shelf is full of boxes, and all of them say backup. Gadbad has a small question, and it is the only one that counts."
links: "regions: the copy in another place, and why it is not enough; replication: copies every mistake as faithfully as every order; event-logs: the same idea as point-in-time recovery, a log you can replay; availability: a short repair is worth as much as a rare failure; migrations: the most common day on which you will need this lesson"
terms: "RPO = recovery point objective, how much of the newest data may be lost, measured in time; RTO = recovery time objective, how long it may take until the service works again; backup = a copy that later changes cannot reach; point-in-time recovery = going back to any chosen moment, from an old copy and the log of all changes since; soft delete = marking as deleted and removing only weeks later; runbook = written steps for a bad moment; game day = breaking something on purpose, with a date and an audience; blameless postmortem = a written account that asks how it could happen, not who did it"
docs: "Data Integrity: What You Read Is What You Wrote, Google SRE book | https://sre.google/sre-book/data-integrity/; Continuous Archiving and Point-in-Time Recovery, PostgreSQL 16 | https://www.postgresql.org/docs/16/continuous-archiving.html; Postmortem of database outage of January 31, GitLab, 2017 | https://about.gitlab.com/blog/postmortem-of-database-outage-of-january-31/; Conduct game days regularly, AWS Well-Architected | https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/rel_testing_resiliency_game_days_resiliency.html"
---
```scene alt="Bhola stands proudly beside a shelf with boxes for Monday to Thursday. The boxes below them are empty. Gadbad grins and asks whether anybody ever opened one. Ledger sits dizzy on the right."
const g=night({moon:0,k:.6}); bhola(52,g,{look:'r',mood:'proud',pose:'point',say:'Backups!\nEvery night.'}); shelf(116,g-70,['Mon','Tue','Wed','Thu'],{w:48}); shelf(116,g-20,['','','',''],{w:48}); gadbad(356,g,{look:'l',mood:'grin',pose:'hold',say:'Ever opened\none?'}); ledger(434,g,{look:'l',mood:'dizzy',pen:false});
```

::: why
Machines can be bought again within an hour. Programs lie in the version store. Only **data** exists once: what customers ordered, paid and wrote. If it is gone, no engineer can make it again.

And most losses are not fires. They are correct commands: a program with a bug, a person at the wrong window, a thief with a valid password. The database does what it is told, at once and everywhere. So the thing that saves you must be a copy that **today's commands cannot reach**, and it must be old enough to be from before the mistake.
:::

## Two questions for Bhola | RPO, RTO | how much may be lost, how long may it take

```time unit=min max=200 alt="A backup at minute 20, the disaster at minute 80. Between them the lost data, one hour, is the recovery point. From the disaster until minute 170 the service is closed, 90 minutes, the recovery time." cap="Left of the disaster: what is lost. Right of it: how long you are closed."
"Data" 0..20 "safe" g
20..80 "lost: RPO" r
"Service" 0..80 "open" g
80..170 "closed: RTO" r
170..200 "open" g
at 20 "last copy"
at 80 "disaster"
```

**RPO**, the recovery point objective, looks back: how old may the newest surviving copy be? **RTO**, the recovery time objective, looks forward: how long until we sell again? They are independent, and they cost different things. A short RPO needs copies that leave the house often. A short RTO needs machines and people that are ready.

They are also different for each kind of data. Ask "what does an hour of it cost?", and do not accept "everything is important".

| Data at Dabba | RPO | RTO | Because |
| --- | --- | --- | --- |
| Orders and payments | seconds | 15 minutes | money, and hungry people |
| Menus | an hour | 15 minutes | kitchens can type them again, but without them nothing sells |
| Photos | a day | a day | the page works without them |
| Learned recommendations | none needed | a day | can be computed again from the orders |

## A copy is not a backup | replication | it repeats the mistake within a second

```strip alt="Three panels: a developer types delete into the wrong window; both Ledgers erase the orders at the same moment; only the closed box from last night still has them."
cap: 14:02. The wrong window.
const g=night({y:200,moon:0}); person(90,g,{i:1,look:'r',pose:'point',mood:'happy',say:'Cleaning up\nthe test data'}); box(170,g-96,104,52,'DELETE',{fill:'r',size:17,mono:1});
---
cap: 14:02 and a bit. The copy is a faithful copy.
const g=night({y:200,moon:0}); ledger(82,g,{look:'r',mood:'dizzy',pen:false}); ledger(218,g,{look:'l',mood:'dizzy',pen:false}); arrow([124,g-90],[176,g-90],{c:'r'});
---
cap: Last night's box, locked. Nobody told it.
const g=night({y:200,moon:0}); box(100,g-84,100,84,'02:00',{fill:'y',size:20}); lock(150,g-92,1.2); juhi(242,g,{look:'l',mood:'happy',pose:'give'}); gadbad(46,g,{look:'r',mood:'sad',k:.85});
```

[Replication](@replication) helps against a dead machine, and [a second region](@regions) against a dead building. Neither helps against a wrong command, which is a perfectly healthy change and is copied like all others. So count your protections by the *kind* of loss:

| Loss | What helps |
| --- | --- |
| A disk or a machine dies | a copy that takes over |
| A building or a region dies | a copy far away |
| Somebody deletes the wrong thing | soft delete, point-in-time recovery |
| A bug has been spoiling data for three weeks | backups older than three weeks |
| A thief has the administrator's password | a backup under **another** account, which cannot be deleted before its time |

The cheapest is the **soft delete**: a deleted row is only marked and hidden, and a job removes it weeks later. Google's book calls this the main defence against mistakes by users and mentions 15 to 60 days as common. It has a price: every query must remember to leave marked rows out, and if the law gives a customer the right to be forgotten, the late job must really run.

## Back to 14:01 | point in time | one full copy, and every change since

A copy each night has an RPO of up to 24 hours. More copies are expensive. But the database already writes something finer: its [log of all changes](@transactions). Save that too, all the time, and you can go to *any* moment: take the last full copy, then play the log until just before the mistake.

```py run hl="if minute >= until"
# minute, order, and its amount (None: deleted)
type Change = tuple[int, str, int | None]

full_copy = {"A1": 240, "A2": 180}  # taken at minute 120 (02:00)
log: list[Change] = [
    (780, "A3", 310),
    (795, "A2", 200),
    (838, "A4", 150),
    (842, "A1", None),  # 14:02, the wrong window
    (842, "A2", None),
    (842, "A3", None),
    (842, "A4", None),
]


def restore(until: int) -> dict[str, int]:
    data = dict(full_copy)
    for minute, order, amount in log:
        if minute >= until:
            break
        if amount is None:
            data.pop(order, None)
        else:
            data[order] = amount
    return data


print("last night: ", restore(until=0))
print("until 14:02:", restore(until=842))
print("until now:  ", restore(until=9999))
```

PostgreSQL calls it **point-in-time recovery**. It sends each finished piece of its log, 16 MB, to a safe place. On a quiet night a piece would take long to fill, so there is a setting that closes it after, say, a minute. That setting *is* your RPO. The restored database goes **beside** the living one, never over it: in the 20 minutes until somebody noticed, new and good orders came in, and you will want both.

::: predict The database has 4 TB. The full copy comes from the store at 250 MB a second. It is 12 hours old, and playing the log is ten times faster than real life. How long until the data is back?
---
4,000,000 MB ÷ 250 = 16,000 s, which is 4.4 hours. Plus 12 ÷ 10 = 1.2 hours of log. Nearly **six hours**, before anybody has checked anything. If Bhola was promised 15 minutes, a backup cannot keep that promise, however good it is. You need a copy that already runs, for the frequent small disasters, *and* the backup for the rare one. And you see a quiet reason for [splitting](@sharding) or for [cells](@regions): forty small databases are restored side by side, each in minutes.
:::

## Open the box | restore test | only a restore that worked is a backup

Google's book has the best sentence on this: nobody wants backups, what people want are **restores**.

In January 2017 an engineer at GitLab, late in the evening and after hours of trouble, wiped the data folder of the wrong one of two database servers. About 300 GB were gone within seconds. The company then looked at its protections, one after the other, and later wrote it all down in public. The nightly backup: the store was empty, because the backup tool had the wrong version and had been failing. The mails that reported this: rejected, so nobody knew. Snapshots of the disks: not switched on for the databases. The copy: just being rebuilt. What saved them was a snapshot that somebody had taken *by hand* six hours before, for a test. They lost six hours of data, and copying it back took about 18 hours, over slow disks.

Every one of these protections existed on paper. What was missing was one thing: somebody, or better something, that restores regularly and looks.

```flow alt="Every night: take the newest backup, restore it into an empty database, ask questions about it, measure the time, report. If any step fails or no report comes, a person is called."
a: start "Every night" @0,0
b: step "Take the newest\nbackup" @1,0
c: step "Restore it into an\nempty database" @2,0
d: ask "Newest order\nunder 1 h old?\nCount plausible?" @2,1
e: ok "Report: good,\n41 minutes" @1,1
f: err "Wake somebody\nin the morning" @2,2.1
g: note "No report at all?\nAlso an alarm." @1,2.1
a -> b
b -> c
c -> d
d -> e "yes"
d -> f "no"
g ~> f
```

Three things come out of this: proof that the backup is readable, your **true** RTO as a number, and an alarm for silence. The last one is what GitLab's mails could not give. Watch for the *missing good news*, not only for bad news.

::: trap The keys to the safe are in the safe
The backups are encrypted, and the key lies in the system that has just been destroyed. The runbook is a page in the wiki, which runs on the same machines. The people who know the password sit in the chat, which needs the same sign-in. Go through your plan and ask at each step: *does this work when everything of ours is dark?* Print the first page.
:::

## The night it happens | runbook | first stop the damage, then think, then repair

At three in the morning nobody thinks well. So write the steps while you are awake. A good **runbook** is short, and each line is something that one can *do* and see the result of:

```text
ORDERS ARE GONE OR WRONG        last practised: 12 Nov, 38 min
1  Stop writing:     switch "orders_read_only" on. Menus go on.
2  Tell people:      status page, text 3. Next news in 30 minutes.
3  Do NOT restart, delete or "clean up" anything.
4  When did it begin?  screen "orders per minute", note the minute.
5  Restore BESIDE:   restore-orders --until "14:01" --into orders_b
6  Compare the two:  compare-orders orders orders_b     (about 10 min)
7  Two people read the result. Then bring over the missing rows.
```

Give out roles too, even if there are only three people: one **decides** and does not type, one types, one speaks with the rest of the company. Bhola asks the third one, never the second.

Afterwards write down what happened, without blame. "Rohan deleted the table" ends the thinking. "The test window and the real one looked the same, and the tool did not ask" leads to two repairs that will help the next Rohan as well. That is why it is called **blameless**: not to be kind, but because people hide what they are punished for.

## Practise | game day | break it yourself, by daylight, with everybody watching

A **game day** is a rehearsal with a date. Choose one bad thing, write down what you *expect*, do it, and compare.

::: gadbad My favourite Tuesday
"May I? Tuesday, ten o'clock, quiet hour. I switch off Ledger in the west. You have written: *the copy takes over within a minute, no customer notices.*" What do you prepare before you let it, and what do you think it will find?
---
Prepare: everybody knows the date. There is a way to stop at once. Somebody watches the customers' side ([the burn rate](@observability)), not only the machines. Start in the test system, then on one [cell](@regions), never with everything.

What such days usually find is never the thing you were testing. The copy does take over, in 40 seconds. But one old service has the address of the first Ledger typed into its program. The alarm goes to somebody who left the company in May. And the runbook says "press *Failover*", while the button has been called *Promote* since the last release. Three small repairs on a sunny Tuesday, instead of three surprises in the dark.
:::

You can also practise without breaking anything. Google's teams play it as a game: one person has prepared an old incident and plays the system, and another must say what they would look at and what they would do. It costs half an hour and a biscuit.

::: trade How much do you prepare?
- Backups in another account, restored every night by a program | saves you from nearly everything | hours of being closed, minutes of data lost | everybody, from the first paying customer
- Plus a copy in another zone that takes over by itself | dead machines and buildings go nearly unnoticed | a second database, and a switch that must be tested | selling stops when it stops
- Plus a warm second region | survives a dark region | half the bill or more again, and practice every few months | hours of closing would cost more than that
:::

::: draw Where are the copies?
Draw Ledger and all copies of the orders at Dabba. Write on each arrow how far behind the copy is, and under each copy which *kind* of loss it is good for. Then cross out all that a thief with the administrator's password can delete. What is left?
---
```arch alt="Ledger copies to a second Ledger in another zone at once and to region South within seconds. The log goes every minute to a backup store under another account, which cannot be deleted for 35 days. A nightly test restores from it." gx=96
group "Main account" : d r s
group "Other account, locked for 35 days" : b t
d: db "Ledger" "zone 1" @1,0
r: db "Second Ledger" "machine or building dies" @0,1
s: db "Copy South" "region dies" @2,1
b: blob "Backups and log" "mistakes, bugs, thieves" @1,2.2 {c=y}
t: cron "Restore test" "every night" @-0.1,2.2
d -> r "0 s" {from=l to=t}
d ~> s "seconds" {from=r to=t}
d ~> b "each minute"
b -> t
```
Left is the yellow box, if you did it right: its account has other keys, and the store itself refuses to delete anything for 35 days, whoever asks. Without this one box, a single password is enough to end the company.
:::

::: quiz Dabba has three live copies of its database in three buildings. A bug sets all prices to zero, and somebody notices after ten minutes. What helps?
- [ ] Switch to one of the other two copies
- [x] Restore the state from before the bug, beside the living one, from the full copy and the log
- [ ] Nothing, since all three are wrong
---
The copies repeated the bug within a second. But the full copy of last night and the saved log contain every moment until then, also the last good one. Put beside, because the orders of the last ten minutes are real and must be kept.
:::

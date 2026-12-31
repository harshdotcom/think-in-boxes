---
title: "Design a leaderboard for millions of players"
key: Leaderboard
lead: "Who are the best hundred, and which place do I have? The first question is cheap. The second looks the same and is a different animal, because everybody above you has to be counted."
hook: "She stands on top, and everyone knows her place. He stands somewhere in the crowd below. To tell him his number, somebody has to count all the people above him, or keep them counted at all times."
links: "indexes: a sorted order that is kept, and what it still cannot count; hot-keys: one board that everybody writes to; sketches: when nearly right is enough; streams: totals by season and by day; observer: one new score, many who want to know; ml-metrics: ranks as a measure for a model"
terms: "rank = the place in the order, one plus the number of players with a better score; sorted set = a Redis type that keeps members ordered by a score; skip list = a sorted chain with express lanes above it; span = how many members an express link jumps over; Fenwick tree = an array of partial sums in which adding and summing both take few steps; histogram = how many players have each score, or each range of scores; tie = two players with the same score"
docs: "Redis sorted sets | https://redis.io/docs/latest/develop/data-types/sorted-sets/; Leaderboards with Redis | https://redis.io/docs/latest/develop/use-cases/leaderboard/; Building a real-time gaming leaderboard, AWS 2019 | https://aws.amazon.com/blogs/database/building-a-real-time-gaming-leaderboard-with-amazon-elasticache-for-redis/; Fenwick, A new data structure for cumulative frequency tables, 1994 | https://par.cse.nsysu.edu.tw/resource/paper/2017/170524/1994%20A%20New%20Data%20Structure%20for%20Cumulative.pdf"
---
```scene alt="Stairs at night. A happy player stands on the highest step with a sign: 1. On the ground on the right stands a player with a question mark thought bubble, behind a row of small heads that leads out of the picture."
const g=night({moon:240}); box(60,g-104,96,104,'',{fill:'y'}); box(156,g-66,84,66,'',{fill:'steel'}); box(240,g-34,70,34,'',{fill:'steel'}); text(108,g-56,'1',{size:34,c:'dark',b:1}); text(198,g-26,'2',{size:26,c:'dark',b:1}); text(275,g-10,'3',{size:20,c:'dark',b:1}); person(108,g-104,{i:3,k:.7,look:'r',pose:'cheer',mood:'happy'}); for(let i=0;i<4;i++) circle(326+i*13,g-12-(i%2)*4,6,{fill:['g','b','o','v'][i]}); person(416,g,{i:0,look:'l',mood:'doubt',pose:'think',think:'1,483,220?',sx:-26}); 
```

::: why
A list that is kept in order can show its beginning at once: the best hundred are the first hundred entries. But "which place do I have?" asks for a **count** of all entries before mine. If I am number 1,483,220, a simple list has to walk past 1,483,219 others to find that out. An ordinary database index has the same weakness: it finds *you* in four steps, but it does not know how many stand before you. So either we count again and again, or we keep the counts ready, at the price of some work with each new score.
:::

::: talk
bhola: Twenty million people play our lunch game! Show each of them their place, live.
juhi: Does number 1,483,220 want to know that they are now 1,483,219?
bhola: ... no. They want to know that they beat their brother.
juhi happy: Good. Then we have three questions, not one.
:::

## Ask, then count | ask and count | small numbers, and three different questions

The game is *Lunch rush*: 20 million players in a season of one month, 5 million a day, ten rounds each. A round gives points, and the best round counts. The board shows the first 100, my own place with some neighbours, and my friends.

| Question | Asked how often? | Must it be exact? |
| --- | --- | --- |
| Who are the first 100? | very often, and the same for all | yes: there are prizes |
| Which place do I have? | after each round, different for each | for the best yes, further down "top 7%" is enough |
| Where am I among my friends? | often | yes, but it is only some hundred people |

```py run
players, daily, rounds = 20e6, 5e6, 10
scores = daily * rounds / 86_400

print(f"new scores    {scores:8,.0f} a second, peak {scores * 5:,.0f}")
print(f"rank asked    {scores * 5:8,.0f} a second at the peak, or more")
print(f"in memory     {players * 100 / 1e9:8,.0f} GB, at 100 bytes a player")
print(f"counting      {players / 2 * scores * 5:8.1e} entries a second, "
      "if each rank is counted anew")
```

A few thousand changes a second and 2 GB. **One machine can hold this**, and it is good to say so in an interview before anybody draws thirty boxes. Only the last line is impossible: 29 billion entries a second. The whole design is about avoiding that line.

## Keep it counted | sorted set | express lanes that know how many they skip

In SQL a rank is `SELECT count(*) + 1 FROM scores WHERE points > mine`. With an index it still walks past everybody who is better. AWS measured 35 seconds on average in a table with 50 million players, in an article of 2019.

A **sorted set** in Redis keeps all members in order, in two structures at once: a hash table (player to score) and a **skip list**. That is a sorted chain with express lanes above it. Each member is in the lowest lane, some are also in the next, fewer in the one above. And each link knows its **span**, how many places it jumps. To find a rank, drive along the top lane while you can, change down, and add up the spans.

```cells alt="A skip list with nine players in order. The lowest lane has all nine. The middle lane has players 1, 4, 7 and 9 with spans 3, 3 and 2. The top lane has players 1 and 7 with span 6. The way to player 9: six places on the top lane, then two on the middle lane." cw=64
points | 990 | 975 | 960 | 910 | 905 | 880 | 870 | 820 | 790 {y}
top lane | jump 6 {b w=6} | jump 2 {n w=3}
middle lane | jump 3 {n w=3} | jump 3 {n w=3} | jump 2 {b w=2} | here {y}
lowest lane | Asha | Dev | Mira | Tom | Noor | Ravi | Zoe | Ali | me {y}
> blue is the way to me: 6 + 2 = 8 players are before me, so I am number 9
```

With 20 million members that is some dozens of steps, not millions. In commands:

```text
ZADD season:2026-12 GT 870 zoe        new best round, only if it is Greater
ZREVRANK season:2026-12 zoe           how many are before me
ZRANGE season:2026-12 0 99 REV WITHSCORES      the first hundred
```

`GT` is a quiet hero. The message "zoe has 870 points" may arrive twice or late, and nothing goes wrong, because only a better score changes anything. If points were *added up* over the season, the same message twice would give too much, and we would need the [number of the round](@idempotency) as a key.

::: trap Equal points
Two players have 870. Who is first? Redis orders equal scores by the *name*, so Zoe is before Asha in a reversed list, for ever. Players call that unfair, and with prizes it is. Decide the rule: whoever reached it first. Then put the time **into the score**. A score in Redis is a floating point number that holds whole numbers exactly up to 2 to the power of 53. If points stay below a million, that is 20 bits, and 32 bits are left for seconds:

```py run
SEASON = 1_796_083_200  # when it began, in seconds
ROOM = 2**32


def packed(points: int, at: int) -> int:
    return points * ROOM + (ROOM - 1 - (at - SEASON))


zoe, asha = packed(870, SEASON + 900), packed(870, SEASON + 7200)
print("zoe first:", zoe > asha, " still exact:", zoe < 2**53)
print("points again:", zoe // ROOM)
```
:::

## Count the scores, not the players | histogram | if points are few, 20 million players do not matter

Here is a second idea, and it is often forgotten. A rank does not need to know *who* is before me, only *how many*. If points go from 0 to 1,000, there are only 1,001 possible places in a table: how many players have 870, how many have 871? My rank is the sum of all counters above mine. The number of players has disappeared from the problem.

With a million possible points, adding up that many counters is slow again. A **Fenwick tree** (1994) stores partial sums in the same array, so that changing one counter and adding up a whole range both take about 20 steps:

```py run type as=board hl="i += i & -i || i -= i & -i"
class Board:
    """How many players have a better score? For points 0 to size - 1."""

    def __init__(self, size: int) -> None:
        self.sums = [0] * (size + 1)
        self.players = 0

    def _add(self, points: int, n: int) -> None:
        i = points + 1
        while i < len(self.sums):
            self.sums[i] += n
            i += i & -i  # to the next larger group that contains me

    def move(self, old: int | None, new: int) -> None:
        if old is None:
            self.players += 1
        else:
            self._add(old, -1)
        self._add(new, +1)

    def rank(self, points: int) -> int:
        i, not_better = points + 1, 0
        while i > 0:
            not_better += self.sums[i]
            i -= i & -i  # to the group before mine
        return self.players - not_better + 1
```

Is it right? Compare it with honest counting, and see what happens if we save even more and keep only 100 wide **ranges** of points:

```py run after=board
import random

random.seed(7)
TOP = 1_000_000
best = [min(TOP - 1, int(random.lognormvariate(11, 0.8)))
        for _ in range(100_000)]
board = Board(TOP)
ranges = [0] * 100
for points in best:
    board.move(None, points)
    ranges[points * 100 // TOP] += 1

for points in sorted(random.sample(best, 4), reverse=True):
    honest = 1 + sum(other > points for other in best)
    k, inside = divmod(points * 100, TOP)
    guess = 1 + sum(ranges[k + 1 :]) + ranges[k] * (1 - inside / TOP)
    assert board.rank(points) == honest
    print(f"{points:8,} points  exact {honest:7,}  "
          f"from 100 ranges about {guess:7,.0f}")
```

The tree is exact, in 8 MB of counters for a million points, whether there are 20 million players or two billion. The hundred ranges fit into a text message, and are off by a little. For "you are in the top 7%", that is more than enough.

::: trade How do you know my place?
- Sorted set | exact, names too: neighbours, first hundred | memory for every player, one machine holds the board | up to some tens of millions of players
- Counters for each score (Fenwick tree) | exact, tiny, independent of the number of players | no names, and points must be whole numbers in a known range | the rank of anybody, at any size
- Ranges of points | some hundred numbers, quick to send around and to add up over machines | a guess, wrong by up to one range | the great crowd, "top 7%"
:::

```layers shape=pyramid alt="A pyramid. At the top, the first 100: exact, live, with names. In the middle, the first 100,000: exact rank. At the bottom, all others: a percentage, a minute old."
"First 100" "exact and live" y
"First 100,000" "exact number, people are proud of it" g
"All the others" "\"top 7%\", a minute old: nobody checks" b
```

Say this pyramid aloud in an interview. **Exactness should be paid for only where somebody looks.**

## Let it grow | boxes | the truth in a database, the order in memory

```arch alt="The design grows in five steps: the game sends scores to a service with a database; then a sorted set in memory; then a log between them, so that the board can be rebuilt; then the first hundred cached for a second; then several boards split by player and one shared table of ranges." gx=70
step "Scores go into a table. A rank is a count, and that is fine up to some thousand players."
p: client "Game" @0,0
s: app "Score service" "is this round possible?" @1,0
d: db "Rounds" "every one, for ever" @1,1.3
p -> s "round 88: 870"
s -> d
step "The order is kept in memory. Ranks cost microseconds."
b: cache "Board" "sorted set" @2,0 {till=4}
s -> b {till=2}
step "The database is the truth. The board follows it over a log, so it can always be built again."
q: log "New scores" @2,1.3
d ~> q
q ~> b "only if better" {till=4}
s -> b "my place?" {till=4}
step "Everybody wants to see the first hundred, and it is the same list. Make it once a second and hand it out from a cache."
c: cdn "First 100" "one second old" @1,-1.2
b ~> c "each second" {from=t to=r till=4}
c -> p {from=l to=t}
step "For 200 million players: several boards, split by player. Each sends its table of ranges, and the sum answers the question of the crowd."
e*3: cache "Boards" "a part of the players each" @2,0
r: cache "All ranges" "added up" @3,0
s -> e "my place?"
q ~> e "only if better"
e ~> c "first 100 of each" {from=t to=r}
e ~> r "1,000 numbers"
```

Step 5 needs a word. Split by **player**, each machine has a fair share of the writes. For the first hundred, take the first hundred of *each* board and merge them. For a rank, each board can say how many of *its* players are better than 870, and you add up the answers: exact, but you must ask all. Or use the shared ranges: a guess, and nobody has to be asked. Split by **range of points** instead, and a rank needs one machine plus the sizes of those above it. But then half the world sits in the lowest range, and players must move when they improve.

::: gadbad Sunday, 23:59:59
The season ends at midnight. The first hundred get prizes. I let 3,000 rounds arrive one to twenty seconds late, some because of slow phones, some because of a full log. And your job at 00:00 deletes the board and starts a new one. What goes wrong?
---
Three things. Late rounds would be counted in the **new** season. So the name of the board comes from the time at which the round *ended*, according to our server, and not from the time at which the message is read: `season:2026-12`. The new board already exists under its own name, and nothing is reset. Then the winners: announce them only after some minutes of waiting, when the log is empty and the board stands still, calculated once more **from the database** and written down as a result. And deleting 20 million members in one command would stop Redis for everybody else, because it does one thing at a time. `UNLINK` takes the board away at once, and frees the memory in another thread.
:::

::: bhola "And one board for each group of friends!"
"My nephew does not care about 20 million people. He wants to beat his brother. Make a small board for everybody and their friends!" That would be 20 million boards. Will you?
---
No, and it takes less than that. With 200 friends, a new score would have to be written into 200 boards: that is [fan-out on write](@fan-out), for boards that hardly anyone opens. Instead **gather when asked**: read the friends of the nephew, ask for their 200 scores in one command (`ZMSCORE`), and sort 200 numbers in the service. That takes about as long as drawing the screen. The large board needs a clever structure because it is large. The small one needs `sorted()`.
:::

## What they may ask next | defend | cheats, crashes, and too many boards

::: ask How do you keep cheats off the board?
Never believe the phone. The service checks what it can: was this round started, did it last long enough for 870 points, is it signed? What looks odd goes onto the board, but is not *announced* before it was checked. If a cheat is found, remove them with `ZREM`, and all others move up by one, without any work. In the database the round stays, marked as invalid, so that a rebuilt board does not bring it back.
:::

::: ask Redis dies. What do players see?
A copy takes over, perhaps without the last moments, because it copies [a little later](@replication). Those scores are still in the log and are read again from a point some minutes back. That is harmless, because "only if better" can be repeated. If all copies are gone: 20 million scores from the database are loaded in some minutes. Meanwhile show the last hundred from the cache, and "place: being counted".
:::

::: ask We want a board for each country, city, school, and day.
Count first. A player who is on ten boards costs ten writes and ten entries: 20 GB instead of 2, and 30,000 writes a second. Still possible. But 200 countries times 30 days times ... grows quickly. Keep live boards only for what people open. The rest can be made at night from the database, and yesterday's boards are finished files.
:::

::: draw One new best score
Zoe had 790 and now has 870. Draw what happens from her phone to the moment when a friend, who is looking at the first hundred, sees her there. Write next to each step how old its information may be. Which steps can be repeated without harm?
---
```seq alt="Zoe's game sends the round. The service checks it and writes it to the database, then answers. The database's log brings it to the board, which takes it because it is better. Once a second the first hundred are written to the CDN. The friend's app reads them there."
actors: z "Zoe" client, s "Score service" app, d "Rounds" db, b "Board" cache, c "First 100" cdn, f "Friend" client
z -> s: round 88: 870
s -> s: possible? signed?
s -> d: insert round 88
s --> z: saved
d ->> b: zoe 870, only if better
b ->> c: once a second: the first 100
f -> c: who leads?
c --> f: up to about two seconds old
```
All of them. Inserting round 88 twice is refused by its key, "only if better" changes nothing the second time, and the list of the first hundred is only replaced.
:::

::: quiz 500 million players, points from 0 to 10,000, and everybody wants their *exact* rank. What is the smallest thing that can answer?
- [ ] A sorted set with 500 million members on ten machines
- [x] A table with 10,001 counters: how many players have each score
- [ ] An index on the column with the points
---
The rank is one plus the number of players with more points, and that is a sum over at most 10,000 counters. Who these players are plays no role. (A player's own points come from the database, by key.) The sorted set gives the same number and costs about 50 GB. The index finds your row quickly, but would have to walk past everybody above it.
:::

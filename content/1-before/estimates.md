---
title: "Estimates: a whole system on a napkin"
key: Estimates
lead: "Ten minutes of rough sums tell you whether one machine is enough, which number is the frightening one, and which ideas you can forget. You need multiplication, round numbers and the courage to be wrong by a factor of two."
hook: "Gadbad brings the whole day at once. Ledger could serve the average with one hand, but nobody eats the average. Everybody eats at one o'clock."
links: "queueing: how full a machine may be before people wait; latency: the other set of numbers worth knowing; cdn: what you build when the bandwidth sum frightens you; sharding: what you build when the storage sum does; llm-numbers: the same sums, counted in tokens and rupees"
terms: "back-of-the-envelope estimate = a rough sum on a small piece of paper, meant to be right within a factor of two or three; QPS = queries (or requests) per second; peak = the busiest moment, which decides how many machines you need; bandwidth = how much data passes a line in a second, usually in bits; headroom = the part of a machine that you keep free on purpose"
docs: "Introducing Non-Abstract Large System Design, The Site Reliability Workbook | https://sre.google/workbook/non-abstract-design/"
---
```scene alt="Gadbad pushes a towering pile of forty lunch boxes towards Ledger, whose eyes go wide. A wall clock shows one o'clock. Juhi holds a note that says 0.5 a second."
const g=night({moon:0}); juhi(62,g,{look:'r',mood:'think',pose:'hold',hold:'0.5/s'}); clock(190,52,26,-90,-60); gadbad(170,g,{look:'r',mood:'grin',pose:'push'}); dabba(236,g,{n:7,k:1.05}); dabba(290,g,{n:9,k:1.05}); dabba(344,g,{n:6,k:1.05}); ledger(425,g,{look:'l',mood:'shock',say:'All of them?\nNow?',sx:-14});
```

::: why
A design is a promise about size. One machine or a hundred? Memory or disk? You cannot see the answer in the drawing, because a box for 10 orders a second looks exactly like a box for 10,000. But machines have limits, and limits are numbers.

You also do not need *exact* numbers. Going from one machine to two changes the design. Going from 47 to 52 changes nothing. Only the **power of ten** decides, and a power of ten can be found on a napkin.
:::

::: talk
bhola proud: Ten cities! Four million lunches a day!
juhi think: Four million divided by 86,400 seconds...
juhi happy: That is only 46 a second.
gadbad laugh: On average. I love averages. Do people eat at four in the morning?
:::

## From people to requests | QPS | per day divided by 100,000, then the peak

A day has 86,400 seconds. Take 100,000 and the division happens in your head: strike out five zeros. One million a day is about 10 a second (exactly 11.6). That is the **average**, and no machine ever sees it.

Lunch has a peak. Assume that nine of ten orders arrive within one hour. For one city with 40,000 orders:

```py run as=load
DAY, HOUR = 86_400, 3_600

for place, orders in [("one city", 40_000), ("ten cities", 4_000_000)]:
    average = orders / DAY
    peak = orders * 0.9 / HOUR
    print(f"{place:10} average {average:6.1f}/s   peak {peak:7,.0f}/s")
```

```chart x="hour of the day" y="orders a second" alt="Orders a second over the day in one city: near zero until eleven, a sharp peak of ten at half past twelve, near zero after three. The average line is at 0.46." h=250 xmin=6 xmax=22 max=12
line y: 6,0 10.5,0.05 11.5,0.5 12,3 12.3,9.9 12.6,10 12.9,9.8 13.2,3 13.8,0.4 15,0.1 22,0 "assumed shape"
at y 0.46 "average" r
```

The peak is more than **twenty times** the average. A shop that sells evenly from morning to night may see only two or three times. So always ask how the day is shaped, and size the machines for the peak.

Reading is more than writing. For one lunch that is ordered, many people look at many menus. If every order comes with 50 page and menu reads, then one city reads 500 times a second and ten cities 50,000 times. That number, not the orders, will draw the first picture.

::: predict Dabba's riders send their position every 5 seconds. In ten cities 100,000 riders are at work. Is that more or less traffic than the orders?
---
Twenty times more. 100,000 ÷ 5 = **20,000 writes a second**, against 1,000 orders at the peak. Nobody mentioned it in the meeting, because riders are not customers. The loudest part of a system is often a small message that something sends by itself, all day.
:::

## How much to keep | storage | rows × bytes × days × copies

Storage is one long multiplication. The only trouble is guessing how large one thing is. These sizes are assumptions, and good enough:

| One of these | Roughly |
| --- | --- |
| A number, a date, an id | 10 bytes |
| An order, with its lines | 1 KB |
| A photo for a phone screen | 200 KB |
| A minute of video, medium quality | 10 MB |

```py run hl="copies"
KB, GB, TB = 1e3, 1e9, 1e12


def year(per_day: float, size: float, copies: int = 3) -> float:
    return per_day * size * 365 * copies


things = {
    "orders": (4_000_000, 1 * KB),
    "rider positions": (100_000 * 8 * 3600 / 5, 100),
    "photo at the door": (4_000_000, 200 * KB),
}
for name, (per_day, size) in things.items():
    print(f"{name:18} {per_day * size / GB:6,.0f} GB a day", end="  ")
    print(f"{year(per_day, size) / TB:6,.0f} TB a year, 3 copies")
```

```chart alt="Bars on a logarithmic scale: orders 4 TB, rider positions 63 TB, photos 876 TB a year." y="TB a year" h=230 ylog cap="On a scale of powers of ten, so the photos are 200 times the orders although their bar is only a few times longer."
bar "Orders" 4.4 o "4 TB"
bar "Rider positions" 63 v "63 TB"
bar "Photos at the door" 876 r "876 TB"
```

Read it like a doctor, not like an accountant. Orders, the thing we were worried about, fit on one large disk each year. The photos are two hundred times as much. So the orders and the photos must not live in the same place, and you now know this *before* anyone has written code. The largest number decides, and all the others may be wrong by half.

::: bhola A photo of every lunch
"I want the photo at the door, and I want to keep it for ever, in case somebody complains." The sum says 876 TB a year. What do you answer?
---
Ask what the photo is *for*. A complaint comes on the same day, perhaps the next. Keep photos for 14 days, and the pile stops growing at 4,000,000 × 200 KB × 14 days × 3 copies ≈ **34 TB**, about one twenty-sixth. A smaller picture of 50 KB makes it 8 TB. Bhola loses nothing he needs. The cheapest storage is a last day.
:::

## How much per second through the wire | bandwidth | bytes × requests × 8

Suppose a menu page with its pictures weighs 100 KB, and nobody has a copy at home:

50,000 reads a second × 100 KB = 5 GB a second = **40 Gbit a second**.

Is that a lot? An ordinary cloud server has a network of perhaps 10 to 30 Gbit/s. So one such machine cannot send this, however clever the program is. (Special machines can, and then one building has to push it all out.) Most of these bytes are pictures, the same ones again and again. That is the reason for a [network of copies near the customers](@cdn).

::: trap Bits and bytes
Disks are measured in **bytes** (B), lines in **bits** (b), and a byte has 8 bits. A 10 Gbit/s line carries 1.25 GB a second at best. Forget the 8, and you are wrong by nearly a power of ten, in the one place where it counts. Write the unit behind every number, on every line.
:::

## How many machines | servers | peak ÷ what one can do, and never fill it

```tree alt="The estimate as a tree: machines are the peak reads divided by the useful power of one machine; the peak comes from orders, the share in the lunch hour and reads for each order; the useful power is 1,000 a second times 60 percent."
84 machines {y}
  50,000 reads/s at the peak
    4,000,000 orders a day
    90% in one hour
    50 reads for each order
  600 reads/s for each machine
    1,000 assumed {g}
    60% full at most {g}
```

Draw estimates as such a tree. Each leaf is a number that somebody can check or attack, and an error has an address.

Two leaves deserve suspicion. **1,000 a second for one machine** is an assumption here. What it is for *your* program, only a load test can say, since one page needs one question to the database and another needs thirty. And **60% full** looks like waste. It is not. A machine filled to the brim makes everybody wait, and the [lesson on queues](@queueing) shows why. The free part is called **headroom**, and it also carries the load of a neighbour that has died.

::: sim estimate Your own napkin
Change the users, the orders from each, the peak and the size of an order. Watch which result moves by a power of ten, and which ones hardly care.
:::

::: gadbad The day before the festival
You bought 84 machines for the normal peak, each 60% full. On the day before Diwali twice as many people order, and I switch off a third of your machines (one of three buildings). Do the sum before you look.
---
56 machines are left, for 100,000 reads a second. Each would have to do about 1,790, and it can do 1,000. It does not slow down a little, it falls over.

To survive *both*, you need 100,000 ÷ 1,000 = 100 machines after losing a third, so **150** before, and that is with no headroom at all. Dear? Then say no on purpose: for example, on such a day show menus without pictures and with [older copies](@caching). An estimate does not tell you what to do. It tells you what you are choosing between.
:::

## How wrong may it be | honest | a factor of two is fine, a factor of ten is not

Four guesses, each perhaps twice too high or twice too low. Is the product then wrong by 2 × 2 × 2 × 2 = 16? Only if all four err the same way.

```py run
import random

random.seed(7)
off = []
for _ in range(100_000):
    product = 1.0
    for _ in range(4):
        product *= 2 ** random.uniform(-1, 1)
    off.append(max(product, 1 / product))
off.sort()
for share in (0.5, 0.9, 0.99):
    limit = off[int(share * len(off))]
    print(f"{share:.0%} of the time wrong by less than {limit:.1f}x")
```

Errors in different directions eat each other. That is why rough sums work so well. (The guesses must be *independent*. If you believe too much in Dabba's success, all four are too high together.)

Habits that keep an estimate honest: write each **assumption** down as one. **Round** early, to one digit, and round against yourself. Come from **a second side**: 40,000 lunches in one city, with 1,000 kitchens, is 40 for each kitchen. One cook can do that. If it had said 4,000, you would have found your mistake. Google teaches its engineers to do these sums *during* the design, again after each change, since each result either confirms the drawing or tells you what to change next.

::: draw A chat for ten million people
10 million people use a chat every day. Draw the tree for "messages a second at the peak" and the one for "storage in a year". Choose the leaves yourself.
---
```tree alt="Peak messages: 12,000 a second from 10 million people times 40 messages divided by 100,000 seconds, times 3 for the peak. Storage: 44 TB from 400 million messages a day, 100 bytes, 365 days and 3 copies."
12,000 messages/s {y}
  4,000 on average
    10 million people
    40 messages each
    100,000 s in a day
  × 3 for the evening peak
```
```tree alt="Storage 44 TB a year from 400 million messages a day times 100 bytes times 365 days times 3 copies."
44 TB a year {y}
  400 million a day
  100 bytes each
  365 days
  3 copies
```
Your numbers will differ, and that is fine if the power of ten is similar. Did you think of photos? If each person sends one photo of 200 KB a day, that is 2 TB a day, or about 2,200 TB a year with three copies. Fifty times all the text.
:::

::: quiz A shop has 8.6 million page views a day. About how many a second should it be ready for, if you know nothing else?
- [ ] 100, because that is the average
- [x] A few hundred, because the peak is some times the average
- [ ] 8.6 million, to be safe
---
8.6 million ÷ 86,400 is about 100 a second. Without other knowledge people often assume a peak of 2 to 5 times the average, so say 200 to 500, and then ask how the day is shaped.
:::

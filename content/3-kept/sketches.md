---
title: "Sketches: nearly right, in almost no memory"
key: Sketches
lead: "Have I seen this before? How many different ones were there? Which come most often? Exact answers must remember everything. Three small tricks answer with a few kilobytes and a known error."
hook: "Bhola keeps the name of every guest since the opening. Juhi has one small card with holes in it. For many questions the card is enough."
links: "lsm-trees: a Bloom filter in front of each file; cache-trouble: a filter that stops made-up numbers at the door; hot-keys: finding the loud keys with few counters; analytics-store: the exact and slower way; crdts: these three also merge without order, which is no accident; d-metrics: counting different users in a stream"
terms: "sketch = a small summary of a large stream that answers one kind of question with a known error; Bloom filter = a row of bits that answers whether something was seen, with a certain no and an uncertain yes; false positive = the answer is yes and the truth is no; cardinality = how many different values there are; HyperLogLog = a sketch that estimates how many different values were seen; register = one small counter inside a sketch; count-min sketch = a table of counters that estimates how often each value came, never too low; union = putting two sets together, each value once"
docs: "Network Applications of Bloom Filters: A Survey, Broder and Mitzenmacher | https://homes.cs.washington.edu/~jrl/teaching/cseP521wi17/reading/bloom-filters-survey.pdf; HyperLogLog, Redis documentation | https://redis.io/docs/latest/develop/data-types/probabilistic/hyperloglogs/; An Improved Data Stream Summary: The Count-Min Sketch, 2004 | https://dsf.berkeley.edu/cs286/papers/countmin-latin2004.pdf; Redis new data structure: the HyperLogLog, 2014 | https://www.antirez.com/news/75"
---
```scene alt="On the left Bhola almost disappears behind three high piles of paper with all names. On the right Juhi holds up one small card with a few squares filled."
const g=night({moon:240}); bhola(62,g,{look:'r',mood:'dizzy',pose:'shrug',say:'Every guest\nsince day one'}); [[118,8],[166,10],[214,6]].forEach(([x,n])=>{for(let i=0;i<n;i++) box(x+(i%3)*2,g-13-i*12,42,11,'',{fill:i%4===1?'steel':'paper',r:2});}); const p=juhi(400,g,{look:'l',mood:'happy',pose:'hold'}); box(292,62,68,52,'',{fill:'paper',r:4}); for(let i=0;i<4;i++)for(let j=0;j<3;j++) box(298+i*14.5,67+j*14.5,12,12,'',{fill:[1,4,6,11].includes(i+j*4)?'b':'paper',r:1}); text(326,136,'2 kB',{size:17,c:'y',b:1});
```

::: why
To know for certain whether you have seen a name, you must have kept it, or something just as large. There is no way round this: a smaller memory cannot hold all possible pasts, so two different pasts must look the same.

But look at what you *do* with the answer. "About 1.2 million customers" and "1,203,518 customers" lead to the same decision. If you accept that some pasts look the same, and choose **which mistake** you can live with, the memory falls from gigabytes to kilobytes. All three tricks rest on one tool: a **hash**, which turns any name into bits as if by the toss of a coin, and always the same bits for the same name.
:::

::: talk
bhola: How many different people opened the app today?
ledger worried: I need a list of all of them, to not count one twice. 160 megabytes.
sticky grin: For each day? For each of 20,000 kitchens?
juhi: And if you may be wrong by one in a hundred, Ledger?
:::

## Have I seen it? | Bloom filter | no is certain, yes is perhaps

Take a row of bits, all 0. To add a word, hash it in *k* different ways, and set those *k* places to 1. To ask for a word, look at its places. If only one of them is 0, the word was **never** added, because adding it would have set them all. If all are 1, it was probably added. Or other words have set these places by chance.

```cells alt="A row of fourteen bits. Dosa set places 2, 7 and 11, idli set 4, 7 and 13. Asking for vada looks at 2, 9 and 13: place 9 is 0, so it is certainly not there. Asking for pizza looks at 4, 11 and 13: all are 1, a false alarm."
place | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13
dosa | _ | _ | 1 {b} | _ | _ | _ | _ | 1 {b} | _ | _ | _ | 1 {b} | _ | _
idli | _ | _ | _ | _ | 1 {g} | _ | _ | 1 {g} | _ | _ | _ | _ | _ | 1 {g}
bits | 0 | 0 | 1 | 0 | 1 | 0 | 0 | 1 | 0 | 0 | 0 | 1 | 0 | 1
vada? | _ | _ | 1 | _ | _ | _ | _ | _ | _ | 0 {y} | _ | _ | _ | 1
pizza? | _ | _ | _ | _ | 1 {r} | _ | _ | _ | _ | _ | _ | 1 {r} | _ | 1 {r}
> vada: a 0, so certainly not here. Pizza: three times 1, and still a false alarm
```

```py run as=bloom type hl="self.bits[i] = 1 || all(self.bits[i]"
from collections.abc import Iterator
from hashlib import blake2b


def places(word: str, k: int, size: int) -> Iterator[int]:
    for i in range(k):
        h = blake2b(word.encode(), digest_size=8, salt=bytes([i]))
        yield int.from_bytes(h.digest()) % size


class Bloom:
    def __init__(self, size: int, k: int) -> None:
        self.bits, self.k = bytearray(size), k  # a byte each, to stay short

    def add(self, word: str) -> None:
        for i in places(word, self.k, len(self.bits)):
            self.bits[i] = 1

    def __contains__(self, word: str) -> bool:
        return all(self.bits[i] for i in places(word, self.k, len(self.bits)))
```

```py run after=bloom
seen = Bloom(size=100_000, k=7)
for n in range(10_000):
    seen.add(f"order {n}")
missed = sum(f"order {n}" not in seen for n in range(10_000))
wrong = sum(f"other {n}" in seen for n in range(10_000))
print(f"added, but denied: {missed}")
print(f"never added, but \"yes\": {wrong} of 10,000")
```

With 10 bits for each word and 7 places, about one false alarm in a hundred. The length of the words does not matter at all. A user number, or a web address with 2,000 letters: ten bits.

::: sim bloom Fill it until it lies
Ask for "pizza" first. Then press *Add ten dishes* again and again, and watch the false alarms rise. Then find the best number of places for your filter: both 1 and 6 can be wrong.
:::

Why not as many places as possible? Each place is one more test for a stranger to fail, but it also fills the row faster. The best is where half of the bits are 1. That happens at *k* = 0.69 × bits for each word, and there the error is 0.6185 to the power of (bits for each word):

```chart x="bits for each word" y="false alarms, %" ylog h=240 alt="A straight falling line on a logarithmic scale: 5 bits give 9 percent, 10 bits about 0.8 percent, 15 bits 0.07 percent."
fn b 4..20: 100*0.6185**x "with the best number of places"
at x 10 "10 bits: 0.8%"
```

About five more bits make it ten times better. Use it where a "no" saves an expensive walk, and a wrong "yes" only costs one walk for nothing.

::: gadbad More guests than expected
The filter was built for one million orders, with ten bits each and 7 places. Business is good, and five million go in. Gadbad says: "And it is all still *correct*!" Is it right? And what do you do?
---
It is, in its way: a "no" is still certain. But hardly anybody hears a "no" now. With 2 bits for each word, the chance is (1 − e^(−7/2))^7 = 0.97^7, about **81% false alarms**. The filter has become a machine that says yes, slowly.

You cannot repair it. The words are not in it, so it cannot be made larger, and nothing can be taken out: a 1 may belong to several words. So: count what you add, and build a new filter when the planned number is reached. For things that end by themselves, keep one filter for each day and ask the last two. Each morning throw the oldest away whole. If you must delete single words, a **counting Bloom filter** keeps a small counter in place of each bit, for about four times the memory.
:::

## How many different ones? | HyperLogLog | the longest run of zeros tells how many came

Somebody tosses a coin, again and again, and tells you only their longest run of heads at the start of a try. They say "two". Then they did not try often. They say "twenty"? That happens about once in a million tries, so they must have tried about a million times.

```strip alt="Three panels. A person has a run of 2 heads and probably made about 4 tries. Another has a run of 10 and made about a thousand. Then Gadbad throws only once and has 10 at once, by luck."
cap: Longest run: 2. So about 4 tries.
const g=night({y:200,moon:0}); person(80,g,{i:0,look:'r',mood:'happy',pose:'hold'}); for(let i=0;i<2;i++) circle(150+i*34,120,13,{fill:'y'}); circle(218,120,13,{fill:'steel'});
---
cap: Longest run: 10. About 1,000 tries.
const g=night({y:200,moon:0}); person(56,g,{i:2,look:'r',mood:'dizzy',pose:'hold'}); for(let i=0;i<10;i++) circle(112+(i%5)*36,92+Math.floor(i/5)*36,13,{fill:'y'}); circle(112,164,13,{fill:'steel'});
---
cap: One try, pure luck. So never trust one witness.
const g=night({y:200,moon:0}); gadbad(60,g,{look:'r',mood:'grin',pose:'cheer',say:'First try!'}); for(let i=0;i<10;i++) circle(118+(i%5)*36,92+Math.floor(i/5)*36,13,{fill:'y'}); circle(118,164,13,{fill:'steel'});
```

A hash is a row of fair coins, and **the same person always throws the same row**. So somebody who comes a hundred times does not change the longest run. That is the whole beauty: it counts *different* people, without a list.

One witness can be lucky. So let the first bits of the hash choose one of, say, 1,024 **registers**, and let each keep only its own longest run. Then take a kind of average that is not impressed by single lucky ones (the harmonic mean).

```py run as=hll hl="self.reg[r] = max || 0.7213"
from hashlib import blake2b
from math import log


class HyperLogLog:
    def __init__(self, bits: int = 10) -> None:
        self.b, self.m = bits, 1 << bits
        self.reg = [0] * self.m

    def add(self, name: str) -> None:
        h = int.from_bytes(blake2b(name.encode(), digest_size=8).digest())
        r, rest = h >> 64 - self.b, h & (1 << 64 - self.b) - 1
        run = 64 - self.b - rest.bit_length() + 1  # zeros in front, plus 1
        self.reg[r] = max(self.reg[r], run)

    def count(self) -> int:
        factor = 0.7213 / (1 + 1.079 / self.m)
        guess = factor * self.m**2 / sum(2.0**-x for x in self.reg)
        empty = self.reg.count(0)
        if guess < 2.5 * self.m and empty:  # few: count empty places
            guess = self.m * log(self.m / empty)
        return round(guess)
```

```py run after=hll
for people in (100, 10_000, 300_000):
    today = HyperLogLog()
    for visit in range(max(people, 20_000)):
        today.add(f"customer {visit % people}")
    guess = today.count()
    off = guess / people - 1
    print(f"{people:>7,} different, guess {guess:>7,}, {off:+.1%}")
```

A register holds a number up to 55, so 6 bits are enough, and 1,024 of them are 768 bytes. The usual error is 1.04 ÷ √m, here 3.3%. Four times the registers halve it. Redis takes 16,384 registers: 12 kB, an error of 0.81%, and enough range for more people than will ever live.

::: predict On each day of a week, one million different customers opened the app. How many different customers were there in that week?
---
**Nobody can say from these seven numbers.** If they were the same people each day, one million. If all were new, seven million. This is the trap of all "unique" counts: they cannot be added.

But seven *sketches* can be put together (a **union**). For each register take the largest of the seven, and you have exactly the sketch that you would have got by watching the whole week. So keep the sketch of each day, not only its number. 365 of them for each of 20,000 kitchens are 7.3 million small sketches: at 12 kB that would be 88 GB, and Redis needs much less for kitchens with few guests.
:::

## How often did it come? | count-min | several rows of counters, believe the smallest

Third question: how often was each dish ordered, when there are millions of keys? Take a table with a few rows of counters. Each row has its own hash. A dish adds 1 in **one place of each row**. To ask, look at its places and take the **smallest** number.

```cells alt="Three rows with six counters. Dosa has its places in column 2 of row 1, column 5 of row 2, column 3 of row 3. They show 950, 903 and 1210. The smallest, 903, is the answer."
row 1 | 12 | 950 {y} | 40 | 3 | 77 | 210
row 2 | 88 | 9 | 310 | 15 | 903 {g} | 61
row 3 | 5 | 130 | 1210 {y} | 44 | 20 | 7
> dosa was ordered 900 times; other dishes share its places and make the numbers larger, never smaller
```

Strangers can only add to your counter, never take from it. So each row says too much or the truth, and the smallest is the least spoiled. How wrong can it be? With a width of *w*, the answer is too large by more than 2.72 ÷ *w* of **all** counts only rarely, and each more row makes "rarely" 2.72 times rarer.

```py run hl="min(row[i]"
import random
from collections import Counter
from hashlib import blake2b

WIDTH, DEPTH = 272, 5
rows = [[0] * WIDTH for _ in range(DEPTH)]


def places(word: str) -> list[int]:
    h = blake2b(word.encode(), digest_size=4 * DEPTH).digest()
    return [int.from_bytes(h[i : i + 4]) % WIDTH for i in range(0, len(h), 4)]


def guess(word: str) -> int:
    return min(row[i] for row, i in zip(rows, places(word), strict=True))


random.seed(5)
dishes = [f"dish {n}" for n in range(20_000)]
stream = random.choices(dishes, [1 / (n + 1) for n in range(20_000)], k=100_000)
for dish in stream:
    for row, i in zip(rows, places(dish), strict=True):
        row[i] += 1

truth = Counter(stream)
for dish in ("dish 0", "dish 9", "dish 99", "dish 9999"):
    print(f"{dish:<10} truth {truth[dish]:>6,}   guess {guess(dish):>6,}")
```

1,360 counters for 20,000 dishes. Each of these guesses is between 113 and 140 too high. For the first dish that is 1%, for the tenth 12%, and the last one was never ordered at all. So use it to find **what is frequent**, never to ask about the rare.

## They can be put together | merge | each machine counts alone, then combine

```arch alt="Three servers each keep a small sketch of what they saw. Once a minute they send it to a collector, which merges them. The store keeps one sketch for each minute." gy=30
a: app "Server 1" "sketch, 12 kB" @0,0
b: app "Server 2" "sketch, 12 kB" @0,1
c: app "Server 3" "sketch, 12 kB" @0,2
m: worker "Collector" "merges" @1,1
s: store "Per minute" "add up any span later" @2,1
a ~> m "once a minute"
b ~> m
c ~> m
m -> s
```

| | Answers | Wrong how? | Merge with |
| --- | --- | --- | --- |
| Bloom filter | was it there? | a false yes, never a false no | OR of the bits |
| HyperLogLog | how many different? | some percent, up or down | the larger of each register |
| Count-min | how often? | too high, never too low | add the counters |

All three need the same size and the same hashes on every machine. *OR* and *the larger* have a second gift: merging the same sketch **twice** changes nothing, so a message that arrives doubled does no harm. For *adding* it does: a doubled count-min sketch counts twice.

::: trade Exact or a sketch?
- Keep everything, count exactly | correct, can be checked, can be deleted | memory grows with the number of values | money, votes, limits, small amounts
- A sketch | fixed and tiny, quick, merges | an error, and the values cannot be listed | dashboards, filters, watching millions of keys
- A sample of 1% | answers questions you have not thought of yet | poor for rare things and for "how many different" | first looks, averages
:::

::: bhola Paid by the head
"The advertiser pays me 2 rupees for each *different* customer who saw the banner. You have this wonderful 12 kB thing. Send him the bill from that!" What do you answer?
---
No. An error of 0.81% on a million people is typically 8,100 people, or **₹16,200**, sometimes for us and sometimes against us. And if the advertiser asks "who?", the sketch cannot answer. A bill needs a list, so count exactly, at night, [in the analytics store](@analytics-store). The live number on the screen of the advertiser may come from the sketch, with the word *about* in front of it.
:::

::: draw Choose a sketch
Three wishes: (1) Do not show a customer a dish they have already been shown this week. (2) Show live how many people look at a kitchen today. (3) Find the twenty most wanted search words of the last hour. Which one would you take for each, and what does its error do to the customer?
---
```flow alt="Decide by the question: was it there leads to Bloom filter, how many different leads to HyperLogLog, how often leads to count-min with a short list of the top. If it is about money, count exactly." gy=34
q: start "What is the question?" @1,0
m: ask "Money, or a limit?" @1,1
x: err "Count exactly" @2.3,1
a: ok "Bloom filter" "(1) sometimes a new dish\nis not shown: harmless" @-0.2,2
b: ok "HyperLogLog" "(2) 1,212 in place\nof 1,204: harmless" @1,2
c: ok "Count-min" "(3) and a short list of\nthe best twenty so far" @2.3,2
q -> m
m -> x "yes"
m -> a "was it there?" {from=l to=t}
m -> b "how many?"
m -> c "how often?" {from=b to=t mid=-8}
```
For (3), the sketch alone cannot list anything. Keep a small list beside it: whenever a word's guess is higher than the lowest on the list, it takes that place.
:::

::: quiz A Bloom filter says "yes" for a customer number. What do you know?
- [ ] The number was added
- [x] It was probably added, but you must look in the real store to be sure
- [ ] It was certainly not added
---
All its places are 1, and other numbers may have set them. Only a "no" is certain. That is why the filter stands *in front of* the real store and does not replace it.
:::

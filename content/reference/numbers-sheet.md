---
title: "Numbers to know"
key: Numbers
lead: "One page of numbers for an estimate: how long, how large, how much a machine can do, how many minutes a nine allows. Learn the power of ten. The first digit you can look up."
wide: 1
docs: "Napkin math, measured numbers, Simon Eskildsen | https://github.com/sirupsen/napkin-math; Redis benchmark, Redis documentation | https://redis.io/docs/latest/operate/oss_and_stack/management/optimization/benchmarks/; Benchmarking Apache Kafka, LinkedIn Engineering, 2014 | https://engineering.linkedin.com/kafka/benchmarking-apache-kafka-2-million-writes-second-three-cheap-machines; Testing the performance of NGINX, 2017 | https://blog.nginx.org/blog/testing-the-performance-of-nginx-and-nginx-plus-web-servers; Scaling PostgreSQL to power 800 million ChatGPT users, OpenAI, 2026 | https://openai.com/index/scaling-postgresql/; UUIDs, RFC 9562 | https://www.rfc-editor.org/rfc/rfc9562.html"
---
**Where the numbers come from.** (M) was *measured* in the napkin-math project on rented cloud servers in late 2026, and is rounded. (S) is a *sum* that you can check. (A) is an *assumption* of this course. Everything else names its source. Hardware changes, and the powers of ten change slowly.

## How long does it take?

```cells alt="A ruler from 1 nanosecond to 1 second in steps of ten. Memory lies at 150 nanoseconds, SSD and the same zone near 200 microseconds, another zone at 1 millisecond, another continent at 100 to 200 milliseconds." cw=88
from | 1 ns | 10 ns | 100 ns | 1 µs | 10 µs | 100 µs | 1 ms | 10 ms | 100 ms | 1 s
inside | L1, L2 {y} | L3 {y} | memory {y} | | thread {g} | | | | | 
store | | | | | cache get {y} | SSD {o} | | disk {o} | blob {o} | 
wire | | | | | | same zone {b} | next zone {b} | region {b} | ocean {b} | 
> each cell is ten times slower than the one to its left. "thread" is starting a new one, "cache get" is without the trip
```

| Once | Takes | |
| --- | --- | --- |
| L1 cache | 2 ns | M |
| Take and release a free lock | 10 ns | M |
| Memory, somewhere | 150 ns | M |
| Turn a small JSON text (256 bytes) into an object | 500 ns | M |
| Switch to another thread | 1 µs | M |
| Cache server: one get, without the trip | 25 µs | M |
| Database: one row by its key, without the trip | 40 µs | M |
| SSD, 8 KB, somewhere | 200 µs | M |
| There and back in the same zone | 250 µs | M |
| There and back to the next zone | 1 ms | M |
| Spinning disk, somewhere | 25 ms | M |
| There and back to another region, same continent | 50 ms | M |
| Object store, 128 KB | 100 ms | M |
| Across the Atlantic and back | 100 ms | M |
| USA to Singapore and back | 200 ms | M |
| First word of a hosted language model | 600 ms | A |

**The floor for distance:** 1 ms for every 100 km, there and back, because light in glass does 200,000 km a second (S). No money buys less. The same values with pictures and stories are in [latency](@latency).

## How much goes through in a second?

| Reading one after the other | In a second | 1 GB takes |
| --- | --- | --- |
| Memory, one thread | 30 GB (M) | 0.03 s |
| SSD | 5 GB (M) | 0.2 s |
| Network of a cloud server, about 30 Gbit/s | 3 GB (M) | 0.3 s |
| Spinning disk | 200 MB (M) | 5 s |
| Object store, one connection | 100 MB (M) | 10 s |
| A home line of 100 Mbit/s | 12.5 MB (S) | 80 s |

Bits are not bytes: divide by 8. And text shrinks: HTML to between a quarter and an eighth, logs to a sixth or less (M).

## How large is it?

| One | Bytes | |
| --- | --- | --- |
| Plain English letter | 1 | UTF-8 |
| Letter in Devanagari | 3 | UTF-8 |
| Whole number (`bigint`), a time | 8 | S |
| UUID | 16 | RFC 9562 |
| Order with its lines | 1 KB | A |
| Menu page without pictures | 10 KB | A |
| Photo for a phone screen | 200 KB | A |
| Minute of video, medium quality | 10 MB | A |

## Powers of two and of ten

| | In tens | In twos | In words |
| --- | --- | --- | --- |
| kilo | 10³ | 2¹⁰ = 1,024 | a page of text |
| mega | 10⁶ | 2²⁰ ≈ 1.05 million | a photo is a fraction of this |
| giga | 10⁹ | 2³⁰ ≈ 1.07 billion | fits into the memory of a phone |
| tera | 10¹² | 2⁴⁰ ≈ 1.10 trillion | one disk |
| peta | 10¹⁵ | 2⁵⁰ ≈ 1.13 quadrillion | some dozens of large disks, one rack |

Two more from the twos: 2³² ≈ 4.3 billion, so a 32-bit ID ends while you are still successful. 2⁶³ ≈ 9.2 × 10¹⁸, and a 64-bit ID does not end: at a million a second it lasts 292,000 years.

**Move the zeros, not the digits.** Thousand × thousand = million. Million × thousand = billion (giga). So 4 million orders × 1 KB = 4 GB. Done.

## Seconds in a day

| | Exactly | For the head |
| --- | --- | --- |
| A day | 86,400 s | 100,000 s |
| A month | 2.6 million s | 2.5 million s |
| A year | 31.5 million s | 30 million s |
| 1 million a day | 11.6 a second | 10 a second |
| 1 billion a day | 11,574 a second | 10,000 a second |

That is the average. The **peak** is 2 to 3 times as high for something used all day (A), and more than 20 times for lunch, when nine of ten orders come in one hour ([estimates](@estimates)).

## What the nines allow

| Promise | Down in a year | In a month | Who repairs it |
| --- | --- | --- | --- |
| 99% | 3.7 days | 7.2 hours | somebody, tomorrow |
| 99.9% | 8.8 hours | 43 minutes | somebody who is woken up |
| 99.95% | 4.4 hours | 22 minutes | somebody who is awake already |
| 99.99% | 53 minutes | 4.3 minutes | the system itself |
| 99.999% | 5.3 minutes | 26 seconds | the system itself, everywhere |

In a row, multiply: three boxes at 99.9% make 99.7%. Side by side, multiply the *failures*: two at 99% make 99.99%, if they really fail independently ([availability](@availability)).

## What can one machine do?

The hardest question of all, because it depends on *your* work. Begin with a sum for one processor core that does one thing after another:

| One core | Each takes | So in a second |
| --- | --- | --- |
| Hand on a request (proxy) | 30 µs (M) | 33,000 (S) |
| Get from a cache | 25 µs (M) | 40,000 (S) |
| Find a row by its key, in memory | 40 µs (M) | 25,000 (S) |
| Begin an encrypted connection (TLS 1.3) | 300 µs (M) | 3,300 (S) |
| A request that computes for 5 ms | 5 ms (A) | 200 (S) |

Then what others have measured. These are records on a good day, not plans:

| Who | What | How much |
| --- | --- | --- |
| NGINX, 2017 | 1 KB files over HTTPS, one core | 40,000 a second |
| the same, 16 cores | | 690,000 a second |
| Redis manual | `SET`, one at a time on each connection | 180,000 a second |
| the same, 16 at a time (pipelining) | on a laptop | 1.5 million a second |
| LinkedIn, 2014 | Kafka, three machines with spinning disks, 100-byte messages, three copies (two of them a moment later) | 2 million a second |
| OpenAI, 2026 | PostgreSQL, one machine for all writes, nearly 50 copies for reading | millions of queries a second in all |

And what this course plans with: **a server of your own program: 1,000 requests a second (A), and never more than 60% of it.** Your program is slower than NGINX, because it thinks. Only a load test says how much.

```chart alt="Bars on a logarithmic scale for requests a second: own program 1,000, database row by key on one core 25,000, cache on one core 40,000, Redis with pipelining 1.5 million." y="requests a second, powers of ten" ylog h=260 cap="From your own code to a cache that is asked in bundles: three powers of ten."
bar "Your program, one server" 1000 g "1,000"
bar "Rows by key, one core" 25000 o "25,000"
bar "Cache, one core" 40000 y "40,000"
bar "Redis, bundled" 1500000 y "1.5 million"
```

## Five sums that you need all the time

| Name | The sum | Example |
| --- | --- | --- |
| Little's law | inside = arriving × staying | 200 a second × 0.05 s = 10 at the same time |
| Waiting | time = work ÷ (1 − busy) | 10 ms of work at 80% busy: 50 ms |
| The tail | slow pages = 1 − (1 − p)ⁿ | 10 machines, each slow in 1%: 9.6% |
| Behind the cache | what remains = reads × (1 − hits) | 50,000 at 95%: 2,500. At 90%: twice as many |
| Majority | n machines survive (n − 1) ÷ 2 | 3 survive one, 5 survive two |

The second one holds for one server, with work and arrivals that are irregular. [Queueing](@queueing) says where it comes from, [caching](@caching), [latency](@latency) and [quorums](@quorums) have the others.

## What it costs

Rounded prices of large clouds from the napkin-math project, end of 2026, in US dollars a month. Look up your own before you sign anything.

| | A month | Remember |
| --- | --- | --- |
| 1 processor (vCPU) | $30 | |
| 1 GB of memory | $2.50 | 17 times an SSD |
| 1 GB on SSD | $0.15 | 7 times an object store |
| 1 GB in an object store | $0.02 | 1 TB is $20 |
| 1 GB sent out to the internet | $0.10 | once, for each time it is sent |
| 1 GB between zones | $0.02 | small, and all day long |
| 1 GB of logs | $0.50 | dearer than what they talk about |
| 1 GPU of the large kind | $10,000 | |

Tokens of language models are in [their own lesson](@llm-numbers), since those prices change every few months. More about the bill in [cost](@cost).

## The same sums, run

Nothing on this page has to be believed.

```py run
DAY, YEAR = 86_400, 365 * 86_400

print(f"1 million a day    {1e6 / DAY:10.1f} a second")
print(f"1 billion a day    {1e9 / DAY:10,.0f} a second")
for a in (0.99, 0.999, 0.9995, 0.9999, 0.99999):
    year, month = YEAR * (1 - a), 30 * DAY * (1 - a)
    hours, minutes = year / 3600, month / 60
    print(f"{a:<8.3%} {hours:8.2f} h a year {minutes:8.2f} min a month")
print(f"three in a row     {0.999**3:10.2%}")
print(f"two side by side   {1 - 0.01**2:10.2%}")
for name, micro in (("proxy", 30), ("cache", 25), ("row", 40), ("TLS", 300)):
    print(f"{name:18} {1e6 / micro:10,.0f} a second, one core")
print(f"64-bit IDs last    {2**63 / 1e6 / YEAR:10,.0f} years")
print(f"slow in ten        {1 - 0.99**10:10.1%}")
for letter in "aक":
    print(f"one letter         {len(letter.encode()):10} bytes")
```

::: exercise Napkin, three times
Only with this page, in your head, and each in under a minute. (1) 100,000 riders send 100 bytes every 5 seconds. How many a second, how much a day? (2) A page is 2 MB, a phone has 10 Mbit/s. How long does it take at least? (3) You read 1 TB from an SSD, one thread. A coffee, or a night?
---
(1) 100,000 ÷ 5 = 20,000 a second. × 100 bytes = 2 MB a second × 100,000 s = 200 GB a day (exactly 173, if they ride all day and night). (2) 2 MB = 16 Mbit, so 1.6 seconds, whatever the server does. (3) 1,000 GB ÷ 5 GB = 200 seconds. A coffee. From a spinning disk it would be 5,000 seconds, a long lunch.
:::

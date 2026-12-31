---
title: "Design a web crawler"
key: Web crawler
lead: "Start with a few addresses, fetch the pages, follow every link, and go on until you have a billion of them. It takes four lines of code, until you meet the web as it is: slow, repetitive, endless, and owned by other people."
hook: "Every door in the city leads to more doors. The visitor knocks, waits for an answer, and does not knock at the same door again until some time has passed. That patience is the hardest part of the design."
links: "search-index: what happens to the pages afterwards; sketches: how to ask was I here before with little memory; queues: a frontier is a queue with a clock for each host; consistent-hashing: which machine owns which host; a-docs: a crawl of your own papers feeds an answering machine"
terms: "frontier = the addresses that are known but not yet fetched; politeness = never asking one host too often or twice at once; robots.txt = a file in which a site says what crawlers may visit; canonical URL = one agreed spelling of an address; crawler trap = a site that makes endless new addresses; SimHash = a fingerprint that stays almost the same when a text changes a little; freshness = how old your copy of a page is"
docs: "Mercator, a scalable, extensible web crawler, 1999 | https://webpages.charlotte.edu/sakella/courses/cloud09/papers/Mercator.pdf; Robots Exclusion Protocol, RFC 9309 | https://www.rfc-editor.org/rfc/rfc9309.html; The URL frontier, Introduction to Information Retrieval | https://nlp.stanford.edu/IR-book/html/htmledition/the-url-frontier-1.html; Detecting Near-Duplicates for Web Crawling, Google 2007 | https://www.www2007.cpsc.ucalgary.ca/papers/paper215.pdf"
---
```scene alt="A street at night with three house doors. A visitor with a lamp and a list stands before the first door, where a sign says please wait. Dotted lines lead from door to door and on out of the picture."
const g=night({moon:445}); door(150,g,{open:1}); door(280,g,{}); door(410,g,{}); person(62,g,{i:3,look:'r',pose:'hold',mood:'calm'}); paper(74,g-86,40,52,5); clock(210,g-120,20); text(210,g-150,'wait 10 s',{size:15,c:'y'}); arrow([176,60],[262,60],{bend:-.3,c:'b',dash:1}); arrow([306,60],[392,60],{bend:-.3,c:'b',dash:1}); arrow([436,60],[474,44],{c:'b',dash:1}); 
```

::: why
The web has no list of its pages. Nobody could write one, because everyone may add a page without telling anybody. The only way to learn that a page exists is to find a link to it on another page. So whoever wants to search the web, watch prices or keep an archive has to **walk**: fetch a page, read its links, fetch those. And each step uses a machine that belongs to somebody else. That one fact shapes this design more than all the numbers do.
:::

::: talk
hands happy: A queue of addresses and a loop. I can do 5,000 pages a second!
juhi: And if 4,000 of them come from one small bakery?
hands: Then I am done with the bakery quickly.
bhola angry: Then the bakery is *closed*. That was my cousin's site!
:::

## Ask, then count | ask and count | 400 pages a second is little. Politeness is the limit

| Question | Answer (assumed) | What follows |
| --- | --- | --- |
| What for? | a search engine | keep the text, find changes |
| How much? | 1 billion pages in 30 days | the rate below |
| Only HTML? | yes, no films or pictures | 100 KB each on average |
| How often again? | news soon, old papers rarely | priorities, not one round for all |
| Whose rules? | robots.txt, and never harm a site | a clock for each host |

```py run
pages, days, size = 1e9, 30, 100e3
links = 50  # on each page, an assumption
rate = pages / (days * 86_400)

print(f"pages        {rate:8,.0f} a second")
print(f"network      {rate * size * 8 / 1e6:8,.0f} Mbit/s")
print(f"stored       {pages * size / 1e12:8,.0f} TB before compression")
print(f"in flight    {rate * 1.0:8,.0f} fetches, if one takes a second")
print(f"links found  {rate * links:8,.0f} a second to look up")
print(f"hosts busy   {rate * 10:8,.0f} at least, with 10 s between visits")
print(f"one big site {1e8 / 86_400 / 365:8.1f} years for 10 million pages")
```

The first four lines fit on a few machines. A single process with [asynchronous waiting](@async) holds 400 open connections without effort. Lines five to seven are the real design. For each page we fetch, 50 links have to be checked against everything we have ever seen. And to fetch 386 pages a second *politely*, about 3,900 different hosts must have work ready at every moment. If all the addresses at the front of the queue belong to one host, 399 of our 400 hands stand still.

## May I come in? | the rules | robots.txt first, and an error there means no

Before the first page of a host, a crawler asks for one file. It is a request from the owner, not a lock: RFC 9309 says plainly that these rules are no form of access control. A crawler obeys because it wants to be let in tomorrow.

```http
GET /robots.txt HTTP/1.1
Host: bakery.example
User-Agent: DabbaBot (+https://dabba.example/bot)

HTTP/1.1 200 OK

User-agent: *
Disallow: /basket/
Allow: /basket/help
```

If two rules fit, the **longer** one wins, so `/basket/help` may be fetched. Keep the file, but not longer than a day. And say who you are, with a page on which an angry owner finds an address.

::: predict You ask for robots.txt. One site answers "404 not found", another "500 server error". Which of the two may you crawl?
---
The first. The file does not exist, so there are no rules (RFC 9309 says a crawler *may* then fetch everything). With 500 there may be rules, but you cannot read them, so you **must** assume that everything is forbidden. It is also the decent answer: a server that cannot deliver a small text file does not need you now.
:::

The second rule is **politeness**: at most one connection to a host, and a pause after each visit. A good pause is not a fixed number. The textbook advice is about ten times as long as the last page took. A slow answer then makes you slower, all by itself. That is [backpressure](@backpressure) between strangers. And of course: an answer of 429 or 503 means *stop for now*.

## The frontier | the frontier | one line for each host, and a clock on each line

A plain queue does not work. It hands out addresses in the order in which they were found, and links are found in clumps: 40 of the 50 links on a page often lead to the same site. So give each host **its own line**, and put the hosts, not the pages, into a heap ordered by the time at which each may be visited again.

```py run type hl="heappush(self.ready, (now, host)) || heappush(self.ready, (now + pause, host))"
from collections import defaultdict, deque
from heapq import heappop, heappush


class Frontier:
    def __init__(self) -> None:
        self.lines: dict[str, deque[str]] = defaultdict(deque)
        self.ready: list[tuple[float, str]] = []  # (when, host)

    def add(self, host: str, path: str, now: float) -> None:
        if host not in self.lines:
            heappush(self.ready, (now, host))
        self.lines[host].append(path)

    def take(self, now: float) -> tuple[str, str] | None:
        if not self.ready or self.ready[0][0] > now:
            return None  # everybody needs a rest
        _, host = heappop(self.ready)
        return host, self.lines[host].popleft()

    def done(self, host: str, now: float, took: float) -> None:
        pause = 10 * took
        if self.lines[host]:
            heappush(self.ready, (now + pause, host))
        else:
            del self.lines[host]  # a real one remembers the pause


f = Frontier()
for path in ("/", "/bread", "/cake"):
    f.add("bakery", path, 0)
f.add("news", "/", 0)
f.add("news", "/sport", 0)
took = {"bakery": 0.5, "news": 0.1}
now = 0.0
while f.lines:
    if job := f.take(now):
        host, path = job
        now += took[host]
        print(f"{now:5.1f} s  {host}{path}")
        f.done(host, now, took[host])
    else:
        now = f.ready[0][0]
```

```time unit=s max=12 alt="The bakery answers in half a second and is visited every five and a half seconds. The news site answers in a tenth of a second and is visited about once a second. A host is never visited twice at once."
"bakery" 0..0.5 "" g
5.5..6.0 "" g
11..11.5 "" g
"news" 0.5..0.7 "" b
1.6..1.8 "" b
2.7..2.9 "" b
3.8..4.0 "" b
4.9..5.1 "" b
6..6.2 "" b
7.1..7.3 "" b
8.2..8.4 "" b
9.3..9.5 "" b
10.4..10.6 "" b
at 5.5 "5 s after a slow page"
```

While a host is being visited, it is not in the heap at all, so nobody else can take it. The pause begins when the page has arrived. Real frontiers put a second row of lines in front: **by importance**. A home page that changes each hour stands in a quick line, page 40,000 of a forum in a slow one. First choose what matters, then who has rested. The designers of Mercator, a famous crawler of 1999, advised about three host lines for each worker, so that some line is always rested.

## Was I here before? | seen before | the address, then the text, then almost the text

```flow alt="A found link is first written in its agreed spelling. If it was seen, throw it away. If robots or a filter forbid it, throw it away. Otherwise into the frontier. After fetching, if the text is the same or almost the same as another, note it and do not follow its links. Otherwise store it and read its links."
a: io "A link" @0,0
b: step "One spelling" @1,0
c: ask "Seen before?" @2,0
d: ask "Allowed?" @3,0
e: err "Forget it" @2.5,1
f: step "Frontier,\nthen fetch" @4,0
g: ask "Text like\nanother?" @4,1
h: sub "Store, and\nread its links" @4,2
i: end "Note it,\nstop here" @3,2
a -> b
b -> c
c -> d "no"
c -> e "yes" {from=b to=l}
d -> f "yes"
d -> e "no" {from=b to=r}
f -> g
g -> h "no"
g -> i "yes" {from=l to=t}
```

**The same address.** `HTTP://Shop.example:80/a/../b?b=2&a=1#top` and `http://shop.example/b?a=1&b=2` are often one page. So bring every address into one spelling first, a **canonical URL**: small letters in the host, no standard port, no `#` part, parameters in order. Then ask whether you know it. If we keep 10 billion known addresses as hashes of 8 bytes, that is 80 GB. A [Bloom filter](@sketches) with 10 bits for each needs 12.5 GB. Its price: with about 1 new address in 120 it says "seen" by mistake, and that page is never fetched. For a search engine, fine. For an archive that promises to be complete, not.

**The same text.** In Mercator's crawl of 1999, 8.5% of the good answers were copies of a page already seen, byte for byte. A hash of the content finds those.

**Almost the same text.** The print version, the mirror with another advertisement, the page with today's date at the bottom. One changed letter changes an ordinary hash completely. A **SimHash** is built the other way round: each feature of the text votes on each bit, so a small change flips only a few bits.

```py run hl="votes[bit] += 1 if h >> bit & 1 else -1"
import random
from hashlib import blake2b


def simhash(text: str) -> int:
    votes = [0] * 64
    words = text.split()
    for three in zip(words, words[1:], words[2:]):
        digest = blake2b(" ".join(three).encode(), digest_size=8)
        h = int.from_bytes(digest.digest())
        for bit in range(64):
            votes[bit] += 1 if h >> bit & 1 else -1
    return sum(1 << bit for bit in range(64) if votes[bit] > 0)


random.seed(2)
words = [f"word{n}" for n in range(2000)]
page = " ".join(random.choices(words, k=1500))
again = page + " printed on 31 December"
other = " ".join(random.choices(words, k=1500))
for name, text in (("with a date", again), ("another page", other)):
    print(f"{name:<13}{(simhash(page) ^ simhash(text)).bit_count():3} "
          "of 64 bits differ")
```

Google described in 2007 how it used this for 8 billion pages: 64 bits each, and "almost the same" meant at most **3** different bits. With that border, about three of four reported pairs were right, and about three of four true pairs were found. So it is a hint, not a proof. The clever part of the paper is how to find a neighbour within 3 bits without comparing with all 8 billion: cut the 64 bits into blocks. If at most 3 bits differ, and there are 4 blocks, at least one block is exactly equal, and equality can be [looked up](@indexes).

::: gadbad The calendar without end
I built a small site. It has a calendar with a button "next month", and each month is a page. You are at March of the year 7214. I also put a fresh `?session=...` into each link. Your crawler has fetched 400,000 pages from me, all new addresses, all with slightly different text. When will you stop?
---
Never, by yourself, and that is a **crawler trap**. No test proves that a site is endless, so use limits that do not need a proof. A **budget for each host**: a small number of pages at first, more only if the site is linked from elsewhere and its pages turn out to be useful. A limit on the length of an address and on how many clicks deep it lies. A rule that drops parameters which never change the text, learned from the near-duplicates. And a list of hosts by number of pages, looked at by a person each week. Politeness limits the damage meanwhile: at one page in ten seconds, a trap costs you one line, not the crawl.
:::

## Let it grow | boxes | one loop, then a clock, a memory, and many machines

```arch alt="The crawler grows in five steps: a loop of queue, fetcher, store and parser; then a frontier with a line for each host; then a helper for names and rules; then the test whether an address was seen; then other machines that own other hosts." gx=80
step "The loop: take an address, fetch it, keep the page, read its links, put them back. Good for one site of your own."
q: queue "Queue" @0,0 {till=1}
f: worker "Fetchers" @1,0
w: ext "The web" @2,0
s: store "Pages" @2,1
p: worker "Parser" "finds links" @1,1
q -> f {till=1}
f <-> w
f -> p
p -> s "text" 
p -> q "links" {from=l to=b till=3}
step "One line for each host, and a clock. Nobody is asked twice at once."
r: queue "Frontier" "a line for each host" @0,0
r -> f "who has rested?"
step "Each fetch needs an IP address and the rules of the house. Both are asked again and again, so remember them."
c: cache "Names and rules" "DNS, robots.txt" @1,-1
f <-> c
step "19,000 links a second, and most are old. Ask the memory before the frontier."
b: cache "Seen?" "addresses, texts" @0,1
p -> b "links"
b -> r "only new ones"
step "Several machines, split by host. All that concerns one host stays on one machine: its line, its clock, its rules."
o*3: worker "Other crawlers" "own other hosts" @1,2
p ~> o "links to\ntheir hosts" 
```

The third box looks harmless. In Mercator, asking for names took **87%** of the time of each worker, until its makers wrote their own resolver. Every new host costs a question to the [name system](@dns), and there are millions of hosts.

Splitting **by host** is the decision that keeps the rest simple. Two machines never need to agree on when a site may be visited, because only one of them ever visits it. The price is that sizes differ: one machine gets a giant site. Politeness helps again, because even a giant gets only one visit at a time.

::: trade Which page next?
- In the order found, breadth first | simple, and pages near the start are often the better ones | a trap stands in line like everyone else | a first crawl
- By importance: many links from good hosts | the best pages first, if the money runs out | you must calculate and update a score | a search engine
- By change: how often was it different last time? | fresh news | needs a history of each page | the second round and all later ones
:::

::: bhola "Yesterday's news is no news"
"Our search does not know about the fire at the market! It was in every newspaper an hour ago." How do you get news within five minutes, without crawling a billion pages in five minutes?
---
Very few pages change every five minutes, and those are known: the front pages and feeds of news sites. Take 10,000 of them. Once in five minutes is 33 fetches a second, a tenth of what we do already. They get their own quick line. Ask with `If-None-Match` or `If-Modified-Since`: when nothing is new, the site answers 304, a few hundred bytes. For all others, learn. Page changed since the last visit? Halve the time to the next one. Did not change? Double it, with a floor and a ceiling. And where a site offers a feed or a **sitemap**, a list of its pages with the date of the last change, read it. It is cheaper for both sides than looking everywhere.
:::

## What they may ask next | defend | death, scripts, and links into your own house

::: ask A machine dies. What is lost?
The pages are in the store. The frontier and the memory of seen addresses must survive too, so they lie on disk: lines are written at the end and read from the front, which disks like, with only the ends of each line in memory. Save a checkpoint every few minutes. After a crash, some minutes of pages are fetched twice, and the content test throws them away. Being exact here would cost more than it saves.
:::

::: ask Many pages are empty without JavaScript. And now?
Then a real browser has to open them, and that needs far more processor time and memory than reading HTML. So do it in a second line, only for hosts where the plain text came out nearly empty and that matter to you. It also asks the site for many more files, so its pause must be longer.
:::

::: ask Can a page attack your crawler?
Yes. It fetches whatever it is told to, from *inside* your network. A link to `http://10.0.0.5/admin` or to the address where the cloud gives out machine credentials would be followed politely. This is called server-side request forgery. Look up the name, refuse private addresses, and connect to exactly the address that you have checked. Do it again after each redirect. Limit size and time too, since a page may send bytes for ever. More in [threats](@threats).
:::

::: draw Two machines, one link
Machine 1 owns `bakery.example`, machine 2 owns `news.example`. A page of the bakery links to one of its own pages and to a story at the news site. Draw who does what, until both are fetched. Where is it checked that a page was seen before?
---
```seq alt="Machine 1 fetches a bakery page and finds two links. Its own link goes into its own memory and frontier. The news link is sent to machine 2, which checks its memory, waits until the news site has rested, checks robots, and fetches."
actors: b "bakery" ext, m1 "Machine 1" worker, m2 "Machine 2" worker, n "news" ext
m1 -> b: GET /
b --> m1: page with two links
m1 -> m1: /cake: mine, new, into the line
m1 ->> m2: news.example/fire
m2 -> m2: seen? no. Allowed? yes. Into the line
... both hosts rest
m1 -> b: GET /cake
m2 -> n: GET /fire
n --> m2: the story
```
Always on the machine that **owns the host of the link**. If machine 1 checked, two machines could each find the same new link and both be sure that it was new. In practice links are sent in bundles, not one by one.
:::

::: quiz You have 400 workers, but only 12 pages a second arrive. Networks and machines are idle. What is the likely reason?
- [ ] The disk cannot write the pages quickly enough
- [x] The frontier holds addresses of too few hosts, and all of them are resting
- [ ] The Bloom filter gives too many wrong answers
---
The speed of a polite crawler is the number of rested hosts, not the number of workers. If a few giant sites fill the frontier, everybody waits for the same few clocks. Look for more hosts: other starting points, and a budget so that one site cannot fill all the lines.
:::

---
title: "Design suggestions while you type"
key: Typeahead
lead: "You type three letters and the box already knows the rest. For each letter a question goes out and an answer comes back before your finger finds the next key. The trick is to have nearly all answers ready before anybody asks."
hook: "Sticky does not search when you say \"bir\". It opens the drawer with this name, and the best answers lie on top. Somebody sorted them last night."
links: "search-index: finds documents by words, while this finds words by their beginnings; caching: short beginnings are the best thing one can cache; streams: how the counts stay fresh; sketches: counting millions of searches in little memory; interpreter: the other lesson in which a tree does the reading; d-crawler: where the pages behind the words come from"
terms: "trie = a tree in which each step down is one more letter, so all words with the same beginning share a path, also called prefix tree; top-k = the k best entries and nothing else; debounce = wait for a short pause in the typing before asking; decay = old counts lose weight with time; half-life = the time after which a count weighs half"
docs: "The life of a typeahead query, Facebook 2010 | https://engineering.fb.com/2010/05/17/web/the-life-of-a-typeahead-query/; Fast Data in the Era of Big Data, Twitter 2012 | https://arxiv.org/pdf/1210.7350; You complete me, Elastic 2013 | https://www.elastic.co/blog/you-complete-me"
---
```scene alt="A large search box shows the letters b i r. Below it hang three drawers named bi, bir and bis. Sticky pulls the drawer bir open, and on top lies the word biryani."
const g=night({moon:0}); box(150,30,250,42,'bir|',{fill:'paper',size:22}); ['bi','bir','bis'].forEach((t,i)=>{ const o=i===1; box(170-(o?24:0),90+i*40,o?150:126,34,t,{fill:o?'y':'steel',size:17}); }); box(306,122,140,34,'1. biryani',{fill:'g',size:17}); arrow([376,120],[376,76],{c:'g'}); sticky(78,g,{look:'r',mood:'proud',fast:1}); juhi(446,g,{look:'l',mood:'happy',k:.62});
```

::: why
Between two letters a quick typist needs perhaps 150 ms. An answer that comes later belongs to a question that no longer stands in the box. So here late is not slow, it is **useless**.

In this time you cannot search, count and sort millions of entries. But you need not. The questions are few and known in advance: they are the beginnings of things that people search for. So turn the work round. Compute the answer to every likely beginning *before*, and at the moment of typing do nothing but look it up.
:::

::: talk
juhi: `WHERE text LIKE 'bir%' ORDER BY searches DESC LIMIT 8`. Done.
ledger calm: Two hundred thousand rows begin with "bir". I sort them. Gladly.
gadbad grin: And for "b" it is twelve million.
juhi shock: And "b" is what everybody types first.
:::

## Ask before you draw | ask | which texts, how fresh, who is in the box

The product is **Khojo** (*search!* in Hindi), a web search.

| Question | Answer | What follows |
| --- | --- | --- |
| What do we suggest? | searches that many people have made | we need counts, not documents |
| How many searches? | 500 million a day | about four questions for each search |
| How fast? | 100 ms from the key to the screen | one trip, one look-up |
| How fresh? | big news within ten minutes | the night's work is not enough |
| The same for everybody? | mostly, plus my own last searches | the shared part can be cached |
| What must never appear? | insults, private data | a filter, and a rule about numbers |

The 100 ms are old wisdom. When Facebook described its box in 2010, it said that beyond this time the box begins to stutter, and that good answers cannot make up for it.

## Do the sums | count | 70,000 questions a second, answers from memory

```py run
DAY = 86_400
asks = 500_000_000 * 4
print(f"questions    {asks / DAY * 3:8,.0f} a second at the peak")
texts, starts, k = 10_000_000, 6, 8
nodes = texts * starts  # new beginnings for each text (assumed)
print(f"texts        {texts * 40 / 1e9:8.1f} GB, 40 bytes each")
print(f"ready lists  {nodes * k * 4 / 1e9:8.1f} GB, 8 numbers each")
print(f"tree itself  {nodes * 12 / 1e9:8.1f} GB, 12 bytes for a node")
short = sum(26**n for n in (1, 2, 3))
print(f"beginnings   {short:8,} with up to three letters")
```

It fits into the memory of **one** ordinary machine. So we do not split it, we *copy* it: every server has everything, and more servers mean more answers a second. And look at the last line. All beginnings with up to three letters are 18,278. With a kilobyte for each answer that is 18 MB, and a large share of all questions is among them.

```time unit=ms max=110 alt="From the key to the screen: a pause of 30 milliseconds, 20 on the way, 2 for the look-up, 20 back, 16 to draw. Together 88 milliseconds, within the limit of 100."
"Phone waits" 0..30 "still typing?" y
"To the edge" 30..50 "" b
"Look up" 50..52 "" g
"Back" 52..72 "" b
"Draw" 72..88 "" n
at 100 "too late" 
```

(A plan with assumed times.) The look-up is the smallest bar. The network is the largest cost, so the most valuable thing you can do is to answer **near** the person.

## The answers are ready | trie, top-k | walk down the letters, take the list that lies there

```tree alt="A tree of letters. From the root to b, then i, then r and s. Each node carries a ready list: at bi biryani, birthday, bicycle; at bir biryani, birthday, bird; at bis biscuit, bistro."
(start)
  b: biryani, bank, birthday
    ba: bank, banana
    bi: biryani, birthday, bicycle {y}
      bir: biryani, birthday, bird {y}
      bis: biscuit, bistro
```

```py run hl="if len(node.best) < K"
from dataclasses import dataclass, field

K = 3


@dataclass
class Node:
    next: dict[str, "Node"] = field(default_factory=dict)
    best: list[str] = field(default_factory=list)


def build(counts: dict[str, int]) -> Node:
    root = Node()
    for text in sorted(counts, key=lambda t: -counts[t]):
        node = root
        for letter in text:
            node = node.next.setdefault(letter, Node())
            if len(node.best) < K:
                node.best.append(text)  # best first, so no sorting
    return root


def suggest(root: Node, typed: str) -> list[str]:
    node = root
    for letter in typed:
        if letter not in node.next:
            return []
        node = node.next[letter]
    return node.best


counts = {
    "biryani": 910, "birthday cake": 640, "bank": 800, "bird": 120,
    "bicycle": 300, "biscuit": 210, "bistro": 40, "bus": 520,
}  # fmt: skip
tree = build(counts)
for typed in ("b", "bi", "bir", "bix"):
    print(f"{typed:4}", suggest(tree, typed))
```

The work for an answer depends only on the number of letters typed. It does not matter whether there are a thousand texts or ten million. That is the whole idea, and it has a price: memory for lists at every node, and **changing** is hard. If "bird" becomes less popular, the lists above it need the *next best* text, and nobody has written that down. So nobody changes the tree. It is built, used, and replaced by a new one.

::: trade How do you find the best for a beginning?
- Tree with a ready list at each node | a few steps, always the same | the most memory, must be rebuilt | very many questions, the same for all
- Sorted list of texts, search the range | small, and the database can do it | short beginnings have huge ranges to sort | some thousand texts, inside one shop
- A search engine's completion field | built while indexing, small in memory | its own rules for matching, one more system | you run such an engine already
:::

The third row is the way of Elasticsearch: a compressed form of such a tree, in which common *endings* are shared as well. In its first test in 2013, on 2.1 million titles, an answer took 0.72 ms, and an ordinary prefix query 4.41 ms.

## Let it grow | boxes | one query, a tree, copies near people, then freshness

```arch gx=72 alt="The design grows in five steps: a database query, then servers with a tree in memory, then an edge cache and the phone's own cache, then a nightly build from the search log, then a fast lane for the last minutes."
step "The database sorts for each letter. Good for a shop with a thousand dishes. Index the text, and stop reading here if that is you."
u: client "Phone" @0,1
d: db "Texts and\ncounts" @3,1 {till=1}
u -> d "begins with bir" {till=1}
step "Servers hold the tree in memory. Every one has all of it, so any of them can answer."
s*3: app "Suggest" "tree in memory" @2,1
u -> s {till=2}
step "Answers for short beginnings are the same for everybody. Keep them at the edge, and those already seen on the phone."
e: cdn "Edge" "short ones,\n10 minutes" @1,1
u -> e
e -> s "the rest"
step "Every night the log of searches is counted, filtered and built into a new tree: one file, loaded by all servers, then swapped."
l: log "Searches" @0,2.4
b: cron "Night build" "count, filter" @1.5,2.4
f: blob "Tree files" "version 412" @3,2.4
l -> b
b -> f
f ~> s {from=t to=r}
step "And a small fast lane: what has risen in the last minutes? A tiny second tree, renewed every minute, merged in when answering."
h: worker "Rising now" "last hour" @1.5,3.5
l ~> h {from=b to=l}
h ~> s "every minute" {from=r to=b fo=20}
```

The new tree is a file that never changes, with a number. A server loads version 412 beside 411, tries some known questions on it, then changes one pointer. If 412 is bad, it goes back to 411 at once. This is the calmest way to change data that I know: **build aside, check, swap**.

::: predict The person types "bir" and then quickly "y". The answer for "bir" takes 90 ms, the one for "biry" only 25 ms. What does a simple program show in the end, and how do you prevent it?
---
```seq still alt="The phone asks for bir, then for biry. The answer for biry comes first and is shown. Then the late answer for bir arrives and replaces it, although the box says biry."
actors: p "Phone" client, s "Suggest" app
p ->> s: bir
p ->> s: biry
s --> p: biryani, biryani recipe
note p: right
s --> p: biryani, birthday, bird
note p: wrong: the box says "biry"
```
The old answer comes last and wins. So each answer carries its question, and the phone shows it only if the question still stands in the box. Or it cancels the old request as soon as the new one leaves. Do it on the phone: the network never promises an order between two requests.
:::

## Yesterday and now | decay | old counts fade, news comes in by a side door

What does "popular" mean? If you count all searches since the beginning, last year's film wins for ever. So counts **decay**: each search adds 1, and all points lose half their weight in each *half-life*.

```chart x="days ago" y="weight of one search" max=1 xmax=30 alt="Two falling curves. With a half-life of 7 days a search from two weeks ago still weighs a quarter. With a half-life of 1 day it weighs almost nothing after five days." h=230
fn g 0..30: 0.5**(x/7) "half-life 7 days"
fn r 0..30: 0.5**(x/1) "half-life 1 day"
```

You need not touch all counts every day. Store the points and the time of the last change, and compute the fading when you add: `points * 0.5 ** (days / 7) + 1`. (The same trick as in the [token bucket](@rate-limiting).)

A long half-life is calm, a short one is quick, and you want both. How quickly do people change? Twitter counted in 2012: of the 1,000 most frequent search words of one hour, 17% were no longer on the list in the next hour. Its goal for suggestions of related searches was ten minutes after a big event. Its first system counted in nightly style on Hadoop, and could not reach that, because the logs alone arrived hours late. The second kept all counts in memory, wrote the result to files every five minutes, and light front servers looked for new files every minute. It also ran the same program over months of data, with slow decay, and mixed the two.

::: gadbad The insult
Two hundred people agree in a forum to search for "minister x is a thief", five hundred times each. That is 100,000 searches in an hour. At lunch the whole country sees it as the first suggestion for "minister". What was wrong in the counting, and what else can a suggestion give away?
---
- **Count people, not searches.** 200 people are 200, however busy. One point for each person and day.
- **A minimum**: a text needs, say, 1,000 *different* people before it may appear at all. This rule protects against the second danger as well: somebody types their own name with an illness or a card number. What only a few have typed must never be shown to others. Suggestions are a way to read what strangers search for.
- **Compare**: ten times more than usual *and* only from new accounts or one network? Hold it back until a human has looked.
- **A block list at the moment of answering**, not in the build. Taking something out must work within a minute, and not tomorrow night. With copies at the edge for ten minutes, you must also be able to [purge](@cdn).

A suggestion looks as if *you* had said it. That is why this harmless little box is one of the most delicate parts of a search page.
:::

::: bhola My own words first
"I search for *biryani spice wholesale* every week. It should know that! And my nephew, on his phone, should not see it." How, without ten million trees?
---
Leave the shared answer shared. The person's own last searches, perhaps 100, lie on the **phone**. The phone finds the fitting ones itself, without any network, and puts them above the shared answer. It appears before the server has answered, and nothing private lands in a shared cache. Facebook did the same in 2010 with friends: they were loaded into the browser as soon as somebody touched the box. If the list must follow a person to other devices, it is synchronised as data, not computed in the suggest servers.
:::

## What they may ask next | defend | typing errors, too large, other scripts

::: ask What about "biriyani"?
Two ways. Cheap: people correct themselves. "biriyani", no click, then "biryani" with a click, thousands of times: note the pair in the nightly build, and let the wrong beginning point to the right text. Dear: while walking down the tree, allow one wrong letter, which opens many paths at once. Do the second only if the exact walk finds fewer than eight, and only from the fourth letter on.
:::

::: ask And if the tree does not fit into one machine?
Split it by the beginning: "a" to "bi" here, "bj" to "ch" there, cut so that the parts are equally *busy*, not equally large. One question then needs one machine. If you split by hash of the text, every question would have to ask [all parts and wait for the slowest](@latency). But first ask whether you need all texts. The ones that were searched twice in a year help nobody.
:::

::: ask Many people write Hindi with Latin letters. What do you do?
Store each text under several beginnings: बिरयानी, "biryani" and "biriyani" all lead to the same entry, which is shown in the script that the person uses. The tree does not care what a letter is, as long as you cut the text into the same units when building and when asking. In Hindi one visible sign can consist of several characters, so cut at whole signs.
:::

::: draw Follow the letter b
Take paper. Draw all places where the answer for "b" could come from, in the order in which they are asked, for a person who opened the app a minute ago and searched for "bank" yesterday. Mark which part of the answer is the same for everybody.
---
```flow gx=60 alt="A letter is typed. The phone looks at its own past searches and shows bank at once. Then: was this beginning asked in this session? If yes, take it from the phone's cache. If no, ask the edge. If the edge has it, answer. If not, the suggest server looks into the tree. Then the phone puts its own on top and draws."
a: start "b" @0,0
b: step "Own searches" "bank: show it\nat once" @1,0
c: ask "Seen in this\nsession?" @2,0
d: ask "At the\nedge?" @3,0
e: step "Suggest" "tree, plus\nrising now" @4,0
f: ok "Mix, draw" "own first,\nthen shared" @2,1.6
a -> b
b -> c
c -> d "no"
d -> e "no"
c -> f "yes"
d -> f "yes" {from=b to=r}
e -> f {from=b to=r}
```
Everything from the edge and from the tree is the same for all. Only the first box is private, and it never leaves the phone. For "b" the suggest servers will hardly ever be asked: the edge has it.
:::

::: quiz Why is the tree not changed at once with every search?
- [ ] A tree in memory cannot be changed
- [ ] The log would become too long
- [x] When a text falls, its lists need the next best one, which is not stored there, and one search changes nearly nothing anyway
---
Rising is cheap, falling is dear. A build from all counts gets both right. The small second tree brings what is truly new, and the slow large one can stay as it is until tonight.
:::

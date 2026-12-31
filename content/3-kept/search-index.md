---
title: "Search: from words to pages, not from pages to words"
key: Search index
lead: "People type half a word, in any order, and expect the best answer first. For that you turn the data around: for each word, a list of where it stands. That is an inverted index."
hook: "Reading 400 recipes to find the ones with paneer takes all evening. The last page of the cookbook takes a second: paneer, pages 12, 40 and 88."
links: "indexes: a B-tree finds whole values, this finds the words inside; lsm-trees: a search engine keeps its data in the same way, as sealed files that are merged; outbox: how changes get to the search engine without being lost; vector-search: finding by meaning, when no word matches; d-typeahead: suggestions while people are still typing"
terms: "inverted index = for each word, the list of documents that contain it; posting list = that list for one word; token = one piece of text after cutting and cleaning; analyser = the steps that turn a text into tokens; BM25 = the usual formula for how well a document fits a question; relevance = how well an answer fits what the person meant; shard = one part of an index, on one machine"
docs: "BM25Similarity, Apache Lucene | https://lucene.apache.org/core/10_4_0/core/org/apache/lucene/search/similarities/BM25Similarity.html; Near real-time search, Elastic documentation | https://www.elastic.co/docs/manage-data/data-store/near-real-time-search; Clusters, nodes and shards, Elasticsearch | https://www.elastic.co/guide/en/elasticsearch/reference/current/nodes-shards.html; Syncing Postgres to Elasticsearch, GoCardless Engineering | https://www.gocardless.com/blog/syncing-postgres-to-elasticsearch-lessons-learned/"
---
```scene alt="On the left, Bhola sinks behind a tall pile of cookbooks. On the right, Juhi points at one open page that says dosa 3, 7 and paneer 12, 40, 88."
const g=night({moon:250}); bhola(70,g,{look:'r',mood:'sad',pose:'shrug',say:'Page 1...'}); for(let i=0;i<7;i++) box(130+(i%2)*5,g-20-i*19,86,18,'',{fill:['b','o','g','v','y','r','m'][i],r:3}); box(262,62,112,104,'dosa: 3, 7\nidli: 9\npaneer:\n12, 40, 88',{fill:'paper',size:15.5}); juhi(425,g,{look:'l',mood:'happy',pose:'point'});
```

::: why
Data is written in the direction *document to words*: dish 12 has the words "paneer butter masala". The question comes from the other side: *which documents have the word paneer?* In the order of writing, you can only answer by reading everything.

So you turn it round once, while writing, and keep it sorted by **word**. Then a question with three words is three short lists, and the answer is what they have in common. The second problem has nothing to do with speed: there are 900 answers and the screen shows ten. Somebody must decide which are *best*.
:::

::: talk
bhola: I typed "panner dosas". It says: nothing found!
ledger calm: There is no "panner dosas". I looked very carefully.
juhi: You are both right. That is the problem.
:::

## Turn it round | inverted index | for each word, a sorted list of documents

```cells alt="Three dishes as they are stored. Dish 7 has the words masala and dosa, dish 12 paneer, butter and masala, dish 40 paneer and dosa."
dish 7 | masala | dosa | _
dish 12 | paneer | butter | masala
dish 40 | paneer | dosa | _
```

```cells alt="The inverted index, sorted by word. Butter is in 12, dosa in 7 and 40, masala in 7 and 12, paneer in 12 and 40."
butter | 12 | _
dosa | 7 | 40 {g}
masala | 7 | 12
paneer | 12 | 40 {g}
> "paneer dosa": walk along both lists at once and keep what is in both: 40
```

The words are sorted, so finding one is quick, and so is finding all that *begin* with `pan`. The list for a word is a **posting list**. It is sorted by document number, and two sorted lists are compared by walking along both once. Words that *end* with something are as bad as in [a B-tree](@indexes): the order does not help.

## Which words | analyser | cut, clean and shorten: the text and the question alike

What is a word? The **analyser** decides. The same steps are used for the text when it is stored and for the question when it is asked, or they will never meet.

```flow alt="The text Fresh Masala Dosas! is cut into words, made small, freed of stop words, and shortened to its stem." gy=26
a: io "\"The FRESH Masala-Dosas!\"" @0,0
b: step "Cut" "The, FRESH, Masala, Dosas" @0,1
c: step "Clean" "the, fresh, masala, dosas" @0,2
d: step "Drop what says nothing" "fresh, masala, dosas" @0,3
e: step "Shorten to the stem" "fresh, masala, dosa" @0,4
f: ok "Into the index" @0,5
a -> b
b -> c
c -> d
d -> e
e -> f
```

PostgreSQL has this inside. Let us ask it, and then break it:

```sql run
SELECT to_tsvector('english', 'The FRESH Masala-Dosas!') AS stored;
SELECT to_tsquery('english', 'dosas') AS asked;

CREATE TABLE dishes (id int, name text);
INSERT INTO dishes VALUES
  (7, 'Masala dosa'), (12, 'Paneer butter masala'), (40, 'Paneer dosa');
CREATE INDEX words ON dishes
  USING gin (to_tsvector('english', name));

SELECT id, name FROM dishes
WHERE to_tsvector('english', name) @@
      websearch_to_tsquery('english', 'dosas paneer');

SELECT id, name FROM dishes
WHERE to_tsvector('english', name) @@
      websearch_to_tsquery('english', 'panner');
```

The numbers are places in the text, for questions such as "these two words side by side". (PostgreSQL also keeps *masala-dosa* as a whole. Each analyser has such habits, so look at what yours does.) *Dosas* finds *dosa*, in any order. But *panner* finds nothing: a typing mistake is a different word. Search engines help with **fuzzy** search (allow one or two wrong letters), with **synonyms** (*brinjal, aubergine, eggplant*), and with a list of names that must not be shortened.

## Which is best | BM25 | rare words count more, repeating counts less, short texts win

The usual formula is **BM25**. It is built from three thoughts that you could have had yourself:

1. **A rare word says more.** Everybody has *masala*. If you ask for *masala avocado*, the avocado decides.
2. **Twice is better than once, but not twice as good.** The tenth *paneer* in a text adds next to nothing.
3. **In a short text a word weighs more.** *Paneer dosa* is more about paneer than a menu of three pages that mentions it once.

```py run hl="rare = || often = f *"
from collections import Counter
from math import log

dishes = {
    7: "masala dosa",
    12: "paneer butter masala",
    40: "paneer dosa",
    51: "masala papad masala chaat masala peanuts extra masala",
    60: "avocado masala toast with a little butter and lemon",
}
K1, B = 1.2, 0.75  # the defaults of Lucene
words = {n: Counter(text.split()) for n, text in dishes.items()}
average = sum(c.total() for c in words.values()) / len(words)


def score(question: str, n: int) -> float:
    total = 0.0
    for word in question.split():
        having = sum(1 for c in words.values() if word in c)
        rare = log(1 + (len(words) - having + 0.5) / (having + 0.5))
        f, long = words[n][word], words[n].total() / average
        often = f * (K1 + 1) / (f + K1 * (1 - B + B * long))
        total += rare * often
    return total


for question in ("masala avocado", "paneer"):
    ranked = sorted(dishes, key=lambda n: -score(question, n))
    print(question)
    for n in ranked[:3]:
        print(f"   {score(question, n):.2f}  {dishes[n]}")
```

The numbers mean nothing by themselves, only their order counts. Dish 51 says *masala* four times and still loses to the one that has the avocado. Here is thought number two as a curve:

```chart x="how often the word is in the text" y="what it adds, times the rarity" max=2.4 h=230 alt="A curve that rises quickly to 1 at one occurrence and then flattens towards 2.2. A straight line for comparison leaves the picture."
fn g 0..12: x*2.2/(x+1.2) "BM25"
fn r 0..2.4: x "if each one counted fully"
```

And then comes your business: is the kitchen open, how far away is it, how many stars? In a real shop such facts are often multiplied into the score. BM25 knows words. It does not know that people are hungry *now*.

::: predict Bhola writes "paneer paneer paneer paneer paneer paneer" into the name of his salad, to be first. Does it work?
---
A little, and less than he hopes. Six times *paneer* counts 6 × 2.2 / (6 + 1.2) = 1.8 instead of 1.0 (in a text of average length), and the longer name takes part of that away again. The flat curve is there for people like Bhola. What helps more: count clicks and orders, and let a dish that nobody chooses sink.
:::

## Many machines | shards | ask all of them, merge the best ten

One index grows too large for one machine, so it is cut into **shards**. Each one is a complete small index over a *part of the documents*. No machine has the whole list for *paneer*. So a question must go to **all** shards, and each answers with its own best ten.

```arch alt="A question goes from the coordinator to three shards. Each one returns its best ten, and the coordinator merges them to the best ten of all."
u: client "paneer dosa" @0,1
c: app "Coordinator" "merges 3 × 10" @1,1
s1: search "Shard 1" "dishes 1, 4, 7 ..." @2,0
s2: search "Shard 2" "dishes 2, 5, 8 ..." @2,1
s3: search "Shard 3" "dishes 3, 6, 9 ..." @2,2
u -> c
c <-> s1 "best 10"
c <-> s2 "best 10"
c <-> s3 "best 10"
```

This has three consequences. The answer is as slow as the **slowest** shard. More shards make each question more work, so "one hundred to be safe" is a mistake. And page 500 is dear: to show answers 5,000 to 5,010, *every* shard must send its best 5,010. That is why search pages end, or go on from the last answer you saw. In Elasticsearch the number of primary shards is fixed when the index is made. More **copies** of each shard, which help with reading, can be added at any time.

::: deep Why is a new dish not found at once?
Inside a shard, documents are collected in memory and then written as a small sealed index, a **segment**. Only a finished segment can be searched. Elasticsearch does this about once a second, as long as somebody is searching. Segments never change: a deleted document is only marked, and an update is a delete and a new document. In the background small segments are merged. You know this from [LSM trees](@lsm-trees), and for the same reasons.
:::

## Two stores, one truth | in step | the database decides, the index follows and can be rebuilt

The search engine is a copy. The truth about a dish is in Ledger. How does a change get across?

::: trade How does the index hear of a change?
- The service writes to both | quick to build | a crash between the two leaves them different for ever | never, if it matters
- A job at night copies everything | heals every mistake | up to a day old | small data, and always as a safety net
- [An outbox](@outbox), or reading the log of the database | nothing is lost, seconds behind | one more thing to run and to watch | the usual choice
- Search inside the database | nothing to keep in step at all | fewer tricks with words and ranking, and it shares the machine | a good first year
:::

::: gadbad The slower message
Bhola sets the price of the dosa to 100, and a second later to 90. Two messages travel to the search engine, by two workers. Gadbad holds the first one back for a moment. What does the search show, and how long?
---
```seq still alt="Worker 2 writes price 90 with version 8. Then worker 1 comes late with price 100 and version 7. The search engine refuses it because 7 is smaller than 8."
actors: a "Worker 1" worker, b "Worker 2" worker, s "Search" search
b -> s: price 90, version 8
s --> b: stored
note a: Gadbad lets go
a -> s: price 100, version 7
s --> a: refused, I have 8
```
Without the last line it would show 100, until somebody touches the dosa again. So every message carries a **version** that only grows, and the search engine refuses older ones. GoCardless describes exactly this problem between Postgres and Elasticsearch: they use Postgres transaction ids as version numbers, and as a net below they copy recently changed rows again from time to time.

A second good habit: let the message say only *"dish 7 has changed"*, and let the worker read the newest state from Ledger. And for the last step, ordering, always take the price from Ledger and never from the search result.
:::

::: bhola Also in Hindi
"Half of my customers type *paneer*, the others पनीर. And some *panir*! They all mean my paneer." What do you change?
---
The analyser, not the search. Give each dish an additional field with its other spellings, or a list of synonyms, so that all three end as the same token. Now the catch: the old dishes are in the index with the *old* analysis. You must build the index **again**, from Ledger, next to the running one, and then switch over in one step (Elasticsearch calls such a switchable name an *alias*). If you cannot rebuild your index in an afternoon, it has secretly become the truth. Try it before you need it.
:::

::: draw The life of a new dish
Bhola adds "Paneer tikka roll". Draw every box from his click to a customer finding it, and write on each arrow whether somebody waits for it. How old can the result be?
---
```arch alt="Bhola saves the dish in the database, together with a line in the outbox. A worker reads the outbox and updates the search engine. A customer asks the search service, which asks the search engine." gy=50
k: person "Bhola" @0,0
a: app "Menu service" @1,0
d: db "Ledger" "dish + outbox line,\none transaction" @2,0
w: worker "Indexer" "fills the index" @3,0
s: search "Search engine" @3,1
q: app "Search service" @2,1
c: client "Customer" @1,1
k -> a "waits"
a -> d "waits"
d ~> w "nobody waits"
w ~> s
q -> s "waits"
c -> q "waits"
```
A second for the worker, up to a second for the next refresh: about two seconds in good times. If the worker stops, it grows without any error on the screen. So measure the *age of the oldest line in the outbox*, and ring a bell when it passes a minute.
:::

::: quiz A search over 20 shards takes 15 ms on most shards. One shard has a bad disk and takes 400 ms. How long does the customer wait?
- [ ] About 35 ms, the average
- [ ] 15 ms, because most of them are quick
- [x] About 400 ms
---
The best ten of all are known only when every shard has answered. Systems with many shards therefore set a time limit and show what they have, or ask a copy of the slow shard as well.
:::

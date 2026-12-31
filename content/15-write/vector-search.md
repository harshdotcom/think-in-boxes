---
title: "Vector search: near means similar"
key: Vector search
lead: "Turn every text into a point, so that texts with a similar meaning lie close together. Then a search is the question who my nearest neighbours are, and the hard part is to answer it without asking everybody."
hook: "On this map, near means similar. Juhi puts her question down as a pin and looks only at the houses around it."
links: "geo-index: the same question on a map with two directions, not a thousand; sketches: another trade of a little truth for a lot of speed; rag: the search by meaning is one half of it; indexes: how an index is chosen for exact questions; two-stage: find roughly, then look closely"
terms: "vector = a list of numbers, here the coordinates of a text; cosine similarity = how much two vectors point in the same direction, 1 is the same; approximate nearest neighbour (ANN) search = finding most of the nearest points quickly, not all of them surely; recall@k = the share of the true k nearest that the search returned; HNSW = an index of roads between neighbours, in layers; IVF = an index that sorts points into districts and searches only the nearest districts; product quantisation (PQ) = storing a vector as a short code, a byte for each small piece"
docs: "HNSW, 2016 | https://arxiv.org/abs/1603.09320; The Faiss library, 2024 | https://arxiv.org/pdf/2401.08281; pgvector for PostgreSQL | https://github.com/pgvector/pgvector"
---
```scene alt="A map with three groups of dots: food, delivery and money. Juhi stands beside it and has put a yellow pin into the group delivery. A yellow circle surrounds the pin and its four nearest dots."
const g=fog(); box(20,18,330,196,'',{fill:'card',r:10}); const dots=(pts,f)=>pts.forEach(([x,y])=>circle(x,y,6.5,{fill:f})); dots([[60,60],[84,48],[72,84],[104,70],[94,96],[58,106]],'g'); dots([[210,130],[236,112],[250,146],[222,158],[196,168],[272,122]],'b'); dots([[270,48],[296,62],[316,44],[304,84]],'o'); text(84,132,'food',{size:15}); text(300,164,'delivery',{size:15}); text(290,108,'money',{size:15}); circle(231,137,36,{c:'y',w:3}); circle(231,134,8,{fill:'y'}); juhi(410,g,{look:'l',pose:'point',mood:'happy'}); arrow([380,122],[250,134],{c:'y',bend:.12});
```

::: why
A computer compares letters well and meanings not at all: "food came late" and "order arrived after an hour" have no word in common. An **embedding model** solves this by learning from very many texts where to *place* a text, in a space with hundreds or thousands of directions, so that similar texts land close together. Comparing meanings then becomes measuring distances, and that a computer does fast.

But a new problem appears. The [B-tree](@indexes) of your database sorts along one line. In a thousand directions there is no line, and no order in which to sort. So we either measure the distance to everybody, or we accept a clever guess.
:::

## Meaning as a place | embedding | similar texts point in the same direction

What comes out of the embedding model is a list of numbers, for example 1,024 of them. Nobody can say what number 317 stands for. Only the comparison means something. The usual one is **cosine similarity**: do the two arrows point in the same direction? If all vectors are scaled to length 1, that is one multiplication for each number, added up.

```py run as=near hl="return sum"
from math import sqrt
from operator import mul

Vector = list[float]


def unit(v: Vector) -> Vector:
    length = sqrt(sum(x * x for x in v))
    return [x / length for x in v]


def similar(a: Vector, b: Vector) -> float:
    return sum(map(mul, a, b))  # both have length 1


# three made-up directions: about food, about time, about money
texts = {
    "my order is late": unit([0.3, 0.9, 0.1]),
    "where is my rider?": unit([0.1, 0.8, 0.1]),
    "I want my money back": unit([0.1, 0.3, 0.9]),
    "the dal was cold": unit([0.9, 0.4, 0.1]),
}
question = unit([0.2, 0.9, 0.2])  # "it has not arrived yet"
for text in sorted(texts, key=lambda t: -similar(texts[t], question)):
    print(f"{similar(texts[text], question):.3f}  {text}")
```

Two rules follow. All vectors in one index must come from the **same model and version**, since another model draws another map. Changing the model means embedding everything again. And near means *similar in the eyes of this model*. "Refund possible" and "refund not possible" may lie very close.

## Ask everybody | exact | always right, and fine for longer than you think

The simplest search measures the distance to every point and keeps the best ten. It is always right, needs no index, and a new row is there at once. What does it cost?

```py run
numbers, size = 1_024, 4  # an embedding, bytes for a number
for rows in (10_000, 1_000_000, 100_000_000):
    gigabytes = rows * numbers * size / 1e9
    ms = gigabytes / 50 * 1000  # assume memory moves 50 GB a second
    print(f"{rows:11,} rows  {gigabytes:7.2f} GB  {ms:8,.1f} ms a search")
```

The authors of **Faiss**, a well-known library from Meta, write in their paper that an index begins to pay from about 10,000 vectors, and that the first question should be whether you need one at all. Dabba's 300 help pages with ten pieces each make 3,000 rows. Measure them all, and go home early.

With a million rows and a hundred questions a second, it no longer works. Then we give up a little truth for a lot of speed. This is called **approximate nearest neighbour** search, and its honesty lies in one number: **recall@10**, how many of the true ten did we find?

## Roads between neighbours | HNSW | jump far on top, then walk closer below

The first famous idea connects each point with some of its neighbours, like houses with roads. To search, start somewhere, and always go to the neighbour that is nearest to the target, until no neighbour is nearer. To avoid a thousand small steps, there are layers above with few points and long roads: motorway, main road, lane.

```scene w=480 h=250 alt="Three layers one above the other. The top one has three points with long links, the middle one six, the bottom one twelve. A yellow path goes along the top, down, along the middle, down, and ends at the nearest point." cap="HNSW (hierarchical navigable small world). The yellow road is the search, the last dot is the answer."
const lay=(y,name)=>{path(`M70 ${y+26}H440L468 ${y-26}H98Z`,{c:'edge',w:2}); text(8,y+5,name,{size:14,c:'soft',anchor:'start'});}; lay(44,'top'); lay(120,'middle'); lay(196,'all');
const L=(a,b,c='soft',w=2)=>line(a[0],a[1],b[0],b[1],{c,w}); const t=[[130,44],[270,36],[400,50]], m=[[130,120],[200,108],[270,112],[330,130],[400,126],[225,136]], b=[[110,204],[130,190],[165,182],[200,184],[225,212],[270,188],[300,206],[330,206],[352,184],[372,206],[400,202],[430,186]];
[[0,1],[1,2]].forEach(([i,j])=>L(t[i],t[j])); [[0,1],[1,2],[2,3],[3,4],[1,5],[5,3]].forEach(([i,j])=>L(m[i],m[j])); [[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[6,7],[7,8],[7,9],[9,10],[10,11],[8,11],[3,5],[0,4]].forEach(([i,j])=>L(b[i],b[j]));
L(t[0],t[1],'y',4); line(270,36,270,112,{c:'y',w:3,dash:1}); L(m[2],m[3],'y',4); line(330,130,330,206,{c:'y',w:3,dash:1}); L(b[7],b[8],'y',4);
t.forEach(p=>circle(p[0],p[1],6,{fill:'v'})); m.forEach(p=>circle(p[0],p[1],6,{fill:'b'})); b.forEach(p=>circle(p[0],p[1],6,{fill:'g'})); circle(352,184,9,{fill:'y'}); circle(130,44,8,{fill:'y'});
```

Which points stand on the upper floors is decided by a dice throw, with chances that fall quickly from floor to floor, the same trick as in a skip list. The paper (2016) shows that the number of steps then grows roughly with the **logarithm** of the number of points. A search does not walk with one candidate but with a small list of them; in pgvector this list is called `ef_search`, and its default is 40. A longer list finds more and takes longer. That is the dial between speed and recall.

The price: the roads must lie in **memory** next to the vectors, building takes long, and every new row has to be connected before it can be found.

## Search only the near districts | IVF | sort into districts first, then open a few

The second idea is older. Divide the map into districts, each with a centre. Every point is written into the list of its nearest centre: an **inverted file**, IVF. A question is compared with the centres first, and then only with the points in the nearest few districts, the *probes*. Here it is complete, with invented points:

```py run after=near hl="closest = "
import random

rng = random.Random(4)
SIZE, ROWS, DISTRICTS = 16, 3_000, 50


def around(centre: Vector) -> Vector:
    return unit([x + rng.gauss(0, 0.28) for x in centre])


towns = [unit([rng.gauss(0, 1) for _ in range(SIZE)]) for _ in range(30)]
rows = [around(rng.choice(towns)) for _ in range(ROWS)]
centres = rng.sample(rows, DISTRICTS)  # k-means would place them better
lists: dict[int, list[int]] = {d: [] for d in range(DISTRICTS)}
for i, row in enumerate(rows):
    closest = max(range(DISTRICTS), key=lambda d: similar(centres[d], row))
    lists[closest].append(i)


def best(ids: list[int], q: Vector) -> set[int]:
    return set(sorted(ids, key=lambda i: -similar(rows[i], q))[:10])


questions = [around(rng.choice(towns)) for _ in range(40)]
truth = [best(list(range(ROWS)), q) for q in questions]
for probes in (1, 2, 4, 8, 16):
    hits = looked = 0
    for q, true in zip(questions, truth):
        near = sorted(lists, key=lambda d: -similar(centres[d], q))[:probes]
        ids = [i for d in near for i in lists[d]]
        looked += len(ids)
        hits += len(best(ids, q) & true)
    print(
        f"{probes:2} districts: {looked / 40 / ROWS:5.1%} of the rows"
        f" compared, recall@10 {hits / 400:.0%}"
    )
```

```chart x="share of rows compared, %" y="recall@10, %" xmax=36 max=100 h=220 alt="A curve rises steeply from 39 percent recall at 2.4 percent of the rows to 91 at 17 percent and then flattens to 98 at 33 percent." cap="The numbers from the run above. Every index of this kind has such a curve; you choose a point on it."
line b: 2.4,39 4.6,55 8.6,71 17.2,91 33.3,98 "districts opened: 1, 2, 4, 8, 16"
```

The last few percent are always the dear ones, because the nearest neighbour may live on the other side of the border.

::: sim nearest Find the neighbours
Put a question on the map and compare the ways: ask everybody, walk along the roads, open some districts. Turn the dial and watch how many points are compared and which neighbours are missed.
:::

## Short codes | PQ | a byte for each piece makes the map fit into memory

A hundred million vectors of 1,024 numbers are 410 GB. **Product quantisation** makes them small. Cut each vector into, say, 128 pieces of 8 numbers. For each place, look at many examples and choose 256 typical pieces. Then write down only the *number* of the most similar typical piece: one byte.

```cells alt="A vector of 1,024 numbers, 4,096 bytes, is cut into 128 pieces of 8 numbers. Each piece is replaced by one number between 0 and 255, so 128 bytes remain." cap="32 times smaller: 410 GB become 13 GB."
4,096 bytes | 8 numbers {b} | 8 numbers {b} | 8 numbers {b} | ... | 8 numbers {b}
128 bytes | 17 {y} | 203 {y} | 5 {y} | ... | 88 {y}
> 17 means: this piece looks most like example number 17
```

The question itself stays exact. Its distances to the 256 examples of each place are calculated once and written into a table, and then each comparison is 128 look-ups and a sum. What you pay is exactness: the codes give a rough order. So systems often fetch the best few hundred with the codes and then compare those again with the full vectors from the disk.

::: trade Which index?
- None, compare all | always right, a new row counts at once | time grows with every row | up to some ten thousand rows, or small groups after a filter
- HNSW | very fast at a high recall | much memory, slow to build | it fits into memory: the Faiss paper sees its place up to about a million vectors, and names building time as the limit from ten million
- IVF | smaller, quick to build | a border problem; the districts grow old when the data changes | many rows, loaded in large batches
- IVF with PQ | a hundred million on one machine | lower recall, so look again at the best | memory is the limit
:::

## With a filter, please | filters | a filter after the search can leave you with nothing

Real questions have conditions: *only open kitchens*, *only pages this rider may see*. With pgvector in PostgreSQL, that looks harmless:

```sql plain
SELECT id, text
FROM pieces
WHERE language = 'ta'
ORDER BY embedding <=> $1   -- cosine distance to the question
LIMIT 10;
```

::: gadbad Ten wanted, one came
The index has 500,000 pieces, 2% of them in Tamil. The query above comes back at once, with **one** row or none, although there are 10,000 Tamil pieces. What happened?
---
The index first brings its nearest candidates, 40 by default, and *then* the condition is checked. On average 2% of 40 are Tamil: 0.8 rows. The pgvector manual warns of exactly this. Nothing fails, there are only fewer answers, and in a RAG system the model politely says that it found nothing.

Ways out: let the search go on until enough rows are found (*iterative scan*, since version 0.8.0), keep a separate index for each language, or, if the filter leaves few rows, forget the index and compare **those** exactly. 10,000 rows are done in a blink.
:::

::: bhola One more database?
"A man from a vector database company wants to sell me a vector database. Do we need one?" Dabba has 60,000 pieces of text today.
---
Not today. 60,000 rows in the PostgreSQL you already have need no new backups, no new on-call list, and no [outbox](@outbox) between two stores: a piece and its vector change in one transaction. A store of its own begins to pay with many millions of vectors, when thousands of searches a second disturb the orders, or when filters and vectors together become slow. Write the number down at which you will look again.
:::

::: draw Dishes like this one
A customer taps "more like this" on a dish. Dabba has 2 million dishes in ten cities, and only open kitchens within 5 km count, about 3,000 dishes. Draw the path of the question. Where is the filter, and which index do you need?
---
```flow alt="The tap gives a dish and a place. First the geo filter and opening hours leave about 3,000 dishes. Then all 3,000 are compared exactly and the best ten are shown."
a: start "More like\nthis one" @0,0
b: step "Near and open:\n2,000,000 to 3,000" @1,0 {c=b}
c: step "Compare all 3,000\nexactly" @2,0 {c=y}
d: end "The best 10" @3,0
a -> b
b -> c
c -> d
```
The filter is so strong that it does the work, with the [index for places](@geo-index) you already have. After it, 3,000 comparisons are nothing. A vector index over all 2 million would mostly find dishes in other cities and throw them away. Ask which condition leaves the fewest rows, and let that one go first.
:::

::: quiz An index has recall@10 = 95%. What does that mean?
- [ ] 95% of the answers of the system are right
- [ ] Every search finds the best result with 95% certainty
- [x] On average 9.5 of the true ten nearest rows are among the ten returned
---
Recall compares the quick search with the exact one, nothing else. Whether "nearest" is also *useful* for the person who asked is another question, and it needs [its own test](@llm-evals).
:::

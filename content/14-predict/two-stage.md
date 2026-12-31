---
title: "Find roughly, then look closely"
key: Two stages
lead: "Nobody can judge two million things carefully in a tenth of a second. So systems that recommend, search or choose advertisements all have the same shape: a cheap wide net first, a careful judge for the few hundred that remain, and a last look at the list as a whole."
hook: "Nobody tastes two million dishes. A coarse sieve lets a few hundred through, and Maybe takes its time with those."
links: "estimates: the sum that forces the funnel; geo-index: often the strongest sieve of all; vector-search: how to find the nearest points without asking everybody; search-index: the same funnel for words; ml-metrics: recall for the net and NDCG for the judge; a-recommend: the whole thing for Dabba; fan-out: the nets run side by side"
terms: "candidate generation (retrieval) = the first stage, which quickly finds a few hundred possible items; ranking = the second stage, which gives each candidate a careful score; re-ranking = the last stage, which looks at the list as a whole; two-tower model = one network for the user and one for the item, compared only at the top by a dot product; embedding = a list of numbers that says where something lies on a map of similarity; cold start = a new user or item without any history; negative = an example of something the user did not choose"
docs: "Deep Neural Networks for YouTube Recommendations, 2016 | https://static.googleusercontent.com/media/research.google.com/en//pubs/archive/45530.pdf; Home feed lightweight scoring with two towers, Pinterest, 2021 | https://medium.com/pinterest-engineering/pinterest-home-feed-unified-lightweight-scoring-a-two-tower-approach-b3143ac70b55; Sampling-bias-corrected neural modeling, Google, 2019 | https://research.google/pubs/sampling-bias-corrected-neural-modeling-for-large-corpus-item-recommendations/"
---
```scene alt="A crowd of small lunch boxes falls towards a big funnel with a sieve. Below it stands a table with only three boxes, and Maybe looks at them closely. Juhi stands on the other side."
const g=fog(); for(let i=0;i<26;i++){ const x=58+(i%13)*17+(i>12?8:0), y=i>12?38:18; box(x,y,12,12,'',{fill:['y','o','g','b','v'][i*7%5],r:3}); } path('M46 62H294L200 128V156H140V128Z',{c:'ink',fill:'steel'}); line(76,82,264,82,{c:'dark',w:3,dash:1}); arrow([170,158],[170,178],{c:'y'}); table(110,g,120,{h:34}); dabba(134,g-37,{n:1,k:.6}); dabba(170,g-37,{n:1,k:.6,c:'g'}); dabba(206,g-37,{n:1,k:.6,c:'b'}); maybe(296,g,{look:'l',mood:'think',k:1.05,pose:'think'}); juhi(420,g,{look:'l',mood:'happy',pose:'point',say:'Only these.'}); 
```

::: why
A careful judgement costs time: collect fifty facts about one dish and this customer, and run a model over them. Say that is a hundredth of a millisecond. Two million dishes would take twenty seconds. The customer waits a fifth of one. You can buy more machines, but the sum grows with *every* customer and *every* dish. The way out is as old as hiring people: first throw out the clearly unsuitable with a cheap look, then spend the time on those who remain. It works because being *wrong about the bottom* costs nothing, as long as the good ones get through.
:::

## The sum that makes the funnel | the funnel | each stage sees fewer things and may spend more on each

Take a shop that sends pickles, spices and pans to the whole country: two million things, and no "near" that would help.

```py run
stages = [  # name, how many come in, microseconds for each, go on
    ("one careful model for all", 2_000_000, 10.0, 10),
    ("filter: in stock", 2_000_000, 0.001, 800_000),
    ("retrieval with an index", 800_000, 0.01, 300),
    ("ranking: 50 facts, a model", 300, 10.0, 60),
    ("re-ranking: the list", 60, 5.0, 10),
]
for name, items, each, out in stages:
    print(f"{name:27} {items:9,} x {each:6} = {items * each / 1000:8,.1f} ms")
total = sum(items * each for _, items, each, _ in stages[1:]) / 1000
print(f"the funnel together: {total:.1f} ms")
```

The microseconds are assumptions, but the shape is not. YouTube described it in 2016: from millions of videos the first network keeps some hundreds, the second gives each a careful score with hundreds of features, and a few dozen are shown. (Filter and retrieval are so cheap because an index does the work: it never touches most of the rows.)

## Many nets, one basket | candidates | cheap and wide: what is lost here is lost for good

The first stage has one duty: the good ones must be **among** the few hundred. Their order does not matter yet. So it is judged by **recall**, and it usually has several nets that each catch another kind of fish:

```arch alt="A request goes to four sources: ordered before, popular nearby, two towers, and new dishes. Their results are merged into about 300, ranked, then re-ranked to ten."
u: app "Feed service" @0,1.5
a: db "Ordered before" "20" @1,0
b: cache "Popular nearby" "100" @1,1
c: vector "Two towers" "200 nearest" @1,2
d: search "New dishes" "20" @1,3
m: app "Merge" "no doubles: 300" @2,1.5
r: model "Ranking" "50 facts each" @3,1.5
e: shield "Re-rank" "the list: 10" @4,1.5 {icon=app}
u -> a
u -> b
u -> c
u -> d
a -> m
b -> m
c -> m
d -> m
m -> r
r -> e
```

The nets run at the same time, each with a short deadline. If one is late, go on without it: the list gets a little poorer, and nobody notices. Do not compare the scores of different nets. "Popular 0.8" and "similar 0.8" are not the same thing. Take a fixed number from each, and leave the comparing to the judge.

## Two towers | two towers | the item's half is done last night, only the user's half now

This is a very common learned net. One network turns a **user** (last orders, hour, city) into a list of, say, 64 numbers. A second one turns a **dish** into 64 numbers. They are trained so that the two lists point the same way when this user orders this dish. The score is the **dot product**: multiply number by number and add.

```arch alt="Left tower: user, last orders, hour, become a user vector during the request. Right tower: dish, kitchen, price become dish vectors every night and go into an index. The user vector asks the index for the 200 nearest."
u: client "User, hour,\nlast orders" @0,0
ut: model "User tower" "now, a few ms" @1,0
i: blob "All dishes" @0,1.5
it: model "Dish tower" "every night" @1,1.5
v: vector "Index" "2,000,000 vectors" @2,1.5
n: app "Nearest 200" @2,0
u -> ut
ut -> n "64 numbers"
i -> it
it -> v "64 numbers each"
v -> n "dot product" {from=t to=b}
```

The trick is in the split. Because the towers meet only at the very end, all dish vectors can be calculated **before** anybody asks, and a search for near vectors is a solved problem ([later](@vector-search) in detail). The price is in the same place: the towers never see each other's facts. "This user is 7 km from *this* kitchen" cannot be said inside one tower. Such crossed facts wait for the second stage.

How does one train it? Take pairs (user, ordered dish), and pull their vectors together. For each pair take dishes the user did *not* order, the **negatives**, and push them apart. Here it is with the smallest possible towers: one table row for each user and each dish.

```py run hl="step = || return sum"
import random
from math import exp

rng = random.Random(6)
SIZE, USERS, DISHES = 6, 150, 120
taste = [rng.randrange(6) for _ in range(USERS)]  # hidden from the model


def orders(user: int, count: int) -> list[int]:
    own = [d for d in range(DISHES) if d % 6 == taste[user]]
    return [
        rng.choice(own) if rng.random() < 0.8 else rng.randrange(DISHES)
        for _ in range(count)
    ]


def tower(rows: int) -> list[list[float]]:
    return [[rng.gauss(0, 0.1) for _ in range(SIZE)] for _ in range(rows)]


past = [(u, d) for u in range(USERS) for d in orders(u, 12)]
later = {u: set(orders(u, 5)) for u in range(USERS)}
user_vec, dish_vec = tower(USERS), tower(DISHES)


def score(u: int, d: int) -> float:
    return sum(a * b for a, b in zip(user_vec[u], dish_vec[d]))


for _ in range(12):
    rng.shuffle(past)
    for u, bought in past:
        others = [rng.randrange(DISHES) for _ in range(3)]
        for d, wish in [(bought, 1.0)] + [(o, 0.0) for o in others]:
            step = 0.1 * (wish - 1 / (1 + exp(-score(u, d))))
            for k in range(SIZE):
                a, b = user_vec[u][k], dish_vec[d][k]
                user_vec[u][k] += step * b
                dish_vec[d][k] += step * a

sold = [sum(d == dish for _, d in past) for dish in range(DISHES)]
popular = sorted(range(DISHES), key=lambda d: -sold[d])[:20]
hits_pop = hits_two = total = 0
for u, wanted in later.items():
    near = sorted(range(DISHES), key=lambda d: -score(u, d))[:20]
    hits_two += len(wanted & set(near))
    hits_pop += len(wanted & set(popular))
    total += len(wanted)
print(f"recall@20, popular dishes for all: {hits_pop / total:.0%}")
print(f"recall@20, two towers:             {hits_two / total:.0%}")
```

Nobody told the model that there are six tastes. It found them in the orders. A real tower takes *features* and not only an ID, and so it can also place a dish that was cooked today for the first time: the **cold start** becomes bearable.

::: deep Which negatives?
Large systems do not draw negatives separately. In a batch of a few thousand pairs, the dishes of the *other* users serve as negatives (Pinterest writes of batches of 6,000). This is cheap and has a flaw: a popular dish appears often, so it is pushed away too often. Google's paper of 2019 corrects this by subtracting the logarithm of how often an item appears in the batches, and it estimates that number on the way, from the stream. If you use in-batch negatives and forget the correction, you punish what is popular.
:::

## The careful judge | ranking | crossed facts, and several goals in one sum

For 300 candidates we can afford the full truth: how far, how late today, ordered it last week, ate Chinese yesterday, price against the usual price. A usual choice for such tables are boosted trees, or a network when there is very much data.

What should the score *be*? Clicks reward the loudest photo. YouTube ranks by expected **watch time**, because ranking by clicks promotes videos that nobody finishes. Usually there are several chances and a formula that people can read:

`value = chance to order × (profit + ₹40 × chance to come back - ₹100 × chance of a refund)`

This only makes sense if the chances are [calibrated](@ml-metrics), and the weights in it are a business decision, not a technical one. So they belong to somebody with a name.

## The list as a whole | re-ranking | ten good dishes can be one bad list

The judge scores each dish alone. So the top ten can be ten kinds of paneer from one kitchen. The last stage walks down the list and knows what is already on it.

```py run type hl="d[2] - 0.15 *"
dishes = [
    ("paneer tikka", "Asha", 0.90),
    ("paneer masala", "Asha", 0.88),
    ("paneer roll", "Asha", 0.86),
    ("dosa", "Balu", 0.80),
    ("biryani", "Chand", 0.74),
    ("fish curry", "Dina", 0.61),
]


def varied(pool: list[tuple[str, str, float]], places: int) -> list[str]:
    left, seen, page = pool.copy(), dict[str, int](), list[str]()
    while left and len(page) < places:
        best = max(left, key=lambda d: d[2] - 0.15 * seen.get(d[1], 0))
        left.remove(best)
        page.append(best[0])
        seen[best[1]] = seen.get(best[1], 0) + 1
    return page


print("by score:", ", ".join(name for name, _, _ in dishes[:4]))
print("varied:  ", ", ".join(varied(dishes, 4)))
```

Here also live the hard rules (allergy, sold out, not after 22:00), paid places with their label, and the small share of [exploration](@training-data). Rules belong *after* the model. A rule that the model "has learned" is a rule that sometimes does not hold.

::: gadbad Better judge, worse list
The team trains a new ranking model. Offline NDCG rises clearly. Live, sales fall. At the same time somebody had added a new net for candidates: "dishes your neighbours order". What did Gadbad do?
---
The ranking model learned only from what the **old** nets let through: near, popular, similar. The new net brings dishes of a kind it has never met, and it gives them wild scores. Nothing in training was like this, so nobody was warned.

Change one stage at a time, or let a new net run for some weeks with a small share, so that its dishes appear in the training rows. For the same reason the first stage must be trained with *random* dishes as negatives, and not only with those that were shown and ignored: its job is to throw out the really absurd, and the log contains no absurd ones.
:::

::: predict You take all dishes that people really ordered, also those they found by searching. 30% of them were never among the 300 candidates. The team wants to improve the ranking model for three months. Is it a good plan?
---
Not before you compare the stages. A dish that the net missed cannot be ranked, however good the judge is. The net has recall 70%, so the whole system can never pass 70%. So measure **each stage alone**: of the dishes that people really ordered, how many were among the candidates, among the 60, among the 10? The stage with the largest loss gets the next three months.
:::

::: bhola Two stages for forty dishes?
"My first town has 3,000 dishes that are near and open. Do we need all this?" What do you build?
---
A filter and one model. 3,000 dishes at ten microseconds are 30 ms, and in four parallel parts 8 ms. No towers, no index, no merging, and no question which stage lost the dish. The retrieval stage earns its place when, *after* the strong filters, there are still more things than the judge can manage. With a cinema of 200 films, never. With songs, videos or jobs, on the first day.
:::

::: draw A page for jobs
A job site has 5 million open jobs. A visitor has a profile and a town, and expects 20 good ones in 200 ms. Draw the funnel with numbers at each stage, and write on each stage its mark (recall or NDCG) and one thing that belongs only there.
---
```flow alt="Five million jobs, a filter by language and region leaves 400,000; three nets bring 500; ranking keeps 50; re-ranking shows 20."
a: start "5,000,000\njobs" @0,0
b: step "Filter\nlanguage, region" @1,0 {c=b}
c: step "Nets: 500\ntowers, words,\nnew today" @2,0 {c=y}
d: step "Rank: 50\ncommute, pay,\nskills" @3,0 {c=m}
e: end "List: 20\nnot 5 from\none firm" @4,0
a -> b
b -> c "400,000"
c -> d
d -> e
```
The filter is judged by correctness, the nets by recall@500, the judge by NDCG, the list by an experiment. **Only there:** the commute needs both the visitor and the job, so it cannot live in a tower. "Not five from one firm" needs the list. And a job site has one more duty: if the model learned who was *hired* in the past, it repeats old prejudice. Look at the results by group, at every stage.
:::

::: quiz Why are user and item kept apart in a two-tower model until the last step?
- [ ] Because it makes the score more exact
- [x] Because the item vectors can then be calculated in advance and searched with an index
- [ ] Because users must stay anonymous
---
The split costs exactness, since crossed facts are lost. It buys speed: one tower run and a neighbour search, in place of a model run for every item.
:::

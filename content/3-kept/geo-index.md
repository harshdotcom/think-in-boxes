---
title: "Geo index: find what is near"
key: Geo index
lead: "A map has two directions, an index has one. So you cut the map into cells, give each cell a name, and look only into the few cells around the customer."
hook: "Bhola wants to measure the way to every rider in the city. Juhi has drawn squares on the map: only four of them matter, and the rest can stay closed."
links: "indexes: one sorted order, which is why a map needs a trick; consistent-hashing: also turns a hard question into who owns this piece; hot-keys: one crowded cell is a hot key with a street name; d-rides: the whole system around this index; vector-search: finding neighbours with a thousand directions in place of two"
terms: "geo index = an index that finds things by place, also called spatial index; cell = one piece of the map with a name of its own; geohash = a short text for a cell of the earth, made by taking turns between longitude and latitude; quadtree = a tree in which a crowded square is cut into four; R-tree = a tree of boxes that lie inside larger boxes; candidate = something the index offers, which you still have to measure; k nearest = the question for the k closest things, at any distance"
docs: "GEOADD, Redis documentation | https://redis.io/docs/latest/commands/geoadd/; H3: Uber's Hexagonal Hierarchical Spatial Index, 2018 | https://www.uber.com/us/en/blog/h3/; S2 Cells, S2 Geometry | https://s2geometry.io/devguide/s2cell_hierarchy; Index types, PostgreSQL 16 | https://www.postgresql.org/docs/16/indexes-types.html"
---
```scene alt="A map with squares hangs in the middle. A yellow dot is the customer, four squares around it are bright, and the riders are dots. Bhola on the left asks who is near. Juhi on the right points at the map."
const g=night({moon:0,k:.5}); box(142,28,196,164,'',{fill:'paper',r:4}); box(207,76,66,58,'',{fill:'y',r:0}); for(let i=1;i<6;i++) line(142+i*32.7,28,142+i*32.7,192,{c:'soft'}); for(let i=1;i<6;i++) line(142,28+i*27.3,338,28+i*27.3,{c:'soft'}); [[160,45],[190,60],[300,50],[322,96],[165,120],[158,176],[214,172],[280,166],[318,150],[292,66],[182,92]].forEach(p=>circle(p[0],p[1],4.5,{fill:'ink'})); [[222,92],[262,120],[228,124]].forEach(p=>circle(p[0],p[1],6,{fill:'g'})); circle(243,106,8,{fill:'r'}); bhola(70,g,{look:'r',mood:'worried',pose:'shrug',say:'Who is\nnear?'}); juhi(410,g,{look:'l',mood:'happy',pose:'point'});
```

::: why
An index is a **sorted** list, and sorting needs one direction. Names have one, dates have one. A place has two: how far north, and how far east. Whichever you sort by, two neighbours across the other direction land far apart in the list.

There is no order of a flat map in which all neighbours stay together. So every geo index makes the same bargain: it brings *most* neighbours together, returns a few candidates too many, and then you **measure** the candidates. The art is to keep them few, and never to miss one.
:::

::: talk
bhola: 2,000 riders, one customer. Ask them all how far away they are!
ledger dizzy: For each of ten orders a second? That is 20,000 distances a second.
juhi think: Most of them are on the other side of the city. How do I know that, without measuring?
:::

## One order is not enough | a strip | a B-tree on latitude keeps the whole width of the city

Take a city of 10 by 10 km with 2,000 riders, and a customer who wants everybody within 1 km. The obvious try is [a B-tree](@indexes) on latitude. It cuts out a strip that is 2 km high and 10 km *wide*.

```scene w=480 h=240 alt="A square map of 10 by 10 kilometres. A horizontal strip of 2 kilometres is red and runs across the whole map. Inside it a small green circle shows what was asked for." cap="Red: what the B-tree on latitude reads. Green: what was wanted."
box(40,14,210,210,'',{fill:'paper',r:3}); box(40,90,210,42,'',{fill:'r',r:0}); circle(165,111,21,{fill:'g'}); circle(165,111,4,{fill:'ink'}); arrow([268,90],[268,132],{c:'ink'}); arrow([268,132],[268,90],{c:'ink'}); text(312,116,'2 km',{size:15}); box(300,20,168,56,'strip: 20 km²\n400 riders',{fill:'r',size:15}); box(300,152,168,56,'circle: 3.1 km²\n63 riders',{fill:'g',size:15});
```

If the riders were spread evenly, you would read 400 of them to find 63. That sounds bearable. But the waste grows with the *length* of the strip. A country is 3,000 km wide, and the strip with it. A second index on longitude does not cure this: the database would read two long strips and compare them.

## Cut the map into cells | grid | near means: same cell, or a neighbour

Now draw squares. Each square, a **cell**, has a name, and each rider is stored under the name of their cell. "Who is near?" becomes "who is in these few cells?", and that is a lookup by key.

```py run hl="cells[int(x // SIDE), int(y // SIDE)] || hypot(q[0] - x, q[1] - y) <= reach"
import random
from collections import defaultdict
from math import hypot

SIDE = 1.0  # kilometres
type Place = tuple[float, float]

random.seed(7)
riders = [(random.uniform(0, 10), random.uniform(0, 10)) for _ in range(2000)]
cells: dict[tuple[int, int], list[Place]] = defaultdict(list)
for x, y in riders:
    cells[int(x // SIDE), int(y // SIDE)].append((x, y))


def near(x: float, y: float, reach: float) -> tuple[int, int]:
    span = int(reach // SIDE) + 1
    cx, cy = int(x // SIDE), int(y // SIDE)
    seen = [
        q
        for a in range(cx - span, cx + span + 1)
        for b in range(cy - span, cy + span + 1)
        for q in cells.get((a, b), [])
    ]
    good = [q for q in seen if hypot(q[0] - x, q[1] - y) <= reach]
    return len(seen), len(good)


measured, found = near(4.2, 4.1, reach=0.9)
check = sum(hypot(x - 4.2, y - 4.1) <= 0.9 for x, y in riders)
print(f"measured {measured} of {len(riders)}, found {found}")
print(f"asking everybody finds {check}")
```

Two steps, always: the cells give **candidates**, then the exact distance decides. How large should a cell be? Try it:

::: sim geogrid How wide should a cell be?
Leave the search at 1 km and move the cell from tiny to huge. Watch the two bills: cells opened, and riders measured for nothing. Then put the customer right on a border, and count the cells again.
:::

Small cells fit the circle, but there are many to open, and moving riders change cells all the time. Large cells are few and full of people you do not want. A cell as wide as the search radius, or a little wider, is a good start. Then a block of nine is always enough.

## One name for each cell | geohash | take turns: east or west, north or south

A grid over one city is a toy. The whole earth needs names, and names that sort well, so that an ordinary B-tree can keep them. The trick is to **halve in turns**. East or west half of the world? Write 1 or 0. North or south half of that? 1 or 0. East or west of *that*? Each bit halves the piece, and the bits of the two directions are mixed like two halves of a pack of cards.

```scene w=480 h=250 alt="A square cut into sixteen small squares. A blue line visits them in the shape of the letter N, again and again. Beside it stands how the bits are mixed: east 1 0 and north 1 1 give 1 1 0 1." cap="The order of the names draws an N, in small and in large. (If north goes first it is a Z, so people say Z-order.) Most neighbours stay together. At the long jump in the middle they do not."
const X=i=>62+i*52, Y=j=>202-j*52; box(36,20,208,208,'',{fill:'paper',r:3}); for(let i=1;i<4;i++){line(36+i*52,20,36+i*52,228,{c:'soft'});line(36,20+i*52,244,20+i*52,{c:'soft'});} let d=''; for(let n=0;n<16;n++){const e=(n>>3&1)*2+(n>>1&1),o=(n>>2&1)*2+(n&1); d+=(n?'L':'M')+X(e)+' '+Y(o);} path(d,{c:'b'}); circle(X(0),Y(0),7,{fill:'g'}); circle(X(3),Y(3),7,{fill:'r'}); text(368,52,'east or west: 1 0',{size:16,c:'o'}); text(368,84,'north or south: 1 1',{size:16,c:'v'}); arrow([368,100],[368,136],{c:'ink'}); box(290,146,156,46,'1 1 0 1',{fill:'y',size:22}); text(368,216,'one number, one order',{size:15,c:'soft'});
```

A **geohash** writes these bits in groups of five, each as one of 32 signs. A longer text is a smaller cell, and everything in a cell shares its beginning.

```py run as=hash type hl="east = len(bits) % 2 == 0 || half[0] = middle"
SIGNS = "0123456789bcdefghjkmnpqrstuvwxyz"


def geohash(lat: float, lon: float, size: int) -> str:
    ew, ns, bits = [-180.0, 180.0], [-90.0, 90.0], ""
    while len(bits) < size * 5:
        east = len(bits) % 2 == 0  # take turns
        half, value = (ew, lon) if east else (ns, lat)
        middle = (half[0] + half[1]) / 2
        if value >= middle:
            bits += "1"
            half[0] = middle
        else:
            bits += "0"
            half[1] = middle
    groups = (bits[i : i + 5] for i in range(0, len(bits), 5))
    return "".join(SIGNS[int(g, 2)] for g in groups)
```

```py run after=hash
from math import cos, radians

print("a kitchen in Dadar    ", geohash(19.0178, 72.8478, 8))
print("the next street       ", geohash(19.0181, 72.8472, 8))
print("the airport           ", geohash(19.0896, 72.8656, 8))
print("Pune, 120 km away     ", geohash(18.5204, 73.8567, 8))
for size in (4, 5, 6, 7):
    east = (5 * size + 1) // 2
    wide = 360 / 2**east * 111.32 * cos(radians(19))
    high = 180 / 2 ** (5 * size - east) * 111.32
    print(f"{size} signs: a cell of {wide:6.2f} by {high:6.2f} km")
```

"Everything in cell `te7u`" is now a range in a sorted list: from `te7u` up to, not including, `te7v`. Your old B-tree can do that. **Redis** does the same with bits in place of letters: the 52-bit number is the score in a sorted set. For a search it takes the cell and its eight neighbours, reads nine ranges, and throws out what is too far.

::: gadbad One street, two names
Gadbad finds a street in the middle of India, and puts a customer on each side of it. Between them runs a cell border. Which names do they get, and what does a search for "the same first five signs" find?
---
```py run after=hash
border = -180 + 360 * 23 / 32
print("the border is at", border)
print("west side of the street", geohash(19.0, border - 0.0001, 7))
print("east side of the street", geohash(19.0, border + 0.0001, 7))
```
They are about 21 metres apart, and the names differ from the second sign on. The search for "same beginning" finds one and misses the other. That is the oldest mistake with geohashes: **a long common beginning proves that two places are near, but a missing one proves nothing**. The cure is the block of nine: always read the neighbours too, then measure.
:::

## Crowded here, empty there | quadtree | cut a square in four only where it is full

At noon 300 riders stand in one business district, and three in a whole suburb. One cell size cannot fit both. A **quadtree** begins with one square for everything. If more than, say, 100 things are in it, it is cut into four, and each quarter looks again.

```tree alt="A quadtree. The city has 2,000 riders and is cut into four. The north west with 90 and the south east with 80 stay whole. The north east with 330 is cut. The south west with 1,500 is cut into four, and the busiest of these holds 1,200."
City: 2,000
  NW: 90 {g} : stays whole
  NE: 330 {y} : cut
  SW: 1,500 {hot}
    70 {g}
    1,200 {hot} : centre
    180 {y}
    50 {g}
  SE: 80 {g} : stays whole
```

Small squares in the centre, large ones at the edge, and no leaf holds more than a hundred. The price: it is a structure that *moves*. When the crowd goes home, quarters must be joined again. And if two hundred people stand on one roof, no cutting separates them, so there must be a smallest size.

The databases have a relative of it. An **R-tree** draws a box around each group of neighbours, then boxes around boxes. It also takes streets and areas, not only points. PostgreSQL offers this shape through its index type **GiST**, and it can answer the question that a grid finds hard: *the five nearest, however far away they are*.

```sql run hl="USING gist || ORDER BY place <->"
CREATE TABLE kitchens (id int, place point);
INSERT INTO kitchens
SELECT n, point((n * 7919 % 10007) / 1000.7, (n * 104729 % 9973) / 997.3)
FROM generate_series(1, 20000) AS n;
CREATE INDEX by_place ON kitchens USING gist (place);
ANALYZE kitchens;

SELECT id, round((place <-> point(4.2, 4.1))::numeric, 3) AS km
FROM kitchens ORDER BY place <-> point(4.2, 4.1) LIMIT 3;

EXPLAIN (COSTS OFF)
SELECT id FROM kitchens
ORDER BY place <-> point(4.2, 4.1) LIMIT 3;
```

It opens the nearest box first and stops as soon as no closed box can hold anything nearer. The points here are kilometres on a flat map. For real latitude and longitude use the extension PostGIS, because a degree is no fixed length: at 60° north a degree of longitude is only half as wide as at the equator.

## Ready-made cells | S2 and H3 | squares that nest, or hexagons with equal neighbours

Nobody has to invent cells for the globe today.

| | geohash | S2 (Google) | H3 (Uber, 2018) |
| --- | --- | --- | --- |
| Shape | rectangles, narrower towards the poles | four-sided, from the six faces of a cube | hexagons, and twelve pentagons |
| Each step smaller | by 32 | by 4, levels 0 to 30 | by 7, sixteen steps |
| Name | text, or bits | 64-bit number | 64-bit number |
| Large cell holds its small ones | exactly | exactly | only roughly |
| Good at | nothing to install, sorts in any store | covering a shape with cells of mixed sizes | counting and comparing areas |

Why hexagons? A square has four neighbours across a side and four across a corner, and the corner ones are 1.41 times as far away. A hexagon has six, all equally far. That makes "how many orders around here?" smoother. Uber uses it to compare demand with supply. The price is in the table: seven hexagons never fill a larger one exactly.

```chart x="H3 resolution" y="average edge of a hexagon, km" ylog h=230 alt="A line on a logarithmic scale falls evenly from 3.7 kilometres at resolution 6 to 0.076 kilometres at resolution 10."
line b: 6,3.7245 7,1.4065 8,0.5314 9,0.2008 10,0.0759 "edge"
at x 8 "8: half a km"
```

::: trade Where do you keep the places?
- In the main database (GiST, PostGIS) | one truth, joins with "is it open?", any shape | each move is a write with an index | kitchens, shops, delivery zones
- Cells as keys in memory (Redis, or your own map) | very quick, takes a storm of updates | lost on a crash, points only | riders, taxis
- In the search engine | near, open and "paneer" in one question | a second copy, a little behind | "biryani near me"
:::

::: predict Dabba has 100,000 riders at work in ten cities. Each phone sends its place every five seconds. How many writes a second is that, and must they be safe on a disk?
---
100,000 ÷ 5 = **20,000 a second**, much more than the 1,000 orders. And no: a place that is five seconds old is worthless, because the next one is on its way. So keep only the *latest* one, in memory, with a last day of perhaps 30 seconds. A rider whose phone falls silent then drops off the map. If the machine dies, the map is full again after five seconds. What you want to keep for ever (the way of a paid trip) goes down another path, in [a log](@event-logs).
:::

::: bhola The river
"Your nearest rider is 400 metres away. Across the *river*! The bridge is five kilometres from here." What do you change?
---
Not the index. It has done its work: from 2,000 riders it made 20 candidates, in under a millisecond. Take these 20, ask the **map service** for the time by street for each, and sort by that. Straight distance is never longer than the way by street, so it is a safe first filter, as long as you ask for enough candidates. The rule is worth remembering: *cheap and rough first, dear and exact for the few that are left.* You will meet it again in search and in every recommender.
:::

::: draw Kitchens near me
A customer opens the app and sees the open kitchens within 3 km, best first. Draw the boxes and number the steps. Which parts change rarely, and which all the time?
---
```arch alt="The app sends the place to the service. The service turns it into cells, asks the cache for the kitchens of these cells, and the database only on a miss. Riders send their places to a separate store in memory." gy=50
c: client "Customer app" @0,0
a: app "Near-me service" "place to cells,\nmeasure, sort" @1,0
s: cache "Sticky" "kitchens of a cell,\n60 s" @2,0
d: db "Ledger" "kitchens, GiST" @3,0
r: person "Rider's phone" @0,1
p: app "Position service" @1,1
m: cache "Live map" "latest place, 30 s" @2,1
c -> a "1: place"
a -> s "2: nine cells"
a ~> d "3: on a miss" {from=t to=t}
r -> p "every 5 s"
p -> m
a -> m "4: riders" {from=b to=t vh}
```
Kitchens stand still, so the list for a cell can be [cached](@caching). Notice the key: *the cell*, not the exact place. Every customer stands somewhere else, and with the place as the key nobody would ever hit. With the cell as the key, a whole street shares one entry. That is a second, quiet gift of the grid.
:::

::: quiz A search takes only the customer's own cell, because the cell is 2 km wide and the search radius 500 m. What goes wrong?
- [ ] Nothing, the cell is much larger than the circle
- [x] Near a border it misses riders who stand close by, in the next cell
- [ ] It measures no distances, so it is too slow
---
A customer ten metres from the border has nearly half of the circle in the neighbour cell. The size of the cell does not help. Open every cell that the circle touches.
:::

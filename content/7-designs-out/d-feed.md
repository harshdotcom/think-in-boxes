---
title: "Design a news feed"
key: News feed
lead: "You follow two hundred people, open the app, and in a fifth of a second you see what they wrote, the best first. Behind this page stands the question of when the work is done: when somebody writes, or when you look."
hook: "Letters from friends lie in your own pigeonhole. The letter of the famous one is pinned to the board once, and everybody who passes looks at both."
links: "fan-out: the two ways and the rule for choosing between them; hot-keys: a famous post is read by everybody at once; two-stage: how to rank thousands of candidates in little time; d-notify: the news that must not wait until you look; a-recommend: what to show when friends have written nothing"
terms: "inbox = the ready list of post numbers for one reader, also called home timeline; hydrate = turn a list of numbers into full posts with names, pictures and counts; cursor = a mark that says where the last page ended; cutoff = the number of followers above which posts are no longer copied"
docs: "The architecture Twitter uses, 2013 | https://highscalability.com/the-architecture-twitter-uses-to-deal-with-150m-active-users/; FollowFeed, LinkedIn 2016 | https://engineering.linkedin.com/blog/2016/03/followfeed--linkedin-s-feed-made-faster-and-smarter; Serving Facebook Multifeed, 2015 | https://engineering.fb.com/2015/03/10/production-engineering/serving-facebook-multifeed-efficiency-performance-gains-through-redesign/; Twitter's recommendation algorithm, 2023 | https://blog.twitter.com/engineering/en_us/topics/open-source/2023/twitter-recommendation-algorithm"
---
```scene alt="On the left a wall of pigeonholes with a few letters, one hole marked Meera. On the right a notice board with one large letter from the star. A woman stands between them and looks at both."
const g=night({moon:0}); for(let r=0;r<4;r++) for(let c=0;c<4;c++) { const me=r===1&&c===2; box(22+c*42,62+r*36,40,34,'',{fill:me?'y':'steel',r:3}); if((r*3+c*5)%4!==1||me) { box(29+c*42,80+r*36,26,12,'',{fill:'paper',r:2}); if(me) box(32+c*42,72+r*36,26,10,'',{fill:'paper',r:2}); } } text(106,50,'your letters',{size:15,c:'y',b:1}); person(246,g,{i:3,look:'r',mood:'happy',think:'Both, please',sy:-4}); box(330,66,128,112,'',{fill:'o'}); box(346,84,96,72,'The star:\nI cook!',{fill:'paper',size:16}); circle(394,84,5,{fill:'r'}); text(394,54,'once, for all',{size:15,c:'o',b:1}); line(350,178,350,g); line(438,178,438,g);
```

::: why
Reading is more frequent than writing, and people wait when they read, not when others write. So it pays to do work in advance. But work in advance is a bet: you prepare a page that perhaps nobody opens, and in an order that is perhaps no longer right when they do.

A feed is this bet, made for each reader and each post. Three facts decide it: how often a person looks, how many follow the writer, and how much the order depends on *now*.
:::

::: talk
juhi: Two hundred friends, their last posts, newest first. One query.
ledger worried: Two hundred look-ups. For everybody. At breakfast.
gadbad grin: And the film star has not even woken up.
:::

## Ask before you draw | ask | how fresh, in what order, how many follow

The product is **Chowk**, a network for short posts with pictures. (All numbers are assumptions, as in an interview.)

| Question | Answer | What follows |
| --- | --- | --- |
| How many people? | 300 million, 100 million of them every day | most inboxes sleep |
| How often do they look and post? | look 10 times, post 0.3 times a day | reading is the main work |
| How many follow whom? | 200 on average, the star has 40 million | averages lie here |
| In what order? | the best first, not the newest | the order is made at the last moment |
| How fresh? | seconds for friends, a minute for stars | copying may be asynchronous |
| How fast? | 200 ms for the first page | no more than a few steps in a row |

## Do the sums | count | 35,000 pages, 200,000 copies a second

```py run
DAY, PEAK = 86_400, 3
people, follows = 100_000_000, 200
posts = people * 0.3 / DAY
opens = people * 10 / DAY
print(f"posts     {posts:8,.0f} a second, peak {posts * PEAK:8,.0f}")
print(f"pages     {opens:8,.0f} a second, peak {opens * PEAK:8,.0f}")
copies, gather = posts * follows * PEAK, opens * follows * PEAK
print(f"on write  {copies:12,.0f} inbox lines a second at the peak")
print(f"on read   {gather:12,.0f} look-ups a second at the peak")
inbox = 800 * 16 * people * 3  # lines, bytes, people, copies
print(f"inboxes   {inbox / 1e12:8.1f} TB in memory")
print(f"the star  {40e6 / copies:8.0f} seconds of all workers")
```

Copying is 33 times less work than gathering, because people look 33 times more often than they post. So copy. And the last line says: but not for the star.

These orders of magnitude are real. Twitter described such a system in 2013: 300,000 timeline reads a second, inboxes of 800 entries in memory, three copies of each, and none for people who had not logged in for 30 days. An entry held the number of the post, the number of its author and a few flags. No text.

## The contract and the data | data | follows are stored twice, inboxes can be lost

```http
GET /feed?limit=20&after=s81f:20 HTTP/1.1

HTTP/1.1 200 OK

{"items": [{"id": "p93", "by": "asha", "text": "...", "likes": 12}],
 "next": "s81f:40"}
```

```er alt="Users write posts. The follows are kept in two tables: following, by reader, and followers, by author. Posts belong to an author."
table following @0,0
reader_id bigint PK
author_id bigint PK
since timestamptz
table followers @0,1
author_id bigint PK
reader_id bigint PK
table users @1,0.5
id bigint PK
name text
follower_count bigint
table posts @2,0.5
id bigint PK
author_id bigint FK
text text
audience text
deleted_at timestamptz
users 1--0..* following "reads"
users 1--0..* followers "is read by"
users 1--0..* posts "writes"
```

Why the same fact twice? There are two questions. *Whom do I follow?* is asked by the reader's page. *Who follows me?* is asked by the workers who copy. Each table is [split](@sharding) by its first column, so each question goes to one machine. A star's 40 million rows are cut into blocks of some thousand.

The inboxes are not in this drawing, because they are not the truth. They are a [cache](@caching) of these tables. Whoever loses an inbox can build it again from `following` and `posts`. That one decision saves you from copying inboxes with great care.

## Let it grow | boxes | gather, copy, except the star, then rank

```arch gx=74 gy=52 alt="The design grows in five steps: a feed service that gathers from the posts; a log with workers that copy into inboxes; a separate list for stars; ranking and post cache; filters at the end."
step "Gather when somebody looks. Two hundred look-ups for each page: correct, small, and fine for the first hundred thousand people."
w: client "Asha posts" @0,0
r: client "Meera looks" @0,2
p: app "Post service" @1,0
f: app "Feed service" @1,2
db: store "Posts" "the truth" @3,0
w -> p
r -> f
p -> db
f -> db "200 look-ups" {till=1 from=r to=b}
step "Copy when somebody writes. A log takes the post, and workers put its number into the followers' inboxes. The page is one read."
l: log "New posts" @1,1
k*3: worker "Copy workers" "in blocks" @2,1
i: cache "Inboxes" "800 numbers each" @3,1
p ~> l
l -> k
k -> i
f -> i "one read" {from=r to=l mid=92}
step "Posts of stars are not copied. They stay in one short list for each star, and the page picks them up."
s: cache "Star lists" "newest 100" @3,2
db ~> s {from=r to=r mid=30}
f -> s "a few more"
step "Now it has numbers. Fetch the posts from a cache, let a ranker give points, and sort."
x: cache "Post cache" "text, counts" @2,3
m: model "Ranker" "points" @1,3
f -> x {from=b to=t}
f -> m
step "The last look before it goes out: deleted? blocked? already seen? too much of one person?"
n: shield "Filters" "rights, seen" @0,3
f -> n {from=b to=t}
```

## Where do you draw the line? | cutoff | the line saves waiting more than work

At how many followers do you stop copying? Do not guess, compute what each line costs on both sides. The model: the followers of the author at place r are 40 million divided by r to the power 0.66, which gives the average of 200. Everybody posts equally often.

```py run
TOP, S, AUTHORS = 40e6, 0.66, 1e8
LINES = 208_000  # inbox lines a second, from above


def upto(rank: float) -> float:  # followers of the first ones
    return TOP * rank ** (1 - S) / (1 - S)


print("    cutoff     stars  lists/reader  copies saved  longest job")
for cut in (40_000_000, 1_000_000, 100_000, 10_000):
    stars = (TOP / cut) ** (1 / S) if cut < TOP else 0
    share = upto(stars) / upto(AUTHORS)
    print(
        f"{cut:>10,} {stars:9,.0f} {200 * share:13.1f}"
        f" {share:13.0%} {cut / LINES:10.1f} s"
    )
```

Read it slowly, because it contradicts what many people say in interviews. With a line at 100,000 you save only a few percent of the copies. In this model stars are not the main **load**. They are the main **wait**: without the line, one post blocks all workers for minutes. The price of the line is a handful of additional lists for each page, and those are the best cached lists in the whole system. If your stars post ten times as often as others, the savings grow too: Twitter expected tens of percent.

::: trade When is the page prepared?
- Copy to everybody | a page is one read | stars block the workers, sleepers get pages they never open | small networks, chronological order
- Gather for everybody | nothing is wasted, the order can change at any time | each page asks many machines and waits for the slowest | the ranking changes often, few follows
- Copy, except stars and sleepers | short waits on both sides | two paths, and code to merge them | large networks with very uneven followers
:::

All three exist. LinkedIn wrote in 2016 why it *gathers*: ready pages would have needed 62 times the space, and each new ranking model would have meant sorting all of them again. Facebook's Multifeed, described in 2015, gathers as well: an aggregator asks some twenty machines that hold everybody's recent actions in memory.

::: predict Twitter counted stars' posts in at reading time for another reason too, besides the load. Think of a reply. What went wrong when a star's post took minutes to arrive everywhere?
---
A fan who got the post early replied. The reply is a small post by a person with few followers, so it was copied in a second. Its readers then saw an answer to something they did not have. The star's post was overtaken by its own echo. This is the loss of [cause before effect](@consistency), and it is created by copying at different speeds.
:::

## The best first | rank | choose cheaply, score few, mix at the end

Newest first is honest and dull: whoever posts most fills the page. So most feeds rank. Twitter opened its code in 2023: about 1,500 candidates for each page, roughly half from people one follows, a neural network with 48 million parameters for the points, then rules for variety. Cheap for many, dear for few: this pattern gets [a lesson of its own](@two-stage) in the third book. Here is where the 200 ms go:

```time unit=ms max=200 alt="Inbox and star lists are read side by side in the first 15 milliseconds. Fetching posts takes until 45. Scoring takes from 45 to 125. Filters until 140. Then the answer travels." 
"Inbox" 0..8 "" y
"Star lists" 0..15 "8 lists" y
"Fetch posts" 15..45 "500, in batches" o
"Score" 45..125 "500 posts by the model" m
"Filter, mix" 125..140 "" g
"To the phone" 140..190 "network" b
```

(A plan, not a measurement. The use of such a plan is that everybody knows what they may spend.) If the ranker is late, send the page in order of time. A slightly dull page is much better than an empty one.

## Page two | cursor | a page number lies when the list moves

```strip alt="Three panels. Meera sees posts 1 to 3 on page one. While she reads, a new post arrives at the top and pushes all others down. On page two she sees post 3 again."
cap: Page one shows places 1 to 3.
const g=night({y:200,moon:0}); person(56,g,{i:3,look:'r',mood:'happy'}); [['A','y'],['B','y'],['C','y'],['D','steel'],['E','steel']].forEach(([t,f],i)=>box(170,22+i*34,90,29,t,{fill:f,size:16})); text(142,76,'1',{size:20,b:1});
---
cap: While she reads, N arrives. All others move down.
const g=night({y:200,moon:0}); gadbad(66,g,{look:'r',mood:'grin',pose:'push'}); [['N','r'],['A','steel'],['B','steel'],['C','steel'],['D','steel']].forEach(([t,f],i)=>box(170,22+i*34,90,29,t,{fill:f,size:16})); arrow([148,44],[148,168],{c:'r'});
---
cap: Page two shows places 4 to 6. C again!
const g=night({y:200,moon:0}); person(56,g,{i:3,look:'r',mood:'doubt',say:'C again?'}); [['N','steel'],['A','steel'],['B','steel'],['C','r'],['D','y']].forEach(([t,f],i)=>box(170,22+i*34,90,29,t,{fill:f,size:16})); text(142,152,'2',{size:20,b:1});
```

In order of time the cure is a **cursor**: not "page 2" but "older than post 4711". New posts at the top then disturb nothing.

```py run
from heapq import merge
from itertools import islice

inbox = [98, 91, 80, 77, 52]  # numbers grow with time
stars = [[97, 60], [79, 78]]


def page(after: float, size: int = 3) -> list[int]:
    lists = [[p for p in row if p < after] for row in (inbox, *stars)]
    return list(islice(merge(*lists, reverse=True), size))


first = page(after=float("inf"))
inbox.insert(0, 99)  # a new post arrives
print(first, page(after=first[-1]))
```

With ranking there is no "older than": the points of ten minutes ago are not the points of now. So the feed service ranks once, keeps the 500 sorted numbers for some minutes under a short name (`s81f`), and the cursor says "list s81f, place 20". Pulling down to refresh makes a new list. It costs memory for the people who are reading *now*, and only for those.

::: gadbad The workers stand still
It is the evening of the cup final. The copy workers are ten minutes behind. Asha posts "What a goal!", looks at her own feed, and it is not there. She posts it again. And again. What do you do, now and for the future?
---
**Her own post** must never depend on the workers. The page adds the reader's own last posts from the store, always. This is [read your own writes](@consistency), and it stops the repeated posts, which make the jam longer.

**The jam**: copy first for people who are awake (seen in the last hour), later for the rest, and not at all for those who sleep. Then lower the cutoff for the evening: fewer copies, more gathering. A cutoff that you can turn without a deploy is a valve. And watch the *age* of the oldest post in the log, not its length: age is what people feel.
:::

::: bhola Not for my mother-in-law
"I blocked my mother-in-law at noon. At one she commented on a post from eleven! How?" What went wrong, and where must the check be?
---
Her inbox had the number of the post since eleven. If the rights were checked only when *copying*, the block came too late. Rights must be checked when **reading**, at the moment when the number becomes a post: is it deleted, is she blocked, is it "friends only"? The inbox is a hint of what might be shown. It is never a permission. Do the check in the service that hands out posts, so that search, notifications and shared links go through it too.
:::

## What they may ask next | defend | new follows, long sleep, too much of one

::: ask Somebody returns after half a year. What do they see?
Their inbox was thrown away. The first page is gathered from `following` and `posts`, as in step 1, perhaps for 300 ms more. At the same time their inbox is filled again and copying is switched on. The old simple path never dies. It becomes the emergency path.
:::

::: ask Meera follows a new person. When do their posts appear?
At once, if you copy that person's last twenty numbers into her inbox when she taps "follow". On "unfollow" you do not search the inbox. The filter drops posts of people she no longer follows, and they fall out by age.
:::

::: ask How many likes does the post have? Must it be right?
Counters of hot posts are written thousands of times a second. [Cut them into pieces](@hot-keys), add them up every second, and put the sum into the post cache. Nobody can check 48,213. But a person who taps the heart must see it red at once, so the app draws it before the server has answered.
:::

::: draw One post, two readers
Take paper. A star posts. Draw what happens for (a) a fan who has the app open now, (b) a fan who opens it tomorrow. Then do the same for Asha with 180 followers. Mark all work that is done for nothing.
---
```flow gx=60 alt="A new post is asked: more than 100,000 followers? If yes, it is kept once in the star list and merged when somebody looks. If no: did the follower come in the last 30 days? If yes, its number is copied into the inbox. If no, nothing is done, and the page is gathered on return."
a: start "New post" @0,0
b: ask "Over 100,000\nfollowers?" @1,0
c: ok "Keep once" "star list, merge\nwhen read" @1,1.5
d: ask "Follower seen\nin 30 days?" @2,0
e: ok "Copy number" "into the inbox" @3,0
f: end "Do nothing" "gather if they\never return" @2,1.5
a -> b
b -> c "yes"
b -> d "no"
d -> e "yes"
d -> f "no"
```
For the star, (a) and (b) are the same path: the list is read when they look. An app that is open can be told "there is something new", without the content. For Asha: copies to those of her 180 followers who do not look before the number falls out of the 800 are for nothing. It is little, and it buys a fast page for the others.
:::

::: quiz A feed is ranked by a model that changes twice a day. Which argument against ready-made pages becomes stronger?
- [ ] They need too much network
- [x] Their order is out of date before anybody opens them
- [ ] They cannot be split over machines
---
What you can prepare is the *set* of candidates. The order should be made when somebody looks. That is why inboxes here hold numbers and no places.
:::

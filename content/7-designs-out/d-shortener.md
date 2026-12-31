---
title: "Design a link shortener"
key: Link shortener
lead: "Long address in, short address out, and a very fast jump from one to the other. The smallest complete design there is, so it is the best place to practise the whole method once."
hook: "Bhola wants his menu on a sticker. The long address does not fit, the short one does. Somebody has to remember which is which."
links: "hld-method: the seven steps used here; unique-ids: where the short codes come from; caching: why most jumps never touch the database; analytics-store: where the clicks go; d-kv-store: what is under the table"
terms: "redirect = an answer that says \"look over there\", with the new address; base62 = writing a number with the 62 signs 0-9, a-z and A-Z; read-heavy = many more reads than writes"
docs: "Redirection status codes, RFC 9110 | https://www.rfc-editor.org/rfc/rfc9110.html#name-redirection-3xx; PostgreSQL limits | https://www.postgresql.org/docs/current/limits.html"
---
```scene alt="Bhola holds a tiny round sticker in one hand. A paper with a very long web address hangs across the whole wall. Juhi points at a short sign that says dab.ba slash k7Qm2."
const g=night({moon:240}); paper(18,34,330,40,'dabba.example/kitchens/7/menus/lunch?lang=en&src=...',{size:12.8,mono:0}); bhola(90,g,{look:'r',mood:'sad',pose:'shrug',hold:0}); dabba(180,g,{k:1.5,code:'?'}); sign(290,g,'dab.ba/k7Qm2',{fill:'y',size:17,h:44}); juhi(410,g,{look:'l',pose:'point',mood:'happy'});
```

::: why
A web address is written for machines. It carries paths, languages and tracking marks, and it grows. People need something that fits on a sticker, in a text message and in their head for ten seconds. So somebody must keep a table with two columns, short and long, and answer one question millions of times: *where does this one go?*
:::

::: talk
bhola: One table with two columns. You will be done before lunch!
juhi happy: The table, yes.
gadbad grin: And when a film star posts one of the links?
juhi think: That is why we count first.
:::

## Ask before you draw | ask | what it must do, how much, how fast

Three questions decide this design. I write down the answers as if Bhola had given them.

| Question | Answer | What follows |
| --- | --- | --- |
| How many new links? | 100 million a month | writing is easy |
| How many clicks for each link? | about 100 | reading is the real work |
| How long do links live? | five years | the table grows and never shrinks |
| May a jump be slow? | no: under 50 ms inside our system | keep answers in memory |
| May a link be lost? | never: it is printed on stickers | copies of the data, backups |
| Can a link be changed later? | no | copies never get old |

The last line is worth gold. If a link never changes, [a cached copy](@caching) can never be wrong.

## Do the sums | count | 39 writes, 3,900 reads a second, 3 TB

```py run
MONTH = 30 * 24 * 3600
new_links = 100_000_000
clicks_each = 100
row_bytes = 500

writes = new_links / MONTH
reads = writes * clicks_each
rows = new_links * 12 * 5
print(f"writes   {writes:8,.0f} a second")
print(f"reads    {reads:8,.0f} a second, at lunch perhaps {reads * 5:,.0f}")
print(f"rows     {rows / 1e9:8.1f} billion in five years")
print(f"storage  {rows * row_bytes / 1e12:8.1f} TB, before copies")
print(f"codes    {62**6 / 1e9:8.1f} billion with 6 signs")
print(f"         {62**7 / 1e9:8.1f} billion with 7 signs")
```

Read the result like a doctor. The writes would fit on one modest machine. The reads are a hundred times more. Three terabytes fit on one disk today, but nobody wants to restore that from a backup in a hurry. And six signs give 57 billion codes for 6 billion links, so about every tenth code would be taken. Seven signs leave far more room.

## The contract | two calls | create, and jump

```http
POST /links HTTP/1.1
Content-Type: application/json

{"url": "https://dabba.example/kitchens/7/menus/lunch?lang=en"}

HTTP/1.1 201 Created

{"short": "https://dab.ba/k7Qm2xP"}

GET /k7Qm2xP HTTP/1.1

HTTP/1.1 302 Found
Location: https://dabba.example/kitchens/7/menus/lunch?lang=en
```

::: trade Which redirect?
- 301 Moved Permanently | browsers may remember it and never ask you again | you no longer see the clicks, and cannot take a bad link back | nobody needs numbers
- 302 Found | every click comes past you | every click costs you a request | you count clicks or must be able to block a link
:::

Bhola wants to know how many people scan his sticker, so it is 302.

## Where do the codes come from | codes | count, then disguise

```py run hl="divmod"
SIGNS = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"


def base62(n: int) -> str:
    out = ""
    while n:
        n, rest = divmod(n, 62)
        out = SIGNS[rest] + out
    return out or "0"


for n in (61, 62, 1_000_000, 6_000_000_000):
    print(f"{n:>13,}  {base62(n)}")
```

::: trade How do you make a short code?
- Count up and write the number in base62 | never the same code twice, short codes | everyone can guess the next link, and one counter has to serve all | links are public anyway
- Seven random signs | cannot be guessed, no counter | you must check whether it is taken | the usual choice
- First signs of a hash of the address | the same address gives the same code | two addresses can give the same code, so you must check too | you want each address only once
:::

With seven random signs and 6 billion rows, a new code is already taken about once in 590 tries. The database notices by itself, because the code is the primary key, and the service tries again.

```er alt="One table called links with the code as primary key, the long address, the owner and the date."
table links @0,0
code char(7) PK
url text
owner_id bigint
created_at timestamptz
```

One table, always asked by its key, never joined with anything. That is the shape of a [key-value store](@choose-store), and with this shape [splitting by code](@sharding) is easy later on.

## Let it grow | boxes | each box answers one pain

```arch alt="The design grows in five steps: one service with one database, then a load balancer with several services, then a cache, then a read copy, then a log with click counting."
step "One server and one database. Correct from the first day, and enough for a small town."
u: client "Browser" @0,1
a: app "Link service" @2,1 {till=1}
d: db "Ledger" "code to url" @4,1
u -> a {till=1}
a -> d "by key" {till=1}
step "The server is the first to be tired, and if it dies the stickers die. Three equal ones stand behind Gate."
g: gate "Gate" "load balancer" @1,1
b*3: app "Link service" "keeps nothing" @2,1
u -> g
g -> b
b -> d "by key"
step "Most clicks go to a few new links. Sticky answers them, and since links never change, its copies are never wrong."
s: cache "Sticky" "popular links" @3,0
b -> s "first"
step "Ledger must not be the only one who knows. A copy takes over if it dies, and helps with reading."
r: db "Copy" @4,2
d ~> r "copies"
step "Counting clicks must not slow the jump. The service drops a line into a log and answers at once."
q: log "Clicks" @3,2
c: worker "Counter" @3,3
b ~> q "one line"
q -> c
```

Go back and forth through the steps. Each new box is there because of a pain you can name. A box whose pain you cannot name should not be on the paper.

::: gadbad A film star shares a link
One link gets 40,000 clicks in a second. All of them go to one entry in one cache machine. What breaks first, and what do you do?
---
The database is safe, because Sticky holds the answer. But all 40,000 questions go to the **one** machine that owns this key, while its neighbours sleep. Adding cache machines does not help, since the key still lives on one of them. The cure is a tiny second cache **inside each server**, for a few seconds and only for the very hottest links. The link never changes, so nothing can go stale. More of this in [hot keys](@hot-keys).
:::

::: bhola Take it back
"Somebody used our short links for a scam. I want to switch a link off, *now*." What does that change in the design?
---
The sentence "links never change" is no longer true, so copies can be wrong. Add a column `blocked_at`, delete the entry from Sticky when it is set, and give all cached entries a limited life, say five minutes, as a safety net. A copy inside a server can then live only for seconds. And it is one more reason for 302: a browser that remembered a 301 would still go to the scam.
:::

## What they may ask next | defend | say the price of each choice

::: ask Why not a unique constraint on the long address too?
You could, and each address would have one code. But then two customers share a link, and with it the click numbers. Most services want one link for each customer and campaign.
:::

::: ask How would you split the table over ten machines?
By a hash of the code. Every question carries the code, so it goes to exactly one machine. Splitting by owner would send every jump to all ten, because a click does not know the owner.
:::

::: ask What if the random code is a rude word?
It happens. Leave out the vowels, and with them most words. Fewer signs means more places: with 50 signs, seven places still give 781 billion codes.
:::

::: draw The whole thing from memory
Take paper. Draw the design for a jump and the one for a new link, without looking. Write on every arrow whether the customer **waits** for it.
---
```seq alt="A jump: the browser asks the service, the service asks the cache and, on a miss, the database. It answers with 302 and writes the click to a log without waiting."
actors: u "Browser" client, a "Link service" app, s "Sticky" cache, d "Ledger" db, q "Clicks" log
u -> a: GET /k7Qm2xP
a -> s: k7Qm2xP?
opt only on a miss
a -> d: by key
d --> a: the long address
a ->> s: keep it
end
a ->> q: one click
a --> u: 302, go there
```
The customer waits for the question to Sticky, and on a miss for Ledger. Nobody waits for the open arrow heads.
:::

::: quiz Why is it so helpful that a link never changes?
- [ ] The table stays small
- [x] A cached copy can never be out of date
- [ ] The codes can be shorter
---
The hard part of caching is knowing when a copy is wrong. With data that never changes, the question goes away, and you can keep copies everywhere.
:::

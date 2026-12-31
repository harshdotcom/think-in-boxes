---
title: "CDN: a copy on every street corner"
key: CDN
lead: "A content delivery network keeps copies of your pages and pictures in hundreds of places, near the people who ask. It makes the way short, and it keeps the crowd away from your own servers."
hook: "One kitchen far away, and a small Sticky with a copy of the menu in every city. The neighbours do not walk to Mumbai to read it."
links: "connections: the greeting costs the same number of trips, but short ones; dns: how a customer is led to the nearest edge; caching: the same idea inside your own house; blob-storage: where the originals of pictures and videos live; d-video: a whole design that would be impossible without a CDN"
terms: "CDN = content delivery network, servers in many cities that answer in your name; edge = one of these places, also called a point of presence; origin = your own servers, where the true content is; cache key = the parts of a request that decide whether two requests may share a copy; purge = telling the edges to forget a copy; origin shield = one cache in the middle that all edges ask before the origin; signed URL = an address with an end time and a signature, so that only the invited can use it; ETag = a short mark for one version of a file"
docs: "HTTP caching, RFC 9111 | https://rfc-editor.org/rfc/rfc9111.html; Cache-Control for stale content, RFC 5861 | https://rfc-editor.org/rfc/rfc5861.html; Targeted cache control, RFC 9213 | https://www.rfc-editor.org/rfc/rfc9213.html; Use signed URLs, Amazon CloudFront | https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-signed-urls.html; Instant purge, Cloudflare 2024 | https://blog.cloudflare.com/instant-purge/"
---
```scene alt="On the left, far away on a hill, a house with the word Mumbai. In Delhi and in Chennai a small yellow Sticky stands beside a customer and holds out the menu. An arrow leads from Mumbai to each: one copy each."
const g=night({moon:440}); house(18,g,64,84); text(50,g-96,'Mumbai',{size:15,b:1,c:'ink'}); [[205,'Delhi',0],[365,'Chennai',4]].forEach(([x,n,i])=>{ sticky(x,g,{look:'r',mood:'happy',pose:'give',label:n}); person(x+72,g,{i,look:'l',pose:'hold'}); }); arrow([88,130],[192,140],{bend:-.35,dash:1,c:'y'}); arrow([88,112],[352,140],{bend:-.3,dash:1,c:'y'}); text(300,34,'one copy each',{size:15,c:'y'});
```

::: why
Two walls stand in the way, and neither can be bought away. The first is **distance**: light in glass needs time, and no server is near everybody. The second is **the width of your own door**. At Dabba's ten-city peak 50,000 menus a second are opened. With its pictures each weighs 100 KB (the assumption from [estimates](@estimates)), so that is 50,000 × 100 KB = 5 GB a second, or 40 gigabits. You do not want to push all that out of one building.

One fact helps against both: almost all of these people want **the same bytes**. So send the bytes to the city once, and let the city share them.
:::

::: talk
bhola: The photo of my paneer is slow in Chennai.
juhi: It travels 1,000 kilometres. For every customer.
sticky proud: I could stand in Chennai. I only need one copy.
gadbad grin: And when the paneer gets a new photo?
:::

## A copy on every corner | the edge | the first one waits, the neighbours do not

A **CDN** (content delivery network) owns servers in many cities, called **edges**. [DNS or anycast](@dns) leads each customer to a near one. The edge looks for a copy. If it has one, it answers. If not, it fetches the file from the **origin**, your own servers, keeps a copy and passes it on. This is the *pull* way, and you upload nothing.

```arch alt="In three steps: customers ask the distant origin directly, then edges in each city answer, then a shield stands between the edges and the origin." gx=70
step "Everybody walks to Mumbai. Long way for them, wide door for you."
a*3: person "Delhi" @0,0
b*3: person "Kolkata" @0,1
c*3: person "Chennai" @0,2
o: app "Origin" "Mumbai" @3,1
a -> o {till=1}
b -> o {till=1}
c -> o {till=1}
step "An edge in each city keeps copies. The first customer in a city waits for the long way, the next ten thousand do not."
x: cdn "Edge Delhi" @1,0
y: cdn "Edge Kolkata" @1,1
z: cdn "Edge Chennai" @1,2
a -> x
b -> y
c -> z
x ~> o {till=2}
y ~> o {till=2}
z ~> o {till=2}
step "Three edges mean three first times, 300 edges mean 300. A shield in the middle asks the origin once for all of them."
s: cache "Shield" "one for all" @2,1
x ~> s
y ~> s
z ~> s
s ~> o "once"
```

Count what the origin feels. A photo may be kept for 60 seconds, and 300 edges are busy with it. Without a shield the origin gets up to 300 requests a minute for it, no matter how many millions look at it. With a shield: one. A good edge also **collapses** requests: if a thousand people ask in the same moment for a file that it does not have, it sends one request to the origin and lets the others wait for that answer.

There is also a *push* way: you upload files to the CDN before anybody asks. That suits a few very large files with a fixed premiere, like a film at midnight.

## May these two share a copy? | the cache key | too much in the key: no hits; too little: a leak

The edge must decide whether two requests are *the same question*. It compares a **cache key**, usually the host and the full address with everything behind the question mark. That sounds dull. It is the place where most CDN trouble starts.

```py run hl="IGNORED = || sorted("
from urllib.parse import parse_qsl, urlencode, urlsplit

IGNORED = {"utm_source", "fbclid", "session"}


def key(url: str) -> str:
    parts = urlsplit(url)
    kept = [p for p in parse_qsl(parts.query) if p[0] not in IGNORED]
    return f"{parts.path}?{urlencode(sorted(kept))}"


asked = [
    "/photos/paneer.jpg?w=400&fmt=webp",
    "/photos/paneer.jpg?fmt=webp&w=400",
    "/photos/paneer.jpg?w=400&fmt=webp&utm_source=mail",
    "/photos/paneer.jpg?w=400&fmt=webp&session=8f3a",
    "/photos/paneer.jpg?w=800&fmt=webp",
]
print(len(set(asked)), "copies when the whole address is the key")
print(len({key(url) for url in asked}), "copies with a clean key")
for k in sorted({key(url) for url in asked}):
    print("  ", k)
```

Five customers, two different pictures. With the raw address the edge walks to the origin five times.

The opposite mistake is worse. If the answer depends on something that is **not** in the key, people get each other's answers. If the page changes with the language, the language must be in the key. The origin says so with the header `Vary: Accept-Language`, and it is better to put it openly into the path: `/en/menus/7`.

::: gadbad Whose address is this?
To make the site faster, somebody sets a rule at the CDN: *keep everything under `/account` for 5 minutes*. Asha opens `/account/addresses`. Ten seconds later Ravi opens the same page. What does he see?
---
Asha's home address. The path is the same, the login is in a cookie, and the cookie is not in the key. So for the edge it is the same question. For five minutes everybody in this city sees Asha's address.

What protects you:
- The origin marks personal answers with `Cache-Control: private` or `no-store`. The HTTP standard forbids shared caches to keep them. But a rule at the CDN that says "keep everything" can overrule it, so do not write such rules for paths with people in them.
- Keep public and personal apart **by address**: `static.dabba.example` may be cached, `api.dabba.example` is not.
- Test it like Ravi: two accounts, same page, one after the other.
:::

## How long may a copy live? | Cache-Control | the answer itself says how long it is good

The origin decides with one header on each answer.

```http
GET /photos/paneer.3f9c1a.jpg HTTP/1.1

HTTP/1.1 200 OK
Cache-Control: public, max-age=31536000, immutable

GET /menus/7 HTTP/1.1

HTTP/1.1 200 OK
Cache-Control: no-cache
CDN-Cache-Control: max-age=60, stale-while-revalidate=30
ETag: "v118"

GET /account/addresses HTTP/1.1

HTTP/1.1 200 OK
Cache-Control: private, no-store
```

- `max-age`: seconds in every cache, the browser included.
- `CDN-Cache-Control` (RFC 9213, 2022): the same words, but only for the edge, where you can still take a copy back. In a browser you cannot. Not every CDN knows it. The older way is `s-maxage=60` in `Cache-Control`, for all shared caches.
- `private`: only the customer's own browser may keep it. `no-store`: nobody may.
- `no-cache` does **not** mean "do not keep". It means "keep it, but ask me before you use it". For this question there is the **ETag**, a mark for one version: the cache asks "still v118?", and the origin answers `304 Not Modified` with no body.

And `stale-while-revalidate`? It removes the wait of the unlucky one who comes when a copy has expired:

```time unit=s max=120 alt="A copy is fresh for 60 seconds. For the next 30 seconds the old copy is still given out while the edge fetches a new one. After that a customer has to wait for the origin."
"The copy" 0..60 "fresh" g
60..90 "old, but given out" y
90..120 "too old" r
"A customer comes" 60..90 "served at once" y
90..120 "has to wait" r
```

It does not go together with `s-maxage`: by the standard, that word forbids shared caches to give out an old copy, and some CDNs obey.

Its brother `stale-if-error` lets the edge give out an old copy when the origin answers with an error. A menu from ten minutes ago is much better than an error page, and your site survives a short failure of your own servers.

## The photo has changed | purge | give new things new names, and purge the rest

::: trade How do you get rid of an old copy?
- A new name for each version: `paneer.3f9c1a.jpg`, where the letters come from the content | old and new never mix, copies may live for a year, browsers included | the page that contains the name must be fresh | pictures, scripts, styles, videos
- A short life | nothing to build, heals itself | up to a minute of old content, and steady work for the origin | menus, lists, front pages
- **Purge**: call the CDN and say "forget this" | fresh within seconds | one more call that can fail, and it does not reach browsers | mistakes, legal demands, news
:::

Purging by single address is not enough in practice: the price of paneer stands on the kitchen's page, in the list of the city and in the search result. So you put **tags** on answers (`Cache-Tag: kitchen-7`) and purge a tag. Cloudflare wrote in 2024 that half of such purges are done everywhere on its network in less than 150 ms. Others take seconds. Design so that a minute of delay is ugly and not dangerous.

::: trap The price that must be right
A copy at the edge is for *looking*. The moment money moves, the order service reads the price from its own database and shows it before the customer pays. If a wrong copy can cost money, the design is wrong, not the CDN.
:::

## Not for everyone | signed URLs | the ticket is in the address

Kitchens upload bills, customers pay for cooking videos. They should come from a near edge, but only for those who may. The edge does not know your customers and must not ask your database each time. So your server writes a **ticket into the address**: what, until when, and a signature. The edge can check it alone.

```py run type hl="hmac.compare_digest || now < int(expires)"
import hashlib
import hmac

SECRET = b"known to our server and to the edge"


def mark(path: str, expires: str) -> str:
    text = f"{path}|{expires}".encode()
    return hmac.new(SECRET, text, hashlib.sha256).hexdigest()


def sign(path: str, expires: int) -> str:
    return f"{path}?expires={expires}&sig={mark(path, str(expires))}"


def allowed(url: str, now: int) -> bool:
    path, query = url.split("?")
    expires, sig = (part.split("=")[1] for part in query.split("&"))
    good = hmac.compare_digest(sig, mark(path, expires))
    return good and now < int(expires)


url = sign("/videos/biryani.mp4", expires=1_000)
print(url[:52] + "...")
print("in time:  ", allowed(url, now=900))
print("too late: ", allowed(url, now=1_001))
print("other film:", allowed(url.replace("biryani", "secret"), now=900))
```

This model uses one shared secret. CloudFront uses a pair of keys: you sign with the private one, and the edge holds only the public one, so a stolen edge cannot write tickets.

Two things to know. Whoever has the address has the film, so keep the time short. And CloudFront looks at the clock when a request *begins*: a download that has started may finish, but a player that fetches a film in pieces needs a ticket that lasts until the last piece.

::: note Even when nothing may be kept
A CDN helps personal requests too. TCP and TLS are greeted near the customer, and the edge has a warm connection to you, as you counted in [connections](@connections). It also stands in front in an attack: a flood that would fill your door is spread over hundreds of places.
:::

::: draw Paneer in Chennai
Draw what happens when a customer in Chennai opens a kitchen's page with a menu, a photo and the line "Hello Asha, your usual?". Mark for each of the three: which cache may keep it, for how long, and what happens on a miss.
---
```arch alt="The page's photo comes from the edge for a year, the menu from the edge for a minute, and the greeting passes through the edge to the origin every time." gx=110
u: client "Asha's phone" @0,1
e: cdn "Edge Chennai" "photo: 1 year\nmenu: 60 s" @1,1
s: cache "Shield" "asks once" @1,0
b: blob "Photos" @0,0
o: app "Origin" "menu, greeting" @2,1
u -> e "all"
e ~> s "only on a miss"
s ~> b "photo"
s ~> o "menu" {hv}
e -> o "greeting" {c=g}
```
The page is cut into a part for all and a part for one. That cut is most of the work in using a CDN well: the shared part comes from the corner, and the small personal part follows a moment later.
:::

::: quiz The menu page is slow for the first visitor each minute, right after the copy has expired. What helps, without showing menus older than 90 seconds?
- [ ] `CDN-Cache-Control: max-age=90`
- [x] `CDN-Cache-Control: max-age=60, stale-while-revalidate=30`
- [ ] A purge every 60 seconds
---
For 30 seconds after the end the edge still gives out the old copy and fetches the new one in the background, so on a busy page nobody waits. With `max-age=90` somebody still waits, only every 90 seconds. A purge makes the next visitor wait every time.
:::

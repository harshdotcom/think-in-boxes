---
title: "Blob storage: big things go next door"
key: Blob storage
lead: "Photos, films and backups do not belong in the database. They go into an object store: a key, a heap of bytes, very cheap and very safe. The database keeps only the note that says where."
hook: "Ledger can carry the thali photo. But as long as Ledger carries it, nobody gets an answer about anything else. A cloakroom takes the big thing and gives you a small ticket."
links: "cdn: who brings the photo to the customer, so that the store hardly notices; sharding: how the store spreads billions of keys; d-video: a design that lives on this lesson; d-drive: files in pieces, and the same file only once; auth: a presigned address is a permission you can hand on"
terms: "blob = a large lump of bytes that nobody looks into, short for binary large object; object store = a service that keeps blobs under keys and is spoken to over HTTP; presigned URL = an address with an end time and a signature, which allows exactly one kind of access; multipart upload = sending one large object in independent parts; erasure coding = adding computed pieces, so that lost pieces can be calculated again; durability = the chance that data still exists after a year; metadata = the small facts about a big thing"
docs: "Presigned URLs, Amazon S3 user guide | https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-presigned-url.html; Multipart upload limits, Amazon S3 user guide | https://docs.aws.amazon.com/us_en/AmazonS3/latest/userguide/qfacts.html; Erasure Coding in Windows Azure Storage, USENIX ATC 2012 | https://www.usenix.org/system/files/conference/atc12/atc12-final181_0.pdf; Data protection in Amazon S3 | https://docs.aws.amazon.com/AmazonS3/latest/userguide/DataDurability.html"
---
```scene alt="Ledger, dizzy, stands on the left under a huge photo of a thali. On the right is a cloakroom shelf with numbered boxes, and Juhi holds up a small ticket with the number 4."
const g=night({moon:440}); ledger(80,g,{look:'r',mood:'dizzy'}); box(22,40,116,76,'',{fill:'paper'}); circle(80,78,30,{fill:'steel'}); circle(68,70,8,{fill:'o'}); circle(90,68,8,{fill:'g'}); circle(82,90,9,{fill:'y'}); juhi(205,g,{look:'r',mood:'happy',pose:'up',hold:'4'}); shelf(290,118,['1','2','3',['4','y']],{w:42,h:40}); shelf(290,176,['5','6','7','8'],{w:42,h:40}); line(290,180,290,g); line(458,180,458,g); arrow([238,60],[410,72],{bend:-.18,c:'y'});
```

::: why
There are two kinds of bytes. Small **facts**, which are asked in many ways, joined, counted and changed. And large **lumps**, which nobody looks into: they are stored whole and fetched whole.

A database treats every byte as a precious fact. It keeps it in memory, writes it to the log, sends it to every copy and puts it into every backup. For a row of 200 bytes that is right. For a photo of 3 MB it pays that price 15,000 times over, and throws thousands of useful rows out of memory to make room.
:::

If one order in twenty comes with a photo of 3 MB, Dabba at ten cities gets 200,000 photos a day. That is 600 GB a day, **219 TB** a year. All orders of the same year, at 1 kB each, are 1.5 TB. The lumps are 150 times larger than the facts, and are asked one single question.

## A key and a heap of bytes | the object | put it, get it, delete it, never edit the middle

```http
PUT /dabba-photos/orders/812/k7Qm2.jpg HTTP/1.1
Content-Type: image/jpeg
Content-Length: 3145728

HTTP/1.1 200 OK
ETag: "9b2cf535f27731c974343645a3985328"
```

That is nearly the whole language. A **bucket** has a name, and in it each **key** has an object. The slashes are only letters in the key: there are no folders, although the tools show some. An object is replaced as a whole or not at all, and that is why such a store can be so large and so cheap: nothing has to be kept in step *within* an object.

::: trade Three ways to keep bytes
- **Block storage** (a disk over the network) | fast small changes anywhere | belongs to one machine at a time, mostly, and you pay for its full size | under a database
- **File storage** (a shared drive) | folders, many machines, change the middle | the folders must be kept in step, so it is slower and dearer when it is huge | old programs that need real files
- **Object storage** | no limit you will meet, cheapest, reachable by HTTP | slower to the first byte than a disk, no changes in the middle | photos, films, backups, logs, data for analysis
:::

## Past your servers | presigned | your server signs a ticket, the bytes go direct

The simple way is to send the photo to your service, which passes it on. Then every byte comes past you twice, and one slow phone holds a server for a minute. Better: your service only checks *who* it is and writes a **ticket**.

```seq alt="The phone asks the service for a ticket. The service writes a pending row and signs an address. The phone sends the photo straight to the store, then tells the service, which checks it and marks the row ready."
actors: p "Phone" client, a "Photo service" app, d "Ledger" db, b "Object store" blob
p -> a: photo for order 812, 3 MB, jpeg
a -> d: insert photo k7Qm2, pending
a -> a: sign the address, 5 minutes
a --> p: PUT here
p -> b: 3 MB, straight
b --> p: 200
p -> a: finished
a -> b: is it there? how large?
a -> d: k7Qm2 is ready
a --> p: thank you
```

How can the store trust an address that comes from a phone? By a signature. Your service and the store share a secret. The service calculates a check value over everything that must not change, and the store calculates it again:

```py run type hl="return hmac.new || if now > expires || compare_digest"
import hashlib
import hmac

SECRET = b"known to the service and the store only"


def seal(method: str, key: str, expires: int) -> str:
    text = f"{method}\n{key}\n{expires}".encode()
    return hmac.new(SECRET, text, hashlib.sha256).hexdigest()[:16]


def store_checks(
    method: str, key: str, expires: int, sign: str, now: int
) -> str:
    if now > expires:
        return "403 too late"
    if not hmac.compare_digest(sign, seal(method, key, expires)):
        return "403 not what was signed"
    return "200"


key, end = "orders/812/k7Qm2.jpg", 1300
sign = seal("PUT", key, end)
print(store_checks("PUT", key, end, sign, now=1100))
print(store_checks("PUT", key, end, sign, now=1400))
print(store_checks("PUT", key, 9999, sign, now=1400))
print(store_checks("GET", key, end, sign, now=1100))
```

Extending the time breaks the signature, and so does turning a `PUT` into a `GET`. Real stores sign more: the host, the date, some headers.

::: trap The ticket is as good as the key
Whoever *has* a presigned address may use it: from a log file, from a chat, from a screenshot. With S3 it can be valid for up to seven days, and used again and again until then. A second `PUT` replaces the first. So: minutes and not days, one fixed key chosen by *you* (never a file name from the customer), and sign the size and the type too, or somebody will upload a film.
:::

## In parts | multipart | many parts, side by side, repeat only the lost one

A film of 2 GB over a phone connection will break at 80%. A **multipart upload** cuts it. Each part travels alone, in any order, several at once, and the store joins them at the end.

```time unit=s max=60 alt="Four parts are sent side by side. Part 3 breaks after ten seconds and is sent again. At the end one call joins all parts." cap="Part 3 breaks. Only part 3 is repeated."
"part 1" 0..22 "part 1" b
"part 2" 0..25 "part 2" b
"part 3" 0..10 "broken" r
"part 3" 13..36 "again" g
"part 4" 0..21 "part 4" b
"join" 38..43 "" y
at 43 "complete"
```

S3's limits, as of December 2026: up to 10,000 parts of 5 MiB to 5 GiB each, so an object can have up to 48.8 TiB.

::: exercise How large must a part be?
You want to upload a backup of 1 TiB. What is the smallest part size that works? You have four connections of 25 MiB a second each. How long does it take, and what do you lose if one part breaks at the very end?
---
1 TiB is 1,048,576 MiB. Divided by 10,000 parts, that is **105 MiB** for each part at least. Take 128 MiB, which makes 8,192 parts.

Four connections carry 100 MiB a second: 1,048,576 / 100 is about 10,500 seconds, close to **three hours**. If a part breaks, you repeat 128 MiB, about five seconds on one connection. A single `PUT` would have to repeat all three hours, and S3 does not even accept one above 5 GiB.

One more thing: parts of an upload that was never finished stay in the bucket, invisible in the list, and you pay for them. Set a rule that throws them away after some days.
:::

## Safe without three copies | erasure coding | any six of nine pieces give the whole back

Disks die every day in a large store. Three full copies are safe and cost three times the space. There is a cleverer way, and its smallest form is one line of mathematics: the exclusive or.

```py run
from functools import reduce

pieces = [b"PANEER", b"THALI ", b"FOR 2 "]


def xor(parts: list[bytes]) -> bytes:
    columns = zip(*parts)
    return bytes(reduce(lambda a, b: a ^ b, col) for col in columns)


extra = xor(pieces)
print("extra piece:", extra.hex())

lost = pieces.pop(1)
print("rebuilt:    ", xor([*pieces, extra]))
```

One extra piece replaces *any* lost one, and costs a third more space here. Real stores use codes (Reed-Solomon and its family) that calculate several different extra pieces. With **6 + 3**, an object is cut into six pieces, three more are calculated, and all nine go to different disks. Any six are enough.

```cells alt="Nine cells on nine disks. Six hold data, three hold computed pieces. Three are lost, and the six others are enough."
pieces | d1 {b} | d2 {r} | d3 {b} | d4 {b} | d5 {r} | d6 {b} | p1 {g} | p2 {r} | p3 {g}
disk | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9
> d2, d5 and p2 are gone (red). The six that are left are enough to calculate all nine again.
```

Is that as safe as three copies? Let us assume that each disk is lost with a chance of 1% before it can be repaired, and independently:

```py run
from math import comb


def loss(total: int, needed: int, p: float) -> float:
    chance = 0.0
    for gone in range(total - needed + 1, total + 1):
        ways = comb(total, gone)
        chance += ways * p**gone * (1 - p) ** (total - gone)
    return chance


codes = {"3 copies": (3, 1), "6 + 3": (9, 6), "12 + 4": (16, 12)}
for name, (total, needed) in codes.items():
    space, chance = total / needed, loss(total, needed, p=0.01)
    print(f"{name:9} space x{space:4.2f}   lost: {chance:.1e}")
```

With 6 + 3, nearly the same safety as three copies, at half the space. Real disks do not fail independently, since they share a rack, a cable and a building, so the pieces are spread over those as well. The price: to read a piece whose disk is down, six others must be read and calculated. Microsoft described in 2012 how Azure lowers this. It uses 12 data pieces and four extra ones, two of which cover only half of the data each. A single lost piece is then rebuilt from 6 others and not from 12, for 1.33 times the space. (The price of the trick: not *every* loss of four pieces can be repaired.) And new data is written as three plain copies first, and coded later, when nobody is waiting.

S3 says it is *designed for* 99.999999999% durability a year (eleven nines), and its standard class keeps an object in at least three separate zones. For ten million objects that means: one lost object in 10,000 years, on average.

::: trap Eleven nines against the wrong enemy
Durability protects you from broken disks. It does not protect you from `delete`, from a bug that overwrites a thousand photos, or from a stolen password. The store will keep your mistake with eleven nines. Against that: keep old **versions**, forbid deleting for some days, and keep a copy under another account.
:::

## The note in the database | metadata | the row first, the bytes second, then "ready"

The object store cannot answer "all photos of kitchen 7, newest first". That is a fact, so it lives in the database: owner, key, size, type, state. Now two stores must agree, and no transaction covers both.

```state alt="A photo row begins as pending. When the bytes are there it becomes ready. From ready it can be marked as deleted, and then a job removes the bytes. A pending row that is too old is cleaned up."
[*] @0,0
p: state "pending" "row, perhaps no bytes" @1,0
r: state "ready" "row and bytes" @2,0
d: bad "to delete" "nobody sees it" @2,1
g: final "gone" @1,1
[*] -> p
p -> r "bytes checked"
r -> d "delete"
d -> g "job ran"
p -> g "older than a day"
```

::: gadbad The phone goes into the tunnel
The photo is in the store. Before the phone can say "finished", the train enters a tunnel, for ever. What is in your two stores now? And would it be better to upload first, and write the row afterwards?
---
The row says *pending*, and the bytes are there. Nobody sees the photo, and nothing is broken. A job that looks at pending rows after some minutes can ask the store "is it there?" and finish the work, or clean up both. Many stores can also send an event for each new object, so you do not depend on the phone at all.

The other order is worse. Bytes without a row are **orphans**: no list in your system names them, and you pay for them for ever. To find them you would have to compare the whole bucket with the whole table. So the rule: *the row comes first and goes last*.
:::

::: bhola The wrong photo
"That is not my thali! That is Mira's! Take it away, everywhere, now, and put the right one!" You replace the object under the same key. Half of the customers still see the old one. Why, and what would you do from the beginning?
---
The [CDN](@cdn) and the browsers have copies under the same address, and may use them until they end. So never change an object: **a new photo gets a new key**, `k7Qm2` becomes `p3Xw9`, and the row points to the new one. Then every copy can live for a year, because it can never be wrong. To take the old one *away*, delete it and tell the CDN to forget that address. A browser that already has it will keep it. Say that to Bhola honestly.
:::

::: draw From camera to customer
Draw the whole way of a photo: upload, a job that makes three smaller sizes, and thousands of customers who look at it. Which boxes carry the bytes, and which only know about them?
---
```arch alt="The phone gets a ticket from the service and uploads to the object store. The store triggers a resizing worker. Customers load photos through the CDN from the object store. The database holds only rows." gy=54
p: client "Phone" @0,0
a*3: app "Photo service" "signs tickets" @1,0
d: db "Ledger" "rows only" @2,0
b: blob "Object store" "all the bytes" @1,1
w: worker "Resizer" "three sizes" @2,1
n: cdn "CDN" @1,2
c: client "Customers" @0,2
p -> a "ticket"
a -> d
p -> b "3 MB" {from=b to=l}
b ~> w "new object"
w -> b "small ones"
w ~> d "ready"
n -> b "once"
c -> n
```
Bytes: phone, store, resizer, CDN, customers. Your service and Ledger never touch a single pixel. That is the reason why both can stay small. One trap: the small pictures are new objects too. Let the store call the resizer only for the originals, or it will resize its own work for ever.
:::

::: quiz A store codes with 6 + 3. Two disks with pieces of your photo are down at this moment. What happens when a customer asks for it?
- [ ] An error, until the disks are back
- [x] The photo comes, but a little work is needed to calculate the missing pieces
- [ ] The photo comes with holes
---
Any six of the nine pieces are enough, and seven are left. If the lost ones held data, they are calculated from the others while the customer waits a moment.
:::

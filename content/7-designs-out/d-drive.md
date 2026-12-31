---
title: "Design a drive: one folder on every device"
key: File sync
lead: "Save a file on the laptop, and a moment later it is on the phone. Behind that small wonder stand pieces of files, a list of changes, and one hard question: what if both changed?"
hook: "Juhi changed one page of a thick book. The runner carries only that page. The other copies of the book take it in, and nobody carries the book again."
links: "blob-storage: where the pieces lie, and how a phone sends them past your servers; realtime: the line that says look again; crdts: how to merge what this design refuses to merge; d-editor: when many people type into one file at the same moment; o-filesystem: files and folders as objects in code"
terms: "block = a piece of a file, stored under the hash of its content; content address = a name calculated from the bytes, so equal bytes have equal names; deduplication = keeping equal pieces only once; content-defined chunking = cutting where the content says so, and not after a fixed number of bytes; journal = the numbered list of all changes in a folder; cursor = the number of the last change a device has seen; conflicted copy = a second file with the other person's version"
docs: "Streaming File Synchronization, Dropbox 2014 | https://dropbox.tech/infrastructure/streaming-file-synchronization; Testing sync at Dropbox, with the three trees | https://dropbox.tech/infrastructure/-testing-our-new-sync-engine; Inside the Magic Pocket, Dropbox 2016 | https://dropbox.tech/infrastructure/inside-the-magic-pocket; FastCDC, USENIX ATC 2016 | https://www.usenix.org/conference/atc16/technical-sessions/presentation/xia"
---
```scene alt="On the left Juhi stands beside a thick book with ten pages, one of them yellow. A runner carries a single yellow page to the right, where a phone and a laptop each hold the same book with an empty place."
const g=night({moon:240}); juhi(52,g,{look:'r',pose:'point',mood:'happy'}); for(let i=0;i<8;i++) box(92,g-20-i*15,70,13,'',{fill:i==4?'y':'paper',r:2}); person(236,g,{i:2,look:'r',pose:'carry',mood:'happy'}); box(258,g-74,46,30,'p. 5',{fill:'y',size:14}); arrow([308,g-60],[352,g-60],{c:'soft'}); for(const x of [366,424]) { for(let i=0;i<8;i++) box(x,g-20-i*15,46,13,'',{fill:i==4?'dark':'paper',r:2}); } text(128,g-146,'laptop',{size:14,c:'soft'}); text(389,g-146,'phone',{size:14,c:'soft'}); text(448,g-146,'office',{size:14,c:'soft'});
```

::: why
A file on two devices is two files. Nothing in nature keeps them equal: each can be changed while the other sleeps or has no signal. And the wire between them is slow. A film of 4 GB takes 27 minutes over a home connection that sends 20 million bits a second. So a sync service has two jobs. It must find out **the least that has to travel**. And it must remember enough of the past to tell *changed here* from *changed there*, and both from *changed in both places*.
:::

::: talk
bhola: I saved the menu on my laptop. Why is the old one on my phone?
juhi: Your phone was in a tunnel. It does not know yet.
bhola: And if I had changed it on the phone too?
gadbad grin: That is my favourite question.
:::

## Ask, then count | ask and count | many small news, few of them for each device

| Question | Answer (assumed) | What follows |
| --- | --- | --- |
| Whose files? | 100 million people, 5 GB each, two devices | half an exabyte |
| How many changes? | 20 million people a day, ten files each | a list of changes, mostly appended |
| How large may a file be? | 50 GB | never send it in one piece |
| How fast must it appear elsewhere? | within some seconds, if online | somebody must tell the devices |
| Without a connection? | reading and changing must work | two versions of the truth, sometimes |
| May a file ever be lost? | never, not even in a conflict | when in doubt, keep both |

```py run
users, active, changes = 100e6, 20e6, 10
online = users * 2 / 5  # two devices each, one in five is awake

rate = active * changes / 86_400
print(f"files kept          {users * 5e9 / 1e15:9,.0f} PB")
print(f"changes             {rate:9,.0f} a second, peak {rate * 3:,.0f}")
print(f"list of changes     {active * changes * 500 / 1e9:9,.0f} GB a day")
print(f"asking every 30 s   {online / 30:9,.0f} questions a second")
print(f"open lines          {online / 1e6:9,.0f} million")
print(f"machines for them   {online / 100_000:9,.0f} with 100,000 lines each")
```

Look at the fourth line. If every device asks twice a minute "anything new?", that is 1.3 million questions a second for 2,300 changes. Almost every answer is "no". So the devices will [hold a line open](@realtime) and wait to be told.

And notice that there are two very different things to keep. The bytes: enormous, never changed in the middle, boring. The list of files and changes: small, busy, and it must be exactly right. They belong in two different stores.

## The list before the bytes | the contract | tell the hashes first, then send only what is missing

A file becomes a list of **blocks**. Each block is stored under the hash of its bytes, for example SHA-256. That is a **content address**: equal bytes have the same name, wherever they come from. Dropbox described exactly this in 2014, with blocks of 4 MB, and so do we.

```seq alt="The laptop commits a list of three hashes based on version 7. The metadata service says that h9 is missing. The laptop sends h9 to the block store and commits again. The service writes version 8 and tells the phone that folder 12 has news. The phone asks for changes after 7, gets the list, and fetches only h9."
actors: l "Laptop" client, m "File service" app, d "Journal" db, b "Block store" store, p "Phone" client
l -> m: menu.pdf = h1 h9 h3, made from version 7
m -> d: which of these are here?
m --> l: h9 is missing
l -> b: h9, 4 MB
l -> m: the same commit again
m -> d: version 8, only if 7 is still the newest
m --> l: done, change 8
m ->> p: news in folder 12
p -> m: folder 12, what came after 7?
m --> p: change 8: menu.pdf = h1 h9 h3
p -> b: h9, please
```

Three quiet beauties. If the line breaks after 900 of 1,000 blocks, the next try sends 100. If a colleague already has the same file in the folder, *nothing* is sent. And the message to the phone carries no content: it only says **look again**. If it gets lost, the next one, or the next start, repairs it, because the phone knows its own **cursor**: the last change it has seen.

```er alt="A folder has many files and a last change number. A file has many versions, each with a change number and a list of block hashes. A device keeps a cursor for each folder. Blocks are named by their hash."
table folders @0,0
id bigint PK
last_change bigint
table files @1,0
id bigint PK
folder_id bigint FK
parent_id bigint FK
name text
newest bigint
table versions @2,0
folder_id bigint PK
change bigint PK
file_id bigint FK
blocks text[]
made_from bigint
table cursors @0,1
device_id bigint PK
folder_id bigint PK
change bigint
table blocks @2,1
hash char(64) PK
bytes int
dying_since timestamptz
folders 1--0..* files "holds"
files 1--1..* versions "has"
folders 1--0..* cursors "seen by"
versions 0..*--0..* blocks "lists"
```

Why does a file have an `id`, when its path is unique anyway? Because people **move** things. With an id, moving a folder of 100,000 files changes one `parent_id`. With paths as names it is 100,000 deletions and 100,000 additions, and if the line breaks between the two halves, the files look lost. The versions of one folder stand in one numbered **journal**. A shared folder is its own journal, with its own number, so everyone who shares it reads the same list.

## Where to cut | chunks | let the content choose the cut, or one letter shifts them all

::: predict A text file of 40 MB is cut every 4 MB. You add one word at the very beginning. How many of the ten blocks are new?
---
All of them, and there is an eleventh. Every byte moved a little to the right, so every block begins and ends elsewhere, and every hash is different. The file is almost the same, and you send it all.
:::

The cure is **content-defined chunking**. Slide a small window over the bytes and calculate a hash of only the last few of them. Cut where this hash looks special, for example where its first six bits are zero. The cut now belongs to the *text around it*, not to a position. It moves along with the text.

```py run type hl="h = ((h << 1) + GEAR[byte]) & MASK || h >> 26 == 0"
import random

random.seed(3)
GEAR = [random.getrandbits(32) for _ in range(256)]
MASK = 2**32 - 1


def fixed(data: bytes, size: int = 80) -> list[bytes]:
    return [data[i : i + size] for i in range(0, len(data), size)]


def by_content(data: bytes, low: int = 16, high: int = 320) -> list[bytes]:
    parts, start, h = [], 0, 0
    for i, byte in enumerate(data, 1):
        h = ((h << 1) + GEAR[byte]) & MASK  # forgets what is 32 bytes old
        size = i - start
        if (size >= low and h >> 26 == 0) or size == high:
            parts.append(data[start:i])
            start = i
    return [*parts, data[start:]]


old = random.randbytes(40_000)
new = b"Namaste! " + old
for cut in (fixed, by_content):
    known = set(cut(old))
    send = [part for part in cut(new) if part not in known]
    print(f"{cut.__name__:<11}{len(known):4} pieces, new {len(send):4}, "
          f"to send {sum(map(len, send)):6,} bytes")
```

```cells alt="With fixed cuts, adding one letter in front changes all four blocks. With cuts chosen by content, only the first block changes and the three others keep their names." cw=92
before | abcd {b} | efgh {g} | ijkl {y} | mnop {v}
fixed cuts | Xabc {r} | defg {r} | hijk {r} | lmno {r} | p {r}
cut by content | Xabcd {r} | efgh {g} | ijkl {y} | mnop {v}
> red has a new hash and must be sent again
```

::: trade How do you cut a file?
- Fixed blocks of 4 MB | very little work, and a simple index | an insertion at the front changes every block after it | photos, films, archives: they are replaced, seldom edited in the middle
- Cut by content | insertions cost one or two blocks | every byte goes through a hash, and sizes vary. FastCDC (2016) is one of several papers that make it cheaper | backups, texts, images of virtual machines
- No blocks, whole files | nothing to put together again | a small change sends everything, a broken line starts again | small files
:::

::: trap One pool of blocks for the whole world
If all customers share one pool, the same film is stored once, not a thousand times. Tempting. But then the answer "I already have h9" tells a stranger that *somebody* owns this file. And if the hash alone is enough to get it into my folder, a leaked hash is a leaked file. So ask "is it here?" only within what this person may see already, or let them send the bytes anyway and drop the duplicate quietly. You save less, and nobody can knock on walls.
:::

## Let it grow | boxes | bytes one way, the list the other way

```arch alt="The design grows in five steps: first one server with its disk, then bytes go directly to a block store, then a line to tell the devices, then the journal is split by folder, then slow work goes to a queue." gx=70
step "One server takes files and keeps them on its disk. Fine for an office."
l: client "Laptop" @1,0 {icon=web}
p: client "Phone" @1,2 {icon=phone}
f: app "File service" "folders, versions" @2,0
d: db "Journal" "every change" @3,0 {till=3}
l -> f
f -> d {till=3}
step "Bytes are large and boring. They go directly to a block store, with a signed ticket. The service handles only lists of hashes."
b: store "Block store" "hash to bytes" @0,1
l -> b "blocks" {from=l to=t}
b -> p "blocks" {from=b to=l}
step "The phone must hear about it. It holds a line, and the message only says: look again."
n*3: gate "Notifier" "open lines" @2,2
f ~> n "folder 12"
n ~> p "look again"
step "100 GB of changes a day are too many for one database. A folder is always read as a whole, so split by folder."
d2*3: db "Journals" "split by folder" @3,0
f -> d2
step "Previews, virus checks and throwing old blocks away can wait."
q: queue "Patience" @3,1
w: worker "Workers" "preview, scan, clean" @3,2
f ~> q {from=r to=l}
q -> w
w -> b "read, clean" {from=b to=b}
```

Why by folder and not by person? Because the journal of a shared folder must be **one** numbered list. One database writes it, in one order. If it were split by person, a change in a folder of 50 colleagues would have to be written in 50 places, or not at all.

::: gadbad The block that was thrown away and needed
A file is deleted for good. Nobody uses block h7 any more, so the cleaner is about to remove it. In the same second, a laptop commits a new file with h7 in its list. The service looks: h7 is here, no need to send it. Then I let the cleaner finish. What does the customer have?
---
A file with a hole, and nobody will notice until it is opened. The mistake is that "look" and "delete" are two steps with a gap. So delete in two visits. First the cleaner writes `dying_since` on the block. A commit that wants to use h7 removes that mark **in the same transaction** in which it writes the version. Days later the cleaner comes back and deletes only what is *still* marked, checking and deleting the row in one transaction, and the bytes after that. Between the visits there is time enough even for a laptop that slept in the middle of an upload.
:::

## Changed here, there, or both | three trees | what is, what was agreed, what the others have

The program on the laptop wakes up. A file is in the cloud, but not on the disk. Is it **new there**, or was it **deleted here**? From these two facts you cannot know. You need a third: what did both sides agree on the last time? Dropbox calls the three pictures the *local*, the *synced* and the *remote* tree. The middle one plays the part of the merge base in Git.

| On this disk | Agreed last time | In the cloud | So | Do |
| --- | --- | --- | --- | --- |
| **8** | 7 | 7 | changed here | send |
| 7 | 7 | **8** | changed there | fetch |
| nothing | nothing | 7 | new there | fetch |
| nothing | 7 | 7 | deleted here | delete there |
| nothing | 7 | **8** | deleted here, changed there | keep the change |
| **8a** | 7 | **8b** | changed in both | keep both |

Cover the middle column with your hand, and look at lines three and four. They are the same. A program without the middle column will one day bring deleted files back, or delete new ones.

The last line is the **conflict**. The server finds it without any clock: each commit says from which version it was *made*, and is refused if a newer one is there. The slower device fetches the newer version and keeps its own under a second name.

```strip alt="Three panels. Bhola in a tunnel changes the price on his phone to 90. Juhi in the office changes the price on her laptop to 95 and it is saved as version 8. Then both files stand side by side: menu, and menu, Bhola's copy."
cap: No signal. Bhola changes version 7 on his phone.
const g=night({y:200,moon:0}); bhola(70,g,{look:'r',mood:'happy',pose:'hold',hold:0}); box(150,60,110,70,'dosa 90\nfrom 7',{fill:'paper',size:17});
---
cap: Juhi changes version 7 too. She is first: version 8.
const g=night({y:200,moon:0}); juhi(236,g,{look:'l',mood:'happy',pose:'point'}); box(40,60,120,70,'dosa 95\nfrom 7',{fill:'paper',size:17}); tick(140,56);
---
cap: Bhola's commit is refused. Both files stay, and a person decides.
const g=night({y:200,moon:0}); box(20,50,120,60,'menu\ndosa 95',{fill:'g',size:16}); box(160,50,124,60,"menu (Bhola's)\ndosa 90",{fill:'y',size:15}); bhola(90,g,{look:'r',mood:'doubt',pose:'think',k:.6}); juhi(210,g,{look:'l',mood:'calm',k:.6});
```

Why not merge? Because a drive does not know what the bytes mean. Two halves of two spreadsheets are not a spreadsheet. Merging needs an editor that understands its document, and that is [another design](@d-editor).

::: bhola "My nephew opened a strange mail"
"Now all my files are called `.locked`, on every device, and somebody wants money. Your sync was very quick this time!" Can you give him yesterday back?
---
Yes, because of two decisions made much earlier. Blocks are never changed, only added, so yesterday's bytes are still there if the cleaner waits long enough. And the journal is a list of every version, so "the folder as it was at change 81,204" is a question it can answer. Going back does not cut the journal off. It **appends** new versions that point to the old blocks, so that each device follows as usual. The price: old blocks must be kept for, say, 30 days, and that is storage you pay for. It is also a promise to write down: after 30 days, no more. And a sync is still not a [backup](@recovery): someone who holds the account can empty it, so deleting *for good* should wait too.
:::

## What they may ask next | defend | lost, doubled, too large, too many

::: ask A folder is shared by 10,000 people. What happens at one change?
One line in the journal, then up to 10,000 short messages, and then 10,000 devices ask at the same moment. The answer is the same for all with the same cursor, so a cache in front of the journal catches most of it. Spread the messages over some seconds, and let several changes within a second become one message. The blocks come from the store or a [CDN](@cdn), not from the file service.
:::

::: ask How do you encrypt this?
Most services encrypt each block on the wire and in the store, with keys they hold. Then deduplication and previews still work. If only the customer has the key, not even you can read the files. But then there are no previews, no search, no deduplication between people, and a lost key means lost files. That is a decision about the product, not a detail.
:::

::: ask A laptop comes back after a year. What does it do?
Its cursor is at change 7, the folder is at 2,000,000. Reading every change is wasteful, since most files changed many times. So the service may answer "your cursor is too old", and send the present list of files instead of the history. The three trees still work: the synced tree on the laptop says what was agreed a year ago.
:::

::: draw One changed page
Bhola changes one page of a file with 1,000 blocks, on a laptop, while his phone is off. Draw everything that travels, and to whom, until both devices are equal. Write the size on each arrow: tiny, or 4 MB.
---
```arch alt="The laptop sends a list of hashes to the file service, one block to the block store, and the commit again. Later the phone asks for changes after its cursor, gets the list, and fetches one block."
l: client "Laptop" @0,0 {icon=web}
f: app "File service" @1,0
p: client "Phone" "comes back later" @2,0 {icon=phone}
b: store "Block store" @1,1
l -> f "1. list, tiny\n3. again, tiny"
l -> b "2. one block, 4 MB" {from=b to=l}
p -> f "4. after 7?\n5. new list, tiny"
p -> b "6. one block, 4 MB" {from=b to=r}
```
With SHA-256, 1,000 hashes are 32 KB. No message was waiting for the phone, and none was needed: its cursor told it where to go on.
:::

::: quiz Why does each commit say from which version it was made?
- [ ] So that the server can calculate which blocks changed
- [x] So that the server can see, without any clock, that somebody else was quicker
- [ ] So that the file can be merged automatically
---
"Made from 7" and "the newest is 8" together mean: this person has not seen version 8. Comparing times would not tell you that, and [clocks on phones are wrong](@clocks) anyway. The blocks to send come from comparing hashes, and merging is something this design refuses to do.
:::

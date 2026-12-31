---
title: "LSM trees: write now, sort later"
key: LSM tree
lead: "A store that never changes a file. It collects writes in memory, puts them on disk as sorted files, and merges those files in the background. This is what lies inside Cassandra, RocksDB and Bigtable."
hook: "During the rush nobody walks to the cellar. Ledger writes a line in the notebook, puts the card in the tray, and when the tray is full, it goes down as one sorted box."
links: "indexes: the B-tree, the other answer to the same question; choose-store: wide-column and many key-value stores are built like this; event-logs: a log that is kept for its own sake; sketches: how a Bloom filter works inside; d-kv-store: this is what each of its machines runs"
terms: "write-ahead log = a file to which every change is appended before anything else happens; memtable = the newest writes, sorted, in memory; SSTable = a sorted file that is never changed again; tombstone = a note that says this key was deleted; compaction = merging sorted files into fewer ones; write amplification = bytes written to the disk for each byte the user wrote; Bloom filter = a small table of bits that can say for certain that a key is not in a file"
docs: "The Log-Structured Merge-Tree, O'Neil et al., 1996 | https://www.cs.umb.edu/~poneil/lsmtree.pdf; Bigtable, OSDI 2006 | https://static.googleusercontent.com/media/research.google.com/en//archive/bigtable-osdi06.pdf; WiscKey, ACM Transactions on Storage 2017 | https://research.cs.wisc.edu/wind/Publications/tos17-lu.pdf; Optimizing Space Amplification in RocksDB, CIDR 2017 | https://www.eecg.utoronto.ca/~stumm/Papers/Dong-CIDR-16.pdf"
---
```scene alt="Ledger writes into a long notebook with one hand. Beside it stands a tray with a few sorted cards. On the right, sealed boxes are stacked: small ones on top, large ones at the bottom."
const g=night({moon:240}); ledger(150,g,{look:'l',mood:'happy',pose:'point'}); const t=table(20,g,96,{h:50}); paper(28,t-46,64,44,3); const u=table(200,g,96,{h:50}); shelf(212,u-4,[['b','y'],['f','y'],['k','y']],{w:26,h:26,size:14}); arrow([302,u-18],[338,u-18],{c:'soft'}); box(372,g-118,44,24,'new',{fill:'o',size:13.5}); box(356,g-90,76,34,'older',{fill:'o',size:14}); box(340,g-52,108,52,'oldest',{fill:'o',size:15});
```

::: why
Appending to the end of a file is the cheapest way to write to a disk. Changing something in the middle is dear: a B-tree finds the page, reads it, changes 100 bytes and writes 8,000 back. On a spinning disk the arm must travel for each one. On an SSD, many small scattered writes cost extra work inside and wear it out.

So do not put a write in its final place. **Write it down now, sort it later**, many at a time. Later is cheap because two sorted lists can be merged by reading each of them once, from beginning to end. The price: until everything is merged, a key may be in one of several places.
:::

::: talk
ledger worried: 20,000 rider positions a second. And each one in its own place?
juhi: No. In any place. We sort them when the rush is over.
gadbad grin: And if I need to find one *during* the rush?
juhi think: That is the bill. Let us read it.
:::

## The path of a write | log, memory | one line in the log, one entry in memory, done

```arch alt="A write goes to the log and to the sorted table in memory. When that is full, it is written as a sorted file. Files are merged into larger files in the background." gy=44
step "A write is appended to the log on disk. After a crash, it can be read again."
w: client "Write" @0,0.5
l: log "Write-ahead log" "in order of arrival" @1,1
w -> l "1"
step "Then it goes into a sorted table in memory. Now the write is finished: no place was searched on the disk."
m: cache "Memtable" "sorted, in memory" @1,0
w -> m "2"
step "When the memtable is full (some MB), it is written to disk in one go: a sorted file, sealed for ever. The old log can go."
a*3: store "Level 0" "fresh SSTables" @2,0
m ~> a "flush"
step "A background job merges small files into larger ones, and throws old values away. That is compaction."
b: store "Level 1" "sorted, no overlaps" @3,0
c: store "Level 2" "ten times larger" @3,1
a ~> b "merge"
b ~> c "merge"
```

The sorted files are called **SSTables** (sorted string tables), a name from Google's Bigtable. The idea is older: the **log-structured merge-tree** was described in 1996 by Patrick O'Neil and others, for data that is written much more often than it is read.

## Sealed files | never changed | an update is a new entry, and so is a delete

A sealed file is a pleasure: it can be copied, cached and read by many threads without a lock, because it cannot change. But then how do you delete?

```cells alt="Three sources from new to old. The memtable has idli 45. The middle file has dosa deleted and vada 30. The oldest file has dosa 90, idli 40 and poha 35."
memtable | _ | idli 45 {g} | _ | _
newer file | dosa gone {r} | _ | _ | vada 30 {g}
older file | dosa 90 | idli 40 | poha 35 {g} | _
> green is the truth: the newest entry for a key wins.   Red is a tombstone: "deleted" is written down, too
```

A delete writes a **tombstone**. The old value is still there and takes space, until compaction meets both and throws them away.

Here is the whole idea in Python, small enough to read in one go:

```py run type as=lsm hl="self.log.append || for table in [self.memory, *self.files] || found = table.get(key) || merged.update(table)"
from collections.abc import Mapping

GONE = object()  # the tombstone


class Store:
    def __init__(self, room: int) -> None:
        self.room, self.looked = room, 0
        self.log: list[tuple[str, object]] = []
        self.memory: dict[str, object] = {}
        self.files: list[Mapping[str, object]] = []  # newest first

    def put(self, key: str, value: object) -> None:
        self.log.append((key, value))
        self.memory[key] = value
        if len(self.memory) == self.room:
            self.files.insert(0, dict(sorted(self.memory.items())))
            self.memory, self.log = {}, []

    def get(self, key: str) -> object:
        for table in [self.memory, *self.files]:
            self.looked += 1
            found = table.get(key)
            if found is not None:
                return None if found is GONE else found
        return None

    def compact(self) -> None:
        merged: dict[str, object] = {}
        for table in reversed(self.files):  # the newest comes last
            merged.update(table)
        live = {k: v for k, v in sorted(merged.items()) if v is not GONE}
        self.files = [live]
```

```py run after=lsm
shop = Store(room=2)
menu = {"dosa": 90, "idli": 40, "poha": 35, "vada": 30}
for dish, price in menu.items():
    shop.put(dish, price)
shop.put("idli", 45)
shop.put("dosa", GONE)

for dish in ["idli", "vada", "dosa", "pizza"]:
    shop.looked = 0
    print(f"{dish:6} {shop.get(dish)!s:5} looked in {shop.looked} places")

print("before:", [list(f) for f in shop.files])
shop.compact()
print("after: ", shop.files)
```

::: predict Which of the four questions is the worst, and why will it happen all the time in real life?
---
*pizza*: a key that does **not exist** has to be looked for in every single place. And it is common: "is this phone number already registered?" is mostly answered with no.

The cure is a **Bloom filter** for each file, a few bits for each key kept in memory. It says "certainly not here" or "perhaps here". With about ten bits for each key it is wrong in about 1 of 100 cases, and then you look once for nothing. So most missing keys never touch the disk. Bigtable did this in 2006.
:::

::: gadbad The plug
Gadbad pulls the plug. The memtable held 50,000 writes that were in no sorted file yet. Are they lost?
---
No, and this is what the log is for. After the restart, Ledger reads the log from the last flush on and fills the memtable again.

But look closely: "written to the log" may mean that the line is in the memory of the operating system. Only `fsync` forces it onto the disk, and that takes time. Many stores let you choose: **every** write waits for the disk, or once a second. The second is much faster, and a power cut may cost the last second, although the customers were told "saved". Know which one your store does. (Good stores collect many waiting writes into one `fsync`, a *group commit*.)
:::

## Compaction | compaction | merge often and read fast, or merge rarely and write fast

Merging decides everything. Two styles are common:

- **Levelled**: each level is one sorted run, about ten times larger than the one above. Below level 0, a key is in at most one file for each level.
- **Tiered** (*size-tiered*, *universal*): let several runs of the same size collect, then merge them into one of the next size.

```layers shape=pyramid alt="A pyramid of levels. The memtable at the top is the smallest, and each level below is ten times larger. The last one holds about nine tenths of everything."
"Memtable" "64 MB" y
"Level 1" "640 MB" o
"Level 2" "6.4 GB" o
"Level 3" "64 GB: about nine tenths of all data" o
```

Let us count both styles, with runs that grow four times from level to level:

```py run
def levelled(flushes: int, grow: int = 4) -> tuple[int, int]:
    levels, written = [0], 0
    for _ in range(flushes):
        carry = 1
        for i in range(99):
            if i == len(levels):
                levels.append(0)
            levels[i] += carry
            written += levels[i]  # the whole run is written again
            if levels[i] < grow ** (i + 1):
                break
            carry, levels[i] = levels[i], 0
    return written, sum(1 for size in levels if size)


def tiered(flushes: int, grow: int = 4) -> tuple[int, int]:
    levels, written = [0], flushes
    for _ in range(flushes):
        levels[0] += 1
        for i in range(99):
            if levels[i] < grow:
                break
            if i + 1 == len(levels):
                levels.append(0)
            written += grow ** (i + 1)  # merge four runs into one
            levels[i], levels[i + 1] = 0, levels[i + 1] + 1
    return written, sum(levels)


print("            each byte is written    runs to look in")
for style in (levelled, tiered):
    written, runs = style(1023)
    times = written / 1023
    print(f"{style.__name__:10} {times:16.1f} times {runs:14}")
```

This is after 1,023 full memtables. Levelled writes more than twice as much, and has a third of the places to look in.

::: trade How eagerly do you merge?
- Levelled | few places to look, little old rubbish on the disk | every byte is written many times | reads matter, or the disk is nearly full
- Tiered | far fewer bytes written | many places to look, and a big merge needs free space for a second copy | writes come in floods
- By time: one file for each hour or day | throw a whole old day away by deleting a file | only for data that arrives in order of time and is never changed | measurements, positions, logs
:::

## Three bills | amplification | write, read, space: you can make two of them small

Every storage engine pays in three currencies. They have the same strange name in every paper.

- **Write amplification**: bytes written to the disk for each byte you gave it.
- **Read amplification**: places to look at for one answer.
- **Space amplification**: bytes kept for each byte that is still true.

What do real numbers look like?

- **Write.** In LevelDB, each level is ten times the one above, so moving a byte down one level can rewrite ten others. The WiscKey paper (2017) counts **50** and more on the way from level 1 to level 6. A B-tree is not free either: changing 100 bytes in an 8,000 byte page is 80, if no other change shares the page.
- **Space.** With levels of 1, 10, 100, nearly all data is in the last one. In the worst case the others hold 1/10 + 1/100 + ..., together **11%** of old values. B-tree pages are often only half to two thirds full. Facebook reported in 2017 that RocksDB needed about half the disk of its MySQL engine InnoDB.
- **Read.** Here the B-tree wins: one path, a known number of pages. In an LSM tree, a range such as "all orders of today" must be collected from every level, and Bloom filters do not help with ranges.

::: trade B-tree or LSM tree?
- **B-tree** (PostgreSQL, MySQL InnoDB) | steady reads, good ranges, each key in one place | scattered writes, half-empty pages | reads and transactions lead, which is most business software
- **LSM tree** (RocksDB, Cassandra, HBase) | very many writes, dense files | reads look in several places, and compaction competes for the disk | writes lead, or space is dear
:::

::: trap It was fast in the test
A new LSM store with little data has nothing to merge, so a ten-minute test shows a dream. In week three the levels are full and compaction needs most of the disk. If writes come faster than it can merge, the files of level 0 pile up, reads get slow, and in the end the store slows the **writes** down to protect itself (a *write stall*). Test with full levels and for hours, and watch one number: how much compaction is waiting.
:::

::: bhola Forget me
"A customer wants everything deleted. The law gives us 30 days. You pressed delete, so it is done, yes?" What do you answer?
---
Not yet. The delete is a tombstone in the newest file. The address still lies in older files, and in the deepest level it may stay for months if nothing around it changes, because nothing there needs merging.

So set a limit. RocksDB, for example, can be told to rewrite every file that is older than a number of days. Choose it well below 30, and check that the value is really gone. And remember the backups. One more trick: encrypt each customer's data with a key of its own, and delete the *key*.
:::

::: draw Merge by hand
Three files, newest first: `A: idli 50, vada gone`; `B: dosa 95, vada 30`; `C: dosa 90, idli 40, poha 35`. Draw the file after compaction. Then: what would you have to keep if only A and B were merged, and C stayed?
---
```cells alt="All three merged give dosa 95, idli 50, poha 35. A and B alone give dosa 95, idli 50 and the tombstone for vada."
A + B + C | dosa 95 {g} | idli 50 {g} | poha 35 {g}
A + B only | dosa 95 | idli 50 | vada gone {r}
```
In the second case the tombstone must stay. C might hold an even older *vada* (we can see that it does not, but the merge of A and B never reads C). Drop the note too early, and the deleted value comes back from the dead. A tombstone may go only when nothing older is left below it.
:::

::: quiz Why is a write to an LSM tree so quick?
- [ ] The data is never written to the disk
- [x] It needs one line at the end of a log and one entry in memory
- [ ] The Bloom filter finds the right place at once
---
Everything else, the sorting and the merging, happens later in the background. It is not saved, it is postponed: that is the write amplification you counted above.
:::

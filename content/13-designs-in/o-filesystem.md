---
title: "Design a file system in memory"
key: File system
lead: "Folders in folders, paths like /menu/lunch.txt, find, move, delete, and who may read what. The tree is the simple part. The insight is where a name lives: not in the file, but in the folder that holds it."
hook: "The box itself has no name on it. The name stands on the shelf. So one box can stand under two names, and to rename it you do not touch the box."
links: "composite: one face for a file and a folder; iterator: find hands out one result at a time; proxy: another place to ask who may; blob-storage: files without any folders; o-dabba: the last design, where all of it meets"
terms: "path = the way from the root through folders to a name; path resolution = walking a path name by name until a node is found; root = the folder at the top, which is its own parent; hard link = a second name for the same file; inode = in Unix, the record of a file without its name; search permission = the x on a folder, the right to walk through it"
docs: "path_resolution(7), Linux manual | https://man7.org/linux/man-pages/man7/path_resolution.7.html; rename(2), Linux manual | https://man7.org/linux/man-pages/man2/rename.2.html"
---
```scene alt="A shelf with three labelled places: lunch, dinner and old. Under lunch and under dinner a string leads down to the same lunch box on the floor. The box has no name. Juhi holds a new label that says today."
const g=room({lamp:0}); box(126,92,232,12,'',{fill:'wood',r:2}); [['lunch',146,'y'],['dinner',214,'y'],['old',282,'paper']].forEach(([t,x,c])=>{ box(x,64,58,28,t,{fill:c,size:15,r:3}); }); line(175,104,232,g-48,{c:'b',w:3.5}); line(243,104,240,g-48,{c:'b',w:3.5}); dabba(236,g,{n:2,k:1.05}); line(311,104,318,g-46,{c:'soft',w:3}); dabba(320,g,{n:2,k:.95,c:'b'}); juhi(420,g,{look:'l',mood:'happy',pose:'give',hl:[352,82]}); box(338,34,58,28,'today',{fill:'g',size:15,r:3}); bhola(66,g,{look:'r',mood:'doubt',pose:'think'});
```

::: why
A disk, or the memory of a computer, is one long row of bytes with numbers. People do not remember numbers. They remember names, and they remember names better when each belongs to a place: not "lunch.txt", but the one *in the menu folder of kitchen seven*. So a file system is above all a machine that turns **names into things**, step by step. Whoever sees it like this, and not as "a tree with files in it", gets rename, move, links and permissions almost for free.
:::

## What must it do? | ask | paths, folders, find, move, and rights in outline

| Question | Answer |
| --- | --- |
| Which calls? | make a folder, write, read, list, remove, move, find, size |
| Do paths begin at the root? | yes, `/a/b`, and `.` and `..` are allowed |
| Can a file have two names? | yes |
| Can a folder have two parents? | no. Ask yourself why |
| Rights? | an outline: the owner and all others |
| **Left out** | the disk, large files in pieces, two threads, symbolic links |

```tree alt="A small tree: the root holds menu and kitchen. Menu holds lunch.txt and dinner.txt. Kitchen holds secret, which holds dal.txt, and notes.txt."
/ {y}
  menu {y}
    lunch.txt {b}
    dinner.txt {b}
  kitchen {y}
    secret {y}
      dal.txt {b}
    notes.txt {b}
```

This picture is what people see. Now the same thing as the program should see it. A folder is a **small table** from names to nodes, and nothing else:

```cells alt="Three folders as tables. The root maps menu to node 2 and kitchen to node 3. Menu maps lunch.txt to node 4 and dinner.txt to node 5. Kitchen maps secret to node 6 and notes.txt to node 7."
/ | menu {y w=3} | 2 {b} | kitchen {y w=3} | 3 {b}
menu (2) | lunch.txt {y w=3} | 4 {b} | dinner.txt {y w=3} | 5 {b}
kitchen (3) | secret {y w=3} | 6 {b} | notes.txt {y w=3} | 7 {b}
> Yellow: names. Blue: the nodes they lead to. No node knows its own name.
```

Unix works like this: the record of a file, the **inode**, holds size, owner and place on the disk, but not the name.

```class alt="FileSystem has a root Folder. A Folder maps names to Nodes. A Node is a File or a Folder. A Folder knows its parent." gx=90
class FileSystem @0,0
- root: Folder
+ write(path, text)
+ read(path) -> str
+ move(old, new)
+ remove(path)
+ find(path, test)
interface Node @1,0
+ size() -> int
class Folder @1,1 {c=y}
- entries: dict[str, Node]
+ parent: Folder
+ get(name) -> Node
+ put(name, node)
+ take(name) -> Node
class File @2,1
+ text: str
FileSystem *-- Folder "root" {from=b to=l}
Folder ..|> Node
File ..|> Node
Folder o-- Node {from=r to=r a=1 b=*}
```

It is a [Composite](@composite): a file and a folder both know their size, and the folder asks its children. But look at what they do **not** share. In this drawing `Node` has one method only. A `put` on a file that raises an error would be a [promise that is not kept](@lsp).

```py run as=nodes hl="self._entries: dict || self.parent = "
from collections.abc import Callable, Iterator


class File:
    def __init__(self, text: str = "") -> None:
        self.text = text

    def size(self) -> int:
        return len(self.text.encode())


class Folder:
    def __init__(self, parent: "Folder | None" = None) -> None:
        self._entries: dict[str, Node] = {}
        self.parent = parent or self  # the root is its own parent

    def names(self) -> list[str]:
        return sorted(self._entries)

    def get(self, name: str) -> "Node":
        if name not in self._entries:
            raise FileNotFoundError(name)
        return self._entries[name]

    def put(self, name: str, node: "Node") -> None:
        if name in ("", ".", "..") or "/" in name:
            raise ValueError(f"not a good name: {name!r}")
        if name in self._entries:
            raise FileExistsError(name)
        self._entries[name] = node

    def take(self, name: str) -> "Node":
        node = self.get(name)
        del self._entries[name]
        return node

    def size(self) -> int:
        return sum(node.size() for node in self._entries.values())


type Node = File | Folder
```

## One walk for everything | the walk | split the path, one name at a time

Every call begins with a path, so every call needs the same walk. If you write it once, in one place, it is right once. There are two forms: *where does this path lead?* and *which folder holds the last name?* The second is for things that do not exist yet, or shall soon be gone.

```seq alt="Reading /menu/lunch.txt: the file system asks the root for menu, then the menu folder for lunch.txt, and returns the text." still
actors: c "Caller" client, f "FileSystem" app, r "Folder /" store, m "Folder menu" store
c -> f: read("/menu/lunch.txt")
f -> r: get("menu")
r --> f: folder, node 2
f -> m: get("lunch.txt")
m --> f: file, node 4
f --> c: "dal, rice"
```

```py run as=fs after=nodes type hl="def _step || def _door || while above is not above.parent"
class FileSystem:
    def __init__(self) -> None:
        self._root = Folder()

    def _step(self, here: Node, name: str) -> Node:
        if not isinstance(here, Folder):
            raise NotADirectoryError(name)
        if name in ("", "."):
            return here
        return here.parent if name == ".." else here.get(name)

    def _walk(self, path: str) -> Node:
        here: Node = self._root
        for name in path.split("/"):
            here = self._step(here, name)
        return here

    def _door(self, path: str) -> tuple[Folder, str]:
        """The folder that holds the last name, and that name."""
        before, _, name = path.rstrip("/").rpartition("/")
        folder = self._walk(before)
        if not isinstance(folder, Folder):
            raise NotADirectoryError(before)
        return folder, name

    def make_folder(self, path: str) -> None:
        folder, name = self._door(path)
        folder.put(name, Folder(folder))

    def write(self, path: str, text: str) -> None:
        folder, name = self._door(path)
        if name not in folder.names():
            folder.put(name, File())
        file = self._step(folder, name)
        if isinstance(file, Folder):
            raise IsADirectoryError(path)
        file.text = text

    def read(self, path: str) -> str:
        file = self._walk(path)
        if isinstance(file, Folder):
            raise IsADirectoryError(path)
        return file.text

    def remove(self, path: str) -> None:
        folder, name = self._door(path)
        folder.take(name)

    def link(self, old: str, new: str) -> None:
        file = self._walk(old)
        if isinstance(file, Folder):
            raise IsADirectoryError(old)
        folder, name = self._door(new)
        folder.put(name, file)

    def move(self, old: str, new: str) -> None:
        source, name = self._door(old)
        node = source.get(name)
        target, new_name = self._door(new)
        above = target
        while above is not above.parent and above is not node:
            above = above.parent
        if above is node:
            raise ValueError("a folder cannot go into itself")
        target.put(new_name, node)
        source.take(name)
        if isinstance(node, Folder):
            node.parent = target
```

## Move, link, remove | names | change the entry, never the thing

A move of a folder with a million files changes **two entries**: one name disappears here, one appears there. Nothing is copied. Look at the order in the code: first `put`, which can refuse, then `take`. The other way round, a refused move would lose the folder.

::: predict Move the kitchen into its own drawer
What happens after `move("/kitchen", "/kitchen/secret/kitchen")`, if nobody checks?
---
`kitchen` disappears from the root and appears in `secret`, which lies inside `kitchen`. The two hold each other, and no way leads there from the root: a ring that floats in the dark, with all its files. `find` never sees it again. So before a move, walk up from the target to the root, and if you meet the thing that is being moved, refuse. Linux does the same and answers with the error `EINVAL`. The same ring is the reason why a **folder may have only one parent**: with two, "walk up to the root" would have no single answer, and rings would be hard to find.
:::

```py run after=fs hl="fs.move( || fs.remove("
fs = FileSystem()
for path in ("/menu", "/kitchen", "/kitchen/secret"):
    fs.make_folder(path)
fs.write("/menu/lunch.txt", "dal, rice")
fs.write("/kitchen/secret/dal.txt", "smoked cumin")

try:
    fs.move("/kitchen", "/kitchen/secret/kitchen")
except ValueError as error:
    print("refused:", error)

fs.link("/menu/lunch.txt", "/menu/today.txt")
fs.write("/menu/today.txt", "dal, rice, and pickles")
print("one file, two names:", fs.read("/menu/lunch.txt"))
fs.remove("/menu/lunch.txt")
print("one name gone:      ", fs.read("/menu/../menu/./today.txt"))

fs.move("/kitchen/secret", "/menu/hidden")
print("after the move:     ", fs.read("/menu/hidden/dal.txt"))
up = fs._walk("/menu/hidden/..")
print("up from there:      ", up is fs._walk("/menu"))
```

*Remove* takes away a **name**. The file goes when its last name is gone, and here Python's memory does the counting. Unix counts the names in the inode for the same purpose, and that is why its call for deleting a file is named `unlink`. The last line of the test looks fussy. It would catch a forgotten `node.parent = target`, which no other line here would notice.

::: trap The file that knows its path
It is tempting to give each node a field `path`. Then a move of a folder must change the path in every node below it, a million writes for one new name, and a file with two names has no right answer at all. When you feel the need to keep such a field up to date, ask whether the fact can be **worked out by walking**.
:::

## Find | walk and test | the walk is one thing, the question another

*All files larger than a megabyte. All that end in .txt.* There will always be one more question. So the walk takes the question as a function, and hands out the results one at a time, as an [iterator](@iterator).

```py run as=find after=fs hl="yield from || test(path, node)"
type Test = Callable[[str, Node], bool]


def find(fs: FileSystem, top: str, test: Test) -> Iterator[str]:
    def visit(path: str, node: Node) -> Iterator[str]:
        if test(path, node):
            yield path
        if isinstance(node, Folder):
            for name in node.names():
                yield from visit(f"{path}/{name}", node.get(name))

    return visit(top.rstrip("/"), fs._walk(top))


def named(end: str) -> Test:
    return lambda path, node: path.endswith(end)


def larger(size: int) -> Test:
    def test(path: str, node: Node) -> bool:
        return isinstance(node, File) and node.size() > size

    return test


def both(a: Test, b: Test) -> Test:
    return lambda path, node: a(path, node) and b(path, node)


fs = FileSystem()
for path in ("/menu", "/kitchen", "/kitchen/secret"):
    fs.make_folder(path)
fs.write("/menu/lunch.txt", "dal")
fs.write("/kitchen/notes.txt", "buy cumin, call the gas man")
fs.write("/kitchen/secret/dal.txt", "smoked cumin")
print(*find(fs, "/", named(".txt")))
print(*find(fs, "/kitchen", both(named(".txt"), larger(20))))
```

::: trade Where does find belong?
- A method on `Folder` | short to call | each new question grows the class of the nodes | there is one kind of search
- A function that walks and takes a test, as here | new questions without opening the nodes; tests can be joined | it must know which nodes have children | the usual choice in languages with functions
- A [Visitor](@visitor) | keeps results and counts of its own, one method for each kind of node | more classes | several big jobs over the tree: counting, copying, checking
:::

## Who may? | the wish | every folder on the way is asked, not only the file

::: bhola Nobody reads my dal
"The folder `secret` is for me alone! And the menu everybody may read, but nobody may delete it." Where do you put the question *may this person?*, so that no call can forget it?
---
Every call goes through `_step`, one name at a time. That is the gate. Three rights are enough, and the letters are those of Unix: **r** read, **w** change, **x** walk through a folder.

```flow alt="Reading /kitchen/secret/dal.txt: may you walk through the root, through kitchen, through secret, and may you read the file? One no is enough to refuse."
a: start "read dal.txt" @0,0
r: ask "x on / ?" @1,0
k: ask "x on\nkitchen?" @2,0
s: ask "x on\nsecret?" @3,0 {c=r}
f: ask "r on the\nfile?" @4,0
y: ok "text" @4,1
n: err "refused" @3,1
a -> r
r -> k "yes"
k -> s "yes"
s -> f "yes"
f -> y "yes"
s -> n "no: not Bhola"
```

```py run after=fs hl="def _step || self._need(here || self._need(folder"
class GuardedFS(FileSystem):
    def __init__(self) -> None:
        super().__init__()
        self.who = "root"
        self._rights: dict[Node, tuple[str, str]] = {}

    def give(self, path: str, owner: str, others: str) -> None:
        self._rights[self._walk(path)] = owner, others

    def _need(self, node: Node, right: str) -> None:
        owner, others = self._rights.get(node, ("root", "rx"))
        if self.who in (owner, "root") or right in others:
            return
        raise PermissionError(f"{self.who} has no {right} here")

    def _step(self, here: Node, name: str) -> Node:
        self._need(here, "x")
        return super()._step(here, name)

    def read(self, path: str) -> str:
        self._need(self._walk(path), "r")
        return super().read(path)

    def remove(self, path: str) -> None:
        folder, _ = self._door(path)
        self._need(folder, "x")
        self._need(folder, "w")
        super().remove(path)


fs = GuardedFS()
fs.make_folder("/menu")
fs.write("/menu/lunch.txt", "dal")
fs.make_folder("/secret")
fs.write("/secret/dal.txt", "smoked cumin")
fs.give("/secret", owner="bhola", others="")
for fs.who in ("bhola", "gadbad"):
    for path in ("/menu/lunch.txt", "/secret/dal.txt"):
        try:
            print(f"{fs.who:7} {path:16} {fs.read(path)}")
        except PermissionError as error:
            print(f"{fs.who:7} {path:16} refused: {error}")
try:
    fs.remove("/menu/lunch.txt")
except PermissionError as error:
    print("delete:", error)
```
The file `dal.txt` has no rights of its own here, everybody may read it, and still Gadbad does not get there: nobody walks past `secret`. And notice **which** node is asked at `remove`: the folder, not the file. Deleting changes the folder's table. So whoever may write in a folder can delete a file in it that they may not even read. It surprises people every time, and it follows from the first drawing. (`write`, `move` and `link` need the same check. It is left out here, and in real code this would be a hole.)
:::

::: draw How big is the kitchen?
`size` walks through everything each time. The screen wants to show the size of every folder, always. Draw what you would keep, and who tells whom when a file grows by 10 bytes. What does the hard link do to your drawing?
---
```arch alt="A file in the folder secret grows by ten bytes. The folder secret adds ten to its sum and tells kitchen, which adds ten and tells the root." gy=34
f: store "dal.txt" "+10 bytes" @0,0
s: store "secret" "sum 12 to 22" @1,0 {c=y}
k: store "kitchen" "sum 39 to 49" @2,0 {c=y}
r: store "/" "sum 42 to 52" @3,0 {c=y}
f -> s "+10"
s -> k "+10"
k -> r "+10"
```
Each folder keeps the sum of what lies below it, and a change climbs to the root: as many steps as the path is long, in place of a walk through all files. Moving a folder takes its sum off one branch and adds it to another. And the hard link breaks it: a file with two names lies on **two** branches and has no single parent to tell. Real systems therefore count a file once, by its inode, and leave the sums to a tool. Sometimes the honest answer is: this feature and that one do not go together, which one do you want?
:::

::: ask Would you add a lock?
One for the whole tree first, and say so. Finer locks are tempting, one for each folder, but `move` needs two of them, and the check for rings needs all folders up to the root to stand still. Two moves at the same time could otherwise make the ring that each of them has checked for. Until a measurement says that the one lock hurts, it stays.
:::

::: ask How does a real file system survive a power cut in the middle of a move?
It writes down first what it is going to do, in a **journal**, and then does it. After the cut it reads the journal and finishes or forgets the half step. That is the same idea as the log in a [database](@lsm-trees). For programs that are running, `rename` gives a promise of its own: an existing target is replaced in one step, so no reader ever finds the name missing.
:::

::: quiz You may write in the folder /menu, but you may not read the file /menu/plan.txt. Can you delete it in Unix?
- [x] Yes, because deleting changes the folder and not the file
- [ ] No, because one must be able to read what one deletes
- [ ] Only if you are the owner of the file
---
A name is an entry in the folder, and you may change the folder. (For shared folders like `/tmp` there is a special mark, the *sticky bit*: with it, only the owner of the file or of the folder, and root, may delete.)
:::

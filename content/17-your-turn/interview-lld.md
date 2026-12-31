---
title: "Practice interview: inside one box"
key: LLD interview
lead: "Forty-five minutes again, and this time the lamp is on and the code must run. A small task with a sharp corner. You draw and write first, then open the answer, then give yourself points."
hook: "Two people stand before the same door at the same time, and both have a note that says the room is theirs. Your classes must make this picture impossible."
links: "lld-method: the seven steps, with help; o-seats: the same quarrel about cinema seats; races: why the last test is needed; interview-hld: the first practice round; value-objects: a stretch of time is one"
terms: "half-open interval = a stretch that includes its start and not its end, so that 10 to 11 and 11 to 12 do not touch; exclusion constraint = a rule in the database that no two rows may overlap; machine coding = an interview in which the classes must run at the end"
docs: "Range types, PostgreSQL documentation | https://www.postgresql.org/docs/current/rangetypes.html; bisect, Python documentation | https://docs.python.org/3/library/bisect.html"
---
```scene alt="At night, two people stand on both sides of a lit door with the label Room 3. Each holds a yellow note that says 10 to 11. Both look surprised. A clock over the door shows ten."
const g=night({moon:60}); box(176,40,128,g-40,'',{fill:'dark',r:4}); door(240,g,{label:'ROOM 3'}); person(100,g,{i:1,look:'r',mood:'shock',pose:'hold',hold:'10-11',say:'My room!'}); person(384,g,{i:3,look:'l',mood:'shock',pose:'hold',hold:'10-11',say:'No, mine!'}); clock(240,64,17,-60,-90);
```

::: why
In this kind of interview nobody is impressed by a drawing alone. A class diagram can hide a rule that has no home, and running code cannot. So the real skill is **cutting**: choose so little that it can be finished, and choose it so that the difficult rule is inside and not left out. Every task has one such rule. Here it is short enough to say in five words, and it is the reason why the task exists: *no two meetings may overlap.*
:::

## How to play | the clock | small enough to finish, with the hard rule inside

Paper for the first half, an editor for the second. Any language you like. Speak aloud. Write first, then open.

```time alt="The plan: ask 0 to 5, nouns and verbs 5 to 12, class diagram 12 to 19, code 19 to 36, change and defend 36 to 45." unit=min max=45
"Ask" 0..5 "5" y
"Nouns, verbs" 5..12 "7" y
"Draw" 12..19 "7" b
"Code and test" 19..36 "17" g
"Change it" 36..45 "9" r
```

::: talk
juhi happy: Our office has meeting rooms, and people fight about them.
juhi: Please write the part that books a room. It should find a fitting one by itself.
juhi calm: At minute 36 I will want something more.
:::

## Minute 0 to 12: ask and name | ask, name | find the rule before you find the classes

::: exercise Five minutes: your questions
Write your questions with sensible answers, and a line "left out". Then write down the one rule that must never break.
---
| Question | Answer |
| --- | --- |
| How many rooms? | 30, in one building |
| What must a room have? | enough seats, sometimes a screen or a whiteboard |
| Which room, if several fit? | the smallest one |
| May one meeting end at 11 and the next begin at 11? | **yes** |
| How long, how far ahead? | any length, up to a year |
| Who may cancel? | only the person who booked |
| Can two people book at the same moment? | yes, from their desks |
| **Left out** | invitations, food, e-mail, the screen, saving to disk |

The rule: *in one room, no two meetings overlap.* The question about 11 o'clock is worth gold. It looks tiny, and it decides whether you write `<` or `<=`.

| It sounds weak | It sounds strong |
| --- | --- |
| "First I make a class User." | "What must never happen here? Two meetings in one room." |
| "Should I use a Singleton?" | "May one end at 11 and the next start at 11?" |
| fifteen questions about e-mail | "I leave out e-mail. Is that all right?" |
:::

::: exercise Seven minutes: nouns and verbs
Which nouns become classes, which become values, which fall out? And who answers *is this room free from 10 to 11*?
---
| Noun | Verdict | Why |
| --- | --- | --- |
| time from-to | value `Slot` | never changes, and knows whether it overlaps another |
| room | value `Room` | name, seats, things in it |
| meeting | value `Meeting` | number, who, where, when |
| the calendar of one room | class `Diary` | **the home of the rule** |
| office | class `Office` | knows all rooms, chooses one |
| person | text | has nothing to decide here |

If you have a `Slot`, you are ahead of most people. Without it, two loose times travel through every method, and the comparison is written in three places, once wrong. The question whether a room is free goes to its `Diary`, because that is who knows the other meetings.
:::

## Minute 12 to 19: draw | draw | the rule gets one home, and one door

::: draw Seven minutes: the class diagram
Five boxes, their methods, the lines. Then play one booking through it with your finger.
---
```class alt="Office owns a Diary for each Room. A Diary holds many Slots. Office makes Meetings. A Meeting has a Room and a Slot." gx=60
class Office @0,0
- diaries: dict[Room, Diary]
- meetings: dict[int, Meeting]
+ book(who, slot, seats, needs)
+ cancel(number, who)
class Diary @1,0 {c=y}
- slots: list[Slot], sorted
+ is_free(slot) -> bool
+ add(slot)
+ remove(slot)
class Slot @2,0
+ start: datetime
+ end: datetime
+ overlaps(other) -> bool
class Room @0,1
+ name: str
+ seats: int
+ things: set[str]
class Meeting @1,1
+ number: int
+ who: str
Office *-- Diary {a=1 b=1..*}
Diary o-- Slot {a=1 b=*}
Office ..> Room {from=b to=t}
Meeting --> Room "in"
Meeting --> Slot "at"
```
Look for these three. Is there exactly **one** place that can add a meeting to a room? Does nobody else see the list of slots? Is the choice of room (smallest first) *not* in the diary? If so, each rule has one home.
:::

When do two stretches of time overlap? Many people list the cases and forget one. Turn the question around: they do **not** overlap if one ends before the other begins, or exactly then.

```time alt="A booked meeting from 10 to 11. Four new ones: 9:30 to 10:30 clashes, 10:15 to 10:45 clashes, 9:30 to 11:30 clashes, 11 to 12 is fine." cap="The axis counts minutes from nine o'clock." unit=min max=180
"booked" 60..120 "10 to 11" y
"over the start" 30..90 "clash" r
"inside" 75..105 "clash" r
"around it" 30..150 "clash" r
"right after" 120..180 "fine" g
```

## Minute 19 to 36: code and test | code | from the inside out, then the test you are afraid of

::: exercise Seventeen minutes: write it
`Slot` and `Diary` first, then `Office`. After that three tests: the one with 11 o'clock, the choice of the smallest room, and one more, the one you are afraid of. Stop after 17 minutes, even if it is not finished.
---
```py run as=rooms hl="self.start < other.end || self._slots[max(0, at - 1) : at + 1] || with self._lock"
from bisect import bisect_left, insort
from collections.abc import Set
from dataclasses import dataclass
from datetime import datetime, timedelta
from itertools import count
from threading import Lock


@dataclass(frozen=True, order=True)
class Slot:
    start: datetime
    end: datetime

    def __post_init__(self) -> None:
        if self.start >= self.end:
            raise ValueError("a meeting must end after it begins")

    def overlaps(self, other: "Slot") -> bool:
        return self.start < other.end and other.start < self.end


@dataclass(frozen=True)
class Room:
    name: str
    seats: int
    things: frozenset[str] = frozenset()


class Diary:
    """The slots of one room, sorted. No two overlap."""

    def __init__(self) -> None:
        self._slots: list[Slot] = []

    def is_free(self, slot: Slot) -> bool:
        at = bisect_left(self._slots, slot)
        near = self._slots[max(0, at - 1) : at + 1]
        return not any(slot.overlaps(other) for other in near)

    def add(self, slot: Slot) -> None:
        if not self.is_free(slot):
            raise ValueError("taken")
        insort(self._slots, slot)

    def remove(self, slot: Slot) -> None:
        self._slots.remove(slot)


@dataclass(frozen=True)
class Meeting:
    number: int
    who: str
    room: Room
    slot: Slot


class NoRoom(Exception):
    pass


class Office:
    def __init__(self, rooms: list[Room]) -> None:
        by_size = sorted(rooms, key=lambda room: room.seats)
        self._diaries = {room: Diary() for room in by_size}
        self._meetings: dict[int, Meeting] = {}
        self._numbers, self._lock = count(1), Lock()

    def book(
        self,
        who: str,
        slot: Slot,
        seats: int,
        needs: Set[str] = frozenset(),
    ) -> Meeting:
        with self._lock:
            for room, diary in self._diaries.items():
                fits = room.seats >= seats and needs <= room.things
                if fits and diary.is_free(slot):
                    diary.add(slot)
                    new = Meeting(next(self._numbers), who, room, slot)
                    self._meetings[new.number] = new
                    return new
            raise NoRoom

    def cancel(self, number: int, who: str) -> None:
        with self._lock:
            meeting = self._meetings[number]
            if meeting.who != who:
                raise PermissionError(f"{number} belongs to someone else")
            self._diaries[meeting.room].remove(meeting.slot)
            del self._meetings[number]
```

Is it enough that `is_free` looks at **two** neighbours? Yes, and you should be able to say why. The slots in the list are sorted and do not overlap. So if an earlier one reached into the new slot, the one directly before it would too, or it would overlap its own neighbour. The rule makes the check quick, and the check keeps the rule.

```py run after=rooms hl="twenty people || without a lock"
from concurrent.futures import ThreadPoolExecutor
from contextlib import nullcontext
from time import sleep

DAY = datetime(2027, 1, 4)


def at(start: float, end: float) -> Slot:
    return Slot(DAY + timedelta(hours=start), DAY + timedelta(hours=end))


big, small = Room("Hall", 20), Room("Nook", 4, frozenset({"screen"}))
office = Office([big, small])
print(office.book("Asha", at(10, 11), 3).room.name, "for three")
print(office.book("Ravi", at(11, 12), 3).room.name, "right after")
print(office.book("Meena", at(10.5, 11.5), 3).room.name, "in between")
try:
    office.book("Tariq", at(9, 13), 3)
except NoRoom:
    print("no room for a long one")


class SlowDiary(Diary):
    def is_free(self, slot: Slot) -> bool:
        free = super().is_free(slot)
        sleep(0.01)  # hold the door open for a race
        return free


def rush(office: Office) -> int:
    """How many of twenty people get the same room at ten?"""
    office._diaries = {small: SlowDiary()}

    def one(who: int) -> bool:
        try:
            return bool(office.book(str(who), at(10, 11), 2))
        except (NoRoom, ValueError):
            return False

    with ThreadPoolExecutor(20) as pool:
        return sum(pool.map(one, range(20)))


print("with the lock:", rush(Office([small])), "person")
broken = Office([small])
broken._lock = nullcontext()  # type: ignore[assignment]
print("without a lock more than one:", rush(broken) > 1)
```

The last test is the one to be afraid of. Without the lock, many look, all see "free", and all write. With it, exactly one gets the room. A second run with the lock taken away proves that the test would notice.

| It sounds weak | It sounds strong |
| --- | --- |
| "It should work." | "Three tests. This one checks the edge at 11." |
| `if a.start <= b.start and a.end >= b.end or ...` | "They are apart if one ends before the other begins. I turn that around." |
| 200 lines in minute 34, nothing runs | `Slot` runs in minute 23, `Diary` in minute 28 |
:::

## Minute 36 to 45: the change | change | say which box opens before you open it

::: bhola Every Monday, please
"The kitchen meets **every Monday** at ten, for twelve weeks. In the same room, always! Otherwise they never find it." Say first which classes you must open. Then write it, in five minutes.
---
Only `Office`. A series is a **list of slots**, and one single meeting is a series of length one. The room must be free in *all* of them, before anything is written: all or nothing.

```py run after=rooms hl="all(diary.is_free || for slot in slots"
class SeriesOffice(Office):
    def book_series(
        self, who: str, first: Slot, weeks: int, seats: int
    ) -> list[Meeting]:
        gap = timedelta(weeks=1)
        slots = [
            Slot(first.start + gap * n, first.end + gap * n)
            for n in range(weeks)
        ]
        with self._lock:
            for room, diary in self._diaries.items():
                if room.seats < seats:
                    continue
                if all(diary.is_free(slot) for slot in slots):
                    return [self._note(who, room, s) for s in slots]
        raise NoRoom

    def _note(self, who: str, room: Room, slot: Slot) -> Meeting:
        self._diaries[room].add(slot)
        new = Meeting(next(self._numbers), who, room, slot)
        self._meetings[new.number] = new
        return new


ten = datetime(2027, 1, 4, 10)
monday = Slot(ten, ten + timedelta(hours=1))
week5 = Slot(ten + timedelta(weeks=4), ten + timedelta(weeks=4, hours=2))
office = SeriesOffice([Room("Nook", 4), Room("Hall", 20)])
print("one meeting in week 5:", office.book("Asha", week5, 2).room.name)
series = office.book_series("Bhola", monday, weeks=12, seats=3)
print("the series:", {m.room.name for m in series}, len(series))
```
The small room was free in eleven of twelve weeks, so the series goes into the hall. `Slot`, `Diary`, `Room` and `Meeting` stayed closed. In a real change you would let `book` use `_note` too. And say the question that you would ask next: "If a single Monday is cancelled, does the series live on?"
:::

Now three questions, a minute each, aloud.

::: ask There are two servers now. Is your lock still right?
No. It lives in one process, and the other server has its own. The rule must move to the place that both share: the database. PostgreSQL can guard this very rule, with an **exclusion constraint**:

```sql run fails
CREATE EXTENSION btree_gist;
CREATE TABLE meetings (
    room text,
    during tsrange,
    EXCLUDE USING gist (room WITH =, during WITH &&)
);
INSERT INTO meetings VALUES
    ('Nook', '[2027-01-04 10:00, 2027-01-04 11:00)'),
    ('Nook', '[2027-01-04 11:00, 2027-01-04 12:00)');
INSERT INTO meetings VALUES
    ('Nook', '[2027-01-04 10:30, 2027-01-04 11:30)');
```
`&&` means "overlaps". Look at the brackets: `[` includes the start, `)` leaves out the end. That is your question about 11 o'clock again, now in the type of a column.
:::

::: ask Which time do you store for a meeting in half a year?
For something that has happened, one moment in UTC. For a meeting in the future, the **local** time and the place: "10:00 in Mumbai". Governments change their clock rules, and then the people come at ten by their wall, not by your UTC. (India has no summer time now, but an office in Berlin has.)
:::

::: ask Nobody comes, and the room stays empty. What do you add?
A meeting gets a state: booked, then started or released. Somebody must press "we are here" within ten minutes, otherwise a [task that is due](@o-scheduler) sets the slot free. `Diary` already has `remove`. The new thing is the clock, and it is handed in from outside, so that the test need not wait.
:::

Points: 0 = not there, 1 = there, 2 = there with a reason or a test.

| | Did you... | 0 1 2 |
| --- | --- | --- |
| 1 | say the unbreakable rule before the first class? | |
| 2 | ask about the edge at 11 o'clock? | |
| 3 | make time-from-to a type of its own? | |
| 4 | give the rule exactly one home? | |
| 5 | leave out people, e-mail and menus, aloud? | |
| 6 | get something small to run by minute 25? | |
| 7 | write the overlap as one short line? | |
| 8 | speak of two people at once before you were asked? | |
| 9 | say which class opens for the series, before opening it? | |
| 10 | find a mistake of your own and name it calmly? | |

**0 to 8:** repeat [the method](@lld-method) and do this one again in a week, from an empty file. **9 to 14:** solid. Next time work on the clock: be at the code by minute 19. **15 to 20:** strong. Take one of the designs in [part 13](@o-seats) and do it without reading.

::: trap Learned by heart
After ten designs you can write `ParkingLot` in your sleep. Then the task says "rooms", and the hand writes `Level` and `Spot`. An interviewer changes one word in the task to see this. Begin with the rule that must never break. It is different each time, and the classes follow from it.
:::

::: quiz You are at minute 34. The booking works, cancelling does not exist yet, and one test is red. What first?
- [x] The red test
- [ ] Cancelling, so that all methods are there
- [ ] A cleaner class diagram
---
A red test says that something you have *claimed* is false, and nobody can trust the rest. Cancelling can be spoken: "it removes the slot from the diary and checks the owner." A small program that is right is a result. A large one that is nearly right is a question.
:::

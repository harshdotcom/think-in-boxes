---
title: "Errors are part of the design"
key: Errors
lead: "A function has two results: what it gives when things go well, and what it says when they do not. The second one needs a design too, and the question is always the same: what can the caller do about it?"
hook: "Both messages are true. With the first one Bhola can only shout. With the second one he goes and buys onions."
links: "lsp: exceptions belong to the promise of a type; value-objects: a value that cannot be wrong needs no check later; timeouts-retries: which failures are worth a second try; rest-api: the same question for status codes; circuit-breakers: what to do when a neighbour keeps failing"
terms: "expected failure = something that will happen in normal use, such as a sold-out dish; bug = the program itself is wrong, and no caller can repair that; fail fast = stop at the first wrong thing, near its cause; result value = a return value that says success or why not; exception chaining = keeping the first error inside the new one"
docs: "The Error Model, Joe Duffy, 2016 | https://joeduffyblog.com/2016/02/07/the-error-model/; Fail Fast, Jim Shore, IEEE Software, 2004 | https://martinfowler.com/ieeeSoftware/failFast.pdf; Simple Testing Can Prevent Most Critical Failures, Yuan and others, OSDI 2014 | https://www.eecg.utoronto.ca/~stumm/Papers/Yuan-OSDI-14.pdf; Errors and Exceptions, Python tutorial | https://docs.python.org/3/tutorial/errors.html"
---
```scene alt="Two screens on the kitchen wall. The left one says error 500 and Bhola is angry. The right one says onions are out, two kilos needed, and Bhola walks off with a shopping bag."
const g=room({lamp:0}); line(240,0,240,g,{c:'edge',w:5}); box(24,38,108,58,'',{fill:'dark'}); text(78,64,'ERROR',{size:16,b:1,c:'r'}); text(78,84,'something failed',{size:13,c:'soft'}); bhola(176,g,{look:'l',mood:'angry',pose:'shrug'}); box(262,38,122,58,'',{fill:'dark'}); text(323,64,'NO ONIONS',{size:16,b:1,c:'y'}); text(323,84,'2 kg needed',{size:13.5,c:'soft'}); bhola(420,g,{look:'r',mood:'happy',pose:'stand',hr:[452,g-46]}); path(`M438 ${g-44} h28 l5 34 h-38 Z`,{fill:'g'}); 
```

::: why
Things go wrong for two very different reasons. Either the **world** did not play along: the dish is sold out, the network is slow, the address does not exist. That is normal, it happens every day, and somebody can react to it. Or the **program** is wrong: a number that cannot be negative is negative. No caller can react to that, because the caller has no idea what is true any more. One of the two needs a good answer, the other needs a loud stop. Most bad error handling comes from treating both alike.
:::

::: talk
juhi: What should happen if a dish is sold out?
bhola: Tell the customer, offer dal instead.
juhi: And if the price is minus forty?
bhola shock: That... cannot be.
gadbad grin: It is, though.
:::

## Two kinds of wrong | two kinds | expected failure: tell. bug: stop.

```flow alt="A decision. Can it happen with a correct program? If not, it is a bug: stop loudly and tell somebody. If yes, ask whether this caller can do something: then handle it here, otherwise pass it up with a better name."
s: start "Something is wrong" @1,0
a: ask "can happen with\na correct program?" @1,1
b: ask "can this caller\ndo something?" @0,2.1
bug: err "bug: stop loudly,\nlog it, alert somebody" @2.1,2.1
tell: ok "handle it here" @-0.8,3.3
up: step "pass it up,\nwith a better name" @0.9,3.3
s -> a
a -> b "yes: the world" {from=l to=t}
a -> bug "no: the program" {from=r to=t}
b -> tell "yes" {from=l to=t}
b -> up "no" {from=r to=t}
```

Joe Duffy, who worked on an experimental operating system at Microsoft, describes in 2016 how strictly they separated the two. A bug ended the process at once, and no code tried to go on. An expected failure had to be written in the signature of the function, where every caller sees it.

| | Expected failure | Bug |
| --- | --- | --- |
| Example | sold out, wrong password, no network | index out of range, impossible state |
| Who can help | the caller, or the customer | a programmer, tomorrow |
| Belongs in | the interface: type, documentation, test | an exception that nobody catches on the way |
| At the top | a clear message for a person | "sorry", a number, and an alarm |

## The answer the caller can use | the interface | design it from the side of the one who must react

Look at what callers of `reserve` can do. If the dish is sold out: offer another one. If only some are left: offer fewer. If the kitchen is closed: name the next opening time. Each reaction needs **different data**. So the failure must carry it.

```py run as=reserve type hl="type Answer || SoldOut(try_instead= || return TooFew(left)"
from dataclasses import dataclass


@dataclass(frozen=True)
class Reserved:
    dish: str
    count: int


@dataclass(frozen=True)
class SoldOut:
    try_instead: str


@dataclass(frozen=True)
class TooFew:
    left: int


type Answer = Reserved | SoldOut | TooFew


def reserve(stock: dict[str, int], dish: str, count: int) -> Answer:
    left = stock[dish]
    if left == 0:
        return SoldOut(try_instead=max(stock, key=lambda d: stock[d]))
    if left < count:
        return TooFew(left)
    stock[dish] = left - count
    return Reserved(dish, count)
```

```py run after=reserve
from typing import assert_never


def reply(answer: Answer) -> str:
    match answer:
        case Reserved(dish, count):
            return f"{count} x {dish}, thank you!"
        case SoldOut(other):
            return f"Sold out. May it be {other}?"
        case TooFew(left):
            return f"Only {left} left. Take {left}?"
        case _:
            assert_never(answer)


stock = {"paneer": 3, "dal": 40, "idli": 0}
for dish, count in (("paneer", 2), ("paneer", 2), ("idli", 1)):
    print(reply(reserve(stock, dish, count)))
```

This is a **result value**. The type `Answer` tells the whole truth in the signature, and the type checker complains when a caller forgets a case. Rust works like this with its type `Result`, and Go returns the error as a second value. Python's own library prefers exceptions, so here is the comparison:

::: trade How does a function say that it failed?
- Result value | visible in the type, cannot be missed by the checker | each level must pass it on by hand | the direct caller reacts, and failure is common
- Exception with a name | travels up by itself, the good path stays clean | invisible in the signature, quickly forgotten | the one who reacts is several levels up
- None | very short | does not say why | there is only one possible reason, such as *not found*
- A special number, -1 | nothing | is used as a normal number by mistake | never in a new design
:::

::: predict Minus one
`find_price` returns -1 for a dish it does not know. What does the bill say?
```py run wrong
prices = {"thali": 180, "lassi": 60}


def find_price(dish: str) -> int:
    return prices.get(dish, -1)


order = ["thali", "lasi", "lassi"]
print("total:", sum(find_price(dish) for dish in order))
```
---
₹239. The misspelt lassi was sold for minus one rupee, and there is no sign of trouble. The failure looked like a normal answer, so everybody treated it like one. A misspelt dish should have stopped the bill, or been said aloud.
:::

## Stop near the cause | fail fast | check at the border, then trust

A wrong value is cheapest at the door. Let it in, and it walks through ten functions, is stored, and does harm somewhere else a week later. Jim Shore called the remedy **fail fast** in 2004: stop at once and visibly, with the facts needed to find the cause. It looks fragile, and it makes a program sturdier, because faults are found early.

```seq alt="Without a check a negative price travels from the form through the menu into the database and breaks the monthly report days later. The error shows far from its cause."
actors: f "Form" client, m "Menu" app, d "Ledger" db, r "Report" app
f -> m: price -40
m -> d: save -40
d --> m: fine
... nine days later
r -> d: read all prices
d --> r: ..., -40, ...
r -> r: crashes here
note f,r: the cause is at the other end
```

The best door is the type itself. If a `Price` cannot be made with a wrong number, then whoever holds one never has to check again.

```py error="ValueError"
from dataclasses import dataclass


@dataclass(frozen=True)
class Price:
    rupees: int

    def __post_init__(self) -> None:
        if self.rupees <= 0:
            raise ValueError(f"must be above 0, got {self.rupees}")


print(Price(180))
print(Price(-40))
```

The message says what was expected **and** what came. *Invalid value* would have cost somebody half an hour.

## Catch where you can act | catching | no idea what to do? then do not catch

An exception travels up until somebody catches it. The only good reason to catch is that you can **do** something: try another way, answer a person, clean up, or give the error a better name for the level above.

```py run hl="raise MenuUnavailable || from err"
class MenuUnavailable(Exception):
    """The menu cannot be read now. Trying again later may help."""


def read_row(kitchen: int) -> str:
    raise ConnectionResetError("10.0.4.7:5432 closed the connection")


def menu(kitchen: int) -> str:
    try:
        return read_row(kitchen)
    except ConnectionError as err:
        raise MenuUnavailable(f"kitchen {kitchen}") from err


try:
    menu(7)
except MenuUnavailable as err:
    print("customer sees: The menu will be back in a minute.")
    print("log says:     ", repr(err))
    print("because of:   ", repr(err.__cause__))
```

```layers cap="Read it from the bottom: the error gets a better name at the first border, and then travels up to the one who can act." alt="Three layers. The screen catches and answers the person. The rules let it pass. The store translates a database error into a menu error."
"Screen" "catches: tells a person what to do next, writes the log" b
"Rules" "nothing to do here, so no try and no except" g
"Store" "translates: connection lost becomes MenuUnavailable" o
```

The level above should not know that there is a database at 10.0.4.7. It knows menus. So the error is **translated** at the border, and `from err` keeps the original inside for the log. This is [dependency inversion](@dip) for errors: a low-level exception that leaks through ties your callers to your tools.

::: trap except Exception: pass
Two very expensive lines. They swallow the expected failure, the bug and your own typing mistakes, all at once. A study of 198 failures in five large open-source systems (Cassandra, HBase, HDFS, MapReduce and Redis) found in 2014 that 92% of the catastrophic ones came from errors that had been **signalled correctly and then handled wrongly**. A quarter of the catastrophic ones came from handlers that ignored the error. If you must catch everything, do it once, at the very top, log it, and answer politely.
:::

::: bhola Never show an error
"Customers hate errors. Hide them all!" He is half right. What do you agree on?
---
The **customer** never sees a stack of code lines, and always learns what to do next: *try again*, *choose another dish*, *call us with number 7F3*. The **team** sees every bug, with that same number, on the day it happens. Hiding an error from both is a decision to hear about it from a newspaper. So: polite outside, loud inside.
:::

::: draw Paying by card
`pay(card, amount)` can end like this: paid, card refused, not enough money, the bank does not answer, amount is negative. Draw a table with one line for each: whose fault, what the caller does, and how `pay` says it. One of the five is nastier than the others. Which?
---
| End | What the caller can do | How `pay` says it |
| --- | --- | --- |
| Paid | thank the customer | `Paid(receipt)` |
| Refused | ask for another card | `Refused(reason)` |
| Not enough money | ask for another card | the same `Refused`, since the reaction is the same |
| No answer from the bank | **do not know** whether money moved: ask the bank later, never charge blindly again | `Unknown(payment_id)` |
| Amount is negative | nothing, the caller has a bug | an exception, or a type that cannot be negative |

The nasty one is *no answer*. It is neither success nor failure, and a function that returns only true or false cannot say it. Look at [partial failure](@partial-failure) and [idempotency](@idempotency).
:::

::: quiz A function saves a file and the disk is full. The function is three levels below the screen. What is the best design?
- [ ] It catches the error, writes it to the log and returns
- [x] It lets a clearly named exception go up to the place that can ask the user
- [ ] It tries again until there is space
---
The function cannot free the disk and cannot ask anybody. If it returns quietly, everybody above believes that the file is safe. The screen can say *disk full, choose another place*, so that is where the exception must arrive.
:::

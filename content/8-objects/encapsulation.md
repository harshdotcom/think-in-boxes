---
title: "Encapsulation: one door in the wall"
key: Encapsulation
lead: "An object has rules that must always be true. It can only promise them if nobody changes its data behind its back. So the data go behind a wall, and the wall has a few doors."
hook: "Money goes in through the slot, a receipt comes out. Gadbad has pliers and looks for the lid. There is no lid."
links: "objects: what is behind the wall; tell-dont-ask: how to talk through the door; races: two threads can break a rule even through the door; aggregates: one wall around several objects; gateway: the same idea for a whole company of services"
terms: "encapsulation = keeping data together with the code that guards them, and letting nobody else touch them; invariant = a rule about an object that is true before and after every call; information hiding = nobody outside knows a decision, so it can be changed; property = in Python, a method that is read like an attribute"
docs: "On the Criteria to Be Used in Decomposing Systems into Modules, D. L. Parnas, 1971 | https://apps.dtic.mil/sti/tr/pdf/AD0773837.pdf; Getter Eradicator, Martin Fowler, 2006 | https://www.martinfowler.com/bliki/GetterEradicator.html; Private variables, the Python tutorial | https://docs.python.org/3/tutorial/classes.html"
---
```scene alt="In the lamp-lit kitchen stands a closed steel money box with one slot, a small window that shows 340 and a lock. A customer puts a coin into the slot. Gadbad walks around it with pliers and looks puzzled."
const g=room({lamp:240}); table(155,g,170,{h:40}); box(175,88,130,94,'',{fill:'steel'}); box(196,100,88,30,'₹340',{fill:'dark',size:18}); box(212,142,56,9,'',{fill:'dark',r:4}); lock(240,170); person(90,g,{i:1,look:'r',mood:'happy',hr:[176,146]}); circle(186,146,7,{fill:'y'}); gadbad(395,g,{look:'l',cut:1,mood:'doubt',pose:'give',think:'Where is\nthe lid?'});
```

::: why
A mistake in data is found late. The line that writes a wrong balance runs without a sound on Monday, and on Friday a different line stumbles over it. Between the two, any code that **could** have written there is a suspect. If a hundred functions can write to a value, you have a hundred suspects, for ever. If three can, you read three. Encapsulation does not make people careful. It makes the list of suspects short.
:::

::: talk
bhola: Every regular customer gets a wallet. They load money and pay lunch from it.
juhi think: And it can never go below zero?
bhola: Never! I am a kitchen, not a bank.
gadbad grin: Show me the line that says so.
:::

## A rule that must never break | invariant | true after birth and after every call

Ask of every object: **what must always be true about it?** Such a rule is called an **invariant**. For the wallet there are two:

1. The balance is never below zero.
2. The balance is the sum of everything loaded, minus everything paid.

An object with open data can state these rules, but it cannot keep them.

```py run wrong hl="wallet.balance -= 620"
class Wallet:
    def __init__(self) -> None:
        self.balance = 0


wallet = Wallet()
wallet.balance += 500
# in another file, written by somebody else, on a Friday evening
wallet.balance -= 620
print(wallet.balance)
```

No error, no warning. Gadbad has found a home.

## Close it, and build doors | the door | only the methods change the data, and they check

```py run type as=wallet hl="self._balance = 0 || def load || def pay || if rupees > self._balance"
class Wallet:
    def __init__(self) -> None:
        self._balance = 0

    @property
    def balance(self) -> int:
        return self._balance

    def load(self, rupees: int) -> None:
        if rupees <= 0:
            raise ValueError("load a positive amount")
        self._balance += rupees

    def pay(self, rupees: int) -> None:
        if rupees <= 0:
            raise ValueError("pay a positive amount")
        if rupees > self._balance:
            raise ValueError(f"only ₹{self._balance} left")
        self._balance -= rupees


wallet = Wallet()
wallet.load(500)
try:
    wallet.pay(620)
except ValueError as problem:
    print("refused:", problem)
print("balance:", wallet.balance)
```

Now you can **prove** rule 1. At birth the balance is 0, so the rule holds. `load` only adds something positive. `pay` refuses when there is not enough. No other line writes to `_balance`. So the rule holds after any number of calls in any order. (With two threads at once this proof has a hole, see [races](@races).)

Check first, change afterwards. If `pay` raised its error after the subtraction, the object would be left broken.

```arch alt="In step one the checkout, the app and a refund script all write directly to the balance. In step two they call load and pay, and only these two touch the balance."
step "Open data: every arrow is a suspect when the balance is wrong."
a: comp "Checkout" @0,0
b: comp "Customer app" @0,1
c: comp "Refund script" @0,2
d: keep "balance" @3,1
a -> d "writes" {c=r till=1}
b -> d "writes" {c=r till=1}
c -> d "writes" {c=r till=1}
step "With doors: many callers, two places that write. The rule is checked there and nowhere else."
p: step "pay" "only if enough" @1.7,0.4 {c=g}
l: step "load" "only above zero" @1.7,1.6 {c=g}
a -> p
b -> l
c -> l
l -> d
p -> d
group "the wallet" {c=g} : l p d
```

::: note How private is private?
Python has no locked door. A name with an underscore, `_balance`, says "not for you, and it may change tomorrow". Everybody can still reach it, and in a code review somebody will ask why you did. Java, C# and C++ have a real `private`, checked by the compiler. In Go, a name with a small first letter is only visible inside its package. The design idea is the same in all of them.
:::

## Getters and setters hide nothing | no real wall | a setter is open data with more typing

Many people learn: make the field private, then add `get_` and `set_` for each one. Look at what the caller can do.

```py run wrong hl="wallet.set_balance(wallet.get_balance() - 620)"
class Wallet:
    def __init__(self) -> None:
        self._balance = 0

    def get_balance(self) -> int:
        return self._balance

    def set_balance(self, value: int) -> None:
        self._balance = value


wallet = Wallet()
wallet.set_balance(500)
wallet.set_balance(wallet.get_balance() - 620)
print(wallet.get_balance())
```

It is minus 120 again. A check for "below zero" in the setter would save rule 1, but not rule 2: anybody can still set 9,000 without having loaded a rupee. The setter speaks about the **field**. `load` and `pay` speak about **what people do with a wallet**, and only on that level can a rule be stated.

::: trade How does an outsider get at the data?
- Open attribute | least code, read and write | no rule can hold | plain records without rules, for example a row for a report
- Read-only property | outsiders may look and not touch | they may start to calculate with it, and do your job | a fact that others need to show
- A method with a meaning (`pay`) | the rule sits where the change is | you must know what people really do with it | everything that changes state
- Getter and setter for each field | some tools want them | looks safe and is not | hardly ever in your own code
:::

A getter is not evil. The bill has to print the balance, so somebody must be able to read it. The question is only what the reader does next: show it, or decide with it?

## What is hidden is a decision | the freedom | if nobody knows it, you may change it

So far the wall protected the data. It does something bigger: it protects **your freedom to change your mind**. Bhola asks for a list of the last payments. A single number cannot give it, so the inside has to change.

```py run as=wallet2 hl="self._entries: || return sum(self._entries)"
class Wallet:
    def __init__(self) -> None:
        self._entries: list[int] = []

    @property
    def balance(self) -> int:
        return sum(self._entries)

    def load(self, rupees: int) -> None:
        if rupees <= 0:
            raise ValueError("load a positive amount")
        self._entries.append(rupees)

    def pay(self, rupees: int) -> None:
        if not 0 < rupees <= self.balance:
            raise ValueError(f"cannot pay ₹{rupees}")
        self._entries.append(-rupees)

    def last(self, count: int) -> tuple[int, ...]:
        return tuple(self._entries[-count:])


wallet = Wallet()
wallet.load(500)
wallet.pay(120)
wallet.pay(90)
print(wallet.balance, wallet.last(2))
```

`load`, `pay` and `balance` look the same from outside, so not one caller has to be opened. And rule 2 needs no guard any more: the balance **is** the sum. The safest rule is one that your data have no way to break.

David Parnas gave this idea its name, **information hiding**: each part should hide one decision that is likely to change. Martin Fowler says it more sharply: the point of encapsulation is not to hide data but to hide design decisions.

::: predict A hole in the wall
Somebody adds this method, because the app wants to draw a chart: `def entries(self) -> list[int]: return self._entries`. What can go wrong? No underscore is touched anywhere.
---
```py run after=wallet2 wrong hl="chart.append(9_000)"
class ChartWallet(Wallet):
    def entries(self) -> list[int]:
        return self._entries


wallet = ChartWallet()
wallet.load(500)
chart = wallet.entries()
chart.append(9_000)
print("balance:", wallet.balance)
```
The method gave away the list itself, not what is in it. `chart` and `_entries` are two names for one object ([aliasing](@objects)), so the caller now has a key to the back door. Return a copy, or better a `tuple`, which cannot be changed. That is what `last` does above.
:::

::: bhola A gift on loading
"Who loads ₹1,000 or more gets ₹50 as a gift. And I want to see on the list which money was a gift." How many callers have to change? What changes inside?
---
```py run after=wallet2 hl="super().load(rupees) || GIFT"
GIFT_FROM, GIFT = 1_000, 50


class GiftWallet(Wallet):
    def load(self, rupees: int) -> None:
        super().load(rupees)
        if rupees >= GIFT_FROM:
            self._entries.append(GIFT)


wallet = GiftWallet()
wallet.load(1_000)
print(wallet.balance, wallet.last(2))
```
No caller changes: they all said "load", and nobody said "set the balance to". (In your own file you would put the two lines into `Wallet.load`. Here they stand in a class that extends it, so that you see only what is new.) To mark a gift *as* a gift, an entry must become more than a number, say a small object with an amount and a reason. That is one more change behind the wall.
:::

::: draw A lock for the kitchen oven
An oven has a temperature and a door. It must never be hotter than 60 degrees with the door open. Draw the class: what is private, which methods are the doors in the wall, and which method checks what? Then say aloud why the rule can never break.
---
```class alt="The class Oven hides its temperature and whether the door is open. Its methods are heat_to, cool_to, open_door, close_door and a readable temperature."
class Oven @0,0
- temperature: int
- door_open: bool
+ heat_to(degrees)
+ cool_to(degrees)
+ open_door()
+ close_door()
+ temperature() -> int
r: note "heat_to refuses above 60\nwhile the door is open" @1,0
q: note "open_door refuses\nwhile it is above 60" @1,1
r .. Oven
q .. Oven {to=b}
```
The rule joins **two** fields, so two methods must check it: the one that raises the heat and the one that opens the door. A setter for each field could not do that, because it sees only its own field.
:::

::: quiz A class has private fields and a public getter and setter for each. What does it hide?
- [ ] Its data
- [ ] Its design decisions
- [x] Next to nothing
---
Callers can read and write everything, and they know which fields there are and of which type. If you replace the balance by a list of entries, `set_balance` has no meaning any more, and every caller breaks.
:::

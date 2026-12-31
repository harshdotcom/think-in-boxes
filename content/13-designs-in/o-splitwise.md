---
title: "Design an app for shared expenses"
key: Shared expenses
lead: "Four friends, one trip, many bills. Who owes whom? The design needs exact money, several ways to split a bill, and a short list of payments at the end. The sums must come out at zero, to the last paisa."
hook: "Many small debts go round and round between four friends. In the end three payments are enough."
links: "value-objects: why money is counted in whole paise; strategy: each way of splitting is one object; event-sourcing: keep what happened and work out the rest; d-payments: when real money moves; o-seats: the next design, where two people want the same thing"
terms: "balance = what a person has paid minus what this person used; largest remainder = give the coins that are left over to those whose share was cut the most; ledger = a list of entries that is only added to, never rewritten; greedy = take what looks best now and never look back; NP-hard = no quick method is known that always finds the best answer"
docs: "Settling Multiple Debts Efficiently, Tom Verhoeff, Informatics in Education, 2004 | https://infedu.vu.lt/journal/INFEDU/article/612/file/pdf; Debts made simple, Splitwise, 2012 | https://blog.splitwise.com/2012/09/14/debts-made-simple/"
---
```scene alt="Four friends stand around a restaurant table with one long bill in the middle. Bhola waits with the bill. Each friend thinks a different number."
const g=room({lamp:0}); const t=table(120,g,230,{h:46}); paper(212,t-62,46,62,6,{}); person(70,g,{i:0,look:'r',mood:'doubt',pose:'think',think:'₹333.33?'}); person(170,g,{i:1,look:'r',mood:'worried',k:.92}); person(300,g,{i:2,look:'l',mood:'happy',k:.92,say:'I only had\nwater!'}); bhola(415,g,{look:'l',mood:'doubt',pose:'hips'}); text(235,30,'₹1,000 for three?',{size:16,b:1});
```

::: why
Money that is shared must obey one law: **nothing appears and nothing vanishes**. Whatever one person is owed, others owe, so all balances together are always zero. Two things attack this law. Division leaves crumbs: 1,000 divided by 3 is not a sum of money. And a balance that is stored and changed by hand drifts away from the bills it came from. So the design has two pillars: a split that hands out every last paisa, and balances that are never stored but always worked out from the list of bills.
:::

## What is a bill? | ask | who paid, who used, how much each

| Question | Answer |
| --- | --- |
| Who pays a bill? | one person |
| How is it split? | equally, by parts (2 to 1 to 1), or by exact amounts |
| Must all friends take part in each bill? | no |
| Currency? | one, rupees |
| Can one repay another? | yes, also a part |
| At the end? | as few payments as reasonably possible |
| **Left out** | moving real money, photos of bills, reminders |

The nouns are *friend, bill, share, debt, repayment, group*. Two of them turn out to be the same thing, and one should not be stored. Can you see which? Keep the question in mind until the second piece of code.

```class alt="Book owns many Bills. A Bill has one Split. Split is an interface implemented by Equally, ByParts and Exactly." gx=80 gy=90
class Book @0,0
- bills: list[Bill]
+ add(bill)
+ balances() -> Shares
class Bill @1,0
+ what: str
+ payer: str
+ total: int
+ split: Split
+ shares() -> Shares
interface Split @2,0 {c=y}
+ shares(total) -> Shares
class Equally @0.6,1
- people: list[str]
class ByParts @1.6,1
- parts: dict[str, int]
class Exactly @2.6,1
- amounts: Shares
Book *-- Bill {a=1 b=*}
Bill --> Split
Equally ..|> Split
ByParts ..|> Split
Exactly ..|> Split
```

## Hand out every paisa | the split | whole paise, and the crumbs go by a rule

::: predict Round each share
₹10.00 for three friends. You divide, round each share to whole paise, and store them. What is the sum of the shares? And for ₹20.00?
---
```py run wrong
for total in (1000, 2000):
    share = round(total / 3)
    print(f"{total} paise: 3 x {share} = {3 * share}")
```
Once a paisa is missing, once there is one too many. Each share is as right as it can be, and the sum is wrong. Rounding is a decision about the **whole** bill, so it can't be made for each person alone.
:::

The cure has three steps. Round every share **down**. Count what is left over: always fewer coins than people. Give one coin each to those who lost the most by rounding. This is the method of the **largest remainder**, and parliaments use it to hand out seats.

```py run as=split type hl="// whole || left = || def split_by"
from collections.abc import Iterable
from dataclasses import dataclass
from typing import Protocol

type Shares = dict[str, int]  # name to paise


def split_by(parts: dict[str, int], total: int) -> Shares:
    whole = sum(parts.values())
    shares = {name: total * p // whole for name, p in parts.items()}
    left = total - sum(shares.values())
    lost = sorted(parts, key=lambda n: -(total * parts[n] % whole))
    for name in lost[:left]:
        shares[name] += 1
    return shares


class Split(Protocol):
    def shares(self, total: int) -> Shares: ...


@dataclass(frozen=True)
class ByParts:
    parts: dict[str, int]

    def shares(self, total: int) -> Shares:
        return split_by(self.parts, total)


def equally(people: Iterable[str]) -> ByParts:
    return ByParts({name: 1 for name in people})


@dataclass(frozen=True)
class Exactly:
    amounts: Shares

    def shares(self, total: int) -> Shares:
        if sum(self.amounts.values()) != total:
            raise ValueError("the shares do not add up to the bill")
        return dict(self.amounts)
```

"Equally" lost its class on the way: it is "by parts" with one part each, so a small function that builds one is enough. The drawing had three boxes, the code needs two. That is not a failure of the drawing. It is what writing is for. Percentages need no class either: they are parts that happen to add up to 100.

Notice that no `float` appears. `total * p // whole` multiplies first and divides last, in whole numbers.

## Keep the bills, work out the rest | balances | paid minus used, and the sum is zero

```cells alt="A table of three bills and four friends. Hotel 4000: Asha plus 3000, the others minus 1000. Dinner 900 for three, paid by Ravi: Ravi plus 600, Asha and Meena minus 300. Taxi 400: Meena plus 300, others minus 100. The last row are the balances: Asha 2600, Ravi minus 500, Meena minus 1000, Tariq minus 1100."
in rupees | Asha {w=2} | Ravi {w=2} | Meena {w=2} | Tariq {w=2}
hotel, 4000 | +3000 {g w=2} | -1000 {w=2} | -1000 {w=2} | -1000 {w=2}
dinner, 900 | -300 {w=2} | +600 {g w=2} | -300 {w=2} | _ {w=2}
taxi, 400 | -100 {w=2} | -100 {w=2} | +300 {g w=2} | -100 {w=2}
balance | 2600 {y w=2} | -500 {y w=2} | -1000 {y w=2} | -1100 {y w=2}
> Each row adds up to zero, so the last row does too. Tariq did not eat.
```

In each row the payer gets the whole bill as a plus, and everybody who used something gets their share as a minus.

```py run as=book after=split hl="balance[bill.payer] += || def repay"
from collections import Counter


@dataclass(frozen=True)
class Bill:
    what: str
    payer: str
    total: int
    split: Split

    def __post_init__(self) -> None:
        if self.total <= 0:
            raise ValueError("a bill must be more than nothing")
        self.split.shares(self.total)  # refuse a wrong bill at birth


class Book:
    def __init__(self) -> None:
        self._bills: list[Bill] = []

    def add(self, bill: Bill) -> None:
        self._bills.append(bill)

    def repay(self, giver: str, taker: str, amount: int) -> None:
        used = Exactly({taker: amount})
        self.add(Bill("repaid", giver, amount, used))

    def balances(self) -> Counter[str]:
        balance: Counter[str] = Counter()
        for bill in self._bills:
            balance[bill.payer] += bill.total
            balance.subtract(bill.split.shares(bill.total))
        return balance


book = Book()
four = ["Asha", "Ravi", "Meena", "Tariq"]
book.add(Bill("hotel", "Asha", 4000_00, equally(four)))
book.add(Bill("dinner", "Ravi", 900_00, equally(four[:3])))
book.add(Bill("taxi", "Meena", 400_00, equally(four)))
```

```py run after=book
def show(balances: Counter[str]) -> str:
    return ", ".join(f"{n} {b / 100:.2f}" for n, b in balances.items())


print(show(book.balances()))
book.repay("Ravi", "Asha", 300_00)
print(show(book.balances()))
book.add(Bill("tea", "Tariq", 100_00, equally(four[:3])))
print(show(book.balances()))
print("sum:", sum(book.balances().values()))
```

Here is the answer to the question from the beginning. A **repayment is a bill**: Ravi pays ₹300, and the only one who "uses" it is Asha. No second class, no second table, no second formula. And the thing that should not be stored is the **debt**. It follows from the bills. If somebody corrects a bill from last week, nothing has to be repaired.

::: trap A balance column that you add to
`asha.balance += share` looks quicker, and one day a bill is saved while the program stops before the balance is. Now two places disagree, and nobody can say which one is right. If adding up becomes slow, store the balance as a **copy**, with the number of the last bill it includes. A copy can be thrown away and worked out again.
:::

## Few payments | settle | match who gets most with who owes most

Balances do not say who pays whom. Any set of payments that brings all to zero is right, so choose a short one. Go through the steps.

```arch alt="Before: Ravi, Meena and Tariq owe each other and Asha in a net of arrows. After looking at balances only, three arrows lead from Ravi, Meena and Tariq to Asha." gx=80 gy=70
step "Debt by debt: who owes whom, bill by bill. Five arrows, and some money passes through two hands."
a: person "Asha" "gets 2600" @1,0
r: person "Ravi" "owes 500" @0,1
m: person "Meena" "owes 1000" @1,1
t: person "Tariq" "owes 1100" @2,1
r -> a "700" {till=1 from=t to=l}
m -> a "900" {till=1}
t -> a "1000" {till=1 from=t to=r}
m -> r "200" {till=1}
t -> m "100" {till=1}
step "Look only at the balances. Everybody ends with the same money as before, and fewer people have to pay."
r -> a "500" {c=g from=t to=l}
m -> a "1000" {c=g}
t -> a "1100" {c=g from=t to=r}
```

The **greedy** way: let the one who owes most pay the one who gets most, as much as fits. At least one of the two is then at zero and leaves the room. With n people somebody leaves each time, and the last payment frees two. So there are never more than **n - 1** payments.

```py run as=settle after=book hl="min(gets, owes) || best[group]"
from heapq import heapify, heappop, heappush

type Payment = tuple[str, str, int]


def settle(balances: Counter[str]) -> list[Payment]:
    plus = [(-b, n) for n, b in balances.items() if b > 0]
    minus = [(b, n) for n, b in balances.items() if b < 0]
    heapify(plus)
    heapify(minus)
    payments: list[Payment] = []
    while minus:
        (a, giver), (b, taker) = heappop(minus), heappop(plus)
        owes, gets = -a, -b
        amount = min(gets, owes)
        payments.append((giver, taker, amount))
        if owes > amount:
            heappush(minus, (amount - owes, giver))
        if gets > amount:
            heappush(plus, (amount - gets, taker))
    return payments


def fewest(balances: Counter[str]) -> int:
    """The true minimum. Looks at all groups: 2 to the power of n."""
    money = [b for b in balances.values() if b]
    best = [0] * 2 ** len(money)
    for group in range(1, len(best)):
        members = [i for i in range(len(money)) if group >> i & 1]
        closed = sum(money[i] for i in members) == 0
        smaller = max(best[group ^ 1 << i] for i in members)
        best[group] = smaller + closed
    return len(money) - best[-1]
```

```py run after=settle
for giver, taker, amount in settle(book.balances()):
    print(f"{giver} pays {taker} {amount / 100:.0f}")
odd = Counter({"A": 500, "B": 400, "C": -400, "D": -300, "E": -200})
print(len(settle(odd)), "payments, but possible with", fewest(odd))
```

Greedy is not always the best. Here B and C could settle between themselves (400 and 400), and A, D and E among themselves (500 against 300 and 200): three payments, where greedy needs four. The rule behind it: a group whose balances add up to zero can close its own books, and each such group **saves one payment**. Finding the largest number of such groups is **NP-hard**. Tom Verhoeff showed this in 2004, in a paper that uses this very problem to invite people into computer science.

::: trade How do you settle?
- Each debt as it is | everyone pays only people they had lunch with, quick to explain | many payments | two or three people
- Greedy over balances | at most n - 1 payments, quick for any size | not always the fewest; you may pay someone you never ate with | the usual choice
- The true minimum | the fewest payments | doubles in work with each person: 20 people are a million groups | small groups, or to test the greedy one
:::

Splitwise wrote in 2012 that its own simplification keeps two more promises: nobody ends up owing a person they did not owe before, and nobody owes more in total. Our greedy version does not promise the first. Ask which one your users want before you optimise.

## Test the law | the test | random bills, zero in the end

```py run after=settle hl="assert sum(book.balances().values()) == 0 || assert not any"
import random

dice = random.Random(1)
worst = 0
for _ in range(300):
    names = "ABCDEF"[: dice.randint(2, 6)]
    book = Book()
    for _ in range(dice.randint(1, 8)):
        parts = {n: dice.randint(1, 9) for n in names}
        total = dice.randint(1, 99_999)
        book.add(Bill("x", dice.choice(names), total, ByParts(parts)))
    assert sum(book.balances().values()) == 0
    payments = settle(book.balances())
    assert len(payments) < len(names)
    worst = max(worst, len(payments) - fewest(book.balances()))
    for giver, taker, amount in payments:
        book.repay(giver, taker, amount)
    assert not any(book.balances().values())
print("300 trips settled, at most", worst, "payments too many")
```

(The greedy method always found the fewest here. With random amounts a group that closes by itself is rare.) Not one line names an expected number. The test states three **laws**: the sum is zero, there are fewer payments than people, and after paying nobody owes anything. Put `round` back into `split_by` and the first law breaks within a few trips.

::: bhola Asha did not eat the fish
"In my restaurant they always fight! One had fish, two shared a dessert, and the tip is for everybody. *By item*, please." Which classes change?
---
None. A new way to split is a new `Split`.

```py run after=book hl="class ByItems"
@dataclass(frozen=True)
class ByItems:
    """Each dish has a price and eaters. Tip and tax follow the food."""

    dishes: list[tuple[int, list[str]]]

    def shares(self, total: int) -> Shares:
        food: Counter[str] = Counter()
        for price, eaters in self.dishes:
            food.update(equally(eaters).shares(price))
        if total < sum(food.values()):
            raise ValueError("the dishes cost more than the bill")
        return split_by(dict(food), total)


dishes = [
    (450_00, ["Ravi"]),  # fish
    (200_00, ["Asha", "Meena"]),  # dessert, shared
    (350_00, ["Asha"]),
]
dinner = Bill("dinner", "Ravi", 1100_00, ByItems(dishes))
print(dinner.split.shares(dinner.total))
```
The food was ₹1,000 and the bill ₹1,100. Splitting the **whole** bill in the ratio of the food shares spreads the tip fairly, and `split_by` still hands out every paisa. One rule for crumbs, used in every split.
:::

::: draw The tables
The app moves from memory to a database. Draw the tables. Where does the split go, and what happens to the balance?
---
```er alt="Groups have bills, a bill has shares, a member belongs to a group. A share row holds the bill, the member and the paise." gx=90
table members @0,0
id bigint PK
group_id bigint FK
name text
table bills @1,0
id bigint PK
group_id bigint FK
payer_id bigint FK
total_paise bigint
replaces_id bigint FK
table shares @2,0
bill_id bigint PK
member_id bigint PK
paise bigint
members 1--0..* bills "pays"
bills 1--1..* shares "is split into"
```
Store the **result** of the split, one row for each person. Later nobody should have to run the rounding of 2027 again to know what 2026 owed. The balance is a query over both tables. A corrected bill is a new row that points to the one it replaces, so the history stays.
:::

::: ask Bills in two currencies?
Keep a balance for each person **and** currency, and never add rupees to dirhams. Convert only at the end, when the friends settle, at one rate that all can see and that is written down with the payment. A rate used silently in the middle makes yesterday's balances change today.
:::

::: ask Two friends add a bill at the same second. Is that a problem?
Hardly. Each adds a row, nobody overwrites anything, and the balance is worked out from both. That is a gift of keeping a list of facts. Trouble starts only with "settle up": both press the button and the same debt is paid twice. Tie each payment to the last bill it has seen, and refuse it if there are newer ones.
:::

::: quiz Why must all balances of a group add up to zero?
- [ ] Because the greedy method needs it
- [x] Because each bill adds the same amount for the payer as it takes from the users
- [ ] Because every group settles at the end
---
One bill changes the sum by *total minus all shares*, and that is zero as long as the split hands out everything. So the law for the whole book rests on the law for one split. That is why the crumbs mattered.
:::

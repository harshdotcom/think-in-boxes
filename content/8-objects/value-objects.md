---
title: "Value objects: money, dates, addresses"
key: Values
lead: "Some things are only what they say. One hundred rupees are one hundred rupees, whichever note you hold. Make small types for such things: equal by content, never changed, and right from birth."
hook: "Swap two notes of ₹100 and nobody notices. Swap two lunch boxes that look the same, and two people eat the wrong lunch."
links: "objects: identity, the other half of this lesson; encapsulation: the rule is checked at birth and holds for ever; choose-store: how to store money in a table; aggregates: entities and values put together; smells: strings and numbers where a type is missing"
terms: "value object = a small object that is equal to another when its data are equal, and never changes; entity = an object with an identity that stays the same while its data change; immutable = it cannot be changed after it is made; minor unit = the smallest coin of a currency, for example one paisa"
docs: "Value Object, Martin Fowler | https://martinfowler.com/bliki/ValueObject.html; dataclasses, Python documentation | https://docs.python.org/3/library/dataclasses.html; Floating-point arithmetic, issues and limitations, the Python tutorial | https://docs.python.org/3/tutorial/floatingpoint.html; Supported currencies and minor units, Stripe | https://docs.stripe.com/currencies"
---
```scene alt="On the left of a table lie two notes of one hundred rupees with an equals sign between them. On the right stand two lunch boxes that look the same, and the equals sign between them is crossed out."
const g=room({lamp:240}); const t=table(40,g,400,{h:44}); box(58,t-46,62,34,'₹100',{fill:'g',size:15}); text(136,t-22,'=',{size:26,b:1}); box(152,t-46,62,34,'₹100',{fill:'g',size:15}); dabba(296,t,{code:'B7',k:.9}); text(345,t-22,'=',{size:26,b:1}); line(334,t-16,357,t-44,{c:'r',w:4}); dabba(394,t,{code:'B7',k:.9}); text(136,t-62,'swap them: who cares',{size:14,c:'soft'}); text(345,t-84,'swap them: trouble',{size:14,c:'soft'});
```

::: why
In the last lessons every object was somebody: this box, this wallet, this order. But most facts in a program are not somebody. An amount, a date, a colour, an address: they have **no life of their own**. Nobody asks "which 120 rupees?". If you treat such facts as bare numbers and strings, the program forgets what they mean, and it will add rupees to kilometres without a word. If you treat them as somebody, you get two amounts of ₹120 that are "not equal". They need a third way.
:::

::: talk
juhi: What does a thali cost?
bhola: A hundred and twenty.
juhi: A hundred and twenty *what*?
gadbad laugh: Metres! Minutes! Dollars! The number does not mind.
:::

## Money is not a decimal number | the trap | count the smallest coin, in whole numbers

```py run wrong
total = 0.0
for _ in range(10):
    total += 0.10
print(total, total == 1.0)
print(1.10 * 3)
```

Ten coins of ten paise are not one rupee? The machine stores a `float` as a fraction of powers of two, and one tenth does not fit into that, as one third does not fit into 0.333. The error is tiny, but `==` sees it, and in a million bills the accountant sees it too.

::: trade How do you store an amount?
- `float` | fast, built in | small errors in every sum | measurements, never money
- Whole number of the smallest coin (paise) | exact, small, fast, works in every language | you must know how many digits a currency has | the usual choice in APIs and in memory
- `Decimal` | exact in tens, any number of digits | slower, and you must say how to round | interest, tax rates, fuel at three digits
:::

Stripe, for example, takes all amounts as whole numbers in the smallest unit: 1099 means 10.99 dollars, but 500 means 500 yen, because the yen has no smaller coin. So the number alone is still not enough. It needs its currency.

## Equal means equal inside | equality | two values with the same data are the same

```py run type as=money hl="frozen=True || __post_init__ || def __add__"
from dataclasses import dataclass


@dataclass(frozen=True)
class Money:
    paise: int
    currency: str = "INR"

    def __post_init__(self) -> None:
        if not isinstance(self.paise, int):
            raise TypeError("count paise in whole numbers")

    def __add__(self, other: "Money") -> "Money":
        if self.currency != other.currency:
            raise ValueError(f"{self.currency} plus {other.currency}?")
        return Money(self.paise + other.paise, self.currency)

    def __str__(self) -> str:
        return f"{self.currency} {self.paise / 100:,.2f}"


thali, lassi = Money(12_000), Money(4_550)
print(thali + lassi)
print(thali == Money(12_000), thali is Money(12_000))
print({thali: "thali"}[Money(12_000)])
```

A **dataclass** writes `__init__` and `__eq__` for you from the list of fields. Two `Money` objects with the same data are now equal, although they are two objects in memory. And with `frozen=True` they can also be keys in a dictionary: Python then derives the hash from the fields.

```py after=money error="ValueError"
print(thali + Money(500, "USD"))
```

That line is the reward. With bare numbers it would have printed 12,500, and somebody would have paid it. (Dividing by 100 in `__str__` is for the eye only. No sum is ever made with the result. And a currency without small coins would need its own number of digits there.)

## A value never changes | immutable | do not change it, make a new one

Why frozen? Because values get shared. Two orders to the same office may hold the same address object.

::: predict One office moves
```py plain
office = Address("Fort Road 1", "400001")
monday, friday = Order(office), Order(office)
friday.address.street = "Marine Drive 9"
```
Only Friday's lunch should go to the new street. Where does Monday's go?
---
```py run wrong
from dataclasses import dataclass


@dataclass
class Address:
    street: str
    pin: str


@dataclass
class Order:
    address: Address


office = Address("Fort Road 1", "400001")
monday, friday = Order(office), Order(office)
friday.address.street = "Marine Drive 9"
print(monday.address)
```
Also to Marine Drive, and with the wrong pin code. Both orders hold a name tag on **one** address. This is the aliasing bug.
:::

An immutable value makes this mistake impossible. You do not repaint the address, you give the order another one:

```py run hl="replace(office || friday.address = "
from dataclasses import dataclass, replace


@dataclass(frozen=True)
class Address:
    street: str
    pin: str


@dataclass
class Order:
    address: Address


office = Address("Fort Road 1", "400001")
monday, friday = Order(office), Order(office)
friday.address = replace(office, street="Marine Drive 9", pin="400020")
print(monday.address.street, "|", friday.address.street)
```

```arch alt="Before, Monday and Friday both point to one address. After the change Monday still points to the old address and Friday to a new one." gx=110
step "Two orders share one address. As long as nobody can change it, sharing is safe and saves memory."
m: step "monday" @0,0
f: step "friday" @0,1
object a1 "Address" @1,0
street = "Fort Road 1"
m -> a1
f -> a1 {till=1}
step "Friday gets a new value. The old one is untouched, so Monday does not notice."
object a2 "Address" @1,1
street = "Marine Drive 9"
f -> a2
```

There is a second gift. A frozen object is checked **once**, at birth. An amount or a pin code that was right when it was made is right for ever, and no function after that has to check it again. It is also safe to hand to ten threads.

::: trap Frozen on the outside
`frozen=True` stops you from giving a field a new object. It does not freeze what is inside. A frozen dataclass with a `list` field can still be changed with `basket.items.append(...)`. Use a `tuple`. The Python manual says it openly: truly immutable objects of your own are not possible, only well-guarded ones.
:::

## Somebody or something | entity or value | would you notice if it were swapped?

The other kind of object, the one with a life, is called an **entity**. The test is one question: *if I swap it for another one with exactly the same data, has anything changed?*

| | Entity | Value object |
| --- | --- | --- |
| Examples | order, customer, rider, box B7 | money, date, address, colour, position |
| Equal when | it is the same one (same id) | all data are equal |
| Over time | keeps its identity while its data change | never changes, is replaced |
| Has an id | yes | no |
| In a table | a row of its own | usually columns in the row of its entity |

```class alt="Order is an entity with an id. Two arrows lead from it to the value objects Money and Address."
class Order @1,0 "Order (entity)"
- id: str
- total: Money
- deliver_to: Address
+ move_to(address)
class Money @0,1 "Money (value)" {c=y}
+ paise: int
+ currency: str
class Address @2,1 "Address (value)" {c=y}
+ street: str
+ pin: str
Order --> Money
Order --> Address
```

It depends on **your** world, not on the thing. For Dabba a banknote is a value. For the central bank, which tracks serial numbers, it is an entity. An address is a value in an order, and an entity in the land registry.

How do you compare entities? In memory, leave Python's `==` alone, and the same object is the same order. When an order may be loaded twice from the database, compare the ids.

::: bhola Three friends, one bill
"Three friends ate for ₹100 and want to pay equal parts. And not one paisa may be missing in the evening!" Give `Money` a method `split(parts)`. A third of ₹100 does not exist.
---
```py run after=money hl="divmod"
class SplitMoney(Money):
    def split(self, parts: int) -> list[Money]:
        each, left = divmod(self.paise, parts)
        return [
            Money(each + (1 if i < left else 0), self.currency)
            for i in range(parts)
        ]


shares = SplitMoney(10_000).split(3)
print(*shares, sep="  ")
print("together:", sum(share.paise for share in shares))
```
```cells alt="Ten thousand paise are split into 3334, 3333 and 3333."
bill | 10000 {y w=3}
parts | 3334 {g} | 3333 | 3333
> the one paisa that is left over goes to the first part, so nothing is lost
```
Who gets the extra paisa is a business rule, so ask Bhola. That no paisa may disappear is an invariant, so test it. The rule now lives in the type, and every place that splits a bill gets it for free. (The method would stand in `Money` itself. The extra class only shows it alone.)
:::

::: draw A slot of time
Dabba lets customers choose when lunch comes: from 12:30 to 13:00. Draw this as a value object. Which fields? Which rule must hold at birth? Which two or three questions should it answer, so that nobody compares hours by hand any more?
---
```class alt="A value class Slot with start and end, and the methods contains, overlaps and minutes. A note says that start must be before end."
class Slot @0,0 "Slot (value)" {c=y}
+ start: time
+ end: time
+ contains(moment) -> bool
+ overlaps(other: Slot) -> bool
+ minutes() -> int
n: note "at birth:\nstart is before end" @1,0
n .. Slot
```
`overlaps` is the method that people write wrongly in three different places when the type is missing: `self.start < other.end and other.start < self.end`. Now it exists once.
:::

::: quiz Which of these is a value object in a taxi app?
- [ ] The driver
- [ ] The ride, from order to payment
- [x] The point on the map where the ride starts
---
A point is its two coordinates and nothing else. The driver may change the car, the phone and even the name, and is still the same driver. The ride goes through many states and stays the same ride.
:::

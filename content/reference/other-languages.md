---
title: "The same design in Python, Java and Go"
key: Other languages
lead: "This course speaks Python, and your next project may not. Here is one small design, a swappable rule with a factory, written three times. The boxes and arrows stay the same. What changes is how a language lets you say them."
wide: 1
docs: "Records, Java 21 language guide | https://docs.oracle.com/en/java/javase/21/language/records.html; Effective Go | https://go.dev/doc/effective_go; typing.Protocol, Python | https://docs.python.org/3/library/typing.html#typing.Protocol; C++ Core Guidelines | https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines"
---
## One design

Delivery at Dabba is priced by a **rule** that changes with the weather and with Bhola's mood. The till asks the rule and does not know which one it is: a [Strategy](@strategy). Which rule is in force stands as a word in a settings file, and one function turns the word into an object: a [simple factory](@factory-method).

```class alt="Checkout asks the interface FeeRule. Flat, PerKm and FreeAbove implement it. FreeAbove holds another FeeRule. The function make_rule creates one of them from a word." gx=70
class Checkout @0,0
- rule: FeeRule
+ bill(order) -> int
interface FeeRule @1,0
+ fee(order) -> int
class Flat @0,1
- amount: int
class PerKm @1,1
- rate: int
class FreeAbove @2,1
- limit: int
- otherwise: FeeRule
f: step "make_rule(word)" "the factory" @2,0
Checkout --> FeeRule "asks"
Flat ..|> FeeRule
PerKm ..|> FeeRule
FreeAbove ..|> FeeRule
f ..> FeeRule "returns"
```

All three programs do the same: three words, one order of ₹640 over 3.5 km, and one word that nobody knows. Compare the outputs first. They are equal, letter by letter.

## Python

```py run hl="class FeeRule(Protocol) || RULES: dict || raise ValueError"
from collections.abc import Callable
from dataclasses import dataclass
from typing import Protocol


@dataclass(frozen=True)
class Order:
    total: int
    km: float


class FeeRule(Protocol):
    def fee(self, order: Order) -> int: ...


@dataclass(frozen=True)
class Flat:
    amount: int

    def fee(self, order: Order) -> int:
        return self.amount


@dataclass(frozen=True)
class PerKm:
    rate: int

    def fee(self, order: Order) -> int:
        return int(self.rate * order.km)


@dataclass(frozen=True)
class FreeAbove:
    limit: int
    otherwise: FeeRule

    def fee(self, order: Order) -> int:
        return 0 if order.total >= self.limit else self.otherwise.fee(order)


RULES: dict[str, Callable[[], FeeRule]] = {
    "flat": lambda: Flat(40),
    "per_km": lambda: PerKm(12),
    "friday": lambda: FreeAbove(500, Flat(40)),
}


def make_rule(word: str) -> FeeRule:
    if word not in RULES:
        raise ValueError(f"no rule called {word}")
    return RULES[word]()


@dataclass(frozen=True)
class Checkout:
    rule: FeeRule

    def bill(self, order: Order) -> int:
        return order.total + self.rule.fee(order)


for word in ("flat", "per_km", "friday", "moon"):
    try:
        till = Checkout(make_rule(word))
        print(f"{word:7}{till.bill(Order(640, 3.5))}")
    except ValueError as error:
        print(error)
```

## Java

```java run hl="interface FeeRule || implements FeeRule || Map<String, Supplier<FeeRule>> || throw new IllegalArgumentException"
import java.util.Map;
import java.util.function.Supplier;

public class Main {
    record Order(int total, double km) {}

    interface FeeRule {
        int fee(Order order);
    }

    record Flat(int amount) implements FeeRule {
        public int fee(Order order) {
            return amount;
        }
    }

    record PerKm(int rate) implements FeeRule {
        public int fee(Order order) {
            return (int) (rate * order.km());
        }
    }

    record FreeAbove(int limit, FeeRule otherwise) implements FeeRule {
        public int fee(Order order) {
            return order.total() >= limit ? 0 : otherwise.fee(order);
        }
    }

    static final Map<String, Supplier<FeeRule>> RULES = Map.of(
        "flat", () -> new Flat(40),
        "per_km", () -> new PerKm(12),
        "friday", () -> new FreeAbove(500, new Flat(40)));

    static FeeRule makeRule(String word) {
        Supplier<FeeRule> maker = RULES.get(word);
        if (maker == null) {
            throw new IllegalArgumentException("no rule called " + word);
        }
        return maker.get();
    }

    record Checkout(FeeRule rule) {
        int bill(Order order) {
            return order.total() + rule.fee(order);
        }
    }

    public static void main(String[] args) {
        for (String word : new String[] {"flat", "per_km", "friday", "moon"}) {
            try {
                Checkout till = new Checkout(makeRule(word));
                int bill = till.bill(new Order(640, 3.5));
                System.out.printf("%-7s%d%n", word, bill);
            } catch (IllegalArgumentException error) {
                System.out.println(error.getMessage());
            }
        }
    }
}
```

## Go

```go run hl="type FeeRule interface || func (f Flat) Fee || (FeeRule, error) || if err != nil"
package main

import "fmt"

type Order struct {
	Total int
	Km    float64
}

type FeeRule interface {
	Fee(o Order) int
}

type Flat struct{ Amount int }

func (f Flat) Fee(o Order) int { return f.Amount }

type PerKm struct{ Rate int }

func (p PerKm) Fee(o Order) int { return int(float64(p.Rate) * o.Km) }

type FreeAbove struct {
	Limit     int
	Otherwise FeeRule
}

func (f FreeAbove) Fee(o Order) int {
	if o.Total >= f.Limit {
		return 0
	}
	return f.Otherwise.Fee(o)
}

var rules = map[string]func() FeeRule{
	"flat":   func() FeeRule { return Flat{40} },
	"per_km": func() FeeRule { return PerKm{12} },
	"friday": func() FeeRule { return FreeAbove{500, Flat{40}} },
}

func MakeRule(word string) (FeeRule, error) {
	maker, ok := rules[word]
	if !ok {
		return nil, fmt.Errorf("no rule called %s", word)
	}
	return maker(), nil
}

type Checkout struct{ rule FeeRule }

func (c Checkout) Bill(o Order) int { return o.Total + c.rule.Fee(o) }

func main() {
	for _, word := range []string{"flat", "per_km", "friday", "moon"} {
		rule, err := MakeRule(word)
		if err != nil {
			fmt.Println(err)
			continue
		}
		till := Checkout{rule}
		fmt.Printf("%-7s%d\n", word, till.Bill(Order{640, 3.5}))
	}
}
```

## What is really different

| | Python | Java | Go |
| --- | --- | --- | --- |
| Who says that `Flat` is a `FeeRule`? | nobody: the methods fit (`Protocol`), or the class inherits from an `ABC` | the class itself: `implements` | nobody: the methods fit |
| Who checks it? | a type checker, before you run it, if you use one | the compiler | the compiler |
| What if a method is missing? | without a checker: an error when it is called, or with an `ABC` when the object is made | does not compile | does not compile, at the place where you use it *as* a rule |
| How does failure travel? | an exception | an exception | a second result, `err`, which you look at each time |
| Private | a leading `_`, by agreement | `private`, enforced | a small first letter, enforced outside the *package* |
| A rule without a class | any function | a lambda, since the interface has one method | a function type, which can have methods too |
| Inheritance | yes, also several parents | one parent, many interfaces | none: put one struct into another |

The first row changes how you work. In Python and Go you can write the **interface later**, on the side of the one who uses it, for a class that has never heard of it. In Java the class has to know its interfaces. If it belongs to somebody else, you need an [adapter](@adapter).

The fourth row changes how the code looks. In Java and Python the good path stands alone and the bad one is somewhere below. In Go each step that can fail is followed by its `if`. That is longer, and it is hard to overlook where it may stop. The thinking behind it is the same in all: [design the errors](@error-design).

::: predict Which languages notice it?
Somebody adds a class `Rain` and misspells the method: `fees` instead of `fee`. Then `Rain` goes into the table of rules, under the word "rain". Nobody has used the word yet. Who notices, and when?
---
**Java**: at once. `Rain implements FeeRule` does not compile, since `fee` is missing. **Go**: at once too, because the table wants functions that return a `FeeRule`. If `Rain` stood alone in a file and nobody used it as a rule, Go would be content. **Python**: `mypy` says it at once, for the same reason as Go. If nobody runs the checker, the program starts happily and falls over on the first rainy day. So with Python, the checker is a part of the design and not a luxury.
:::

## One table for the road

The same idea in four languages. C++ means C++20, Java means 21.

| | Python | Java | Go | C++ |
| --- | --- | --- | --- | --- |
| **Interface** | `class Rule(Protocol)` or `ABC` | `interface Rule` | `type Rule interface { ... }` | a class with `virtual int fee(...) const = 0;` and a virtual destructor, or a `concept` for templates |
| **Value object** | `@dataclass(frozen=True)` | `record Money(int paise) {}` | a `struct`: copied when passed, and `==` works if it works for all its fields | a `struct` with `bool operator==(const Money&) const = default;` |
| **Enum** | `class Status(StrEnum)` | `enum Status { NEW, PAID }`, may have methods | constants with `iota`: a number, so check it at the border | `enum class Status { New, Paid };` |
| **Lock** | `with lock:` | `synchronized (this) { }` or `lock.lock()` with `finally` | `mu.Lock()` and `defer mu.Unlock()` | `std::scoped_lock guard(m);` |
| **Perhaps nothing** | `Order \| None` | `Optional<Order>` as a result | `(Order, bool)`, or a pointer that may be `nil` | `std::optional<Order>` |
| **Failure** | `raise`, `try`, `except` | `throw`; *checked* ones must be named in the signature | `return nil, err` | `throw`, or a result type |
| **Clean up in any case** | `with open(...)` | `try (var f = ...)` | `defer f.Close()` | the destructor (RAII) |
| **Who owns the memory?** | the collector | the collector | the collector | you: `std::unique_ptr` for one owner, `std::shared_ptr` for several |
| **Many at once** | threads, `asyncio`, processes | threads, light *virtual* threads | `go f()` and channels | `std::jthread` |
| **Closed set of kinds** | `Circle \| Square` with `match` | `sealed interface` with `switch` | not in the language: a `switch` on the type, with a `default` | `std::variant` with `std::visit` |

Three traps for travellers:

- **`==` in Java**, between two objects, asks whether they are the *same* one. For the same content, write `a.equals(b)`. Records bring a good `equals` with them.
- **A `nil` in Go** is not always `nil`. An interface remembers the type of what it holds, so one that holds a nil pointer is itself *not* `nil`, so `err != nil` can be true although nothing went wrong. Return a plain `nil`.
- **A copy in C++** is made by `auto x = y;`, for the whole object. Pass a derived object *by value* to something that wants the base, and the part that made it special is cut off (**slicing**). Pass interfaces by reference or by pointer.

::: exercise The rain rule, twice
"When it rains, ₹20 more, on top of any rule." Add `Rain` to the Java and to the Go program without touching a line that is there already, except for one new entry in the table. How many lines in each?
---
```java plain
record Rain(FeeRule inner) implements FeeRule {
    public int fee(Order order) {
        return inner.fee(order) + 20;
    }
}
// in the table:  "rain", () -> new Rain(new PerKm(12))
```
```go plain
type Rain struct{ Inner FeeRule }

func (r Rain) Fee(o Order) int { return r.Inner.Fee(o) + 20 }

// in the table:  "rain": func() FeeRule { return Rain{PerKm{12}} },
```
Five lines and two. Both are the same box in the drawing: a rule that holds a rule, a [Decorator](@decorator). If a design survives the move to another language with only its spelling changed, you have understood the design and not only the code.
:::

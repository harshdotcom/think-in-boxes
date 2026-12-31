---
title: "Interpreter: a small language of your own"
key: Interpreter
lead: "When the rules change faster than the program, let people write them down as short sentences. A grammar says which sentences are allowed, a tree of small objects holds one of them, and each object knows what it means."
hook: "Bhola writes his offers on slips of paper. The machine reads each slip, takes the sentence apart, and hangs it up as a tree. Then every order is held against the tree."
links: "composite: the tree is one, with and and or as groups; visitor: when the same tree has to answer several questions; strategy: rules as objects, here put together by a reader and not by a programmer; tools: a model that writes such sentences needs the same narrow grammar; threats: a sentence from a stranger is an attack until proven otherwise"
terms: "interpreter = objects that represent the sentences of a small language and can work out their meaning; grammar = the rules that say which sentences are allowed; token = the smallest piece with a meaning, a word, a number or a sign; parser = code that turns a row of tokens into a tree; abstract syntax tree = the sentence as a tree, without brackets and spaces; precedence = which sign binds more tightly, such as and before or; domain-specific language (DSL) = a small language for one subject"
docs: "Parsing Expressions, Crafting Interpreters, Robert Nystrom | https://craftinginterpreters.com/parsing-expressions.html; eval, Python documentation | https://docs.python.org/3/library/functions.html#eval; Common Expression Language in Kubernetes | https://kubernetes.io/docs/reference/using-api/cel/"
---
```scene alt="Left, Bhola holds a slip of paper that says: friday and 500. An arrow leads to a small tree of three boxes on the wall: and at the top, day and total below. Juhi hangs up the last box."
const g=room({lamp:0}); bhola(66,g,{look:'r',mood:'proud',pose:'give'}); paper(104,g-98,104,46,'',{fill:'y'}); text(156,g-78,'friday',{size:16,b:1,c:'dark'}); text(156,g-60,'and 500',{size:16,b:1,c:'dark'}); arrow([216,g-78],[250,g-78],{c:'soft'}); line(330,66,288,104,{c:'soft',w:4}); line(330,66,376,104,{c:'soft',w:4}); box(300,38,60,34,'and',{fill:'v',size:18}); box(252,102,74,34,'friday',{fill:'g',size:16}); box(342,102,74,34,'≥ 500',{fill:'g',size:16}); juhi(438,g,{look:'l',mood:'happy',hr:[410,134]});
```

::: why
Some knowledge does not belong to the programmers. Which orders get a discount is decided by the kitchen, new each week. If each rule is code, each idea needs a programmer, a test and a release, and it waits in line for days. If each rule is a **setting** (*minimum amount*, *day*), you soon have forty settings, and the forty-first wish does not fit. Between the two lies a third way. People have always written rules down as sentences: *on Fridays, from 500 rupees on*. A sentence is made of a few words and a few ways to join them. With ten words and three joints, there are more sentences than you could ever program one by one.
:::

::: talk
bhola: Friday, over 500, ten percent off.
bhola: Next week: Sunday, or somebody orders lassi.
juhi: Will this go on?
bhola proud: Every week! I have a notebook full of them.
juhi think: Then I will not write your rules. I will teach the till to **read** them.
:::

## The first idea is dangerous | the trap first | eval runs everything, not only your rules

Python can already read sentences like `total >= 500`. One line, and you are done:

```py run wrong hl="eval(rule"
facts = {"total": 640, "day": "friday"}
rule = 'total >= 500 and day == "friday"'
print(eval(rule, {"__builtins__": {}}, facts))

nasty = "().__class__.__base__.__subclasses__()"
print(len(eval(nasty, {"__builtins__": {}}, facts)) > 100)
```

The first rule is fine. The second is a "rule" too. Although we gave `eval` no functions at all, it climbs from an empty tuple to a list of the classes in the running program, and from there one can reach those that open files. The manual says it plainly: `eval` executes arbitrary code, and removing the built-in functions is not a security mechanism. Whoever may write a rule could then do everything that your server can do. So build a language that **cannot say** anything else.

## Write down what may be said | grammar | words, checks, and, or: four lines

```text
rule   = both  { "or"  both }
both   = check { "and" check }
check  = "(" rule ")"  |  name sign value
sign   = ">=" | "<=" | "is" | "has"
```

Read `=` as *is made of*, `|` as *or else*, and `{ }` as *as often as you like, also never*. This is the whole language. It has two facts hidden in it that are often overlooked:

- `rule` is made of `both`, and not the other way round. So **and** binds more tightly than **or**, as in mathematics × before +. This is called **precedence**, and it is made by the *order of the lines*.
- `check` contains `rule` again, in brackets. This circle allows any depth.

And there is something that is not in it: no loop, no function, no assignment. A rule in this language always comes to an end, and it can change nothing. That is a feature. Kubernetes has made the same choice: users may write rules in a small language called CEL. While one runs, its cost is counted, and it is stopped when a budget is used up.

## One class for each kind of node | the pattern | a sentence is a tree, and each node knows its meaning

```class gy=60 alt="Rule, the abstract expression, has holds with facts. Check is the terminal expression. Both and Either are nonterminal expressions and hold two rules each. The till, the client, asks a rule."
class Till @0,0 "Till (client)"
interface Rule @1,0 "Rule (abstract expression)"
+ holds(facts: Facts) -> bool
class Check @0,1 "Check (terminal)"
- name, sign, value
+ holds(facts)
class Both @1,1 "Both (nonterminal)"
- left: Rule
- right: Rule
+ holds(facts)
class Either @2,1 "Either (nonterminal)"
- left: Rule
- right: Rule
+ holds(facts)
Till --> Rule "holds?"
Check ..|> Rule
Both ..|> Rule
Either ..|> Rule
```

```py run as=nodes type hl="self.left.holds(facts) and || self.left.holds(facts) or"
from dataclasses import dataclass
from typing import Protocol

type Value = int | str
type Facts = dict[str, int | str | list[str]]


class Rule(Protocol):
    def holds(self, facts: Facts) -> bool: ...


@dataclass(frozen=True)
class Check:
    name: str
    sign: str
    value: Value

    def holds(self, facts: Facts) -> bool:
        match self.sign, facts[self.name], self.value:
            case ">=", int(have), int(want):
                return have >= want
            case "<=", int(have), int(want):
                return have <= want
            case "is", have, want:
                return have == want
            case "has", list(have), str(want):
                return want in have
        raise TypeError(f"{self.name} {self.sign} {self.value}")


@dataclass(frozen=True)
class Both:
    left: Rule
    right: Rule

    def holds(self, facts: Facts) -> bool:
        return self.left.holds(facts) and self.right.holds(facts)


@dataclass(frozen=True)
class Either:
    left: Rule
    right: Rule

    def holds(self, facts: Facts) -> bool:
        return self.left.holds(facts) or self.right.holds(facts)


order: Facts = {"total": 640, "day": "friday", "dishes": ["idli"]}
rule = Both(Check("total", ">=", 500), Check("day", "is", "friday"))
print(rule.holds(order))
```

This is the pattern as the book describes it: a class for each kind of sentence in the grammar, and a method that says what it *means*. `facts` is the **context**. You have seen the shape before. It is a [Composite](@composite), and `holds` is the question that runs down the tree. The book leaves one thing open: who builds the tree?

## From letters to a tree | the parser | first cut into tokens, then one function per grammar line

```cells alt="The text total >= 500 and day is friday, cut into seven tokens. The first three and the last three each become a check, and the word and joins them."
tokens | total {b} {w=2} | >= {b} {w=2} | 500 {b} {w=2} | and {v} {w=2} | day {b} {w=2} | is {b} {w=2} | friday {b} {w=2}
tree | Check {g} {w=6} | Both {v} {w=2} | Check {g} {w=6}
> seven tokens become three nodes
```

Two steps. First cut the text into **tokens**. Then write **one function for each line of the grammar**, and let them call each other in the way the lines do. This is called **recursive descent**, and many real compilers work like this.

```py run after=nodes as=parser hl="def rule(self) || def both(self) || def check(self) || self.expect"
import re

TOKEN = re.compile(r"\s*(>=|<=|[()]|\w+)")


class Parser:
    def __init__(self, text: str) -> None:
        self.text, self.at = text, 0

    def peek(self) -> str:
        found = TOKEN.match(self.text, self.at)
        return found[1] if found else ""

    def take(self) -> str:
        found = TOKEN.match(self.text, self.at)
        if found is None:
            raise self.wrong("the rule ends too early")
        self.at = found.end()
        return found[1]

    def expect(self, *allowed: str) -> str:
        if self.peek() not in allowed:
            raise self.wrong("expected " + " or ".join(allowed))
        return self.take()

    def wrong(self, why: str) -> SyntaxError:
        arrow = " " * self.at + "^"
        return SyntaxError(f"{why}\n  {self.text}\n  {arrow}")

    def rule(self) -> Rule:
        left = self.both()
        while self.peek() == "or":
            self.take()
            left = Either(left, self.both())
        return left

    def both(self) -> Rule:
        left = self.check()
        while self.peek() == "and":
            self.take()
            left = Both(left, self.check())
        return left

    def check(self) -> Rule:
        if self.peek() == "(":
            self.take()
            inner = self.rule()
            self.expect(")")
            return inner
        name = self.expect("total", "day", "dishes")
        sign = self.expect(">=", "<=", "is", "has")
        value = self.take()
        number = value.isdigit()
        return Check(name, sign, int(value) if number else value)


def read(text: str) -> Rule:
    parser = Parser(text)
    rule = parser.rule()
    if text[parser.at :].strip():
        raise parser.wrong("I do not understand the rest")
    return rule


offer = read("total >= 500 and (day is friday or dishes has lassi)")
print(offer.holds(order))
```

```tree alt="The rule as a tree. and at the top. Left: total at least 500. Right: or, with day is friday and dishes has lassi below."
and {v}
  total >= 500 {g}
  or {v}
    day is friday {g}
    dishes has lassi {g}
```

The brackets have disappeared. They were needed only to give the tree this form. That is why it is called an **abstract** syntax tree: it keeps the meaning and drops the spelling.

::: predict Friday, for ₹100
Bhola writes `day is friday or day is sunday and total >= 500`. He means: on both days, from 500 on. Asha orders for ₹100 on a Friday. Does she get the discount?
```py run after=parser hl="day is friday or day is sunday and"
asha: Facts = {"total": 100, "day": "friday", "dishes": ["idli"]}
loose = "day is friday or day is sunday and total >= 500"
strict = "(day is friday or day is sunday) and total >= 500"
print(read(loose).holds(asha), read(strict).holds(asha))
```
---
Yes, by the first rule. **and** binds first, so it says: *Friday*, or else *Sunday from 500 on*. The computer is right by the grammar, and Bhola is right by common sense. For people who do not program, a language should not leave this open. One honest way out is to **forbid** mixing `and` and `or` without brackets, with a clear message. A language that you make yourself may be stricter than Python.
:::

## A good language answers well | errors | show the place, and say what would fit

Most sentences that people type are wrong the first time. What happens then decides if they like your language.

```py error="SyntaxError" after=parser
read("total >= 500 and day = friday")
```

The place, and what would be allowed there. It costs one line in `wrong`, because the parser always knows where it stands. And note **when** it is said: when the rule is *saved*, not at noon, when the first order meets it.

::: gadbad A rule made of brackets
Gadbad may write rules too. It sends ten thousand opening brackets. No `eval`, no secret classes, a correct language. What happens?
```py run after=parser hl="len(text) > 500"
try:
    read("(" * 10_000)
except RecursionError as error:
    print("the till stops:", error)


def read_from_user(text: str) -> Rule:
    if len(text) > 500:
        raise SyntaxError("at most 500 letters")
    return read(text)
```
---
Each bracket is one more call inside a call, until Python gives up. In other languages the program would crash. So a language for strangers needs **limits**: the length of a rule, the depth, the number of rules, and, if there are loops or searches in lists, the time. The names are limited too. Here only `total`, `day` and `dishes` are allowed, so nobody can ask for `customer_mobile`.
:::

::: bhola Not on Mondays. And why not?
"One: I need *not*. Two: Asha calls and asks **why** she gets no discount!" Add both. How many places do you touch?
---
```py run after=parser hl="class Not || def why_not"
@dataclass(frozen=True)
class Not:
    inner: Rule

    def holds(self, facts: Facts) -> bool:
        return not self.inner.holds(facts)


class Parser2(Parser):
    def check(self) -> Rule:
        if self.peek() == "not":
            self.take()
            return Not(self.check())
        return super().check()


def why_not(rule: Rule, facts: Facts) -> list[str]:
    if rule.holds(facts):
        return []
    match rule:
        case Both(left, right) | Either(left, right):
            return why_not(left, facts) + why_not(right, facts)
        case Check(name, sign, value):
            have = facts[name]
            return [f"{name} {sign} {value}, but it is {have}"]
        case _:
            return [str(rule)]


asha: Facts = {"total": 100, "day": "friday", "dishes": ["idli"]}
offer = Parser2("total >= 500 and not day is monday").rule()
print(why_not(offer, asha))
```
`not` is one line in the grammar, one class, one branch in `check`. (In your own file you change `check`, the second parser is only for this page.) *Why* is a second **question** to the same tree, and `eval` could never have answered it. This is the true gain of the tree: it can be checked, explained, translated into SQL, and shown as a form with buttons.
:::

## Do you need a language? | when not | first settings, then data, then a language

::: trade How do you let others write rules?
- Settings: minimum, day, percent | a form with three fields, nothing to learn | the next idea does not fit | the kinds of rules are known
- Rules as data: `["and", [">=", "total", 500], ...]` in JSON | the tree without a parser, a page with buttons can write it | nobody wants to type it | a program or a form writes the rules
- Your own small language | short, readable, can be sent by mail and compared | errors, help text, versions: you now own a language | experts write many rules, for years
- A finished one, such as CEL | grammar, limits and editors exist | you take its words and its size | rules like this in more than one place
- `eval`, or a script | everything is possible | *everything* is possible | only for your own code on your own machine
:::

You use such languages every day: a regular expression, the `where` of SQL, a formula in a table, the pattern `*.py`. All of them are small, and each is excellent for **one** subject. For a large language the pattern itself is too weak, because walking through a tree of objects is slow. Then you translate the tree into something else. Python does this: it turns your text into tokens, then a tree, and then instructions for a simple machine.

::: trap It grows, and nobody notices
First `not`. Then percent signs, then `if`, then variables, then a loop, "only a small one". After three years you have a bad programming language without a debugger, and Bhola needs a programmer to write his offers. Write the limit down on the first day: *a rule answers yes or no about one order*. Whoever needs more gets code.
:::

::: draw Opening hours
Kitchens write their hours like this: `mon-fri 11-15, sat 12-22`. Write the grammar in three or four lines. Then draw the tree for this sentence. Which question do you ask the tree?
---
```text
hours = part { "," part }
part  = days times
days  = day [ "-" day ]
times = hour "-" hour
```
```tree alt="The hours as a tree: any of, with two parts. The first has days monday to friday and times 11 to 15. The second has saturday and 12 to 22."
any of {v}
  part {b}
    mon to fri {g}
    11 to 15 {g}
  part {b}
    sat {g}
    12 to 22 {g}
```
(`[ ]` means *may be missing*.) The question is `open(at: datetime) -> bool`. *Any of* asks its parts, a part says yes if day **and** time fit. And a question that a grammar always brings up: what about `fri-mon`, and what about `22-2`? The sentence is allowed. What it **means** is your decision, so write a test for each.
:::

::: quiz In our grammar, `and` binds more tightly than `or`. Where is that written?
- [ ] In the class `Both`
- [ ] In the order in which the tokens are cut
- [x] In the fact that `rule` is made of `both`, and `both` is made of `check`
---
The line for `or` stands higher and is made of complete *and* groups. So these groups are finished first. The classes only know what to do with a finished tree, whatever its form.
:::

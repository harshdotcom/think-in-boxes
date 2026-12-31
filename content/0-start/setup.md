---
title: Paper, pencil and Python
key: Setup
lead: You need something to draw with. For the code you need Python 3.13 or newer, and nothing else.
docs: "Download Python | https://www.python.org/downloads/; dataclasses, Python documentation | https://docs.python.org/3/library/dataclasses.html; typing, Python documentation | https://docs.python.org/3/library/typing.html"
---
## Paper first

Draw by hand while you learn. It is faster than any tool, and you do not get attached to the result. When a drawing has to live longer than a day, any tool is fine. [Every kind of diagram](@every-diagram) says what to draw when.

## Python

```sh plain
$ python3 --version
Python 3.13.18
$ python3 order.py
```

Save an example in a file and run it. Some examples build on the one before. Their button says *Copy with the code before it*, and what you paste then runs on its own.

You can use another version from 3.12 on for nearly everything here.

## The Python you need to read

If you know another language, these four things are enough to follow part 8 and later.

```py run
from dataclasses import dataclass
from typing import Protocol


@dataclass(frozen=True)
class Dish:
    name: str
    price: int


class Printer(Protocol):
    def show(self, dish: Dish) -> str: ...


class Menu:
    def __init__(self, printer: Printer) -> None:
        self._printer = printer
        self._dishes: list[Dish] = []

    def add(self, dish: Dish) -> None:
        self._dishes.append(dish)

    def text(self) -> str:
        return "\n".join(self._printer.show(d) for d in self._dishes)


class Plain:
    def show(self, dish: Dish) -> str:
        return f"{dish.name}: {dish.price}"


menu = Menu(Plain())
menu.add(Dish("idli", 40))
print(menu.text())
```

- `@dataclass` writes the constructor and the comparison with `==` for you. `frozen=True` means that no field can be given a new value later.
- `Protocol` is an interface. `Plain` never says that it is a `Printer`. It has the right method, and that is enough.
- `self._printer`: a name that starts with `_` means *private, please do not touch*. Python does not enforce it.
- `list[Dish]` and `-> str` are **type hints**. They do not change what the program does. A checker such as mypy reads them before the program runs.

You work in Java or Go? [The same design in three languages](@other-languages) shows what changes and what does not.

## The database examples

Lessons about databases show SQL that was run on PostgreSQL 16. You can follow them without installing anything. To try them yourself, use any PostgreSQL that you are allowed to break.

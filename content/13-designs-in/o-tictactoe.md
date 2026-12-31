---
title: "Design tic-tac-toe, of any size"
key: Tic-tac-toe
lead: "Three in a row wins. Everybody knows the rules, so the interview is about you: how few classes you need, how you find a winner without looking at the whole board, and whether undo comes for free."
hook: "Juhi does not look at the crosses. She looks at the small number at the end of each line, and one of them says three."
links: "command: a move that can be taken back; strategy: the rule that decides who has won; testable: the slow and plain version checks the quick one; o-chess: the same frame, with much harder rules; estimates: why the size of the board matters"
terms: "incremental = keeping an answer up to date with each change, in place of working it out again; test oracle = a second way to know the right answer, which a test compares with; property test = a test that makes many random cases and checks one sentence that must hold for all"
docs: "QuickCheck, A Lightweight Tool for Random Testing of Haskell Programs, Claessen and Hughes, 2000 | https://www.cs.tufts.edu/~nr/cs257/archive/john-hughes/quick.pdf"
---
```scene alt="A big board of three by three hangs on the wall with three crosses in the middle row. At the end of each row stands a small number. The middle one says 3 and glows. Juhi points at the number. Gadbad holds an eraser and says: Undo!"
const g=room({lamp:0}); const X=(x,y)=>{ line(x-11,y-11,x+11,y+11,{c:'dark',w:5}); line(x+11,y-11,x-11,y+11,{c:'dark',w:5}); }; const m=[['O','','O'],['X','X','X'],['','','']]; m.forEach((r,i)=>{ r.forEach((v,j)=>{ const x=140+j*46,y=34+i*46; box(x,y,46,46,'',{fill:i===1?'y':'paper',r:2}); if(v==='X') X(x+23,y+23); if(v==='O') { circle(x+23,y+23,13,{fill:'r'}); circle(x+23,y+23,7,{fill:'paper'}); } }); }); ['-2','3','0'].forEach((v,i)=>box(286,42+i*46,34,30,v,{fill:i===1?'g':'dark',size:16})); juhi(400,g,{look:'l',mood:'happy',pose:'point',hr:[326,104]}); gadbad(70,g,{look:'r',mood:'grin',pose:'hold',hold:'rubber',say:'Undo!'});
```

::: why
After each move one question must be answered: has somebody won? You could look at every line again. But a move changes **one** cell, so only the lines through that cell can have become full, and there are at most four of them. All other lines are as they were a moment ago. This is a thought worth more than the game: when little has changed, keep the old answer and change it a little too. It is called an **incremental** answer, and running totals, counters and database indexes all live from it.
:::

## Small questions, small design | ask | size, how many in a row, undo, who plays

| Question | Answer |
| --- | --- |
| How big is the board? | any size n, and a full line of n wins |
| How many players? | two, X begins |
| Undo? | yes, any number of moves |
| Who plays? | two people at one screen |
| **Left out** | the screen, a computer player, playing over a network |

Now the nouns: game, board, cell, player, mark, move, line, winner. It is tempting to make eight classes. Ask of each one: *what does it decide?*

| Noun | Verdict | Why |
| --- | --- | --- |
| Board | class | knows what lies where, refuses a taken cell |
| Game | class | whose turn, is it over, undo |
| Line, winner | class `LineSums` | keeps the counts and says "that wins" |
| Mark | enum | X or O, nothing more |
| Cell | a pair (row, column) | it only names a place |
| Player | left out | no data of its own: it *is* the mark, for now |
| Move | a cell in a list | X and O take turns, so the list says who |

::: trap Eleven files for a children's game
`Cell`, `Symbol`, `Player`, `PlayerFactory`, `MoveValidator`, all without a rule of their own. An interviewer reads that as copying, not as designing. Three classes that each decide something are a stronger answer, and you can say aloud when a fourth would be born: "as soon as a player has a name and a score."
:::

```class alt="Game owns a Board and asks a WinRule. LineSums implements WinRule." gx=100
class Game @0,0
- moves: list[Cell]
+ turn: Mark
+ winner: Mark or None
+ play(cell)
+ undo()
class Board @1,0
- cells: dict[Cell, Mark]
+ put(cell, mark)
+ clear(cell) -> Mark
+ is_full: bool
interface WinRule @0,1
+ placed(cell, mark) -> bool
+ removed(cell, mark)
class LineSums @1,1 {c=y}
- sums: dict[Line, int]
Game *-- Board
Game --> WinRule "asks"
LineSums ..|> WinRule
```

## Counting, not looking | 2n + 2 sums | X adds 1, O takes 1, and n in a line wins

Give each row, each column and both diagonals one number. An X adds 1, an O adds -1. If the number of a line reaches n, it is full of X. If it reaches -n, it is full of O.

```cells alt="A board of three rows with their sums. Row one: O, empty, O, sum minus two. Row two: X, X, X, sum three. Row three: all empty, sum zero. The columns have the sums 0, 1 and 0."
row 0 | O | _ | O | -2 {b}
row 1 | X | X | X | 3 {y}
row 2 | _ | _ | _ | 0 {b}
sums | 0 {b} | 1 {b} | 0 {b} | _
> 0 can mean one X and one O, as in column 0, or nothing at all, as in row 2
```

::: predict On a board of size 4, a row has the sum 2. What can lie in it?
Find two different answers. Is the trick still right?
---
Two X and two empty cells, or three X and one O. The sum has forgotten the difference, and that does no harm: only **four X** can make 4, and only four O can make -4. A summary may forget a lot, as long as it can still answer your one question. (If you wanted to say early that a line can no longer be won by anyone, you would need two counts for each line.)
:::

```chart x="size of the board, n" y="steps for each move" alt="Three curves over the size of the board on a logarithmic scale. Looking at every line grows with the square of n and passes three hundred thousand before n is 400. Looking only at the lines through the move grows with n. The sums stay at four." ylog h=280
fn r 3..400: 2*x*x+2*x "look at every line"
fn y 3..400: 4*x "only the lines through the move"
fn g 3..400: 4 "keep sums"
```

There are 2n + 2 lines of n cells each, so looking at all of them costs 2n² + 2n steps: 24 for the board on paper, about two million for n = 1,000. The sums cost four additions at most, whatever n is. The price is a little memory (2n + 2 numbers) and a new duty: the sums must be right after **every** change, undo included.

```py run as=ttt type hl="def _lines || self._sums[line] += mark || == mark * self._size"
from collections import Counter
from collections.abc import Iterator
from enum import IntEnum
from typing import Protocol

type Cell = tuple[int, int]


class Mark(IntEnum):
    X = 1
    O = -1


class WinRule(Protocol):
    def placed(self, cell: Cell, mark: Mark) -> bool: ...
    def removed(self, cell: Cell, mark: Mark) -> None: ...


class LineSums:
    def __init__(self, size: int) -> None:
        self._size = size
        self._sums: Counter[tuple[str, int]] = Counter()

    def _lines(self, cell: Cell) -> Iterator[tuple[str, int]]:
        row, col = cell
        yield "row", row
        yield "col", col
        if row == col:
            yield "down", 0
        if row + col == self._size - 1:
            yield "up", 0

    def placed(self, cell: Cell, mark: Mark) -> bool:
        won = False
        for line in self._lines(cell):
            self._sums[line] += mark
            won |= self._sums[line] == mark * self._size
        return won

    def removed(self, cell: Cell, mark: Mark) -> None:
        for line in self._lines(cell):
            self._sums[line] -= mark
```

## The game keeps the order | the rules | check first, change after, undo backwards

```state alt="X to move and O to move alternate. From O to move a winning move leads to Won, and undo leads back. From X to move the last cell without a winner leads to Draw."
[*] @0,0
x: state "X to move" @1,0
o: state "O to move" @3,0
w: final "Won" "nobody may move" @3,1
d: final "Draw" "board full" @1,1
[*] -> x
x -> o "X plays"
o -> x "O plays"
x -> d "last cell, no line"
o -> w "O wins" {from=b to=t}
w -> o "undo" {from=r to=r}
```

(One end for each is drawn. In truth both can win, and on a board of even size it is O who fills the last cell.) Undo leaves "Won" again, so a won game is not frozen. It only refuses new moves.

```py run as=game after=ttt hl="raise ValueError || self._moves.pop() || self.turn, self.winner"
class Board:
    def __init__(self, size: int) -> None:
        self.size = size
        self._cells: dict[Cell, Mark] = {}

    def put(self, cell: Cell, mark: Mark) -> None:
        if not all(0 <= part < self.size for part in cell):
            raise ValueError(f"{cell} is not on the board")
        if cell in self._cells:
            raise ValueError(f"{cell} is taken")
        self._cells[cell] = mark

    def clear(self, cell: Cell) -> Mark:
        return self._cells.pop(cell)

    def at(self, cell: Cell) -> Mark | None:
        return self._cells.get(cell)

    @property
    def is_full(self) -> bool:
        return len(self._cells) == self.size**2


class Game:
    def __init__(self, board: Board, rule: WinRule) -> None:
        self.board, self._rule = board, rule
        self._moves: list[Cell] = []
        self.turn = Mark.X
        self.winner: Mark | None = None

    @property
    def is_over(self) -> bool:
        return self.winner is not None or self.board.is_full

    def play(self, cell: Cell) -> None:
        if self.is_over:
            raise ValueError("the game is over")
        self.board.put(cell, self.turn)  # may refuse
        self._moves.append(cell)
        if self._rule.placed(cell, self.turn):
            self.winner = self.turn
        self.turn = Mark(-self.turn)

    def undo(self) -> None:
        cell = self._moves.pop()
        mark = self.board.clear(cell)
        self._rule.removed(cell, mark)
        self.turn, self.winner = mark, None
```

Three details. `put` comes **first**, because it is the only step that can refuse. If the turn changed before it, a wrong tap would cost a player the move. The draw is not stored anywhere: it follows from "full" and "no winner", and [a fact that can be worked out](@dry-kiss-yagni) should not be written down twice. And undo is a list of cells, not a stack of copied boards: a move is its own undo, once you know the cell. That is a [Command](@command) so small that a pair of numbers is enough.

```seq alt="The screen calls play on the game. The game puts the mark on the board, tells the rule, hears that it wins, and notes the winner."
actors: s "Screen" client, g "Game" app, b "Board" store, r "LineSums" app
s -> g: play((1, 2))
g -> b: put((1, 2), X)
alt the cell is taken
b --> g: ValueError, nothing changed
else it is free
g -> r: placed((1, 2), X)
r -> r: add to the sums
r --> g: True, that wins
g -> g: winner = X
end
```

## Two answers, one truth | the test | a slow check that is surely right guards the fast one

How do you test a clever thing? Write the stupid thing too. A check that looks at all lines is slow, short, and hard to get wrong. Play hundreds of random games, with undo in the middle, and compare the two after each step.

```py run after=game hl="assert_same || class Forgetful"
import random


def slow_winner(board: Board) -> Mark | None:
    n = range(board.size)
    lines = [[(i, j) for j in n] for i in n]
    lines += [[(i, j) for i in n] for j in n]
    lines += [[(i, i) for i in n], [(i, board.size - 1 - i) for i in n]]
    for line in lines:
        marks = {board.at(cell) for cell in line}
        if len(marks) == 1 and None not in marks:
            return marks.pop()
    return None


def assert_same(rule_of: type[LineSums], games: int) -> str:
    dice = random.Random(7)
    wins = 0
    for number in range(games):
        size = dice.randint(1, 5)
        game = Game(Board(size), rule_of(size))
        cells = [(r, c) for r in range(size) for c in range(size)]
        for _ in range(3 * size**2):
            if game.board._cells and dice.random() < 0.3:
                game.undo()
            elif not game.is_over:
                free = [c for c in cells if game.board.at(c) is None]
                game.play(dice.choice(free))
            if game.winner is not slow_winner(game.board):
                return f"game {number}: they disagree"
            wins += game.winner is not None
    return f"{games} games agree, a winner at {wins} of the checks"


class Forgetful(LineSums):
    def removed(self, cell: Cell, mark: Mark) -> None:
        pass  # a mistake on purpose


print("LineSums: ", assert_same(LineSums, 500))
print("Forgetful:", assert_same(Forgetful, 500))
```

The second line is the important one. It shows that the test **can** fail: with a rule that forgets to subtract at undo, it finds the mistake in the very first game. The slow check is called a **test oracle**, and the way of testing with one sentence and many random cases became known through QuickCheck, a tool for Haskell, in 2000. Its authors name this very comparison with a plainer version as a good source of such sentences.

## The board grows | the wish | five in a row needs another rule, not another game

::: bhola Five in a row, on fifteen by fifteen
"The waiting customers want something longer. A board of fifteen, and *five* in a row wins, anywhere!" Do the sums still work? Which classes change?
---
No: a row of 15 now holds eleven different places where five could lie, and one sum cannot tell them apart. But the thought from the beginning still holds. Only the lines **through the last mark** can have changed. So walk outwards from it, in both directions, and count.

```py run after=game hl="for down, right in || class InARow"
class InARow:
    """A WinRule that remembers nothing and looks at the board."""

    def __init__(self, board: Board, need: int) -> None:
        self._board, self._need = board, need

    def _run(self, cell: Cell, step: Cell, mark: Mark) -> int:
        (row, col), (down, right), length = cell, step, 0
        while length < self._need and (
            self._board.at((row + down, col + right)) is mark
        ):
            row, col, length = row + down, col + right, length + 1
        return length

    def placed(self, cell: Cell, mark: Mark) -> bool:
        for down, right in [(0, 1), (1, 0), (1, 1), (1, -1)]:
            there = self._run(cell, (down, right), mark)
            back = self._run(cell, (-down, -right), mark)
            if there + 1 + back >= self._need:
                return True
        return False

    def removed(self, cell: Cell, mark: Mark) -> None:
        pass


board = Board(15)
game = Game(board, InARow(board, need=5))
for col in (3, 4, 6, 7):
    game.play((7, col))  # X
    game.play((0, col))  # O
print("before:", game.winner)
game.play((7, 5))  # X closes the gap in the middle
print("after: ", game.winner and game.winner.name)
```
One new class, and `Game` and `Board` stay closed. The work depends on the 5, not on the 15: at most 8 directions with 5 looks each. The test above can check this rule too, with a slow check of its own. Did you walk in **both** directions? The last mark often lands in the middle, as here, and that is the mistake to test for.
:::

::: trade How do you find the winner?
- Look at all lines | shortest code, no state, cannot get out of step | 2n² + 2n steps | n = 3, and as the test for the others
- Sums for each line | at most 4 additions | only for full lines; undo must keep the sums right; two players | large boards, full line wins
- Walk out from the last mark | nothing to keep, undo is free | a few dozen looks | "k in a row", or a board without edges
:::

::: draw A computer that plays
Bhola wants to play against the machine at night. Draw where it goes. Which box is new, and which box must **not** know whether a person or a machine is playing?
---
```class alt="A Table class runs the game with two Players. Player is an interface with choose. Person asks the screen, Machine calculates." gx=90
class Table @0,0
- game: Game
- players: dict[Mark, Player]
+ run()
interface Player @1,0
+ choose(game) -> Cell
class Game @0,1 {c=y}
+ play(cell)
+ undo()
class Person @1,1
- screen: Screen
class Machine @2,1
- depth: int
Table --> Game "play"
Table --> Player "asks for a cell"
Person ..|> Player
Machine ..|> Player
```
Now `Player` has something to decide, so now it becomes a type. `Game` does not know it exists. And the machine gets a present: to think ahead it plays a move, looks at the result, and calls `undo`, until the game is as it found it. On three by three it can look at every possible ending.
:::

::: ask Three players?
The sums break. If the third player adds 2, then 2 + 2 - 1 = 3 looks like a win for X. Keep one count for each line **and** player, so that the key becomes `(line, mark)`. The turn becomes a position in a list of marks. The interface `WinRule` stays the same.
:::

::: ask Two people play over the network. What is new?
The rules stay on the server, and the screens only send wishes. A message may come twice, so each move carries its number: move 7 is accepted once, and the repeat gets the same answer. That is [idempotency](@idempotency), and the list of moves already has the numbers.
:::

::: quiz Why is it safe to look only at the lines through the last move?
- [ ] Because the other lines are full
- [ ] Because a player wins only with the last cell of the board
- [x] Because the others have not changed, and none of them was won before
---
If another line had been won earlier, the game would have ended then. This is a small proof by steps: true at the start, and each move keeps it true. The same kind of sentence made the sleeping workers right in the [scheduler](@o-scheduler).
:::

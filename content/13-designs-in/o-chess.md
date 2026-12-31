---
title: "Design chess, the part that matters"
key: Chess
lead: "Six kinds of pieces, two dozen rules, and one hour. Chess is less a test of classes than of choosing: what is data, what is behaviour, which rule belongs to nobody alone, and what you leave out, aloud."
hook: "The rook would love to take the queen. The rook knows how it moves. It does not know that its own king stands behind it."
links: "o-tictactoe: the same frame of board, game and rule, with small rules; composition: a table of gaits in place of a tree of classes; memento: the board before the move is the undo; lsp: what a queen is, and is not; testable: a number known to the whole world checks your code"
terms: "pseudo-legal move = a move that fits the piece and the board, not yet asked whether the own king is safe; gait = how a piece goes, its steps and whether it may go on; perft = counting all move sequences of a given length, to test the rules of a chess program; castling = the one move of king and rook together; en passant = taking a pawn that has jumped past yours, only in the very next move"
docs: "FIDE Laws of Chess, in force from 2023 | https://handbook.fide.com/chapter/E012023; Perft Results, Chess Programming Wiki | https://www.chessprogramming.org/Perft_Results"
---
```scene alt="A piece of a chess board on a table: a white king in the corner, a white rook before it, a black bishop far behind on the diagonal line. The rook thinks of moving, Juhi raises her hand and says: Stay!"
const g=room({lamp:0}); for(let i=0;i<4;i++) for(let j=0;j<4;j++) box(150+i*46,42+j*46,46,46,'',{fill:(i+j)%2?'wood':'paper',r:0}); const K=(i,j,t,f)=>{ circle(173+i*46,65+j*46,17,{fill:f}); text(173+i*46,71+j*46,t,{size:18,b:1,c:f==='dark'?'y':'dark'}); }; line(301,75,184,192,{c:'r',w:4,dash:1}); K(0,3,'K','y'); K(1,2,'R','y'); K(3,0,'B','dark'); K(1,0,'Q','dark'); arrow([219,136],[219,86],{c:'b'}); juhi(405,g,{look:'l',mood:'worried',pose:'up',say:'Stay!'}); bhola(72,g,{look:'r',mood:'grin',pose:'point',say:'Take her!'});
```

::: why
In most designs each rule has an owner: a locker knows whether it is empty. In chess the most important rule has none. *You may not leave your own king in check* is not a matter of the piece that moves, nor of the king alone. It is a statement about **the whole board after the move**. No clever class tree makes this go away. When a rule is about all things together, it must live where all things are visible, and that decides the design.
:::

## Say what you leave out | ask | the board alone is not the whole position

| Question | Answer |
| --- | --- |
| Two people at one screen? | yes, no computer player |
| Which rules? | all moves of the pieces, check, checkmate, stalemate |
| Undo? | yes |
| **Left out, at first** | castling, en passant, promotion, draws by repetition or by 50 moves |
| Also out | clocks, ratings, saving games |

Leaving out castling is fine if you **say why it is different**: castling asks whether king and rook have *ever moved*, and en passant asks what the *last* move was. You can't see either on the board. So a complete position is more than the pieces: whose turn, who may still castle, which pawn has jumped, how long nothing was taken. Whoever says that sentence in minute four has shown more than somebody who writes a `CastlingStrategy`.

::: trade A class for each piece, or a table?
- `class Knight(Piece)`, `class Rook(Piece)` ... | each piece has a home, the drawing looks familiar | six classes in which only a list of numbers differs; "queen = rook + bishop" does not fit into a tree | the pieces have really different behaviour
- One `Piece` with a kind, and a table of **gaits** | a new piece is a new row; one loop moves all | the pawn does not fit and needs a function of its own | movement is data, as in chess
- A piece with a list of movement objects | mixes freely, even at runtime | one more layer to read | you write a game with invented pieces
:::

The rook, bishop, queen, knight and king all do the same thing: they take a **step** in one of several directions, and some of them may repeat it until something is in the way. That is two facts for each piece, and facts belong into a table.

```cells alt="A table of gaits. Rook: 4 straight directions, goes on. Bishop: 4 diagonal, goes on. Queen: 8 directions, goes on. King: 8 directions, one step. Knight: 8 jumps, one step."
piece | steps {w=4} | goes on? {w=3}
rook R | 4 straight {b w=4} | yes {g w=3}
bishop B | 4 diagonal {b w=4} | yes {g w=3}
queen Q | 4 + 4 {b w=4} | yes {g w=3}
king K | 4 + 4 {b w=4} | no {n w=3}
knight N | 8 jumps {b w=4} | no {n w=3}
> The pawn is the exception: it goes one way and takes another.
```

```class alt="Game owns the turn and a list of boards. Board has pieces on squares. Piece has a colour and a kind. The table GAITS holds a Gait for each kind." gx=90
class Game @0,0
- boards: list[Board]
+ turn: Colour
+ moves() -> list[Move]
+ play(move)
+ undo()
+ status() -> str
class Board @1,0 {c=y}
- pieces: dict[Square, Piece]
+ reach(square) -> squares
+ in_check(colour) -> bool
+ after(move) -> Board
class Piece @2,0
+ colour: Colour
+ kind: str
class Gait @2,1
+ steps: tuple of pairs
+ far: bool
class Move @0,1
+ from: Square
+ to: Square
Game *-- Board {a=1 b=1..*}
Board o-- Piece {a=1 b=2..32}
Piece ..> Gait "looks up"
Game ..> Move
```

## Two questions, not one | three gates | shape, way, and then the own king

```flow alt="A move is asked three questions. Is it your piece? Does the gait reach the square with a free way? Is your own king safe afterwards? Only then it is legal." gx=36
a: start "Move" @0,0
q1: ask "Your piece?" @1,0
q2: ask "In reach?" @2,0 {c=y}
q3: ask "King safe\nafterwards?" @3,0 {c=r}
ok: ok "Legal" @4,0
no: err "Refused" @2,1
a -> q1
q1 -> q2 "yes"
q2 -> q3 "yes"
q3 -> ok "yes"
q1 -> no "no" {from=b to=l}
q2 -> no "no"
q3 -> no "no" {from=b to=r}
```

The first two gates look at the board **as it is**. What passes them is called a **pseudo-legal** move. The third looks at the board **as it would be**. So make that board, and ask it. If boards never change and `after` returns a new one, trying a move is free of danger, and undo is thrown in.

```py run as=chess hl="GAITS = || or not gait.far || def after || def in_check"
from collections.abc import Iterator
from dataclasses import dataclass
from enum import StrEnum

type Square = tuple[int, int]  # column a to h, row 1 to 8, from 0
type Move = tuple[Square, Square]


class Colour(StrEnum):
    WHITE = "white"
    BLACK = "black"

    @property
    def other(self) -> "Colour":
        return Colour.BLACK if self is Colour.WHITE else Colour.WHITE


@dataclass(frozen=True)
class Gait:
    steps: tuple[Square, ...]
    far: bool


@dataclass(frozen=True)
class Piece:
    colour: Colour
    kind: str


LINES = ((1, 0), (-1, 0), (0, 1), (0, -1))
SLANTS = ((1, 1), (1, -1), (-1, 1), (-1, -1))
JUMPS = tuple(
    (x, y)
    for x in (-2, -1, 1, 2)
    for y in (-2, -1, 1, 2)
    if abs(x) != abs(y)
)
GAITS = {
    "R": Gait(LINES, far=True),
    "B": Gait(SLANTS, far=True),
    "Q": Gait(LINES + SLANTS, far=True),
    "K": Gait(LINES + SLANTS, far=False),
    "N": Gait(JUMPS, far=False),
}


class Board:
    def __init__(self, pieces: dict[Square, Piece]) -> None:
        self._pieces = pieces

    def of(self, colour: Colour) -> list[Square]:
        return [s for s, p in self._pieces.items() if p.colour is colour]

    def reach(self, start: Square) -> Iterator[Square]:
        """Where could this piece go, if kings did not matter?"""
        piece = self._pieces[start]
        if piece.kind == "P":
            yield from self._pawn(start, piece.colour)
            return
        gait = GAITS[piece.kind]
        for dx, dy in gait.steps:
            x, y = start
            while 0 <= (x := x + dx) < 8 and 0 <= (y := y + dy) < 8:
                there = self._pieces.get((x, y))
                if there is None or there.colour is not piece.colour:
                    yield x, y
                if there or not gait.far:
                    break

    def _pawn(self, start: Square, colour: Colour) -> Iterator[Square]:
        x, y = start
        up, home = (1, 1) if colour is Colour.WHITE else (-1, 6)
        for side in (x - 1, x + 1):  # takes to the side
            victim = self._pieces.get((side, y + up))
            if victim and victim.colour is not colour:
                yield side, y + up
        for far in (1, 2) if y == home else (1,):  # goes straight
            if (x, y + far * up) in self._pieces or not 0 <= y + up < 8:
                return
            yield x, y + far * up

    def in_check(self, colour: Colour) -> bool:
        king = Piece(colour, "K")
        return any(
            self._pieces[target] == king
            for enemy in self.of(colour.other)
            for target in self.reach(enemy)
            if target in self._pieces
        )

    def after(self, move: Move) -> "Board":
        start, end = move
        pieces = dict(self._pieces)
        pieces[end] = pieces.pop(start)
        return Board(pieces)
```

Look at `in_check`. It has no list of dangers and no special case. It asks every enemy piece the question that it can answer already: *where can you go?* If one says "to the king", it is check. One method, used twice.

## The game knows whose turn it is | the game | legal = in reach, and my king is safe after it

```py run as=game after=chess hl="if not self.board.after || self._boards.append || if self.moves"
class Game:
    def __init__(self, board: Board, turn: Colour = Colour.WHITE) -> None:
        self._boards, self.turn = [board], turn

    @property
    def board(self) -> Board:
        return self._boards[-1]

    def moves(self) -> list[Move]:
        return [
            (start, end)
            for start in self.board.of(self.turn)
            for end in self.board.reach(start)
            if not self.board.after((start, end)).in_check(self.turn)
        ]

    def play(self, move: Move) -> None:
        if move not in self.moves():
            raise ValueError("not a legal move")
        self._boards.append(self.board.after(move))
        self.turn = self.turn.other

    def undo(self) -> None:
        self._boards.pop()
        self.turn = self.turn.other

    def status(self) -> str:
        check = self.board.in_check(self.turn)
        if self.moves():
            return "check" if check else "open"
        return "checkmate" if check else "stalemate"


def setup(rows: str) -> Board:
    """Rows from 8 down to 1. Capitals are white, a dot is empty."""
    pieces = {}
    for y, row in enumerate(reversed(rows.split())):
        for x, sign in enumerate(row):
            if sign != ".":
                side = Colour.WHITE if sign.isupper() else Colour.BLACK
                pieces[x, y] = Piece(side, sign.upper())
    return Board(pieces)


START = """
rnbqkbnr pppppppp ........ ........
........ ........ PPPPPPPP RNBQKBNR
"""


def square(name: str) -> Square:
    return "abcdefgh".index(name[0]), int(name[1]) - 1
```

Checkmate and stalemate fall out of **one** question: *is there any legal move?* If not, and the king is in check, it is over. If not, and it is not in check, it is a draw. The laws of chess say it in the same words. Nobody has to write "the king cannot flee, and nobody can step between, and the attacker cannot be taken".

```cells alt="A corner of the board. White king on b1, white rook on c2, black bishop on e4, black queen on c6. The bishop looks through d3 at the rook and the king behind it."
6 | _ | _ | q {r} | _ | _
5 | _ | _ | _ | _ | _
4 | _ | _ | _ | _ | b {r}
3 | _ | _ | _ | _ | _
2 | _ | _ | R {y} | _ | _
1 | _ | K {y} | _ | _ | _
> The rook on c2 is pinned. Take it away, and the bishop on e4 reaches the king on b1.
```

```py run after=game hl="queen in reach || (1, 2, 3)"
def play(game: Game, text: str) -> None:
    for word in text.split():
        game.play((square(word[:2]), square(word[2:])))


pinned = """
k....... ........ ..q..... ........
....b... ........ ..R..... .K......
"""
game, take_her = Game(setup(pinned)), (square("c2"), square("c6"))
print("queen in reach:", take_her[1] in game.board.reach(take_her[0]))
print("a legal move:  ", take_her in game.moves())

game = Game(setup(START))
play(game, "f2f3 e7e5 g2g4 d8h4")
print("four moves:", game.status(), "for", game.turn)
game.undo()
print("one back:  ", game.status(), "for", game.turn)


def count(game: Game, depth: int) -> int:
    if depth == 0:
        return 1
    total = 0
    for move in game.moves():
        game.play(move)
        total += count(game, depth - 1)
        game.undo()
    return total


print([count(Game(setup(START)), depth) for depth in (1, 2, 3)])
```

The last line is a wonderful test. From the first position there are exactly 20 first moves, 400 pairs and **8,902** sequences of three. These numbers are known to everybody who writes chess programs, and the counting is called **perft**. If a knight jumped wrongly in one corner, or a pinned piece could move, the third number would be off. You don't need to know *which* position is wrong to know that something is.

::: predict Which of the left-out rules would perft find?
Our program has no castling, no en passant, no promotion. The first three numbers are right. From which depth on would they be wrong?
---
From depth **five**. The published table lists no en passant and no castling up to depth four, and 258 en passant captures at depth five. So a test of depth three says nothing about them. That is a lesson about every test: it covers the paths that it walks, and "green" means "green here". For the rare rules you choose a starting position in which they happen at once.
:::

## A camel | the wish | new data for a new gait, new facts for a new rule

::: bhola I want a camel
"Horses and elephants everybody has! In my chess there is a **camel**. It jumps three ahead and one to the side." How many lines?
---
```py run after=game hl="GAITS["
CAMEL = tuple(
    (x, y)
    for x in (-3, -1, 1, 3)
    for y in (-3, -1, 1, 3)
    if abs(x) != abs(y)
)
GAITS["C"] = Gait(CAMEL, far=False)

desert = """
k....... ........ ........ ........
........ ........ ........ K..C....
"""
game = Game(setup(desert))
start = square("d1")
names = ["abcdefgh"[x] + str(y + 1) for x, y in game.board.reach(start)]
print(sorted(names))
game.play((start, square("c4")))
game.play((square("a8"), square("b8")))
game.play((square("c4"), square("d7")))
print(game.status())
```
One row in the table. Check, mate, pins and undo work with camels at once, because none of them ever asked *what* a piece is. That is what "movement is data" has bought.
:::

Now the opposite: a rule that looks small and is not.

::: exercise Promotion, castling, en passant
For each of the three: what new **fact** is needed, and where does it live? Do not write code.
---
| Rule | New fact | Where |
| --- | --- | --- |
| Promotion | what the player chooses: queen, rook, bishop or knight | in the **move**, so `Move` becomes a small class |
| Castling | whether king and rook have never moved | in the **position**, next to the pieces |
| En passant | which pawn has made a double step in the last move | in the position, for one move only |

So `Board` grows into a `Position`: pieces, rights to castle, the en passant square. And `after` becomes the only place that carries these facts forward. Castling has one more trap: the king may not pass **through** a square that is attacked, so it asks `in_check` three times. Because positions never change, undo still costs nothing: the old facts lie in the old position.
:::

::: trap A piece that moves itself
`rook.move_to(square)` reads well, and then the rook needs the board to see what is in the way, the board needs the game to know whose turn it is, and the rook ends up holding everything. Let the piece answer *how do I go*, the board *what is reachable*, and the game *what is allowed*. The arrows then all point one way.
:::

::: ask Copying the whole board for each move, is that not slow?
A copy of at most 32 entries: for two people it does not matter. For a program that looks at millions of positions it does. Then you change one board and take the change back afterwards, for which each move must remember what it took. Strong programs go further and keep each kind of piece as a number of 64 bits, one for each square, so that one processor step moves all pawns. Start with the copy. It is right, and it can check the quick version.
:::

::: ask Draw by repetition?
The same position for the third time may be claimed as a draw, for the fifth time it is one. "The same" means the same pieces, the same turn **and** the same rights. Keep a `Counter` of positions in the game. That only works if a position can be a key in a dictionary, which is one more gift of values that never change.
:::

::: ask Where would a computer player go?
Beside the game, not into it, as with [tic-tac-toe](@o-tictactoe): something that gets a game and returns one of `game.moves()`. It uses `play` and `undo` to think ahead. The rules and the thinking should not know each other's inside, since you will want to replace the thinking often and the rules never.
:::

::: quiz Why does the check for the own king sit in Game.moves, and not in the pieces?
- [ ] Because it would be too slow in the pieces
- [x] Because it is a statement about the whole board after the move
- [ ] Because the king is a special piece
---
A rook can't see what stands behind it, and it should not have to. The question is only answerable when the move has been made, on a board on which all enemy pieces can be asked. A rule belongs to the smallest thing that can see everything it needs. Here that thing is large.
:::

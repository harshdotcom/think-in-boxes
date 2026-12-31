---
title: "RAG: look it up, then answer"
key: RAG
lead: "Retrieval-augmented generation means an exam with open books: before the model answers, your system finds the pages that matter and puts them on its desk. Most of the work, and most of the errors, lie in the finding."
hook: "Maybe does not have to know the refund rule. It has to get the right page before it opens its mouth, and point at the line."
links: "search-index: half of good retrieval is the old word search; vector-search: how the search by meaning is made fast; outbox: how a change in the source reaches the index and is never lost; context: the pages compete for room on the desk; a-docs: a whole design around this lesson"
terms: "RAG = retrieval-augmented generation, search first and let the model answer from what was found; chunk = a piece of a document that is searched and shown as one unit; embedding = a list of numbers that stands for the meaning of a text; hybrid search = searching by words and by meaning and merging both lists; reranker = a slower model that sorts the found pieces once more, together with the question; grounded = every statement is backed by a given source"
docs: "Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks, 2020 | https://arxiv.org/abs/2005.11401; Contextual Retrieval, Anthropic, 2024 | https://www.anthropic.com/engineering/contextual-retrieval; Reciprocal Rank Fusion, SIGIR 2009 | https://cormack.uwaterloo.ca/cormacksigir09-rrf.pdf"
---
```scene alt="Juhi takes one page from a tall shelf and hands it to Maybe. Maybe points at a yellow line on the page. A customer waits on the right."
const g=fog(); shelf(18,g-148,['A','B','C']); shelf(18,g-100,['D',['E','y'],'F']); shelf(18,g-52,['G','H','I']); juhi(188,g,{look:'r',pose:'give',mood:'calm'}); paper(232,g-104,58,72,4); box(238,g-74,44,9,'',{fill:'y',r:2}); maybe(335,g,{look:'r',mood:'happy',pose:'point',say:'Page E, line 3'}); person(438,g,{i:2,look:'l',mood:'happy'});
```

::: why
The model learned from public text up to some day. Your refund rules, this morning's menu and the contract with kitchen 7 were not in it, and training it again for each new page would take far too long. But a model that *reads* a page can answer from it at once. So split the work by what each box is good at: a **store** that keeps the truth and can be changed in a second, a **search** that finds the right page, and a model that turns the page into an answer. There is a second gain: an answer from a page can name the page, and then somebody can check it.
:::

## Two roads | ingest and ask | one road fills the index, the other one asks it

A RAG system is two systems that meet in an index. One runs when a **document** changes, the other one when a **person** asks.

```arch alt="The upper road, from left to right: documents are cut into chunks, turned into numbers and stored in an index. The lower road, from right to left: a question is searched in the index, the found pieces are sorted again, and the best go with the question to the model."
step "The road of the documents. It runs when something changes, and nobody waits for it."
d: blob "Documents" "rules, contracts" @0,0
c: worker "Cut" "pieces with a title" @1,0
e: model "Embed" "text to numbers" @2,0
i: vector "Index" "words + meaning\n+ who may see it" @3,0
d -> c
c -> e
e -> i
step "The road of the question. It must be done in a few hundred milliseconds."
q: client "Question" @4,1.3
s: app "Search" "as this person" @3,1.3
q -> s
s -> i "find 50"
step "Fifty candidates are too many for the desk. A second, slower look keeps the best five."
r: model "Rerank" "reads both" @2,1.3
s -> r "50 pieces"
step "The model answers from these five and names its sources. Code checks that the sources exist."
m: model "Maybe" "answer + sources" @1,1.3
r -> m "best 5"
```

The name comes from a paper of 2020, which joined a language model with an index of Wikipedia. Its two halves survived. Almost every number inside is now chosen differently, so choose yours by measuring.

## Cut with care | chunks | one thought each, with its title on top

Search needs units that are about **one** thing. If a piece is too large, its meaning becomes a mix of everything, and it eats the desk. If it is too small, the sentence "This does not apply to festivals" stands there alone, and nobody knows what *this* is. Pieces of a few hundred tokens are a common beginning. More important than the number is **where** you cut: at headings and paragraphs, never in the middle of a table. And each piece gets a label that says where it comes from.

```py run as=cut hl="label = || text = f"
import textwrap
from dataclasses import dataclass

RULES = """# Refunds
## Late orders
More than 30 minutes late: 50% back. Ask within 24 hours.
## Missing items
We pay the full price of the item. A photo helps.
# Festivals
## Diwali
On 8 November we promise no delivery time.
This is why the rule for late orders does not apply."""


@dataclass(frozen=True)
class Chunk:
    id: int
    text: str


def cut(document: str) -> list[Chunk]:
    chunks, titles, body = list[Chunk](), ["", ""], list[str]()
    for line in [*document.splitlines(), "# end"]:
        if line.startswith("#"):
            if body:
                label = " > ".join(t for t in titles if t)
                text = f"{label}: {' '.join(body)}"
                chunks.append(Chunk(len(chunks) + 1, text))
                body = []
            deep = line.startswith("##")
            titles = [titles[0], line[3:]] if deep else [line[2:], ""]
        else:
            body.append(line)
    return chunks


chunks = cut(RULES)
for chunk in chunks:
    print(textwrap.fill(f"{chunk.id} {chunk.text}", 76))
```

The label is cheap and does a lot: piece 3 now says *Festivals > Diwali*, and the search can find it under both words.

## Two searches, one list | hybrid | words find names, meaning finds the rest

"My food came an hour too late" and "more than 30 minutes late: 50% back" share one word. For cases like this there are **embeddings**: a small model turns each text into a list of numbers, so that texts with a similar meaning lie close to each other ([next lesson](@vector-search)). Search by meaning is good with other words for the same thing, and weak with names: "coupon DIWALI26" and "coupon DIWALI25" mean nearly the same to it. The old [word search](@search-index) is the other way round. So use both, and merge the lists.

How do you merge a score of 12.4 with a similarity of 0.83? You do not. You look only at the **places**. **Reciprocal rank fusion** (2009) gives each piece `1 / (60 + place)` points from every list and adds them up.

```py run hl="points[piece] = "
def fuse(*lists: list[str], k: int = 60) -> list[tuple[str, float]]:
    points = dict[str, float]()
    for found in lists:
        for place, piece in enumerate(found, start=1):
            points[piece] = points.get(piece, 0) + 1 / (k + place)
    return sorted(points.items(), key=lambda p: -p[1])


by_words = ["coupon rules", "late orders", "opening hours"]
by_meaning = ["late orders", "missing items", "coupon rules"]
for piece, score in fuse(by_words, by_meaning):
    print(f"{score:.4f}  {piece}")
```

"Late orders" was second and first, and so it wins. A **reranker** then takes the top of this list and reads each piece *together with* the question. That is much more exact than comparing two lists of numbers, and too slow for a million pieces, so it only sees the best 50 or so. You know this shape: [cheap and wide first, dear and narrow second](@two-stage).

What does each step bring? Anthropic published a test in 2024 on its own collection of documents. The number is the share of the needed pieces that were *not* among the first 20.

```chart y="needed pieces that were missed, %" alt="Bars: meaning only 5.7 percent missed, with labels written for each piece 3.7, plus word search 2.9, plus reranking 1.9." h=210
bar "meaning only" 5.7 r
bar "+ a label for each piece" 3.7 o
bar "+ word search" 2.9 y
bar "+ reranker" 1.9 g
```

Each step helped, and your documents will give other numbers. So before you argue about models, write down 50 real questions and the page that answers each. Then you can measure the **search alone**: is the right page among the first five? If it is not, no model in the world can answer.

## Answer with the page in hand | grounded | every claim names its source, and code checks it

The prompt for the last step has three sentences that matter: *use only the pages below*, *name the number of the page after each claim*, *if the pages do not contain the answer, say so*. The third one makes "I could not find that" a good answer. And since the model can also invent a source, code looks at each one.

```py run after=cut hl="quote not in"
import re

pages = {c.id: c.text for c in chunks}
answers = [  # written by a stand-in for the model
    'You get "50% back" [1].',
    'You get "50% back" [1], and "a free dessert" [2].',
    "You get 50% back, always.",
]


def problems(answer: str) -> list[str]:
    cited = re.findall(r'"([^"]+)" \[(\d+)\]', answer)
    if not cited:
        return ["no source at all"]
    return [
        f'"{quote}" is not on page {n}'
        for quote, n in cited
        if quote not in pages.get(int(n), "")
    ]


for text in answers:
    print(text)
    print("   ", problems(text) or "ok")
```

This check proves that the words stand on the page. It does not prove that the page answers the question: our first answer is wrong at Diwali. That part is measured with [evals](@llm-evals).

## Fresh, and only for those who may | upkeep | the index is a copy, with all its duties

The index is a **copy** of your documents, so it has the troubles of every [copy](@caching): it can be old, and it can show what it should not.

```seq alt="An editor changes a rule. The document store and an outbox are written together. A worker reads the outbox, cuts and embeds the new version, writes the new pieces and then removes the old ones."
actors: e "Editor" person, d "Documents" db, o "Outbox" log, w "Indexer" worker, i "Index" vector
e -> d: save version 8
d ->> o: "rules changed"
w -> o: anything new?
o --> w: rules, version 8
w -> w: cut and embed
w -> i: add pieces of version 8
w -> i: remove version 7
note w,i: a job at night compares both sides
```

**Fresh.** Send every change through an [outbox](@outbox), keep the document's version with each piece, and do not forget the case everybody forgets: a document that is *deleted*. Facts that change by the minute (is the paneer sold out?) do not belong into an index at all. Ask Ledger, with a [tool](@tools).

**Allowed.** Each piece carries who may see it, and this filter is part of the **search**, not of the prompt.

::: trap "Do not mention the salaries"
If the secret page is on the desk, a clever question will get it out. A sentence in the prompt is a request, not a wall. The model cannot reveal what it has never read, so the search must run with the rights of the person who asks, and never with the rights of the system.
:::

::: gadbad Two truths
In March the refund rule changed from 60 to 30 minutes. In May some customers still hear "60 minutes", with a correct quote and a correct source. The document is up to date. What happened, and why did no check catch it?
---
Version 7 is still in the index, next to version 8, for example because the indexer crashed between adding and removing. Both pieces fit the question equally well, so chance decides. The quote *is* on the page, only the page is dead.

What saves you: replace all pieces of a document under one key, or filter for the newest version at the time of the question. And a nightly job that compares the list of documents with the list in the index. A copy without such a comparison drifts, always.
:::

## When not to | alternatives | few pages: send them all; counting: ask the database

::: trade How does the knowledge get to the model?
- Put all of it into the prompt, cached | nothing to build, nothing to miss | dearer calls, less attention, no rights for each person | it is small: Anthropic's post of 2024 draws the line at about 200,000 tokens
- RAG | grows to millions of pages, names its sources, can be changed in seconds | two pipelines and a search that must be measured | many documents, answers that must be checked
- A query to the database | exact and up to the second | somebody must define the queries | numbers, lists, "how many", "which orders"
- Let the model search by itself, several times | finds what needs two steps | slower, dearer, harder to test | open questions, an [agent](@agent-patterns)
- Training the model further | a tone, a form, a habit | weeks, no sources, facts grow old | *how* it should speak, not *what* it should know
:::

::: bhola How many complaints about onions?
"Ask the thing how many customers complained about onions last month!" You have RAG over all reviews. Why will the answer be wrong, and what do you build?
---
The search brings the *best* 5 or 50 pieces, and the model counts those. It cannot count what it was not shown. "How many" is a question about **all** rows. So let a [batch](@batch) run read each review once and write a label ("onion": yes or no) into a column. Then it is one line of SQL, exact and repeatable. Read with the model, count with the database.
:::

::: draw Help for the riders
Dabba has 300 help pages in three languages and 100,000 riders. Riders ask by phone in the street. Draw both roads. Where is the language decided, and what happens if nothing fits?
---
```arch alt="Help pages are cut and embedded with a language label. A rider's question is searched with word and meaning; if the best hit is too weak the question goes to a person and into a list of missing pages, otherwise the model answers in the rider's language."
p: blob "Help pages" "300, 3 languages" @0,0
x: worker "Indexer" "on every change" @1,0
i: vector "Index" "with language" @2,0
r: client "Rider" @0,1.3
s: app "Search" "rider's language\nfirst" @1,1.3
k: gate "Good enough?" "best score" @2,1.3 {icon=shield}
m: model "Maybe" "short, with link" @3,0.7
h: person "Helper" "and a list of\nmissing pages" @3,2
p -> x
x -> i
r -> s
s <-> i {from=t to=b}
s -> k
k -> m "yes"
k -> h "no"
```
The language is a field on each piece and a filter in the search, with the other languages as a second try. The list of questions *without* a good hit is the most useful thing this system produces: it tells you which page to write next.
:::

How to choose the size of pieces, how to test retrieval and how to serve several customers from one index is told in more detail in [Around the Model](https://harshdotcom.github.io/around-the-model/).

::: quiz The answers of your RAG system are often wrong. What do you look at first?
- [ ] Whether a larger model answers better
- [x] Whether the right page was among those the model got
- [ ] Whether the prompt is polite and precise enough
---
Split the system where the two boxes meet. If the page was missing, only the search can be repaired. If the page was there and the answer is still wrong, look at the prompt and the model.
:::

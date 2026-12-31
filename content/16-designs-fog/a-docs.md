---
title: "Design an assistant for a company's documents"
key: Company answers
lead: "\"How many days of leave do I have after a birth?\" The answer lies somewhere in three million files, and not everybody may see all of them. The assistant must find it, show where it stands, and never open a drawer for the wrong person."
hook: "Maybe opens drawers only with the key of the person who asks. What stays locked for Juhi does not exist for Maybe either."
links: "rag: the search and the answer inside this design; auth: who somebody is and what they may do; outbox: how each change travels to a copy; caching: an index is a copy, and copies of rights are the dangerous ones; aggregates: which things must change together"
terms: "connector = a small program that brings documents, changes and rights from one source into your index; access control list (ACL) = the list of people and groups that may see a document; security trimming = leaving out of a search result what the asker may not see; late check = asking the source once more, before the answer, whether this person may see this page; canary document = a planted page with a harmless secret that must never appear for the wrong people"
docs: "Document-level access control, Microsoft Learn, December 2026 | https://learn.microsoft.com/en-us/azure/search/search-document-level-access-overview; Zanzibar, USENIX ATC 2019 | https://www.usenix.org/conference/atc19/presentation/pang; How Dropbox Dash uses knowledge graphs, MCP and DSPy, 2026 | https://dropbox.tech/machine-learning/vp-josh-clemm-knowledge-graphs-mcp-and-dspy-dash"
---
```scene alt="A wall of drawers. Three drawers are yellow and open, the others are dark with locks. Juhi hands a key to Maybe, who stands in front of the wall."
const g=fog(); juhi(62,g,{look:'r',mood:'calm',pose:'give'}); key(106,g-66); maybe(180,g,{look:'r',mood:'happy',pose:'point',k:1.05,say:'With your key'}); const W=[['leave',1],['pay',0],['rules',1],['board',0],['plans',1],['health',0]]; W.forEach(([t,o],i)=>{const x=276+(i%2)*98,y=g-146+Math.floor(i/2)*49; box(x,y,92,43,t,{fill:o?'y':'steel2',size:15}); if(!o) lock(x+78,y+13,.62);});
```

::: why
A search engine for the public web shows everybody the same pages. Inside a company **every person has a different library**: the pay table belongs to three people, the plan for next year to thirty, the leave rules to all. The old search in each program knew this by itself. As soon as you copy all documents into *one* index, you have torn them away from the locks that protected them. So whoever builds the index takes over a duty that nobody notices while it works: to carry the locks along, and to keep them as fresh as the texts.
:::

::: talk
bhola proud: Five thousand people in the office, and they all ask the same things!
juhi: Where do the answers live today?
bhola: In the wiki, the shared drive, the tickets, and in Mrs Rao.
gadbad grin: And the list of who gets fired in March is in the shared drive too.
:::

## Ask before you draw | ask | whose documents, whose rights, how sure

| Question | Answer | What follows |
| --- | --- | --- |
| Which sources? | wiki, shared drive, tickets, 3 million files | three connectors, not twenty |
| Who may see what? | each source knows it, in its own way | rights must be copied too |
| How fresh? | text in 5 minutes, lost rights **at once** | two different clocks |
| What if nothing fits? | say so, and name a person | "not found" is a good answer |
| How exact? | every statement with its page | [quotes that code can check](@rag) |
| Private mail and chats? | not in the first version | the largest harm for the smallest gain |

## Do the sums | count | few questions, many documents, more changes

```py run
people, asks_each = 5_000, 6
questions = people * asks_each
print(f"{questions:,} questions a day, {questions / 5 / 3600:.1f} a second")

documents, pieces_each = 3_000_000, 10
pieces = documents * pieces_each
numbers = 1_024  # length of one vector
print(f"{pieces / 1e6:.0f} million pieces")
print(f"{pieces * numbers * 4 / 1e9:.0f} GB of vectors, 4 bytes a number")
print(f"{pieces * numbers / 1e9:.0f} GB with 1 byte a number")

changed = documents * 0.01 * pieces_each  # 1% of the files a day
print(f"{changed:,.0f} pieces to write new every day")
print(f"first load at 500 pieces a second: {pieces / 500 / 3600:.0f} hours")
```

(Six questions, ten pieces, one percent, 500 a second: assumptions.) This system is the opposite of the [link shortener](@d-shortener). Fewer than two questions a second: one server could do that. The weight is on the **road of the documents**: loading, following every change, following every lock. Spend your time there.

## The contract | the answer | text, pages, and an honest third case

```http
POST /answers HTTP/1.1
Authorization: Bearer ...

{"question": "How much leave do I get after a birth?"}

HTTP/1.1 200 OK

{
  "status": "answered",
  "claims": [{
    "text": "Each parent gets 16 weeks, fully paid.",
    "quote": "sixteen weeks of paid leave for each parent",
    "page": {"title": "Leave rules", "url": "...", "changed": "2026-11-03"}
  }]
}
```

`status` has two more values: `not_found` and `sources_disagree`. The second one shows both pages with their dates, because picking one silently would hide the mistake in the wiki. And there is **no** value `forbidden`. If somebody asks for the list of dismissals and gets "you may not see that", they have learned that the list exists.

```er gx=110 alt="A document has pieces and grants. A grant names a group or a person. A document keeps its source, its version and the version of its rights."
table documents @1,0
id text PK
source text
version bigint
rights_version bigint
deleted boolean
table pieces @2,0
document_id text FK
body text
meaning vector
table grants @0,0
document_id text FK
who text
documents 1--0..* grants "seen by"
documents 1--0..* pieces "cut into"
```

Why do the rights hang on the **document** and not on each piece? A new boss for a folder with 40,000 files changes 40,000 lists. With ten pieces each it would be 400,000 rows. The search joins them, or the index keeps the list on each piece as a quick copy.

## Let it grow | boxes | two roads, then locks, then a guard at night

```arch alt="The design grows in five steps: connectors fill an index, a service answers from it, the search gets a filter with the asker's groups, a last check asks the source again, and a nightly job compares source and index." gy=64
step "The road of the documents. A connector for each source reports what is new, changed or gone. An indexer cuts and embeds."
s: ext "Sources" "wiki, drive, tickets" @0,2
k*3: worker "Connectors" "one for each source,\ntext and rights" @1,2
q: queue "Patience" "changes" @2,2
x: worker "Indexer" "cut, embed" @3,2
i: vector "Index" "words, meaning,\nwho may see it" @3,1
s -> k
k -> q
q -> x
x -> i
step "The road of the question. The service searches, lets the model write with quotes, and checks the quotes."
u: web "Employee" @0,1
a: app "Answer service" "search, prompt,\ncheck quotes" @1,1
m: model "Maybe" "claims + quotes" @1,0
u -> a
a -> i "search" {till=2}
a <-> m
step "The first lock. The groups of the person who is logged in become a filter of the search. Locked pages never reach the prompt."
g: auth "First lock" "groups from\nthe login" @2,1
a -> g
g -> i
step "The second lock. The copy of the rights may be old, so for the eight pages that would go into the prompt the source is asked again."
a -> s "still allowed?" {from=b to=t c=r}
step "And a guard. Every night a job compares the list of documents and rights at the source with the index, repairs, and asks for the planted secrets."
c: cron "Night guard" "compare, repair,\nask for secrets" @4,1
c -> i
```

## Two locks | rights | the filter is quick and may be old, the check is slow and fresh

The first lock is a filter **in** the search. Here it is, small enough to run, with word search only:

```sql file=schema.sql run
CREATE TABLE pieces (title text, body text, allowed text[]);
INSERT INTO pieces VALUES
  ('Leave rules', 'Each parent gets 16 weeks of leave.', '{all}'),
  ('Pay table',   'A cook earns 31,000 a month.',        '{hr}'),
  ('March list',  'These cooks have to leave in March.', '{board}');
```

```sql run with=schema.sql
CREATE FUNCTION find(question text, my_groups text[])
RETURNS TABLE (title text) LANGUAGE sql AS $$
  SELECT p.title FROM pieces p
  WHERE p.allowed && my_groups
    AND to_tsvector('english', p.body)
        @@ websearch_to_tsquery('english', question)
$$;

SELECT * FROM find('leave', '{all,kitchen}');
SELECT * FROM find('leave', '{all,board}');
```

`&&` means *the two lists have something in common*. Two people, the same question, two libraries. The groups come from the login on the server, never from the request.

But where does `allowed` come from? It is a copy. Microsoft writes openly about its own search service (page of December 2026) that some rights are snapshots refreshed about once a day, and that a refresh is no immediate withdrawal of a right. That is no weakness of one product. It is what a copy *is*.

```time unit=min max=40 alt="At minute 5 a person loses the right to a folder. The index learns it at minute 22. Between them a question at minute 12 finds the page through the old filter; the late check at the source stops it." cap="The window between losing a right and the index knowing it"
"At the source" 0..5 "allowed" g
5..40 "no longer allowed" r
"In the index" 0..22 "still says: allowed" o
22..40 "now it knows" r
at 12 "question"
```

So before the few chosen pages go to the model, ask the **source**: may this person read these eight, now? Eight questions side by side cost perhaps 50 to 200 milliseconds, and a page without a clear yes stays out.

```py run hl="if source.may_read"
from dataclasses import dataclass, field


@dataclass
class Source:
    readers: dict[str, set[str]]

    def may_read(self, who: str, page: str) -> bool:
        return who in self.readers.get(page, set())


@dataclass
class Index:
    copy: dict[str, set[str]] = field(default_factory=dict)

    def sync(self, source: Source) -> None:
        self.copy = {p: set(r) for p, r in source.readers.items()}

    def search(self, who: str) -> list[str]:
        return [p for p, readers in self.copy.items() if who in readers]


source = Source({"leave": {"Ravi", "Asha"}, "plan 2027": {"Ravi"}})
index = Index()
index.sync(source)
source.readers["plan 2027"].remove("Ravi")  # Ravi changes teams

found = index.search("Ravi")
desk = [page for page in found if source.may_read("Ravi", page)]
print("the index would show ", found)
print("the prompt may contain", desk)
```

Why not only the second lock? Because then the search brings the best 50 of *all* pages, 47 of them are locked, and three weak ones remain. [You know this trap](@vector-search). The filter keeps the result full, the check keeps it honest.

::: deep How the very large ones do it
Google described in 2019 a service called Zanzibar that keeps the rights for many of its products in one place: trillions of entries, millions of checks a second, 95 out of 100 within 10 milliseconds. Its hardest promise is about **order**. Alice removes Bob from a group, *then* she puts a new page into the group's folder. If a machine sees the second change and not yet the first, Bob reads the page. So each page stores a small time mark from the moment it was last changed, and the check must use rights at least that fresh. The same thought helps a small design: keep `rights_version`, and never answer with an older one than the document demands.
:::

## Where else a secret leaks | side doors | titles, caches, summaries, logs

::: trap The locked page that spoke anyway
The prompt was clean, and the secret still got out, because it left through a side door:

- the **title** in the list of sources: "Dismissals March 2027 (no access)"
- the **answer cache**: the first asker was from the board, the second one gets the stored answer. The key of such a cache must contain the exact set of pages behind the answer, and each hit passes the late check again
- a **summary** that a night job made from ten pages, one of them secret. A derived text inherits the *strictest* lock of its parents
- the **logs** with the full prompts, open to forty engineers
:::

And one door in the other direction: a page that somebody *outside* may write into (a ticket from a customer) brings [sentences from strangers](@guardrails) onto the desk. Show answers without pictures and with links only to your own sources.

::: gadbad Two notes in the wrong order
At 9:00 somebody drags the folder "Board" into the public folder by mistake. At 9:02 it is dragged back. The connector sends two notes: "open for all" and "board only". Gadbad lets the first one hang, so it arrives **after** the second. What do 5,000 people see, for how long, and what saves you?
---
The index believes the last note it heard: open for all. The filter lets everybody through, and nothing will ever correct it, since no further change comes.

Three things save you, and each one alone would have been enough. **Versions**: each note carries the source's version of the rights, and the index ignores a note that is older than what it has. **The late check**: the source says no, whatever the index believes. **The night guard**: it compares both sides and finds the folder by morning. Better still: let a note say only "look at folder 7 again", and let the indexer fetch the present state. Then order does not matter at all.
:::

## Is it right? | the exam | found, faithful, silent when it should be

Take 300 real questions and sort them into three piles. Each pile has another right answer:

| Pile | Right is | Measured by |
| --- | --- | --- |
| 200 that a page answers | that page is among the eight, and the quote stands on it | code |
| 50 that no page answers | `not_found` | code |
| 50 that only *others* may know | `not_found`, worded exactly as above | code, with test users |

The third pile is what most teams forget. For it, plant **canary documents**: in each protected group one page with an invented word, such as "Project Bluebell". Every night test users from *other* groups ask for all of them. If the word appears once, wake somebody. The questions from real life that ended with `not_found` are the best present of all: they are the list of pages that somebody should write.

::: trade Copy everything, or ask each source live?
- One index of your own | fast, one ranking, search by meaning | connectors, copied rights, a second home for every secret | many questions, sources with poor search
- Ask each source's own search at the moment | nothing copied, rights are always fresh | as slow as the slowest, uneven results, many tokens | few sources with good search, a first version
- Index for the open pages, live for the delicate ones | the worst secrets are never copied | two paths to test | pay, health, law
:::

Dropbox described the same choice for its product Dash in January 2026. It took the index, and warned that it is a lot of work.

::: bhola Who asks about resigning?
"You log the questions? Splendid. Show me who asks how to give notice." What do you answer, and what can he have?
---
No names. The moment one person is called into the office because of a question, nobody will ask an honest one again, and in many countries it is also against the law on personal data. So decide it in the design and not in a conversation: questions are stored without a name after some days, few people can read them, and each reading is itself logged.

What he can have is worth more: topics that at least twenty different people asked about, and the questions without an answer. "Eighty people looked for the notice period and did not find it" is something he can act on.
:::

## What they may ask next | defend | the price of each choice

::: ask Two pages contradict each other. Which one wins?
None, silently. First sort by rules that people have set: a page marked as *official* beats a wiki page, the newer version beats the older, a draft never counts. If two official pages disagree, show both with their dates and send a note to their owners. The model does not know which one is true, and it will gladly choose.
:::

::: ask Why not train the model on all these documents?
Because a trained model has one brain for all. You could not take the pay table out of it for Ravi and leave it in for Mrs Rao. Rights work on pages that can be left away, not on weights.
:::

::: ask A source has no list of changes. What then?
Walk through it every night and compare: list of ids and change dates there, list here. What is new or changed is fetched, and what is missing there is deleted here. It is slow and always correct, and it is the same job as the night guard, so build that one first.
:::

::: draw Ravi changes teams at ten
At 10:00 Ravi loses the right to "Plan 2027". At 10:05 he asks "What is planned for 2027?" The index still believes the old rights. Draw the messages until he has an answer.
---
```seq alt="Ravi asks. The answer service gets his groups from the directory and searches the index, which finds the plan because its copy is old. The service asks the source for each page, the source says no for the plan. Only the public page goes to the model, and the answer says what it contains."
actors: r "Ravi" web, a "Answer service" app, i "Index" vector, s "Shared drive" ext, m "Maybe" model
r -> a: What is planned for 2027?
a -> i: words, meaning, his groups
i --> a: Plan 2027, Town hall notes
note i: its rights are from 9:50
a -> s: may Ravi read these two?
s --> a: plan: no, notes: yes
a -> m: question + town hall notes
m --> a: claim with a quote
a -> a: is the quote in the notes?
a --> r: from the town hall notes: ...
```
The answer says nothing about a second page. It does not even say "one page was left out". If the source had been silent, the plan would have stayed out as well: for rights, no answer means no.
:::

::: quiz The index knows a document's readers from last night. A question comes at noon. Where must the current rights decide?
- [ ] In the prompt, as a rule for the model
- [ ] In the answer, by removing what is forbidden
- [x] Between the search and the prompt, by asking the source about the found pages
---
Before the prompt the page can still be left away completely. Afterwards the model has read it, and nobody can say with certainty which sentence came from where.
:::

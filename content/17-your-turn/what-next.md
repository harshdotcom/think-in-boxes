---
title: "What next: twelve weeks, a notebook and a shelf"
key: What next
lead: "You have walked through the city, the box and the fog. From here on your own designs teach you more than any page. A plan for twelve weeks, a notebook that remembers why, and the few books and papers that are worth the time."
hook: "The course ends at the last lamp. Juhi goes on with a notebook in her hand, and the first page is still empty."
links: "capstone: the large exercise in the middle of the plan; tradeoffs: how to write down a decision and its price; d-shortener: the design to draw again in week two; interview-hld: repeat it in week ten; what-design: where the walk began"
terms: "ADR = architecture decision record, one or two pages about one decision, its reasons and its consequences; testing effect = taking a test on something makes you remember it longer than reading it again; postmortem = a report after a failure that looks for causes and not for somebody to blame"
docs: "Test-Enhanced Learning, Roediger and Karpicke, 2006 | https://pubmed.ncbi.nlm.nih.gov/16507066/; Documenting Architecture Decisions, Michael Nygard, 2011 | https://cognitect.com/blog/2011/11/15/documenting-architecture-decisions; End-to-End Arguments in System Design, 1984 | https://web.mit.edu/Saltzer/www/publications/endtoend/endtoend.txt; The Tail at Scale, 2013 | https://research.google/pubs/pub40801/"
---
```scene alt="At night, the last street lamp of the city stands on the left. Juhi walks away from it to the right with a notebook in her hand. Bhola waves at her from under the lamp. Far on the right a sign says: Yours."
const g=night({moon:400,k:.7}); line(74,g,74,70,{c:'steel',w:6}); line(74,70,40,70,{c:'steel',w:6}); circle(37,80,12,{fill:'y'}); bhola(130,g,{look:'r',mood:'happy',pose:'wave',say:'Come back\nfor lunch!',sx:26}); juhi(292,g,{look:'r',mood:'happy',pose:'carry',hold:'notebook'}); sign(420,g,'YOURS',{fill:'y',size:19,h:60}); line(196,g+18,240,g+18,{c:'soft',dash:1}); line(330,g+18,470,g+18,{c:'soft',dash:1});
```

::: why
Knowing a design and being able to make one are two different memories. The first grows by reading and fades within weeks. The second grows only when you decide something yourself, see what happens, and compare. At work the comparing is the rare part: the result comes months later, and by then nobody remembers *why* it was decided so. So you need three things that this course can't do for you: real decisions, a record of the reasons, and time between two looks.
:::

::: predict Two students
Both read the same text. One reads it again and again. The other closes it and writes down what is still there. After five minutes, who knows more? And after a week?
---
In the experiment by Roediger and Karpicke in 2006 the readers were ahead after **five minutes**. After two days and after a **week** it was the other way round, clearly. And the readers felt more sure of themselves. This is called the **testing effect**. For you it means: a design that you have drawn from memory, badly, is worth more than one that you have read three times. It feels worse. That is the sign that it works.
:::

## A notebook of designs | the notebook | why, not what: the drawing shows the what

Paper or files, as you like. Every design gets one or two pages, always with the same parts. The form is borrowed from Michael Nygard's **architecture decision records** of 2011, and the best rule in it is about old pages: do not delete or change a decision. Mark it as replaced and write a new one. Then the book tells you how you *thought*.

```layers alt="The parts of a page in the notebook from top to bottom: the wish in one sentence, the numbers, the drawing, the decision with its price, what would change my mind, and later what really happened."
"The wish" "one sentence, and the promise that hurts most" y
"The numbers" "three or four, and what they say" y
"The drawing" "at most seven boxes" b
"The decision" "what I took, what I did not take, the price" g
"I will change my mind if..." "a number or an event" o
"What happened" "empty. Come back in three months" v
```

Here is a page as it might stand in Juhi's book:

```text
12  Menus from a cache                      14 January    in force

Wish      Menus must open quickly, also at one o'clock.
Numbers   500 reads, 10 orders a second. Menus change twice a day.
Decision  Cache in front of the menu store, entries live 60 seconds.
          Not taken: a second database copy (dearer, no quicker).
Price     A price may be a minute old. The order checks it again.
Changes   if kitchens want "sold out" to be seen within seconds.

Happened  (10 April) Sold out! After nine weeks. See page 31.
```

The two last lines do the teaching. The first forces you to say what you are **not** sure about. The second shows where your guesses go wrong, and they go wrong in patterns. One person always forgets the running costs, another always builds too much.

::: draw The first page, today
Take a system that you know from work, or an app that you use every day. Draw it with at most seven boxes, from memory, and fill in the page. Leave "what happened" empty. Then ask one person who knows it: *what is missing?*
---
There is no drawing of mine here, because the system is yours. Look at three things. **Did you get stuck at an arrow?** Then you know the boxes and not what travels between them. That is the most common gap, and one question to a colleague closes it. **Can you say the price of each box?** One without a price is one without a reason. **What did the other person say first?** Write it down in their words: that is the part of the system that hurts.
:::

## Twelve weeks | the plan | four hours a week: draw, compare, build, repeat

Four hours a week is an assumption about a life with a job in it. Take twice the time if you need it, but keep the order: every block ends with something made by **you**.

```time alt="Twelve weeks: outside in weeks one to four, inside in weeks four to seven, fog in weeks seven to nine, practice interviews in weeks nine to eleven, a real system in weeks eleven and twelve. A row for repeating runs through all weeks." unit=" weeks" max=12
"Outside" 0..4 "HLD" y
"Inside" 4..7 "LLD" b
"Fog" 7..9 "AI" m
"Against the clock" 9..11 "practice" r
"Something real" 11..12 "yours" g
"Old pages" 0..12 "one page again, each week" v
```

| Week | Do | You have at the end |
| --- | --- | --- |
| 1 | the notebook, page one; [the method](@hld-method) again | your own system in seven boxes |
| 2 | [link shortener](@d-shortener) and [key-value store](@d-kv-store), drawn from memory before reading | two pages, compared |
| 3 | [feed](@d-feed) or [chat](@d-chat); read *Dynamo* | a page and half a page on the paper |
| 4 | [payments](@d-payments), and stages 1 to 3 of the [capstone](@capstone) | the plan of the city |
| 5 | [parking](@o-parking) and [seats](@o-seats), typed yourself, not copied | two programs with tests |
| 6 | refactor something from work: one [smell](@smells), one small step at a time | a change that somebody has reviewed |
| 7 | [Dabba in code](@o-dabba); stage 4 of the capstone | a box that runs |
| 8 | [RAG](@rag), [evals](@llm-evals); an exam of twenty cases for something real | twenty cases and a number |
| 9 | stage 5 of the capstone; [the AI interview](@interview-ai) | points, and the list of your zeros |
| 10 | [the HLD interview](@interview-hld), alone, then with a friend who interrupts | two results to compare |
| 11 | [the LLD interview](@interview-lld); then ask a friend for a new task | a design without a net |
| 12 | write a decision record for a real question at work | something that others read |

Plus, **each week**: take one old page, cover the drawing, draw it again. Compare. That is ten minutes, and it is the part that stays.

::: trade Alone or together?
- Alone, with a clock | any time, honest about what you know | nobody asks the question that you did not think of | learning the steps
- With one friend, taking turns | you learn as much when you ask as when you answer | you must find an hour together | once you know the steps, from week nine
- At work, on real decisions | real numbers, real prices, real results | slow, and the mistakes are real too | always, but begin with something that can be undone
:::

## Few books, read slowly | the shelf | one for each floor, then stop collecting

::: trap Forty saved links
Collecting feels like learning, and costs nothing. Choose **one** book and put the others out of sight. A book is finished when you have three pages in your notebook that would not be there without it, not when the last page is turned.
:::

| Book | For | Read it when |
| --- | --- | --- |
| [Designing Data-Intensive Applications](https://martin.kleppmann.com/2026/03/24/designing-data-intensive-applications-2e.html), Kleppmann and Riccomini, 2nd edition 2026 | parts 3, 4 and 5 of this course, much deeper | you want to know *why* a store behaves as it does |
| [Site Reliability Engineering and its Workbook](https://sre.google/books/), Google, to read online | part 6: promises, alarms, bad days | you carry the telephone at night |
| [A Philosophy of Software Design](https://web.stanford.edu/~ouster/cgi-bin/aposd.php), John Ousterhout, 2nd edition 2021 | parts 8 and 9, short and with strong opinions | your classes are many and small and still hard to understand |
| [Design Patterns](https://www.informit.com/store/design-patterns-elements-of-reusable-object-oriented-9780201633610), Gamma, Helm, Johnson, Vlissides | parts 10 and 11, the source | you have *used* five of the patterns. Not before |
| [Designing Machine Learning Systems and AI Engineering](https://huyenchip.com/books/), Chip Huyen, 2022 and 2025 | parts 14 and 15 | a model is going into your product |
| [The Architecture of Open Source Applications](https://aosabook.org/en/) | real systems, told by those who built them | you want to see designs that nobody invented for teaching |

And one that is not a book: [a large collection of reports](https://github.com/danluu/post-mortems) about real failures (**postmortems**). Read one a week and ask before the end: *which box, and what would have held?*

## Six papers in a good order | the papers | old, short, and still true

A paper is read three times. First only the summary, the drawings and the end: ten minutes. *What is the problem, and what do they give up?* Then the middle, without the proofs. The third time only if you need it.

| Paper | What you take from it |
| --- | --- |
| [On the Criteria to Be Used in Decomposing Systems into Modules](https://apps.dtic.mil/sti/tr/pdf/AD0773837.pdf), Parnas, 1971 | cut where things may **change**, not along the steps of the work. Half of book two is in it |
| [End-to-End Arguments in System Design](https://web.mit.edu/Saltzer/www/publications/endtoend/endtoend.txt), Saltzer, Reed, Clark, 1984 | only the two ends can know that it really arrived |
| [Dynamo](https://www.cs.princeton.edu/courses/archive/fall15/cos518/papers/dynamo.pdf), Amazon, 2007 | a whole store made of parts that you know: ring, quorums, versions. And its price |
| [The Tail at Scale](https://research.google/pubs/pub40801/), Dean and Barroso, 2013 | with a hundred machines, the rare slow one becomes the usual case |
| [Raft](https://www.cs.bu.edu/~jappavoo/jappavoo.github.com/451/papers/raft-extended.pdf), Ongaro and Ousterhout, 2014 | how to agree, written with the aim of being **understood**. A model of good writing |
| [Hidden Technical Debt in Machine Learning Systems](https://proceedings.neurips.cc/paper/2015/file/86df7dcfd896fcaf2674f757a2463eba-Paper.pdf), 2015 | the model is the small box in the middle of a large drawing |

::: exercise Ten minutes with a paper
Open *Dynamo*. Look only at the first page, the drawings and the table of techniques. Close it. Write three sentences: which problem, which decision, which price.
---
One possible answer. **Problem:** a shopping cart must accept "put this in" at any time, also when machines or a whole data centre are gone. **Decision:** always accept the write, copy it to several machines on a ring, and let two versions exist for a while if need be. **Price:** sometimes a read returns two versions, and the *application* must join them. If you have the third sentence, you have understood the paper. The rest is how.
:::

## Where the road goes on | next | build one of the boxes with your own hands

This course drew boxes. Three of its neighbours by the same author open some of them, free, and with code that runs:

- [Go to the Root](https://harshdotcom.github.io/go-to-the-root/): **Go and the backend.** Build Gate, Hands and Ledger's friends yourself, from the first line to a running service.
- [Around the Model](https://harshdotcom.github.io/around-the-model/): **AI systems and agents.** Book three of this course, with the engine cover open.
- [Open the Weights](https://harshdotcom.github.io/open-the-weights/): **language models from inside.** What Maybe is made of.

And a fourth looks at everything through the eyes of the one who wants to get in: [The Defender's Notebook](https://harshdotcom.github.io/defenders-notebook/), about **security**.

Which first? Take the one whose box you drew most often without knowing what is in it.

::: talk
bhola: So you are finished?
juhi laugh: I can draw now. That is something else.
gadbad happy: I will see you on Monday. In your real system.
juhi happy: Good. I left you a page in the notebook.
:::

::: quiz Three months after a decision, it turns out to be wrong. What do you do with the page in the notebook?
- [ ] Correct it, so that the notebook is right
- [ ] Tear it out
- [x] Leave it, add what happened, and write a new page that replaces it
---
The old page shows what you knew then and how you decided with it. Often the decision was sensible, and the world has changed. Sometimes one question was missing, and you can see which. If you repair the page, that lesson is gone. A design is never finished, and neither is the one who draws it.
:::

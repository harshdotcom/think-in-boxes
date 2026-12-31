---
title: "Tools: giving the model hands"
key: Tools
lead: "A model can only write. A tool turns some of its writing into an order form: it names a function and fills in the arguments, and your code decides whether to run it. The design of these forms decides how well the whole thing works."
hook: "Maybe never touches the stove. It fills in an order slip, and Hands reads the slip, checks it and cooks."
links: "rest-api: a tool is an interface too, only its reader is a model; command: the slip is a command object, with a name and arguments; isp: small interfaces for each caller, here for each task; idempotency: the model may fill in the same slip twice; guardrails: what a stranger can make it write on the slip"
terms: "tool call = a structured request by the model to run a function with given arguments; JSON Schema = a standard way to describe which fields a JSON object must have; structured output = an answer that is forced into a given form while it is written; MCP = Model Context Protocol, an open standard for how applications find and call tools of others; read tool = a tool that changes nothing"
docs: "Tools, Model Context Protocol specification 2026-07-28 | https://modelcontextprotocol.io/specification/2026-07-28/server/tools; Writing effective tools for AI agents, Anthropic, 2025 | https://www.anthropic.com/research/writing-tools-for-agents; Structured outputs, Claude documentation | https://platform.claude.com/docs/en/build-with-claude/structured-outputs; ReAct, 2022 | https://arxiv.org/abs/2210.03629"
---
```scene alt="Maybe on the left holds out a yellow order slip that says refund, B7, late. Between it and the kitchen is a counter. A box with a tick stands on the counter. Hands waits on the other side."
const g=fog(); maybe(80,g,{look:'r',mood:'happy',pose:'give',k:1.15}); box(140,g-120,104,64,'refund\norder: B7\nwhy: late',{fill:'y',size:14,r:4}); table(258,g,92,{h:52}); box(282,g-97,44,36,'',{fill:'b',r:8}); tick(304,g-79,10); hands(415,g,{look:'l',n:1,mood:'doubt',k:1.2}); text(304,g-108,'check first',{size:14,c:'soft'});
```

::: why
A model produces text and nothing else. It cannot look at the clock, read a row or send a parcel. But text can be an **order**, if both sides agree on a form, and a model is good at filling in forms. So the bridge from words to deeds is not in the model at all. It is a loop in your program: read the form, check it, run the function, write the result back into the conversation, ask again. Whoever owns this loop owns the power. Make sure it is your code.
:::

## The slip and the loop | tool call | the model asks, your code acts, the result goes back

You send a list of tools with each prompt: name, description, and the form of the arguments as a **JSON Schema**. The model then answers either with text or with a **tool call**.

```seq alt="The customer asks where an order is. The service sends question and tool list to the model. The model asks for the tool find_order with an id. The service runs it at the database and sends the result. The model answers in words."
actors: c "Customer" client, s "Chat service" app, m "Maybe" model, d "Ledger" db
c -> s: Where is B7?
s -> m: question + tool list
m --> s: call find_order(id = "B7")
s -> s: allowed? valid?
s -> d: select ... where id = 'B7'
d --> s: on the way, 12 min
s -> m: all of it again + result
m --> s: Your order is 12 minutes away.
s --> c: Your order is 12 minutes away.
```

Two model calls for one question, and the second one [reads everything again](@llm-box). Each further tool call adds a round. That such a rhythm of thinking, acting and looking gives better answers than thinking alone was shown in 2022 by a paper called **ReAct**, which let a model look things up in Wikipedia between its steps.

Here is the whole loop. The model is a stand-in with a few fixed rules, so the example runs anywhere. The rest is as it would be in production.

```py run type as=loop hl="for _ in range || result = "
import json
from collections.abc import Callable
from dataclasses import dataclass, field


@dataclass(frozen=True)
class Call:
    tool: str
    args: dict[str, str]


Message = dict[str, str]
Tool = Callable[..., str]


def fake_model(messages: list[Message]) -> Call | str:
    last = messages[-1]
    if last["role"] == "tool":
        return f"Here is what I found: {last['text']}"
    return Call("find_order", {"order_id": "B7"})


@dataclass
class Loop:
    tools: dict[str, Tool]
    model: Callable[[list[Message]], Call | str] = fake_model
    log: list[str] = field(default_factory=list)

    def run(self, question: str, max_steps: int = 5) -> str:
        messages = [{"role": "user", "text": question}]
        for _ in range(max_steps):
            answer = self.model(messages)
            if isinstance(answer, str):
                return answer
            result = self.call(answer)
            self.log.append(f"{answer.tool}: {result}")
            messages.append({"role": "tool", "text": result})
        return "I could not finish this. A person will help you."

    def call(self, call: Call) -> str:
        tool = self.tools.get(call.tool)
        if tool is None:
            return f"error: no tool {call.tool}. Try {sorted(self.tools)}"
        try:
            return tool(**call.args)
        except (TypeError, ValueError) as e:
            return f"error: {e}"


def find_order(order_id: str) -> str:
    return json.dumps({"id": order_id, "state": "on the way", "min": 12})


loop = Loop({"find_order": find_order})
print(loop.run("Where is B7?"))
print(loop.log)
```

Three lines carry the wisdom. `max_steps` ends the loop when the model does not. An unknown tool is **answered**, not thrown, so the model can correct itself. And every call is written down, because this log is what you will read when something went wrong.

## Forms that cannot be filled in wrongly | structured output | the form is forced while writing, the meaning is not

In early systems the model was *asked* for JSON, and sometimes it wrote "Sure! Here is your JSON:" first. Today many services can **force** the form: at each step only those tokens may be chosen that keep the text valid under your schema. This is called **structured output** or constrained decoding.

Know exactly what you get. The *form* is right, if the answer was not cut off or refused, so look at the [stop reason](@llm-box) first. The *content* can still be wrong. `{"order_id": "B7", "amount": 90000}` is perfect JSON. Two habits help: leave the model no room to invent (a fixed list of reasons instead of free text), and check in code what a schema cannot know.

```json
{
  "name": "propose_refund",
  "description": "Propose a refund for an order of this customer...",
  "inputSchema": {
    "type": "object",
    "properties": {
      "order_id": {"type": "string", "description": "e.g. B7"},
      "reason": {"enum": ["late", "wrong_item", "missing_item"]},
      "quote": {"type": "string", "description": "customer's words"}
    },
    "required": ["order_id", "reason", "quote"],
    "additionalProperties": false
  }
}
```

The full description is longer, and worth your time: *"Use it when the customer reports a late, wrong or missing item. It does not pay. Code decides, and you get back: paid, needs a person, or a reason why not."*

Now look for what is **not** there. No amount: code calculates it from the order. No customer number: it comes from the login, never from the model. If the model could write it, a customer could talk it into another number.

## Good tools for a strange colleague | tool design | few, clear, and shaped like the task

The reader of your interface is a colleague who starts new at every call, reads only the description, and pays for every word. What Anthropic wrote in 2025 from its own experience fits what you know about [good interfaces](@interfaces), with some twists:

| Rule | Instead of | Better |
| --- | --- | --- |
| Shape it like the task, not like the database | `get_user`, `list_orders`, `get_order_items` | `find_orders(last_days)` with the items in it |
| Few, and clearly different | `search`, `find`, `lookup` | one of them |
| Say when to use it, and when not | "Gets orders" | "Use it when the customer means an order. For menus use find_dishes." |
| Return little, in words | 80 columns, internal numbers | the six fields that help to answer |
| Errors that teach | `400` | "date must be YYYY-MM-DD, today is 2026-12-31" |
| Limits inside | all 4,000 orders | the newest 10, and "there are more" |

::: predict You connect 60 tools with descriptions of about 200 tokens each. The question is "What time do you open?" What does that cost before the model has written a word?
---
60 × 200 = **12,000 tokens** in every call, at $2 a million about $0.024 if nothing is cached. That is several times the price of the whole answer. And the money is the smaller harm: with sixty similar forms in front of it, the model takes the wrong one more often. Give each task its own small set, or let the model *search* for tools when there are very many.
:::

::: trap Trusting the arguments
Arguments written by a model are **input from outside**, like a web form. The customer's words went in, so the customer's tricks can come out. Check the type, the range, and above all the right: may *this* customer see order B7? The tool runs with the rights of the user, not with those of the server. An id in the arguments is a wish, not a permission.
:::

## Read freely, write with care | side effects | reading may repeat, writing needs a key and a limit

Sort all tools into two boxes before you build the third one.

```quad x="cannot be undone|can be undone" y="little harm|great harm" alt="A map of tools. Find dish and find order: little harm, repeatable. Change the address: medium harm, can be undone. Send a message: cannot be undone, little harm. Pay a refund and delete an account: great harm, cannot be undone."
"find_order" .9 .12 g
"change address" .78 .55 y
"send message" .22 .3 y
"pay refund" .2 .72 r
"delete account" .1 .92 r
```

**Read tools** may be called as often as the model likes, in parallel, and again after an error. **Write tools** need what every distributed system needs, and a little more:

- an [idempotency key](@idempotency) made by *your* loop from task and step, because a model that got no answer will ask a second time;
- a limit in code: one refund for an order, at most ₹200 without a person;
- where harm is great, two steps: the tool only *proposes*, and a person or a rule confirms ([more on this](@durable-agents)).

::: gadbad The timeout that paid twice
The tool `pay_refund` takes 11 seconds today. Your loop waits for 10 and gives the model "error: timeout". What does the model do, and how much money does the customer get?
---
It does what a helpful colleague would do: it tries again. The first payment went through at second 11, the second one goes through as well. ₹240 instead of ₹120, and in the log everything looks reasonable.

Two repairs. The key: `task 88, refund, order B7` is the same for both calls, so the payment service pays once. And the words: an honest result is "unknown: it may have been paid, call refund_status first", and not "error". The model acts on what the text says, so a false sentence there causes a false deed.
:::

## A socket for everybody | MCP | one standard form, so tools can come from anywhere

If each application builds its own connection to each service, ten applications and twenty services need two hundred adapters. The **Model Context Protocol** (MCP) is an open standard for this socket. A **server** offers tools, data (*resources*) and ready-made prompts. A **client** inside the application asks `tools/list` and later `tools/call`, in JSON-RPC messages. With a common socket it is ten plus twenty.

```arch alt="The chat application contains the loop and an MCP client. It talks to three MCP servers: Dabba's own orders, a calendar and a map from outside. Each server guards its own system."
a: app "Your application" "loop, rights,\nMCP client" @1,1
m: model "Maybe" @0,1
s1: comp "MCP server" "our orders" @2,0
s2: comp "MCP server" "calendar" @2,1
s3: ext "MCP server" "somebody else's" @2,2
d1: db "Ledger" @3,0
d2: ext "Calendar" @3,1
m <-> a
a -> s1
a -> s2 "tools/call"
a -> s3
s1 -> d1
s2 -> d2
```

In the version of 28 July 2026 each request stands for itself: the protocol keeps no session, so the servers can stand [behind a load balancer](@stateless) like any others. What needs memory gets an explicit handle, like a basket number, that travels in the arguments.

A socket is not a safety check. The specification itself says that descriptions from a server you do not trust must be treated as untrusted, and that a person should be able to refuse a call. A foreign server puts *text into your prompt*, and you know [what that means](@guardrails).

::: trade How do you connect a system?
- A function in your own code | fast, tested with the rest | only your application has it | one application, your own data
- An MCP server | many applications and vendors' tools can use it | one more service, one more hop, rights to think through | several clients, or tools from others
- A command line or code that the model writes | very flexible, few descriptions to read | needs a [sandbox](@durable-agents) and strong nerves | engineers' work, data analysis
:::

::: bhola It should be able to do everything
"Give it the database! Then it can answer anything." He means one tool: `run_sql(query)`. What do you say, and what could you offer?
---
As a tool for customers: no. One sentence from a clever customer, and it reads the phone numbers of all others. The database cannot tell who is asking, since the server is asking.

As a tool for Bhola himself it can be fine: a read-only account, on a copy, with views that hide names and phone numbers, a limit of 5 seconds and 1,000 rows. The question is never whether a tool is dangerous. It is dangerous *in whose hands, on whose data, with which limit*.
:::

::: draw The rider's helper
A rider writes "flat tyre, 20 minutes". The assistant should find the current deliveries, tell the customers, and give a delivery to somebody else if it gets too late. List the tools with their arguments, then draw who calls whom. Which of them may run without a person?
---
```arch alt="The rider's message goes to the loop. Read tools: my_deliveries. Write tools: tell_customer with a fixed template, and ask_handover, which only puts a request in front of the dispatcher."
r: client "Rider" "logged in" @0,1
l: app "Loop" "rider id from login" @1,1
m: model "Maybe" @1,2.1
t1: tool "my_deliveries()" "read" @2,0 {c=g}
t2: tool "tell_customer(\norder, delay_min)" "a fixed sentence" @2,1 {c=y}
t3: tool "ask_handover(\norder, reason)" "proposes only" @2,2 {c=r}
p: person "Dispatcher" "one tap" @3,2
r -> l
l <-> m
l -> t1
l -> t2
l -> t3
t3 -> p
```
None of the tools takes a rider number: it comes from the login. `tell_customer` takes a number of minutes and not free text, so nothing strange can reach a customer. Reading runs alone, telling runs alone once for each order, and handing over needs a person, because another rider's evening depends on it.
:::

::: quiz The model calls `cancel_order(order_id="C9")`. The schema is valid. What must your code check first?
- [ ] Whether the model is sure
- [x] Whether the person who is logged in may cancel C9
- [ ] Whether the JSON has the right types
---
The form is already right. The danger is a correct form for somebody else's order. Rights come from the login and are checked in code, for every call.
:::

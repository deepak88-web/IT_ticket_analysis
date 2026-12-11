# Worked examples

Four real runs of `analyze(ticket)`, one for each kind of result. The outputs below
are copied from the assistant; long lists are shortened. All ticket data is synthetic.

## 1. A clear duplicate: `answered`

**Input**

| Field | Value |
| --- | --- |
| Title | Outlook very slow |
| Description | Outlook takes minutes to open emails, other apps are fine. Call me on +91-90000-00011. |

**After masking:** "... other apps are fine. Call me on [PHONE]."

**Labels**

| Label | Value | Confidence |
| --- | --- | --- |
| Category | Application | 100% |
| Subcategory | Slow performance | 100% |
| Priority | P1 | 20% (flagged for the analyst to confirm) |
| Assignment group | Platform Engineering | 20% (flagged) |

**Similar tickets (after reranking)**

| Ticket | Title | Status | Score | Cause label |
| --- | --- | --- | --- | --- |
| INC00159 | outlook slow | Resolved | 10 | mailbox quota issue |
| INC00140 | Outlook very slow to open emails | Resolved | 10 | mailbox quota issue |
| INC00195 | Slow Outlook performance | Resolved | 10 | mailbox quota issue |
| INC00177 | Mailbox almost full and Outlook slow | Resolved | 10 | mailbox quota issue |
| INC00139 | Outlook lagging all day | Resolved | 10 | mailbox quota issue |

**Gate:** five strong matches, one cause label, so the outcome is `answered`.

**Recommendation** (confidence 100%)

- Root cause: the user's mailbox was near its 100 GB quota with a very large local
  OST cache, making Outlook slow.
- Steps: enable the online archive with a 1-year retention policy; reduce cached
  mode to 6 months; rebuild the OST file.

**Evidence**

| Source ticket | Quote (checked word for word) | Reason |
| --- | --- | --- |
| INC00159 | "The user's mailbox was near its 100 GB quota with a very large local OST cache, making Outlook slow." | Describes the same Outlook performance problem |
| INC00140 | Same quote | Supports the same symptoms |

What this shows: the labels with low agreement among the neighbours are flagged
instead of being presented as certain.

## 2. A strong match with a weaker look-alike: `answered`

**Input**

| Field | Value |
| --- | --- |
| Title | VPN keeps disconnecting |
| Description | My VPN connection drops every few minutes while working from home and I have to reconnect each time. |

**Labels:** Network / VPN / P2 / Network Ops (confidence 60%, 60%, 60%, 80%).

**Similar tickets**

| Ticket | Title | Status | Score | Cause label |
| --- | --- | --- | --- | --- |
| INC00760 | VPN disconnects when idle | Resolved | 9 | vpn policy disconnects |
| INC00710 | VPN keeps timing out | Resolved | 9 | vpn policy disconnects |
| INC00724 | vpn disconnect idle | Resolved | 9 | vpn policy disconnects |
| INC00745 | VPN session ends automatically | Resolved | 9 | vpn policy disconnects |
| INC00227 | SAP keeps disconnecting on VPN | Resolved | 6 | packet fragmentation |

**Gate:** INC00227 scores 6, below the threshold of 7, so it is not used as
evidence. The four strong matches share one cause, so the outcome is `answered`.

**Recommendation** (confidence 90%)

- Root cause: VPN policy disconnects sessions after 15 minutes of inactivity.
- Steps: explain the security policy on idle disconnections; enable the client's
  automatic reconnect feature; tell the user idle disconnects will now be seamless.

**Evidence:** INC00760 and INC00710, quote "VPN policy disconnects sessions after 15
minutes of inactivity."

What this shows: the threshold keeps a look-alike with a different cause out of the
answer.

## 3. A vague ticket: `needs_clarification`

**Input**

| Field | Value |
| --- | --- |
| Title | help |
| Description | system not working please fix |

**Gate:** after removing generic words, fewer than two specific words remain. The
outcome is `needs_clarification`. No fix is attempted.

**Shown to the analyst:** "Which application or device is affected, what exactly
happens (any error message), and when did it start?"

The best similar ticket scored 0, and label confidence was 0% to 20%, so the labels
are flagged too.

## 4. No evidence: `needs_human_review`

**Input**

| Field | Value |
| --- | --- |
| Title | Badge reader rejects card |
| Description | The badge reader at the lab door rejects my access card since this morning. |

**Labels:** Access / Account locked / P2 / Identity and Access (confidence 80%, 60%,
40%, 80%).

**Similar tickets**

| Ticket | Title | Status | Score |
| --- | --- | --- | --- |
| INC00278 | Office WiFi not connecting for anyone | Resolved | 9 |
| INC00540 | Vendor staff locked out | Resolved | 3 |
| INC00586 | Access blocked by conditional access? | Resolved | 3 |

**What happened:** the reranker scored one unrelated ticket (a WiFi certificate
problem) at 9, which passed the gate. The recommender was then asked to write a fix
from that ticket only, found that it did not fit the new ticket, and returned no
path. With no checked evidence, the pipeline set the outcome to `needs_human_review`.

**Shown to the analyst:** no recommendation; send to the assignment group.

What this shows: the reranker can be wrong, and the second check (no evidence, no
recommendation) caught it. The data has no badge-reader tickets, so handing off is
the correct result.

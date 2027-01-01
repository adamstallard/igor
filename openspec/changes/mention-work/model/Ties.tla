--------------------------------- MODULE Ties ---------------------------------
(***************************************************************************)
(* The mentions source's candidates that reach work-triage's model stage,  *)
(* as the OpenSpec change `mention-work` lets a mention that may get work  *)
(* do, under the cap on the model calls a cycle may make.                  *)
(*                                                                         *)
(* `work-triage`'s *A candidate left untriaged is not a candidate triage   *)
(* decided about* leaves the newest candidates untriaged where the cap is  *)
(* reached, and holds a discovery source's watermark below each candidate  *)
(* left untriaged; `mention-work` exempts the mentions source's watermark. *)
(* Triage, under that rule, drops a candidate that shares its `updatedAt`  *)
(* with a candidate its own source triaged that cycle, reading the two as  *)
(* the same change, already triaged, so the watermark passes the dropped   *)
(* one, and no listing returns it unless it changes. A mention's candidate *)
(* carries, as `updatedAt`, the time its mention last changed, to the      *)
(* second, so two mentions posted in the same second tie. Three mentions   *)
(* here, a and b posted together and c later, each asking for work. Triage *)
(* takes at most Cap of them a cycle, the oldest first, choosing freely    *)
(* between a and b.                                                        *)
(*                                                                         *)
(* `directed-interaction`'s *A mention waits until it is answered* and *A  *)
(* waiting mention is read by its id* say that a mention the source handed *)
(* on waits until it is answered, and that each cycle the source reads     *)
(* every waiting mention by its id and hands it on again. Here a mention   *)
(* counts as answered once triage takes it, a stand-in for the reply. The  *)
(* constant ReadById is the read by id, TRUE in the change as specified;   *)
(* NoReadById.cfg, in negative/, sets it FALSE. The read brings back a     *)
(* dropped tie. So work-triage's *A candidate left untriaged is not a      *)
(* candidate triage decided about* keeps its tie rule for a mention        *)
(* unchanged; the change's one exception to that requirement lets the      *)
(* mentions source's watermark pass an untriaged candidate. Listing,       *)
(* margins, runs and crashes are in `directed-interaction`'s model,        *)
(* Mentions.tla, which this change does not alter.                         *)
(***************************************************************************)
EXTENDS Naturals, FiniteSets

CONSTANTS Cap, ReadById

Mentions == {"a", "b", "c"}
Stamp == [m \in Mentions |-> IF m = "c" THEN 2 ELSE 1]

ASSUME Cap \in 1..3

VARIABLES wm, handed, triaged, dropped
vars == <<wm, handed, triaged, dropped>>

Init == wm = 0 /\ handed = {} /\ triaged = {} /\ dropped = {}


(* One cycle: list the candidates at or after the watermark that are neither
   triaged nor dropped, and, with ReadById, every mention handed on and not
   yet triaged; triage the Cap oldest; drop each one left that ties one taken;
   and move the watermark past every stamp, since neither a mention's
   candidate left untriaged nor a dropped one holds the mentions source's
   watermark back; only the read by id lists either again. *)
Cycle ==
    LET listed == ({m \in Mentions : Stamp[m] >= wm} \ (triaged \cup dropped))
                  \cup (IF ReadById THEN handed \ triaged ELSE {})
    IN /\ listed # {}
       /\ \E taken \in SUBSET listed :
            /\ Cardinality(taken) = IF Cardinality(listed) < Cap THEN Cardinality(listed) ELSE Cap
            /\ \A t \in taken, l \in listed \ taken : Stamp[t] <= Stamp[l]
            /\ LET left == listed \ taken
                   tied == {m \in left : \E t \in taken : Stamp[t] = Stamp[m]}
               IN /\ handed' = handed \cup listed
                  /\ triaged' = triaged \cup taken
                  /\ dropped' = dropped \cup tied
                  /\ wm' = 3

Next == Cycle \/ UNCHANGED vars

Spec == Init /\ [][Next]_vars /\ WF_vars(Cycle)

TypeOK == handed \subseteq Mentions /\ triaged \subseteq Mentions
          /\ dropped \subseteq Mentions /\ wm \in 0..3

\* Every mention asking for work is triaged in the end, so none is lost.
EveryMentionTriaged == <>(triaged = Mentions)
=============================================================================

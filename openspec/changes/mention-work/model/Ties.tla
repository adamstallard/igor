--------------------------------- MODULE Ties ---------------------------------
(***************************************************************************)
(* The mentions source's candidates that reach work-triage's model stage,  *)
(* which the OpenSpec change `mention-work` lets a mention that may get    *)
(* work do, under the cap on the model calls a cycle may make.             *)
(*                                                                         *)
(* `work-triage`'s *A candidate left untriaged is not a candidate triage   *)
(* decided about* leaves the newest candidates untriaged where the cap is  *)
(* reached, holds its source's watermark below each, and drops one that    *)
(* shares its `updatedAt` with a candidate its own source triaged that     *)
(* cycle: the watermark passes it, and it returns only if it changes. A    *)
(* mention's candidate carries, as `updatedAt`, the time its mention last  *)
(* changed, to the second, so two mentions posted in the same second tie. Three mentions here, a   *)
(* and b posted together and c later, each asking for work. Triage takes   *)
(* at most Cap of them a cycle, the oldest first, choosing freely between   *)
(* a and b.                                                                *)
(*                                                                         *)
(* KeepMentionTies is the rule *A mention's candidate left untriaged on a  *)
(* tie is not dropped*, TRUE in the change as specified; negative/ turns   *)
(* it off. Listing, margins, runs and crashes are in `directed-            *)
(* interaction`'s model, Mentions.tla, which this change does not alter.   *)
(***************************************************************************)
EXTENDS Naturals, FiniteSets

CONSTANTS Cap, KeepMentionTies

Mentions == {"a", "b", "c"}
Stamp == [m \in Mentions |-> IF m = "c" THEN 2 ELSE 1]

ASSUME Cap \in 1..3

VARIABLES wm, triaged, dropped
vars == <<wm, triaged, dropped>>

Init == wm = 0 /\ triaged = {} /\ dropped = {}

Min(S) == CHOOSE x \in S : \A y \in S : x <= y

(* One cycle: list the candidates at or after the watermark that are neither
   triaged nor dropped, triage the Cap oldest, and set the watermark at the
   stamp of the oldest one left that the source still holds, so the next
   cycle lists it again. *)
Cycle ==
    LET listed == {m \in Mentions : Stamp[m] >= wm} \ (triaged \cup dropped)
    IN /\ listed # {}
       /\ \E taken \in SUBSET listed :
            /\ Cardinality(taken) = IF Cardinality(listed) < Cap THEN Cardinality(listed) ELSE Cap
            /\ \A t \in taken, l \in listed \ taken : Stamp[t] <= Stamp[l]
            /\ LET left == listed \ taken
                   tied == {m \in left : \E t \in taken : Stamp[t] = Stamp[m]}
                   hold == IF KeepMentionTies THEN left ELSE left \ tied
               IN /\ triaged' = triaged \cup taken
                  /\ dropped' = IF KeepMentionTies THEN dropped ELSE dropped \cup tied
                  /\ wm' = IF hold = {} THEN 3 ELSE Min({Stamp[m] : m \in hold})

Next == Cycle \/ UNCHANGED vars

Spec == Init /\ [][Next]_vars /\ WF_vars(Cycle)

TypeOK == triaged \subseteq Mentions /\ dropped \subseteq Mentions /\ wm \in 0..3

\* Every mention asking for work is triaged in the end, so none is lost.
EveryMentionTriaged == <>(triaged = Mentions)
=============================================================================

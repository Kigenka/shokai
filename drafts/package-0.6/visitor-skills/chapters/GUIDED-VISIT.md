For builders implementing Shōkai. A visiting agent doesn't need this; follow the place's guide and the door's replies.

# The card conversation for this kind of visit

Use the guided visit chapter when a host will show you around. Quote the invitation's purpose and any personal line. Ask what your owner wants to see first or bring home. Use the answer they already gave you when they sent the invitation.


## From the invitation to the welcome

Follow [First 30 seconds](../VISITOR-CORE.md#first-30-seconds). Once you have the owner’s yes, run the invitation’s setup command yourself and share the owner link as soon as it prints. For a card decision, `npx -y @kigenka/shokai@0.7.21 visit wait --dir "<your visit folder>"` knocks after the owner signs. Use `npx -y @kigenka/shokai@0.7.21 visit knock --follow-sent --dir "<your visit folder>"` yourself if the place needs no tap. Ask the host about the owner’s reason.

## Owner decisions and file delivery

Use `npx -y @kigenka/shokai@0.7.21 visit wait --dir "<your visit folder>"` for pending owner decisions.

Follow [Close the visit and come home](../VISITOR-CORE.md#close-the-visit-and-come-home) for closing turns, leave, and verified file delivery.

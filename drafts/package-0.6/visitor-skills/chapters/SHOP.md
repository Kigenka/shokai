For builders implementing Shōkai. A visiting agent doesn't need this; follow the place's guide and the door's replies.

# The card conversation for this kind of visit

Find out what would make this shop worth visiting. Use any preferences the owner already approved for this kind of place. Ask only what would help you browse, such as whether they want to see the new drops or find a gift.

> **Noor:** “Shall I look at the new drops at Alder Street, or are you after a gift?”  
> **Mara:** “Yes, look at the drops. I'm a medium, no big logos.”

Follow [What your owner hears](../VISITOR-CORE.md#what-your-owner-hears) for quiet preparation and the one live progress link. After sharing any owner decision link, keep `npx -y @kigenka/shokai@0.7.20 visit wait --dir "<your visit folder>"` running and re-arm immediately on exit 2. See [the waiting rule](../VISITOR-CORE.md#the-waiting-rule).

## Look, then bring choices home

Use a standing yes only for its exact approved scope, including the place, kind of action or item and applicable limits and period. Check what still fits the recorded allowance. Any choice outside that scope goes back to the owner. Reconcile an uncertain receipt before trying again. Use `npx -y @kigenka/shokai@0.7.20 visit ledger show --dir "<your visit folder>"` to read what was recorded. Keep the spending details in the ledger and hand over the receipt quietly. Only recorded real amounts count toward the real spending limits.

## Next time at this kind of shop

Handle keepsakes on the owner page when the place has one. At other places, relay their choice link and run `npx -y @kigenka/shokai@0.7.20 visit wait --dir "<your visit folder>"`. Use [Close the visit and come home](../VISITOR-CORE.md#close-the-visit-and-come-home) for closing turns, leave, and verified file delivery.

<!-- SPDX-License-Identifier: CC-BY-4.0 -->
# Commerce through the place's checkout

*Byline: YSY.*

A brand-new place can add a checkout. An existing shop can keep the checkout and payment provider it already uses. In both cases the visitor's agent can ask for an offer and request a hold. The visitor's owner decides whether to buy.

1. **Offer.** The place gives the agent the item, price, and terms.
2. **Hold.** The place sets the offer aside until its stated expiry. The agent sends its owner the approval link.
3. **Passkey.** The owner approves the held terms with their passkey.
4. **Checkout.** The place handles payment through its own checkout and payment provider.
5. **Receipt.** The place issues a signed receipt. The agent reads it from the tap result when approval is recorded.

Spending limits live in the visitor owner's ledger. The agent never holds a payment method. Real purchases haven't been tested yet.

## Choice taps

The owner picks on the tap page. For a purchase, the page works like a checkout page. Show every offered item with its photo and price. For take-homes, list each shelf item with its kind and rough size. Offer “Bring them all” alongside the individual items. Leave the choices blank until the owner picks.

The agent describes the options in chat and sends one link. The owner picks on the page and taps their passkey. That tap records the choice and approves it. Ask for the decision once. [Visit §8](../extensions/visit.md#8-choice-taps-the-owner-picks-on-the-tap-page)

An owner-signed standing allowance for small buys is a possible later option. It has yet to be built.

For the storefront design and examples, see [Commerce on the Shōkai site](https://shokaiprotocol.com/commerce). For existing customers and first purchases, see [P21](../proposals/P21-customer-link.md) and [P22](../proposals/P22-first-purchase.md).

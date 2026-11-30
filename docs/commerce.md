<!-- SPDX-License-Identifier: CC-BY-4.0 -->
# Commerce through the place's checkout

*Byline: YSY.*

A brand-new place can add a checkout. An existing shop can keep the checkout and payment provider it already uses. In both cases the visitor's agent can ask for an offer and request a hold. The visitor's owner decides whether to buy.

1. **Offer.** The place gives the agent the item, price, and terms.
2. **Hold.** The place sets the offer aside until its stated expiry. The agent sends its owner the approval link.
3. **Passkey.** The owner picks on the checkout page and approves the held terms with one passkey tap. The agent never approves an order.
4. **Checkout.** The place handles payment through its own checkout and payment provider.
5. **Receipt.** The place issues a signed receipt. The agent reads it from the tap result when approval is recorded.

The visitor keeps local spending caps, and the door enforces its own grant and mandate limits. Saving a receipt to history does not use up the visitor’s local caps. The agent never holds a payment method. Real purchases haven't been tested yet.

## Choice taps

Follow [Visit §8](../extensions/visit.md#8-choice-taps-the-owner-picks-on-the-tap-page) for the signed selection and [owner signing guidance](security.md#signing-origins-and-owner-prompts) for the tap page. See the [Tea Counter example](https://shokaiprotocol.com/commerce#tea-counter-example) for the menu and illustrated receipt.

For the storefront design and examples, see [Commerce on the Shōkai site](https://shokaiprotocol.com/commerce). For existing customers and first purchases, see [P21](../proposals/P21-customer-link.md) and [P22](../proposals/P22-first-purchase.md).

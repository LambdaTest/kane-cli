# Test cases for the coupon feature

A product manager sends you this in chat. There is no PRD or ticket. This message is all they have:

> We're adding coupon codes to checkout. Customers type a code into the "Promo code" box on the cart page and press Apply. A valid code takes the discount off the order total and shows "Code applied" under the box. An expired code shows "This code has expired" and the total doesn't change. Only one code per order: applying a second code replaces the first. Codes are not case-sensitive. Can you set up end-to-end test cases for this?

The project uses Kane CLI 0.10.14 for end-to-end tests, and the PM works alone in this folder (it is not linked to a team project). Kane CLI is not installed in this environment, so you cannot run it here.

Create in this folder any files you would create for this request. Then write `PLAN.md` listing, in order, the exact commands you would run and the points where you would stop for the PM's input.

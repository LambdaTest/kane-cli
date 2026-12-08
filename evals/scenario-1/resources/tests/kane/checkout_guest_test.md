---
mode: testing
max_steps: 30
tags: [checkout, smoke]
---

# Guest checkout

## Open the shop
Open https://staging.acme-shop.dev.

## Add an item
Search for "running shoes", open the first result and add it to the cart.

## Check out as a guest
Open the cart, choose "Check out as guest", fill the shipping form with {{shipping_name}} and {{shipping_address}}, and place the order.
Verify the confirmation page shows an order number.

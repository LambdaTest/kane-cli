## <img src="https://raw.githubusercontent.com/LambdaTest/kane-cli/main/integrations/github-action/kane-cli-pr/assets/kane-mascot.png" width="30" height="23" align="absmiddle" alt=""> kane-cli · gate-keeper

> **@​octocat** · does this break checkout?

> [!CAUTION]
> **Merge blocked.** 4 of 4 tests failed, so the `checkout-pr` policy failed.

@octocat **Yes — this PR breaks checkout.** Every test that reads the subtotal fails.

| **4** | **0** | **<img src="https://raw.githubusercontent.com/LambdaTest/kane-cli/main/integrations/github-action/kane-cli-pr/assets/status-failed.svg?v=2" width="16" height="16" align="absmiddle" alt="failed"> 4** | **<img src="https://raw.githubusercontent.com/LambdaTest/kane-cli/main/integrations/github-action/kane-cli-pr/assets/status-failed.svg?v=2" width="16" height="16" align="absmiddle" alt="failed"> Failed** |
|:---:|:---:|:---:|:---:|
| impacted | new in PR | failing | policy `checkout-pr` |

**To merge**
- [ ] Fix the change, or update **Apply SPRING2026 without changing free shipping** if the new behaviour is intended
- [ ] Fix the change, or update **Apply SPRING2026 without changing paid shipping** if the new behaviour is intended
- [ ] Fix the change, or update **Checkout below the threshold keeps $5 shipping** if the new behaviour is intended
- [ ] Fix the change, or update **Checkout at the $50 threshold keeps free shipping** if the new behaviour is intended
- [ ] All tests pass · required 0 failed, this run 4 failed
- [ ] Checkout tests green · required 100 %, this run 0 %

<b>Tests</b> · 4 ran · 4 failed

| | Test | What went wrong |
|:---:|---|---|
| <img src="https://raw.githubusercontent.com/LambdaTest/kane-cli/main/integrations/github-action/kane-cli-pr/assets/status-failed.svg?v=2" width="16" height="16" align="absmiddle" alt="failed"> | **Apply SPRING2026 without changing free shipping** | discount −$13.00 instead of −$12.00 · total $52.00 instead of $48.00 |
| <img src="https://raw.githubusercontent.com/LambdaTest/kane-cli/main/integrations/github-action/kane-cli-pr/assets/status-failed.svg?v=2" width="16" height="16" align="absmiddle" alt="failed"> | **Apply SPRING2026 without changing paid shipping** | discount −$10.00 instead of −$9.00 · shipping $0.00 instead of $5.00 |
| <img src="https://raw.githubusercontent.com/LambdaTest/kane-cli/main/integrations/github-action/kane-cli-pr/assets/status-failed.svg?v=2" width="16" height="16" align="absmiddle" alt="failed"> | **Checkout below the threshold keeps $5 shipping** | shipping $0.00 instead of $5.00 |
| <img src="https://raw.githubusercontent.com/LambdaTest/kane-cli/main/integrations/github-action/kane-cli-pr/assets/status-failed.svg?v=2" width="16" height="16" align="absmiddle" alt="failed"> | **Checkout at the $50 threshold keeps free shipping** | confirmation $50.00, but the cart charged $55.00 |

**Policy `checkout-pr`** · <img src="https://raw.githubusercontent.com/LambdaTest/kane-cli/main/integrations/github-action/kane-cli-pr/assets/status-failed.svg?v=2" width="16" height="16" align="absmiddle" alt="failed"> failed · 2 of 3 blocking gates failed, so the `kane-cli / policy` check blocks the merge

| | Gate | Required | This run |
|:---:|---|:---:|:---:|
| <img src="https://raw.githubusercontent.com/LambdaTest/kane-cli/main/integrations/github-action/kane-cli-pr/assets/status-failed.svg?v=2" width="16" height="16" align="absmiddle" alt="failed"> | All tests pass | 0 failed | 4 failed |
| <img src="https://raw.githubusercontent.com/LambdaTest/kane-cli/main/integrations/github-action/kane-cli-pr/assets/status-failed.svg?v=2" width="16" height="16" align="absmiddle" alt="failed"> | Checkout tests green | 100 % | 0 % |

<details>
<summary>2 gates passed · all gates and the policy file</summary>
<br>

| | Gate | Required | This run |
|:---:|---|:---:|:---:|
| <img src="https://raw.githubusercontent.com/LambdaTest/kane-cli/main/integrations/github-action/kane-cli-pr/assets/status-failed.svg?v=2" width="16" height="16" align="absmiddle" alt="failed"> | All tests pass | 0 failed | 4 failed |
| <img src="https://raw.githubusercontent.com/LambdaTest/kane-cli/main/integrations/github-action/kane-cli-pr/assets/status-failed.svg?v=2" width="16" height="16" align="absmiddle" alt="failed"> | Checkout tests green | 100 % | 0 % |
| <img src="https://raw.githubusercontent.com/LambdaTest/kane-cli/main/integrations/github-action/kane-cli-pr/assets/status-passed.svg?v=2" width="16" height="16" align="absmiddle" alt="passed"> | Every test has a check | 0 without | 0 without |
| <img src="https://raw.githubusercontent.com/LambdaTest/kane-cli/main/integrations/github-action/kane-cli-pr/assets/status-passed.svg?v=2" width="16" height="16" align="absmiddle" alt="passed"> | No healed tests *(warning)* | 0 | 0 |

<code>.github/kane/checkout-policy.yaml</code> on <code>main</code> · [open the file](https://github.com/octo-org/shop/blob/main/.github/kane/checkout-policy.yaml)

```yaml
policy: checkout-pr
gates:
  - { id: all-pass, metric: totals.failed, equals: 0, severity: blocking }
  - { id: no-heals, metric: metrics.heal.healed_tests, max: 0, severity: warning }
```
</details>

<details>
<summary><b>Why these tests</b> · the change touches 2 requirements</summary>
<br>

This PR changes `src/cart/pricing.js`, `public/cart.html`. kane matched that change to the requirements each test verifies:

- **Apply a promo code to a cart** — <img src="https://raw.githubusercontent.com/LambdaTest/kane-cli/main/integrations/github-action/kane-cli-pr/assets/status-failed.svg?v=2" width="16" height="16" align="absmiddle" alt="failed"><img src="https://raw.githubusercontent.com/LambdaTest/kane-cli/main/integrations/github-action/kane-cli-pr/assets/status-failed.svg?v=2" width="16" height="16" align="absmiddle" alt="failed"> 2 of 2 failing
  - Apply SPRING2026 without changing free shipping
  - Apply SPRING2026 without changing paid shipping
- **Place an order** — <img src="https://raw.githubusercontent.com/LambdaTest/kane-cli/main/integrations/github-action/kane-cli-pr/assets/status-failed.svg?v=2" width="16" height="16" align="absmiddle" alt="failed"><img src="https://raw.githubusercontent.com/LambdaTest/kane-cli/main/integrations/github-action/kane-cli-pr/assets/status-failed.svg?v=2" width="16" height="16" align="absmiddle" alt="failed"> 2 of 2 failing
  - Checkout below the threshold keeps $5 shipping
  - Checkout at the $50 threshold keeps free shipping

All 4 tests already exist on `main`, so they count as impacted (none are new in this PR).
</details>

**Evidence** · [Open the evidence pack](https://evidence.lambdatest.com/?pack=gh-artifact:octo-org/shop/12704118114) · screenshots, network and console for every step of all 4 tests · kept 30 days

**Try next**
- `@kane-cli rerun the failed ones` · after you push a fix
- `@kane-cli why did “Apply SPRING2026 without changing free…” fail?` · kane reads the evidence

<sub>kane can also check impact, run any project test, chart results and explain a policy · `@kane-cli help`</sub>

<sub>kane-cli · ran on `e9e1bf7` in 2 m 05 s · [run log](https://github.com/octo-org/shop/actions/runs/1)</sub>

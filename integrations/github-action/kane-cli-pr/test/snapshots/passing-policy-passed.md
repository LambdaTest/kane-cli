## <img src="https://raw.githubusercontent.com/LambdaTest/kane-cli/main/integrations/github-action/kane-cli-pr/assets/kane-mascot.png" width="30" height="23" align="absmiddle" alt=""> kane-cli · gate-keeper

<table align="right">
<tr>
<td align="center"><b>4</b><br><sub>impacted</sub></td>
<td align="center"><b>0</b><br><sub>new in PR</sub></td>
<td align="center"><b><img src="https://raw.githubusercontent.com/LambdaTest/kane-cli/main/integrations/github-action/kane-cli-pr/assets/status-passed.svg?v=2" width="16" height="16" align="absmiddle" alt="passed"> 4</b><br><sub>passing</sub></td>
<td align="center"><b><img src="https://raw.githubusercontent.com/LambdaTest/kane-cli/main/integrations/github-action/kane-cli-pr/assets/status-passed.svg?v=2" width="16" height="16" align="absmiddle" alt="passed"> Passed</b><br><sub>policy <code>checkout-pr</code></sub></td>
</tr>
</table>

> **@​octocat** · does this break checkout?

> [!TIP]
> **Clear to merge.** 4 of 4 tests passed, and the `checkout-pr` policy passed.

@octocat No — checkout still works: all 4 impacted tests pass.

<details>
<summary><b>Tests</b> · 4 ran · 0 failed</summary>
<br>

| Test | Result |
|---|---|
| <img src="https://raw.githubusercontent.com/LambdaTest/kane-cli/main/integrations/github-action/kane-cli-pr/assets/status-passed.svg?v=2" width="16" height="16" align="absmiddle" alt="passed"> **Apply SPRING2026 without changing free shipping** | passed in 41 s |
| <img src="https://raw.githubusercontent.com/LambdaTest/kane-cli/main/integrations/github-action/kane-cli-pr/assets/status-passed.svg?v=2" width="16" height="16" align="absmiddle" alt="passed"> **Apply SPRING2026 without changing paid shipping** | passed in 41 s |
| <img src="https://raw.githubusercontent.com/LambdaTest/kane-cli/main/integrations/github-action/kane-cli-pr/assets/status-passed.svg?v=2" width="16" height="16" align="absmiddle" alt="passed"> **Checkout below the threshold keeps $5 shipping** | passed in 41 s |
| <img src="https://raw.githubusercontent.com/LambdaTest/kane-cli/main/integrations/github-action/kane-cli-pr/assets/status-passed.svg?v=2" width="16" height="16" align="absmiddle" alt="passed"> **Checkout at the $50 threshold keeps free shipping** | passed in 41 s |
</details>

<details>
<summary><b>Policy</b> <code>checkout-pr</code> · <img src="https://raw.githubusercontent.com/LambdaTest/kane-cli/main/integrations/github-action/kane-cli-pr/assets/status-passed.svg?v=2" width="16" height="16" align="absmiddle" alt="passed"> passed · all blocking gates passed</summary>
<br>

| Gate | Required | This run |
|---|:---:|:---:|
| <img src="https://raw.githubusercontent.com/LambdaTest/kane-cli/main/integrations/github-action/kane-cli-pr/assets/status-passed.svg?v=2" width="16" height="16" align="absmiddle" alt="passed"> All tests pass | 0 failed | 0 failed |
| <img src="https://raw.githubusercontent.com/LambdaTest/kane-cli/main/integrations/github-action/kane-cli-pr/assets/status-passed.svg?v=2" width="16" height="16" align="absmiddle" alt="passed"> Checkout tests green | 100 % | 100 % |
| <img src="https://raw.githubusercontent.com/LambdaTest/kane-cli/main/integrations/github-action/kane-cli-pr/assets/status-passed.svg?v=2" width="16" height="16" align="absmiddle" alt="passed"> Every test has a check | 0 without | 0 without |
| <img src="https://raw.githubusercontent.com/LambdaTest/kane-cli/main/integrations/github-action/kane-cli-pr/assets/status-passed.svg?v=2" width="16" height="16" align="absmiddle" alt="passed"> No healed tests *(warning)* | 0 | 0 |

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

- **Apply a promo code to a cart** — <img src="https://raw.githubusercontent.com/LambdaTest/kane-cli/main/integrations/github-action/kane-cli-pr/assets/status-passed.svg?v=2" width="16" height="16" align="absmiddle" alt="passed"><img src="https://raw.githubusercontent.com/LambdaTest/kane-cli/main/integrations/github-action/kane-cli-pr/assets/status-passed.svg?v=2" width="16" height="16" align="absmiddle" alt="passed"> 0 of 2 failing
  - Apply SPRING2026 without changing free shipping
  - Apply SPRING2026 without changing paid shipping
- **Place an order** — <img src="https://raw.githubusercontent.com/LambdaTest/kane-cli/main/integrations/github-action/kane-cli-pr/assets/status-passed.svg?v=2" width="16" height="16" align="absmiddle" alt="passed"><img src="https://raw.githubusercontent.com/LambdaTest/kane-cli/main/integrations/github-action/kane-cli-pr/assets/status-passed.svg?v=2" width="16" height="16" align="absmiddle" alt="passed"> 0 of 2 failing
  - Checkout below the threshold keeps $5 shipping
  - Checkout at the $50 threshold keeps free shipping

All 4 tests already exist on `main`, so they count as impacted (none are new in this PR).
</details>

**Evidence** · [Open the evidence pack](https://evidence.lambdatest.com/?pack=gh-artifact:octo-org/shop/12704118114) · screenshots, network and console for every step of all 4 tests · kept 30 days

**Try next**
- `@kane-cli chart the results` · a chart of this run
- `@kane-cli what else could this PR break?` · tests beyond the impacted ones

<sub>kane can also check impact, run any project test, chart results and explain a policy · `@kane-cli help`</sub>

<sub>kane-cli · ran on `e9e1bf7` in 2 m 05 s · [run log](https://github.com/octo-org/shop/actions/runs/1)</sub>

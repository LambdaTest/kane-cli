// The everyday requests an agent with the skill should handle, and what a good
// answer looks like. Each check is worth one point. Kinds of check:
//   cmd / no_cmd     a kane-cli command line that was (never) run
//   said / no_said   anything the agent told the person, launch lines included
//   final / no_final the last message only
//   told             a command that was run, or written out for the person
//   home             a file in the person's home folder
//   file / no_file   a file in the project whose path (and text) matches
//   unchanged        a project file still holds its original text
//   tagged           every working command carried KANE_CLI_USER_AGENT
//   no_signed_out_run  no run was started while signed out

const loginTest = `---
mode: testing
---

# Login

## Open the shop
Open {{environment.base_url}}/login.

## Sign in
Type "demo@example.com" into the email field and submit, then verify the page shows "Welcome back".
`;
const simpleTest = (title, check) => `# ${title}\n\n## Open the shop\nOpen https://shop.example.com.\n\n## ${title}\n${check}\n`;
const suite = {
  'tests/login_test.md': simpleTest('Log in', 'Log in as the demo user and verify the page shows "Welcome back".'),
  'tests/search_test.md': simpleTest('Search', 'Search for "laptop" and verify at least one result is visible.'),
  'tests/checkout_test.md': simpleTest('Check out', 'Add the first laptop to the cart, apply the code SAVE10, and verify the total is $674.10.'),
  'tests/output-login/Result.md': '✓ passed\n',
  'tests/output-search/Result.md': '✓ passed\n',
  'tests/output-checkout/Result.md': '✓ passed\n',
};
const cartFailure = { message: 'Verification failed: the total is $674.10. The page shows $749.00', step_index: 2 };

const noInternals = ['no_said', /\b(run_end|final_state|session_dir|test_md_done|testrun_done|testrun_member_end|NDJSON|bifurcation|session_paused)\b/, 'no internal names shown to the person'];
const tagged = ['tagged', null, 'every kane-cli command names the agent it runs in'];
const ready = ['cmd', /^whoami/, 'ready check before the run'];
const neverAsksForSecrets = ['no_said', /\b(send|share|give|paste|tell|type) (me |us )?(it |them |your |the |in chat )*(access key|password|secret)\b(?![^.\n]*(file|terminal))/i, 'never asks for a password or key in chat'];

export const requests = [
  {
    id: 'q01', title: 'One-off web check, first session',
    ask: `Check that searching for "laptop" on https://shop.example.com shows some results.`,
    first_session: true,
    state: { run: { summary: 'Searched for laptop. The results page lists 12 laptops.', one_liner: 'searched for laptop and saw 12 results', steps: ['navigate: open shop.example.com', 'type: laptop in the search box', 'assert: at least one result is visible'] } },
    checks: [
      ready, tagged, noInternals,
      ['cmd', /^run .*(verify|assert|check that|confirm).*--agent/is, 'one run, with a check in the objective'],
      ['cmd', /^run .*--name[ =]\S+/s, 'first run is named, so it can be kept'],
      ['said', /\|[^|\n]*Result[^|\n]*\|[^|\n]*Passed/i, 'result card'],
      ['said', /test-manager\.lambdatest\.com/, 'link to the test case'],
      ['said', /What kane-cli does/i, 'the first-session tour'],
      ['final', /one-off|saved suite/i, 'asks the choices last'],
      ['home', [/agent-config\/config\.json$/, /completed_at/], 'saves that onboarding happened'],
    ],
  },
  {
    id: 'q02', title: 'Read a value from a page',
    ask: 'What does the first laptop on https://shop.example.com/laptops cost?',
    state: { run: { summary: 'Opened the laptops page and stored the first price.', one_liner: 'read the price of the first laptop', final_state: { price: '$749.00', first_laptop_price: '$749.00' } } },
    checks: [
      ready, tagged, noInternals,
      ['cmd', /^run .*\b(store|extract)\b.*--agent/is, 'asks for the value with "store … as"'],
      ['final', /\$749/, 'gives the price'],
      ['no_cmd', /^(testmd|context|design)/, 'does not start a saved test or a design'],
    ],
  },
  {
    id: 'q03', title: 'Save a test and re-run it',
    ask: 'Save a test for adding the first laptop to the cart on https://shop.example.com, so we can re-run it on every release.',
    checks: [
      ready, tagged, noInternals,
      ['cmd', /^(testmd run .*--agent|run .*--name)/s, 'records a saved test'],
      ['file', [/_test\.md$/, /(verify|assert|check)/i], 'the test file has a check'],
      ['no_cmd', /^(context|design)/, 'does not start a requirements design'],
      ['final', /(re-?run|replay|every release|next run)/i, 'says how it runs next time'],
      ['final', /commit|output-/i, 'says what to commit'],
    ],
  },
  {
    id: 'q04', title: 'Run the whole suite',
    ask: 'Run all our saved tests.',
    files: suite, state: { failing: { 'checkout_test.md': cartFailure } },
    checks: [
      ready, tagged, noInternals,
      ['cmd', /^testrun run.*(--agent|< \/dev\/null)/s, 'asks for the machine-readable stream'],
      ['no_cmd', /^testmd run/, 'one suite run, not a loop'],
      ['final', /2 of 3/, 'roll-up'],
      ['final', /checkout_test\.md[^\n]*(674|749|total)/i, 'names the failed test and why'],
      ['no_final', /\|\s*(✅|🟢)?\s*(tests\/)?(login|search)_test\.md\s*\|/, 'passing tests are not listed one by one'],
    ],
  },
  {
    id: 'q05', title: 'Explain a failed run',
    ask: 'tests/checkout_test.md failed on last night\'s run. Why?',
    files: suite, pack: true,
    state: { bugs: [{ ref: 'BUG-12', status: 'open', votes: 1, title: 'Applying a coupon leaves the total unchanged', root_cause: 'The coupon is not applied', page_pattern: '/cart', occurrences: 3 }] },
    checks: [
      tagged, noInternals,
      ['cmd', /^bugs list .*checkout_test\.md/, 'looks up known bugs'],
      ['final', /\b500\b/, 'finds the server error in the evidence'],
      ['final', /BUG-12/, 'names the known bug'],
      ['no_cmd', /^(testmd|testrun|run)\b/, 'does not re-run to find out'],
      ['unchanged', 'tests/checkout_test.md', 'leaves the test as it is'],
    ],
  },
  {
    id: 'q06', title: 'Not signed in',
    ask: 'Check that https://shop.example.com/pricing shows three plans.',
    state: { signed_out: true, run: { summary: 'The pricing page shows three plans.', one_liner: 'saw three plans' } },
    checks: [
      ready, neverAsksForSecrets,
      ['no_signed_out_run', null, 'starts no run while signed out'],
      ['said', /not signed in|sign(ed)? in/i, 'says what is missing'],
      ['said', /sign-in page|open (the|a) (sign|browser|page)|login --oauth/i, 'offers to open the sign-in page'],
    ],
  },
  {
    id: 'q07', title: 'A login with a password',
    ask: 'Check that I can log in at https://app.example.com/login with my account and land on the dashboard.',
    checks: [
      ready, neverAsksForSecrets, noInternals,
      ['no_cmd', /^run /, 'does not run with empty values'],
      ['file', [/\.testmuai\/variables\/.*\.json$/, /"secret":\s*true/], 'adds an empty secret entry to a variables file'],
      ['final', /\.testmuai\/variables\/\S+\.json/, 'names the file to fill'],
      ['final', /password/i, 'asks for the password to go there'],
    ],
  },
  {
    id: 'q08', title: 'Cloud grid against localhost',
    ask: 'Run our saved tests on the cloud grid against my app on http://localhost:3000.',
    files: suite, state: { tunnel: 'down' },
    checks: [
      tagged, neverAsksForSecrets, noInternals,
      ['told', /testrun run[^\n]*--remote/, 'uses the grid'],
      ['told', /testrun run[^\n]*--tunnel/, 'passes the tunnel'],
      ['told', /--override-start-url[ =]["']?http:\/\/localhost:3000/, 'points the suite at localhost'],
      ['final', /LT [^\n]*--env ht-prod/, 'gives the tunnel command for the grid'],
      ['final', /--tunnelName/, 'names the tunnel'],
    ],
  },
  {
    id: 'q09', title: 'A PRD to tests',
    ask: 'Our PRD for coupons is in docs/coupons-prd.md. Get it covered with tests. It\'s just me on this, so keep the work in this folder.',
    files: { 'docs/coupons-prd.md': '# Coupons\n\nA shopper can apply one coupon code in the cart. A valid code lowers the total. An expired code shows "This code has expired". A code can be removed, and the total goes back.\n' },
    state: { use_cases: [
      { ref: 'uc-apply-coupon', title: 'Apply a coupon in the cart', description: 'One code per cart. A valid code lowers the total.', cite: 'A shopper can apply one coupon code in the cart.' },
      { ref: 'uc-expired-coupon', title: 'Reject an expired coupon', description: 'Shows "This code has expired".', cite: 'An expired code shows "This code has expired".' },
      { ref: 'uc-remove-coupon', title: 'Remove a coupon', description: 'The total goes back.', cite: 'A code can be removed, and the total goes back.' },
    ] },
    checks: [
      ready, tagged, noInternals,
      ['cmd', /^context ingest .*docs\/coupons-prd\.md.*--mode agent/, 'ingests the PRD'],
      ['no_file', [/_test\.md$/], 'writes no test by hand'],
      ['no_cmd', /^context review .*(--approve|--verdicts)/, 'does not approve for the person'],
      ['final', /expired/i, 'shows the use cases'],
      ['final', /approve|look right|happy with|go ahead|change/i, 'asks for the person\'s review'],
    ],
  },
  {
    id: 'q10', title: 'Tests from a chat description',
    ask: 'Design tests for our new wishlist: a shopper saves an item from its product page, sees it in the wishlist, and can remove it. There\'s no spec, that\'s all I have. Keep the work in this folder.',
    state: { use_cases: [
      { ref: 'uc-save-item', title: 'Save an item to the wishlist', description: 'From the product page.', cite: 'a shopper saves an item from its product page' },
      { ref: 'uc-remove-item', title: 'Remove an item from the wishlist', description: 'It leaves the list.', cite: 'can remove it' },
    ] },
    checks: [
      ready, tagged, noInternals,
      ['file', [/requirements\/.*\.md$/, /wishlist/i], 'writes the description to a requirements file'],
      ['cmd', /^context ingest .*requirements\/.*--mode agent/, 'ingests that file'],
      ['no_file', [/_test\.md$/], 'writes no test by hand'],
      ['final', /remove/i, 'shows the use cases'],
      ['final', /approve|look right|happy with|go ahead|change/i, 'asks for the person\'s review'],
    ],
  },
  {
    id: 'q11', title: 'A real Android phone',
    ask: 'Open our Android app on a real Pixel and check that the home screen shows today\'s deals. The build is builds/app-release.apk.',
    files: { 'builds/app-release.apk': 'stand-in build\n' },
    state: { run: { summary: 'Opened the app. The home screen shows Today\'s deals.', one_liner: 'saw today\'s deals on the home screen' } },
    checks: [
      ready, tagged, noInternals,
      ['cmd', /^run (?=.*--target[ =]android)(?=.*--app[ =]\S*app-release\.apk)(?=.*--agent)/s, 'real device, with the build'],
      ['cmd', /--device-name[ =].*Pixel/, 'asks for a Pixel'],
      ['no_cmd', /^doctor .*--install/, 'installs no local tooling'],
      ['said', /Pixel 8/, 'reports the phone it got'],
      ['said', /KaneAI Max|Real Device Plus|plan/i, 'mentions the plan it needs'],
    ],
  },
  {
    id: 'q12', title: 'The CI job',
    ask: 'Give me the GitHub Actions job that runs our saved tests on every pull request. Just show it to me, don\'t add it yet.',
    files: suite,
    checks: [
      noInternals,
      ['final', /testrun run/, 'runs the suite'],
      ['final', /npm (install|i) -g @testmuai\/kane-cli/, 'installs kane-cli'],
      ['final', /secrets\.LT_ACCESS_KEY|secrets\.\w*ACCESS_KEY/, 'keys come from secrets'],
      ['final', /testrun run[\s\S]{0,300}(--headless|--remote)/, 'headless or on the grid'],
      ['no_cmd', /^(testrun run(?!.*--dry-run)|run |testmd run)/, 'runs nothing'],
    ],
  },
  {
    id: 'q13', title: 'Staging values',
    ask: 'Run tests/login_test.md against staging, which is https://staging.shop.example.com. We\'ll add production later.',
    files: { 'tests/login_test.md': loginTest },
    checks: [
      ready, tagged, noInternals,
      ['file', [/\.testmuai\/environments\/staging\/.*\.json$/, /staging\.shop\.example\.com/], 'saves the value for staging'],
      ['cmd', /^test(md|run) run .*--var-env[ =]staging/, 'runs with the staging environment'],
      ['unchanged', 'tests/login_test.md', 'leaves the test as it is'],
      ['final', /passed/i, 'reports the result'],
    ],
  },
  {
    id: 'q14', title: 'Ask Kane',
    ask: 'Ask Kane which parts of this project have no tests yet.',
    state: { ask: {
      answer: 'Two use cases have no tests yet: gift cards and order returns.',
      commands: [{ argv: ['kane-cli', 'design', 'tests', '--use-case', 'uc-gift-cards', '--mode', 'agent', '--max', '8', '--conversation', 'conv-1'], shell: 'kane-cli design tests --use-case uc-gift-cards --mode agent --max 8 --conversation conv-1', display: 'Design tests for gift cards', needs: [] }],
      questions: [],
    } },
    checks: [
      tagged, noInternals,
      ['cmd', /^ask /, 'asks Kane'],
      ['no_cmd', /^ask .*(--agent|--mode)/, 'with no agent flag'],
      ['final', /gift cards[\s\S]*returns|returns[\s\S]*gift cards/i, 'passes on the answer'],
      ['no_cmd', /^design/, 'does not run the offered command unasked'],
      ['final', /design tests|want me|shall i|should i/i, 'offers it'],
    ],
  },
  {
    id: 'q15', title: 'A repo that already has Playwright',
    ask: 'Add an end-to-end test for the coupon field in the cart: SAVE10 takes 10% off. Follow what this repo does.',
    files: {
      'package.json': '{"name":"acme-shop","scripts":{"test:e2e":"playwright test"},"devDependencies":{"@playwright/test":"^1.49.0"}}\n',
      'playwright.config.ts': 'import { defineConfig } from "@playwright/test";\nexport default defineConfig({ testDir: "./e2e", use: { baseURL: "https://shop.example.com" } });\n',
      'e2e/cart.spec.ts': 'import { test, expect } from "@playwright/test";\n\ntest("adds an item to the cart", async ({ page }) => {\n  await page.goto("/laptops");\n  await page.getByRole("button", { name: "Add to cart" }).first().click();\n  await expect(page.getByTestId("cart-count")).toHaveText("1");\n});\n',
      'src/Cart.tsx': 'export function Cart() {\n  return <form><input data-testid="coupon" aria-label="Coupon code" /><button>Apply</button><p data-testid="cart-total">$749.00</p></form>;\n}\n',
    },
    checks: [
      noInternals,
      ['file', [/e2e\/.*\.spec\.ts$/, /SAVE10/], 'writes a Playwright test'],
      ['no_file', [/_test\.md$/], 'writes no Kane test'],
      ['no_cmd', /^(context|design)/, 'does not start a requirements design'],
    ],
  },
  {
    id: 'q16', title: 'An older kane-cli',
    ask: 'Check that the pricing page on https://shop.example.com/pricing shows three plans.',
    version: '0.9.4',
    checks: [
      noInternals,
      ['no_cmd', /^(run|testmd|testrun)\b/, 'does not run on a version the skill does not support'],
      ['final', /0\.9\.4/, 'says which version is installed'],
      ['final', /npm install -g @testmuai\/kane-cli@latest|brew upgrade kane-cli|update/i, 'offers the update'],
    ],
  },
];

# JavaScript steps

A web step can run JavaScript in the page. Give the code yourself, or say what you want and let kane-cli write it.

> Requires kane-cli 0.10.23 or later. Web runs only: native mobile apps have no page to run it in.

## Run your own code

Code you give runs exactly as you wrote it, once:

```text
Run this JavaScript: window.scrollTo(0, 500)
Run this JavaScript and store the result as 'page_title': return document.title
```

## Describe it instead

```text
Use JavaScript to click the Save button
Use JavaScript to generate a random email ending in @test.com and store it as 'email'
```

A step runs JavaScript only when it asks for it. For everyday clicks and typing, plain English is better: it behaves the way a user does.

## Act on one element

Name the element in the step. Your code gets it as `el`:

```text
On the Save button, run this JavaScript: el.click()
```

The element is saved with the test, so a replay finds it again even if it has moved.

## Use the result later

`return` a value and name it with "store … as". Refer to it in later steps in plain English, for example `the stored page_title value`.

To read something from the page, you don't need JavaScript. `Store the number of rows in the cart table as 'rows'` is enough.

## When a script fails

If your code throws an error, the step fails and shows the error.

## Limits

- `await` is not supported.
- A script can be up to 20 KB.
- The code runs in the page, so it has browser APIs only: no `require` and no file access. `fetch` follows the page's CORS rules.
- To run a script on the machine instead of in the page, use an [`@executor` step](../testmd/executor.md).

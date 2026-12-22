import { test } from "node:test";
import assert from "node:assert/strict";
import { extractMention } from "../src/mention.mjs";

test("a line-leading mention returns the words after it", () => {
  assert.equal(extractMention("@KaneAI why would this break checkout?"), "why would this break checkout?");
  assert.equal(extractMention("thanks!\n  @KANEAI go ahead\nwith the checkout policy"), "go ahead\nwith the checkout policy");
});

test("a : or , right after the mention is dropped", () => {
  assert.equal(extractMention("@KaneAI: help"), "help");
  assert.equal(extractMention("@KaneAI, check impact"), "check impact");
  assert.equal(extractMention("@KaneAI"), "");
});

test("a longer name is not the mention", () => {
  assert.equal(extractMention("@KaneAIx help"), null);
  assert.equal(extractMention("@KaneAI-bot help"), null);
  assert.equal(extractMention("@KaneAI_x help"), null);
});

test("fenced code and quoted lines are skipped", () => {
  assert.equal(extractMention("```\n@KaneAI help\n```"), null);
  assert.equal(extractMention("~~~md\n@KaneAI help\n~~~\n@KaneAI check"), "check");
  assert.equal(extractMention("> @KaneAI help"), null);
});

test("a mid-line mention is not a request", () => {
  assert.equal(extractMention("ask @KaneAI to check this"), null);
});

test("the mention word can be changed", () => {
  assert.equal(extractMention("@kane help", "@kane"), "help");
  assert.equal(extractMention("@kane.cli help"), null);
});

test("a repo picks @KaneAI (default) or @kane-cli; any case; anything else is the default", async () => {
  const { mentionOf, unknownMention, asMention } = await import("../src/mention.mjs");
  assert.equal(mentionOf({}), "@KaneAI");
  assert.equal(mentionOf({ KANE_MENTION: "@kaneai" }), "@KaneAI");
  assert.equal(mentionOf({ KANE_MENTION: " @KANE-CLI " }), "@kane-cli");
  assert.equal(mentionOf({ KANE_MENTION: "@kane" }), "@KaneAI");
  assert.equal(unknownMention({ KANE_MENTION: "@kane" }), true);
  assert.equal(unknownMention({ KANE_MENTION: "@KaneAI" }), false);
  assert.equal(unknownMention({}), false);
  assert.equal(asMention("Try `@kane-cli go ahead` or @KANEAI help; not @kane-client or me@kane-cli.dev", "@KaneAI"), "Try `@KaneAI go ahead` or @KaneAI help; not @kane-client or me@kane-cli.dev");
  assert.equal(asMention("Try `@KaneAI go ahead`", "@kane-cli"), "Try `@kane-cli go ahead`");
});

test("by default kane answers @KaneAI and not @kane-cli", () => {
  assert.equal(extractMention("@KaneAI help"), "help");
  assert.equal(extractMention("@kane-cli help"), null);
});

test("with @KaneAI, @kane-cli is not a request", () => {
  assert.equal(extractMention("@KaneAI help", "@KaneAI"), "help");
  assert.equal(extractMention("@kane-cli help", "@KaneAI"), null);
});

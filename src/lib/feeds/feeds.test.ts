import assert from "node:assert/strict";
import { test } from "node:test";
import { seal, unseal } from "../secret-box";
import { bestGroup, keywordsOf, similarity } from "./group";
import { decodeEntities, htmlToText, parseFeed } from "./parse";

test("reads an RSS 2.0 feed", () => {
  const feed = parseFeed(`<?xml version="1.0"?>
    <rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/"><channel>
      <title>World &amp; Region</title><link>https://example.com/</link>
      <item>
        <title><![CDATA[Ceasefire talks resume in Doha]]></title>
        <link>https://example.com/a?x=1&amp;y=2</link>
        <guid isPermaLink="false">abc-1</guid>
        <description>&lt;p&gt;Talks &amp;amp; more&lt;/p&gt;</description>
        <pubDate>Sat, 28 Nov 2026 09:30:00 GMT</pubDate>
      </item>
      <item><title>No link, skipped</title></item>
    </channel></rss>`);
  assert.equal(feed.title, "World & Region");
  assert.equal(feed.items.length, 1);
  const [i] = feed.items;
  assert.equal(i.url, "https://example.com/a?x=1&y=2");
  assert.equal(i.guid, "abc-1");
  assert.equal(i.summary, "Talks & more");
  assert.equal(i.publishedAt?.toISOString(), "2026-11-28T09:30:00.000Z");
});

test("reads Atom and RDF feeds", () => {
  const atom = parseFeed(`<feed xmlns="http://www.w3.org/2005/Atom"><title>Atom</title>
    <link rel="self" href="https://ex.org/feed"/><link href="https://ex.org/"/>
    <entry><title type="html">Strike hits port</title><id>tag:1</id>
      <link rel="alternate" href="https://ex.org/1"/><updated>2026-11-27T10:00:00Z</updated>
      <summary>Short</summary></entry></feed>`);
  assert.equal(atom.siteUrl, "https://ex.org/");
  assert.equal(atom.items[0].url, "https://ex.org/1");
  assert.equal(atom.items[0].publishedAt?.toISOString(), "2026-11-27T10:00:00.000Z");

  const rdf = parseFeed(`<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns="http://purl.org/rss/1.0/" xmlns:dc="http://purl.org/dc/elements/1.1/">
    <channel><title>RDF</title><link>https://dw.example/</link></channel>
    <item><title>Item</title><link>https://dw.example/i</link><dc:date>2026-11-26T08:00:00Z</dc:date></item></rdf:RDF>`);
  assert.equal(rdf.items[0].url, "https://dw.example/i");
  assert.equal(rdf.items[0].publishedAt?.toISOString(), "2026-11-26T08:00:00.000Z");
});

test("rejects pages that aren't feeds", () => {
  assert.throws(() => parseFeed("<html><body>Hello</body></html>"), /RSS or Atom/);
});

test("decodes entities and strips HTML", () => {
  assert.equal(decodeEntities("Q&amp;A &#8211; &#x2019;s"), "Q&A – ’s");
  assert.equal(htmlToText("<p>One<br>two</p><script>x()</script>"), "One two");
});

test("groups headlines about the same event", () => {
  const a = keywordsOf("Israeli strikes kill 12 in Rafah, officials say");
  const b = keywordsOf("Strike on Rafah kills 12 people");
  const c = keywordsOf("Rafah crossing reopens for aid trucks");
  assert.ok(similarity(a, b) >= 0.5, "same event");
  assert.ok(similarity(a, c) < 0.5, "different event, one shared place name");
  const groups = [{ id: "g1", keywords: a }];
  assert.equal(bestGroup(b, groups)?.id, "g1");
  assert.equal(bestGroup(c, groups), null);
});

test("sealed secrets only open with the same secret", () => {
  const box = seal("sk-test-123", "s".repeat(40));
  assert.notEqual(box, "sk-test-123");
  assert.equal(unseal(box, "s".repeat(40)), "sk-test-123");
  assert.equal(unseal(box, "t".repeat(40)), null);
  assert.equal(unseal("garbage", "s".repeat(40)), null);
});

test("AI claims are only backed when the quote and numbers are in the source", async () => {
  const { checkClaim, numbersIn } = await import("../ai/claim-check");
  const source = "Officials said 1,200 people were moved from Khan Younis on Friday, according to the UN.";
  assert.deepEqual(numbersIn("1,200 people and 3.0 tonnes"), ["1200", "3"]);
  assert.equal(checkClaim({ text: "1,200 people were moved", quote: "1,200 people were moved from Khan Younis" }, source).status, "supported");
  assert.equal(checkClaim({ text: "1,500 people were moved", quote: "people were moved from Khan Younis" }, source).status, "flagged");
  assert.equal(checkClaim({ text: "Moved on Friday", quote: "moved from Rafah on Friday" }, source).status, "flagged");
  assert.equal(checkClaim({ text: "Moved on Friday", quote: null }, source).status, "flagged");
  assert.equal(checkClaim({ text: "Moved on Friday", quote: "moved from Khan Younis on Friday" }, null).status, "flagged");
});

test("source markers become numbered citations before the full stop", async () => {
  const { citeSources, linkCitations } = await import("../ai/cite");
  assert.equal(citeSources("Two staff were killed. [S2][S1] More text [S2].", 2), "Two staff were killed [1, 2]. More text [2].");
  assert.equal(citeSources("Unknown source. [S9]", 2), "Unknown source.");
  // On the page, citations become links to the numbered sources; links, footnotes and too-high numbers are left alone.
  assert.equal(
    linkCitations("Killed [1, 2]. See [BBC](https://x.example) and [3]. Ref [1]: note", 2),
    "Killed [1, 2](#cite-1-2). See [BBC](https://x.example) and [3]. Ref [1]: note",
  );
});

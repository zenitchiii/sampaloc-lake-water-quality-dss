import { test } from "node:test";
import assert from "node:assert/strict";
import { hero, photo, faqs, method, limitations, contact } from "../lib/landing-content.ts";

test("hero uses the full thesis title with the highlighted clause", () => {
  assert.equal(hero.eyebrow, "BS Computer Engineering research · LSPU Santa Cruz");
  assert.equal(hero.highlight, "Dissolved Oxygen via Regression");
  assert.ok(hero.before.endsWith("Modeling of"));
  assert.ok(hero.after.startsWith("for Decision Support System"));
  assert.equal(hero.subtext, "A moving prototype monitoring website and a regression model for dissolved oxygen, built to support the San Pablo City LGU.");
});

test("photo keeps the required CC attribution", () => {
  assert.equal(photo.title, "Sampaloc Lake, San Pablo City.");
  assert.deepEqual(photo.credit, ["Photo: Ralff Nestor Nacor", "CC BY-SA 4.0"]);
  assert.equal(photo.src, "/images/sampaloc-lake.jpg");
});

test("exactly five FAQs with grounded answers and no placeholder copy", () => {
  assert.equal(faqs.length, 5);
  assert.deepEqual(faqs.map((f) => f.question), [
    "What does the dashboard show?",
    "Are the readings live?",
    "What does \"predicted DO\" mean?",
    "Can I download the data?",
    "Is this an official monitoring service?",
  ]);
  const all = JSON.stringify([...faqs.map((f) => f.answer), ...Object.values(method), ...limitations]);
  for (const banned of ["Pending a fitted model", "Explore measurements", "Excel export is pending", "current outputs are examples", "await the manuscript"]) {
    assert.ok(!all.includes(banned), `banned copy: ${banned}`);
  }
});

test("method cards carry no fabricated metrics", () => {
  assert.ok(!/\d/.test(method.regression), "regression text must not contain numbers");
  assert.ok(!/\d/.test(method.validation), "validation text must not contain numbers");
});

test("contact details match the approved plan", () => {
  assert.equal(contact.email, "jomari.silvestre@lspu.edu.ph");
  assert.equal(contact.representative, "Jomari Silvestre");
  assert.equal(contact.facebook, "Jomari Silvestre");
});

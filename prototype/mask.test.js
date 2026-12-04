"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const jolly = require("./mask");

const root = path.join(__dirname, "..");
let passed = 0;

function check(name, fn) {
  fn();
  passed += 1;
  console.log("ok  " + name);
}

check("node ids follow the region sequence, including the GJ-02 gap", function () {
  assert.deepStrictEqual(jolly.assignNodeId([], "bd"), { ok: true, nodeId: "NODE-BD-01" });
  assert.strictEqual(jolly.assignNodeId(jolly.PLANTS, "BD").nodeId, "NODE-BD-02");
  assert.strictEqual(jolly.assignNodeId(jolly.PLANTS, "GJ").nodeId, "NODE-GJ-03");
  assert.strictEqual(jolly.assignNodeId(jolly.PLANTS, "MH").nodeId, "NODE-MH-04");
  assert.strictEqual(jolly.assignNodeId(jolly.PLANTS, "AP").nodeId, "NODE-AP-01");
  assert.strictEqual(jolly.assignNodeId([], "Baddi").ok, false);
});

check("commerce receives only the masked product fields", function () {
  for (const plant of jolly.PLANTS) {
    const published = jolly.commercePayload(plant);
    assert.strictEqual(published.blocked, false);
    assert.deepStrictEqual(Object.keys(published.product).sort(), ["certification", "dosageForm", "moq", "nodeId"]);
    assert.deepStrictEqual(Object.keys(published.payload).sort(), [
      "brand",
      "name",
      "product_description",
      "product_short_description",
      "show_in_storefront",
      "url",
      "variants"
    ]);
    assert.strictEqual(published.payload.name, plant.nodeId);
    assert.strictEqual(published.payload.variants[0].rate, "0");
    assert.strictEqual(published.payload.product_description, jolly.publicDescription(published.product));
    assert.strictEqual(Object.prototype.hasOwnProperty.call(published.payload, "molecule"), false);
  }
});

check("a confidential value copied into a public field blocks the sync", function () {
  const dirty = Object.assign({}, jolly.PLANTS[0], { dosageForm: jolly.PLANTS[0].realName });
  const published = jolly.commercePayload(dirty);
  assert.strictEqual(published.blocked, true);
  assert.strictEqual(published.payload, undefined);
});

check("storefront markup stays inside the allowlist even if given a full vault row", function () {
  const html = jolly.renderStorefront(jolly.PLANTS);
  assert.deepStrictEqual(jolly.findLeaks(html, jolly.PLANTS), []);
  assert.ok(html.includes("NODE-BD-01"));
  assert.ok(html.includes("NODE-GJ-02"));
  assert.ok(html.includes("NODE-MH-03"));
  assert.ok(html.includes("Schedule M"));
  assert.ok(html.includes("Injectables"));
  assert.ok(html.includes('data-moq="100000"'));
  assert.ok(html.includes("Request Quote (RFQ)"));
  assert.ok(!/add to cart|buy now|₹|\$/i.test(html));
});

check("buyer-supplied vault fields are dropped and specs come from the node", function () {
  const result = jolly.submitRfq(jolly.PLANTS, {
    nodeId: "node-bd-01",
    buyerName: "Asha Mehta",
    email: "Asha@Example-Buyer.test",
    targetQty: "100000",
    dosageForm: "Injectables",
    realName: jolly.PLANTS[0].realName,
    address: jolly.PLANTS[0].address,
    license: jolly.PLANTS[0].license,
    molecule: jolly.PLANTS[0].molecule
  });
  assert.strictEqual(result.ok, true);
  assert.strictEqual(result.inquiry.nodeId, "NODE-BD-01");
  assert.strictEqual(result.inquiry.email, "asha@example-buyer.test");
  assert.strictEqual(result.inquiry.dosageForm, "Tablets");
  assert.strictEqual(result.inquiry.certification, "WHO-GMP");
  assert.strictEqual(result.inquiry.moq, 100000);
  assert.strictEqual(result.inquiry.source, "Zoho Commerce");
  assert.deepStrictEqual(Object.keys(result.inquiry).sort(), [
    "buyerName",
    "certification",
    "dosageForm",
    "email",
    "moq",
    "nodeId",
    "source",
    "submittedAt",
    "targetQty"
  ]);
  assert.deepStrictEqual(jolly.findLeaks(JSON.stringify(result.inquiry), jolly.PLANTS), []);
  const html = jolly.renderInquiries([result.inquiry]);
  assert.deepStrictEqual(jolly.findLeaks(html, jolly.PLANTS), []);
  assert.ok(html.includes("Asha Mehta"));
  assert.ok(html.includes("NODE-BD-01"));
});

check("quantity below MOQ and unknown nodes are refused", function () {
  const low = jolly.submitRfq(jolly.PLANTS, {
    nodeId: "NODE-BD-01",
    buyerName: "Asha Mehta",
    email: "asha@example-buyer.test",
    targetQty: 99999
  });
  assert.strictEqual(low.ok, false);
  assert.ok(low.error.includes("NODE-BD-01"));
  const missing = jolly.submitRfq(jolly.PLANTS, {
    nodeId: "NODE-XX-99",
    buyerName: "Asha Mehta",
    email: "asha@example-buyer.test",
    targetQty: 100000
  });
  assert.strictEqual(missing.ok, false);
  const exact = jolly.submitRfq(jolly.PLANTS, {
    nodeId: "NODE-MH-03",
    buyerName: "R. Iyer",
    email: "buyer@example.test",
    targetQty: 25000
  });
  assert.strictEqual(exact.ok, true);
});

check("inquiry html escapes buyer input", function () {
  const html = jolly.renderInquiries([{
    nodeId: "NODE-BD-01",
    buyerName: '<img alt="x">',
    email: "a@example.test",
    targetQty: 100000,
    dosageForm: "Tablets",
    certification: "WHO-GMP",
    source: "Zoho Commerce"
  }]);
  assert.ok(!html.includes("<img"));
  assert.ok(html.includes("&lt;img"));
});

check("commerce files and creator scripts do not contain vault values", function () {
  const files = [
    path.join(root, "commerce", "masked-products.csv"),
    path.join(root, "commerce", "jollyrx-snippet.html"),
    path.join(root, "commerce", "section-schema.liquid")
  ];
  for (const file of fs.readdirSync(path.join(root, "creator", "deluge"))) {
    files.push(path.join(root, "creator", "deluge", file));
  }
  const published = files.map(function (file) { return fs.readFileSync(file, "utf8"); }).join("\n");
  assert.deepStrictEqual(jolly.findLeaks(published, jolly.PLANTS), []);
  for (const plant of jolly.PLANTS) {
    assert.ok(published.includes(plant.nodeId));
    const payload = jolly.commercePayload(plant);
    assert.ok(published.includes(payload.payload.product_description));
  }
});

check("the prototype page keeps vault values out of the html", function () {
  const page = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  const app = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");
  assert.deepStrictEqual(jolly.findLeaks(page + "\n" + app, jolly.PLANTS), []);
  assert.ok(page.includes('src="mask.js"'));
  assert.ok(page.includes("Request Quote") || page.includes("RFQ Submit"));
});

check("the vault import keeps the confidential columns", function () {
  const vault = fs.readFileSync(path.join(root, "creator", "data", "plants.csv"), "utf8");
  for (const plant of jolly.PLANTS) {
    assert.ok(vault.includes(plant.realName));
    assert.ok(vault.includes(plant.license));
    assert.ok(vault.includes(plant.molecule));
    assert.ok(vault.includes(plant.nodeId));
  }
});

console.log("\n" + passed + " checks passed");

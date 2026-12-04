"use strict";

// Shared allowlist for the local prototype and the node tests.
// Creator Deluge copies this contract: commerce sees four public fields,
// and an RFQ stores the node id plus buyer input. Vault columns are never copied.

(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  root.JollyRx = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const PLANTS = Object.freeze([
    Object.freeze({
      realName: "Himalayan Dummy Solids Pvt Ltd",
      address: "Shed 4, Dummy Pharma Estate, Baddi, Solan, Himachal Pradesh 173205",
      license: "DL-FICTION-BD-1001",
      smf: "SMF-FICTION-BD-01.pdf",
      region: "BD",
      nodeId: "NODE-BD-01",
      molecule: "Paracetamol",
      dosageForm: "Tablets",
      certification: "WHO-GMP",
      moq: 100000
    }),
    Object.freeze({
      realName: "Khambhat Dummy Capsules LLP",
      address: "Plot 88, Fictional GIDC, Ankleshwar, Gujarat 393002",
      license: "DL-FICTION-GJ-2044",
      smf: "SMF-FICTION-GJ-02.pdf",
      region: "GJ",
      nodeId: "NODE-GJ-02",
      molecule: "Cetirizine hydrochloride",
      dosageForm: "Tablets",
      certification: "Schedule M",
      moq: 50000
    }),
    Object.freeze({
      realName: "Deccan Dummy Injectables Pvt Ltd",
      address: "Unit C, Sample MIDC, Ambernath, Maharashtra 421501",
      license: "DL-FICTION-MH-3308",
      smf: "SMF-FICTION-MH-03.pdf",
      region: "MH",
      nodeId: "NODE-MH-03",
      molecule: "Sterile water for injection",
      dosageForm: "Injectables",
      certification: "WHO-GMP",
      moq: 25000
    })
  ]);

  const PUBLIC_FIELDS = Object.freeze(["nodeId", "dosageForm", "certification", "moq"]);
  const VAULT_FIELDS = Object.freeze(["realName", "address", "license", "smf", "molecule"]);

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatMoq(value) {
    return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }

  function publicDescription(product) {
    return "Dosage form: " + product.dosageForm + ". Certification: " + product.certification + ". MOQ: " + product.moq + ".";
  }

  // Next suffix is one higher than the highest existing suffix for that region.
  // Counting rows is wrong: the only Gujarat sample is NODE-GJ-02, and count + 1
  // would try to issue NODE-GJ-02 again.
  function assignNodeId(plants, regionCode) {
    const region = String(regionCode || "").trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(region)) {
      return { ok: false, error: "Region code must be two letters, for example BD, GJ, or MH." };
    }
    let max = 0;
    for (const plant of plants) {
      if (String(plant.region || "").toUpperCase() !== region) continue;
      const match = /^NODE-[A-Z]{2}-(\d+)$/.exec(String(plant.nodeId || "").toUpperCase());
      if (match) max = Math.max(max, Number(match[1]));
    }
    return { ok: true, nodeId: "NODE-" + region + "-" + String(max + 1).padStart(2, "0") };
  }

  function toPublicProduct(plant) {
    return {
      nodeId: plant.nodeId,
      dosageForm: plant.dosageForm,
      certification: plant.certification,
      moq: plant.moq
    };
  }

  function findLeaks(text, plants) {
    const haystack = String(text || "").toLowerCase();
    const hits = [];
    for (const plant of plants) {
      for (const field of VAULT_FIELDS) {
        const value = String(plant[field] || "").trim();
        if (value.length > 0 && haystack.includes(value.toLowerCase())) {
          hits.push(value);
        }
      }
    }
    return hits;
  }

  function commercePayload(plant) {
    const product = toPublicProduct(plant);
    const description = publicDescription(product);
    const payload = {
      name: product.nodeId,
      url: String(product.nodeId || "").toLowerCase(),
      show_in_storefront: true,
      brand: "JollyRx",
      product_short_description: description,
      product_description: description,
      variants: [{ sku: product.nodeId, rate: "0" }]
    };
    const leaks = findLeaks(JSON.stringify(payload), [plant]);
    if (leaks.length > 0) {
      return { blocked: true };
    }
    return { blocked: false, payload: payload, product: product };
  }

  function isEmail(value) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
  }

  function submitRfq(plants, raw) {
    const nodeId = String(raw.nodeId || "").trim().toUpperCase();
    const buyerName = String(raw.buyerName || "").trim();
    const email = String(raw.email || "").trim().toLowerCase();
    const targetQty = Number(raw.targetQty);

    if (!/^NODE-[A-Z]{2}-\d{2,}$/.test(nodeId)) {
      return { ok: false, error: "Choose a masked node." };
    }
    const plant = plants.find(function (item) { return item.nodeId === nodeId; });
    if (!plant) {
      return { ok: false, error: "Unknown masked node. The inquiry was not logged." };
    }
    if (buyerName.length < 2) {
      return { ok: false, error: "Enter the buyer name." };
    }
    if (!isEmail(email)) {
      return { ok: false, error: "Enter a valid buyer email." };
    }
    if (!Number.isInteger(targetQty) || targetQty <= 0) {
      return { ok: false, error: "Enter a whole target quantity." };
    }
    if (targetQty < plant.moq) {
      return {
        ok: false,
        error: "Target quantity is below the MOQ for " + nodeId + " (" + formatMoq(plant.moq) + ")."
      };
    }

    return {
      ok: true,
      inquiry: {
        nodeId: nodeId,
        buyerName: buyerName,
        email: email,
        targetQty: targetQty,
        dosageForm: plant.dosageForm,
        certification: plant.certification,
        moq: plant.moq,
        source: "Zoho Commerce",
        submittedAt: new Date().toISOString()
      }
    };
  }

  function renderStorefront(products) {
    if (!products.length) {
      return '<p class="empty">No masked formulations are published.</p>';
    }
    return products.map(function (product) {
      const pub = toPublicProduct(product);
      return (
        '<article class="catalog-card">' +
          '<p class="eyebrow">Public catalog</p>' +
          '<h3>' + escapeHtml(pub.nodeId) + '</h3>' +
          '<dl>' +
            '<div><dt>Dosage form</dt><dd>' + escapeHtml(pub.dosageForm) + '</dd></div>' +
            '<div><dt>Certification</dt><dd>' + escapeHtml(pub.certification) + '</dd></div>' +
            '<div><dt>MOQ</dt><dd>' + escapeHtml(formatMoq(pub.moq)) + '</dd></div>' +
          '</dl>' +
          '<button type="button" class="rfq-open" data-rfq data-node-id="' + escapeHtml(pub.nodeId) + '" data-moq="' + escapeHtml(pub.moq) + '">Request Quote (RFQ)</button>' +
        '</article>'
      );
    }).join("");
  }

  function renderInquiries(inquiries) {
    if (!inquiries.length) {
      return '<p class="empty">No RFQs yet. Submit one from the storefront. It will be stored against the node id only.</p>';
    }
    const rows = inquiries.map(function (inquiry) {
      const cells = [
        inquiry.nodeId,
        inquiry.buyerName,
        inquiry.email,
        formatMoq(inquiry.targetQty),
        inquiry.dosageForm,
        inquiry.certification,
        inquiry.source
      ];
      return "<tr>" + cells.map(function (cell) {
        return "<td>" + escapeHtml(cell) + "</td>";
      }).join("") + "</tr>";
    }).join("");
    return (
      '<table><thead><tr>' +
        "<th>Node ID</th><th>Buyer</th><th>Email</th><th>Target qty</th><th>Dosage form</th><th>Certification</th><th>Source</th>" +
      "</tr></thead><tbody>" + rows + "</tbody></table>"
    );
  }

  return {
    PLANTS: PLANTS,
    PUBLIC_FIELDS: PUBLIC_FIELDS,
    VAULT_FIELDS: VAULT_FIELDS,
    assignNodeId: assignNodeId,
    toPublicProduct: toPublicProduct,
    publicDescription: publicDescription,
    findLeaks: findLeaks,
    commercePayload: commercePayload,
    submitRfq: submitRfq,
    renderStorefront: renderStorefront,
    renderInquiries: renderInquiries,
    formatMoq: formatMoq,
    escapeHtml: escapeHtml
  };
});

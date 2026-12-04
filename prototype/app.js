"use strict";

(function () {
  const plants = JollyRx.PLANTS.map(function (plant) { return Object.assign({}, plant); });
  const inquiries = [];
  let selected = 0;
  let lastTrigger = null;

  const banner = document.querySelector("#leak-banner");
  const list = document.querySelector("#plant-list");
  const detail = document.querySelector("#plant-detail");
  const storefront = document.querySelector("#storefront");
  const payload = document.querySelector("#payload");
  const inquiryList = document.querySelector("#inquiry-list");
  const draft = document.querySelector("#draft-form");
  const draftStatus = document.querySelector("#draft-status");
  const dialog = document.querySelector("#rfq");
  const rfqForm = dialog.querySelector("form");
  const rfqError = dialog.querySelector("[data-error]");
  const rfqSuccess = dialog.querySelector("[data-success]");

  function showView(name) {
    document.querySelectorAll("[data-view-panel]").forEach(function (panel) {
      panel.hidden = panel.dataset.viewPanel !== name;
    });
    document.querySelectorAll("[data-view]").forEach(function (button) {
      button.setAttribute("aria-selected", button.dataset.view === name ? "true" : "false");
    });
  }

  function pair(label, value) {
    const wrap = document.createElement("div");
    const dt = document.createElement("dt");
    const dd = document.createElement("dd");
    dt.textContent = label;
    dd.textContent = value;
    wrap.append(dt, dd);
    return wrap;
  }

  function renderVault() {
    list.replaceChildren();
    plants.forEach(function (plant, index) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "plant-tab";
      if (index === selected) button.setAttribute("aria-current", "true");
      const name = document.createElement("strong");
      const node = document.createElement("span");
      name.textContent = plant.realName;
      node.textContent = plant.nodeId;
      button.append(name, node);
      button.addEventListener("click", function () {
        selected = index;
        renderVault();
      });
      list.append(button);
    });

    const plant = plants[selected];
    detail.replaceChildren();
    const secret = document.createElement("section");
    secret.className = "vault-card secret";
    const secretTitle = document.createElement("h3");
    secretTitle.textContent = "Confidential — never published";
    const secretList = document.createElement("dl");
    secretList.append(
      pair("Real plant name", plant.realName),
      pair("Factory address", plant.address),
      pair("Drug license", plant.license),
      pair("Site master file", plant.smf),
      pair("Molecule (vault only)", plant.molecule)
    );
    secret.append(secretTitle, secretList);

    const arrow = document.createElement("p");
    arrow.className = "mask-arrow";
    arrow.textContent = "Real plant name → " + plant.nodeId;

    const pub = document.createElement("section");
    pub.className = "vault-card public";
    const pubTitle = document.createElement("h3");
    pubTitle.textContent = "Masked fields eligible to sync";
    const nodeLine = document.createElement("p");
    nodeLine.className = "node-id";
    nodeLine.textContent = plant.nodeId;
    const pubList = document.createElement("dl");
    pubList.append(
      pair("Dosage form", plant.dosageForm),
      pair("Certification", plant.certification),
      pair("MOQ", JollyRx.formatMoq(plant.moq))
    );
    pub.append(pubTitle, nodeLine, pubList);
    detail.append(secret, arrow, pub);
  }

  function renderAll() {
    renderVault();
    const visible = plants.filter(function (plant) { return !JollyRx.commercePayload(plant).blocked; });
    storefront.innerHTML = JollyRx.renderStorefront(visible);
    inquiryList.innerHTML = JollyRx.renderInquiries(inquiries);
    const payloads = [];
    const blocked = [];
    plants.forEach(function (plant) {
      const result = JollyRx.commercePayload(plant);
      if (result.blocked) blocked.push(plant.nodeId || "(unassigned)");
      else payloads.push(result.payload);
    });
    payload.textContent = JSON.stringify(payloads, null, 2) + (blocked.length ? "\n\nBlocked (not sent): " + blocked.join(", ") : "");
    const hits = JollyRx.findLeaks(storefront.innerHTML + "\n" + payload.textContent, plants);
    banner.dataset.state = hits.length ? "fail" : "pass";
    banner.textContent = hits.length
      ? "The public catalog contains vault data: " + hits.join(" | ")
      : "Public catalog is clean. " + visible.length + " formulations. Plant names, addresses, licenses, site files, and molecules stay in the vault.";
  }

  function openRfq(product, trigger) {
    lastTrigger = trigger;
    dialog.querySelector("[data-node]").textContent = product.nodeId;
    dialog.querySelector("[data-dosage]").textContent = product.dosageForm;
    dialog.querySelector("[data-cert]").textContent = product.certification;
    dialog.querySelector("[data-moq]").textContent = JollyRx.formatMoq(product.moq);
    rfqForm.dataset.nodeId = product.nodeId;
    rfqForm.hidden = false;
    rfqSuccess.hidden = true;
    rfqError.textContent = "";
    rfqForm.reset();
    dialog.showModal();
    rfqForm.elements.buyerName.focus();
  }

  document.querySelectorAll("[data-view]").forEach(function (button) {
    button.addEventListener("click", function () { showView(button.dataset.view); });
  });

  storefront.addEventListener("click", function (event) {
    const button = event.target.closest("[data-rfq]");
    if (!button) return;
    const product = plants.map(JollyRx.toPublicProduct).find(function (item) {
      return item.nodeId === button.dataset.nodeId;
    });
    if (!product) return;
    openRfq(product, button);
  });

  rfqForm.addEventListener("submit", function (event) {
    event.preventDefault();
    const data = new FormData(rfqForm);
    const result = JollyRx.submitRfq(plants, {
      nodeId: rfqForm.dataset.nodeId,
      buyerName: data.get("buyerName"),
      email: data.get("email"),
      targetQty: data.get("targetQty")
    });
    if (!result.ok) {
      rfqError.textContent = result.error;
      return;
    }
    inquiries.unshift(result.inquiry);
    lastTrigger = null;
    renderAll();
    rfqForm.hidden = true;
    rfqSuccess.hidden = false;
    rfqSuccess.querySelector("[data-success-node]").textContent = result.inquiry.nodeId;
  });

  dialog.querySelector("[data-close]").addEventListener("click", function () { dialog.close(); });
  dialog.querySelector("[data-show-log]").addEventListener("click", function () {
    dialog.close();
    showView("inquiries");
  });
  dialog.addEventListener("close", function () {
    rfqForm.hidden = false;
    rfqSuccess.hidden = true;
    rfqError.textContent = "";
    if (lastTrigger) lastTrigger.focus();
  });

  draft.addEventListener("submit", function (event) {
    event.preventDefault();
    const draftPlant = {
      realName: draft.elements.realName.value.trim(),
      address: draft.elements.address.value.trim(),
      license: draft.elements.license.value.trim(),
      smf: draft.elements.smf.value.trim() || "Not uploaded",
      region: draft.elements.region.value,
      molecule: draft.elements.molecule.value.trim(),
      dosageForm: draft.elements.dosageForm.value,
      certification: draft.elements.certification.value,
      moq: Number(draft.elements.moq.value)
    };
    if (!draftPlant.realName || !draftPlant.address || !draftPlant.license || !draftPlant.molecule || !draftPlant.region) {
      draftStatus.textContent = "Fill the vault fields before saving.";
      return;
    }
    if (!Number.isInteger(draftPlant.moq) || draftPlant.moq <= 0) {
      draftStatus.textContent = "MOQ has to be a whole number.";
      return;
    }
    const assigned = JollyRx.assignNodeId(plants, draftPlant.region);
    if (!assigned.ok) {
      draftStatus.textContent = assigned.error;
      return;
    }
    draftPlant.nodeId = assigned.nodeId;
    const published = JollyRx.commercePayload(draftPlant);
    plants.push(draftPlant);
    selected = plants.length - 1;
    draft.reset();
    draftStatus.textContent = published.blocked
      ? "Saved in the vault as " + assigned.nodeId + ". It was not published."
      : "Saved as " + assigned.nodeId + ". The storefront received dosage form, certification, and MOQ only.";
    renderAll();
  });

  document.querySelector("#code").textContent = [
    JollyRx.assignNodeId,
    JollyRx.toPublicProduct,
    JollyRx.commercePayload,
    JollyRx.submitRfq
  ].map(function (fn) { return fn.toString(); }).join("\n\n");

  showView("vault");
  renderAll();
})();

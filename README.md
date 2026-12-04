# JollyRx masked catalog

Fictional B2B CDMO prototype. The vault keeps plant names, addresses, licenses, site files, and molecules. Zoho Commerce receives three masked formulations: node id, dosage form, certification, and MOQ. A buyer RFQ writes back to Creator against that node id.

This session cannot create the Zoho trial. Signup needs your email and a one-time code, and the storefront URL exists only after the store does. Open `prototype/index.html` to run the same allowlist locally, then use the steps below to publish it.

## Local check

```text
node prototype/mask.test.js
```

Open `prototype/index.html` in a browser. The green banner means the storefront markup and the sync payload do not contain the vault fields. Add a plant, request a quote, and confirm the inquiry row has a node id and no plant name.

## 1. Creator vault

Use one Zoho account for Creator and Commerce. If the account is on the India data center, the browser host is `creatorapp.zoho.in`. Other centers use `.com`, `.eu`, `.com.au`, `.jp`, `.ca`, or `.sa`. Paste the real published-form URL later; the storefront script reads the data center from it.

Create an application named **JollyRx Plant Vault**. Name the forms so the link names are exactly `Plants`, `RFQ_Inquiries`, and `Masked_Sync_Log` (form properties → link name). Set each field link name before you paste Deluge. Creator's generated name is not always the one below.

### Plants

| Display name | Link name | Type | Notes |
| --- | --- | --- | --- |
| Real Plant Name | `Real_Plant_Name` | Single line | Required, unique |
| Factory Address | `Factory_Address` | Multi line | Required |
| Drug License | `Drug_License` | Single line | Required, unique |
| Site Master File | `Site_Master_File` | File upload | Optional, so the CSV can import |
| Region Code | `Region_Code` | Dropdown | `BD`, `GJ`, `MH`. Required |
| Masked Node ID | `Node_ID` | Single line | Unique. Leave it optional so the script can fill it |
| Molecule | `Molecule` | Single line | Required. Stays in the vault |
| Dosage Form | `Dosage_Form` | Dropdown | `Tablets`, `Capsules`, `Injectables` |
| Certification | `Certification` | Dropdown | `WHO-GMP`, `Schedule M` |
| MOQ | `MOQ` | Number | Required |

Success message: `Plant saved in the vault. Only the masked catalog is eligible to sync.`

### RFQ Inquiries

| Display name | Link name | Type | Notes |
| --- | --- | --- | --- |
| Node ID | `Node_ID` | Single line | Required |
| Buyer Name | `Buyer_Name` | Single line | Required |
| Email | `Email` | Email | Required |
| Target Quantity | `Target_Quantity` | Number | Required |
| Dosage Form | `Dosage_Form` | Single line | Filled by Deluge |
| Certification | `Certification` | Single line | Filled by Deluge |
| MOQ at submission | `MOQ_At_Submission` | Number | Filled by Deluge |
| Source | `Source` | Single line | Filled by Deluge |

Do not add a plant-name field. Success message: `Your quote request was logged against the masked node.`

### Masked Sync Log

| Display name | Link name | Type |
| --- | --- | --- |
| Node ID | `Node_ID` | Single line |
| Payload JSON | `Payload_JSON` | Multi line |
| Status | `Status` | Dropdown: `Ready`, `Sent`, `Blocked` |
| Commerce Product ID | `Commerce_Product_ID` | Single line |
| Response Body | `Response_Body` | Multi line |
| Error Message | `Error_Message` | Multi line |

### Workflows

Create the function first: **Workflow → Functions →** `syncMaskedProduct`, return type void, number argument `plantId`. Paste `creator/deluge/02_sync_masked_product.deluge`.

| When | Event | Script |
| --- | --- | --- |
| Plants, created or edited | On Validate | `01_assign_node_id.deluge` |
| Plants, created or edited | On Success | `06_on_success_sync.deluge` |
| RFQ Inquiries, created | On Load | `04_rfq_on_load.deluge` |
| RFQ Inquiries, created | On Validate | `03_rfq_on_validate.deluge` |

If `thisapp.syncMaskedProduct` does not save, insert the function from the Deluge picker and pass `input.ID`.

Import `creator/data/plants.csv` into Plants (report → Import). Map the headers to the display names. If import does not run workflows, open each of the three records and save once. Masked Sync Log should show three `Ready` rows whose JSON contains the node id and not the plant name.

### Reports

- **Plant Vault** — every Plants column. Do not publish.
- **Masked Catalog** — only `Node_ID`, `Dosage_Form`, `Certification`, `MOQ`. Remove Molecule and every confidential column.
- **RFQ Inquiries** and **Sync Log** — every column of those forms.

Publish **only** `RFQ_Inquiries` (Settings → Publish, or the form's Publish action). Copy the permalink. It looks like:

```text
https://creatorapp.zohopublic.in/<owner>/<app>/form-perma/RFQ_Inquiries/<private_link>
```

That link can add RFQ rows. It cannot read Plants. Do not publish Plants, the vault report, or the sync log.

## 2. Commerce storefront

Create a store named JollyRx on the same account.

1. Settings → General → Items → Fields. Add text fields named `Dosage Form`, `Certification`, and `MOQ`.
2. Items → Import. Upload `commerce/masked-products.csv`. Map Product Name, Product Handle, Product Description, Selling Price, Show in Store, SKU, and the three custom columns. If a selling price of 0 is rejected, use 1. The footer script hides the price either way.
3. Settings → Storefront → Code → **Footer Code**. Paste `commerce/jollyrx-snippet.html`.
4. Replace `data-publish-url` with the permalink from Creator. Leave the rest of the file unchanged.
5. Open the storefront preview and copy that URL. That is submission (a).

The script hides price nodes and replaces Add to Cart / Buy now with **Request Quote (RFQ)**. The dialog posts Buyer Name, Email, Target Quantity, and Node ID to Creator's publish API:

```text
POST https://www.zohoapis.<dc>/creator/v2.1/publish/<owner>/<app>/form/RFQ_Inquiries?privatelink=<key>
```

No OAuth token is placed in the storefront, so the page cannot read the vault. If the browser blocks that call, the dialog loads the published form in an iframe with the same fields prefilled.

Use the theme editor's custom section only if Footer Code is missing. Paste the snippet, append `commerce/section-schema.liquid`, and put the section in the footer group. Do not inject the snippet twice.

### Optional live product push

The CSV is the publish step for the three sample nodes. To let the vault call Commerce after that:

1. Create a Creator connection named `jollyrx_commerce` with scope `ZohoCommerce.items.CREATE`.
2. Copy the Commerce organization id.
3. Paste `creator/deluge/05_push_to_commerce.deluge` inside `syncMaskedProduct`, under the `logId` insert. Set the host and organization id.
4. Save a plant. Status `Sent` means Commerce accepted the masked JSON. Status `Blocked` means a vault value was found in that JSON and nothing was sent.

Product creation uses `POST https://commerce.zoho.<dc>/store/api/v1/products` with header `X-com-zoho-store-organizationid`.

## 3. What to submit

**(a)** The Commerce preview or live store URL from the Visit Store control.

**(b)** A three-minute recording:

1. Plants record with the confidential fields and `NODE-BD-01`.
2. Masked Catalog report: three rows, no plant names or molecules.
3. `02_sync_masked_product.deluge` and a Sync Log payload.
4. Storefront with no price and no Add to Cart. Submit an RFQ for a quantity at or above the MOQ.
5. The new RFQ Inquiries row: node id, buyer, quantity, and the dosage filled by Deluge.
6. `commerce/jollyrx-snippet.html` and, if you want the local proof, the green banner in `prototype/index.html`.

**(c)** How AI was used, after you have actually done the steps above:

> I used Cursor's coding agent to read Zoho's current docs and draft the first version of this prototype: Creator form workflows and the publish Add Records API, Commerce product import, footer code, and the create-product API. I created the Zoho trial, imported the fictional plants, pasted the Deluge and the footer snippet, and checked the live storefront against the vault. The agent also wrote a local allowlist test so a plant name cannot appear in the catalog payload.

Docs that shaped the draft:

- [Import a Creator app](https://help.zoho.com/portal/en/kb/creator/developer-guide/creating-applications/create-applications/articles/create-an-application-by-importing-ds-file) — a `.ds` file has to be an IDE export, so the vault is built from the field list above instead of a handwritten schema.
- [Deluge add record](https://www.zoho.com/deluge/help/data-access/add-record.html), [hide fields](https://www.zoho.com/deluge/help/client-functions/hide-show.html), and [form field values in URLs](https://help.zoho.com/portal/en/kb/creator/developer-guide/others/url-patterns/articles/functionality-based-urls).
- [Publish Add Records](https://www.zoho.com/creator/help/api/v2.1/publish-api/add-records.html).
- [Commerce custom sections](https://www.zoho.com/commerce/help/theme-editor/custom-code/), [storefront code](https://www.zoho.com/commerce/help/storefront-settings/), [product import](https://help.zoho.com/portal/en/kb/commerce/user-guide/products/articles/import-and-export-products), and [create product](https://www.zoho.com/commerce/api/create-a-product-with-variant.html).

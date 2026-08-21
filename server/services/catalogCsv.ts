/**
 * Tiny CSV helpers for the ShaSha product catalog.
 *
 * We intentionally avoid a heavy CSV library — catalog files are small
 * (hundreds of rows) and we need predictable quoting behaviour that
 * agents can reason about when preparing the file.
 *
 * Expected columns (header row, case-insensitive, order flexible):
 *   name*, selling_price*, barcode, category, description,
 *   cost_price, image_url, packs
 *
 * packs cell format:  "Case:24|6-pack:6"  (label:count, pipe-separated)
 * image_url:          public HTTPS URL. CSV cannot carry binary images.
 */

export type CatalogCsvRow = {
  name: string;
  description?: string;
  barcode?: string;
  category?: string;
  costPrice?: string;
  sellingPrice: string;
  imageUrl?: string;
  packs?: { label: string; count: number }[];
};

function normalizeHeader(h: string): string {
  return h.trim().toLowerCase().replace(/[\s-]+/g, "_");
}

/** RFC-ish CSV split that respects double-quoted fields. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  const pushCell = () => {
    row.push(cell);
    cell = "";
  };
  const pushRow = () => {
    if (row.length === 1 && row[0].trim() === "") {
      row = [];
      return;
    }
    rows.push(row);
    row = [];
  };

  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    const next = src[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      pushCell();
    } else if (ch === "\n") {
      pushCell();
      pushRow();
    } else if (ch === "\r") {
      // ignore CR
    } else {
      cell += ch;
    }
  }
  pushCell();
  if (row.length) pushRow();
  return rows;
}

function parsePacks(raw: string | undefined): { label: string; count: number }[] {
  if (!raw || !raw.trim()) return [];
  const out: { label: string; count: number }[] = [];
  for (const part of raw.split("|")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const colon = trimmed.lastIndexOf(":");
    if (colon <= 0) continue;
    const label = trimmed.slice(0, colon).trim();
    const count = parseInt(trimmed.slice(colon + 1).trim(), 10);
    if (!label || !Number.isFinite(count) || count < 1) continue;
    out.push({ label: label.slice(0, 40), count: Math.min(count, 10000) });
  }
  return out;
}

export type CsvParseResult = {
  rows: CatalogCsvRow[];
  errors: { line: number; message: string }[];
};

export function catalogRowsFromCsv(text: string): CsvParseResult {
  const grid = parseCsv(text);
  const errors: { line: number; message: string }[] = [];
  if (grid.length === 0) {
    return { rows: [], errors: [{ line: 0, message: "CSV is empty" }] };
  }

  const headers = grid[0].map(normalizeHeader);
  const idx = (names: string[]) => {
    for (const n of names) {
      const i = headers.indexOf(n);
      if (i >= 0) return i;
    }
    return -1;
  };

  const nameI = idx(["name", "product_name", "product"]);
  const priceI = idx(["selling_price", "sellingprice", "price", "sell_price"]);
  const costI = idx(["cost_price", "costprice", "cost", "buy_price"]);
  const barcodeI = idx(["barcode", "sku", "ean", "upc"]);
  const catI = idx(["category", "cat"]);
  const descI = idx(["description", "desc", "details"]);
  const imageI = idx(["image_url", "imageurl", "image", "photo", "photo_url"]);
  const packsI = idx(["packs", "bulk_packs", "pack_sizes"]);

  if (nameI < 0 || priceI < 0) {
    return {
      rows: [],
      errors: [
        {
          line: 1,
          message:
            'CSV must include a header row with at least "name" and "selling_price" columns.',
        },
      ],
    };
  }

  const rows: CatalogCsvRow[] = [];
  for (let r = 1; r < grid.length; r++) {
    const line = r + 1;
    const cells = grid[r];
    const get = (i: number) => (i >= 0 && i < cells.length ? cells[i].trim() : "");

    const name = get(nameI);
    const sellingPrice = get(priceI);
    if (!name && !sellingPrice) continue;
    if (!name) {
      errors.push({ line, message: "Missing name" });
      continue;
    }
    const priceNum = Number(sellingPrice.replace(/[^0-9.-]/g, ""));
    if (!Number.isFinite(priceNum) || priceNum <= 0) {
      errors.push({ line, message: `Invalid selling_price "${sellingPrice}"` });
      continue;
    }

    const costRaw = get(costI);
    let costPrice: string | undefined;
    if (costRaw) {
      const c = Number(costRaw.replace(/[^0-9.-]/g, ""));
      if (Number.isFinite(c) && c >= 0) costPrice = c.toFixed(2);
    }

    const imageUrl = get(imageI) || undefined;
    if (imageUrl && !/^https?:\/\//i.test(imageUrl)) {
      errors.push({
        line,
        message: `image_url must be an http(s) URL (got "${imageUrl.slice(0, 40)}")`,
      });
    }

    rows.push({
      name: name.slice(0, 200),
      description: get(descI) || undefined,
      barcode: get(barcodeI) || undefined,
      category: get(catI) || undefined,
      costPrice,
      sellingPrice: priceNum.toFixed(2),
      imageUrl: imageUrl && /^https?:\/\//i.test(imageUrl) ? imageUrl : undefined,
      packs: parsePacks(get(packsI)),
    });
  }

  return { rows, errors };
}

export function catalogTemplateCsv(): string {
  return [
    "name,barcode,category,description,cost_price,selling_price,image_url,packs",
    '"Coca-Cola 330ml","5449000000996","Beverages","Classic coke can",8.50,12.00,"https://placehold.co/400x400/png?text=Coke","Case:24|6-pack:6"',
    '"White Bread Loaf","6001000000001","Bakery","Standard white loaf",12.00,18.00,"https://placehold.co/400x400/png?text=Bread",""',
    '"Simba Chips 125g","6001000000002","Snacks","Cheese & onion",9.00,14.00,"https://placehold.co/400x400/png?text=Chips","Case:36"',
  ].join("\n");
}

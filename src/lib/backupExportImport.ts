import type {
  Category,
  Customer,
  CustomerBalance,
  Item,
  ItemUnit,
  KhataEntry,
} from "@/types/database";

const VALID_UNITS = new Set<ItemUnit>([
  "kg",
  "g",
  "piece",
  "packet",
  "dozen",
  "litre",
]);

const UNIT_ALIASES: Record<string, ItemUnit> = {
  kg: "kg",
  kilogram: "kg",
  किलो: "kg",
  g: "g",
  gm: "g",
  gram: "g",
  ग्राम: "g",
  piece: "piece",
  pc: "piece",
  pcs: "piece",
  पीस: "piece",
  packet: "packet",
  pkt: "packet",
  pack: "packet",
  पैकेट: "packet",
  dozen: "dozen",
  doz: "dozen",
  दर्जन: "dozen",
  litre: "litre",
  liter: "litre",
  l: "litre",
  लीटर: "litre",
};

export interface ImportedItemRow {
  rowNumber: number;
  name_hi: string;
  name_en: string;
  categoryName: string;
  categoryId: string | null;
  unit: ItemUnit;
  price: number;
  quantity: number;
}

export interface ImportValidationError {
  rowNumber: number;
  messageKey: string;
  detail: string;
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const s = value === null || value === undefined ? "" : String(value);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replaceAll('"', '""')}"`;
  }
  return s;
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function safeSlug(name: string): string {
  return (
    name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "dukan-saathi"
  );
}

function dateStamp(): string {
  return new Date().toISOString().slice(0, 10);
}

export function exportItemsToCsv(
  items: Item[],
  categories: Category[],
  shopName: string,
): void {
  const catMap = new Map(categories.map((c) => [c.id, c.name_en]));
  const header = [
    "name_hi",
    "name_en",
    "category",
    "unit",
    "price",
    "quantity",
    "low_stock_threshold",
  ];
  const lines = [
    header.join(","),
    ...items.map((item) =>
      [
        escapeCsvCell(item.name_hi),
        escapeCsvCell(item.name_en),
        escapeCsvCell(item.category_id ? catMap.get(item.category_id) ?? "" : ""),
        escapeCsvCell(item.unit),
        escapeCsvCell(item.price),
        escapeCsvCell(item.quantity),
        escapeCsvCell(item.low_stock_threshold),
      ].join(","),
    ),
  ];
  const bom = "\uFEFF";
  const blob = new Blob([bom + lines.join("\r\n")], {
    type: "text/csv;charset=utf-8;",
  });
  triggerDownload(blob, `${safeSlug(shopName)}-items-${dateStamp()}.csv`);
}

export function exportKhataToCsv(
  customers: Customer[],
  balances: CustomerBalance[],
  entries: KhataEntry[],
  shopName: string,
): void {
  const custMap = new Map(customers.map((c) => [c.id, c]));
  const balMap = new Map(balances.map((b) => [b.customer_id, b]));

  const lines: string[] = [];
  lines.push(
    ["section", "customer_name", "phone", "type_or_udhar", "amount_or_jama", "balance", "date", "note"].join(
      ",",
    ),
  );

  for (const c of customers) {
    const b = balMap.get(c.id);
    lines.push(
      [
        "SUMMARY",
        escapeCsvCell(c.name),
        escapeCsvCell(c.phone ?? ""),
        escapeCsvCell(b?.total_udhar ?? 0),
        escapeCsvCell(b?.total_jama ?? 0),
        escapeCsvCell(b?.balance ?? 0),
        escapeCsvCell(c.created_at.slice(0, 10)),
        "",
      ].join(","),
    );
  }

  for (const e of entries) {
    const c = custMap.get(e.customer_id);
    lines.push(
      [
        "ENTRY",
        escapeCsvCell(c?.name ?? ""),
        escapeCsvCell(c?.phone ?? ""),
        escapeCsvCell(e.type),
        escapeCsvCell(e.amount),
        "",
        escapeCsvCell(e.created_at),
        escapeCsvCell(e.note ?? ""),
      ].join(","),
    );
  }

  const bom = "\uFEFF";
  const blob = new Blob([bom + lines.join("\r\n")], {
    type: "text/csv;charset=utf-8;",
  });
  triggerDownload(blob, `${safeSlug(shopName)}-khata-${dateStamp()}.csv`);
}

export async function exportKhataToExcel(
  customers: Customer[],
  balances: CustomerBalance[],
  entries: KhataEntry[],
  shopName: string,
): Promise<void> {
  const writeXlsxFile = (await import("write-excel-file/browser")).default;
  const custMap = new Map(customers.map((c) => [c.id, c]));
  const balMap = new Map(balances.map((b) => [b.customer_id, b]));

  const summarySheet = [
    [
      { value: "Customer Name", fontWeight: "bold" as const },
      { value: "Phone", fontWeight: "bold" as const },
      { value: "Total Udhar (₹)", fontWeight: "bold" as const },
      { value: "Total Jama (₹)", fontWeight: "bold" as const },
      { value: "Pending Balance (₹)", fontWeight: "bold" as const },
    ],
    ...customers.map((c) => {
      const b = balMap.get(c.id);
      return [
        { type: String, value: c.name },
        { type: String, value: c.phone ?? "" },
        { type: Number, value: b?.total_udhar ?? 0 },
        { type: Number, value: b?.total_jama ?? 0 },
        { type: Number, value: b?.balance ?? 0 },
      ];
    }),
  ];

  const entriesSheet = [
    [
      { value: "Date", fontWeight: "bold" as const },
      { value: "Customer", fontWeight: "bold" as const },
      { value: "Phone", fontWeight: "bold" as const },
      { value: "Type", fontWeight: "bold" as const },
      { value: "Amount (₹)", fontWeight: "bold" as const },
      { value: "Note", fontWeight: "bold" as const },
    ],
    ...entries.map((e) => {
      const c = custMap.get(e.customer_id);
      return [
        { type: String, value: e.created_at.slice(0, 10) },
        { type: String, value: c?.name ?? "" },
        { type: String, value: c?.phone ?? "" },
        { type: String, value: e.type },
        { type: Number, value: e.amount },
        { type: String, value: e.note ?? "" },
      ];
    }),
  ];

  await writeXlsxFile([
    { sheet: "Customer Balances", data: summarySheet },
    { sheet: "Khata Entries", data: entriesSheet },
  ]).toFile(`${safeSlug(shopName)}-khata-${dateStamp()}.xlsx`);
}

export function downloadItemsTemplateCsv(): void {
  const lines = [
    "name_hi,name_en,category,unit,price,quantity",
    'आशीर्वाद आटा (5 किलो),Aashirvaad Atta 5kg,"Atta, Rice & Dal",packet,235,12',
    'सफेद सैंडविच ब्रेड,White Sandwich Bread,"Bread, Pav & Buns",packet,45,20',
  ];
  const blob = new Blob(["\uFEFF" + lines.join("\r\n")], {
    type: "text/csv;charset=utf-8;",
  });
  triggerDownload(blob, "dukan-saathi-items-template.csv");
}

function parseCsvMatrix(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\r") {
      if (clean[i + 1] === "\n") i++;
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = "";
    } else if (ch === "\n") {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }

  row.push(cell.trim());
  if (row.some((c) => c.length > 0)) rows.push(row);
  return rows;
}

export async function parseAndValidateItemsFile(
  file: File,
  categories: Category[],
): Promise<{
  validRows: ImportedItemRow[];
  errors: ImportValidationError[];
  totalRows: number;
}> {
  let matrix: string[][] = [];
  const lowerName = file.name.toLowerCase();

  if (lowerName.endsWith(".xlsx")) {
    const { readSheet } = await import("read-excel-file/browser");
    const rawRows = await readSheet(file);
    matrix = rawRows.map((r) =>
      r.map((cell) =>
        cell === null || cell === undefined ? "" : String(cell).trim(),
      ),
    );
  } else {
    const text = await file.text();
    matrix = parseCsvMatrix(text);
  }

  if (matrix.length < 2) {
    return {
      validRows: [],
      errors: [
        {
          rowNumber: 1,
          messageKey: "settings.importErrors.emptyFile",
          detail: "File has no data rows",
        },
      ],
      totalRows: 0,
    };
  }

  const headers = matrix[0].map((h) => h.toLowerCase().trim());
  const required = ["name_hi", "name_en", "category", "unit", "price", "quantity"];
  const idxMap = new Map<string, number>();
  for (const col of required) {
    const idx = headers.indexOf(col);
    if (idx === -1) {
      return {
        validRows: [],
        errors: [
          {
            rowNumber: 1,
            messageKey: "settings.importErrors.missingColumn",
            detail: col,
          },
        ],
        totalRows: matrix.length - 1,
      };
    }
    idxMap.set(col, idx);
  }

  const catLookup = new Map<string, string>();
  for (const cat of categories) {
    catLookup.set(cat.name_en.toLowerCase().trim(), cat.id);
    catLookup.set(cat.name_hi.toLowerCase().trim(), cat.id);
  }

  const validRows: ImportedItemRow[] = [];
  const errors: ImportValidationError[] = [];

  for (let i = 1; i < matrix.length; i++) {
    const row = matrix[i];
    const rowNum = i + 1;
    const nameHi = (row[idxMap.get("name_hi")!] ?? "").trim();
    const nameEn = (row[idxMap.get("name_en")!] ?? "").trim();
    const categoryName = (row[idxMap.get("category")!] ?? "").trim();
    const rawUnit = (row[idxMap.get("unit")!] ?? "").toLowerCase().trim();
    const rawPrice = (row[idxMap.get("price")!] ?? "").trim();
    const rawQty = (row[idxMap.get("quantity")!] ?? "").trim();

    if (!nameHi || !nameEn) {
      errors.push({
        rowNumber: rowNum,
        messageKey: "settings.importErrors.missingName",
        detail: `${nameHi || "?"} / ${nameEn || "?"}`,
      });
      continue;
    }

    const mappedUnit = UNIT_ALIASES[rawUnit];
    if (!mappedUnit || !VALID_UNITS.has(mappedUnit)) {
      errors.push({
        rowNumber: rowNum,
        messageKey: "settings.importErrors.invalidUnit",
        detail: rawUnit || "-",
      });
      continue;
    }

    const price = Number(rawPrice);
    if (!Number.isFinite(price) || price < 0 || price > 1000000) {
      errors.push({
        rowNumber: rowNum,
        messageKey: "settings.importErrors.invalidPrice",
        detail: rawPrice || "-",
      });
      continue;
    }

    const quantity = Number(rawQty);
    if (!Number.isFinite(quantity) || quantity < 0 || quantity > 100000) {
      errors.push({
        rowNumber: rowNum,
        messageKey: "settings.importErrors.invalidQuantity",
        detail: rawQty || "-",
      });
      continue;
    }

    validRows.push({
      rowNumber: rowNum,
      name_hi: nameHi.slice(0, 120),
      name_en: nameEn.slice(0, 120),
      categoryName: categoryName || "General",
      categoryId: catLookup.get(categoryName.toLowerCase()) ?? null,
      unit: mappedUnit,
      price: Math.round(price * 100) / 100,
      quantity: Math.round(quantity * 1000) / 1000,
    });
  }

  return {
    validRows,
    errors,
    totalRows: matrix.length - 1,
  };
}

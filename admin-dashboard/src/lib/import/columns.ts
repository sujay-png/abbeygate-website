import { FIELDS, NEW_COLUMNS, toCsv, type FieldKey, type ImportMode, type NewColumn } from "./product-import.ts";

export interface ColumnGuide {
  heading: string;
  help: string;
  example: string;
  required: boolean;
}

const FIELD_HELP: Record<FieldKey, [help: string, example: string]> = {
  stock: ["How many you have. 0 means out of stock.", "250"],
  lowStock: ["Counts as low stock at this number or below.", "20"],
  name: ["The full product name.", "Lewes A5 2027 Desk Diary, Day Per Page, Red"],
  price: ["Price including VAT.", "18.49"],
  weight: ["In kilograms.", "0.243"],
  shortDescription: ["The text beside the product photo.", "A5 notebook with a black cover."],
  description: ["The full description.", "This A5 notebook is…"],
  specification: ["One point per line, each starting with a dash.", "- 144 ruled pages"],
  delivery: ["Delivery information.", "Despatched the next working day."],
  quality: ["Quality information.", "- FSC certified paper"],
  tiersPlain: ["Quantity prices without a logo, before VAT.", "1:15.41;25:9.80;50:8.10;"],
  tiersBlocking: ["Quantity prices with blocking, before VAT.", "1:17.36;25:10.51;50:8.73;"],
  tiersDigital: ["Quantity prices with digital print, before VAT.", "1:19.20;25:12.10;50:9.95;"],
  seoTitle: ["The title shown on Google.", "Black A5 Notebook | Abbeygate"],
  seoDescription: ["The text shown under the title on Google.", "A5 notebook with 144 ruled pages."],
  hex: ["The colour code for the colour dot.", "3A3A3C"],
};

const NEW_HELP: Partial<Record<NewColumn, [help: string, example: string]>> = {
  categories: ["Names as on the website, separated by commas.", "Notebooks, Notebooks > A5 Notebooks"],
  collection: ["Used in the website filters.", "Lewes"],
  colour: ["Used in the website filters. Use a dash for two colours.", "Black-Red"],
  size: ["Used in the website filters.", "A5"],
  layout: ["Used in the website filters.", "Week To View"],
};

const REQUIRED: Record<ImportMode, FieldKey[]> = { stock: ["stock"], details: [], new: ["name", "price"] };

/** The column headings an upload accepts, needed ones first. */
export function columnGuide(mode: ImportMode): ColumnGuide[] {
  const field = (key: FieldKey): ColumnGuide => ({
    heading: FIELDS[key].headers[0],
    help: FIELD_HELP[key][0],
    example: FIELD_HELP[key][1],
    required: REQUIRED[mode].includes(key),
  });
  const keys = Object.keys(FIELDS) as FieldKey[];
  const details = keys.filter((k) => FIELDS[k].mode === "details");
  const stock = keys.filter((k) => FIELDS[k].mode === "stock");
  const needed = REQUIRED[mode];
  const optional = (mode === "stock" ? stock : mode === "details" ? details : [...stock, ...details]).filter(
    (k) => !needed.includes(k),
  );
  const extra =
    mode === "new"
      ? (Object.keys(NEW_HELP) as NewColumn[]).map((key) => ({
          heading: NEW_COLUMNS[key][0],
          help: NEW_HELP[key]![0],
          example: NEW_HELP[key]![1],
          required: false,
        }))
      : [];
  return [
    {
      heading: "SKU",
      help: mode === "new" ? "A new SKU that is not on the website yet." : "Must match the SKU on the website.",
      example: "AJ-BK-U-31",
      required: true,
    },
    ...needed.map(field),
    ...extra,
    ...optional.map(field),
  ];
}

/** An empty sheet with the right headings. */
export const templateCsv = (mode: ImportMode) => toCsv([columnGuide(mode).map((c) => c.heading)]);

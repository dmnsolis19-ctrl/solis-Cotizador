export type QuoteLine = {
  sourceBundleId?: string;
  sourceCatalogItemPublicId?: string;
  name: string;
  detail?: string;
  quantity: number;
  unit: string;
  unitCost: number;
  unitPrice: number;
};

export type EconomicInput = {
  overheadPercent: number;
  contingencyPercent: number;
  targetMarginPercent: number;
  discountPercent: number;
  taxPercent: number;
  roundingMultiple: number;
};

const money = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

export function calculateQuote(items: QuoteLine[], settings: EconomicInput) {
  const grossSubtotal = items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
  const directCost = items.reduce((sum, item) => sum + item.quantity * item.unitCost, 0);
  const overhead = directCost * settings.overheadPercent / 100;
  const contingency = directCost * settings.contingencyPercent / 100;
  const internalCost = directCost + overhead + contingency;
  const discountAmount = grossSubtotal * settings.discountPercent / 100;
  const netSubtotal = grossSubtotal - discountAmount;
  const tax = netSubtotal * settings.taxPercent / 100;
  const total = netSubtotal + tax;
  const estimatedProfit = netSubtotal - internalCost;
  const marginPercent = netSubtotal > 0 ? estimatedProfit / netSubtotal * 100 : 0;
  const targetRaw = settings.targetMarginPercent >= 100
    ? 0
    : internalCost / (1 - settings.targetMarginPercent / 100);
  const targetNetSale = settings.roundingMultiple > 0
    ? Math.ceil(targetRaw / settings.roundingMultiple) * settings.roundingMultiple
    : targetRaw;

  return {
    grossSubtotal: money(grossSubtotal),
    directCost: money(directCost),
    overhead: money(overhead),
    contingency: money(contingency),
    internalCost: money(internalCost),
    discountAmount: money(discountAmount),
    netSubtotal: money(netSubtotal),
    tax: money(tax),
    total: money(total),
    estimatedProfit: money(estimatedProfit),
    marginPercent: money(marginPercent),
    targetNetSale: money(targetNetSale),
  };
}

export type AutoPricingMode = "markup" | "margin";

// Precio de venta unitario a partir del costo y un porcentaje único de la cotización.
// "markup": costo x (1 + %). "margin": el % es margen sobre la venta, considerando
// gastos generales, contingencia y descuento igual que las listas de materiales.
export function priceFromCost(
  unitCost: number,
  mode: AutoPricingMode,
  percent: number,
  economic?: Pick<EconomicInput, "overheadPercent" | "contingencyPercent" | "discountPercent">,
) {
  if (!Number.isFinite(unitCost) || unitCost <= 0) return 0;
  if (mode === "markup") return money(unitCost * (1 + percent / 100));
  const discount = economic?.discountPercent ?? 0;
  if (discount >= 100 || percent >= 100) return 0;
  const internal = unitCost * (1 + ((economic?.overheadPercent ?? 0) + (economic?.contingencyPercent ?? 0)) / 100);
  return money(internal / (1 - percent / 100) / (1 - discount / 100));
}

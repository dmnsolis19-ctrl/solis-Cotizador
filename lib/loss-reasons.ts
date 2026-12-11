// Motivos con los que se registra una oferta perdida. El código viaja al servidor; la etiqueta es solo de pantalla.
export const LOSS_REASONS = [
  { code: "price", label: "Precio" },
  { code: "lead_time", label: "Plazo de entrega" },
  { code: "competitor", label: "Eligió a otro proveedor" },
  { code: "no_reply", label: "Sin respuesta" },
  { code: "cancelled", label: "Proyecto cancelado o postergado" },
  { code: "scope", label: "Alcance distinto" },
  { code: "other", label: "Otro" },
] as const;
export type LossReasonCode = (typeof LOSS_REASONS)[number]["code"];
export const LOSS_REASON_CODES = LOSS_REASONS.map((reason) => reason.code) as [LossReasonCode, ...LossReasonCode[]];
export const lossReasonLabel = (code: string) => LOSS_REASONS.find((reason) => reason.code === code)?.label || "Sin motivo";

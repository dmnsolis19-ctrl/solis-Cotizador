import { emptyMaterialGroup, MATERIAL_TEMPLATES, type MaterialGroup } from "./material-groups";

// Plantillas de arranque: condiciones comerciales típicas + listas de materiales vacías por rubro.
export type QuoteTemplate = {
  id: keyof typeof MATERIAL_TEMPLATES;
  name: string;
  paymentTerms: string;
  deliveryTerms: string;
  validityDays: number;
  technicalValidation: string;
  scopeExclusions: string;
};

export const QUOTE_TEMPLATES: QuoteTemplate[] = [
  { id: "solar", name: MATERIAL_TEMPLATES.solar.name, paymentTerms: "40% anticipo / 50% al recibir equipos / 10% contra puesta en marcha", deliveryTerms: "Por definir según disponibilidad de paneles e inversor", validityDays: 15, technicalValidation: "Sujeto a visita técnica, revisión de techumbre y factibilidad de conexión a la distribuidora.", scopeExclusions: "No incluye trámites ante la SEC ni refuerzos estructurales no detectados en la visita técnica." },
  { id: "metalcon", name: MATERIAL_TEMPLATES.metalcon.name, paymentTerms: "50% anticipo / 50% contra entrega", deliveryTerms: "Por definir según planos aprobados", validityDays: 20, technicalValidation: "Cantidades según planos entregados; variaciones de obra se cotizan por separado.", scopeExclusions: "No incluye permisos municipales, movimiento de tierras ni obras civiles previas." },
  { id: "automation", name: MATERIAL_TEMPLATES.automation.name, paymentTerms: "50% anticipo / 50% contra puesta en marcha", deliveryTerms: "Por definir según disponibilidad de equipos", validityDays: 20, technicalValidation: "Sujeto a levantamiento en terreno y a la confirmación de la lista de señales de entrada y salida.", scopeExclusions: "No incluye licencias de software de terceros ni modificaciones a equipos existentes no indicadas." },
  { id: "hvac", name: MATERIAL_TEMPLATES.hvac.name, paymentTerms: "50% anticipo / 50% contra instalación", deliveryTerms: "Por definir según stock de equipos", validityDays: 15, technicalValidation: "Carga térmica y ubicación de equipos sujetas a visita técnica.", scopeExclusions: "No incluye obras civiles, reparaciones de muros ni ampliaciones de empalme eléctrico." },
  { id: "electrical", name: MATERIAL_TEMPLATES.electrical.name, paymentTerms: "50% anticipo / 50% contra entrega", deliveryTerms: "Por definir", validityDays: 20, technicalValidation: "Sujeto a revisión de la instalación existente y a la normativa SEC vigente.", scopeExclusions: "No incluye reparación de terminaciones ni trámites de declaración TE1 salvo que se indique." },
];

export function applyQuoteTemplate(id: string): { template: QuoteTemplate; groups: MaterialGroup[] } | undefined {
  const template = QUOTE_TEMPLATES.find((item) => item.id === id);
  if (!template) return undefined;
  return { template, groups: MATERIAL_TEMPLATES[template.id].titles.map((title) => emptyMaterialGroup(title)) };
}

// Margen real por debajo del objetivo (tolerancia de redondeo de 0,05 puntos).
export function belowTargetMargin(marginPercent: number, targetMarginPercent: number, grossSubtotal: number) {
  return grossSubtotal > 0 && Number.isFinite(marginPercent) && marginPercent < targetMarginPercent - 0.05;
}

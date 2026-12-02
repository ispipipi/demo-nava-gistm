export type PlanAccion =
  | "Cumple"
  | "Cumple con compromiso"
  | "Cumple con plan"
  | "Actualizar"
  | "Modificar"
  | "Recopilar/Elaborar"
  | "No cumple"
  | "NA";
export type SemaforoEstado = "verde" | "amarillo" | "naranjo" | "rojo" | "gris";
export type Rol = "analista" | "senior" | "cliente";
export type Cumplimiento = number | "NA" | null;

export type TipoEvidencia = "ADM/RRHH" | "GOB" | "POL" | "S&A" | "TEC" | "TKB" | "Sin clasificar";

export type EvidenciaTemplate = {
  id: number;
  descripcion: string;
  tipo: TipoEvidencia;
  nivelDocumento?: string;
};

export type Evidencia = EvidenciaTemplate & {
  responsable?: string;
  disponible?: "Si" | "No" | "NA" | "";
  referenciaDocumental?: string;
};

export type EvidenciaCriterioTemplate = {
  evidenciaId: number;
  criterios: string[];
};

export type SeguimientoBrecha = {
  id: string;
  autor: string;
  comentario: string;
  fecha: string;
};

export type Brecha = {
  excelRow?: number;
  evidenciaId: number;
  documento?: string;
  documentoRecibido?: string;
  filtro?: string;
  criterio: string;
  cumplimiento: Cumplimiento;
  cumplimientoBase?: Cumplimiento;
  lineaBaseAprobadaPor?: string;
  lineaBaseAprobadaEn?: string;
  documentosRecibidos?: string[];
  plan: PlanAccion | null;
  brechaPlan?: string;
  autor?: string;
  revisor?: string;
  responsableBrecha?: string;
  fechaCompromiso?: string;
  referenciaDocumental?: string;
  seguimientos?: SeguimientoBrecha[];
};

export type BrechaKey = {
  evidenciaId: number;
  criterio: string;
};

export type Tema = {
  id: string;
  nombre: string;
  descripcion: string;
  criterioPrefixes: string[];
};

export type Proyecto = {
  id: string;
  nombre: string;
  cliente: string;
  fechaEvaluacion: string;
  fechaCorte?: string;
  principiosActivos?: string[];
  criteriosNava?: string[];
  metodoAgregacion?: "relaciones" | "resumen-excel";
  serieTemporalDisponible?: boolean;
  fechasCompromisoSinteticas?: boolean;
  liberacionesPrincipio?: Record<string, { liberado: boolean; fecha: string | null; actor: string | null }>;
  evidencias: Evidencia[];
  brechas: Brecha[];
  createdAt: string;
};

export type Semaforo = {
  estado: SemaforoEstado;
  label: string;
  className: string;
};

export type TemaResumen = Tema & {
  pctPromedio: number | null;
  criterios: Array<{ criterio: string; pct: number | null }>;
  evidenciasCount: number;
  brechasAbiertas: number;
};

export type CriterioDetalleResumen = {
  id: string;
  grupo: string;
  pctPromedio: number | null;
  brechas: Brecha[];
  evidencias: Evidencia[];
  brechasAbiertas: number;
};

export type CriterioGrupoResumen = {
  id: string;
  nombre: string;
  pctPromedio: number | null;
  detalles: CriterioDetalleResumen[];
  evidenciasCount: number;
  brechasAbiertas: number;
};

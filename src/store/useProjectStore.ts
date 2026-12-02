import { create } from "zustand";
import { persist } from "zustand/middleware";
import evidenciasTemplateData from "../data/evidenciasTemplate.json";
import evidenciaCriterioTemplateData from "../data/evidenciaCriterioTemplate.json";
import p25006RealData from "../data/p25006.real.json";
import mmgLasBambasData from "../data/mmg-las-bambas.real.json";
import { gistmTopics } from "../lib/gistmCatalog";
import {
  Brecha,
  BrechaKey,
  Evidencia,
  EvidenciaCriterioTemplate,
  EvidenciaTemplate,
  Proyecto,
  Rol,
  SeguimientoBrecha,
  Tema
} from "../types";

export type AppView = "resumen" | "avance" | "warnings" | "operacion" | "reporte" | "documentos" | "matriz" | "criterios" | "revision" | "analista";
export type WarningFilter = "todos" | "vencida" | "proxima";
export type DocumentAvailabilityFilter = "todos" | "Si" | "No" | "NA" | "sin-informar" | "pendientes";
export type ProgressSeries = "ambas" | "real" | "esperado";

type DashboardFilters = {
  warnings: { status: WarningFilter; owner: string };
  documents: { owner: string; availability: DocumentAvailabilityFilter };
  curve: { series: ProgressSeries };
};

type ProjectState = {
  role: Rol;
  proyectos: Proyecto[];
  currentProjectId: string;
  selectedEvidenceId: number | null;
  selectedBrecha: BrechaKey | null;
  view: AppView;
  analystCriterion: string | null;
  analystSubcriterion: string | null;
  dashboardFilters: DashboardFilters;
  collapsedThemes: string[];
  temas: Tema[];
  setRole: (role: Rol) => void;
  setView: (view: AppView) => void;
  setAnalystLocation: (criterion: string | null, subcriterion?: string | null) => void;
  setDashboardFilters: (patch: Partial<DashboardFilters>) => void;
  setCurrentProject: (projectId: string) => void;
  createProject: (cliente: string) => void;
  selectEvidence: (evidenceId: number | null) => void;
  selectBrecha: (brecha: BrechaKey | null) => void;
  toggleTheme: (themeId: string) => void;
  updateEvidence: (projectId: string, evidenceId: number, patch: Partial<Evidencia>) => void;
  updateBrecha: (projectId: string, evidenciaId: number, criterio: string, patch: Partial<Brecha>) => void;
  releasePrinciple: (projectId: string, principleId: string) => void;
  markPrinciplePending: (projectId: string, principleId: string) => void;
  addBrecha: (projectId: string, evidenciaId: number, criterio: string) => void;
  removeBrecha: (projectId: string, evidenciaId: number, criterio: string) => void;
  addBrechaFollowup: (projectId: string, evidenciaId: number, criterio: string, followup: Pick<SeguimientoBrecha, "autor" | "comentario">) => void;
  resetDemo: () => void;
};

const evidenciasTemplate = evidenciasTemplateData as EvidenciaTemplate[];
const evidenciaCriterioTemplate = evidenciaCriterioTemplateData as EvidenciaCriterioTemplate[];
const p25006Real = p25006RealData as {
  project: Pick<Proyecto, "id" | "nombre" | "cliente" | "fechaEvaluacion">;
  evidencias: Evidencia[];
  brechas: Brecha[];
};
const mmgLasBambasReal = mmgLasBambasData as {
  project: Pick<Proyecto, "id" | "nombre" | "cliente" | "fechaEvaluacion" | "fechaCorte" | "principiosActivos" | "metodoAgregacion" | "serieTemporalDisponible" | "fechasCompromisoSinteticas">;
  evidencias: Evidencia[];
  brechas: Brecha[];
};
const temas: Tema[] = gistmTopics.map((topic) => ({
  id: topic.id,
  nombre: topic.name,
  descripcion: `Topic ${topic.id}`,
  criterioPrefixes: topic.principles.map((id) => `${id}.`)
}));

const defaultDashboardFilters: DashboardFilters = {
  warnings: { status: "todos", owner: "Todos" },
  documents: { owner: "Todos", availability: "todos" },
  curve: { series: "ambas" }
};

function readInitialNavigation() {
  if (typeof window === "undefined") return { view: "resumen" as AppView, criterion: null, subcriterion: null, brecha: null };
  const params = new URLSearchParams(window.location.search);
  const requestedView = params.get("vista") as AppView | null;
  const view: AppView = requestedView && ["resumen", "avance", "warnings", "operacion", "reporte", "documentos", "matriz", "criterios", "revision", "analista"].includes(requestedView)
    ? requestedView
    : "resumen";
  const code = params.get("c") ?? "";
  const validCode = /^\d{1,2}(?:\.\d{1,2})?$/.test(code) ? code : null;
  const [criterion, subcriterion] = validCode ? [validCode.split(".")[0], validCode.includes(".") ? validCode : null] : [null, null];
  const evidenceParam = params.get("f") ?? "";
  const separator = evidenceParam.indexOf("|");
  const evidenceId = separator > 0 ? Number(evidenceParam.slice(0, separator)) : NaN;
  const criterio = separator > 0 ? evidenceParam.slice(separator + 1) : "";
  const brecha = Number.isInteger(evidenceId) && evidenceId > 0 && criterio ? { evidenciaId: evidenceId, criterio } : null;
  return { view, criterion, subcriterion, brecha };
}

function principleOf(criterion: string) {
  return criterion.match(/^(\d{1,2})/)?.[1] ?? null;
}

function withPrinciplePending(project: Proyecto, principleIds: string[]) {
  const releases = { ...(project.liberacionesPrincipio ?? {}) };
  for (const principleId of principleIds) {
    if (releases[principleId]?.liberado) releases[principleId] = { liberado: false, fecha: null, actor: null };
  }
  return { ...project, liberacionesPrincipio: releases };
}

function relationTemplates() {
  return evidenciaCriterioTemplate.flatMap((item) =>
    item.criterios.map((criterio) => ({
      evidenciaId: item.evidenciaId,
      criterio,
      documento: evidenciasTemplate.find((evidencia) => evidencia.id === item.evidenciaId)?.descripcion ?? ""
    }))
  );
}

function buildBlankProject(cliente: string): Proyecto {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    nombre: `GISTM - ${cliente}`,
    cliente,
    fechaEvaluacion: now.slice(0, 10),
    createdAt: now,
    evidencias: evidenciasTemplate.map((item) => ({ ...item, responsable: "", disponible: "", referenciaDocumental: "" })),
    criteriosNava: Array.from(new Set(relationTemplates().map((item) => item.criterio))),
    brechas: relationTemplates().map((item) => ({
      ...item,
      cumplimiento: 0,
      plan: null,
      brechaPlan: "",
      responsableBrecha: "",
      fechaCompromiso: "",
      referenciaDocumental: ""
    }))
  };
}

function buildP25006Project(): Proyecto {
  return {
    ...p25006Real.project,
    createdAt: "2026-01-30T12:00:00.000Z",
    evidencias: p25006Real.evidencias,
    criteriosNava: Array.from(new Set(p25006Real.brechas.map((item) => item.criterio))),
    brechas: p25006Real.brechas
  };
}

function buildMmgLasBambasProject(): Proyecto {
  return {
    ...mmgLasBambasReal.project,
    createdAt: "2026-11-03T12:00:00.000Z",
    evidencias: mmgLasBambasReal.evidencias,
    criteriosNava: Array.from(new Set(mmgLasBambasReal.brechas.map((item) => item.criterio))),
    brechas: mmgLasBambasReal.brechas
  };
}

function mergeSeedProject(seed: Proyecto, saved: Proyecto): Proyecto {
  const savedEvidenceById = new Map(saved.evidencias.map((item) => [item.id, item]));
  const seedEvidenceById = new Map(seed.evidencias.map((item) => [item.id, item]));
  const evidencias = seed.evidencias.map((item) => ({ ...item, ...savedEvidenceById.get(item.id) }));
  for (const item of saved.evidencias) {
    if (!seedEvidenceById.has(item.id)) evidencias.push(item);
  }

  const keyOf = (item: Brecha) => `${item.evidenciaId}|${item.criterio}`;
  const savedBrechaByKey = new Map(saved.brechas.map((item) => [keyOf(item), item]));
  const seedBrechaKeys = new Set(seed.brechas.map(keyOf));
  const brechas = seed.brechas.map((item) => ({ ...item, ...savedBrechaByKey.get(keyOf(item)) }));
  for (const item of saved.brechas) {
    if (!seedBrechaKeys.has(keyOf(item))) brechas.push(item);
  }

  return {
    ...seed,
    ...saved,
    // The Excel seed is the source of truth for this demo's loaded scope.
    // Older browser storage can contain empty arrays from a blank project and
    // must not hide the three imported principles or their source records.
    principiosActivos: seed.principiosActivos?.length ? seed.principiosActivos : saved.principiosActivos,
    criteriosNava: Array.from(new Set([...(seed.criteriosNava ?? []), ...(saved.criteriosNava ?? [])])),
    evidencias,
    brechas
  };
}

function initialState() {
  const navigation = readInitialNavigation();
  return {
    role: navigation.view === "analista" ? ("analista" as Rol) : navigation.view === "revision" ? ("senior" as Rol) : ("cliente" as Rol),
    proyectos: [buildMmgLasBambasProject(), buildP25006Project()],
    currentProjectId: "mmg-lb-tsf1",
    selectedEvidenceId: null as number | null,
    selectedBrecha: navigation.view === "analista" ? navigation.brecha : null,
    view: navigation.view,
    analystCriterion: navigation.criterion,
    analystSubcriterion: navigation.subcriterion,
    dashboardFilters: defaultDashboardFilters,
    collapsedThemes: [],
    temas
  };
}

export const useProjectStore = create<ProjectState>()(
  persist(
    (set) => ({
      ...initialState(),
      setRole: (role) => set({ role, view: role === "analista" ? "analista" : role === "senior" ? "revision" : "resumen", selectedEvidenceId: null, selectedBrecha: null }),
      setView: (view) => set((state) => ({ view, role: view === "revision" ? "senior" : view === "analista" ? state.role === "senior" ? "senior" : "analista" : state.role === "senior" ? "senior" : "cliente" })),
      setAnalystLocation: (criterion, subcriterion = null) => set({ analystCriterion: criterion, analystSubcriterion: subcriterion }),
      setDashboardFilters: (patch) => set((state) => ({
        dashboardFilters: {
          warnings: { ...state.dashboardFilters.warnings, ...patch.warnings },
          documents: { ...state.dashboardFilters.documents, ...patch.documents },
          curve: { ...state.dashboardFilters.curve, ...patch.curve }
        }
      })),
      setCurrentProject: (projectId) => set({ currentProjectId: projectId, selectedEvidenceId: null, selectedBrecha: null }),
      createProject: (cliente) => {
        const project = buildBlankProject(cliente);
        set((state) => ({
          proyectos: [project, ...state.proyectos],
          currentProjectId: project.id,
          selectedEvidenceId: null,
          selectedBrecha: null,
          role: "cliente",
          view: "resumen",
          analystCriterion: null,
          analystSubcriterion: null
        }));
      },
      selectEvidence: (evidenceId) => set({ selectedEvidenceId: evidenceId, selectedBrecha: null }),
      selectBrecha: (brecha) => set({ selectedBrecha: brecha, selectedEvidenceId: null }),
      toggleTheme: (themeId) =>
        set((state) => ({
          collapsedThemes: state.collapsedThemes.includes(themeId)
            ? state.collapsedThemes.filter((item) => item !== themeId)
            : [...state.collapsedThemes, themeId]
        })),
      updateEvidence: (projectId, evidenceId, patch) =>
        set((state) => ({
          proyectos: state.proyectos.map((project) =>
            project.id === projectId
              ? {
                  ...withPrinciplePending(project, project.brechas.filter((item) => item.evidenciaId === evidenceId).map((item) => principleOf(item.criterio)).filter((item): item is string => item !== null)),
                  evidencias: project.evidencias.map((evidencia) => (evidencia.id === evidenceId ? { ...evidencia, ...patch } : evidencia))
                }
              : project
          )
        })),
      updateBrecha: (projectId, evidenciaId, criterio, patch) =>
        set((state) => ({
          proyectos: state.proyectos.map((project) =>
            project.id === projectId
              ? {
                  ...withPrinciplePending(project, [principleOf(criterio)].filter((item): item is string => item !== null)),
                  brechas: project.brechas.map((brecha) =>
                    brecha.evidenciaId === evidenciaId && brecha.criterio === criterio ? { ...brecha, ...patch } : brecha
                  )
                }
              : project
          )
        })),
      releasePrinciple: (projectId, principleId) =>
        set((state) => ({
          proyectos: state.proyectos.map((project) => project.id === projectId
            ? { ...project, liberacionesPrincipio: { ...(project.liberacionesPrincipio ?? {}), [principleId]: { liberado: true, fecha: new Date().toISOString(), actor: "Senior (demo)" } } }
            : project)
        })),
      markPrinciplePending: (projectId, principleId) =>
        set((state) => ({
          proyectos: state.proyectos.map((project) => project.id === projectId
            ? withPrinciplePending(project, [principleId])
            : project)
        })),
      addBrecha: (projectId, evidenciaId, criterio) =>
        set((state) => ({
          proyectos: state.proyectos.map((project) => {
            if (project.id !== projectId || project.brechas.some((brecha) => brecha.evidenciaId === evidenciaId && brecha.criterio === criterio)) return project;
            const evidencia = project.evidencias.find((item) => item.id === evidenciaId);
            if (!evidencia) return project;
            return {
              ...project,
              ...withPrinciplePending(project, [principleOf(criterio)].filter((item): item is string => item !== null)),
              criteriosNava: Array.from(new Set([...(project.criteriosNava ?? project.brechas.map((brecha) => brecha.criterio)), criterio])),
              brechas: [...project.brechas, {
                evidenciaId,
                documento: evidencia.descripcion,
                criterio,
                cumplimiento: null,
                plan: null,
                brechaPlan: "",
                responsableBrecha: "",
                fechaCompromiso: "",
                referenciaDocumental: ""
              }]
            };
          })
        })),
      removeBrecha: (projectId, evidenciaId, criterio) =>
        set((state) => ({
          proyectos: state.proyectos.map((project) => project.id === projectId
              ? {
                ...project,
                ...withPrinciplePending(project, [principleOf(criterio)].filter((item): item is string => item !== null)),
                criteriosNava: project.criteriosNava ?? Array.from(new Set(project.brechas.map((brecha) => brecha.criterio))),
                brechas: project.brechas.filter((brecha) => !(brecha.evidenciaId === evidenciaId && brecha.criterio === criterio))
              }
            : project),
          selectedBrecha: state.currentProjectId === projectId && state.selectedBrecha?.evidenciaId === evidenciaId && state.selectedBrecha.criterio === criterio
            ? null
            : state.selectedBrecha
        })),
      addBrechaFollowup: (projectId, evidenciaId, criterio, followup) =>
        set((state) => ({
          proyectos: state.proyectos.map((project) => project.id === projectId
              ? {
                ...project,
                ...withPrinciplePending(project, [principleOf(criterio)].filter((item): item is string => item !== null)),
                brechas: project.brechas.map((brecha) => brecha.evidenciaId === evidenciaId && brecha.criterio === criterio
                  ? { ...brecha, seguimientos: [...(brecha.seguimientos ?? []), { ...followup, id: crypto.randomUUID(), fecha: new Date().toISOString() }] }
                  : brecha)
              }
            : project)
        })),
      resetDemo: () => set(initialState())
    }),
    {
      name: "nava-gistm-demo-v7-project-edits",
      version: 9,
      migrate: (persistedState) => {
        const persisted = persistedState as Partial<Pick<ProjectState, "proyectos" | "currentProjectId">> | undefined;
        if (!persisted?.proyectos) return persistedState;

        const seededProjects = [buildMmgLasBambasProject(), buildP25006Project()];
        const seedById = new Map(seededProjects.map((project) => [project.id, project]));
        const proyectos = persisted.proyectos.map((saved) => {
          const seed = seedById.get(saved.id);
          return seed ? mergeSeedProject(seed, saved) : saved;
        });

        return { ...persisted, proyectos };
      },
      merge: (persistedState, currentState) => {
        const persisted = persistedState as Partial<Pick<ProjectState, "proyectos" | "currentProjectId">> | undefined;
        if (!persisted?.proyectos) return currentState;
        const savedById = new Map(persisted.proyectos.map((project) => [project.id, project]));
        const seededIds = new Set(currentState.proyectos.map((project) => project.id));
        const proyectos = currentState.proyectos.map((project) => {
          const saved = savedById.get(project.id);
          return saved ? mergeSeedProject(project, saved) : project;
        });
        for (const project of persisted.proyectos) {
          if (!seededIds.has(project.id)) proyectos.push(project);
        }
        return { ...currentState, ...persisted, proyectos };
      },
      partialize: (state) => ({ proyectos: state.proyectos, currentProjectId: state.currentProjectId })
    }
  )
);

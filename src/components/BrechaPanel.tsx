import { useEffect, useMemo, useState, type FormEvent } from "react";
import { formatPct, getSemaphore } from "../lib/semaphore";
import { useProjectStore } from "../store/useProjectStore";
import type { Brecha, BrechaKey, Cumplimiento, PlanAccion, Proyecto } from "../types";
import { DataNotice, MaterialIcon, StatusBadge } from "./ui/primitives";
import { getCriterionDetail, getCriterionRoot } from "../lib/aggregations";
import { getTopicForPrinciple } from "../lib/gistmCatalog";

const planOptions: Array<PlanAccion | ""> = ["", "Cumple", "Cumple con compromiso", "Cumple con plan", "Actualizar", "Modificar", "Recopilar/Elaborar", "No cumple", "NA"];
const pctOptions: Array<Cumplimiento> = [null, 0, 0.25, 0.5, 0.75, 1, "NA"];
const openPlans = new Set<PlanAccion>(["Actualizar", "Modificar", "Recopilar/Elaborar", "No cumple", "Cumple con compromiso", "Cumple con plan"]);

function parsePct(value: string): Cumplimiento {
  if (value === "") return null;
  if (value === "NA") return "NA";
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseDocumentNames(value?: string) {
  return (value ?? "").split(/\r?\n/).map((line) => line.replace(/^\s*[-•]\s*/, "").trim()).filter(Boolean);
}

function formatLocalDate(value: string) {
  return new Intl.DateTimeFormat("es-CL", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

export function BrechaPanel({ project, brechaKey, variant = "drawer", onClose }: {
  project: Proyecto;
  brechaKey: BrechaKey;
  variant?: "drawer" | "analyst";
  onClose?: () => void;
}) {
  const role = useProjectStore((state) => state.role);
  const { selectBrecha, updateBrecha, addBrechaFollowup } = useProjectStore();
  const brecha = project.brechas.find((item) => item && item.evidenciaId === brechaKey.evidenciaId && item.criterio === brechaKey.criterio);
  const evidencia = project.evidencias.find((item) => item && item.id === brechaKey.evidenciaId);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [validationAttempted, setValidationAttempted] = useState(false);
  const [baselineSelection, setBaselineSelection] = useState("");
  const [followupComment, setFollowupComment] = useState("");
  const pct = brecha && typeof brecha.cumplimiento === "number" ? brecha.cumplimiento : null;
  const semaforo = getSemaphore(pct);
  const relationKey = String(brechaKey.evidenciaId) + "|" + brechaKey.criterio;
  const requiresPlanDetails = Boolean(brecha?.plan && openPlans.has(brecha.plan));
  const missingResponsible = requiresPlanDetails && !brecha?.responsableBrecha?.trim();
  const missingDueDate = requiresPlanDetails && !brecha?.fechaCompromiso;
  const baselineApproved = Boolean(brecha?.lineaBaseAprobadaPor);
  const baseline = brecha?.cumplimientoBase ?? null;
  const activeUser = role === "senior" ? "Senior" : role === "cliente" ? "Cliente" : "Analista";
  const documentsCatalog = useMemo(() => {
    const names = project.brechas.flatMap((item) => [...(item.documentosRecibidos ?? []), ...parseDocumentNames(item.documentoRecibido)]);
    const catalog = Array.from(new Set(names)).sort((a, b) => a.localeCompare(b, "es"));
    return catalog.length ? catalog : project.evidencias.map((item) => item.descripcion);
  }, [project.brechas, project.evidencias]);
  const selectedDocuments = brecha?.documentosRecibidos ?? parseDocumentNames(brecha?.documentoRecibido);
  const planPctOptions: Array<number | "NA"> = baseline === "NA"
    ? ["NA"]
    : pctOptions.filter((item): item is number => typeof item === "number" && (typeof baseline !== "number" || item >= baseline));
  const baselineCandidate = parsePct(baselineSelection);

  useEffect(() => {
    setBaselineSelection(String(brecha?.cumplimientoBase ?? brecha?.cumplimiento ?? ""));
    setFollowupComment("");
    setValidationAttempted(false);
  }, [relationKey, brecha?.cumplimientoBase, brecha?.cumplimiento]);

  useEffect(() => {
    if (variant !== "analyst") return undefined;
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape") close(); };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [variant, onClose, selectBrecha, relationKey, missingResponsible, missingDueDate]);

  if (!brecha || !evidencia) return null;

  function close() {
    if (missingResponsible || missingDueDate) {
      setValidationAttempted(true);
      return;
    }
    if (onClose) onClose();
    else selectBrecha(null);
  }

  function update(patch: Partial<Brecha>) {
    if (!brecha) return;
    if (baselineApproved && typeof baseline === "number" && patch.cumplimiento !== undefined && patch.cumplimiento !== null && (typeof patch.cumplimiento !== "number" || patch.cumplimiento < baseline)) return;
    updateBrecha(project.id, brecha.evidenciaId, brecha.criterio, patch);
    setSavedAt(new Intl.DateTimeFormat("es-CL", { hour: "2-digit", minute: "2-digit" }).format(new Date()));
  }

  function approveBaseline() {
    if (!brecha || role !== "analista" || baselineCandidate === null) return;
    const current = brecha.cumplimiento;
    const nextCurrent = baselineCandidate === "NA"
      ? "NA"
      : typeof baselineCandidate === "number"
        ? typeof current === "number" ? Math.max(current, baselineCandidate) : baselineCandidate
        : current;
    update({
      cumplimientoBase: baselineCandidate,
      lineaBaseAprobadaPor: "Analista",
      lineaBaseAprobadaEn: new Date().toISOString(),
      cumplimiento: nextCurrent
    });
  }

  function saveFollowup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const comentario = followupComment.trim();
    if (!brecha || !comentario) return;
    addBrechaFollowup(project.id, brecha.evidenciaId, brecha.criterio, { autor: activeUser, comentario });
    setFollowupComment("");
    setSavedAt(new Intl.DateTimeFormat("es-CL", { hour: "2-digit", minute: "2-digit" }).format(new Date()));
  }

  const followups = [...(brecha.seguimientos ?? [])].sort((a, b) => b.fecha.localeCompare(a.fecha));
  return <>
    {variant === "analyst" && <button className="nava-ficha-scrim" type="button" aria-label="Cerrar ficha" onClick={close} />}
    <aside className={"nava-brecha-panel" + (variant === "analyst" ? " nava-brecha-panel--analyst" : "")} aria-label="Ficha de brecha">
      <header className="nava-ficha-header"><div><p className="nava-eyebrow">Ficha brecha{brecha.excelRow ? " · Fila Excel " + brecha.excelRow : ""}</p><h2>{brecha.criterio} · {evidencia.descripcion}</h2></div><button className="nava-icon-button nava-ficha-close" type="button" onClick={close} aria-label="Cerrar ficha"><MaterialIcon name="close" /></button></header>
      <div className="nava-ficha-scroll">
        <p className="gistm-ficha-location">Tema {getTopicForPrinciple(getCriterionRoot(brecha.criterio))?.id ?? "—"} · Principle {getCriterionRoot(brecha.criterio)} · Requirement {getCriterionDetail(brecha.criterio)} · Criterio NAVA {brecha.criterio}</p>
        {validationAttempted && (missingResponsible || missingDueDate) && <div className="nava-validation-error" role="alert"><MaterialIcon name="error" /><div><strong>Completa los datos obligatorios antes de cerrar</strong><span>{[missingResponsible ? "responsable de brecha" : "", missingDueDate ? "fecha de compromiso" : ""].filter(Boolean).join(" y ")} · requerido para el plan “{brecha.plan}”.</span></div></div>}
        <div className="nava-ficha-score" style={{ backgroundColor: semaforo.bg, color: semaforo.fg }}><StatusBadge value={pct} label={brecha.cumplimiento === null ? "Sin evaluar" : semaforo.label} /><strong>{brecha.cumplimiento === null ? "Sin evaluar" : formatPct(pct)}</strong><span>{brecha.plan ?? "Sin asignar"}</span></div>

        <section className="nava-ficha-section" aria-labelledby="nava-baseline-heading">
          <header className="nava-ficha-section__heading"><div><p className="nava-eyebrow">Parte 1</p><h3 id="nava-baseline-heading">Evaluación y línea base</h3></div><span className={baselineApproved ? "is-fixed" : "is-pending"}>{baselineApproved ? "Fija" : "Pendiente"}</span></header>
          <div className="nava-ficha-fields">
            <label className="nava-field"><span>Principio GISTM</span><input className="nava-field--readonly" value={"Principio " + getCriterionRoot(brecha.criterio)} readOnly /></label>
            <label className="nava-field"><span>Requisito GISTM</span><input className="nava-field--readonly nava-mono" value={getCriterionDetail(brecha.criterio)} readOnly /></label>
            <label className="nava-field"><span>Criterio NAVA</span><input className="nava-field--readonly nava-mono" value={brecha.criterio} readOnly /></label>
            <label className="nava-field"><span>Evidencia asociada</span><input className="nava-field--readonly" value={"E" + String(evidencia.id).padStart(2, "0") + " · " + evidencia.tipo} readOnly /></label>
            <label className="nava-field"><span>Cumplimiento línea base</span><select value={baselineApproved ? String(brecha.cumplimientoBase ?? "") : baselineSelection} disabled={baselineApproved} onChange={(event) => setBaselineSelection(event.target.value)}>{pctOptions.map((item) => <option key={String(item)} value={String(item ?? "")}>{item === null ? "Seleccionar" : item === "NA" ? "NA" : Math.round(item * 100) + "%"}</option>)}</select></label>
            <div className="nava-field"><span>Aprobación</span>{baselineApproved ? <div className="nava-approval-badge"><MaterialIcon name="verified" /><span>Aprobada por: {brecha.lineaBaseAprobadaPor}{brecha.lineaBaseAprobadaEn ? " · " + formatLocalDate(brecha.lineaBaseAprobadaEn) : ""}</span></div> : <button type="button" className="nava-button nava-baseline-approve" disabled={role !== "analista" || baselineCandidate === null} onClick={approveBaseline}><MaterialIcon name="verified" />Aprobar línea base</button>}</div>
            <label className="nava-field nava-field--full"><span>Documentos recibidos del catálogo</span><select multiple size={Math.min(6, Math.max(3, documentsCatalog.length))} value={selectedDocuments} disabled={baselineApproved} onChange={(event) => update({ documentosRecibidos: Array.from(event.currentTarget.selectedOptions, (option) => option.value) })}>{documentsCatalog.map((name) => <option key={name} value={name}>{name}</option>)}</select><small>{baselineApproved ? "Las asociaciones quedan fijas junto con la línea base." : "Puedes asociar varios documentos; la maqueta no carga archivos."}</small></label>
            <label className="nava-field nava-field--full"><span>Filtro N°1 · Semana 19/10/26</span><textarea rows={3} value={brecha.filtro ?? ""} disabled={baselineApproved} onChange={(event) => update({ filtro: event.target.value })} /></label>
          </div>
          {!baselineApproved && <DataNotice tone="info">Al aprobar, la evaluación y sus documentos asociados quedan fijos. Después se edita el plan de acción.</DataNotice>}
        </section>

        <section className="nava-ficha-section" aria-labelledby="nava-action-heading">
          <header className="nava-ficha-section__heading"><div><p className="nava-eyebrow">Parte 2 · Un plan por ficha</p><h3 id="nava-action-heading">Plan de acción y seguimiento</h3></div></header>
          <div className="nava-ficha-fields">
            <label className="nava-field"><span>Plan</span><select value={brecha.plan ?? ""} onChange={(event) => update({ plan: event.target.value ? event.target.value as PlanAccion : null, cumplimiento: event.target.value === "NA" ? "NA" : brecha.cumplimiento })}>{planOptions.map((item) => <option key={item || "empty"} value={item}>{item || "Sin asignar"}</option>)}</select></label>
            <label className="nava-field"><span>Avance del plan</span><select value={String(brecha.cumplimiento ?? "")} disabled={!baselineApproved || baseline === "NA"} onChange={(event) => update({ cumplimiento: parsePct(event.target.value) })}><option value="" disabled>Aprueba la línea base</option>{planPctOptions.map((item) => <option key={String(item)} value={String(item)}>{item === "NA" ? "NA" : Math.round(item * 100) + "%"}</option>)}</select><small>{typeof baseline === "number" ? "No puede quedar bajo la línea base de " + formatPct(baseline) + "." : "Primero registra y aprueba la línea base."}</small></label>
            <label className="nava-field"><span>Responsable brecha{requiresPlanDetails ? " *" : ""}</span><input value={brecha.responsableBrecha ?? ""} placeholder="Sin responsable" aria-invalid={validationAttempted && missingResponsible} aria-describedby={validationAttempted && missingResponsible ? "brecha-responsable-error" : undefined} onChange={(event) => update({ responsableBrecha: event.target.value })} />{requiresPlanDetails && <small className="nava-required-note">Obligatorio para planes abiertos</small>}{validationAttempted && missingResponsible && <small className="nava-field-error" id="brecha-responsable-error">Ingresa un responsable.</small>}</label>
            <label className="nava-field"><span>Fecha compromiso{requiresPlanDetails ? " *" : ""}</span><input type="date" value={brecha.fechaCompromiso ?? ""} aria-invalid={validationAttempted && missingDueDate} aria-describedby={validationAttempted && missingDueDate ? "brecha-fecha-error" : undefined} onChange={(event) => update({ fechaCompromiso: event.target.value })} />{requiresPlanDetails && <small className="nava-required-note">Obligatoria para planes abiertos</small>}{validationAttempted && missingDueDate && <small className="nava-field-error" id="brecha-fecha-error">Selecciona una fecha.</small>}</label>
            {brecha.plan && openPlans.has(brecha.plan) && !brecha.fechaCompromiso && <div className="nava-field-notice"><DataNotice>{project.fechasCompromisoSinteticas === false ? "La planilla no incluye fecha de compromiso. Al registrar una fecha real, esta brecha podrá aparecer en Warnings." : "Plan abierto sin fecha de compromiso. Warnings mostrará una fecha de ejemplo hasta que registres una fecha real."}</DataNotice></div>}
            <label className="nava-field nava-field--full"><span>Brecha / plan de acción para cumplimiento</span><textarea rows={4} value={brecha.brechaPlan ?? ""} onChange={(event) => update({ brechaPlan: event.target.value })} /></label>
            <label className="nava-field nava-field--full"><span>Referencia documental / respaldo interno</span><textarea rows={3} value={brecha.referenciaDocumental ?? ""} onChange={(event) => update({ referenciaDocumental: event.target.value })} /></label>
          </div>
        </section>

        <section className="nava-followups" aria-labelledby="nava-followups-title">
          <div className="nava-followups__heading"><div><p className="nava-eyebrow">Trazabilidad de la ficha</p><h3 id="nava-followups-title">Seguimiento</h3></div><span>{followups.length}</span></div>
          {followups.length ? <ol className="nava-followups__list">{followups.map((followup) => <li key={followup.id}><div><strong>{followup.autor}</strong><time dateTime={followup.fecha}>{formatLocalDate(followup.fecha)}</time></div><p>{followup.comentario}</p></li>)}</ol> : <p className="nava-followups__empty">Aún no hay notas de seguimiento para esta ficha.</p>}
          <form className="nava-followup-form" onSubmit={saveFollowup}>
            <p className="nava-followup-author"><MaterialIcon name="person" />Autor automático: <strong>{activeUser}</strong> · fecha y hora automáticas</p>
            <label className="nava-field"><span>Comentario</span><textarea rows={3} value={followupComment} onChange={(event) => setFollowupComment(event.target.value)} placeholder="Avance, acuerdo o próximo paso" required /></label>
            <button type="submit" className="nava-button" disabled={!followupComment.trim()}><MaterialIcon name="add_comment" />Registrar nota</button>
          </form>
        </section>
      </div>
      <footer className="nava-ficha-footer"><span><MaterialIcon name="edit_note" />{savedAt ? "Guardado localmente · " + savedAt : "Los cambios se guardan al editar"}</span><button type="button" className="nava-button" onClick={close}>Listo</button></footer>
    </aside>
  </>;
}

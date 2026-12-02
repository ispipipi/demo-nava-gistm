import { useMemo, useState } from "react";
import { getCriterionRoot, getCriterionDetail } from "../lib/aggregations";
import { getCriterionLabel } from "../lib/criterionLabels";
import type { BrechaKey, Proyecto } from "../types";
import { EmptyState, MaterialIcon } from "./ui/primitives";

const principles = Array.from({ length: 15 }, (_, index) => String(index + 1));

export function PrincipleDocumentMatrix({ project, onOpenAnalyst }: {
  project: Proyecto;
  onOpenAnalyst: (principle: string, requirement?: string | null, brecha?: BrechaKey) => void;
}) {
  const [query, setQuery] = useState("");
  const documents = useMemo(() => project.evidencias
    .filter((item) => `${item.id} ${item.descripcion} ${item.tipo}`.toLocaleLowerCase("es").includes(query.trim().toLocaleLowerCase("es")))
    .slice()
    .sort((a, b) => a.id - b.id), [project.evidencias, query]);

  const linksByPrincipleAndDocument = useMemo(() => {
    const links = new Map<string, typeof project.brechas>();
    for (const brecha of project.brechas) {
      const principle = getCriterionRoot(brecha.criterio);
      const key = `${principle}|${brecha.evidenciaId}`;
      links.set(key, [...(links.get(key) ?? []), brecha]);
    }
    return links;
  }, [project.brechas]);

  const linkedCells = principles.reduce((count, principle) => count + documents.filter((document) => linksByPrincipleAndDocument.has(`${principle}|${document.id}`)).length, 0);
  const principlesWithLinks = principles.filter((principle) => documents.some((document) => linksByPrincipleAndDocument.has(`${principle}|${document.id}`))).length;

  return <div className="nava-view nava-document-principle-view">
    <header className="nava-page-heading">
      <div><p className="nava-eyebrow">Gerencia · Matriz de vínculos</p><h1>Matriz tipo buscaminas</h1><p>Relación entre los principios GISTM y los documentos del proyecto. Cada cruce indica si hay un vínculo registrado; no muestra porcentajes.</p></div>
    </header>

    <section className="nava-matrix-overview" aria-label="Resumen de cobertura documental">
      <article><span>Principios con vínculos</span><strong>{principlesWithLinks}<small> / 15</small></strong></article>
      <article><span>Documentos del proyecto</span><strong>{project.evidencias.length}</strong></article>
      <article><span>Cruces con vínculo</span><strong>{linkedCells}</strong></article>
    </section>

    <section className="nava-panel nava-principle-document-panel">
      <div className="nava-matrix-toolbar">
        <label className="nava-matrix-search"><MaterialIcon name="search" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar documento o ID…" aria-label="Buscar documentos en la matriz" /></label>
        <div className="nava-matrix-legend" aria-label="Leyenda de la matriz">
          <span><i className="has-link"><MaterialIcon name="check" /></i>Vínculo registrado</span>
          <span><i className="no-link">·</i>Sin vínculo</span>
        </div>
      </div>
      {documents.length === 0 ? <EmptyState title="No hay documentos para mostrar" detail="Cambia la búsqueda para ver la matriz de vínculos." /> : <div className="nava-principle-document-scroll" role="region" aria-label="Matriz desplazable de principios y documentos" tabIndex={0}>
        <table className="nava-principle-document-table" style={{ minWidth: `${250 + documents.length * 94}px` }}>
          <thead><tr><th scope="col" className="nava-matrix-principle-head">Principio GISTM</th>{documents.map((document) => <th scope="col" key={document.id} title={document.descripcion}><span className="nava-matrix-document-code">E{String(document.id).padStart(2, "0")}</span><span className="nava-matrix-document-name">{document.descripcion}</span><small>{document.tipo}</small></th>)}</tr></thead>
          <tbody>{principles.map((principle) => {
            const relatedCount = documents.filter((document) => linksByPrincipleAndDocument.has(`${principle}|${document.id}`)).length;
            return <tr key={principle}>
              <th scope="row" className="nava-matrix-principle"><span>P{principle}</span><strong>{getCriterionLabel(principle)}</strong><small>{relatedCount} documentos vinculados</small></th>
              {documents.map((document) => {
                const matches = linksByPrincipleAndDocument.get(`${principle}|${document.id}`) ?? [];
                const match = matches[0];
                return <td key={document.id}>
                  {match ? <button type="button" className="nava-matrix-cell has-link" aria-label={`Principio ${principle}, ${document.descripcion}: ${matches.length} vínculos registrados. Abrir detalle.`} title={`${matches.length} ${matches.length === 1 ? "vínculo" : "vínculos"} registrado(s) · abrir detalle`} onClick={() => onOpenAnalyst(principle, getCriterionDetail(match.criterio), { evidenciaId: match.evidenciaId, criterio: match.criterio })}><MaterialIcon name="check" />{matches.length > 1 && <small>{matches.length}</small>}</button> : <span className="nava-matrix-cell no-link" aria-label={`Principio ${principle}, ${document.descripcion}: sin vínculo registrado`} title="Sin vínculo registrado">·</span>}
                </td>;
              })}
            </tr>;
          })}</tbody>
        </table>
      </div>}
      <p className="nava-matrix-footnote"><MaterialIcon name="info" />La matriz refleja las asociaciones cargadas actualmente en el proyecto. Un espacio vacío significa que no hay un vínculo registrado en los datos disponibles.</p>
    </section>
  </div>;
}

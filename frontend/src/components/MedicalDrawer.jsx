import { useEffect, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  BookOpen,
  Calendar,
  ClipboardList,
  ExternalLink,
  FlaskConical,
  Loader2,
  Pill,
  Stethoscope,
  X,
} from 'lucide-react';

function formatDate(d) {
  if (!d) return '—';
  return String(d).slice(0, 10);
}

const KIND_LABELS = {
  consulta: 'Detalle de consulta',
  diagnostico: 'Diagnóstico',
  medicamento: 'Medicamento',
  laboratorio: 'Prueba de laboratorio / Signo',
  procedimiento: 'Procedimiento clínico',
  inec: 'Diagnóstico CIE-10 (Ecuador)',
};

export default function MedicalDrawer({ target, onClose, onSelectTerm }) {
  const [encDetail, setEncDetail] = useState(null);
  const [loadingEnc, setLoadingEnc] = useState(false);

  const [explain, setExplain] = useState(null);
  const [loadingExplain, setLoadingExplain] = useState(false);

  useEffect(() => {
    if (!target) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [target, onClose]);

  useEffect(() => {
    if (!target) return;
    let active = true;

    // 1. If an encounterId is attached, fetch everything that happened during THAT exact visit
    if (target.encounterId) {
      setLoadingEnc(true);
      setEncDetail(null);
      fetch(`/api/encounters/${encodeURIComponent(target.encounterId)}`)
        .then((r) => r.json())
        .then((d) => {
          if (!active) return;
          setEncDetail(d);
          setLoadingEnc(false);
        })
        .catch(() => {
          if (active) setLoadingEnc(false);
        });
    } else {
      setEncDetail(null);
      setLoadingEnc(false);
    }

    // 2. Fetch Spanish medical explanation (Wikipedia ES + MedlinePlus NIH + INEC + related PubMed cases)
    if (target.term) {
      setLoadingExplain(true);
      setExplain(null);
      const params = new URLSearchParams({ term: target.term, kind: target.kind || '' });
      fetch(`/api/explain?${params.toString()}`)
        .then((r) => r.json())
        .then((d) => {
          if (!active) return;
          setExplain(d);
          setLoadingExplain(false);
        })
        .catch(() => {
          if (active) setLoadingExplain(false);
        });
    } else {
      setExplain(null);
      setLoadingExplain(false);
    }

    return () => {
      active = false;
    };
  }, [target]);

  if (!target) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div className="fixed inset-0 bg-slate-900/35 backdrop-blur-[1px]" onClick={onClose} />

      {/* Drawer panel */}
      <aside className="relative z-10 flex h-full w-full max-w-xl flex-col bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-4">
          <div className="min-w-0">
            <span className="inline-block rounded-md bg-teal-100 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-teal-800">
              {KIND_LABELS[target.kind] || 'Información médica'}
            </span>
            <h2 className="mt-1.5 text-lg font-bold leading-snug text-slate-900">
              {target.title || target.term}
            </h2>
            {target.subtitle && <p className="mt-0.5 text-xs text-slate-600">{target.subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            aria-label="Cerrar panel"
            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-200 hover:text-slate-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-6 overflow-y-auto p-5">
          {/* Section A: What happened in THIS exact visit (when clicking an encounter) */}
          {target.encounterId && (
            <div className="space-y-4 rounded-2xl border border-teal-200 bg-teal-50/40 p-4">
              <div className="flex items-center gap-2 text-sm font-bold text-teal-900">
                <Calendar className="h-4 w-4 text-teal-700" />
                Qué se hizo en esta consulta / ingreso
              </div>

              {loadingEnc ? (
                <div className="flex items-center gap-2 text-xs text-slate-600">
                  <Loader2 className="h-4 w-4 animate-spin text-teal-600" />
                  Cargando medicamentos, diagnósticos y laboratorios de esta visita...
                </div>
              ) : encDetail ? (
                <div className="space-y-3 text-xs">
                  {encDetail.diagnoses?.length > 0 && (
                    <div>
                      <div className="mb-1.5 flex items-center gap-1.5 font-semibold text-slate-700">
                        <Stethoscope className="h-3.5 w-3.5 text-teal-600" />
                        Diagnósticos de esta visita ({encDetail.diagnoses.length})
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {encDetail.diagnoses.map((d, i) => (
                          <button
                            key={i}
                            onClick={() =>
                              onSelectTerm?.({
                                term: d.description || d.code,
                                title: d.description || d.code,
                                subtitle: `${d.code_system || ''} ${d.code || ''}`.trim(),
                                kind: 'diagnostico',
                              })
                            }
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-left font-medium text-slate-800 transition hover:border-teal-400 hover:bg-teal-50"
                          >
                            {d.description || d.code}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {encDetail.medications?.length > 0 && (
                    <div>
                      <div className="mb-1.5 flex items-center gap-1.5 font-semibold text-slate-700">
                        <Pill className="h-3.5 w-3.5 text-teal-600" />
                        Medicamentos recetados aquí ({encDetail.medications.length})
                      </div>
                      <div className="max-h-40 space-y-1 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2">
                        {encDetail.medications.map((m, i) => (
                          <button
                            key={i}
                            onClick={() =>
                              onSelectTerm?.({
                                term: m.drug,
                                title: m.drug,
                                subtitle: [m.dose, m.route].filter(Boolean).join(' · '),
                                kind: 'medicamento',
                              })
                            }
                            className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1 text-left transition hover:bg-teal-50"
                          >
                            <span className="font-medium text-slate-900">{m.drug}</span>
                            <span className="shrink-0 text-[11px] text-slate-500">
                              {[m.dose, m.route].filter(Boolean).join(' · ')}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {encDetail.procedures?.length > 0 && (
                    <div>
                      <div className="mb-1.5 flex items-center gap-1.5 font-semibold text-slate-700">
                        <ClipboardList className="h-3.5 w-3.5 text-teal-600" />
                        Procedimientos realizados ({encDetail.procedures.length})
                      </div>
                      <div className="space-y-1">
                        {encDetail.procedures.map((pr, i) => (
                          <button
                            key={i}
                            onClick={() =>
                              onSelectTerm?.({
                                term: pr.description || pr.code,
                                title: pr.description || pr.code,
                                subtitle: `Fecha: ${formatDate(pr.proc_date)}`,
                                kind: 'procedimiento',
                              })
                            }
                            className="block w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-left font-medium text-slate-800 transition hover:border-teal-400 hover:bg-teal-50"
                          >
                            {pr.description || pr.code}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {encDetail.labs?.length > 0 && (
                    <div>
                      <div className="mb-1.5 flex items-center gap-1.5 font-semibold text-slate-700">
                        <FlaskConical className="h-3.5 w-3.5 text-teal-600" />
                        Laboratorios / Signos de esta visita ({encDetail.labs.length})
                      </div>
                      <div className="max-h-40 space-y-1 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2">
                        {encDetail.labs.slice(0, 30).map((l, i) => {
                          const isAbn = (l.flag || '').toLowerCase().includes('alterado') || (l.flag || '').toLowerCase().includes('abnormal');
                          return (
                            <button
                              key={i}
                              onClick={() =>
                                onSelectTerm?.({
                                  term: l.name,
                                  title: l.name,
                                  subtitle: `Resultado: ${l.value} ${l.unit || ''}`,
                                  kind: 'laboratorio',
                                })
                              }
                              className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1 text-left transition hover:bg-teal-50 ${
                                isAbn ? 'bg-amber-50' : ''
                              }`}
                            >
                              <span className="font-medium text-slate-900">{l.name}</span>
                              <span className="shrink-0 font-semibold text-slate-700">
                                {l.value} {l.unit || ''}
                                {isAbn && <AlertCircle className="ml-1 inline h-3 w-3 text-amber-600" />}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {!encDetail.diagnoses?.length &&
                    !encDetail.medications?.length &&
                    !encDetail.procedures?.length &&
                    !encDetail.labs?.length && (
                      <p className="text-slate-600">
                        Esta consulta no tuvo recetas ni laboratorios adicionales asociados.
                      </p>
                    )}
                </div>
              ) : null}
            </div>
          )}

          {/* Section B: Medical Explanation in Spanish */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <BookOpen className="h-4 w-4 text-teal-600" />
              Explicación médica y profundización
            </div>

            {loadingExplain ? (
              <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
                <Loader2 className="h-4 w-4 animate-spin text-teal-600" />
                Buscando explicación médica en español...
              </div>
            ) : !explain ? null : (
              <div className="space-y-4">
                {explain.medline && (
                  <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-4">
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase tracking-wide text-sky-800">
                        {explain.medline.source} — {explain.medline.title}
                      </span>
                      {explain.medline.url && (
                        <a
                          href={explain.medline.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-sky-700 hover:underline"
                        >
                          Leer guía <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                    <p className="text-sm leading-relaxed text-slate-800 whitespace-pre-line">
                      {explain.medline.summary}
                    </p>
                  </div>
                )}

                {explain.wiki ? (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase tracking-wide text-slate-600">
                        {explain.wiki.source} — {explain.wiki.title}
                      </span>
                      {explain.wiki.url && (
                        <a
                          href={explain.wiki.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-slate-800"
                        >
                          Artículo completo <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                    <p className="text-sm leading-relaxed text-slate-800 whitespace-pre-line">
                      {explain.wiki.extract}
                    </p>
                  </div>
                ) : (
                  !explain.medline && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
                      No encontramos un artículo enciclopédico exacto para &quot;{explain.clean_term}&quot;. Puedes buscarlo directamente en{' '}
                      <a
                        href={`https://es.wikipedia.org/w/index.php?search=${encodeURIComponent(explain.clean_term)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="font-medium text-teal-700 underline"
                      >
                        Wikipedia en español
                      </a>{' '}
                      o en{' '}
                      <a
                        href={`https://medlineplus.gov/spanish/search/?query=${encodeURIComponent(explain.clean_term)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="font-medium text-teal-700 underline"
                      >
                        MedlinePlus (NIH)
                      </a>
                      .
                    </div>
                  )
                )}

                {/* INEC Ecuador context */}
                {explain.inec && (
                  <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-4">
                    <div className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-indigo-800">
                      <BarChart3 className="h-4 w-4" />
                      Frecuencia en hospitales de Ecuador (INEC 2024)
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-lg bg-white p-2">
                        <div className="text-base font-bold text-slate-900">
                          {explain.inec.egresos.toLocaleString('es-EC')}
                        </div>
                        <div className="text-[11px] text-slate-500">Egresos 2024</div>
                      </div>
                      <div className="rounded-lg bg-white p-2">
                        <div className="text-base font-bold text-teal-700">
                          {explain.inec.promedio_estancia} d
                        </div>
                        <div className="text-[11px] text-slate-500">Estancia media</div>
                      </div>
                      <div className="rounded-lg bg-white p-2">
                        <div className="text-base font-bold text-rose-700">
                          {explain.inec.tasa_mortalidad_pct}%
                        </div>
                        <div className="text-[11px] text-slate-500">Mortalidad</div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Related Real Cases from PubMed */}
                {explain.related_cases?.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
                      Casos clínicos reales relacionados (PubMed)
                    </div>
                    <div className="space-y-2">
                      {explain.related_cases.map((rc) => (
                        <a
                          key={rc.id}
                          href={rc.pmid ? `https://pubmed.ncbi.nlm.nih.gov/${rc.pmid}/` : '#'}
                          target="_blank"
                          rel="noreferrer"
                          className="block rounded-xl border border-slate-200 bg-white p-3 transition hover:border-teal-400 hover:bg-teal-50/40"
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                            <span>
                              {rc.pub_date || 'PubMed'} {rc.age ? `· ${rc.age}` : ''} {rc.gender ? `· ${rc.gender}` : ''}
                            </span>
                            <ExternalLink className="h-3 w-3 shrink-0 text-teal-600" />
                          </div>
                          <div className="mt-1 text-xs font-semibold text-slate-900">
                            {rc.title_es || rc.title}
                          </div>
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}

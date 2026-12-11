import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  ChevronRight,
  ClipboardList,
  FlaskConical,
  Pill,
  Search,
  Stethoscope,
  User,
} from 'lucide-react';
import MedicalDrawer from './MedicalDrawer.jsx';

function StatusBadge({ status }) {
  const s = (status || '').toLowerCase();
  if (s.includes('fallecido')) {
    return (
      <span className="inline-flex items-center rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-medium text-rose-700 ring-1 ring-rose-200">
        {status}
      </span>
    );
  }
  if (s.includes('activo')) {
    return (
      <span className="inline-flex items-center rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-medium text-teal-700 ring-1 ring-teal-200">
        {status}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200">
      {status || 'Alta / Vivo'}
    </span>
  );
}

function SourceBadge({ source }) {
  if (source === 'mimic') {
    return (
      <span className="inline-flex items-center rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
        Hospital / UCI
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-md bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-700">
      Seguimiento largo plazo
    </span>
  );
}

function formatDate(d) {
  if (!d) return '—';
  return String(d).slice(0, 10);
}

export default function PatientsView() {
  const [source, setSource] = useState('');
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [patients, setPatients] = useState([]);
  const [total, setTotal] = useState(0);
  const [loadingList, setLoadingList] = useState(true);

  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [section, setSection] = useState('evolucion');
  const [labFilter, setLabFilter] = useState('');
  const [onlyAbnormal, setOnlyAbnormal] = useState(false);
  const [drawerTarget, setDrawerTarget] = useState(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query.trim()), 250);
    return () => clearTimeout(t);
  }, [query]);

  useEffect(() => {
    let active = true;
    setLoadingList(true);
    const params = new URLSearchParams({ limit: '100', offset: '0' });
    if (source) params.set('source', source);
    if (debouncedQuery) params.set('q', debouncedQuery);

    fetch(`/api/patients?${params.toString()}`)
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        const items = data.items || [];
        setPatients(items);
        setTotal(data.total || items.length);
        setLoadingList(false);
        if (items.length > 0 && (!selectedId || !items.some((p) => p.id === selectedId))) {
          setSelectedId(items[0].id);
        }
      })
      .catch(() => {
        if (active) setLoadingList(false);
      });
    return () => {
      active = false;
    };
  }, [source, debouncedQuery]);

  useEffect(() => {
    if (!selectedId) return;
    let active = true;
    setLoadingDetail(true);
    setLabFilter('');
    setOnlyAbnormal(false);

    fetch(`/api/patients/${encodeURIComponent(selectedId)}`)
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        setDetail(data);
        setLoadingDetail(false);
      })
      .catch(() => {
        if (active) setLoadingDetail(false);
      });
    return () => {
      active = false;
    };
  }, [selectedId]);

  const filteredLabs = (detail?.labs || []).filter((l) => {
    const fl = (l.flag || '').toLowerCase();
    if (onlyAbnormal && !(fl.includes('abnormal') || fl.includes('alterado'))) {
      return false;
    }
    if (labFilter && !(l.name || '').toLowerCase().includes(labFilter.toLowerCase())) {
      return false;
    }
    return true;
  });

  const sections = [
    { id: 'evolucion', label: 'Evolución', count: detail?.encounters?.length || 0, icon: Calendar },
    { id: 'diagnosticos', label: 'Diagnósticos', count: detail?.diagnoses?.length || 0, icon: Stethoscope },
    { id: 'medicamentos', label: 'Medicamentos', count: detail?.medications?.length || 0, icon: Pill },
    { id: 'laboratorios', label: 'Laboratorios', count: detail?.labs?.length || 0, icon: FlaskConical },
    { id: 'procedimientos', label: 'Procedimientos', count: detail?.procedures?.length || 0, icon: ClipboardList },
  ];

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-teal-200 bg-teal-50/70 px-4 py-3 text-sm text-teal-900">
        <strong>Cómo usar esta vista:</strong> 1) Elige un paciente a la izquierda. 2) A la derecha explora su evolución, diagnósticos, recetas y laboratorios. <strong>Haz clic en cualquier consulta, enfermedad, medicamento o examen</strong> para ver qué se hizo exactamente y leer una explicación médica completa en español.
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Patient selector */}
        <aside className="flex flex-col rounded-2xl border border-slate-200 bg-white shadow-sm lg:col-span-4">
          <div className="space-y-3 border-b border-slate-100 p-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar enfermedad o medicamento..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder-slate-400 focus:border-teal-500 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                { id: '', label: 'Todos' },
                { id: 'mimic', label: 'Hospital / UCI (MIMIC)' },
                { id: 'synthea', label: 'Largo plazo (Synthea)' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => setSource(opt.id)}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                    source === opt.id
                      ? 'bg-teal-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="text-xs text-slate-500">
              {loadingList ? 'Cargando pacientes...' : `Mostrando ${patients.length} de ${total} expedientes`}
            </div>
          </div>

          <div className="max-h-[680px] divide-y divide-slate-100 overflow-y-auto">
            {!loadingList && patients.length === 0 && (
              <div className="p-6 text-center text-sm text-slate-500">
                No se encontraron pacientes con ese filtro.
              </div>
            )}
            {patients.map((p) => {
              const active = p.id === selectedId;
              return (
                <button
                  key={p.id}
                  onClick={() => setSelectedId(p.id)}
                  className={`w-full p-4 text-left transition ${
                    active ? 'bg-teal-50/80 ring-1 ring-inset ring-teal-300' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-semibold text-slate-900">{p.display_name}</div>
                    <SourceBadge source={p.source} />
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                    <span>
                      {p.gender || 'N/D'} · {p.age ?? '—'} años
                    </span>
                    <StatusBadge status={p.status} />
                  </div>
                  {p.primary_diagnosis && (
                    <div className="mt-2 line-clamp-1 text-xs text-slate-700">
                      <span className="font-medium text-slate-500">Dx principal:</span> {p.primary_diagnosis}
                    </div>
                  )}
                  <div className="mt-2 flex gap-3 text-[11px] text-slate-500">
                    <span>{p.encounters_count} consultas</span>
                    <span>{p.diagnoses_count} dx</span>
                    <span>{p.medications_count} recetas</span>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Right: Clinical detail */}
        <section className="rounded-2xl border border-slate-200 bg-white shadow-sm lg:col-span-8">
          {loadingDetail || !detail?.patient ? (
            <div className="flex h-96 items-center justify-center text-sm text-slate-500">
              {loadingDetail ? 'Cargando expediente clínico...' : 'Selecciona un paciente para ver su historial.'}
            </div>
          ) : (
            <div className="flex flex-col">
              {/* Patient Header */}
              <div className="border-b border-slate-100 p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-teal-100 text-teal-700">
                      <User className="h-6 w-6" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-xl font-bold text-slate-900">{detail.patient.display_name}</h2>
                        <SourceBadge source={detail.patient.source} />
                        <StatusBadge status={detail.patient.status} />
                      </div>
                      <p className="mt-0.5 text-sm text-slate-600">
                        {detail.patient.gender || 'N/D'} · {detail.patient.age ?? '—'} años
                        {detail.patient.primary_diagnosis ? ` · ${detail.patient.primary_diagnosis}` : ''}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Inner section tabs */}
                <div className="mt-5 flex flex-wrap gap-2">
                  {sections.map((s) => {
                    const Icon = s.icon;
                    const isActive = section === s.id;
                    return (
                      <button
                        key={s.id}
                        onClick={() => setSection(s.id)}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-medium transition ${
                          isActive
                            ? 'bg-slate-900 text-white shadow-xs'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                        <span>{s.label}</span>
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-xs ${
                            isActive ? 'bg-white/20 text-white' : 'bg-white text-slate-600'
                          }`}
                        >
                          {s.count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Section Body */}
              <div className="max-h-[600px] overflow-y-auto p-5">
                {section === 'evolucion' && (
                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                      Cronología de consultas, ingresos y evolución
                    </h3>
                    {detail.encounters.length === 0 ? (
                      <p className="text-sm text-slate-500">Sin registros de evolución.</p>
                    ) : (
                      <ol className="relative ml-3 space-y-4 border-l-2 border-teal-200 pl-6">
                        {detail.encounters.map((enc, idx) => (
                          <li key={`${enc.id}-${idx}`} className="relative">
                            <span className="absolute -left-[31px] top-5 h-3 w-3 rounded-full border-2 border-white bg-teal-500" />
                            <button
                              type="button"
                              onClick={() =>
                                setDrawerTarget({
                                  encounterId: enc.id,
                                  term: enc.reason || '',
                                  title: enc.reason || 'Consulta / Atención hospitalaria',
                                  subtitle: `${formatDate(enc.start_date)}${enc.encounter_type ? ` · ${enc.encounter_type}` : ''}${enc.outcome ? ` · ${enc.outcome}` : ''}`,
                                  kind: 'consulta',
                                })
                              }
                              className="group w-full rounded-xl border border-slate-100 bg-slate-50/70 p-4 text-left transition hover:border-teal-300 hover:bg-teal-50/50 hover:shadow-xs"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-teal-700">
                                  {formatDate(enc.start_date)}
                                  {enc.end_date && formatDate(enc.end_date) !== formatDate(enc.start_date)
                                    ? ` → ${formatDate(enc.end_date)}`
                                    : ''}
                                </span>
                                {enc.encounter_type && (
                                  <span className="rounded-md bg-white px-2 py-0.5 text-xs font-medium text-slate-700 ring-1 ring-slate-200">
                                    {enc.encounter_type}
                                  </span>
                                )}
                              </div>
                              <div className="mt-1.5 flex items-center justify-between gap-2">
                                <div className="font-medium text-slate-900 group-hover:text-teal-900">
                                  {enc.reason || 'Consulta / Atención hospitalaria'}
                                </div>
                                <span className="inline-flex shrink-0 items-center gap-0.5 text-xs font-medium text-teal-700 opacity-80 group-hover:opacity-100">
                                  Ver detalle <ChevronRight className="h-3.5 w-3.5" />
                                </span>
                              </div>
                              <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                                {enc.location && <span>Lugar: {enc.location}</span>}
                                {enc.outcome && (
                                  <span>
                                    <strong>Resultado / Egreso:</strong> {enc.outcome}
                                  </span>
                                )}
                              </div>
                            </button>
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>
                )}

                {section === 'diagnosticos' && (
                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                      Diagnósticos registrados ({detail.diagnoses.length})
                    </h3>
                    <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                      {detail.diagnoses.map((d, idx) => (
                        <button
                          type="button"
                          key={`${d.code}-${idx}`}
                          onClick={() =>
                            setDrawerTarget({
                              term: d.description || d.code,
                              title: d.description || d.code,
                              subtitle: `${d.code_system ? `${d.code_system} ` : ''}${d.code || ''}`,
                              kind: 'diagnostico',
                            })
                          }
                          className="group flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-sm transition hover:bg-teal-50/50"
                        >
                          <div>
                            <div className="font-medium text-slate-900 group-hover:text-teal-900">
                              {d.description || d.code}
                            </div>
                            <div className="text-xs text-slate-500">
                              {d.code_system ? `${d.code_system} ` : ''}
                              {d.code}
                              {d.start_date ? ` · Desde ${formatDate(d.start_date)}` : ''}
                              {d.end_date ? ` hasta ${formatDate(d.end_date)}` : ''}
                            </div>
                          </div>
                          <span className="inline-flex shrink-0 items-center gap-0.5 text-xs font-medium text-teal-700">
                            Explicar <ChevronRight className="h-3.5 w-3.5" />
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {section === 'medicamentos' && (
                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                      Medicamentos recetados y administrados ({detail.medications.length})
                    </h3>
                    {detail.medications.length === 0 ? (
                      <p className="text-sm text-slate-500">No hay medicamentos registrados para este paciente.</p>
                    ) : (
                      <div className="overflow-x-auto rounded-xl border border-slate-200">
                        <table className="w-full text-left text-sm">
                          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                            <tr>
                              <th className="px-4 py-2.5">Medicamento</th>
                              <th className="px-4 py-2.5">Dosis / Vía</th>
                              <th className="px-4 py-2.5">Fechas</th>
                              <th className="px-4 py-2.5">Motivo</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {detail.medications.map((m, idx) => (
                              <tr
                                key={`${m.drug}-${idx}`}
                                onClick={() =>
                                  setDrawerTarget({
                                    term: m.drug,
                                    title: m.drug,
                                    subtitle: [m.dose, m.route, m.reason].filter(Boolean).join(' · '),
                                    kind: 'medicamento',
                                  })
                                }
                                className="cursor-pointer transition hover:bg-teal-50/50"
                              >
                                <td className="px-4 py-2.5 font-medium text-teal-900 underline decoration-teal-300 underline-offset-2">
                                  {m.drug}
                                </td>
                                <td className="px-4 py-2.5 text-slate-600">
                                  {[m.dose, m.route].filter(Boolean).join(' · ') || '—'}
                                </td>
                                <td className="whitespace-nowrap px-4 py-2.5 text-xs text-slate-500">
                                  {formatDate(m.start_date)}
                                  {m.end_date ? ` → ${formatDate(m.end_date)}` : ''}
                                </td>
                                <td className="px-4 py-2.5 text-xs text-slate-600">{m.reason || '—'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                {section === 'laboratorios' && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                        Laboratorios y signos vitales ({filteredLabs.length})
                      </h3>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={labFilter}
                          onChange={(e) => setLabFilter(e.target.value)}
                          placeholder="Filtrar prueba (ej. glucosa, hemoglobina)..."
                          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs focus:border-teal-500 focus:outline-none"
                        />
                        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700">
                          <input
                            type="checkbox"
                            checked={onlyAbnormal}
                            onChange={(e) => setOnlyAbnormal(e.target.checked)}
                            className="rounded text-teal-600"
                          />
                          Solo alterados
                        </label>
                      </div>
                    </div>

                    {filteredLabs.length === 0 ? (
                      <p className="text-sm text-slate-500">No hay resultados con ese filtro.</p>
                    ) : (
                      <div className="overflow-x-auto rounded-xl border border-slate-200">
                        <table className="w-full text-left text-sm">
                          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                            <tr>
                              <th className="px-4 py-2.5">Fecha</th>
                              <th className="px-4 py-2.5">Prueba / Signo</th>
                              <th className="px-4 py-2.5">Resultado</th>
                              <th className="px-4 py-2.5">Referencia</th>
                              <th className="px-4 py-2.5">Estado</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {filteredLabs.map((l, idx) => {
                              const fl = (l.flag || '').toLowerCase();
                              const isAbn = fl.includes('abnormal') || fl.includes('alterado');
                              return (
                                <tr
                                  key={`${l.name}-${idx}`}
                                  onClick={() =>
                                    setDrawerTarget({
                                      term: l.name,
                                      title: l.name,
                                      subtitle: `Resultado: ${l.value} ${l.unit || ''}${l.ref_low || l.ref_high ? ` (Ref: ${l.ref_low || ''} – ${l.ref_high || ''})` : ''}`,
                                      kind: 'laboratorio',
                                    })
                                  }
                                  className={`cursor-pointer transition hover:bg-teal-50/50 ${isAbn ? 'bg-amber-50/50' : ''}`}
                                >
                                  <td className="whitespace-nowrap px-4 py-2 text-xs text-slate-500">
                                    {formatDate(l.chart_date)}
                                  </td>
                                  <td className="px-4 py-2 font-medium text-teal-900 underline decoration-teal-300 underline-offset-2">
                                    {l.name}
                                  </td>
                                  <td className="px-4 py-2 font-semibold text-slate-800">
                                    {l.value} {l.unit || ''}
                                  </td>
                                  <td className="px-4 py-2 text-xs text-slate-500">
                                    {l.ref_low || l.ref_high ? `${l.ref_low || ''} – ${l.ref_high || ''}` : '—'}
                                  </td>
                                  <td className="px-4 py-2">
                                    {isAbn ? (
                                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
                                        <AlertCircle className="h-3 w-3" /> Alterado
                                      </span>
                                    ) : (
                                      <span className="text-xs text-slate-400">Normal / N/D</span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                {section === 'procedimientos' && (
                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                      Procedimientos realizados ({detail.procedures.length})
                    </h3>
                    {detail.procedures.length === 0 ? (
                      <p className="text-sm text-slate-500">No hay procedimientos registrados.</p>
                    ) : (
                    <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                        {detail.procedures.map((pr, idx) => (
                          <button
                            type="button"
                            key={`${pr.code}-${idx}`}
                            onClick={() =>
                              setDrawerTarget({
                                term: pr.description || pr.code,
                                title: pr.description || pr.code,
                                subtitle: `Fecha: ${formatDate(pr.proc_date)}${pr.code ? ` · Código: ${pr.code}` : ''}`,
                                kind: 'procedimiento',
                              })
                            }
                            className="group flex w-full items-start justify-between gap-3 px-4 py-3 text-left text-sm transition hover:bg-teal-50/50"
                          >
                            <div>
                              <div className="font-medium text-slate-900 group-hover:text-teal-900">
                                {pr.description || pr.code}
                              </div>
                              <div className="text-xs text-slate-500">
                                Código: {pr.code || '—'}
                                {pr.reason ? ` · Motivo: ${pr.reason}` : ''}
                              </div>
                            </div>
                            <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs text-teal-700">
                              {formatDate(pr.proc_date)} <ChevronRight className="h-3.5 w-3.5" />
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      </div>

      <MedicalDrawer
        target={drawerTarget}
        onClose={() => setDrawerTarget(null)}
        onSelectTerm={(next) => setDrawerTarget(next)}
      />
    </div>
  );
}

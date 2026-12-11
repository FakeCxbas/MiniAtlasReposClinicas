import { useEffect, useState } from 'react';
import { BookOpen, ExternalLink, Loader2, Search } from 'lucide-react';

const QUICK_TOPICS = [
  { label: 'Infarto / Cardiología', q: 'infarto de miocardio' },
  { label: 'Neumonía', q: 'neumonía' },
  { label: 'Sepsis', q: 'sepsis' },
  { label: 'ACV / Neurología', q: 'accidente cerebrovascular' },
  { label: 'Diabetes', q: 'cetoacidosis diabética' },
  { label: 'Apendicitis', q: 'apendicitis' },
  { label: 'Lupus', q: 'lupus' },
  { label: 'Pediatría', q: 'pediatría' },
];

export default function CasesView() {
  const [source, setSource] = useState('');
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [cases, setCases] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState(null);
  const [selected, setSelected] = useState(null);
  const [loadingCase, setLoadingCase] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query.trim()), 350);
    return () => clearTimeout(t);
  }, [query]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = new URLSearchParams({ limit: '25', offset: '0' });
    if (source) params.set('source', source);
    if (debouncedQuery) params.set('q', debouncedQuery);

    fetch(`/api/cases?${params.toString()}`)
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        const items = data.items || [];
        setCases(items);
        setTotal(data.total || items.length);
        setLoading(false);
        if (items.length > 0) {
          setSelectedId(items[0].id);
        } else {
          setSelectedId(null);
          setSelected(null);
        }
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [source, debouncedQuery]);

  useEffect(() => {
    if (!selectedId) return;
    let active = true;
    setLoadingCase(true);
    fetch(`/api/cases/${selectedId}`)
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        setSelected(data);
        setLoadingCase(false);
      })
      .catch(() => {
        if (active) setLoadingCase(false);
      });
    return () => {
      active = false;
    };
  }, [selectedId]);

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-sky-200 bg-sky-50/70 px-4 py-3 text-sm text-sky-900">
        <strong>Cómo usar esta vista:</strong> Escribe cualquier enfermedad, síntoma o medicamento <strong>en español</strong> o toca uno de los temas rápidos. Todos los casos se muestran traducidos al español automáticamente.
      </div>

      {/* Search & quick filters */}
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar en español en 250,494 casos reales (ej. insuficiencia cardiaca, meningitis, amoxicilina)..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder-slate-400 focus:border-teal-500 focus:bg-white focus:outline-none"
            />
          </div>
          <div className="flex gap-1.5">
            {[
              { id: '', label: 'Todos' },
              { id: 'pubmed_2025_2026', label: 'Recientes 2025–2026' },
              { id: 'pmc_patients', label: 'Archivo PMC (250k)' },
            ].map((opt) => (
              <button
                key={opt.id}
                onClick={() => setSource(opt.id)}
                className={`rounded-xl px-3 py-2 text-xs font-medium transition ${
                  source === opt.id
                    ? 'bg-teal-600 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs font-medium text-slate-500">Temas rápidos:</span>
          {QUICK_TOPICS.map((t) => (
            <button
              key={t.q}
              onClick={() => setQuery(t.q)}
              className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 transition hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800"
            >
              {t.label}
            </button>
          ))}
          {query && (
            <button
              onClick={() => setQuery('')}
              className="rounded-full px-2.5 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50"
            >
              Limpiar
            </button>
          )}
        </div>
      </div>

      {/* Results split */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="flex flex-col rounded-2xl border border-slate-200 bg-white shadow-sm lg:col-span-5">
          <div className="border-b border-slate-100 px-4 py-3 text-xs font-medium text-slate-500">
            {loading ? 'Buscando y traduciendo resultados...' : `${total.toLocaleString('es-EC')} casos encontrados (mostrando ${cases.length})`}
          </div>
          <div className="max-h-[620px] divide-y divide-slate-100 overflow-y-auto">
            {!loading && cases.length === 0 && (
              <div className="p-6 text-center text-sm text-slate-500">
                No se encontraron casos con esos términos. Prueba con otro diagnóstico o medicamento.
              </div>
            )}
            {cases.map((c) => {
              const isSelected = selectedId === c.id;
              return (
                <button
                  key={c.id}
                  onClick={() => setSelectedId(c.id)}
                  className={`w-full p-4 text-left transition ${
                    isSelected ? 'bg-teal-50/80 ring-1 ring-inset ring-teal-300' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span
                      className={`rounded-md px-2 py-0.5 font-semibold ${
                        c.source === 'pubmed_2025_2026'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {c.source === 'pubmed_2025_2026' ? 'PubMed 2025–2026' : 'Archivo PMC'}
                    </span>
                    {c.pub_date && <span className="text-slate-500">{c.pub_date}</span>}
                    {c.age && <span className="text-slate-600">· {c.age}</span>}
                    {c.gender && <span className="text-slate-600">· {c.gender}</span>}
                  </div>
                  <div className="mt-1.5 line-clamp-2 text-sm font-semibold text-slate-900">
                    {c.title_es || c.title || 'Caso clínico sin título'}
                  </div>
                  {(c.summary_es || c.summary) && (
                    <p className="mt-1 line-clamp-2 text-xs text-slate-600">{c.summary_es || c.summary}</p>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Reading pane */}
        <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-7">
          {loadingCase ? (
            <div className="flex h-80 flex-col items-center justify-center gap-2 text-center text-sm text-slate-500">
              <Loader2 className="h-6 w-6 animate-spin text-teal-600" />
              Cargando y traduciendo caso clínico al español...
            </div>
          ) : !selected ? (
            <div className="flex h-80 flex-col items-center justify-center text-center text-sm text-slate-500">
              <BookOpen className="mb-2 h-8 w-8 text-slate-300" />
              Selecciona un caso clínico de la lista para leer la historia completa en español.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span
                    className={`rounded-md px-2.5 py-1 font-semibold ${
                      selected.source === 'pubmed_2025_2026'
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {selected.source === 'pubmed_2025_2026' ? 'PubMed 2025–2026' : 'Archivo PMC'}
                  </span>
                  {selected.pub_date && (
                    <span className="rounded-md bg-slate-50 px-2.5 py-1 text-slate-600">
                      Publicado: {selected.pub_date}
                    </span>
                  )}
                  {selected.age && (
                    <span className="rounded-md bg-teal-50 px-2.5 py-1 font-medium text-teal-800">
                      Edad: {selected.age}
                    </span>
                  )}
                  {selected.gender && (
                    <span className="rounded-md bg-teal-50 px-2.5 py-1 font-medium text-teal-800">
                      Sexo: {selected.gender}
                    </span>
                  )}
                </div>

                {selected.pmid && (
                  <a
                    href={`https://pubmed.ncbi.nlm.nih.gov/${selected.pmid}/`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-slate-800"
                  >
                    Ver fuente original en PubMed
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>

              <h2 className="text-xl font-bold leading-snug text-slate-900">
                {selected.title_es || selected.title}
              </h2>
              {selected.journal && (
                <p className="text-xs font-medium text-slate-500">Revista: {selected.journal}</p>
              )}

              <div className="max-h-[460px] overflow-y-auto rounded-xl bg-slate-50/80 p-5 text-[15px] leading-relaxed text-slate-800 whitespace-pre-line">
                {selected.summary_es || selected.summary || 'Sin resumen disponible.'}
              </div>
            </div>
          )}
        </article>
      </div>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { BarChart3, ChevronRight, RotateCcw } from 'lucide-react';
import MedicalDrawer from './MedicalDrawer.jsx';

export default function InecView() {
  const [filters, setFilters] = useState({
    provincias: [],
    sexos: [],
    grupos_edad: [],
    sectores: [],
  });
  const [provincia, setProvincia] = useState('');
  const [sexo, setSexo] = useState('');
  const [grupoEdad, setGrupoEdad] = useState('');
  const [sector, setSector] = useState('');

  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [drawerTarget, setDrawerTarget] = useState(null);

  useEffect(() => {
    fetch('/api/inec/filters')
      .then((r) => r.json())
      .then((data) => setFilters(data))
      .catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = new URLSearchParams();
    if (provincia) params.set('provincia', provincia);
    if (sexo) params.set('sexo', sexo);
    if (grupoEdad) params.set('grupo_edad', grupoEdad);
    if (sector) params.set('sector', sector);

    fetch(`/api/inec/stats?${params.toString()}`)
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        setStats(data);
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [provincia, sexo, grupoEdad, sector]);

  const hasFilters = Boolean(provincia || sexo || grupoEdad || sector);
  const maxDiag = stats?.top_diagnosticos?.[0]?.egresos || 1;
  const maxEsp = stats?.top_especialidades?.[0]?.egresos || 1;

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-sm text-indigo-900">
        <strong>Panorama Hospitalario Ecuador (INEC 2024):</strong> Filtra por provincia, sexo, grupo de edad o sector para ver qué enfermedades generan más hospitalizaciones reales, cuántos días permanecen internados los pacientes y cuál es la tasa de mortalidad.
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">Provincia</label>
            <select
              value={provincia}
              onChange={(e) => setProvincia(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:bg-white focus:outline-none"
            >
              <option value="">Todas las provincias</option>
              {(filters.provincias || []).map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">Sexo</label>
            <select
              value={sexo}
              onChange={(e) => setSexo(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:bg-white focus:outline-none"
            >
              <option value="">Todos</option>
              {(filters.sexos || []).map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">Grupo de edad</label>
            <select
              value={grupoEdad}
              onChange={(e) => setGrupoEdad(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:bg-white focus:outline-none"
            >
              <option value="">Todas las edades</option>
              {(filters.grupos_edad || []).map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">Sector</label>
            <select
              value={sector}
              onChange={(e) => setSector(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:bg-white focus:outline-none"
            >
              <option value="">Público y Privado</option>
              {(filters.sectores || []).map((sec) => (
                <option key={sec} value={sec}>
                  {sec}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-end">
            <button
              onClick={() => {
                setProvincia('');
                setSexo('');
                setGrupoEdad('');
                setSector('');
              }}
              disabled={!hasFilters}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <RotateCcw className="h-4 w-4" />
              Limpiar filtros
            </button>
          </div>
        </div>
      </div>

      {/* KPIs */}
      {loading || !stats ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Calculando estadísticas hospitalarias...
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="text-xs font-medium uppercase tracking-wide text-slate-500">Total de egresos</div>
              <div className="mt-2 text-3xl font-bold text-slate-900">
                {(stats.total_egresos || 0).toLocaleString('es-EC')}
              </div>
              <div className="mt-1 text-xs text-slate-500">Hospitalizaciones registradas</div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="text-xs font-medium uppercase tracking-wide text-slate-500">Estancia promedio</div>
              <div className="mt-2 text-3xl font-bold text-teal-700">
                {Number(stats.promedio_estancia || 0).toFixed(1)} días
              </div>
              <div className="mt-1 text-xs text-slate-500">Duración media de internación</div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="text-xs font-medium uppercase tracking-wide text-slate-500">Egreso vivo</div>
              <div className="mt-2 text-3xl font-bold text-emerald-700">
                {(100 - Number(stats.tasa_mortalidad_pct || 0)).toFixed(2)}%
              </div>
              <div className="mt-1 text-xs text-slate-500">Pacientes dados de alta vivos</div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="text-xs font-medium uppercase tracking-wide text-slate-500">Fallecidos</div>
              <div className="mt-2 text-3xl font-bold text-rose-700">
                {(stats.total_fallecidos || 0).toLocaleString('es-EC')}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                Mortalidad hospitalaria: {Number(stats.tasa_mortalidad_pct || 0).toFixed(2)}%
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Top 15 Diagnósticos */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-7">
              <div className="mb-4 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <BarChart3 className="h-5 w-5 text-teal-600" />
                  <h3 className="text-base font-bold text-slate-900">Top 15 Diagnósticos CIE-10 más frecuentes</h3>
                </div>
                <span className="text-xs text-slate-500">Haz clic para explicar</span>
              </div>
              <div className="space-y-2">
                {(stats.top_diagnosticos || []).map((d, i) => {
                  const pct = Math.max(4, Math.round((d.egresos / maxDiag) * 100));
                  return (
                    <button
                      type="button"
                      key={`${d.cie10}-${i}`}
                      onClick={() =>
                        setDrawerTarget({
                          term: d.cie10,
                          title: d.cie10,
                          subtitle: `${d.egresos.toLocaleString('es-EC')} egresos · Estancia media ${Number(d.promedio_estancia || 0).toFixed(1)} días`,
                          kind: 'inec',
                        })
                      }
                      className="group block w-full space-y-1 rounded-xl p-2 text-left transition hover:bg-teal-50/60"
                    >
                      <div className="flex items-baseline justify-between gap-2 text-sm">
                        <span className="font-medium text-slate-800 group-hover:text-teal-900">
                          {i + 1}. {d.cie10}
                        </span>
                        <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold text-slate-700">
                          {d.egresos.toLocaleString('es-EC')} casos · {Number(d.promedio_estancia || 0).toFixed(1)} d
                          <ChevronRight className="h-3.5 w-3.5 text-teal-600" />
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div className="h-full rounded-full bg-teal-600" style={{ width: `${pct}%` }} />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Top Especialidades + Breakdown */}
            <div className="space-y-5 lg:col-span-5">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h3 className="mb-4 text-base font-bold text-slate-900">Top 10 Especialidades de egreso</h3>
                <div className="space-y-2.5">
                  {(stats.top_especialidades || []).map((e, i) => {
                    const pct = Math.max(4, Math.round((e.egresos / maxEsp) * 100));
                    return (
                      <div key={`${e.especialidad}-${i}`} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="font-medium text-slate-800">{e.especialidad}</span>
                          <span className="font-semibold text-slate-600">{e.egresos.toLocaleString('es-EC')}</span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                          <div className="h-full rounded-full bg-indigo-500" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h3 className="mb-3 text-base font-bold text-slate-900">Distribución por sexo y sector</h3>
                <div className="grid grid-cols-2 gap-4 text-xs">
                  <div className="space-y-1.5">
                    <div className="font-semibold uppercase text-slate-400">Sexo</div>
                    {(stats.por_sexo || []).map((s) => (
                      <div key={s.label} className="flex justify-between rounded-lg bg-slate-50 px-2.5 py-1.5">
                        <span className="text-slate-700">{s.label}</span>
                        <span className="font-semibold text-slate-900">{s.egresos.toLocaleString('es-EC')}</span>
                      </div>
                    ))}
                  </div>
                  <div className="space-y-1.5">
                    <div className="font-semibold uppercase text-slate-400">Sector</div>
                    {(stats.por_sector || []).map((s) => (
                      <div key={s.label} className="flex justify-between rounded-lg bg-slate-50 px-2.5 py-1.5">
                        <span className="truncate pr-2 text-slate-700">{s.label}</span>
                        <span className="font-semibold text-slate-900">{s.egresos.toLocaleString('es-EC')}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      <MedicalDrawer
        target={drawerTarget}
        onClose={() => setDrawerTarget(null)}
        onSelectTerm={(next) => setDrawerTarget(next)}
      />
    </div>
  );
}

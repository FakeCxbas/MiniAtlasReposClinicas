import { useEffect, useState } from 'react';
import { BarChart3, BookOpen, HeartPulse, Users } from 'lucide-react';
import PatientsView from './components/PatientsView.jsx';
import CasesView from './components/CasesView.jsx';
import InecView from './components/InecView.jsx';

export default function App() {
  const [tab, setTab] = useState('pacientes');
  const [overview, setOverview] = useState(null);

  useEffect(() => {
    fetch('/api/overview')
      .then((r) => r.json())
      .then((data) => setOverview(data))
      .catch(() => {});
  }, []);

  const tabs = [
    {
      id: 'pacientes',
      title: '1. Pacientes paso a paso',
      subtitle: overview
        ? `${overview.patients_total} expedientes con recetas y evolución`
        : 'Expedientes completos con recetas y evolución',
      icon: Users,
    },
    {
      id: 'casos',
      title: '2. Casos clínicos reales',
      subtitle: overview
        ? `${overview.cases_total.toLocaleString('es-EC')} casos (PubMed 2025–2026 + PMC)`
        : 'Casos clínicos publicados en PubMed',
      icon: BookOpen,
    },
    {
      id: 'inec',
      title: '3. Ecuador (INEC 2024)',
      subtitle: overview
        ? `${overview.inec_total_egresos.toLocaleString('es-EC')} egresos hospitalarios reales`
        : 'Estadísticas hospitalarias de Ecuador',
      icon: BarChart3,
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-600 text-white shadow-xs">
                <HeartPulse className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-lg font-bold tracking-tight text-slate-900">
                  Atlas de Historiales Clínicos
                </h1>
                <p className="text-xs text-slate-500">
                  Estudia diagnósticos, tratamientos recetados y evolución real de pacientes
                </p>
              </div>
            </div>
          </div>

          <nav className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
            {tabs.map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-left transition ${
                    active
                      ? 'border-teal-600 bg-teal-600 text-white shadow-sm'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-teal-300 hover:bg-teal-50/40'
                  }`}
                >
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                      active ? 'bg-white/15 text-white' : 'bg-slate-100 text-teal-700'
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold">{t.title}</div>
                    <div className={`truncate text-xs ${active ? 'text-teal-100' : 'text-slate-500'}`}>
                      {t.subtitle}
                    </div>
                  </div>
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {tab === 'pacientes' && <PatientsView />}
        {tab === 'casos' && <CasesView />}
        {tab === 'inec' && <InecView />}
      </main>
    </div>
  );
}

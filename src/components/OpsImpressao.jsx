import React, { useEffect, useMemo, useState } from 'react';
import { Printer, RotateCcw, Trash2 } from 'lucide-react';
import {
  desmarcarImpressas,
  excluirEtiqueta,
  marcarImpressas,
  ouvirEtiquetas,
  ouvirOpsDaEtiqueta,
} from '../ops/opsService';
import { agruparPorProcesso, apontado, chaveDia, dataCurta, montarFolhaOps } from '../ops/folhaOp';

const fq = (n) => Number(n || 0).toLocaleString('pt-BR', { maximumFractionDigits: 2 });

const fmtDataHora = (ts) => {
  const d = ts?.toDate ? ts.toDate() : null;
  if (!d) return '';
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

const PREF_KEY = 'ops-impressao-prefs';
const lerPrefs = () => {
  try {
    return JSON.parse(localStorage.getItem(PREF_KEY) || '{}') || {};
  } catch {
    return {};
  }
};

function Kpi({ label, valor, detalhe, ativo, onClick, tom }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex-1 min-w-[140px] text-left px-4 py-3 border-r border-pcp-line last:border-r-0 transition-colors ${
        ativo ? 'bg-[#f4f7fc] shadow-[inset_0_-2px_0_#14306e]' : 'bg-white hover:bg-pcp-side'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[13px] text-pcp-ink">{label}</div>
          {detalhe && <div className="text-[12px] text-pcp-muted truncate">{detalhe}</div>}
        </div>
        <div className={`text-[22px] font-bold leading-none tabular-nums ${tom || 'text-pcp-ink'}`}>{valor}</div>
      </div>
    </button>
  );
}

const Campo = ({ label, children }) => (
  <label className="block">
    <span className="block text-[13px] text-pcp-ink mb-1">{label}</span>
    {children}
  </label>
);

const inputCls =
  'w-full h-9 rounded-[3px] border border-[#c5cdd9] bg-white px-2.5 text-[13px] text-pcp-ink outline-none focus:border-pcp-navy focus:ring-1 focus:ring-pcp-navy/30';

export default function OpsImpressao({ usuario, podeGerenciar }) {
  const [etiquetas, setEtiquetas] = useState(null);
  const [etiqueta, setEtiqueta] = useState(() => lerPrefs().etiqueta || '');
  const [ops, setOps] = useState(null);
  const [erro, setErro] = useState('');
  const [processo, setProcesso] = useState('');
  const [impressao, setImpressao] = useState('');
  const [busca, setBusca] = useState('');
  const [sel, setSel] = useState({});
  const [quebra, setQuebra] = useState(() => lerPrefs().quebra || 'proc');
  const [marcar, setMarcar] = useState(() => lerPrefs().marcar !== false);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(PREF_KEY, JSON.stringify({ etiqueta, quebra, marcar }));
    } catch {
      /* sem armazenamento local: segue sem lembrar */
    }
  }, [etiqueta, quebra, marcar]);

  useEffect(
    () =>
      ouvirEtiquetas(setEtiquetas, (e) => {
        setEtiquetas([]);
        setErro(`Não foi possível ler as etiquetas publicadas (${e.code || e.message}).`);
      }),
    []
  );

  // Abre na etiqueta lembrada; se ela não existe mais, na publicada por último.
  useEffect(() => {
    if (!etiquetas || !etiquetas.length) return;
    if (!etiquetas.some((e) => e.etiqueta === etiqueta)) setEtiqueta(etiquetas[0].etiqueta);
  }, [etiquetas, etiqueta]);

  useEffect(() => {
    if (!etiqueta) return undefined;
    setOps(null);
    setSel({});
    return ouvirOpsDaEtiqueta(etiqueta, setOps, (e) => {
      setOps([]);
      setErro(`Não foi possível ler as OPs (${e.code || e.message}).`);
    });
  }, [etiqueta]);

  const etqAtual = useMemo(() => (etiquetas || []).find((e) => e.etiqueta === etiqueta), [etiquetas, etiqueta]);

  const processos = useMemo(() => {
    const m = {};
    (ops || []).forEach((o) => {
      m[o.procCod] = m[o.procCod] || { c: o.procCod, d: o.procDesc, n: 0 };
      m[o.procCod].n += 1;
    });
    return Object.values(m).sort((a, b) => (+a.c || 9999) - (+b.c || 9999));
  }, [ops]);

  // Filtros de processo e busca; o filtro de impressão vem por último para os contadores.
  const base = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return (ops || []).filter((o) => {
      if (processo && o.procCod !== processo) return false;
      if (!q) return true;
      return `${o.op} ${o.prod} ${o.prodNome} ${o.criadaPor}`.toLowerCase().includes(q);
    });
  }, [ops, processo, busca]);

  const visiveis = useMemo(
    () =>
      base.filter((o) => (impressao === 'n' ? !o.impressaEm : impressao === 's' ? !!o.impressaEm : true)),
    [base, impressao]
  );

  const grupos = useMemo(() => {
    const { G, order } = agruparPorProcesso(visiveis, quebra);
    return order.map((k) => {
      const g = G[k];
      g.k = k;
      g.a.sort((a, b) => +a.prod - +b.prod || +a.op - +b.op);
      return g;
    });
  }, [visiveis, quebra]);

  const nImpressas = base.filter((o) => o.impressaEm).length;
  const selecionadas = visiveis.filter((o) => sel[o.op]);
  const itens = new Set(base.map((o) => o.prod)).size;

  const alternar = (lista, valor) =>
    setSel((s) => {
      const n = { ...s };
      lista.forEach((o) => {
        n[o.op] = valor;
      });
      return n;
    });

  const filtroTxt = () => {
    const p = [`Etiqueta ${etiqueta}`];
    if (processo) p.push(`Processo ${processo}`);
    if (impressao === 'n') p.push('Não impressas');
    if (impressao === 's') p.push('Já impressas');
    if (busca.trim()) p.push(`Busca "${busca.trim()}"`);
    return p.join(' · ');
  };

  const imprimir = async (lista) => {
    if (!lista.length) return;
    const jaImpressas = lista.filter((o) => o.impressaEm).length;
    if (jaImpressas && jaImpressas < lista.length) {
      const ok = window.confirm(
        `Imprimir ${lista.length} OP(s)?\n\n${jaImpressas} delas já foram impressas antes.`
      );
      if (!ok) return;
    }
    const W = window.open('', '_blank');
    if (!W) {
      setErro('O navegador bloqueou a nova aba da impressão. Libere pop-ups para este endereço e clique de novo.');
      return;
    }
    const n = new Date();
    const p = (x) => String(x).padStart(2, '0');
    const html = montarFolhaOps(lista, {
      quebra,
      emitidoEm: `${p(n.getDate())}/${p(n.getMonth() + 1)}/${n.getFullYear()} ${p(n.getHours())}:${p(n.getMinutes())}`,
      empresaTxt: etqAtual?.empresaTxt || 'Todas',
      filtroTxt: filtroTxt(),
    });
    W.document.open();
    W.document.write(html);
    W.document.close();
    if (marcar) {
      try {
        await marcarImpressas(lista.map((o) => o.op), usuario);
        setSel({});
      } catch (e) {
        setErro(`A folha abriu, mas não deu para marcar as OPs como impressas (${e.code || e.message}).`);
      }
    }
  };

  const desmarcar = async () => {
    if (!selecionadas.length) return;
    setOcupado(true);
    try {
      await desmarcarImpressas(selecionadas.map((o) => o.op));
      setSel({});
    } catch (e) {
      setErro(`Não deu para tirar a marca de impressa (${e.code || e.message}).`);
    } finally {
      setOcupado(false);
    }
  };

  const excluir = async () => {
    if (!etiqueta) return;
    if (!window.confirm(`Tirar a etiqueta "${etiqueta}" do app? As ${ops?.length || 0} OP(s) somem para os líderes.`)) return;
    setOcupado(true);
    try {
      await excluirEtiqueta(etiqueta);
      setEtiqueta('');
    } catch (e) {
      setErro(`Não deu para excluir (${e.code || e.message}).`);
    } finally {
      setOcupado(false);
    }
  };

  const carregando = etiquetas === null || (etiqueta && ops === null);
  const semNada = etiquetas && !etiquetas.length;

  return (
    <div className="flex flex-col min-h-[calc(100vh-52px)] bg-pcp-bg text-pcp-ink text-[13px]">
      {/* Barra de ferramentas */}
      <div className="flex flex-wrap items-center gap-2 border-b border-pcp-line bg-white px-4 md:px-5 py-2.5">
        <button
          type="button"
          disabled={!selecionadas.length}
          onClick={() => imprimir(selecionadas)}
          className="inline-flex items-center gap-1.5 h-9 rounded-[3px] bg-pcp-navy px-3.5 text-[13px] font-bold text-white hover:bg-pcp-navy-hover disabled:opacity-45 disabled:cursor-not-allowed"
        >
          <Printer size={15} /> Imprimir selecionadas{selecionadas.length ? ` (${selecionadas.length})` : ''}
        </button>
        {podeGerenciar && (
          <>
            <button
              type="button"
              disabled={!selecionadas.some((o) => o.impressaEm) || ocupado}
              onClick={desmarcar}
              className="inline-flex items-center gap-1.5 h-9 rounded-[3px] border border-[#c5cdd9] bg-white px-3 text-[13px] font-bold text-pcp-ink hover:bg-pcp-side disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <RotateCcw size={14} /> Tirar marca de impressa
            </button>
            <button
              type="button"
              disabled={!etiqueta || ocupado}
              onClick={excluir}
              className="inline-flex items-center gap-1.5 h-9 rounded-[3px] border border-[#c5cdd9] bg-white px-3 text-[13px] font-bold text-pcp-late hover:bg-[#fdf1f0] disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <Trash2 size={14} /> Excluir etiqueta
            </button>
          </>
        )}
        <div className="ml-auto text-[12px] text-pcp-muted">
          {etqAtual
            ? `Publicado do Sankhya em ${fmtDataHora(etqAtual.publicadoEm) || '...'}${
                etqAtual.publicadoPor ? ` por ${etqAtual.publicadoPor}` : ''
              } · atualiza sozinho`
            : 'OPs publicadas pelo PCP para impressão'}
        </div>
      </div>

      <div className="flex flex-1 flex-col md:flex-row min-h-0">
        {/* Filtros rápidos */}
        <aside className="md:w-[230px] shrink-0 border-b md:border-b-0 md:border-r border-pcp-line bg-pcp-side px-4 py-4 space-y-4">
          <div className="text-[11px] font-bold uppercase tracking-[0.08em] text-pcp-muted">Filtros rápidos</div>
          <Campo label="Etiqueta">
            <select className={inputCls} value={etiqueta} onChange={(e) => setEtiqueta(e.target.value)}>
              {!etiquetas?.length && <option value="">Nenhuma publicada</option>}
              {(etiquetas || []).map((e) => (
                <option key={e.id} value={e.etiqueta}>
                  {e.etiqueta} ({e.totalOps})
                </option>
              ))}
            </select>
          </Campo>
          <Campo label="Processo">
            <select className={inputCls} value={processo} onChange={(e) => setProcesso(e.target.value)}>
              <option value="">Todos ({processos.length})</option>
              {processos.map((p) => (
                <option key={p.c} value={p.c}>
                  {p.c} · {p.d} ({p.n})
                </option>
              ))}
            </select>
          </Campo>
          <Campo label="Buscar">
            <input
              className={inputCls}
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="OP, produto ou código"
            />
          </Campo>
          <p className="text-[11px] leading-snug text-pcp-faint">
            Os filtros valem para a lista e para a folha impressa.
          </p>
        </aside>

        <main className="flex-1 min-w-0 px-4 md:px-6 py-5">
          <h1 className="text-[22px] font-bold text-pcp-ink leading-tight">OPs para impressão</h1>
          <p className="mt-0.5 text-[13px] text-pcp-muted">
            {etiqueta
              ? `Etiqueta ${etiqueta} · ${ops?.length ?? '...'} OP(s) em ${processos.length} processo(s)${
                  etqAtual?.empresaTxt ? ` · ${etqAtual.empresaTxt}` : ''
                }`
              : 'Escolha uma etiqueta para ver as OPs'}
          </p>

          {erro && (
            <div className="mt-4 flex items-start justify-between gap-3 border-l-[3px] border-pcp-late bg-[#fdf1f0] px-3 py-2 text-[13px] text-pcp-late">
              <span>{erro}</span>
              <button type="button" className="font-bold" onClick={() => setErro('')}>
                Fechar
              </button>
            </div>
          )}

          {semNada && (
            <div className="mt-5 border border-pcp-line bg-white px-5 py-6 text-[13px] text-pcp-muted">
              Nenhuma OP publicada ainda. O PCP publica pelo Painel de OPs do Sankhya, no botão
              <b className="text-pcp-ink"> Publicar no app</b>.
            </div>
          )}

          {!semNada && (
            <>
              <div className="mt-4 flex flex-wrap border border-pcp-line bg-white">
                <Kpi
                  label="Todas"
                  valor={base.length}
                  detalhe={`${itens} item(ns)`}
                  ativo={impressao === ''}
                  onClick={() => setImpressao('')}
                />
                <Kpi
                  label="Não impressas"
                  valor={base.length - nImpressas}
                  detalhe="ainda não saíram na folha"
                  ativo={impressao === 'n'}
                  onClick={() => setImpressao('n')}
                  tom={base.length - nImpressas ? 'text-pcp-late' : 'text-pcp-ink'}
                />
                <Kpi
                  label="Já impressas"
                  valor={nImpressas}
                  detalhe="marcadas ao imprimir"
                  ativo={impressao === 's'}
                  onClick={() => setImpressao('s')}
                />
                <Kpi
                  label="Processos"
                  valor={new Set(base.map((o) => o.procCod)).size}
                  detalhe="uma página nova por processo"
                />
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border border-pcp-line bg-white px-4 py-2.5">
                <span className="text-[13px] text-pcp-muted">
                  Folha: <b className="text-pcp-ink">Modelo por item (OPs em cima, tabelão embaixo)</b>
                </span>
                <label className="flex items-center gap-2">
                  <span className="text-pcp-muted whitespace-nowrap">Página nova por</span>
                  <select className={`${inputCls} w-auto h-8`} value={quebra} onChange={(e) => setQuebra(e.target.value)}>
                    <option value="proc">Processo</option>
                    <option value="procdia">Processo e dia de abertura</option>
                  </select>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={marcar} onChange={(e) => setMarcar(e.target.checked)} />
                  Marcar como impressas ao imprimir
                </label>
                <label className="flex items-center gap-2 cursor-pointer md:ml-auto">
                  <input
                    type="checkbox"
                    checked={visiveis.length > 0 && selecionadas.length === visiveis.length}
                    onChange={(e) => alternar(visiveis, e.target.checked)}
                  />
                  Selecionar todas as visíveis ({visiveis.length})
                </label>
              </div>

              {carregando && <div className="mt-6 text-pcp-muted">Carregando OPs...</div>}

              {!carregando && !visiveis.length && (
                <div className="mt-5 border border-pcp-line bg-white px-5 py-6 text-pcp-muted">
                  Nenhuma OP com esses filtros.
                </div>
              )}

              <div className="mt-4 space-y-4">
                {grupos.map((g) => {
                  const nSel = g.a.filter((o) => sel[o.op]).length;
                  const nNao = g.a.filter((o) => !o.impressaEm).length;
                  const dia =
                    g.dk && g.dk !== '0' ? ` · Abertura ${g.dk.slice(6, 8)}/${g.dk.slice(4, 6)}/${g.dk.slice(0, 4)}` : g.dk === '0' ? ' · Abertura sem data' : '';
                  return (
                    <section key={g.k} className="border border-pcp-line bg-white">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5">
                        <label className="flex items-center gap-2.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={nSel === g.a.length}
                            onChange={(e) => alternar(g.a, e.target.checked)}
                          />
                          <span className="text-[15px] font-bold text-pcp-navy-ink">
                            {g.c} · {g.d}
                            {dia}
                          </span>
                        </label>
                        <span className="text-[12px] text-pcp-muted">
                          {g.a.length} OP(s) · {nNao ? `${nNao} não impressa(s)` : 'todas impressas'}
                        </span>
                        <button
                          type="button"
                          onClick={() => imprimir(g.a)}
                          className="ml-auto inline-flex items-center gap-1.5 text-[12px] font-bold text-pcp-navy hover:underline"
                        >
                          <Printer size={13} /> Imprimir este processo
                        </button>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[980px] border-collapse">
                          <thead>
                            <tr className="bg-pcp-head text-left text-[12px] font-bold text-white">
                              <th className="w-9 px-3 py-2" />
                              <th className="px-2 py-2">OP</th>
                              <th className="px-2 py-2">Produto</th>
                              <th className="px-2 py-2 text-right">A produzir</th>
                              <th className="px-2 py-2 text-right">Apontado</th>
                              <th className="px-2 py-2 text-right">Saldo</th>
                              <th className="px-2 py-2">Andamento</th>
                              <th className="px-2 py-2">Abertura</th>
                              <th className="px-2 py-2">Previsão</th>
                              <th className="px-2 py-2">Situação</th>
                              <th className="px-2 py-2">Impressa em</th>
                              <th className="px-2 py-2">Criada por</th>
                            </tr>
                          </thead>
                          <tbody>
                            {g.a.map((o) => {
                              const ap = apontado(o);
                              const pc = o.qp ? Math.min(100, (ap / o.qp) * 100) : 0;
                              const atrasada =
                                chaveDia(o.prev) && chaveDia(o.prev) < chaveDia(new Date().toISOString()) && o.saldo > 0;
                              return (
                                <tr
                                  key={o.op}
                                  className={`border-t border-pcp-line-soft align-top ${
                                    sel[o.op] ? 'bg-[#eef3fb]' : 'odd:bg-white even:bg-[#fafbfd]'
                                  }`}
                                >
                                  <td className="px-3 py-2">
                                    <input
                                      type="checkbox"
                                      aria-label={`Selecionar OP ${o.op}`}
                                      checked={!!sel[o.op]}
                                      onChange={(e) => setSel((s) => ({ ...s, [o.op]: e.target.checked }))}
                                    />
                                  </td>
                                  <td className="px-2 py-2 font-bold text-pcp-ok tabular-nums">{o.op}</td>
                                  <td className="px-2 py-2 min-w-[240px]">
                                    <span className="font-bold">{o.prod}</span> {o.prodNome}
                                  </td>
                                  <td className="px-2 py-2 text-right tabular-nums">{fq(o.qp)}</td>
                                  <td className="px-2 py-2 text-right tabular-nums">{fq(ap)}</td>
                                  <td className="px-2 py-2 text-right tabular-nums font-bold">{fq(o.saldo)}</td>
                                  <td className="px-2 py-2 w-[110px]">
                                    <div className="relative h-4 w-[92px] rounded-[2px] bg-[#e6e9ef]">
                                      <div
                                        className="absolute inset-y-0 left-0 rounded-[2px] bg-[#7fa2d8]"
                                        style={{ width: `${pc}%` }}
                                      />
                                      <span className="absolute inset-0 pl-1.5 text-[10px] leading-4 text-pcp-ink">
                                        {Math.round(pc)}%
                                      </span>
                                    </div>
                                  </td>
                                  <td className="px-2 py-2 tabular-nums">{dataCurta(o.inc)}</td>
                                  <td className={`px-2 py-2 tabular-nums ${atrasada ? 'font-bold text-pcp-late' : ''}`}>
                                    {dataCurta(o.prev)}
                                  </td>
                                  <td className="px-2 py-2">
                                    {o.situacao ? (
                                      <span className="inline-block rounded-[2px] border border-[#c9d1de] bg-[#f3f5f9] px-1.5 text-[11px] text-pcp-ink">
                                        {o.situacao}
                                      </span>
                                    ) : (
                                      '-'
                                    )}
                                  </td>
                                  <td className="px-2 py-2 tabular-nums">
                                    {o.impressaEm ? (
                                      <span title={o.impressaPor ? `por ${o.impressaPor}` : undefined}>
                                        {fmtDataHora(o.impressaEm)}
                                      </span>
                                    ) : (
                                      <span className="text-pcp-faint">-</span>
                                    )}
                                  </td>
                                  <td className="px-2 py-2">{o.criadaPor || '-'}</td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </section>
                  );
                })}
              </div>
            </>
          )}
        </main>
      </div>
    </div>
  );
}

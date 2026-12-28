import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Download, Pause, Play, Timer, Upload } from 'lucide-react';
import { LISTAS_COLETA } from '../coleta/listas';
import AcompanhamentoColeta from './AcompanhamentoColeta';
import {
  NUM_CICLOS,
  STATUS,
  agoraLocal,
  carimbarColeta,
  gravarLocal,
  lerLocal,
  normalizarRegistro,
  ouvirColeta,
  registroVazio,
  resultado,
  salvarRegistro,
} from '../coleta/coletaService';

const COR_STATUS = {
  'A fazer': 'bg-pcp-side text-pcp-muted border-pcp-line',
  'Em andamento': 'bg-[#fff7e0] text-[#8a6100] border-[#f1d98a]',
  Coletado: 'bg-[#e8f5ec] text-[#1e6b3a] border-[#b9dfc6]',
  Validado: 'bg-[#e6eefb] text-[#14306e] border-[#b7c9ea]',
};
const BARRA_STATUS = {
  'A fazer': 'border-l-pcp-line',
  'Em andamento': 'border-l-[#f5b800]',
  Coletado: 'border-l-[#2f9e5a]',
  Validado: 'border-l-[#14306e]',
};

const inputCls =
  'w-full h-10 px-2.5 text-[14px] bg-white border border-pcp-line rounded text-pcp-ink focus:outline-none focus:border-pcp-navy';

const baixar = (nome, txt, tipo) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([txt], { type: tipo }));
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
const agora = () => new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');

export default function ColetaTempos({ usuario, podeAcompanhar = false }) {
  const [visao, setVisao] = useState('lista');
  const [listaId, setListaId] = useState(LISTAS_COLETA[0].id);
  const lista = LISTAS_COLETA.find((l) => l.id === listaId) || LISTAS_COLETA[0];
  const [dados, setDados] = useState(() => lerLocal(LISTAS_COLETA[0].id));
  const [aberto, setAberto] = useState(null); // id do item aberto
  const [proc, setProc] = useState('');
  const [status, setStatus] = useState('');
  const [busca, setBusca] = useState('');
  const [aviso, setAviso] = useState('');
  const [nuvem, setNuvem] = useState('conectando');

  const abertoRef = useRef(null);
  abertoRef.current = aberto;
  const dadosRef = useRef(dados);
  dadosRef.current = dados;
  const timers = useRef({});
  const primeiroSnap = useRef(true);

  // Troca de lista: recarrega do aparelho e volta a ouvir o Firestore.
  useEffect(() => {
    setDados(lerLocal(listaId));
    setAberto(null);
    setProc('');
    primeiroSnap.current = true;
    setNuvem('conectando');
    return ouvirColeta(
      listaId,
      (remoto) => {
        setNuvem('ok');
        setDados((atual) => {
          const r = { ...atual.r };
          Object.entries(remoto).forEach(([id, reg]) => {
            if (id !== abertoRef.current) r[id] = reg; // não sobrescreve o item que está sendo digitado
          });
          // Na primeira leitura, envia o que só existe neste aparelho.
          if (primeiroSnap.current) {
            Object.entries(atual.r).forEach(([id, reg]) => {
              if (!remoto[id] && reg.st !== 'A fazer') salvarRegistro(listaId, id, reg, usuario).catch(() => {});
            });
          }
          const novo = { ...atual, r };
          gravarLocal(listaId, novo);
          return novo;
        });
        primeiroSnap.current = false;
      },
      () => setNuvem('erro')
    );
  }, [listaId, usuario]);

  useEffect(
    () => () => {
      Object.values(timers.current).forEach(clearTimeout);
    },
    []
  );

  const itens = lista.itens;
  const reg = useCallback((id) => dados.r[id] || registroVazio(), [dados]);

  const atualizar = useCallback(
    (id, mudanca) => {
      const base = dadosRef.current;
      const atual = base.r[id] || registroVazio();
      const prox = carimbarColeta(atual, normalizarRegistro({ ...atual, ...mudanca }), usuario);
      if (prox.st !== 'A fazer' && !prox.data) prox.data = agoraLocal().slice(0, 10);
      prox.col = base.coletor || '';
      const novo = { ...base, r: { ...base.r, [id]: prox } };
      dadosRef.current = novo;
      setDados(novo);
      if (!gravarLocal(listaId, novo)) setAviso('Não deu para salvar neste aparelho: baixe o backup agora.');
      clearTimeout(timers.current[id]);
      timers.current[id] = setTimeout(() => {
        salvarRegistro(listaId, id, prox, usuario).catch(() => setNuvem('erro'));
      }, 800);
    },
    [listaId, usuario]
  );

  const mudarColetor = (v) => {
    const novo = { ...dadosRef.current, coletor: v };
    dadosRef.current = novo;
    setDados(novo);
    gravarLocal(listaId, novo);
  };

  // Coletor padrão = usuário logado, se ainda não informou.
  useEffect(() => {
    if (!dados.coletor && usuario) mudarColetor(usuario);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listaId]);

  const feitos = itens.filter((i) => ['Coletado', 'Validado'].includes(reg(i.id).st)).length;

  const porProc = useMemo(() => {
    const m = {};
    itens.forEach((i) => {
      const x = (m[i.proc] ||= { total: 0, feitos: 0 });
      x.total += 1;
      if (['Coletado', 'Validado'].includes((dados.r[i.id] || {}).st)) x.feitos += 1;
    });
    return m;
  }, [itens, dados]);

  const contagem = useMemo(() => {
    const c = { 'A fazer': 0, 'Em andamento': 0, Coletado: 0, Validado: 0 };
    itens.forEach((i) => {
      c[(dados.r[i.id] || {}).st || 'A fazer'] += 1;
    });
    return c;
  }, [itens, dados]);

  const ORDEM_ST = { 'Em andamento': 0, 'A fazer': 1, Coletado: 2, Validado: 3 };
  const ordemProc = Object.keys(lista.processos);

  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return itens.filter(
      (i) =>
        (!proc || i.proc === proc) &&
        (!status || ((dados.r[i.id] || {}).st || 'A fazer') === status) &&
        (!q || `${i.codigo} ${i.desc}`.toLowerCase().includes(q))
    );
  }, [itens, proc, status, busca, dados]);

  // Agrupa por processo; dentro de cada um, o que falta vem primeiro.
  const grupos = useMemo(() => {
    const m = {};
    filtrados.forEach((i) => {
      (m[i.proc] ||= []).push(i);
    });
    return ordemProc
      .filter((k) => m[k])
      .map((k) => ({
        proc: k,
        itens: m[k].sort(
          (a, b) =>
            ORDEM_ST[(dados.r[a.id] || {}).st || 'A fazer'] - ORDEM_ST[(dados.r[b.id] || {}).st || 'A fazer']
        ),
      }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtrados, dados]);

  const exportarCsv = () => {
    const cab = [
      'Dia previsto', 'Cód. item', 'Descrição', 'Processo', 'Método', 'Un.', 'Status',
      'Ciclo (min/un)', 'Setup (min)', 'Operadores', 'Máquina ou posto', 'Confiança',
      'Data da coleta', 'Coletor', 'Observações',
      ...Array.from({ length: NUM_CICLOS }, (_, k) => `Ciclo ${k + 1} (s)`),
    ];
    const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const linhas = itens.map((i) => {
      const r = reg(i.id);
      const a = resultado(r, i.metodo);
      return [
        `${i.dia}/12`, i.codigo, i.desc, lista.processos[i.proc], i.metodo, i.un, r.st,
        a ? a.min.toFixed(3).replace('.', ',') : '', r.setup, r.ops, r.maq, r.conf, r.data, r.col, r.obs,
        ...r.c,
      ]
        .map(q)
        .join(';');
    });
    baixar(`coleta_tempos_${lista.codigo}_${agora()}.csv`, `\ufeff${cab.map(q).join(';')}\n${linhas.join('\n')}`, 'text/csv');
  };

  const exportarBackup = () =>
    baixar(`backup_coleta_${lista.codigo}_${agora()}.json`, JSON.stringify(dados), 'application/json');

  const restaurar = (ev) => {
    const f = ev.target.files?.[0];
    ev.target.value = '';
    if (!f) return;
    const rd = new FileReader();
    rd.onload = () => {
      try {
        const o = JSON.parse(rd.result);
        if (!o.r || typeof o.r !== 'object') throw new Error('formato');
        if (!window.confirm('Substituir os dados deste aparelho pelo backup? (o que já está na nuvem não é apagado)')) return;
        const r = {};
        Object.entries(o.r).forEach(([id, x]) => {
          r[id] = normalizarRegistro(x);
          if (r[id].st !== 'A fazer') salvarRegistro(listaId, id, r[id], usuario).catch(() => {});
        });
        const novo = { r, coletor: String(o.coletor || '') };
        setDados(novo);
        gravarLocal(listaId, novo);
      } catch {
        setAviso('Arquivo de backup inválido.');
      }
    };
    rd.readAsText(f);
  };

  const item = aberto ? itens.find((i) => i.id === aberto) : null;

  return (
    <div className="w-full">
      <div className="px-4 md:px-6 pt-5 pb-3">
        <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
          <div>
            <h1 className="text-[22px] font-bold text-pcp-ink leading-tight">Coleta de tempos</h1>
            <p className="mt-0.5 text-[13px] text-pcp-muted">Cronometragem por máquina e por processo</p>
          </div>
          <label className="block">
            <span className="block text-[12px] text-pcp-muted mb-1">Máquina / produto</span>
            <select className={`${inputCls} min-w-[240px]`} value={listaId} onChange={(e) => setListaId(e.target.value)}>
              {LISTAS_COLETA.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.codigo} · {l.nome}
                </option>
              ))}
            </select>
          </label>
          <div className="flex-1 min-w-[200px] max-w-md">
            <div className="flex justify-between text-[12px] text-pcp-muted mb-1">
              <span>
                {feitos} de {itens.length} itens coletados
              </span>
              <span>
                {nuvem === 'ok' ? 'Sincronizado' : nuvem === 'erro' ? 'Sem conexão: salvo só neste aparelho' : 'Conectando...'}
              </span>
            </div>
            <div className="h-2 bg-pcp-line-soft rounded overflow-hidden">
              <div className="h-full bg-[#2f9e5a]" style={{ width: `${(feitos / itens.length) * 100}%` }} />
            </div>
          </div>
        </div>
        {aviso && (
          <div className="mt-3 px-3 py-2 text-[13px] bg-[#fdecea] text-pcp-late border border-[#f3c1bb] rounded" onClick={() => setAviso('')}>
            {aviso}
          </div>
        )}
        {podeAcompanhar && !item && (
          <div className="mt-4 flex gap-2">
            {[
              ['lista', 'Lista de itens'],
              ['acompanhamento', 'Acompanhamento por dia'],
            ].map(([id, rotulo]) => (
              <button
                key={id}
                type="button"
                aria-pressed={visao === id}
                onClick={() => setVisao(id)}
                className={`px-3 h-9 text-[13px] rounded border ${visao === id ? 'bg-pcp-navy text-white border-pcp-navy' : 'bg-white text-pcp-ink border-pcp-line hover:bg-pcp-side'}`}
              >
                {rotulo}
              </button>
            ))}
          </div>
        )}
      </div>

      {podeAcompanhar && !item && visao === 'acompanhamento' ? (
        <AcompanhamentoColeta lista={lista} registros={dados.r} onAbrir={setAberto} />
      ) : item ? (
        <Detalhe
          key={item.id}
          item={item}
          lista={lista}
          r={reg(item.id)}
          onChange={(m) => atualizar(item.id, m)}
          onVoltar={() => {
            clearTimeout(timers.current[item.id]);
            salvarRegistro(listaId, item.id, dadosRef.current.r[item.id] || registroVazio(), usuario).catch(() => setNuvem('erro'));
            setAberto(null);
          }}
        />
      ) : (
        <>
          {/* Situação */}
          <div className="px-4 md:px-6 mb-3">
            <div className="flex flex-wrap border border-pcp-line bg-white rounded overflow-hidden">
              {[
                ['A fazer', 'Faltam coletar', 'text-pcp-ink'],
                ['Em andamento', 'Em andamento', 'text-[#8a6100]'],
                ['Coletado', 'Coletados', 'text-[#1e6b3a]'],
                ['Validado', 'Validados', 'text-pcp-navy'],
              ].map(([st, rotulo, tom]) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatus(status === st ? '' : st)}
                  className={`flex-1 min-w-[130px] text-left px-4 py-2.5 border-r border-pcp-line last:border-r-0 ${
                    status === st ? 'bg-[#f4f7fc] shadow-[inset_0_-2px_0_#14306e]' : 'hover:bg-pcp-side'
                  }`}
                >
                  <div className={`text-[22px] font-bold leading-none tabular-nums ${tom}`}>{contagem[st]}</div>
                  <div className="text-[12px] text-pcp-muted mt-1">{rotulo}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Processos */}
          <div className="px-4 md:px-6">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setProc('')}
                className={`px-3 h-9 text-[13px] rounded border ${!proc ? 'bg-pcp-navy text-white border-pcp-navy' : 'bg-white text-pcp-ink border-pcp-line hover:bg-pcp-side'}`}
              >
                Todos os processos (faltam {itens.length - feitos})
              </button>
              {Object.keys(lista.processos)
                .filter((k) => porProc[k])
                .map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setProc(proc === k ? '' : k)}
                    className={`px-3 h-9 text-[13px] rounded border ${proc === k ? 'bg-pcp-navy text-white border-pcp-navy' : 'bg-white text-pcp-ink border-pcp-line hover:bg-pcp-side'}`}
                  >
                    {lista.processos[k]}{' '}
                    <span className={proc === k ? 'opacity-80' : porProc[k].feitos === porProc[k].total ? 'text-[#1e6b3a]' : 'text-pcp-muted'}>
                      {porProc[k].feitos === porProc[k].total ? '✓ completo' : `faltam ${porProc[k].total - porProc[k].feitos}`}
                    </span>
                  </button>
                ))}
            </div>
          </div>

          {/* Filtros e backup */}
          <div className="px-4 md:px-6 mt-3 flex flex-wrap gap-2 items-center">
            <select className={`${inputCls} !w-auto`} value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">Todos os status</option>
              {STATUS.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <input className={`${inputCls} flex-1 min-w-[160px]`} placeholder="Buscar código ou nome" value={busca} onChange={(e) => setBusca(e.target.value)} />
            <input className={`${inputCls} !w-[180px]`} placeholder="Coletor" value={dados.coletor} onChange={(e) => mudarColetor(e.target.value)} />
            <button type="button" onClick={exportarCsv} className="h-10 px-3 inline-flex items-center gap-1.5 text-[13px] bg-pcp-navy text-white rounded hover:bg-pcp-navy-hover">
              <Download size={15} /> CSV
            </button>
            <button type="button" onClick={exportarBackup} className="h-10 px-3 text-[13px] bg-white border border-pcp-line rounded hover:bg-pcp-side text-pcp-ink">
              Backup
            </button>
            <label className="h-10 px-3 inline-flex items-center gap-1.5 text-[13px] bg-white border border-pcp-line rounded hover:bg-pcp-side text-pcp-ink cursor-pointer">
              <Upload size={15} /> Restaurar
              <input type="file" accept=".json" className="hidden" onChange={restaurar} />
            </label>
          </div>

          {/* Lista */}
          <div className="px-4 md:px-6 mt-3 pb-8 space-y-1.5">
            {filtrados.length === 0 && <p className="text-[13px] text-pcp-muted py-6">Nenhum item neste filtro.</p>}
            {grupos.map((g) => {
              const t = porProc[g.proc];
              return (
                <div key={g.proc} className="pt-3">
                  {!proc && (
                    <div className="flex items-baseline justify-between pb-1.5">
                      <span className="text-[13px] font-bold text-pcp-navy">{lista.processos[g.proc]}</span>
                      <span className="text-[12px] text-pcp-muted">
                        {t.feitos} de {t.total} coletados
                      </span>
                    </div>
                  )}
                  <div className="space-y-1.5">
                    {g.itens.map((i) => {
                      const r = reg(i.id);
                      const a = resultado(r, i.metodo);
                      return (
                        <button
                          key={i.id}
                          type="button"
                          onClick={() => {
                            setAberto(i.id);
                            window.scrollTo(0, 0);
                          }}
                          className={`w-full text-left flex items-center gap-3 bg-white border border-pcp-line border-l-[5px] ${BARRA_STATUS[r.st]} rounded px-3 py-2.5 hover:bg-pcp-side`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="text-[14px] text-pcp-ink truncate">
                              <b>{i.codigo}</b> {i.desc}
                            </div>
                            <div className="text-[12px] text-pcp-muted truncate">
                              Método {i.metodo} · {i.un}
                              {a ? ` · ${a.min.toFixed(2)} min/${i.un}` : ''}
                            </div>
                          </div>
                          <span className={`shrink-0 text-[11px] px-2 py-0.5 rounded border ${COR_STATUS[r.st]}`}>{r.st}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

function Detalhe({ item, lista, r, onChange, onVoltar }) {
  const [rodando, setRodando] = useState(false);
  const [decorrido, setDecorrido] = useState(0);
  const marca = useRef(0);
  const rRef = useRef(r);
  useEffect(() => {
    rRef.current = r;
  });

  useEffect(() => {
    if (!rodando) return undefined;
    const t = setInterval(() => setDecorrido(Date.now() - marca.current), 100);
    return () => clearInterval(t);
  }, [rodando]);

  const iniciar = () => {
    if (rodando) return;
    marca.current = Date.now();
    setDecorrido(0);
    setRodando(true);
    if (rRef.current.st === 'A fazer') onChange({ st: 'Em andamento' });
  };

  const marcarCiclo = () => {
    if (!rodando) {
      iniciar();
      return;
    }
    const seg = ((Date.now() - marca.current) / 1000).toFixed(1);
    marca.current = Date.now();
    setDecorrido(0);
    const c = [...rRef.current.c];
    const k = c.findIndex((v) => v === '');
    if (k >= 0) {
      c[k] = seg;
      onChange({ c });
    }
  };

  const setCiclo = (k, v) => {
    const c = [...r.c];
    c[k] = v;
    onChange({ c });
  };

  const a = resultado(r, item.metodo);

  return (
    <div className="px-4 md:px-6 pb-24 max-w-3xl space-y-3">
      <button type="button" onClick={onVoltar} className="inline-flex items-center gap-1.5 text-[13px] text-pcp-navy hover:underline">
        <ArrowLeft size={15} /> Voltar à lista
      </button>

      <section className="bg-white border border-pcp-line rounded p-4">
        <h2 className="text-[15px] font-bold text-pcp-ink">
          {item.codigo} {item.desc}
        </h2>
        <p className="text-[12px] text-pcp-muted mt-0.5">
          {lista.processos[item.proc]} · método {item.metodo} · unidade {item.un}
        </p>
        <div className="grid grid-cols-2 gap-3 mt-3">
          <label className="block">
            <span className="block text-[12px] text-pcp-muted mb-1">Status</span>
            <select className={inputCls} value={r.st} onChange={(e) => onChange({ st: e.target.value })}>
              {STATUS.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="block text-[12px] text-pcp-muted mb-1">Confiança</span>
            <select className={inputCls} value={r.conf} onChange={(e) => onChange({ conf: e.target.value })}>
              {['', 'A (alta)', 'M (média)', 'B (baixa)'].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
        </div>
      </section>

      <section className="bg-white border border-pcp-line rounded p-4">
        <h3 className="text-[13px] font-bold text-pcp-navy flex items-center gap-1.5">
          <Timer size={15} /> Cronômetro
        </h3>
        <div className="text-[40px] font-bold text-center tabular-nums my-2 text-pcp-ink">{(decorrido / 1000).toFixed(1)} s</div>
        <div className="grid grid-cols-3 gap-2">
          <button type="button" onClick={iniciar} disabled={rodando} className="h-12 inline-flex items-center justify-center gap-1.5 rounded bg-pcp-navy text-white text-[14px] disabled:opacity-40">
            <Play size={16} /> Iniciar
          </button>
          <button type="button" onClick={marcarCiclo} className="h-12 rounded bg-[#f5b800] text-pcp-ink font-semibold text-[14px]">
            Marcar ciclo
          </button>
          <button type="button" onClick={() => setRodando(false)} className="h-12 inline-flex items-center justify-center gap-1.5 rounded bg-white border border-pcp-line text-pcp-ink text-[14px]">
            <Pause size={16} /> Parar
          </button>
        </div>
        <p className="text-[12px] text-pcp-muted mt-2">
          Cada "Marcar ciclo" grava o tempo desde a marca anterior no próximo campo vazio. Também dá para digitar à mão.
        </p>
      </section>

      <section className="bg-white border border-pcp-line rounded p-4">
        <h3 className="text-[13px] font-bold text-pcp-navy">Ciclos em segundos (mínimo 5 válidos, o 1º é descartado)</h3>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(88px,1fr))] gap-2 mt-2">
          {r.c.map((v, k) => (
            <label key={k} className="block">
              <span className="block text-[11px] text-pcp-muted mb-0.5">Ciclo {k + 1}{k === 0 ? ' (descartar)' : ''}</span>
              <input
                type="number"
                inputMode="decimal"
                value={v}
                onChange={(e) => setCiclo(k, e.target.value)}
                className={`${inputCls} ${k === 0 ? '!bg-[#fff5f5]' : ''}`}
              />
            </label>
          ))}
        </div>
        <div className="mt-3 text-[13px] text-pcp-muted">
          Resultado:{' '}
          <span className="text-[20px] font-bold text-[#1e6b3a]">
            {a ? `${a.min.toFixed(3)} min/${item.un}` : 'sem dados'}
          </span>
          {a && (
            <div className="text-[12px]">
              {a.n} ciclos válidos{a.n < 5 ? ` (faltam ${5 - a.n} para o mínimo)` : ''}
            </div>
          )}
        </div>
      </section>

      <section className="bg-white border border-pcp-line rounded p-4">
        <h3 className="text-[13px] font-bold text-pcp-navy">Dados da coleta</h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-2">
          <label className="block">
            <span className="block text-[12px] text-pcp-muted mb-1">Setup (min)</span>
            <input type="number" inputMode="decimal" className={inputCls} value={r.setup} onChange={(e) => onChange({ setup: e.target.value })} />
          </label>
          <label className="block">
            <span className="block text-[12px] text-pcp-muted mb-1">Operadores</span>
            <input type="number" inputMode="numeric" className={inputCls} value={r.ops} onChange={(e) => onChange({ ops: e.target.value })} />
          </label>
          <label className="block">
            <span className="block text-[12px] text-pcp-muted mb-1">Máquina ou posto</span>
            <input className={inputCls} value={r.maq} onChange={(e) => onChange({ maq: e.target.value })} />
          </label>
          {item.metodo === 'C' && (
            <label className="block">
              <span className="block text-[12px] text-pcp-muted mb-1">Peças por carga</span>
              <input type="number" inputMode="numeric" className={inputCls} value={r.ppc} onChange={(e) => onChange({ ppc: e.target.value })} />
            </label>
          )}
        </div>
        <label className="block mt-3">
          <span className="block text-[12px] text-pcp-muted mb-1">Observações</span>
          <textarea rows={3} className={`${inputCls} h-auto py-2`} value={r.obs} onChange={(e) => onChange({ obs: e.target.value })} />
        </label>
      </section>

      <div className="fixed bottom-0 left-0 right-0 md:left-auto bg-white border-t border-pcp-line p-3 flex gap-2 z-20">
        <button type="button" onClick={onVoltar} className="flex-1 h-11 rounded bg-white border border-pcp-line text-pcp-ink text-[14px]">
          Voltar à lista
        </button>
        <button
          type="button"
          onClick={() => {
            onChange({ st: 'Coletado' });
            onVoltar();
          }}
          className="flex-1 h-11 rounded bg-[#2f9e5a] text-white text-[14px] font-semibold"
        >
          Marcar como coletado
        </button>
      </div>
    </div>
  );
}

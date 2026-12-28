import React, { useMemo, useState } from 'react';
import { foiColetado, resultado } from '../coleta/coletaService';

const SEM_DATA = 'sem data';
const fmtDia = (d) => {
  if (d === SEM_DATA) return 'Sem data';
  const [a, m, dia] = d.split('-').map(Number);
  const semana = new Date(a, m - 1, dia).toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '');
  return `${String(dia).padStart(2, '0')}/${String(m).padStart(2, '0')}/${a} (${semana})`;
};

const th = 'px-3 py-2 text-[12px] font-semibold text-pcp-muted whitespace-nowrap';
const td = 'px-3 py-2 text-[13px] text-pcp-ink';

// Coletas concluídas por dia e por quem coletou.
export default function AcompanhamentoColeta({ lista, registros, onAbrir }) {
  const [diaSel, setDiaSel] = useState('');
  const [pessoaSel, setPessoaSel] = useState('');

  const { coletas, dias, pessoas, contagem, andamento } = useMemo(() => {
    const feitas = [];
    const abertas = [];
    const cont = {};
    lista.itens.forEach((i) => {
      const r = registros[i.id];
      if (!r) return;
      if (r.st === 'Em andamento') abertas.push({ i, r });
      if (!foiColetado(r)) return;
      const quando = r.coletadoEm || r.data;
      const dia = quando.slice(0, 10) || SEM_DATA;
      const pessoa = (r.coletadoPor || r.col).trim() || 'Não informado';
      feitas.push({ i, r, dia, pessoa, hora: quando.slice(11, 16) });
      cont[`${dia}|${pessoa}`] = (cont[`${dia}|${pessoa}`] || 0) + 1;
    });
    const total = (campo, v) => feitas.filter((c) => c[campo] === v).length;
    return {
      coletas: feitas,
      andamento: abertas,
      contagem: cont,
      dias: [...new Set(feitas.map((c) => c.dia))]
        .sort((a, b) => (a === SEM_DATA ? 1 : b === SEM_DATA ? -1 : b.localeCompare(a)))
        .map((d) => ({ id: d, total: total('dia', d) })),
      pessoas: [...new Set(feitas.map((c) => c.pessoa))]
        .map((p) => ({ id: p, total: total('pessoa', p) }))
        .sort((a, b) => b.total - a.total || a.id.localeCompare(b.id)),
    };
  }, [lista, registros]);

  const selecionar = (dia, pessoa) => {
    const mesmo = diaSel === dia && pessoaSel === pessoa;
    setDiaSel(mesmo ? '' : dia);
    setPessoaSel(mesmo ? '' : pessoa);
  };

  const detalhe = coletas
    .filter((c) => (!diaSel || c.dia === diaSel) && (!pessoaSel || c.pessoa === pessoaSel))
    .sort(
      (a, b) =>
        dias.findIndex((d) => d.id === a.dia) - dias.findIndex((d) => d.id === b.dia) || b.hora.localeCompare(a.hora)
    );

  const celula = (dia, pessoa, n) => {
    const ativo = diaSel === dia && pessoaSel === pessoa && (dia || pessoa);
    return (
      <button
        type="button"
        aria-pressed={Boolean(ativo)}
        aria-label={`${n} coletas, ${dia ? fmtDia(dia) : 'todos os dias'}, ${pessoa || 'todos os usuários'}`}
        onClick={() => selecionar(dia, pessoa)}
        className={`min-w-[36px] h-8 px-2 rounded tabular-nums font-semibold ${ativo ? 'bg-pcp-navy text-white' : 'text-pcp-navy hover:bg-pcp-side'}`}
      >
        {n}
      </button>
    );
  };

  return (
    <div className="px-4 md:px-6 pb-8 space-y-5">
      {coletas.length === 0 ? (
        <p className="text-[13px] text-pcp-muted py-6">Nenhum item coletado ainda.</p>
      ) : (
        <>
          <section>
            <h2 className="text-[15px] font-bold text-pcp-ink mb-2">Itens coletados por dia e usuário</h2>
            <div className="overflow-x-auto bg-white border border-pcp-line rounded">
              <table className="w-full border-collapse">
                <thead className="bg-pcp-side">
                  <tr>
                    <th className={`${th} text-left`}>Dia</th>
                    {pessoas.map((p) => (
                      <th key={p.id} className={`${th} text-right`}>{p.id}</th>
                    ))}
                    <th className={`${th} text-right`}>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {dias.map((d) => (
                    <tr key={d.id} className="border-t border-pcp-line">
                      <td className={`${td} whitespace-nowrap`}>{fmtDia(d.id)}</td>
                      {pessoas.map((p) => {
                        const n = contagem[`${d.id}|${p.id}`];
                        return (
                          <td key={p.id} className={`${td} text-right`}>
                            {n ? celula(d.id, p.id, n) : <span className="px-2 text-pcp-muted">-</span>}
                          </td>
                        );
                      })}
                      <td className={`${td} text-right`}>{celula(d.id, '', d.total)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-pcp-line bg-pcp-side">
                    <td className={`${td} font-bold`}>Total</td>
                    {pessoas.map((p) => (
                      <td key={p.id} className={`${td} text-right`}>{celula('', p.id, p.total)}</td>
                    ))}
                    <td className={`${td} text-right`}>{celula('', '', coletas.length)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
            <p className="mt-1.5 text-[12px] text-pcp-muted">Clique em um número para ver só aqueles itens.</p>
          </section>

          <section>
            <h2 className="text-[15px] font-bold text-pcp-ink mb-2">
              {diaSel ? fmtDia(diaSel) : 'Todos os dias'}
              {pessoaSel ? ` · ${pessoaSel}` : ''} · {detalhe.length} {detalhe.length === 1 ? 'item' : 'itens'}
            </h2>
            <div className="overflow-x-auto bg-white border border-pcp-line rounded">
              <table className="w-full border-collapse">
                <thead className="bg-pcp-side">
                  <tr>
                    {['Dia', 'Hora', 'Usuário', 'Item', 'Processo', 'Tempo', 'Ciclos', 'Status'].map((c) => (
                      <th key={c} className={`${th} text-left`}>{c}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {detalhe.map(({ i, r, dia, hora, pessoa }) => {
                    const a = resultado(r, i.metodo);
                    return (
                      <tr key={i.id} className="border-t border-pcp-line">
                        <td className={`${td} whitespace-nowrap`}>{fmtDia(dia)}</td>
                        <td className={`${td} tabular-nums`}>{hora || '-'}</td>
                        <td className={`${td} whitespace-nowrap`}>{pessoa}</td>
                        <td className={`${td} min-w-[220px]`}>
                          <button type="button" onClick={() => onAbrir(i.id)} className="text-left text-pcp-navy hover:underline">
                            <b>{i.codigo}</b> {i.desc}
                          </button>
                        </td>
                        <td className={`${td} whitespace-nowrap`}>{lista.processos[i.proc]}</td>
                        <td className={`${td} whitespace-nowrap tabular-nums`}>
                          {a ? `${a.min.toFixed(2).replace('.', ',')} min/${i.un}` : 'sem tempo'}
                        </td>
                        <td className={`${td} tabular-nums`}>{a ? a.n : 0}</td>
                        <td className={td}>{r.st}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {andamento.length > 0 && (
        <section>
          <h2 className="text-[15px] font-bold text-pcp-ink mb-2">Em andamento agora · {andamento.length}</h2>
          <ul className="bg-white border border-pcp-line rounded divide-y divide-pcp-line">
            {andamento.map(({ i, r }) => (
              <li key={i.id} className="px-3 py-2 text-[13px] text-pcp-ink">
                <button type="button" onClick={() => onAbrir(i.id)} className="text-left text-pcp-navy hover:underline">
                  <b>{i.codigo}</b> {i.desc}
                </button>
                <div className="text-[12px] text-pcp-muted">
                  {lista.processos[i.proc]} · {r.col || 'Não informado'}
                  {r.data ? ` · iniciado em ${fmtDia(r.data)}` : ''}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

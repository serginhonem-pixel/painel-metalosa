import React, { useEffect, useRef, useState } from 'react';
import { publicarEtiqueta } from '../ops/opsService';

// Recebe as OPs que o Painel de OPs (favorito rodando dentro do Sankhya) manda para o app.
// O painel abre esta página com ?receber-ops=1 e conversa por postMessage:
//   app -> painel  { tipo: 'ops-app-pronto' }
//   painel -> app  { tipo: 'ops-publicar', empresaTxt, etiquetas: [{ etiqueta, ops: [...] }] }
//   app -> painel  { tipo: 'ops-publicado', ok, msg }
// Só aceita mensagens da janela que abriu esta página e de um endereço do Sankhya.
const origemSankhya = (origin) => {
  try {
    const u = new URL(origin);
    return u.protocol === 'https:' && /sankhya/i.test(u.hostname);
  } catch {
    return false;
  }
};

export default function ReceberOps({ autor, permitido, onConcluir }) {
  const [estado, setEstado] = useState(permitido ? 'aguardando' : 'negado');
  const [msg, setMsg] = useState('');
  const recebido = useRef(false);

  useEffect(() => {
    if (!permitido) return undefined;
    const opener = window.opener;
    if (!opener) {
      setEstado('erro');
      setMsg('Esta página precisa ser aberta pelo botão "Publicar no app" do Painel de OPs.');
      return undefined;
    }

    const responder = (origin, ok, texto) => {
      try {
        opener.postMessage({ tipo: 'ops-publicado', ok, msg: texto }, origin);
      } catch {
        /* a janela do painel pode ter sido fechada */
      }
    };

    const onMessage = async (ev) => {
      if (ev.source !== opener || !origemSankhya(ev.origin)) return;
      const d = ev.data;
      if (!d || d.tipo !== 'ops-publicar' || recebido.current) return;
      recebido.current = true;
      setEstado('publicando');
      try {
        const grupos = Array.isArray(d.etiquetas) ? d.etiquetas : [];
        if (!grupos.length) throw new Error('O painel não mandou nenhuma OP.');
        const partes = [];
        let total = 0;
        for (const g of grupos) {
          const r = await publicarEtiqueta({ etiqueta: g.etiqueta, ops: g.ops || [], autor, empresaTxt: d.empresaTxt });
          total += r.publicadas;
          partes.push(`${g.etiqueta}: ${r.publicadas} OP(s)${r.removidas ? `, ${r.removidas} saíram da etiqueta` : ''}`);
        }
        const texto = `Publicado no app: ${total} OP(s).\n${partes.join('\n')}`;
        setEstado('ok');
        setMsg(texto);
        responder(ev.origin, true, texto);
      } catch (e) {
        const texto = `Não foi possível publicar: ${e.code || e.message}`;
        setEstado('erro');
        setMsg(texto);
        responder(ev.origin, false, texto);
        recebido.current = false;
      }
    };

    window.addEventListener('message', onMessage);
    // O painel só manda as OPs depois de saber que o app abriu e está logado.
    const avisar = () => {
      try {
        opener.postMessage({ tipo: 'ops-app-pronto' }, '*');
      } catch {
        /* sem opener */
      }
    };
    avisar();
    const t = setInterval(() => {
      if (!recebido.current) avisar();
    }, 1500);
    return () => {
      window.removeEventListener('message', onMessage);
      clearInterval(t);
    };
  }, [permitido, autor]);

  const titulo = {
    aguardando: 'Esperando as OPs do Painel de OPs...',
    publicando: 'Publicando as OPs...',
    ok: 'OPs publicadas',
    erro: 'Não deu certo',
    negado: 'Sem permissão para publicar',
  }[estado];

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-[#0f1a33]/45 p-4">
      <div className="w-full max-w-md border border-pcp-line bg-white shadow-xl">
        <div className="border-b-[3px] border-pcp-navy px-5 py-3 text-[15px] font-bold text-pcp-navy-ink">{titulo}</div>
        <div className="px-5 py-4 text-[13px] text-pcp-ink whitespace-pre-line">
          {estado === 'negado' && 'Só o PCP publica OPs no app. Entre com o login do PCP.'}
          {estado === 'aguardando' && 'Deixe a aba do Painel de OPs aberta. Isso leva poucos segundos.'}
          {estado === 'publicando' && 'Gravando no app. Não feche esta aba.'}
          {(estado === 'ok' || estado === 'erro') && msg}
        </div>
        <div className="flex justify-end gap-2 border-t border-pcp-line-soft px-5 py-3">
          <button
            type="button"
            disabled={estado === 'publicando'}
            onClick={onConcluir}
            className="h-9 rounded-[3px] bg-pcp-navy px-4 text-[13px] font-bold text-white hover:bg-pcp-navy-hover disabled:opacity-45"
          >
            {estado === 'ok' ? 'Ver as OPs' : 'Fechar'}
          </button>
        </div>
      </div>
    </div>
  );
}

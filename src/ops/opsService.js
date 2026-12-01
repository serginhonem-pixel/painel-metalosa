// OPs publicadas pelo Painel de OPs (favorito do Sankhya) para os líderes imprimirem no app.
//   ops_impressao/{OP}        uma OP por documento (foto do momento da publicação)
//   ops_etiquetas/{slug}      resumo de cada etiqueta publicada (ex.: "PMP DEZEMBRO 2026")
import {
  collection,
  deleteField,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../firebase';

const COL_OPS = 'ops_impressao';
const COL_ETQ = 'ops_etiquetas';
const LOTE = 400; // writeBatch aceita até 500 operações

export const slugEtiqueta = (nome) =>
  String(nome || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'sem-etiqueta';

async function emLotes(itens, aplicar) {
  for (let i = 0; i < itens.length; i += LOTE) {
    const batch = writeBatch(db);
    itens.slice(i, i + LOTE).forEach((item) => aplicar(batch, item));
    await batch.commit();
  }
}

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

// Só aceita os campos conhecidos: o pacote vem de outra janela.
export function normalizarOp(o, etiqueta) {
  const op = String(o?.op ?? '').replace(/\D/g, '');
  if (!op) return null;
  return {
    op,
    etiqueta,
    prod: String(o.prod ?? ''),
    prodNome: String(o.prodNome ?? '').slice(0, 200),
    un: String(o.un ?? '').slice(0, 10),
    qp: num(o.qp),
    saldo: num(o.saldo),
    inc: String(o.inc ?? '').slice(0, 19),
    prev: String(o.prev ?? '').slice(0, 19),
    procCod: String(o.procCod ?? ''),
    procDesc: String(o.procDesc ?? '').slice(0, 120),
    procVersao: String(o.procVersao ?? ''),
    empresa: String(o.empresa ?? '').slice(0, 80),
    criadaPor: String(o.criadaPor ?? '').slice(0, 80),
    situacao: String(o.situacao ?? '').slice(0, 40),
    mats: (Array.isArray(o.mats) ? o.mats : []).slice(0, 200).map((m) => ({
      mp: String(m?.mp ?? ''),
      nome: String(m?.nome ?? '').slice(0, 200),
      un: String(m?.un ?? '').slice(0, 10),
      q: num(m?.q),
    })),
  };
}

// Publica (ou republica) uma etiqueta. As OPs que saíram da etiqueta são removidas;
// a marca de "impressa" das que continuam é preservada.
export async function publicarEtiqueta({ etiqueta, ops, autor, empresaTxt }) {
  const nome = String(etiqueta || '').trim().slice(0, 40);
  if (!nome) throw new Error('Etiqueta vazia.');
  const lista = ops.map((o) => normalizarOp(o, nome)).filter(Boolean);
  if (!lista.length) throw new Error('Nenhuma OP válida para publicar.');

  const existentes = await getDocs(query(collection(db, COL_OPS), where('etiqueta', '==', nome)));
  const novas = new Set(lista.map((o) => o.op));
  const remover = existentes.docs.filter((d) => !novas.has(d.id)).map((d) => d.ref);

  await emLotes(lista, (batch, o) =>
    batch.set(doc(db, COL_OPS, o.op), { ...o, publicadoEm: serverTimestamp(), publicadoPor: autor || '' }, { merge: true })
  );
  await emLotes(remover, (batch, ref) => batch.delete(ref));

  const processos = new Set(lista.map((o) => o.procCod));
  const bt = writeBatch(db);
  bt.set(doc(db, COL_ETQ, slugEtiqueta(nome)), {
    etiqueta: nome,
    totalOps: lista.length,
    totalProcessos: processos.size,
    empresaTxt: String(empresaTxt || '').slice(0, 80),
    publicadoEm: serverTimestamp(),
    publicadoPor: autor || '',
  });
  await bt.commit();
  return { publicadas: lista.length, removidas: remover.length };
}

export function ouvirEtiquetas(cb, onErro) {
  return onSnapshot(
    collection(db, COL_ETQ),
    (snap) => {
      const itens = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      itens.sort((a, b) => (b.publicadoEm?.toMillis?.() || 0) - (a.publicadoEm?.toMillis?.() || 0));
      cb(itens);
    },
    onErro
  );
}

export function ouvirOpsDaEtiqueta(etiqueta, cb, onErro) {
  return onSnapshot(
    query(collection(db, COL_OPS), where('etiqueta', '==', etiqueta)),
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
    onErro
  );
}

export async function marcarImpressas(opIds, usuario) {
  await emLotes(opIds, (batch, id) =>
    batch.update(doc(db, COL_OPS, String(id)), { impressaEm: serverTimestamp(), impressaPor: usuario || '' })
  );
}

export async function desmarcarImpressas(opIds) {
  await emLotes(opIds, (batch, id) =>
    batch.update(doc(db, COL_OPS, String(id)), { impressaEm: deleteField(), impressaPor: deleteField() })
  );
}

export async function excluirEtiqueta(etiqueta) {
  const snap = await getDocs(query(collection(db, COL_OPS), where('etiqueta', '==', etiqueta)));
  await emLotes(snap.docs.map((d) => d.ref), (batch, ref) => batch.delete(ref));
  const bt = writeBatch(db);
  bt.delete(doc(db, COL_ETQ, slugEtiqueta(etiqueta)));
  await bt.commit();
}

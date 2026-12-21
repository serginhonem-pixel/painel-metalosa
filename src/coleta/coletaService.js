// Coleta de tempos: um documento por item coletado.
//   coleta_tempos/{lista}__{item}   ex.: 130700__130702_44
// Os dados também ficam no aparelho (localStorage), porque a coleta é feita no chão de fábrica.
import { collection, doc, onSnapshot, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { db } from '../firebase';

const COL = 'coleta_tempos';
export const NUM_CICLOS = 11; // o 1º é descartado
export const STATUS = ['A fazer', 'Em andamento', 'Coletado', 'Validado'];

export const registroVazio = () => ({
  st: 'A fazer',
  c: Array(NUM_CICLOS).fill(''),
  setup: '',
  ops: '',
  maq: '',
  conf: '',
  obs: '',
  ppc: '',
  data: '',
  col: '',
});

// Normaliza o que vier do aparelho ou do Firestore.
export const normalizarRegistro = (r) => {
  const v = registroVazio();
  if (!r || typeof r !== 'object') return v;
  const txt = (x, max = 500) => String(x ?? '').slice(0, max);
  return {
    st: STATUS.includes(r.st) ? r.st : 'A fazer',
    c: Array.from({ length: NUM_CICLOS }, (_, i) => txt(Array.isArray(r.c) ? r.c[i] : '', 12)),
    setup: txt(r.setup, 12),
    ops: txt(r.ops, 6),
    maq: txt(r.maq, 80),
    conf: txt(r.conf, 20),
    obs: txt(r.obs, 1000),
    ppc: txt(r.ppc, 8),
    data: txt(r.data, 10),
    col: txt(r.col, 80),
  };
};

// Média dos ciclos válidos (sem o 1º), em min por unidade.
export function resultado(r, metodo) {
  const v = r.c
    .slice(1)
    .map(Number)
    .filter((x) => x > 0);
  if (!v.length) return null;
  let m = v.reduce((a, b) => a + b, 0) / v.length / 60;
  if (metodo === 'C' && Number(r.ppc) > 0) m /= Number(r.ppc);
  return { min: m, n: v.length };
}

const chaveLocal = (lista) => `coleta-tempos-${lista}`;

export function lerLocal(lista) {
  try {
    const o = JSON.parse(localStorage.getItem(chaveLocal(lista)) || '{}');
    const out = {};
    Object.entries(o.r || {}).forEach(([id, r]) => {
      out[id] = normalizarRegistro(r);
    });
    return { r: out, coletor: String(o.coletor || '') };
  } catch {
    return { r: {}, coletor: '' };
  }
}

export function gravarLocal(lista, dados) {
  try {
    localStorage.setItem(chaveLocal(lista), JSON.stringify(dados));
    return true;
  } catch {
    return false;
  }
}

export function ouvirColeta(lista, onDados, onErro) {
  return onSnapshot(
    query(collection(db, COL), where('lista', '==', lista)),
    (snap) => {
      const out = {};
      snap.docs.forEach((d) => {
        const x = d.data();
        if (x.item) out[x.item] = normalizarRegistro(x);
      });
      onDados(out);
    },
    onErro
  );
}

export function salvarRegistro(lista, item, registro, usuario) {
  return setDoc(
    doc(db, COL, `${lista}__${item}`),
    {
      ...normalizarRegistro(registro),
      lista,
      item,
      atualizadoPor: String(usuario || '').slice(0, 80),
      atualizadoEm: serverTimestamp(),
    },
    { merge: true }
  );
}

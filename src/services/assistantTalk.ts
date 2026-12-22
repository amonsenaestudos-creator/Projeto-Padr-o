/**
 * Camada de conversa do assistente local.
 *
 * O assistente não é um modelo de linguagem: ele lê frases com regras. Este
 * arquivo existe para que essas regras tolerem o jeito real de escrever no
 * celular: abreviação, gíria, falta de acento, letra trocada e frase sem verbo.
 *
 * Nada aqui depende de rede. Tudo é determinístico, então dá para testar.
 */

/** Abreviações e gírias comuns trocadas por palavras que as regras entendem. */
const SLANG: Record<string, string> = {
  vc: 'voce', vcs: 'voces', ce: 'voce',
  q: 'que', pq: 'porque', pqp: 'nossa', oq: 'o que',
  hj: 'hoje', amh: 'amanha', amanha: 'amanha', ontem: 'ontem',
  tbm: 'tambem', tb: 'tambem', tmb: 'tambem',
  td: 'tudo', tdo: 'tudo', tudu: 'tudo',
  blz: 'beleza', bele: 'beleza', bles: 'beleza', blza: 'beleza',
  vlw: 'obrigado', obg: 'obrigado', obgd: 'obrigado', brigado: 'obrigado', brigadao: 'obrigado', grato: 'obrigado',
  flw: 'falou',
  kd: 'onde esta', cade: 'onde esta',
  pfv: 'por favor', pf: 'por favor', pff: 'por favor', plmdds: 'por favor',
  mds: 'nossa', vdd: 'verdade', sdd: 'saudade', sdds: 'saudade',
  bora: 'vamos', boralá: 'vamos', boraa: 'vamos', vamo: 'vamos', vamus: 'vamos',
  pra: 'para', pras: 'para as', pro: 'para o', pros: 'para os',
  ta: 'esta', tah: 'esta', to: 'estou', tou: 'estou', tamo: 'estamos', tamos: 'estamos',
  qnd: 'quando', qdo: 'quando', cmg: 'comigo', ctg: 'contigo',
  mto: 'muito', mt: 'muito', mts: 'muitos',
  dps: 'depois', agr: 'agora', hjje: 'hoje',
  tmj: 'tamo junto', sqn: 'brincadeira', kkk: '', kkkk: '', rs: '', rsrs: '',
  mano: '', cara: '', vei: '', bro: '', parca: '', tipo: '', ne: '',
};

/** Palavras de preenchimento que não mudam a intenção da frase. */
const FILLERS = new Set(['', 'ai', 'e', 'entao', 'bem', 'bom', 'so', 'apenas', 'mesmo', 'agora']);

export function expandSlang(text: string): string {
  const words = text.split(/\s+/);
  const out: string[] = [];
  for (const word of words) {
    const clean = word.replace(/[.,!?;:]+$/g, '');
    const tail = word.slice(clean.length);
    const replacement = SLANG[clean];
    const next = replacement === undefined ? word : `${replacement}${tail}`;
    if (next === '') continue;
    out.push(next);
  }
  return out.join(' ').replace(/\s+/g, ' ').trim();
}

/** Tira o "amaciante" do começo: "bora adicionar X" vira "adicionar X". */
const SOFT_PREFIX = /^(?:por favor,?\s+|bora\s+|vamos\s+|quero\s+|queria\s+|preciso\s+|tenho que\s+|tenho de\s+|vou\s+|vamos la,?\s+|me ajuda a\s+|me ajuda\s+|pode\s+|podia\s+|sera que voce pode\s+)/;

export function stripSoftening(text: string): string {
  let current = text.trim();
  for (let i = 0; i < 2; i += 1) {
    const next = current.replace(SOFT_PREFIX, '').trim();
    if (next === current || next.length === 0) break;
    current = next;
  }
  return current;
}

export type TalkKind =
  | 'greet_morning'
  | 'greet_afternoon'
  | 'greet_evening'
  | 'greet'
  | 'mood_good'
  | 'mood_bad'
  | 'tired'
  | 'overwhelmed'
  | 'stuck'
  | 'bored'
  | 'about'
  | 'capabilities'
  | 'thanks'
  | 'bye'
  | 'affirm'
  | 'deny'
  | 'joke';

const RX = {
  morning: /\b(?:bom dia|bom diaa+|dia bom)\b/,
  afternoon: /\bboa tarde\b/,
  evening: /\bboa noite\b/,
  greet: /^(?:oi+|ola+|eai|e ai|ea|opa|salve|hey|hi|hello|fala tu|fala ai|chegando|tudo bem|tudo bom|tudo certo|de boa|suave|tranquilo|beleza|joia)\b/,
  moodGood: /\b(?:estou bem|estou otimo|estou otima|otimo|otima|feliz|animado|animada|empolgado|empolgada|bem demais|show de bola|top|massa|daora|maneiro|alegre|de boa demais)\b/,
  moodBad: /\b(?:mal|triste|pra baixo|desanimado|desanimada|ansioso|ansiosa|estressado|estressada|irritado|irritada|chorando|sofrendo|pesado|dificil|difícil)\b/,
  tired: /\b(?:cansad[oa]|cansada|exaust[oa]|sem energia|dormi mal|insonia|com sono|sono|acabado)\b/,
  overwhelmed: /\b(?:sobrecarregad[oa]|muita coisa|muito trabalho|nao dou conta|correndo|caos|bagunca|perdid[oa]|sem tempo|aflit[oa]|socorro|surto|atolad[oa]|enrolad[oa]|ferrad[oa])\b/,
  stuck: /\b(?:nao sei por onde|por onde comec|nao sei o que fazer|nem sei|nao sei como|travad[oa]|empacad[oa]|sem rumo|sem ideia)\b/,
  bored: /\b(?:entediad[oa]|tedio|sem nada para fazer|chato|sem graca)\b/,
  about: /(?:quem (?:e|es) voce|seu nome|qual (?:e )?o seu nome|voce (?:e|eh) (?:uma |um )?(?:ia|inteligencia artificial|robo|humano|gente|bot)|o que voce (?:e|eh)|como voce funciona|voce pensa)/,
  capabilities: /(?:o que voce (?:faz|sabe|pode|consegue)|o que (?:da|dá|posso)|quais (?:sao )?(?:as )?(?:funcoes|coisas|recursos)|para que voce serve|me mostra o que|o que tem aqui|do que voce e capaz)/,
  thanks: /\b(?:obrigad[oa]|valeu|agradec\w*|thanks|grato)\b/,
  bye: /\b(?:tchau|ate mais|ate logo|falou|boa noite tchau|vou nessa|ate amanha)\b/,
  affirm: /^(?:sim|isso|exato|exatamente|claro|pode|pode ser|vai|bora|manda|confirmo|uhum|aham|ok|okay|certo|beleza|com certeza|acho que sim)\b/,
  deny: /^(?:nao|n|deixa|deixa pra depois|depois|agora nao|cancelar|cancela|melhor nao|acho que nao)\b/,
  joke: /\b(?:conta uma piada|piada|me anime|anima ai|algo engraçado|algo engraccado|me distrai)\b/,
};

const wordCount = (text: string) => text.split(/\s+/).filter((w) => w.length > 0).length;

/** Palavras que, sozinhas, formam só um cumprimento. */
const GREET_WORDS = new Set([
  'oi', 'oia', 'ola', 'eai', 'ea', 'opa', 'salve', 'hey', 'hi', 'hello', 'fala', 'tu', 'ai',
  'bom', 'boa', 'dia', 'tarde', 'noite', 'tudo', 'bem', 'certo', 'de', 'suave', 'tranquilo',
  'beleza', 'joia', 'por', 'favor', 'meu', 'minha', 'amigo', 'amiga', 'gente', 'entao', 'e',
]);

/** "bom dia, o que tenho hoje?" não é conversa fiada: tem pergunta depois. */
function isJustGreeting(q: string): boolean {
  const words = q.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
  return words.length > 0 && words.every((word) => GREET_WORDS.has(word));
}

/** Detecta conversa fiada só quando a frase inteira é conversa fiada. */
export function detectTalk(normalized: string): TalkKind | null {
  const q = normalized.trim();
  if (!q) return null;
  const words = wordCount(q);
  if (words > 12) return null;

  if (isJustGreeting(q)) {
    if (RX.morning.test(q)) return 'greet_morning';
    if (RX.afternoon.test(q)) return 'greet_afternoon';
    if (RX.evening.test(q)) return 'greet_evening';
    if (RX.greet.test(q) || words <= 3) return 'greet';
  }

  if (RX.joke.test(q) && words <= 8) return 'joke';
  if (RX.about.test(q)) return 'about';
  if (RX.capabilities.test(q)) return 'capabilities';
  if (RX.stuck.test(q)) return 'stuck';
  if (RX.overwhelmed.test(q)) return 'overwhelmed';
  if (RX.tired.test(q)) return 'tired';
  if (RX.bored.test(q)) return 'bored';
  if (RX.moodBad.test(q) && words <= 8) return 'mood_bad';
  if (RX.moodGood.test(q) && words <= 8) return 'mood_good';
  if (RX.thanks.test(q) && words <= 6) return 'thanks';
  if (RX.bye.test(q) && words <= 6) return 'bye';
  if (RX.affirm.test(q) && words <= 4) return 'affirm';
  if (RX.deny.test(q) && words <= 4) return 'deny';
  return null;
}

export interface TalkContext {
  name?: string;
  hour?: number;
  pending: number;
  todayTasks: number;
  overdue: number;
  events: number;
  habitsDone: number;
  habitsTotal: number;
  nextTask?: string | null;
  assistantName?: string;
}

const who = (ctx: TalkContext) => (ctx.name ? `, ${ctx.name.split(' ')[0]}` : '');

function stateLine(ctx: TalkContext): string {
  const parts: string[] = [];
  if (ctx.pending > 0) {
    parts.push(`${ctx.todayTasks} ${ctx.todayTasks === 1 ? 'tarefa' : 'tarefas'} para hoje`);
    if (ctx.overdue > 0) parts.push(`${ctx.overdue} atrasada${ctx.overdue === 1 ? '' : 's'}`);
  } else {
    parts.push('nenhuma tarefa pendente');
  }
  if (ctx.events > 0) parts.push(`${ctx.events} compromisso${ctx.events === 1 ? '' : 's'}`);
  if (ctx.habitsTotal > 0) parts.push(`hábitos ${ctx.habitsDone}/${ctx.habitsTotal}`);
  return parts.join(' · ');
}

const NEXT_HINT = (ctx: TalkContext) => (ctx.nextTask
  ? `Se quiser um começo pequeno: “${ctx.nextTask}”.`
  : 'Posso montar o dia com você: diga “organizar meu dia”.');

/** Respostas de conversa. Curta, útil e sem fingir sentimentos que não existem. */
export function talkReply(kind: TalkKind, ctx: TalkContext): string {
  switch (kind) {
    case 'greet_morning':
      return `Bom dia${who(ctx)}. ${stateLine(ctx)}. ${NEXT_HINT(ctx)}`;
    case 'greet_afternoon':
      return `Boa tarde${who(ctx)}. ${stateLine(ctx)}. ${NEXT_HINT(ctx)}`;
    case 'greet_evening':
      return `Boa noite${who(ctx)}. ${stateLine(ctx)}. Se o dia já foi, dá para fechar em Revisão sem abrir mil abas.`;
    case 'greet':
      return `Oi${who(ctx)}. Tô aqui: ${stateLine(ctx)}. Pode falar do seu jeito, com gíria e abreviação, eu me viro. ${NEXT_HINT(ctx)}`;
    case 'mood_good':
      return `Boa${who(ctx)}. Quando o ânimo tá em cima, vale adiantar aquela tarefa que você vive empurrando. ${NEXT_HINT(ctx)}`;
    case 'mood_bad':
      return `Entendi${who(ctx)}. Dia ruim não pede produtividade heroica. Escolhe só uma coisa pequena e o resto pode esperar. Posso “organizar meu dia” deixando só o essencial.`;
    case 'tired':
      return `Cansaço conta como informação. Se não der para render agora, pausa de dois minutos nos jogos ou um cochilo valem mais que insistir. Se precisar entregar algo, me diz o que é e eu acho a tarefa mais curta.`;
    case 'overwhelmed':
      return `Respira${who(ctx)}. Não precisa resolver tudo hoje. Da lista que tenho aqui, ${stateLine(ctx)}. ${NEXT_HINT(ctx)} Se quiser, digo “organizar meu dia”: eu separo o que é hoje do que pode esperar e você decide com a cabeça mais fria.`;
    case 'stuck':
      return `Sem problema, é normal travar. Vamos por partes. ${NEXT_HINT(ctx)} Também posso “organizar meu dia” e você só confirma o que faz sentido.`;
    case 'bored':
      return `Tédio também é espaço. Tem jogos curtos em /jogos (memória, reflexo, cálculo), a lista de Lazer guarda ideias, ou posso sugerir algo do que você já anotou. Quer que eu sorteie uma ideia?`;
    case 'about':
      return 'Sou um assistente local, feito de regras, não de um modelo de linguagem. Entendo frases, gírias e erros de digitação porque tenho um dicionário e regras aqui no aparelho, não porque “aprendi” com você. Leio somente os dados salvos neste navegador e não mando nada para fora.';
    case 'capabilities':
      return [
        'Faço quatro coisas, na prática:',
        '1. Respondo sobre o que está salvo aqui: “o que tenho hoje?”, “e amanhã?”, “tarefas atrasadas”, “como estão minhas notas?”, “quanto gastei este mês?”.',
        '2. Crio e mexo em registros, sempre com prévia e desfazer: tarefas, compromissos, notas, projetos, trabalhos, gastos, hábitos e temas.',
        '3. Organizo: “organizar meu dia”, “o que priorizar agora”, sugestões de horário livre e conflito de agenda.',
        '4. Abro áreas do app: “abrir jogos”, “abrir finanças”, “abrir ajuda”.',
        'Tem muito mais tela do que eu consigo listar: Estudos, Glow Up, Biblioteca, Mapas mentais, Relatórios e por aí. Diga “ajuda” para ver os comandos ou pergunte do seu jeito.',
      ].join(' ');
    case 'thanks':
      return `Disponha${who(ctx)}. Se precisar, é só chamar.`;
    case 'bye':
      return `Falou${who(ctx)}. Seus dados ficam salvos aqui, sem pressa.`;
    case 'affirm':
      return 'Fechado. Me diz o que você quer que eu faça agora: posso organizar o dia, abrir uma área ou criar algo com prévia.';
    case 'deny':
      return 'Tudo bem, nada foi alterado. Quando quiser, retomamos.';
    case 'joke':
      return 'Meu repertório é local e curto: por que a tarefa atrasada não usa relógio? Porque ela vive no “depois”. Pode ser melhor eu te ajudar a tirar uma do atraso: diga “tarefas atrasadas”.';
    default:
      return 'Tô aqui.';
  }
}

export function talkIntent(kind: TalkKind): 'greeting' | 'smalltalk' {
  return kind === 'greet' || kind === 'greet_morning' || kind === 'greet_afternoon' || kind === 'greet_evening'
    ? 'greeting'
    : 'smalltalk';
}

/**
 * Mascote sazonal do ORBE: discreto, sem gamificação e sem dados inventados.
 * O hemisfério é o sul (Brasil): verão em dez–fev, outono em mar–mai,
 * inverno em jun–ago e primavera em set–nov.
 */

export type SeasonId = 'summer' | 'autumn' | 'winter' | 'spring';

export interface SeasonInfo {
  id: SeasonId;
  label: string;
  phrase: string;
}

const SEASONS: Record<SeasonId, SeasonInfo> = {
  summer: { id: 'summer', label: 'Verão', phrase: 'Sol alto: beba água e faça pausas entre as tarefas.' },
  autumn: { id: 'autumn', label: 'Outono', phrase: 'Tempo de soltar o que pesa e guardar só o essencial.' },
  winter: { id: 'winter', label: 'Inverno', phrase: 'Vá com calma: o ritmo pode ser menor sem culpa.' },
  spring: { id: 'spring', label: 'Primavera', phrase: 'Tempo de plantar ideias novas e revisar o que já cresceu.' },
};

/** Estação do ano para uma data (mês 0–11), considerando o hemisfério sul. */
export function seasonForDate(date: Date): SeasonInfo {
  const month = date.getMonth();
  if (month === 11 || month <= 1) return SEASONS.summer;
  if (month <= 4) return SEASONS.autumn;
  if (month <= 7) return SEASONS.winter;
  return SEASONS.spring;
}

/** Saudação curta do mascote, combinando estação e nome quando existe. */
export function mascotGreeting(date: Date, name?: string): { season: SeasonInfo; message: string } {
  const season = seasonForDate(date);
  const who = name?.trim();
  return {
    season,
    message: who ? `${who}, ${season.phrase.charAt(0).toLowerCase()}${season.phrase.slice(1)}` : season.phrase,
  };
}

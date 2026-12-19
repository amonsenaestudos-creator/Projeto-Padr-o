import type { LifeMode } from '@/utils/menuPrefs';

/**
 * Contexto do dia: o painel precisa mudar de acordo com o tipo de dia
 * (aula, quarta com chegada mais tarde, domingo com igreja, sábado livre e férias).
 * Função pura — fácil de testar e de ajustar sem tocar na interface.
 */

export type DayKind = 'aula' | 'quarta' | 'domingo' | 'sabado' | 'ferias' | 'feriado' | 'livre';

export interface DayContext {
  kind: DayKind;
  label: string;
  /** Frase curta explicando como o dia costuma ser. */
  summary: string;
  /** O que mais importa hoje, em ordem. */
  priorities: string[];
  /** Dica de carga: o app usa para não sugerir demais. */
  capacity: 'cheio' | 'medio' | 'leve';
}

export function weekdayOfISODate(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  if (!y || !m || !d) return new Date().getDay();
  return new Date(y, m - 1, d).getDay();
}

export function describeDayContext(input: { date: string; lifeMode: LifeMode; holidayName?: string | null }): DayContext {
  if (input.lifeMode === 'ferias') {
    return {
      kind: 'ferias',
      label: 'Férias',
      summary: 'Rotina flexível: programação, projetos, treino e organização, sem cobrança de horário rígido.',
      priorities: ['Programação (1h)', 'Projeto (1h)', 'Treino nos dias programados', 'Lazer sem culpa'],
      capacity: 'medio',
    };
  }

  if (input.holidayName) {
    return {
      kind: 'feriado',
      label: 'Feriado',
      summary: `${input.holidayName} — não há aula. Use o dia como um domingo leve ou adiante um projeto, sem tentar cumprir a rotina letiva.`,
      priorities: ['Descansar sem culpa', 'Um bloco de projeto ou estudo', 'Preparar o próximo dia de aula'],
      capacity: 'leve',
    };
  }

  const weekday = weekdayOfISODate(input.date);

  if (weekday === 0) {
    return {
      kind: 'domingo',
      label: 'Domingo',
      summary: 'Igreja pela manhã e o resto do dia mais leve: família, descanso e revisão da semana.',
      priorities: ['Igreja 09:00–12:00', 'Revisão semanal 18:00', 'Dormir 21:30'],
      capacity: 'leve',
    };
  }

  if (weekday === 3) {
    return {
      kind: 'quarta',
      label: 'Quarta-feira',
      summary: 'Você chega em casa por volta das 16h. Tarde curta: alimentação, descanso e, se der, programação leve.',
      priorities: ['Aulas até 12:40', 'Almoço e descanso ao chegar', 'Treino ajustável'],
      capacity: 'leve',
    };
  }

  if (weekday === 6) {
    return {
      kind: 'sabado',
      label: 'Sábado',
      summary: 'Sem compromisso fixo. Bom dia para projetos, lazer e repor o sono.',
      priorities: ['Projeto ou programação', 'Lazer e família', 'Preparar a semana'],
      capacity: 'leve',
    };
  }

  if (weekday === 1 || weekday === 2 || weekday === 4 || weekday === 5) {
    return {
      kind: 'aula',
      label: 'Dia letivo',
      summary: 'Aula integral no IFBA, retorno às 14h. A tarde comporta pendências escolares, programação e treino.',
      priorities: ['Aulas 07:00–12:40', 'Pendências escolares 15:00', 'Programação 16:00', 'Mochila 20:00'],
      capacity: 'cheio',
    };
  }

  return {
    kind: 'livre',
    label: 'Dia livre',
    summary: 'Sem compromissos fixos. Escolha poucas coisas importantes e deixe espaço para descansar.',
    priorities: ['Uma tarefa importante', 'Movimento', 'Lazer'],
    capacity: 'medio',
  };
}

/** Quantas tarefas flexíveis cabem bem no dia, considerando o contexto. */
export function suggestedFlexibleTasks(context: DayContext): number {
  if (context.capacity === 'cheio') return 3;
  if (context.capacity === 'medio') return 4;
  return 2;
}

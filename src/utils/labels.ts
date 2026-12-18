export function priorityLabel(priority: string): string {
  const map: Record<string, string> = { low: 'Baixa', medium: 'Média', high: 'Alta', urgent: 'Urgente' };
  return map[priority] ?? priority;
}

export function priorityBadgeClass(priority: string): string {
  switch (priority) {
    case 'urgent': return 'badge-danger';
    case 'high': return 'badge-medium';
    case 'medium': return 'badge-low';
    case 'low': return 'badge-neutral';
    default: return 'badge-neutral';
  }
}

export function statusLabel(status: string): string {
  const map: Record<string, string> = {
    pending: 'Pendente',
    in_progress: 'Em andamento',
    completed: 'Concluída',
    postponed: 'Adiada',
    cancelled: 'Cancelada',
  };
  return map[status] ?? status;
}

export function statusBadgeClass(status: string): string {
  switch (status) {
    case 'completed': return 'badge-ok';
    case 'in_progress': return 'badge-info';
    case 'postponed': return 'badge-warn';
    case 'cancelled': return 'badge-neutral';
    case 'pending': return 'badge-neutral';
    default: return 'badge-neutral';
  }
}

export function categoryLabel(category: string): string {
  const map: Record<string, string> = {
    school: 'Escola',
    study: 'Estudos',
    home: 'Casa',
    personal: 'Pessoal',
    workout: 'Treino',
    other: 'Outros',
  };
  return map[category] ?? category;
}


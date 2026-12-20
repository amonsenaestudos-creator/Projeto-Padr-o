/**
 * Catálogo de integrações — só o que é tecnicamente honesto sem backend.
 *
 * Nenhum item aqui "conecta" com OAuth: ou usa embed/link oficial, ou usa uma
 * API pública sem autenticação, ou importa/exporta arquivo. Itens que exigem
 * backend ou chave aparecem marcados, sem botão de conectar fingido.
 */

export type IntegrationCategory = 'Música' | 'Produtividade' | 'Desenvolvimento' | 'Biblioteca' | 'Calendário';

export type IntegrationMode =
  | 'embed'
  | 'link'
  | 'public-api'
  | 'file-import'
  | 'file-export'
  | 'requires-key'
  | 'requires-backend';

export interface IntegrationDescriptor {
  id: string;
  name: string;
  category: IntegrationCategory;
  description: string;
  mode: IntegrationMode;
  /** O que sai do aparelho, em linguagem simples. */
  permissions: string;
  /** Ação principal disponível hoje. */
  action?: 'ics-import' | 'ics-export' | 'github' | 'route' | 'external';
  route?: string;
  externalUrl?: string;
  /** O que impede uma conexão automática. */
  requires?: string;
}

export const MODE_PT: Record<IntegrationMode, string> = {
  embed: 'Embed oficial',
  link: 'Link externo',
  'public-api': 'API pública',
  'file-import': 'Importar arquivo',
  'file-export': 'Exportar arquivo',
  'requires-key': 'Requer chave',
  'requires-backend': 'Requer backend',
};

export const INTEGRATIONS: IntegrationDescriptor[] = [
  {
    id: 'ics-calendar', name: 'Calendário (.ics)', category: 'Calendário',
    description: 'Importe um calendário exportado do Google, Outlook ou Apple e transforme em compromissos. Também exporta sua agenda para uso em outro app.',
    mode: 'file-import', permissions: 'O arquivo é lido e processado neste aparelho; nada é enviado.',
    action: 'ics-import',
  },
  {
    id: 'google-calendar', name: 'Google Calendar', category: 'Calendário',
    description: 'Sem login no app: no Google Agenda, use “Exportar” e importe o .ics aqui. O caminho inverso também funciona.',
    mode: 'requires-backend', permissions: 'Nada é enviado enquanto você não importar um arquivo.',
    requires: 'Sincronização automática exigiria OAuth com backend. Use o .ics acima.',
    action: 'ics-import',
  },
  {
    id: 'spotify', name: 'Spotify', category: 'Música',
    description: 'Playlists por link com player embutido oficial na Música. Curtidas e histórico do Spotify não são acessados.',
    mode: 'embed', permissions: 'Só o link da playlist/faixa é salvo; o player carrega do Spotify.',
    action: 'route', route: '/musica',
  },
  {
    id: 'youtube', name: 'YouTube / YouTube Music', category: 'Música',
    description: 'Vídeos e playlists por link, com player oficial embutido (domínio youtube-nocookie).',
    mode: 'embed', permissions: 'Só o link é salvo; o vídeo carrega do YouTube.',
    action: 'route', route: '/musica',
  },
  {
    id: 'deezer', name: 'Deezer', category: 'Música',
    description: 'Faixas, álbuns e playlists por link com o widget oficial.',
    mode: 'embed', permissions: 'Só o link é salvo; o player carrega do Deezer.',
    action: 'route', route: '/musica',
  },
  {
    id: 'soundcloud', name: 'SoundCloud', category: 'Música',
    description: 'Faixas públicas por link com o player oficial.',
    mode: 'embed', permissions: 'Só o link é salvo; o player carrega do SoundCloud.',
    action: 'route', route: '/musica',
  },
  {
    id: 'apple-music', name: 'Apple Music', category: 'Música',
    description: 'Álbuns, playlists e faixas por link com o embed oficial.',
    mode: 'embed', permissions: 'Só o link é salvo; o player carrega da Apple.',
    action: 'route', route: '/musica',
  },
  {
    id: 'github', name: 'GitHub (perfil público)', category: 'Desenvolvimento',
    description: 'Consulte repositórios públicos de um usuário pela API pública do GitHub, sem token e sem login.',
    mode: 'public-api', permissions: 'O nome de usuário sai do aparelho para api.github.com. Nenhum dado seu é enviado.',
    action: 'github',
  },
  {
    id: 'open-library', name: 'Open Library', category: 'Biblioteca',
    description: 'Busca de livros por título para preencher o Lazer, sem chave de API.',
    mode: 'public-api', permissions: 'Só o texto digitado na busca sai para openlibrary.org.',
    action: 'route', route: '/lazer',
  },
  {
    id: 'tmdb', name: 'TMDB (filmes e séries)', category: 'Biblioteca',
    description: 'Catálogo de filmes e séries. A API exige uma chave pessoal; o app não inclui chave própria.',
    mode: 'requires-key', permissions: 'Nada é enviado sem que você configure uma chave.',
    requires: 'Requer chave de API do TMDB. Sem ela, use o Lazer com título e link manuais.',
    action: 'route', route: '/lazer',
  },
  {
    id: 'google-tasks', name: 'Google Tasks', category: 'Produtividade',
    description: 'Sem login: exporte tarefas daqui em CSV/JSON e importe como quiser. A importação automática exigiria OAuth.',
    mode: 'requires-backend', permissions: 'Nada sai do aparelho; os arquivos são baixados por você.',
    requires: 'Requer OAuth com backend para sincronizar.',
    action: 'route', route: '/dados',
  },
  {
    id: 'google-drive', name: 'Google Drive', category: 'Produtividade',
    description: 'Baixe o backup do app e guarde no Drive manualmente. Integração automática exigiria OAuth.',
    mode: 'requires-backend', permissions: 'Nada é enviado automaticamente.',
    requires: 'Requer OAuth com backend.',
    action: 'route', route: '/dados',
  },
  {
    id: 'notion', name: 'Notion', category: 'Produtividade',
    description: 'Exporte suas anotações em JSON e importe no Notion. A API oficial exige token de integração.',
    mode: 'requires-key', permissions: 'Nada é enviado; o arquivo é seu.',
    requires: 'Requer token de integração do Notion (não configurado).',
    action: 'route', route: '/dados',
  },
  {
    id: 'trello', name: 'Trello', category: 'Produtividade',
    description: 'Use o quadro de Projetos no app; o Trello aceita JSON/CSV importado manualmente.',
    mode: 'requires-key', permissions: 'Nada é enviado.',
    requires: 'Requer chave e token do Trello (não configurado).',
    action: 'route', route: '/projetos',
  },
  {
    id: 'microsoft-todo', name: 'Microsoft To Do', category: 'Produtividade',
    description: 'Exporte tarefas em CSV e importe no To Do; o contrário também é possível via arquivo.',
    mode: 'requires-backend', permissions: 'Nada é enviado automaticamente.',
    requires: 'Requer OAuth Microsoft com backend.',
    action: 'route', route: '/dados',
  },
];

export function integrationsByCategory(): Array<{ category: IntegrationCategory; items: IntegrationDescriptor[] }> {
  const order: IntegrationCategory[] = ['Calendário', 'Música', 'Produtividade', 'Desenvolvimento', 'Biblioteca'];
  return order
    .map((category) => ({ category, items: INTEGRATIONS.filter((item) => item.category === category) }))
    .filter((group) => group.items.length > 0);
}

export function findIntegration(id: string): IntegrationDescriptor | null {
  return INTEGRATIONS.find((item) => item.id === id) ?? null;
}

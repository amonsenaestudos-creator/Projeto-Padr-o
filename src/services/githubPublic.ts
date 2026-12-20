/**
 * GitHub sem token: só dados públicos, com erros tratados de forma honesta.
 * Rate limit da API sem autenticação é baixo (60 req/h por IP).
 */

export interface GithubRepo {
  name: string;
  description: string;
  url: string;
  stars: number;
  language: string;
  updatedAt: string;
}

export interface GithubProfile {
  login: string;
  name: string;
  bio: string;
  avatarUrl: string;
  url: string;
  publicRepos: number;
  repos: GithubRepo[];
}

const API = 'https://api.github.com';

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { headers: { Accept: 'application/vnd.github+json' } });
  if (response.status === 404) throw new Error('Usuário não encontrado no GitHub.');
  if (response.status === 403 || response.status === 429) throw new Error('Limite de consultas públicas do GitHub atingido. Tente mais tarde.');
  if (!response.ok) throw new Error(`O GitHub respondeu ${response.status}.`);
  return await response.json() as T;
}

export async function fetchGithubProfile(login: string): Promise<GithubProfile> {
  const user = await getJson<any>(`${API}/users/${encodeURIComponent(login)}`);
  const repos = await getJson<any[]>(`${API}/users/${encodeURIComponent(login)}/repos?sort=updated&per_page=6`);
  return {
    login: String(user.login ?? login),
    name: String(user.name ?? ''),
    bio: String(user.bio ?? ''),
    avatarUrl: String(user.avatar_url ?? ''),
    url: String(user.html_url ?? `https://github.com/${login}`),
    publicRepos: Number(user.public_repos ?? 0),
    repos: Array.isArray(repos) ? repos.map((repo) => ({
      name: String(repo.name ?? ''),
      description: String(repo.description ?? ''),
      url: String(repo.html_url ?? ''),
      stars: Number(repo.stargazers_count ?? 0),
      language: String(repo.language ?? ''),
      updatedAt: String(repo.updated_at ?? ''),
    })) : [],
  };
}

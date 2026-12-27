import { describe, expect, it } from 'vitest';
import {
  BUILTIN_THEMES, DASH_WIDGET_IDS, THEME_BY_ID, accentContrastHint, applyProfile, contrastRatio, defaultCustomization, expandCustomCommand,
  exportThemesJSON, importThemesFromJSON, isHexColor, makeCustomTheme, panelToDashLayout, parseCustomization,
  previewStyleVars, sanitizeTheme, sanitizeThemeStyle, serializeCustomization, suggestProfile, validateCustomization,
} from '@/services/customization';

describe('temas oficiais', () => {
  it('traz os 19 temas com identidades próprias e ids únicos', () => {
    const ids = [
      'kawaii', 'dark', 'light', 'glass', 'liquid', 'cyberpunk', 'cozy', 'lavender', 'amoled', 'fluent', 'aurora', 'minimal', 'vibrante',
      'abismo', 'noturno', 'vinho', 'pessego', 'menta', 'papel',
    ];
    expect(BUILTIN_THEMES).toHaveLength(19);
    expect(new Set(BUILTIN_THEMES.map((t) => t.id)).size).toBe(19);
    for (const id of ids) expect(THEME_BY_ID(id).id).toBe(id);
    expect(THEME_BY_ID('minimal').name).toBe('Sereno');
    expect(THEME_BY_ID('vibrante').style.buttons).toBe('pill');
    // Temas profundos e leves novos: cada um com o modo certo e animação válida (nunca 'none').
    for (const id of ['abismo', 'noturno', 'vinho']) expect(THEME_BY_ID(id).mode).toBe('dark');
    for (const id of ['pessego', 'menta', 'papel']) expect(THEME_BY_ID(id).mode).toBe('light');
    for (const id of ['abismo', 'noturno', 'vinho', 'pessego', 'menta', 'papel']) {
      expect(THEME_BY_ID(id).style.anim).toBe('off');
    }
    for (const theme of BUILTIN_THEMES) expect(['off', 'slow', 'normal', 'fast']).toContain(theme.style.anim);
    // Não são só cores: estilos e fontes variam entre temas.
    expect(new Set(BUILTIN_THEMES.map((t) => t.style.cards)).size).toBeGreaterThan(1);
    expect(new Set(BUILTIN_THEMES.map((t) => t.style.font)).size).toBeGreaterThan(1);
    expect(new Set(BUILTIN_THEMES.map((t) => t.style.buttons)).size).toBeGreaterThan(1);
  });

  it('mantém o tema Lavender intacto (trava de regressão)', () => {
    const lavender = THEME_BY_ID('lavender');
    expect(lavender.id).toBe('lavender');
    expect(lavender.name).toBe('Lavender');
    expect(lavender.mode).toBe('light');
    expect(lavender.tokens).toEqual({
      bg: '#f5f1ff', elev: '#ffffff', elev2: '#fbf9ff', muted: '#ebe3ff', subtle: '#faf8ff', inset: '#e2d7ff',
      text: '#2c2145', textMuted: '#67588a', textSoft: '#8573a6',
      border: 'rgba(76, 48, 132, 0.12)', borderStrong: 'rgba(76, 48, 132, 0.24)',
      accent: '#8b5cf6', accentContrast: '#ffffff', ok: '#3aa981', warn: '#c2831f', danger: '#d05278', info: '#5b7cfa',
    });
    expect(lavender.style).toEqual({
      font: 'rounded',
      gradient: 'radial-gradient(560px 320px at 0% 0%, #e4d8ff, transparent 62%), radial-gradient(520px 300px at 100% 10%, #f3e2ff, transparent 65%), linear-gradient(180deg, #f8f4ff, #f1ebff)',
      wallpaper: null, transparency: 0.84, blur: 0,
      radius: 22, cards: 'soft', buttons: 'pill', icons: 'soft', shadow: 'soft', anim: 'normal',
    });
  });

  it('aplica cor secundária, estilo de cartão e opacidade nos ajustes próprios', () => {
    const theme = THEME_BY_ID('aurora');
    const c = defaultCustomization();
    c.appearance.overrideThemeStyle = true;
    c.appearance.secondaryColor = '#0f8f9e';
    c.appearance.cardStyle = 'glass';
    c.appearance.surfaceOpacity = 0.8;
    const vars = previewStyleVars(theme, c);
    expect(vars['--accent-2']).toBe('#0f8f9e');
    expect(vars['--card-blur']).toContain('blur(');
    expect(vars['--card-bg']).toContain('80%');
    // Sem override, vale a identidade do tema (não os ajustes próprios).
    c.appearance.overrideThemeStyle = false;
    const themed = previewStyleVars(THEME_BY_ID('glass'), c);
    expect(themed['--card-bg']).not.toContain('80%');
  });

  it('calcula contraste e avisa quando o destaque fica fraco sobre o fundo', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBe(21);
    expect(contrastRatio('não-é-cor', '#ffffff')).toBeNull();
    expect(accentContrastHint('#e11d74', '#ffffff')).toBeNull();
    expect(accentContrastHint('#fff7f2', '#ffffff')).toContain('Contraste');
  });

  it('gera variáveis CSS sem aplicar no documento e respeita override de destaque', () => {
    const kawaii = THEME_BY_ID('kawaii');
    const base = previewStyleVars(kawaii);
    expect(base['--accent']).toBe('#ff5fa2');
    expect(base['--radius-card']).toBe('24px');
    expect(base['--radius-btn']).toBe('999px');

    const c = defaultCustomization();
    c.activeThemeId = 'kawaii';
    c.appearance.overrideThemeStyle = true;
    c.appearance.accentColor = '#2563eb';
    c.appearance.cornerRadius = 10;
    expect(previewStyleVars(kawaii, c)['--accent']).toBe('#2563eb');
    expect(previewStyleVars(kawaii, c)['--radius-card']).toBe('10px');
    // Sem override, vale a identidade do tema.
    c.appearance.overrideThemeStyle = false;
    expect(previewStyleVars(kawaii, c)['--accent']).toBe('#ff5fa2');
  });

  it('limita valores inseguros ou fora da faixa no estilo do tema', () => {
    const s = sanitizeThemeStyle({
      gradient: 'url(javascript:alert(1))', blur: 999, transparency: 0.01, radius: 80,
      cards: 'inexistente', buttons: 'pill', icons: 'bold', shadow: 'strong', anim: 'fast',
      wallpaper: 'data:text/html;base64,abc',
    });
    expect(s.gradient).toBe('none');
    expect(s.blur).toBe(24);
    expect(s.transparency).toBe(0.35);
    expect(s.radius).toBe(28);
    expect(s.cards).toBe('soft');
    expect(s.buttons).toBe('pill');
    expect(s.wallpaper).toBeNull();
  });

  it('aceita só papel de parede de imagem e rejeita tema sem nome/id', () => {
    const ok = sanitizeTheme({ id: 'meu', name: 'Meu', mode: 'dark', tokens: { bg: '#000000', text: '#ffffff' }, style: { wallpaper: 'data:image/png;base64,AAAA' } });
    expect(ok?.style.wallpaper).toBe('data:image/png;base64,AAAA');
    expect(sanitizeTheme({ id: 'meu', name: 'Meu', style: { wallpaper: 'https://exemplo/x.png' } })?.style.wallpaper).toBeNull();
    expect(sanitizeTheme({ id: 'x', name: '' })).toBeNull();
    expect(isHexColor('#12abEF')).toBe(true);
    expect(isHexColor('vermelho')).toBe(false);
  });
});

describe('persistência, legado e temas próprios', () => {
  it('sem JSON novo, herda as preferências antigas sem perder dados', () => {
    const c = parseCustomization(undefined, {
      accent_color: '#2563eb', ui_density: 'compact', ui_bg: 'grid', ui_style: 'calm',
      assistant_name: 'Bia', nav_hidden: '["/treinos","/lazer"]',
      dash_layout: JSON.stringify({ order: ['focus', ...DASH_WIDGET_IDS.filter((id) => id !== 'focus')], hidden: ['balance'] }),
    });
    expect(c.appearance.accentColor).toBe('#2563eb');
    expect(c.appearance.density).toBe('compact');
    expect(c.appearance.background).toBe('grid');
    expect(c.assistant.name).toBe('Bia');
    expect(c.navigation.hidden).toEqual(['/treinos', '/lazer']);
    expect(c.panels[0]!.order[0]).toBe('focus');
    expect(c.panels[0]!.hidden).toEqual(['balance']);
  });

  it('sobrevive a JSON corrompido ou campos inválidos voltando ao padrão', () => {
    expect(parseCustomization('{quebrado', { accent_color: '#2563eb' }).appearance.accentColor).toBe('#2563eb');
    const c = parseCustomization(JSON.stringify({
      activeThemeId: 'nao-existe', favoriteThemes: ['kawaii', 'kawaii', 'fantasma', 42],
      panels: [{ id: 'painel-a', name: 'A', order: ['focus', 'falso', 'focus'], hidden: ['balance', 'falso'] }],
      activePanelId: 'painel-a', appearance: { cornerRadius: 999, fontSize: 'gigante', density: 'x' },
    }));
    expect(c.activeThemeId).toBe('aurora');
    expect(c.favoriteThemes).toEqual(['kawaii']);
    expect(c.panels[0]!.order.filter((x) => x === 'focus')).toHaveLength(1);
    expect(c.panels[0]!.order.every((id) => (DASH_WIDGET_IDS as readonly string[]).includes(id))).toBe(true);
    expect(c.panels[0]!.hidden).toEqual(['balance']);
    expect(c.appearance.cornerRadius).toBe(28);
    expect(c.appearance.fontSize).toBe('normal');
  });

  it('cria, salva e recarrega tema próprio com todos os ajustes', () => {
    const theme = makeCustomTheme({
      name: 'Meu roxo', description: 'Teste', mode: 'dark',
      tokens: { bg: '#101020', elev: '#181830', text: '#f0f0ff', textMuted: '#b0b0d0', accent: '#a78bfa', accentContrast: '#ffffff' },
      style: { font: 'rounded', gradient: 'linear-gradient(180deg, #101020, #201040)', wallpaper: 'data:image/jpeg;base64,AAAA', transparency: 0.6, blur: 12, cards: 'glass', buttons: 'pill', icons: 'bold', radius: 22, shadow: 'strong', anim: 'slow' },
    });
    const c = defaultCustomization();
    c.customThemes = [theme];
    c.activeThemeId = theme.id;
    c.favoriteThemes = [theme.id, 'kawaii'];
    const back = parseCustomization(serializeCustomization(c), {});
    expect(back.activeThemeId).toBe(theme.id);
    expect(back.favoriteThemes).toEqual([theme.id, 'kawaii']);
    expect(THEME_BY_ID(theme.id, back.customThemes).style.blur).toBe(12);
    expect(THEME_BY_ID(theme.id, back.customThemes).tokens.accent).toBe('#a78bfa');
    expect(back.customThemes[0]!.style.wallpaper).toBe('data:image/jpeg;base64,AAAA');
  });

  it('exporta e importa temas válidos, ignorando duplicados e lixo', () => {
    const theme = makeCustomTheme({ name: 'Exportado' });
    const json = exportThemesJSON([theme]);
    const first = importThemesFromJSON(json, []);
    expect(first.error).toBeUndefined();
    expect(first.themes).toHaveLength(1);
    expect(first.themes[0]!.name).toBe('Exportado');
    // Importar de novo com o mesmo nome não sobrescreve o existente.
    expect(importThemesFromJSON(json, first.themes).error).toMatch(/já estão instalados/);
    expect(importThemesFromJSON('não é json').error).toMatch(/JSON válido/);
    expect(importThemesFromJSON('{"themes":[]}').error).toMatch(/Nenhum tema/);
  });
});

describe('painéis, perfis e validação', () => {
  it('exporta o painel ativo para dash_layout e nunca fica sem widget visível', () => {
    const c = defaultCustomization();
    c.panels.push({ id: 'meu-painel', name: 'Meu painel', order: ['focus', ...DASH_WIDGET_IDS.filter((id) => id !== 'focus')], hidden: ['balance'], sizes: {} });
    c.activePanelId = 'meu-painel';
    expect(panelToDashLayout(c)).toEqual({ order: ['focus', ...DASH_WIDGET_IDS.filter((id) => id !== 'focus')], hidden: ['balance'] });

    const bad = defaultCustomization();
    bad.panels[0]!.hidden = [...DASH_WIDGET_IDS];
    expect(validateCustomization(bad).some((e) => e.includes('pelo menos um widget'))).toBe(true);
    const noPanel = defaultCustomization();
    noPanel.panels = [];
    expect(validateCustomization(noPanel).some((e) => e.includes('pelo menos um painel'))).toBe(true);
    expect(validateCustomization(defaultCustomization())).toEqual([]);
  });

  it('sugere perfil de férias em dezembro sem aplicar sozinho', () => {
    const c = defaultCustomization();
    c.activeProfileId = 'letivo';
    const suggestion = suggestProfile(c, new Date(2026, 11, 10, 10, 0));
    expect(suggestion?.profileId).toBe('ferias');
    expect(c.activeProfileId).toBe('letivo');
  });

  it('trocar perfil aplica painel, notificações e assistente sem trocar o tema', () => {
    const c = defaultCustomization();
    c.activeThemeId = 'kawaii';
    c.customThemes = [makeCustomTheme({ name: 'Meu' })];
    c.profiles.push({
      id: 'concurso', name: 'Concurso', panelId: 'estudos', favoriteModules: ['estudos', 'tarefas'], priorityFocus: 'estudos',
      activeStart: '07:00', activeEnd: '22:00', notifications: { categories: ['revisoes'], quietStart: '22:00', quietEnd: '06:00', priority: 'alta' },
      assistantTone: 'direto', assistantProactivity: 'alta', builtin: false,
    });
    const next = applyProfile(c, 'concurso');
    expect(next.activeProfileId).toBe('concurso');
    expect(next.activeThemeId).toBe('kawaii');
    expect(next.customThemes).toHaveLength(1);
    expect(next.activePanelId).toBe('estudos');
    expect(next.assistant.tone).toBe('direto');
    expect(next.notifications.categories.revisoes).toBe(true);
    expect(next.notifications.categories.tarefas).toBe(false);
    expect(next.notifications.quietStart).toBe('22:00');
    expect(next.profiles.find((p) => p.id === 'letivo')!.notifications.categories.length).toBeGreaterThan(0);
    // Perfil inexistente não altera nada.
    expect(applyProfile(c, 'sumiu')).toBe(c);
  });

  it('comandos personalizados expandem o gatilho no início da frase', () => {
    const commands = [{ trigger: 'foco', expansion: 'concluir estudar matemática' }, { trigger: 'amanhã', expansion: 'para amanhã' }];
    expect(expandCustomCommand('foco', commands)).toEqual({ text: 'concluir estudar matemática', used: 'foco' });
    expect(expandCustomCommand('foco revisar', commands).text).toBe('concluir estudar matemática revisar');
    expect(expandCustomCommand('ver foco', commands)).toEqual({ text: 'ver foco' });
    expect(expandCustomCommand('amanhã pagar conta', commands).text).toBe('para amanhã pagar conta');
  });
});

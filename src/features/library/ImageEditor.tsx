import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check, Copy, Crop, Eraser, FlipHorizontal, FlipVertical, Grid3x3, Loader2, Pencil, RotateCw, Save, Shapes, SlidersHorizontal, Type, Undo2, X,
} from 'lucide-react';
import { ConfirmDialog } from '@/components/ui';
import { cn } from '@/utils/date';
import { createLibraryItem, replaceLibraryFile, type LibraryItem } from '@/services/library';
import { deleteFile, getFile, putFile } from '@/services/fileStore';
import {
  DEFAULT_ADJUSTMENTS, DEFAULT_CROP, FILTER_PRESETS, applyPreset, clamp, defaultEditState, describeEditState, editedFileName,
  isEditPristine, normalizeCrop, outputSize, rectFromPoints, simplifyStroke,
  type ImageEditState, type ImagePoint, type ImageShape, type ImageShapeKind, type ImageText,
} from '@/services/imageEditor';
import { canvasToBlob, loadImageFromBlob, pointerToNormalized, renderEditedImage } from '@/services/imageRender';

type Tool = 'none' | 'draw' | 'shape' | 'text' | 'mosaic';
const COLORS = ['#ef4444', '#f59e0b', '#22c55e', '#3b82f6', '#a855f7', '#ffffff', '#111827'];

const TOOLS: Array<{ id: Tool; label: string; icon: typeof Pencil; hint: string }> = [
  { id: 'none', label: 'Mover/ver', icon: SlidersHorizontal, hint: 'Só visualiza; use os controles para ajustar' },
  { id: 'draw', label: 'Desenho', icon: Pencil, hint: 'Arraste sobre a imagem para desenhar' },
  { id: 'shape', label: 'Formas', icon: Shapes, hint: 'Arraste para desenhar a forma escolhida' },
  { id: 'text', label: 'Texto', icon: Type, hint: 'Escreva o texto e toque no ponto onde ele deve aparecer' },
  { id: 'mosaic', label: 'Mosaico', icon: Grid3x3, hint: 'Arraste sobre a área que deve ficar pixelada' },
];

function Slider({ label, value, min, max, step = 1, suffix = '', onChange }: {
  label: string; value: number; min: number; max: number; step?: number; suffix?: string; onChange: (value: number) => void;
}) {
  return (
    <label className="block text-[12px]">
      <span className="flex items-center justify-between gap-2 font-medium"><span>{label}</span><span className="tabular text-[var(--text-muted)]">{value}{suffix}</span></span>
      <input type="range" className="mt-1 w-full accent-[var(--accent)]" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} aria-label={label} />
    </label>
  );
}

/**
 * Editor de imagens não destrutivo da Biblioteca. O blob original só é lido;
 * a imagem editada é processada no salvamento e guardada como cópia ou, com
 * confirmação explícita, substituindo o arquivo do item.
 */
export function ImageEditor({ item, onClose, onSaved }: { item: LibraryItem; onClose: () => void; onSaved: (message: string) => Promise<void> | void }) {
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [edit, setEdit] = useState<ImageEditState>(() => defaultEditState());
  const [tool, setTool] = useState<Tool>('none');
  const [shapeKind, setShapeKind] = useState<ImageShapeKind>('rect');
  const [color, setColor] = useState(COLORS[0] as string);
  const [strokeWidth, setStrokeWidth] = useState(6);
  const [textInput, setTextInput] = useState('');
  const [textSize, setTextSize] = useState(40);
  const [mosaicBlock, setMosaicBlock] = useState(24);
  const [showOriginal, setShowOriginal] = useState(false);
  const [draftShape, setDraftShape] = useState<ImageShape | null>(null);
  const [draftMosaic, setDraftMosaic] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [draftStroke, setDraftStroke] = useState<{ id: string; points: ImagePoint[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const previewRef = useRef<HTMLCanvasElement>(null);
  const dragStart = useRef<ImagePoint | null>(null);
  const idRef = useRef(0);
  const nextId = (prefix: string) => `${prefix}-${Date.now()}-${idRef.current++}`;

  useEffect(() => {
    let alive = true;
    setLoading(true); setError(null);
    void (async () => {
      try {
        const blob = await getFile(item.fileKey);
        if (!blob) throw new Error('O arquivo original não está mais neste aparelho.');
        const loaded = await loadImageFromBlob(blob);
        if (alive) setImage(loaded);
      } catch (err) {
        if (alive) setError(err instanceof Error ? err.message : 'Não foi possível abrir a imagem.');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [item.fileKey]);

  const previewState = useMemo<ImageEditState>(() => ({
    ...edit,
    shapes: draftShape ? [...edit.shapes, draftShape] : edit.shapes,
    mosaics: draftMosaic ? [...edit.mosaics, { id: 'draft', ...draftMosaic, block: mosaicBlock }] : edit.mosaics,
    strokes: draftStroke && draftStroke.points.length > 1 ? [...edit.strokes, { id: draftStroke.id, color, width: strokeWidth, points: draftStroke.points }] : edit.strokes,
  }), [edit, draftShape, draftMosaic, draftStroke, color, strokeWidth, mosaicBlock]);

  useEffect(() => {
    const canvas = previewRef.current;
    if (!canvas || !image) return;
    try {
      if (showOriginal) {
        const scale = Math.min(1, 1200 / Math.max(image.naturalWidth, image.naturalHeight));
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        const ctx = canvas.getContext('2d');
        if (ctx) ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      } else {
        const rendered = renderEditedImage(image, image.naturalWidth, image.naturalHeight, previewState, 1200);
        canvas.width = rendered.width;
        canvas.height = rendered.height;
        canvas.getContext('2d')?.drawImage(rendered, 0, 0);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível pré-visualizar a edição.');
    }
  }, [image, previewState, showOriginal]);

  const patchAdjustments = (patch: Partial<ImageEditState['adjustments']>) => setEdit((prev) => ({ ...prev, adjustments: { ...prev.adjustments, ...patch } }));
  const patchCrop = (patch: Partial<ImageEditState['crop']>) => setEdit((prev) => ({ ...prev, crop: normalizeCrop({ ...prev.crop, ...patch }) }));
  const rotate = () => setEdit((prev) => ({ ...prev, rotation: (((prev.rotation + 90) % 360) as ImageEditState['rotation']) }));

  const removeLast = () => setEdit((prev) => {
    if (prev.texts.length) return { ...prev, texts: prev.texts.slice(0, -1) };
    if (prev.strokes.length) return { ...prev, strokes: prev.strokes.slice(0, -1) };
    if (prev.shapes.length) return { ...prev, shapes: prev.shapes.slice(0, -1) };
    if (prev.mosaics.length) return { ...prev, mosaics: prev.mosaics.slice(0, -1) };
    return prev;
  });
  const annotationCount = edit.strokes.length + edit.shapes.length + edit.texts.length + edit.mosaics.length;

  const onPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!image || tool === 'none' || showOriginal) return;
    const canvas = event.currentTarget;
    const point = pointerToNormalized(canvas, event.clientX, event.clientY);
    if (tool === 'text') {
      const text = textInput.trim();
      if (!text) { setError('Escreva o texto antes de tocar na imagem.'); return; }
      const entry: ImageText = { id: nextId('text'), text, x: point.x, y: point.y, size: textSize, color };
      setEdit((prev) => ({ ...prev, texts: [...prev.texts, entry] }));
      setError(null);
      return;
    }
    setError(null);
    canvas.setPointerCapture(event.pointerId);
    dragStart.current = point;
    if (tool === 'draw') setDraftStroke({ id: nextId('stroke'), points: [point] });
    if (tool === 'shape') setDraftShape({ id: nextId('shape'), kind: shapeKind, x: point.x, y: point.y, w: 0, h: 0, color, width: strokeWidth });
    if (tool === 'mosaic') setDraftMosaic({ x: point.x, y: point.y, w: 0, h: 0 });
  };

  const onPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragStart.current || tool === 'none') return;
    const point = pointerToNormalized(event.currentTarget, event.clientX, event.clientY);
    const start = dragStart.current;
    if (tool === 'draw') {
      setDraftStroke((prev) => (prev ? { ...prev, points: [...prev.points, point] } : prev));
    } else if (tool === 'shape') {
      setDraftShape((prev) => (prev ? { ...prev, ...rectFromPoints(start, point) } : prev));
    } else if (tool === 'mosaic') {
      setDraftMosaic(rectFromPoints(start, point));
    }
  };

  const finishDrag = () => {
    dragStart.current = null;
    if (tool === 'draw') {
      setDraftStroke((prev) => {
        if (prev) {
          const points = simplifyStroke(prev.points);
          if (points.length > 1) setEdit((state) => ({ ...state, strokes: [...state.strokes, { id: prev.id, color, width: strokeWidth, points }] }));
        }
        return null;
      });
    } else if (tool === 'shape') {
      setDraftShape((prev) => {
        if (prev && (prev.w > 0.01 || prev.h > 0.01)) setEdit((state) => ({ ...state, shapes: [...state.shapes, prev] }));
        return null;
      });
    } else if (tool === 'mosaic') {
      setDraftMosaic((prev) => {
        if (prev && prev.w > 0.01 && prev.h > 0.01) {
          setEdit((state) => ({ ...state, mosaics: [...state.mosaics, { id: nextId('mosaic'), ...prev, block: mosaicBlock }] }));
        }
        return null;
      });
    }
  };

  const buildBlob = useCallback(async (): Promise<{ blob: Blob; name: string }> => {
    if (!image) throw new Error('A imagem ainda não foi carregada.');
    const canvas = renderEditedImage(image, image.naturalWidth, image.naturalHeight, edit, 4096);
    const originalType = (item.fileType ?? '').toLowerCase();
    const mime = originalType === 'image/jpeg' || originalType === 'image/jpg' ? 'image/jpeg' : 'image/png';
    const blob = await canvasToBlob(canvas, mime, 0.92);
    return { blob, name: editedFileName(item.fileName || `${item.title}.png`) };
  }, [image, edit, item.fileType, item.fileName, item.title]);

  const saveCopy = async () => {
    setBusy(true); setError(null);
    try {
      const { blob, name } = await buildBlob();
      const stored = await putFile(blob, name);
      try {
        await createLibraryItem({
          title: `${item.title} (editada)`, kind: 'image', description: item.description, folder: item.folder, tags: item.tags, note: item.note,
          file: { key: stored.key, name: stored.name, type: stored.type, size: stored.size },
        });
      } catch (err) {
        await deleteFile(stored.key).catch(() => undefined);
        throw err;
      }
      await onSaved(`Cópia editada “${name}” guardada na biblioteca. O arquivo original foi preservado.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar a cópia.');
    } finally { setBusy(false); }
  };

  const replaceOriginal = async () => {
    setConfirmReplace(false);
    setBusy(true); setError(null);
    try {
      const { blob, name } = await buildBlob();
      const stored = await putFile(blob, name);
      try {
        await replaceLibraryFile(item.id, stored);
      } catch (err) {
        await deleteFile(stored.key).catch(() => undefined);
        throw err;
      }
      await onSaved(`“${item.title}” foi substituído pela versão editada. O arquivo anterior foi removido deste aparelho.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível substituir o arquivo.');
    } finally { setBusy(false); }
  };

  const out = image ? outputSize(image.naturalWidth, image.naturalHeight, edit) : null;
  const summary = describeEditState(edit);
  const pristine = isEditPristine(edit);
  const activeTool = TOOLS.find((entry) => entry.id === tool) ?? TOOLS[0]!;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 p-2 sm:p-4" role="dialog" aria-modal="true" aria-labelledby="image-editor-title">
      <div className="card my-2 w-full max-w-6xl p-3 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="section-title">Biblioteca · editor de imagens</p>
            <h2 id="image-editor-title" className="mt-1 truncate text-lg font-semibold">Editar “{item.title}”</h2>
            <p className="mt-0.5 text-[11.5px] leading-5 text-[var(--text-muted)]">
              Edição não destrutiva: o original só muda se você escolher “Substituir”.{out ? ` Saída: ${out.width}×${out.height} px.` : ''}
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fechar editor de imagens" disabled={busy}>
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {error && <p className="mt-3 rounded-[12px] bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] px-3 py-2 text-sm text-[var(--danger)]" role="alert">{error}</p>}

        {loading ? (
          <p className="flex items-center justify-center gap-2 py-16 text-sm text-[var(--text-muted)]" role="status"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Abrindo imagem…</p>
        ) : !image ? null : (
          <div className="mt-3 grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
            {/* ----------------------------- Palco ----------------------------- */}
            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {TOOLS.map((entry) => {
                  const Icon = entry.icon;
                  return (
                    <button
                      key={entry.id}
                      type="button"
                      className={cn('chip !min-h-9 !px-3 !text-xs', tool === entry.id && 'chip-active')}
                      aria-pressed={tool === entry.id}
                      onClick={() => setTool(entry.id)}
                    >
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" /> {entry.label}
                    </button>
                  );
                })}
                <button
                  type="button"
                  className={cn('chip !min-h-9 !px-3 !text-xs', showOriginal && 'chip-active')}
                  aria-pressed={showOriginal}
                  onClick={() => setShowOriginal((v) => !v)}
                  title="Alterna entre a imagem original e a editada"
                >
                  {showOriginal ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : null} {showOriginal ? 'Mostrando original' : 'Antes / depois'}
                </button>
              </div>
              <p className="text-[11.5px] text-[var(--text-muted)]">{activeTool.hint}{showOriginal ? ' · Você está vendo o original; desligue “Antes / depois” para voltar à edição.' : ''}</p>

              <div className="flex min-h-[220px] items-center justify-center overflow-auto rounded-[14px] border border-[var(--border)] bg-[repeating-conic-gradient(var(--bg-muted)_0%_25%,var(--bg-subtle)_0%_50%)] bg-[length:20px_20px] p-2">
                <canvas
                  ref={previewRef}
                  className="max-h-[62vh] max-w-full touch-none rounded-[8px] shadow-lg"
                  style={{ cursor: showOriginal || tool === 'none' ? 'default' : tool === 'text' ? 'text' : 'crosshair' }}
                  onPointerDown={onPointerDown}
                  onPointerMove={onPointerMove}
                  onPointerUp={finishDrag}
                  onPointerCancel={finishDrag}
                  aria-label="Pré-visualização da imagem editada"
                />
              </div>
              <p className="text-[11px] leading-4 text-[var(--text-soft)]">
                A pré-visualização é reduzida para caber na tela; ao salvar, a edição é processada na resolução original (até 4096 px no maior lado).
              </p>
            </div>

            {/* --------------------------- Controles --------------------------- */}
            <div className="min-w-0 space-y-4">
              <section className="space-y-2 rounded-[13px] border border-[var(--border)] bg-[var(--bg-subtle)] p-3">
                <p className="flex items-center gap-1.5 text-[12px] font-semibold"><SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" /> Luz, cor e filtros</p>
                <div className="flex flex-wrap gap-1.5">
                  {FILTER_PRESETS.map((preset) => (
                    <button key={preset.id} type="button" className="chip !min-h-8 !px-2.5 !text-[11.5px]" onClick={() => setEdit((prev) => ({ ...prev, adjustments: applyPreset(prev.adjustments, preset) }))}>
                      {preset.label}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-x-3 gap-y-2">
                  <Slider label="Brilho" value={edit.adjustments.brightness} min={20} max={180} suffix="%" onChange={(value) => patchAdjustments({ brightness: value })} />
                  <Slider label="Contraste" value={edit.adjustments.contrast} min={20} max={180} suffix="%" onChange={(value) => patchAdjustments({ contrast: value })} />
                  <Slider label="Saturação" value={edit.adjustments.saturation} min={0} max={200} suffix="%" onChange={(value) => patchAdjustments({ saturation: value })} />
                  <Slider label="Matiz" value={edit.adjustments.hue} min={-180} max={180} suffix="°" onChange={(value) => patchAdjustments({ hue: value })} />
                  <Slider label="Desfoque" value={edit.adjustments.blur} min={0} max={20} suffix=" px" onChange={(value) => patchAdjustments({ blur: value })} />
                  <Slider label="Sépia" value={edit.adjustments.sepia} min={0} max={100} suffix="%" onChange={(value) => patchAdjustments({ sepia: value })} />
                </div>
              </section>

              <section className="space-y-2 rounded-[13px] border border-[var(--border)] bg-[var(--bg-subtle)] p-3">
                <p className="flex items-center gap-1.5 text-[12px] font-semibold"><Crop className="h-3.5 w-3.5" aria-hidden="true" /> Recorte, rotação e espelho</p>
                <div className="flex flex-wrap gap-1.5">
                  <button type="button" className="btn-secondary !min-h-8 !px-2.5 !text-xs" onClick={rotate}><RotateCw className="h-3.5 w-3.5" aria-hidden="true" /> Girar 90°</button>
                  <button type="button" className={cn('btn-secondary !min-h-8 !px-2.5 !text-xs', edit.flipH && '!border-[var(--accent)] !text-[var(--accent)]')} aria-pressed={edit.flipH} onClick={() => setEdit((prev) => ({ ...prev, flipH: !prev.flipH }))}><FlipHorizontal className="h-3.5 w-3.5" aria-hidden="true" /> Espelhar H</button>
                  <button type="button" className={cn('btn-secondary !min-h-8 !px-2.5 !text-xs', edit.flipV && '!border-[var(--accent)] !text-[var(--accent)]')} aria-pressed={edit.flipV} onClick={() => setEdit((prev) => ({ ...prev, flipV: !prev.flipV }))}><FlipVertical className="h-3.5 w-3.5" aria-hidden="true" /> Espelhar V</button>
                  <button type="button" className="btn-ghost !min-h-8 !px-2.5 !text-xs" onClick={() => setEdit((prev) => ({ ...prev, crop: { ...DEFAULT_CROP } }))}>Sem recorte</button>
                </div>
                <div className="grid grid-cols-2 gap-x-3 gap-y-2">
                  <Slider label="Cortar da esquerda" value={Math.round(edit.crop.left * 100)} min={0} max={90} suffix="%" onChange={(value) => patchCrop({ left: value / 100 })} />
                  <Slider label="Cortar da direita" value={Math.round(edit.crop.right * 100)} min={0} max={90} suffix="%" onChange={(value) => patchCrop({ right: value / 100 })} />
                  <Slider label="Cortar do topo" value={Math.round(edit.crop.top * 100)} min={0} max={90} suffix="%" onChange={(value) => patchCrop({ top: value / 100 })} />
                  <Slider label="Cortar da base" value={Math.round(edit.crop.bottom * 100)} min={0} max={90} suffix="%" onChange={(value) => patchCrop({ bottom: value / 100 })} />
                </div>
                <p className="text-[11px] leading-4 text-[var(--text-muted)]">O recorte mantém pelo menos 10% da imagem em cada eixo e é aplicado antes da rotação.</p>
              </section>

              <section className="space-y-2 rounded-[13px] border border-[var(--border)] bg-[var(--bg-subtle)] p-3">
                <p className="flex items-center gap-1.5 text-[12px] font-semibold"><Pencil className="h-3.5 w-3.5" aria-hidden="true" /> Anotações: cor, traço, formas, texto e mosaico</p>
                <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Cor da anotação">
                  {COLORS.map((value) => (
                    <button key={value} type="button" onClick={() => setColor(value)} aria-label={`Cor ${value}`} aria-pressed={color === value}
                      className={cn('h-7 w-7 rounded-full border-2 transition-transform', color === value ? 'scale-110 border-[var(--accent)]' : 'border-[var(--border-strong)]')} style={{ backgroundColor: value }} />
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-x-3 gap-y-2">
                  <Slider label="Espessura" value={strokeWidth} min={2} max={24} suffix=" px" onChange={setStrokeWidth} />
                  <Slider label="Tamanho do mosaico" value={mosaicBlock} min={8} max={64} suffix=" px" onChange={setMosaicBlock} />
                </div>
                {tool === 'shape' && (
                  <div className="flex flex-wrap gap-1.5">
                    {(['rect', 'ellipse', 'arrow'] as const).map((kind) => (
                      <button key={kind} type="button" className={cn('chip !min-h-8 !px-2.5 !text-[11.5px]', shapeKind === kind && 'chip-active')} aria-pressed={shapeKind === kind} onClick={() => setShapeKind(kind)}>
                        {kind === 'rect' ? 'Retângulo' : kind === 'ellipse' ? 'Elipse' : 'Seta'}
                      </button>
                    ))}
                  </div>
                )}
                {tool === 'text' && (
                  <div className="space-y-2">
                    <input className="input !min-h-9 !py-1.5 text-[13px]" value={textInput} onChange={(e) => setTextInput(e.target.value)} maxLength={120} placeholder="Texto a inserir (até 8 linhas)" aria-label="Texto da anotação" />
                    <Slider label="Tamanho do texto" value={textSize} min={16} max={96} suffix=" px" onChange={setTextSize} />
                  </div>
                )}
                <div className="flex flex-wrap gap-1.5">
                  <button type="button" className="btn-secondary !min-h-8 !px-2.5 !text-xs" onClick={removeLast} disabled={annotationCount === 0 || busy}>
                    <Undo2 className="h-3.5 w-3.5" aria-hidden="true" /> Remover última anotação
                  </button>
                  <button type="button" className="btn-ghost !min-h-8 !px-2.5 !text-xs" onClick={() => setEdit((prev) => ({ ...prev, strokes: [], shapes: [], texts: [], mosaics: [] }))} disabled={annotationCount === 0 || busy}>
                    <Eraser className="h-3.5 w-3.5" aria-hidden="true" /> Limpar anotações
                  </button>
                </div>
              </section>

              <div className="rounded-[13px] border border-[var(--border)] bg-[var(--bg-subtle)] p-3">
                <p className="text-[12px] font-semibold">O que será salvo</p>
                <p className="mt-1 text-[12px] leading-5 text-[var(--text-muted)]">
                  {pristine ? 'Nenhuma alteração ainda. A imagem será salva igual à original.' : summary.join(' · ')}
                </p>
                <div className="mt-3 flex flex-col gap-2">
                  <button type="button" className="btn-primary w-full" onClick={() => void saveCopy()} disabled={busy || loading}>
                    {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />} Salvar como cópia (preserva o original)
                  </button>
                  <button type="button" className="btn-secondary w-full text-[var(--danger)]" onClick={() => setConfirmReplace(true)} disabled={busy || loading || pristine}>
                    <Save className="h-4 w-4" aria-hidden="true" /> Substituir o arquivo original…
                  </button>
                  <button type="button" className="btn-ghost w-full !text-xs" onClick={() => setEdit((prev) => ({ ...defaultEditState(), adjustments: { ...DEFAULT_ADJUSTMENTS } }))} disabled={busy || pristine}>
                    Descartar edições e recomeçar
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirmReplace}
        tone="danger"
        title="Substituir o arquivo original?"
        description={`O arquivo atual de “${item.title}” será trocado pela versão editada (${summary.join(' · ') || 'sem alterações'}) e removido deste aparelho. Esta ação não pode ser desfeita. Se quiser manter o original, use “Salvar como cópia”.`}
        confirmLabel="Substituir original"
        cancelLabel="Cancelar"
        busy={busy}
        onCancel={() => setConfirmReplace(false)}
        onConfirm={() => void replaceOriginal()}
      />
    </div>
  );
}

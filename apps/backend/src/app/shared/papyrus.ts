/**
 * Papyrus view data (task 11.1/11.2): the text's own dimensions plus its images (text__image → image)
 * with their measurements (cm). Used by the evwrit controller and the annotatedText workbench.
 */
export type PapyrusDims = {
  width: number | null; height: number | null;
  marginTop: number | null; marginBottom: number | null; marginLeft: number | null; marginRight: number | null;
  interlinearSpace: number | null;
};
export type PapyrusImage = PapyrusDims & {
  imageId: number; filename: string; lineHeight: number | null; pxPerCm: number | null;
  isMeasurable: boolean | null; publish: boolean | null; source: string | null; copyright: string | null;
};
export type Papyrus = { textId: number; text: PapyrusDims | null; images: PapyrusImage[] };

// Prisma client of the default data source (typed loosely: only $queryRaw is used)
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Raw = { $queryRaw: (q: TemplateStringsArray, ...v: unknown[]) => Promise<any[]> };

const num = (v: unknown): number | null => (v == null ? null : Number(v));

export const loadPapyrus = async (prisma: Raw, textId: number): Promise<Papyrus> => {
  const [t] = await prisma.$queryRaw`
    SELECT width, height, margin_top, margin_bottom, margin_left, margin_right, interlinear_space
    FROM text WHERE text_id = ${textId}`;
  const imgs = await prisma.$queryRaw`
    SELECT i.image_id, i.filename, i.width, i.height, i.margin_top, i.margin_bottom, i.margin_left, i.margin_right,
           i.line_height, i.interlinear_space, i.px_per_cm, i.is_measurable, i.publish, i.source, i.copyright
    FROM text__image ti JOIN image i ON i.image_id = ti.image_id
    WHERE ti.text_id = ${textId}
    ORDER BY ti.text__image_id`;
  const dims = (r: Record<string, unknown>): PapyrusDims => ({
    width: num(r['width']), height: num(r['height']),
    marginTop: num(r['margin_top']), marginBottom: num(r['margin_bottom']),
    marginLeft: num(r['margin_left']), marginRight: num(r['margin_right']),
    interlinearSpace: num(r['interlinear_space']),
  });
  return {
    textId,
    text: t ? dims(t) : null,
    images: imgs.map((r) => ({
      ...dims(r),
      imageId: Number(r['image_id']), filename: String(r['filename']),
      lineHeight: num(r['line_height']), pxPerCm: num(r['px_per_cm']),
      isMeasurable: r['is_measurable'] ?? null, publish: r['publish'] ?? null,
      source: r['source'] ?? null, copyright: r['copyright'] ?? null,
    })),
  };
};

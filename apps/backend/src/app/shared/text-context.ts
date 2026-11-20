/**
 * Read-only summaries for the Text page and the annotation forms (tasks 11.3, 11.4, 11.6) — the
 * information the FileMaker Texts / Annotations screens show next to the record. One SQL each.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Raw = { $queryRaw: (q: TemplateStringsArray, ...v: unknown[]) => Promise<any[]> };

export type LevelSummary = {
  levelId: number; number: number | null;
  textTypes: string | null; goals: string | null; agentiveRoles: string | null; productionStages: string | null;
  summary: string;
};

export const levelSummaries = async (prisma: Raw, textId: number): Promise<LevelSummary[]> => {
  const rows = await prisma.$queryRaw`
    SELECT l.level_id, l.number,
      (SELECT string_agg(concat_ws(' › ', lc.hypercategory, lc.category, lc.subcategory), '; ' ORDER BY llc.level__level_category_id)
         FROM level__level_category llc JOIN level_category lc USING (level_category_id) WHERE llc.level_id = l.level_id) AS text_types,
      (SELECT string_agg(concat_ws(' / ', cg.type, cg.subtype), '; ' ORDER BY lcg.level__communicative_goal_id)
         FROM level__communicative_goal lcg JOIN communicative_goal cg USING (communicative_goal_id) WHERE lcg.level_id = l.level_id) AS goals,
      (SELECT string_agg(ar.name, '; ' ORDER BY lar.level__agentive_role_id)
         FROM level__agentive_role lar JOIN agentive_role ar USING (agentive_role_id) WHERE lar.level_id = l.level_id) AS agentive_roles,
      (SELECT string_agg(ps.name || CASE WHEN lps.is_uncertain THEN ' (?)' ELSE '' END, '; ' ORDER BY lps.level__production_stage_id)
         FROM level__production_stage lps JOIN production_stage ps USING (production_stage_id) WHERE lps.level_id = l.level_id) AS production_stages
    FROM level l WHERE l.text_id = ${textId} ORDER BY l.number, l.level_id`;
  return rows.map((r) => {
    const s = {
      levelId: Number(r.level_id), number: r.number == null ? null : Number(r.number),
      textTypes: r.text_types ?? null, goals: r.goals ?? null, agentiveRoles: r.agentive_roles ?? null, productionStages: r.production_stages ?? null,
    };
    return { ...s, summary: [s.textTypes, s.goals, s.agentiveRoles, s.productionStages].filter(Boolean).join(' · ') };
  });
};

export type TextPerson = {
  attestationId: number; ancientPersonId: number; name: string; tmId: number | null;
  levelId: number; levelNumber: number | null; roles: string | null;
};

export const textPeople = async (prisma: Raw, textId: number): Promise<TextPerson[]> => {
  const rows = await prisma.$queryRaw`
    SELECT a.attestation_id, a.ancient_person_id, p.name, p.tm_id, l.level_id, l.number AS level_number,
      (SELECT string_agg(r.name, ', ' ORDER BY ar.attestation__role_id)
         FROM attestation__role ar JOIN role r USING (role_id) WHERE ar.attestation_id = a.attestation_id) AS roles
    FROM attestation a
    JOIN level l USING (level_id)
    JOIN ancient_person p USING (ancient_person_id)
    WHERE l.text_id = ${textId}
    ORDER BY l.number, p.name, a.attestation_id`;
  return rows.map((r) => ({
    attestationId: Number(r.attestation_id), ancientPersonId: Number(r.ancient_person_id), name: String(r.name),
    tmId: r.tm_id == null ? null : Number(r.tm_id), levelId: Number(r.level_id),
    levelNumber: r.level_number == null ? null : Number(r.level_number), roles: r.roles ?? null,
  }));
};

export type SelectionContext = {
  textId: number; title: string; tmId: number | null; era: string | null;
  yearBegin: number | null; yearEnd: number | null; archive: string | null; levels: LevelSummary[];
};

export const selectionContext = async (prisma: Raw, textSelectionId: number): Promise<SelectionContext | null> => {
  const [t] = await prisma.$queryRaw`
    SELECT t.text_id, t.title, t.tm_id, e.name AS era, t.year_begin, t.year_end, a.name AS archive
    FROM text_selection s
    JOIN text t ON t.text_id = s.text_id
    LEFT JOIN era e ON e.era_id = t.era_id
    LEFT JOIN archive a ON a.archive_id = t.archive_id
    WHERE s.text_selection_id = ${textSelectionId}`;
  if (!t) return null;
  const textId = Number(t.text_id);
  return {
    textId, title: String(t.title), tmId: t.tm_id == null ? null : Number(t.tm_id), era: t.era ?? null,
    yearBegin: t.year_begin == null ? null : Number(t.year_begin), yearEnd: t.year_end == null ? null : Number(t.year_end),
    archive: t.archive ?? null, levels: await levelSummaries(prisma, textId),
  };
};

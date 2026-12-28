import fs from "node:fs";
import path from "node:path";

// Only the three questions the editor can review. Keep past editions immutable.
function compactResult(result, slug, week) {
  const { question, responses, models, methodology_version } = result;
  if (result.week_start !== week || question.slug !== slug || !question.text ||
      !question.categories?.length || !methodology_version || !models.length ||
      models.length !== responses.length || new Set(models.map(m => m.model_id)).size !== models.length) {
    throw new Error(`Incomplete review question ${slug}, ${week}`);
  }
  const rows = models.map(({ model_id }) => {
    const matches = responses.filter(row => row.model_id === model_id);
    const row = matches[0];
    if (matches.length !== 1 || row.status !== "ok" || row.week_start !== week ||
        !row.response_text?.trim() || !Array.isArray(row.citations) || !row.measured_at) {
      throw new Error(`Missing response for ${slug}, ${model_id}`);
    }
    const answers = row.entities.filter(entity => entity.role === "answer");
    if (!answers.every(entity => entity.id && entity.slug && entity.name)) {
      throw new Error(`Malformed entities for ${slug}, ${model_id}`);
    }
    if (answers.filter(entity => entity.rank === 1).length !== 1) {
      console.warn(`First mention unknown, review will be withheld: ${slug}, ${model_id}`);
    }
    return {
      model_id, week_start: week, measured_at: row.measured_at, status: row.status,
      response_text: row.response_text,
      entities: answers.map(({ id, name, slug, rank, role }) => ({ id, name, slug, rank, role })),
      citations: row.citations.map(({ url, title }) => ({ url, title })),
    };
  });
  return {
    week_start: week, methodology_version, question: { slug, text: question.text, categories: question.categories },
    models: models.map(({ model_id, name }) => ({ model_id, name })), responses: rows,
  };
}

export async function syncReviews(root, latest, snapshotPath, apiGet) {
  const file = path.join(root, "data", "review-weeks.json");
  const topics = JSON.parse(fs.readFileSync(path.join(root, "src/domain/review-topics.json"), "utf8"));
  const archive = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : [];
  const snapshot = JSON.parse(fs.readFileSync(snapshotPath, "utf8"));
  const existing = archive.length;
  for (const { slug } of topics) {
    const contains = week => archive.some(q => q.question.slug === slug && q.week_start === week);
    const previous = snapshot.questionResults[slug];
    if (previous && !contains(previous.week_start)) {
      archive.push(compactResult(previous, slug, previous.week_start));
    }
    if (!contains(latest)) {
      const result = await apiGet(`/questions/${encodeURIComponent(slug)}/results?language=ko`,
        `qres-${Buffer.from(slug).toString("base64url")}.json`);
      archive.push(compactResult(result, slug, latest));
    }
  }
  if (existing !== archive.length) {
    const temp = path.join(root, "data", `review-weeks.${process.pid}.tmp`);
    fs.writeFileSync(temp, JSON.stringify(archive, null, 2) + "\n", "utf8");
    fs.renameSync(temp, file);
  }
  console.log(`Review archive through ${latest}, ${archive.length} question editions.`);
}

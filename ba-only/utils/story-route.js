// Menu keys use the source frame number, independent of the chosen replies' lengths.
// An unanswered question is a hard stop, including for auto and skip-read.
function storyRoute(source, answers = {}) {
  const frames = [];
  let total = source.length;
  let pending = null;
  for (const [key, scene] of source.entries()) {
    if (!scene.options) {
      if (pending === null) frames.push(scene);
      continue;
    }
    const { options, ...stage } = scene;
    const index = answers[key];
    const choice = Number.isInteger(index) ? options[index] : null;
    total += (choice || options[0]).replies.length;
    if (pending !== null) continue;
    frames.push({ ...stage, answer:choice?.label || '' });
    if (!choice) {
      pending = { key, labels:options.map(option => option.label) };
      continue;
    }
    for (const reply of choice.replies) {
      frames.push({ ...stage, ...reply, effect:'', transition:'' });
    }
  }
  return { frames, pending, total };
}
module.exports = storyRoute;

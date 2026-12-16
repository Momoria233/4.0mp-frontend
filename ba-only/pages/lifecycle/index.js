const ui = require('../../utils/presentation');

ui.page({
  details:true,
  allow:state => state.canArchive,
  show(state) {
    this.setData({ actual: state.chapters.find(item => item.ending) });
  },
  info(event) { ui.info(event.currentTarget.dataset.topic); },
  read(event) {
    const chapter = this.data.event.chapters.find(item => item.id === event.currentTarget.dataset.id);
    if (chapter?.allowed) ui.reader(chapter.id, chapter.complete, event.currentTarget.dataset.source);
  }
});

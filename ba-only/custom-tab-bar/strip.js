const theme = require('../utils/theme');
const ui = require('../utils/presentation');
const items = ui.tabs.map(item => ({
  ...item, icon:'/assets/ui/' + item.id + '.svg', requiresPass:ui.tabLocked(item.id, false)
}));

function allowed(bar, id) {
  return items.some(item => item.id === id) && !ui.tabLocked(id, bar.data.canEnter);
}

function highlight(bar, id) {
  const to = items.findIndex(item => item.id === id) * 100;
  if (bar.data.highlight === id && bar.data.to === to) return;
  bar.setData({ highlight:id, to, animate:!bar.data.reduced });
}

Component({
  properties:{ canEnter:Boolean, covered:Boolean, reduced:Boolean },
  data: {
    selected:'home', highlight:'home', to:0, animate:false, rect:null,
    isDark:false, items
  },
  lifetimes: {
    attached() { this.off = theme.subscribe(value => this.setData({ isDark:value === 'dark' })); },
    ready() { this.measure(); },
    detached() { if (this.off) this.off(); }
  },
  pageLifetimes: {
    resize() { this.measure(); },
    show() { this.measure(); }
  },
  methods: {
    measure() {
      this.createSelectorQuery().select('.tabs').boundingClientRect(rect => {
        if (rect?.width && (rect.width !== this.data.rect?.width || rect.left !== this.data.rect?.left)) {
          this.setData({ rect:{left:rect.left, width:rect.width} });
        }
      }).exec();
    },
    preview({index, dragging}) {
      if (!dragging) {
        this.handled = null;
        if (!this.data.animate && !this.data.reduced && items[index]?.id === this.data.selected) {
          this.setData({ animate:true });
        }
      }
      const id = items[index]?.id;
      if (dragging) this.setData({ highlight:allowed(this,id) ? id : '' });
      else if (allowed(this,id)) highlight(this,id);
    },
    release({index, origin, time}) {
      this.handled = { id:origin, time };
      this.commit(items[index]?.id);
    },
    select(event) {
      const id = event.currentTarget.dataset.id;
      // A synthetic tap is addressed to the touch-down button even after a slide.
      if (this.handled?.id === id && Math.abs(event.timeStamp - this.handled.time) < 350) {
        this.handled = null;
        return;
      }
      this.commit(id);
    },
    commit(id) {
      if (!allowed(this,id)) return highlight(this,this.data.selected);
      highlight(this,id);
      if (id !== this.data.selected && !ui.tab('/pages/' + id + '/' + id)) highlight(this,this.data.selected);
    }
  }
});

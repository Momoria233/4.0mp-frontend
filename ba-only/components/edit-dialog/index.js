Component({
  options: {
    styleIsolation: 'apply-shared'
  },
  properties: {
    visible: { type: Boolean, value: false },
    title: { type: String, value: '' },
    desc: { type: String, value: '' },
    value: { type: String, value: '' },
    placeholder: { type: String, value: '请输入' },
    maxlength: { type: Number, value: 20 },
    type: { type: String, value: 'text' },
    password: { type: Boolean, value: false },
    autoFocus: { type: Boolean, value: true }
  },
  data: {
    inner: ''
  },
  observers: {
    visible: function (v) {
      if (v) this.setData({ inner: this.data.value || '' });
    },
    value: function (v) {
      if (this.data.visible) this.setData({ inner: v || '' });
    }
  },
  methods: {
    noop: function () {},
    onInput: function (e) {
      this.setData({ inner: e.detail.value });
    },
    onCancel: function () {
      this.triggerEvent('cancel');
    },
    onConfirm: function () {
      this.triggerEvent('confirm', { value: (this.data.inner || '').trim() });
    }
  }
});

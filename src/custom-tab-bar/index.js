Component({
  data: {
    selected: 0,
    color: '#8b93a7',
    selectedColor: '#ff6e30',
    list: [
      {
        pagePath: '/pages/index/index',
        text: '签到',
        icon: 'calendar-event',
        selectedIcon: 'calendar-event-filled',
      },
      {
        pagePath: '/pages/tools/tools',
        text: '工具',
        icon: 'tools',
        selectedIcon: 'tools-filled',
      },
      {
        pagePath: '/pages/profile/profile',
        text: '我的',
        icon: 'user',
        selectedIcon: 'user-filled',
      },
    ],
  },

  methods: {
    switchTab(e) {
      const { path, index } = e.currentTarget.dataset
      if (!path) return
      if (this.data.selected !== index) {
        this.setData({ selected: index })
      }
      wx.switchTab({ url: path })
    },
  },
})

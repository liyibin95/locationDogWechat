Page({
  data: {
    toolsList: [
      {
        id: 'image-compress',
        name: '图片压缩工具',
        badge: '免费',
        desc: '支持 PNG / JPG / WEBP 本地量化压缩与尺寸缩放，大幅瘦身同时保持清晰画质',
        tags: ['纯本地计算', '自定义色数', '一键存相册'],
        icon: 'image-edit',
        path: '/pages/image-compress/image-compress',
      },
      {
        id: 'image-collage',
        name: '创意拼图',
        badge: '上新',
        desc: '支持 1-12 张图片自由拼接，含经典位置布局与心形/三角/五角星/圆形等异形拼图，可调背景、内外边距与圆角',
        tags: ['1-12 张拼图', '异形模板', '自由调参'],
        icon: 'collage',
        iconBg: 'linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%)',
        iconShadow: '0 10rpx 22rpx rgba(99, 102, 241, 0.28)',
        path: '/pages/image-collage/image-collage',
      },
    ],
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 1 })
    }
  },

  handleOpenTool(e) {
    const { path } = e.currentTarget.dataset
    if (!path) return
    wx.navigateTo({ url: path })
  },
})

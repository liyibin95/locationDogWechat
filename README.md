# 定位狗签到微信小程序 (weapp-vite 构建)

本项目使用 **[weapp-vite](https://vite.weapp.dev/)** 进行驱动与打包构建，搭配 **TailwindCSS** 以及 **TDesign 微信小程序组件库**。

## 目录结构

```text
├── src/                      # 小程序源码目录
│   ├── pages/                # 页面（index, lookup, profile）
│   ├── utils/                # 业务逻辑与数据存储（store, format）
│   ├── app.js                # 小程序全局逻辑
│   ├── app.css               # 小程序全局样式与 TailwindCSS 入口
│   ├── app.json              # 小程序全局配置
│   └── sitemap.json          # 小程序站点地图
├── weapp-vite.config.mjs     # weapp-vite 核心打包配置
├── tailwind.config.js        # TailwindCSS 配置
├── postcss.config.cjs        # PostCSS 插件配置
├── project.config.json       # 微信开发者工具工程配置（miniprogramRoot 指向 dist/）
└── dist/                     # weapp-vite 构建产物目录
```

## 常用命令

```bash
# 启动本地开发监听（热更新 HMR）
npm run dev

# 执行生产环境构建
npm run build

# 自动调起微信开发者工具打开本项目
npm run open
```

## 注意事项

1. **组件引入**：页面 `json` 中使用微信小程序标准的 npm 路径（如 `"t-button": "tdesign-miniprogram/button/button"`），`weapp-vite` 会在构建时自动分析并把组件生成至 `dist/miniprogram_npm/`。
2. **构建 npm**：无需在微信开发者工具中手动点击“构建 npm”。
3. **开发者工具打开**：导入当前项目根目录即可，微信开发者工具会根据 `project.config.json` 中的 `miniprogramRoot: "dist/"` 自动以 `dist` 目录进行渲染和调试。
